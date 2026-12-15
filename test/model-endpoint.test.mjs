// A public server's lessons reach only public https endpoints (OLL_ALLOW_LOCAL_LESSON_ENDPOINTS unset). This file
// leaves the switch off: the other files that run fixture servers on 127.0.0.1 turn it on for themselves.
import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { createServer } from "node:https";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  callStructuredModel, checkEndpoint, createStructuredModelClient, endpointRefusal, EndpointRefusedError, isNotPublicAddress,
  publicOnlyLookup, publicOnlyRequest, resolveLessonModelRoute,
} from "../main";

const names = Object.keys(process.env).filter((name) => name.startsWith("OCTOS_PROFILE_LLM_") || name.startsWith("OLL_") || name.startsWith("OPENAI_") || name.startsWith("GEMINI_"));
async function withEnv(values, run) {
  const saved = Object.fromEntries([...names, ...Object.keys(values)].map((name) => [name, process.env[name]]));
  try {
    for (const name of Object.keys(saved)) delete process.env[name];
    Object.assign(process.env, values);
    return await run();
  } finally {
    for (const [name, value] of Object.entries(saved)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
  }
}
const resolver = (table) => (hostname, callback) => table[hostname]
  ? callback(null, table[hostname].map((address) => ({ address, family: address.includes(":") ? 6 : 4 })))
  : callback(Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), { code: "ENOTFOUND" }), []);

test("refused before any name is resolved: not https, credentials in the URL, this machine, a private address in any spelling", () => {
  const refused = [
    "http://api.example.com/v1", "https://user:pw@api.example.com/v1", "https://localhost:11434/v1", "https://foo.localhost/v1",
    "https://localhost./v1", "https://127.0.0.1/v1", "https://[::1]/v1", "https://2130706433/v1", "https://0x7f.1/v1",
    "https://[::ffff:127.0.0.1]/v1", "https://10.0.0.5/v1", "https://172.16.3.4/v1", "https://192.168.1.10/v1",
    "https://169.254.169.254/latest", "https://100.64.0.1/v1", "https://0.0.0.0/v1", "https://[fe80::1]/v1", "https://[fc00::1]/v1",
    "https://[::ffff:a00:5]/v1", "not a url",
  ];
  for (const url of refused) assert.ok(endpointRefusal(url), `${url} should be refused`);
  for (const url of ["https://api.openai.com/v1", "https://generativelanguage.googleapis.com/v1beta", "https://8.8.8.8/v1", "https://[2001:4860:4860::8888]/v1"]) {
    assert.equal(endpointRefusal(url), undefined, url);
  }
  for (const address of ["127.0.0.1", "::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:0:10.1.2.3", "64:ff9b::a00:5", "10.0.0.5", "fd12::1", "not-an-ip"]) {
    assert.equal(isNotPublicAddress(address), true, address);
  }
  for (const address of ["8.8.8.8", "2001:4860:4860::8888", "::ffff:8.8.8.8"]) assert.equal(isNotPublicAddress(address), false, address);
});

test("a name that resolves to a private address is refused when connecting, in either lookup shape", async () => {
  const lookup = publicOnlyLookup(resolver({ "model.example": ["93.184.216.34"], "rebind.example": ["10.0.0.5"], "mixed.example": ["93.184.216.34", "127.0.0.1"] }));
  const call = (host, options) => new Promise((done) => lookup(host, options, (...args) => done(args)));
  assert.deepEqual(await call("model.example", {}), [null, "93.184.216.34", 4]);
  assert.deepEqual(await call("model.example", { all: true }), [null, [{ address: "93.184.216.34", family: 4 }]]);
  for (const host of ["rebind.example", "mixed.example"]) {
    const [error] = await call(host, { all: true });
    assert.ok(error instanceof EndpointRefusedError);
    assert.equal(error.code, "LESSON_ENDPOINT_NOT_ALLOWED");
  }
  assert.equal(await checkEndpoint("https://model.example/v1", resolver({ "model.example": ["93.184.216.34"] })), undefined);
  assert.match(await checkEndpoint("https://rebind.example/v1", resolver({ "rebind.example": ["10.0.0.5"] })), /not public/u);
  // A request through the check never connects to the private address: it fails in the lookup.
  await assert.rejects(publicOnlyRequest("https://rebind.example/v1/chat/completions", { method: "POST", headers: {}, body: "{}" }, { resolve: resolver({ "rebind.example": ["10.0.0.5"] }) }), EndpointRefusedError);
  await assert.rejects(publicOnlyRequest("http://93.184.216.34/v1", { method: "GET", headers: {} }), EndpointRefusedError);
});

test("over the checked connection a redirect is not followed, and a streamed reply arrives as a fetch Response", async (t) => {
  let pem;
  const dir = await mkdtemp(join(tmpdir(), "model-endpoint-tls-"));
  try {
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=model.example",
      "-addext", "subjectAltName=DNS:model.example", "-keyout", join(dir, "key.pem"), "-out", join(dir, "cert.pem")], { stdio: "ignore" });
    pem = { key: await readFile(join(dir, "key.pem"), "utf8"), cert: await readFile(join(dir, "cert.pem"), "utf8") };
  } catch {
    t.skip("openssl is not available to make a test certificate");
    return;
  } finally { await rm(dir, { recursive: true, force: true }); }
  const seen = [];
  const server = createServer(pem, async (request, response) => {
    let body = ""; for await (const chunk of request) body += chunk;
    seen.push({ url: request.url, body, length: request.headers["content-length"] });
    if (request.url === "/v1/redirect") { response.writeHead(302, { location: "https://model.example/v1/internal" }); response.end(); return; }
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.write('data: {"choices":[{"delta":{"content":"o"}}]}\n\n');
    setTimeout(() => response.end('data: {"choices":[{"delta":{"content":"k"}}]}\n\ndata: [DONE]\n\n'), 5);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  // The test's own lookup points model.example at the fixture; the check above already refuses 127.0.0.1 itself.
  const lookup = (_hostname, options, callback) => options.all ? callback(null, [{ address: "127.0.0.1", family: 4 }]) : callback(null, "127.0.0.1", 4);
  const base = `https://model.example:${server.address().port}`;
  try {
    const redirect = await publicOnlyRequest(`${base}/v1/redirect`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }, { lookup, ca: pem.cert });
    assert.equal(redirect.status, 302);
    assert.equal(redirect.ok, false);
    assert.deepEqual(seen.map((each) => each.url), ["/v1/redirect"]);
    const reply = await publicOnlyRequest(`${base}/v1/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, body: '{"q":"é"}' }, { lookup, ca: pem.cert });
    assert.equal(reply.status, 200);
    assert.equal(reply.headers.get("content-type"), "text/event-stream");
    assert.match(await reply.text(), /"content":"o".*"content":"k".*\[DONE\]/su);
    assert.deepEqual(seen[1], { url: "/v1/chat/completions", body: '{"q":"é"}', length: "10" });
  } finally { await new Promise((done) => server.close(done)); }
});

test("a lesson route to a private or local endpoint is refused by name before any request", async () => {
  const cases = [
    [{ OCTOS_PROFILE_LLM_PROVIDER: "dashscope", OCTOS_PROFILE_LLM_MODEL: "qwen3.8-flash", OCTOS_PROFILE_LLM_BASE_URL: "http://127.0.0.1:8000/v1", OCTOS_PROFILE_LLM_API_KEY: "sk-profile-0123456789" }, /127\.0\.0\.1:8000: it is not https/u],
    [{ OCTOS_PROFILE_LLM_PROVIDER: "openai", OCTOS_PROFILE_LLM_MODEL: "gpt-x", OCTOS_PROFILE_LLM_BASE_URL: "https://169.254.169.254/v1", OCTOS_PROFILE_LLM_API_KEY: "sk-profile-0123456789" }, /not a public address/u],
    [{ OCTOS_PROFILE_LLM_PROVIDER: "ollama", OCTOS_PROFILE_LLM_MODEL: "llama", OCTOS_PROFILE_LLM_BASE_URL: "https://ollama.example/v1" }, /local ollama server/u],
    [{ OCTOS_PROFILE_LLM_PROVIDER: "vllm", OCTOS_PROFILE_LLM_MODEL: "qwen", OCTOS_PROFILE_LLM_BASE_URL: "https://vllm.example/v1", OCTOS_PROFILE_LLM_API_KEY: "sk-profile-0123456789" }, /local vllm server/u],
    // A gemini profile takes the native route; its base URL is checked the same way.
    [{ OCTOS_PROFILE_LLM_PROVIDER: "google", OCTOS_PROFILE_LLM_MODEL: "gemini-x", OCTOS_PROFILE_LLM_BASE_URL: "https://[::1]/v1beta", GEMINI_API_KEY: "gm-profile-0123456789" }, /not a public address/u],
    // A base URL set in the environment (an operator's, or one a profile wrote) is checked too.
    [{ OLL_PROVIDER: "openai-compatible", OLL_MODEL: "m", OPENAI_BASE_URL: "https://10.1.2.3/v1", OPENAI_API_KEY: "sk-env-0123456789" }, /not a public address/u],
    [{ OLL_PROVIDER: "gemini", GEMINI_BASE_URL: "http://127.0.0.1:1/v1beta", GEMINI_API_KEY: "gm-env-0123456789" }, /not https/u],
  ];
  for (const [env, message] of cases) {
    await withEnv(env, () => assert.rejects(createStructuredModelClient(), (error) => {
      assert.equal(error.code, "LESSON_ENDPOINT_NOT_ALLOWED", JSON.stringify(env));
      assert.match(error.message, message);
      assert.match(error.message, /OLL_ALLOW_LOCAL_LESSON_ENDPOINTS=1/u);
      return true;
    }));
  }
  // The same local endpoints work where the service enables them.
  await withEnv({ OLL_ALLOW_LOCAL_LESSON_ENDPOINTS: "1", OCTOS_PROFILE_LLM_PROVIDER: "ollama", OCTOS_PROFILE_LLM_MODEL: "llama", OCTOS_PROFILE_LLM_BASE_URL: "http://localhost:11434/v1" }, async () => {
    assert.equal((await createStructuredModelClient()).endpoint, "http://localhost:11434/v1/chat/completions");
  });
});

test("a connection refused after the client was made ends the lesson with the refusal, not a retried transport failure", async () => {
  await withEnv({ OLL_ALLOW_LOCAL_LESSON_ENDPOINTS: "1", OLL_MODEL_REQUEST_ATTEMPTS: "3", OCTOS_PROFILE_LLM_PROVIDER: "dashscope", OCTOS_PROFILE_LLM_MODEL: "qwen3.8-flash", OCTOS_PROFILE_LLM_BASE_URL: "http://127.0.0.1:9/v1", OCTOS_PROFILE_LLM_API_KEY: "sk-profile-0123456789" }, async () => {
    const client = await createStructuredModelClient();
    delete process.env.OLL_ALLOW_LOCAL_LESSON_ENDPOINTS;
    const request = { label: "endpoint-test", turnId: "endpoint-test", prompt: "ok", systemPrompt: "JSON", responseSchema: { type: "object", properties: { ok: { type: "boolean" } } } };
    await assert.rejects(callStructuredModel(client, request), { code: "LESSON_ENDPOINT_NOT_ALLOWED" });
  });
});

test("a profile route never falls back to the server's provider, and speaks only Chat Completions", () => {
  const route = (env) => withEnvSync(env, () => resolveLessonModelRoute(process.env));
  // Octos names a model it cannot place in a family: the profile's route, not OLL_PROVIDER's.
  assert.throws(() => route({ OLL_PROVIDER: "openai-compatible", OCTOS_PROFILE_LLM_MODEL: "my-finetune" }), (error) => {
    assert.equal(error.code, "LESSON_MODEL_NOT_CONFIGURED");
    assert.match(error.message, /OCTOS_PROFILE_LLM_MODEL set, OCTOS_PROFILE_LLM_PROVIDER not/u);
    return true;
  });
  assert.throws(() => route({ OCTOS_PROFILE_LLM_CONFIG_REVISION: "r1", OCTOS_PROFILE_LLM_BASE_URL: "https://x.example/v1" }), { code: "LESSON_MODEL_NOT_CONFIGURED" });
  // No profile route at all: the server's own.
  assert.equal(route({ OLL_PROVIDER: "gemini" }).source, "env");
  for (const apiType of ["responses", "responses_ws", "oasp", "anthropic", "something-new"]) {
    assert.throws(() => route({ OCTOS_PROFILE_LLM_PROVIDER: "openai", OCTOS_PROFILE_LLM_MODEL: "gpt-x", OCTOS_PROFILE_LLM_API_TYPE: apiType }), (error) => {
      assert.equal(error.code, "LESSON_MODEL_UNSUPPORTED");
      assert.match(error.message, new RegExp(`API type ${apiType}`, "u"));
      return true;
    });
  }
  assert.equal(route({ OCTOS_PROFILE_LLM_PROVIDER: "openai", OCTOS_PROFILE_LLM_MODEL: "gpt-x", OCTOS_PROFILE_LLM_API_TYPE: "openai" }).provider, "openai-compatible");
  assert.equal(route({ OCTOS_PROFILE_LLM_PROVIDER: "dashscope", OCTOS_PROFILE_LLM_MODEL: "qwen3.8-flash" }).provider, "openai-compatible");
});

function withEnvSync(values, run) {
  const saved = Object.fromEntries([...names, ...Object.keys(values)].map((name) => [name, process.env[name]]));
  try {
    for (const name of Object.keys(saved)) delete process.env[name];
    Object.assign(process.env, values);
    return run();
  } finally {
    for (const [name, value] of Object.entries(saved)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
  }
}
