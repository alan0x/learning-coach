// Network details in transport error text (2026-12-20): a connection, DNS, TLS or proxy error's text keeps its class,
// cause code and what failed, but never an address, port, host name, URL or credential; other errors keep their text.
// Every value below is synthetic (documentation ranges, .example/.test names, placeholder keys) or local loopback.
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:net";
import { build } from "esbuild";
import { createStructuredModelClient, callStructuredModel } from "../main";

const bundle = await build({ entryPoints: ["src/transport-facts.ts"], bundle: true, platform: "node", format: "esm", write: false, logLevel: "silent" });
const { withoutNetworkDetails, isNetworkError, transportFacts } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`);

// Anything that must never reach a trace: dotted quads, IPv6 groups, ports after an address or host, URLs with a host,
// the synthetic credentials and host names used here.
const LEAK = /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}|[0-9a-f]{1,4}::|::[0-9a-f]{1,4}|:\/\/(?!\[url\])|s3cr3t|SYNTHETIC-KEY|synthetic\.token|\.example\b|\.test\b|\.internal\b|localhost|:7890|:8443|:1080|50443|65000|\buser[:@]/iu;

const CASES = [
  ["fetch failed: cause=ECONNREFUSED: connect ECONNREFUSED 127.0.0.1:52811", "fetch failed: cause=ECONNREFUSED: connect ECONNREFUSED [loopback address]"],
  ["connect ECONNREFUSED 10.20.30.40:7890", "connect ECONNREFUSED [private address]"],
  ["connect ETIMEDOUT 203.0.113.9:443", "connect ETIMEDOUT [public address]"],
  ["connect ECONNREFUSED 198.18.0.7:443", "connect ECONNREFUSED [benchmark_or_fake_ip address]"],
  ["connect ECONNREFUSED ::1:443", "connect ECONNREFUSED [loopback address]"],
  ["connect ECONNREFUSED [fe80::1%en0]:7890", "connect ECONNREFUSED [link_local address]"],
  ["connect EHOSTUNREACH fd12:3456::1", "connect EHOSTUNREACH [private address]"],
  ["connect ENETUNREACH 2001:db8::7:443", "connect ENETUNREACH [public address]"],
  ["connect ETIMEDOUT ::ffff:10.1.2.3:443", "connect ETIMEDOUT [private address]"],
  ["getaddrinfo ENOTFOUND proxy.corp.internal", "getaddrinfo ENOTFOUND [host]"],
  ["getaddrinfo EAI_AGAIN api.example.test", "getaddrinfo EAI_AGAIN [host]"],
  ["Connect Timeout Error (attempted address: api.example.test:443, timeout: 10000ms)", "Connect Timeout Error (attempted address: [host], timeout: 10000ms)"],
  ["Proxy http://user:s3cr3t@10.0.0.5:7890/ refused the tunnel", "Proxy http://[url] refused the tunnel"],
  ["request to https://api.example.test/v1beta/models/m:generateContent?key=SYNTHETIC-KEY-0000 failed", "request to https://[url] failed"],
  ["proxy auth user:s3cr3t@10.9.8.7:1080 rejected", "proxy auth [credentials]@[private address] rejected"],
  ["Proxy-Authorization: Basic dXNlcjpzM2NyM3Q= rejected", "Proxy-Authorization: [redacted] rejected"],
  ["upstream said Bearer synthetic.token.value is invalid", "upstream said Bearer [redacted] is invalid"],
  ["key=SYNTHETIC-KEY-0000&alt=sse", "key=[redacted]&alt=sse"],
  ["Hostname/IP does not match certificate's altnames: Host: edge.internal.example. is not in the cert's altnames: DNS:*.example.test", "Hostname/IP does not match certificate's altnames: Host: [host] is not in the cert's altnames: DNS:[host]"],
  ["connect ECONNREFUSED localhost:5203", "connect ECONNREFUSED [loopback address]"],
  // Review 2026-12-20: unbracketed IPv6 with a five-digit port (or a port after all eight groups), and credentials
  // before a host name or address.
  ["connect ECONNREFUSED 2001:db8::7:50443", "connect ECONNREFUSED [public address]"],
  ["connect ECONNREFUSED fd12:3456::1:65000", "connect ECONNREFUSED [private address]"],
  ["connect ETIMEDOUT fe80::1%en0:50443", "connect ETIMEDOUT [link_local address]"],
  ["connect ECONNREFUSED 2001:db8:0:0:0:0:0:7:443", "connect ECONNREFUSED [public address]"],
  ["proxy user:s3cr3t@proxy.corp.internal:7890 refused the tunnel", "proxy [credentials]@[host] refused the tunnel"],
  ["proxy=user:s3cr3t@proxy.corp.internal:7890", "proxy=[credentials]@[host]"],
  ["tunnel via user@edge.example.test:8443 closed", "tunnel via [credentials]@[host] closed"],
  ["proxy user:s3cr3t@[fd00::5]:7890 refused", "proxy [credentials]@[private address] refused"],
  // What must stay: class, code and the words that say what failed.
  ["fetch failed: cause=UND_ERR_SOCKET: other side closed", "fetch failed: cause=UND_ERR_SOCKET: other side closed"],
  ["terminated: cause=UND_ERR_SOCKET: other side closed", "terminated: cause=UND_ERR_SOCKET: other side closed"],
  ["Client network socket disconnected before secure TLS connection was established", "Client network socket disconnected before secure TLS connection was established"],
  ["Headers Timeout Error after 300000 ms at 12:30:45", "Headers Timeout Error after 300000 ms at 12:30:45"],
];

test("network error text: addresses, ports, host names, URLs and credentials are replaced; class and code stay", () => {
  for (const [input, expected] of CASES) {
    const out = withoutNetworkDetails(input);
    assert.equal(out, expected, input);
    assert.doesNotMatch(out, LEAK, input);
  }
});

test("only network errors are redacted: validation and model-output errors keep their text", () => {
  const fetchFailed = new TypeError("fetch failed", { cause: Object.assign(new Error("connect ECONNREFUSED 10.20.30.40:7890"), { code: "ECONNREFUSED", syscall: "connect" }) });
  assert.equal(isNetworkError(fetchFailed), true);
  assert.equal(isNetworkError(new TypeError("terminated", { cause: Object.assign(new Error("other side closed"), { name: "SocketError", code: "UND_ERR_SOCKET" }) })), true);
  // Happy-eyeballs: the cause is an AggregateError whose members carry the codes and addresses.
  const aggregate = new AggregateError([Object.assign(new Error("connect ECONNREFUSED ::1:443"), { code: "ECONNREFUSED" }), Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:443"), { code: "ECONNREFUSED" })], "");
  assert.equal(isNetworkError(new TypeError("fetch failed", { cause: aggregate })), true);
  assert.equal(isNetworkError(Object.assign(new Error("getaddrinfo ENOTFOUND proxy.corp.internal"), { code: "ENOTFOUND", syscall: "getaddrinfo" })), true);
  // Coach's own errors and validation messages are not network errors, so their text (a quoted 1.2.3.4, a URL a
  // model wrote) is kept for diagnosis.
  const validation = Object.assign(new Error("section 2 board item 3: \"1.2.3.4\" is not a number; see https://docs.example.test/schema"), { code: "LESSON_PLAN_INVALID" });
  assert.equal(isNetworkError(validation), false);
  assert.equal(isNetworkError(Object.assign(new Error("Gemini reply was empty"), { code: "MODEL_RESPONSE_FAILED" })), false);
  assert.equal(isNetworkError(new SyntaxError("Unexpected token } in JSON at position 10")), false);
  assert.equal(isNetworkError("fetch failed"), false);
});

test("the structured transport facts never pass an address as a name, code or family", () => {
  const cause = Object.assign(new Error("x"), { name: "10.0.0.1:443", code: "proxy.corp.internal:7890", socket: { remoteAddress: "10.0.0.1", remoteFamily: "10.0.0.1", bytesWritten: 1, bytesRead: 0 } });
  const facts = transportFacts(Object.assign(new TypeError("fetch failed"), { cause }));
  assert.deepEqual(facts, { error_name: "TypeError", socket_bytes_written_total: 1, socket_bytes_read_total: 0, peer_class: "private" });
  const lower = transportFacts(Object.assign(new TypeError("fetch failed"), { cause: { code: "econnrefused 127.0.0.1" } }));
  assert.deepEqual(lower, { error_name: "TypeError" });
});

// Real loopback faults and synthetic fetch failures through Coach's model call: the trace line's `error`, the
// surfaced error's message and the new fields carry no address, port, host or credential; the code is unchanged.
const names = ["OLL_PROVIDER", "OLL_MODEL", "GEMINI_API_KEY", "GEMINI_BASE_URL", "OCTOS_PROFILE_LLM_PROVIDER", "OCTOS_PROFILE_LLM_MODEL", "OCTOS_PROFILE_LLM_BASE_URL", "OLL_MODEL_REQUEST_ATTEMPTS", "OLL_TIMEOUT_MS", "OLL_TOTAL_TIMEOUT_MS"];
async function withEnv(values, run) {
  const saved = Object.fromEntries(names.map((k) => [k, process.env[k]]));
  try {
    for (const k of names) delete process.env[k];
    Object.assign(process.env, values);
    return await run();
  } finally { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
}
function capture(t) {
  const logs = [];
  t.mock.method(process.stderr, "write", (chunk) => { logs.push(String(chunk)); return true; });
  return () => logs.filter((x) => x.startsWith("learning-coach: {")).map((x) => JSON.parse(x.slice(16)));
}
const request = () => ({ label: "lesson-plan-section", turnId: "redaction-test", prompt: "Return ok", systemPrompt: "JSON only", responseSchema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] } });
async function closedPort() { const s = createServer(); await new Promise((r) => s.listen(0, "127.0.0.1", r)); const { port } = s.address(); await new Promise((r) => s.close(r)); return port; }
const ENV = { OCTOS_PROFILE_LLM_PROVIDER: "google", OCTOS_PROFILE_LLM_MODEL: "gemini-test", GEMINI_API_KEY: "fixture-key-0000" };

test("connection refused on loopback: trace and surfaced error keep ECONNREFUSED but not the address or port", async (t) => {
  const events = capture(t);
  const port = await closedPort();
  let thrown;
  await withEnv({ ...ENV, GEMINI_BASE_URL: `http://127.0.0.1:${port}`, OLL_MODEL_REQUEST_ATTEMPTS: "1" }, async () => {
    thrown = await callStructuredModel(await createStructuredModelClient(), request()).then(() => undefined, (e) => e);
  });
  assert.equal(thrown?.code, "GEMINI_TRANSPORT_FAILED");
  const transport = events().find((e) => e.stage === "model-transport");
  const failed = events().find((e) => e.stage === "model-call" && e.status === "failed");
  assert.equal(failed.error_code, "GEMINI_TRANSPORT_FAILED");
  for (const text of [transport.error, thrown.message]) {
    assert.match(text, /ECONNREFUSED/u);
    assert.match(text, /\[loopback address\]/u);
    assert.doesNotMatch(text, new RegExp(`127\\.0\\.0\\.1|:${port}\\b`, "u"));
  }
  assert.equal(transport.cause_code, "ECONNREFUSED");
  assert.equal(transport.phase, "before_headers");
  assert.doesNotMatch(JSON.stringify(events()), new RegExp(`127\\.0\\.0\\.1|:${port}\\b|fixture-key-0000`, "u"));
});

test("synthetic DNS, proxy, IPv6 and nested failures: redacted in trace and surfaced error; codes and retry policy unchanged", async (t) => {
  const failures = [
    ["ENOTFOUND", Object.assign(new Error("getaddrinfo ENOTFOUND proxy.corp.internal"), { code: "ENOTFOUND", syscall: "getaddrinfo", hostname: "proxy.corp.internal" })],
    ["ECONNREFUSED", Object.assign(new Error("connect ECONNREFUSED [fe80::1%en0]:7890"), { code: "ECONNREFUSED", syscall: "connect", address: "fe80::1", port: 7890 })],
    ["UND_ERR_SOCKET", Object.assign(new Error("Proxy http://user:s3cr3t@10.0.0.5:7890/ closed the tunnel"), { name: "SocketError", code: "UND_ERR_SOCKET" })],
    ["ECONNREFUSED", new AggregateError([Object.assign(new Error("connect ECONNREFUSED 10.20.30.40:443"), { code: "ECONNREFUSED" })], "connect ECONNREFUSED 10.20.30.40:443")],
  ];
  for (const [code, cause] of failures) {
    if (cause instanceof AggregateError) cause.code = code;
    const events = capture(t);
    let calls = 0;
    t.mock.method(globalThis, "fetch", async () => { calls += 1; throw new TypeError("fetch failed", { cause }); });
    let thrown;
    await withEnv({ ...ENV, GEMINI_BASE_URL: "http://127.0.0.1:9", OLL_MODEL_REQUEST_ATTEMPTS: "2" }, async () => {
      thrown = await callStructuredModel(await createStructuredModelClient(), request()).then(() => undefined, (e) => e);
    });
    t.mock.restoreAll();
    assert.equal(thrown?.code, "GEMINI_TRANSPORT_FAILED", code);
    assert.equal(calls, 2, `${code}: a transport error is still retried by Coach's own policy`);
    const lines = events().filter((e) => e.stage === "model-transport");
    assert.deepEqual(lines.map((e) => e.status), ["retrying", "failed"], code);
    for (const text of [...lines.map((e) => e.error), thrown.message]) {
      assert.match(text, new RegExp(code, "u"));
      assert.doesNotMatch(text, LEAK, text);
    }
    assert.doesNotMatch(JSON.stringify(events()), LEAK, code);
  }
});

// Review 2026-12-20: a cause code that is not a well-formed code (an address, a host:port, lower case, spaces) is
// omitted from every output, transport_code and the surfaced message included, as from the structured cause_code.
test("unsafe cause codes are omitted from transport_code, cause_code, the trace text and the surfaced error", async (t) => {
  const unsafe = ["10.20.30.40:7890", "proxy.corp.internal:7890", "econnrefused 127.0.0.1", "ECONNREFUSED 10.20.30.40", "2001:db8::7:50443", "user:s3cr3t@proxy.corp.internal"];
  for (const code of unsafe) {
    const events = capture(t);
    let calls = 0;
    const cause = Object.assign(new Error("connect ECONNREFUSED 10.20.30.40:7890"), { code, syscall: "connect" });
    t.mock.method(globalThis, "fetch", async () => { calls += 1; throw new TypeError("fetch failed", { cause }); });
    let thrown;
    await withEnv({ ...ENV, GEMINI_BASE_URL: "http://127.0.0.1:9", OLL_MODEL_REQUEST_ATTEMPTS: "2" }, async () => {
      thrown = await callStructuredModel(await createStructuredModelClient(), request()).then(() => undefined, (e) => e);
    });
    t.mock.restoreAll();
    assert.equal(thrown?.code, "GEMINI_TRANSPORT_FAILED", code);
    assert.equal(calls, 2, `${code}: Coach's own retry unchanged`);
    const lines = events().filter((e) => e.stage === "model-transport");
    assert.deepEqual(lines.map((e) => e.status), ["retrying", "failed"], code);
    for (const line of lines) {
      assert.equal(line.transport_code, undefined, code);
      assert.equal(line.cause_code, undefined, code);
      assert.doesNotMatch(line.error, /cause=/u, code);
    }
    assert.equal(thrown.message, "Gemini API lesson-plan-section transport failed: fetch failed: connect ECONNREFUSED [private address]", code);
    assert.doesNotMatch(JSON.stringify(events()), LEAK, code);
    assert.ok(!JSON.stringify(events()).includes(code), code);
  }
  // A well-formed code is still reported in all three places.
  const events = capture(t);
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("fetch failed", { cause: Object.assign(new Error("connect ECONNREFUSED 10.20.30.40:7890"), { code: "ECONNREFUSED", syscall: "connect" }) }); });
  let thrown;
  await withEnv({ ...ENV, GEMINI_BASE_URL: "http://127.0.0.1:9", OLL_MODEL_REQUEST_ATTEMPTS: "1" }, async () => {
    thrown = await callStructuredModel(await createStructuredModelClient(), request()).then(() => undefined, (e) => e);
  });
  t.mock.restoreAll();
  const line = events().find((e) => e.stage === "model-transport");
  assert.equal(line.transport_code, "ECONNREFUSED");
  assert.equal(line.cause_code, "ECONNREFUSED");
  assert.equal(thrown.message, "Gemini API lesson-plan-section transport failed (ECONNREFUSED): fetch failed: cause=ECONNREFUSED: connect ECONNREFUSED [private address]");
});
