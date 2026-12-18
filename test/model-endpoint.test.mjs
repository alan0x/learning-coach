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
  isOfficialProviderOrigin, OFFICIAL_PROVIDER_HOSTS, publicOnlyLookup, publicOnlyRequest, resolveLessonModelRoute,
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
  assert.equal(await checkEndpoint("https://rebind.example/v1", resolver({ "rebind.example": ["10.0.0.5"] }), () => {}), "its host resolves to an address that is not public");
  assert.equal(await checkEndpoint("https://empty.example/v1", resolver({ "empty.example": [] }), () => {}), "its host resolves to no address");
  // A request through the check never connects to the private address: it fails in the lookup.
  await assert.rejects(publicOnlyRequest("https://rebind.example/v1/chat/completions", { method: "POST", headers: {}, body: "{}" }, { resolve: resolver({ "rebind.example": ["10.0.0.5"] }) }), EndpointRefusedError);
  await assert.rejects(publicOnlyRequest("http://93.184.216.34/v1", { method: "GET", headers: {} }), EndpointRefusedError);
});

// A proxy's fake-IP DNS (Clash, Surge) answers every name with 198.18.0.0/15 or fc00::/7. Those two ranges are accepted
// for an official provider's https origin only; a custom name, and every other non-public address, is refused.
test("a proxy's fake-IP answer is accepted for an official provider origin only", async () => {
  const quiet = () => {};
  const fake = (host, ...addresses) => resolver({ [host]: addresses });
  const allowed = [
    ["https://generativelanguage.googleapis.com/v1beta/models/m:streamGenerateContent", "198.18.0.66"],
    ["https://us-central1-aiplatform.googleapis.com/v1beta1/projects/p", "198.19.255.1"],
    ["https://oauth2.googleapis.com/token", "fdfe:dcba:9876::7"],
    ["https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions", "198.18.0.123"],
    ["https://API.OpenAI.com./v1/chat/completions", "::ffff:198.18.0.9"],
    ["https://ark.cn-beijing.volces.com/api/v3/chat/completions", "198.18.1.2"],
  ];
  for (const [url, address] of allowed) {
    assert.equal(isOfficialProviderOrigin(url), true, url);
    assert.equal(await checkEndpoint(url, fake(new URL(url).hostname.replace(/\.$/u, ""), address), quiet), undefined, url);
  }
  for (const host of OFFICIAL_PROVIDER_HOSTS) assert.equal(isOfficialProviderOrigin(`https://${host}/v1`), true, host);
  // An official host whose answer is loopback, a LAN, link-local or metadata, unspecified, NAT64 or mapped: refused,
  // alone or beside a fake-IP address.
  for (const address of ["127.0.0.1", "::1", "10.0.0.5", "172.16.0.1", "192.168.1.1", "169.254.169.254", "fe80::1", "0.0.0.0", "100.64.0.1", "64:ff9b::a00:5", "::ffff:10.0.0.5"]) {
    for (const answer of [[address], ["198.18.0.66", address]]) {
      assert.equal(await checkEndpoint("https://generativelanguage.googleapis.com/v1beta", fake("generativelanguage.googleapis.com", ...answer), quiet), "its host resolves to an address that is not public", answer.join(","));
    }
  }
  // A custom name: a fake-IP or private answer is refused, as are names that only look like an official one, and an
  // official host on another port or with credentials.
  for (const url of [
    "https://models.example.com/v1", "https://evilgoogleapis.com/v1", "https://googleapis.com.evil.example/v1",
    "https://api.openai.com.evil.example/v1", "https://openai.com/v1", "https://api.openai.com:8443/v1",
  ]) {
    assert.equal(isOfficialProviderOrigin(url), false, url);
    const host = new URL(url).hostname;
    for (const address of ["198.18.0.7", "fdfe:dcba:9876::7", "10.0.0.5"]) {
      assert.equal(await checkEndpoint(url, fake(host, address), quiet), "its host resolves to an address that is not public", `${url} ${address}`);
    }
  }
  assert.equal(isOfficialProviderOrigin("https://user:pw@api.openai.com/v1"), false);
  assert.equal(isOfficialProviderOrigin("http://api.openai.com/v1"), false);
  // http and a literal fake-IP address stay refused before any lookup.
  assert.equal(endpointRefusal("http://generativelanguage.googleapis.com/v1beta"), "it is not https");
  assert.equal(endpointRefusal("https://198.18.0.66/v1beta"), "its host is not a public address");
  // The connection's own lookup (no network here): fake-IP addresses pass only when allowed, other private ones never.
  const call = (allowProxyFakeIp, ...addresses) => new Promise((done) =>
    publicOnlyLookup(fake("h.example", ...addresses), { allowProxyFakeIp, log: quiet })("h.example", { all: true }, (error, list) => done(error ?? list)));
  assert.deepEqual(await call(true, "198.18.0.9", "fdfe:dcba:9876::7"), [{ address: "198.18.0.9", family: 4 }, { address: "fdfe:dcba:9876::7", family: 6 }]);
  assert.ok(await call(false, "198.18.0.9") instanceof EndpointRefusedError);
  assert.ok(await call(true, "198.18.0.9", "10.0.0.5") instanceof EndpointRefusedError);
  // A request to a custom name with a fake-IP answer fails in the lookup, before any connection.
  await assert.rejects(publicOnlyRequest("https://models.example.com/v1/models", { method: "GET", headers: {} }, { resolve: fake("models.example.com", "198.18.0.9"), log: quiet }), EndpointRefusedError);
});

test("the address a refused name resolved to goes to the log only, never into the error", async () => {
  const logged = [];
  const log = (entry) => logged.push(entry);
  const refusal = await checkEndpoint("https://rebind.example/v1", resolver({ "rebind.example": ["93.184.216.34", "10.0.0.5"] }), log);
  assert.equal(refusal, "its host resolves to an address that is not public");
  assert.deepEqual(logged, [{ host: "rebind.example", resolved: "10.0.0.5" }]);
  const error = await publicOnlyRequest("https://api.example/v1", { method: "GET", headers: {} }, { resolve: resolver({ "api.example": ["198.18.0.7"] }), log }).catch((each) => each);
  assert.ok(error instanceof EndpointRefusedError);
  assert.equal(error.message, "api.example resolves to an address that is not public");
  assert.doesNotMatch(error.message, /198\.18/u);
  assert.deepEqual(logged[1], { host: "api.example", resolved: "198.18.0.7" });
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
  // Vertex's token request goes to the service account's token_uri, which is checked when connecting.
  const { generateKeyPairSync } = await import("node:crypto");
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
  const account = { type: "service_account", project_id: "p", client_email: "sa@p.iam.gserviceaccount.com", private_key: privateKey, token_uri: "https://169.254.169.254/token" };
  await withEnv({ OLL_PROVIDER: "vertex", VERTEX_SA_JSON: JSON.stringify(account) }, () => assert.rejects(createStructuredModelClient(), { code: "LESSON_ENDPOINT_NOT_ALLOWED" }));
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
  // Outside a profile (the CLI, evaluations): the server's own. A profile with no model (Octos exports only its
  // revision) is refused, not sent on the server's route (owner ruling 2026-12-15).
  assert.equal(route({ OLL_PROVIDER: "gemini" }).source, "env");
  assert.throws(() => route({ OLL_PROVIDER: "gemini", OCTOS_PROFILE_LLM_CONFIG_REVISION: "r1" }), { code: "LESSON_MODEL_NOT_CONFIGURED" });
  // A profile's Vertex model, under any of its names, only where local endpoints are allowed; the server's own
  // Vertex route (the default outside a profile) is unchanged.
  for (const family of ["vertex", "Vertex-AI", "vertexai"]) {
    assert.throws(() => route({ OCTOS_PROFILE_LLM_PROVIDER: family, OCTOS_PROFILE_LLM_MODEL: "gemini-x" }), (error) => {
      assert.equal(error.code, "LESSON_MODEL_UNSUPPORTED");
      assert.match(error.message, /OLL_ALLOW_LOCAL_LESSON_ENDPOINTS=1/u);
      return true;
    });
    assert.equal(route({ OCTOS_PROFILE_LLM_PROVIDER: family, OCTOS_PROFILE_LLM_MODEL: "gemini-x", OLL_ALLOW_LOCAL_LESSON_ENDPOINTS: "1" }).provider, "vertex");
  }
  assert.equal(route({}).provider, "vertex");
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

// Every model request goes through Node's http client (modelFetch), with or without the address check. A timeout or a
// cancel must read as fetch's did: before the reply's headers and in the middle of its stream.
test("over the model transport a timeout is a request timeout and a cancel is a cancel, before headers and mid-stream", async () => {
  const { createServer: createHttpServer } = await import("node:http");
  const received = [];
  const server = createHttpServer((request, response) => {
    received.push(request.url);
    request.resume();
    if (request.url.includes("no-headers") || request.url.includes("models/no-headers")) return;
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.write(request.url.includes("chat/completions")
      ? 'data: {"choices":[{"delta":{"content":"{\\"ok\\""}}]}\n\n'
      : 'data: {"candidates":[{"content":{"parts":[{"text":"{\\"ok\\""}]}}]}\n\n');
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (extra = {}) => ({ label: "transport-test", turnId: "transport-test", prompt: "ok", systemPrompt: "JSON", responseSchema: { type: "object", properties: { ok: { type: "boolean" } } }, ...extra });
  const local = { OLL_ALLOW_LOCAL_LESSON_ENDPOINTS: "1", OLL_TIMEOUT_MS: "300", OLL_MODEL_REQUEST_ATTEMPTS: "2" };
  const openAi = (path) => ({ ...local, OCTOS_PROFILE_LLM_PROVIDER: "dashscope", OCTOS_PROFILE_LLM_MODEL: "qwen3.8-flash", OCTOS_PROFILE_LLM_BASE_URL: `${base}/${path}`, OCTOS_PROFILE_LLM_API_KEY: "sk-profile-0123456789" });
  const gemini = (model) => ({ ...local, OLL_PROVIDER: "gemini", OLL_MODEL: model, GEMINI_BASE_URL: base, GEMINI_API_KEY: "gm-env-0123456789" });
  try {
    for (const [env, code] of [
      [openAi("no-headers/v1"), "OPENAI_COMPATIBLE_REQUEST_TIMEOUT"],
      [openAi("stalls/v1"), "OPENAI_COMPATIBLE_REQUEST_TIMEOUT"],
      [gemini("no-headers"), "GEMINI_REQUEST_TIMEOUT"],
      [gemini("stalls"), "GEMINI_REQUEST_TIMEOUT"],
    ]) {
      received.length = 0;
      await withEnv(env, async () => assert.rejects(callStructuredModel(await createStructuredModelClient(), request()), { code }));
      assert.equal(received.length, 1, `${code} after ${received.join(", ")}: a timeout is not retried`);
    }
    await withEnv({ ...openAi("stalls/v1"), OLL_TIMEOUT_MS: "5000" }, async () => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 150);
      await assert.rejects(callStructuredModel(await createStructuredModelClient(), request({ signal: controller.signal })), { code: "MODEL_REQUEST_CANCELLED" });
    });
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
});
