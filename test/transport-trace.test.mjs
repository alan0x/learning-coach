// Transport diagnostics (2026-12-20): a failed model request's trace says what happened on the connection, with
// sanitized facts only, and the surfaced error codes, retry policy and deadlines stay as they were.
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { build } from "esbuild";
import { createStructuredModelClient, callStructuredModel } from "../main";

const bundle = await build({ entryPoints: ["src/transport-facts.ts"], bundle: true, platform: "node", format: "esm", write: false, logLevel: "silent" });
const { peerClass, transportFacts } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`);

const names = ["OLL_PROVIDER", "OLL_MODEL", "GEMINI_API_KEY", "GEMINI_BASE_URL", "OCTOS_PROFILE_LLM_PROVIDER", "OCTOS_PROFILE_LLM_MODEL", "OCTOS_PROFILE_LLM_BASE_URL", "OLL_MODEL_REQUEST_ATTEMPTS", "OLL_TIMEOUT_MS", "OLL_TOTAL_TIMEOUT_MS"];
async function withEnv(values, run) {
  const saved = Object.fromEntries(names.map((k) => [k, process.env[k]]));
  try {
    for (const k of names) delete process.env[k];
    Object.assign(process.env, values);
    return await run();
  } finally { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
}
const request = (label = "lesson-plan-section") => ({ label, turnId: "transport-test", prompt: "Return ok", systemPrompt: "JSON only", responseSchema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] } });
const OK = JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"ok":true}' }] } }] });

// steps: one per request: "ok", "503", "400", "fin" (close before headers), "rst", "partial" (headers, half a body,
// close), "hang".
async function fixture(steps, env, run) {
  let served = 0;
  const server = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      const step = steps[served++] ?? "ok";
      if (step === "fin") return setTimeout(() => req.socket.end(), 20);
      if (step === "rst") return setTimeout(() => req.socket.resetAndDestroy(), 20);
      if (step === "hang") return;
      if (step === "partial") { res.writeHead(200, { "content-type": "application/json" }); res.write(OK.slice(0, 20)); return setTimeout(() => req.socket.destroy(), 20); }
      const code = step === "503" ? 503 : step === "400" ? 400 : 200;
      res.writeHead(code, { "content-type": "application/json", "retry-after": "0.001" });
      res.end(code === 200 ? OK : `{"error":{"message":"${code === 503 ? "busy" : "bad request"}"}}`);
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    return await withEnv({ OCTOS_PROFILE_LLM_PROVIDER: "google", OCTOS_PROFILE_LLM_MODEL: "gemini-test", GEMINI_API_KEY: "fixture-key", GEMINI_BASE_URL: base, ...env }, () => run(() => served));
  } finally { server.closeAllConnections(); await new Promise((r) => server.close(r)); }
}
function capture(t) {
  const logs = [];
  t.mock.method(process.stderr, "write", (chunk) => { logs.push(String(chunk)); return true; });
  return () => logs.filter((x) => x.startsWith("learning-coach: {")).map((x) => JSON.parse(x.slice(16)));
}
const NEW_FIELDS = ["phase", "headers_received", "attempt_elapsed_ms", "remaining_deadline_ms", "aborted_by", "error_name", "cause_name", "cause_code", "socket_bytes_written_total", "socket_bytes_read_total", "peer_class", "peer_family", "headers_ms", "transport_history", "http_status", "request_attempt", "elapsed_ms"];
function assertSanitized(entry) {
  const added = Object.fromEntries(Object.entries(entry).filter(([k]) => NEW_FIELDS.includes(k)));
  const text = JSON.stringify(added);
  assert.doesNotMatch(text, /\d+\.\d+\.\d+\.\d+|fixture-key|http:|::1/u, "no address, URL or key in the new fields");
}

test("peer addresses are reduced to a coarse class", () => {
  assert.equal(peerClass("127.0.0.1"), "loopback");
  assert.equal(peerClass("::1"), "loopback");
  assert.equal(peerClass("::ffff:10.2.3.4"), "private");
  assert.equal(peerClass("172.20.0.1"), "private");
  assert.equal(peerClass("192.168.1.1"), "private");
  assert.equal(peerClass("198.18.0.7"), "benchmark_or_fake_ip");
  assert.equal(peerClass("100.70.0.1"), "shared_cgnat");
  assert.equal(peerClass("169.254.3.3"), "link_local");
  assert.equal(peerClass("fd12::1"), "private");
  assert.equal(peerClass("8.8.4.4"), "public");
  assert.equal(peerClass("2001:db8::1"), "public");
  assert.equal(peerClass(undefined), "unknown");
  assert.equal(peerClass("999.1.1.1"), "unknown");
});

test("transport facts keep names, codes and counters only", () => {
  const cause = Object.assign(new Error("other side closed 10.0.0.1:443"), { name: "SocketError", code: "UND_ERR_SOCKET", socket: { remoteAddress: "10.0.0.1", remotePort: 443, localAddress: "192.168.1.2", localPort: 5555, remoteFamily: "IPv4", bytesWritten: 17267, bytesRead: 0 } });
  const facts = transportFacts(Object.assign(new TypeError("fetch failed"), { cause }));
  assert.deepEqual(facts, { error_name: "TypeError", cause_name: "SocketError", cause_code: "UND_ERR_SOCKET", socket_bytes_written_total: 17267, socket_bytes_read_total: 0, peer_class: "private", peer_family: "IPv4" });
  assert.deepEqual(transportFacts(Object.assign(new TypeError("fetch failed"), { cause: { code: "has space; and a host.example:443/x?key=1" } })), { error_name: "TypeError" });
  assert.deepEqual(transportFacts("text"), { error_name: "non_error" });
});

test("a close before headers is traced with its sanitized facts; code and policy unchanged", async (t) => {
  const events = capture(t);
  await fixture(["fin"], { OLL_MODEL_REQUEST_ATTEMPTS: "1" }, async (served) => {
    await assert.rejects(callStructuredModel(await createStructuredModelClient(), request()), { code: "GEMINI_TRANSPORT_FAILED" });
    assert.equal(served(), 1);
  });
  const transport = events().find((e) => e.stage === "model-transport");
  assert.equal(transport.status, "failed");
  assert.equal(transport.transport_code, "UND_ERR_SOCKET");
  assert.equal(transport.phase, "before_headers");
  assert.equal(transport.headers_received, false);
  assert.equal(transport.cause_code, "UND_ERR_SOCKET");
  assert.equal(transport.socket_bytes_read_total, 0);
  assert.ok(transport.socket_bytes_written_total > 0);
  assert.equal(transport.peer_class, "loopback");
  assert.ok(transport.remaining_deadline_ms > 100_000 && transport.remaining_deadline_ms <= 180_000);
  assert.equal(transport.aborted_by, undefined);
  assertSanitized(transport);
  const failed = events().find((e) => e.stage === "model-call" && e.status === "failed");
  assert.equal(failed.headers_received, false);
  assert.equal(failed.transport_history.length, 1);
  assertSanitized(failed);
});

test("a reset before headers is traced as ECONNRESET", async (t) => {
  const events = capture(t);
  await fixture(["rst"], { OLL_MODEL_REQUEST_ATTEMPTS: "1" }, async () => {
    await assert.rejects(callStructuredModel(await createStructuredModelClient(), request()), { code: "GEMINI_TRANSPORT_FAILED" });
  });
  const transport = events().find((e) => e.stage === "model-transport");
  assert.equal(transport.cause_code, "ECONNRESET");
  assert.equal(transport.phase, "before_headers");
  assertSanitized(transport);
});

test("a recovered transport failure stays on the completed call's trace", async (t) => {
  const events = capture(t);
  await fixture(["fin", "ok"], { OLL_MODEL_REQUEST_ATTEMPTS: "2" }, async (served) => {
    assert.equal(await callStructuredModel(await createStructuredModelClient(), request()), '{"ok":true}');
    assert.equal(served(), 2);
  });
  const retrying = events().find((e) => e.stage === "model-transport");
  assert.equal(retrying.status, "retrying");
  const completed = events().find((e) => e.stage === "model-call" && e.status === "completed");
  assert.equal(completed.request_attempts, 2);
  assert.equal(completed.transport_history.length, 1);
  assert.equal(completed.transport_history[0].cause_code, "UND_ERR_SOCKET");
  assert.ok(Number.isInteger(completed.headers_ms));
  assertSanitized(completed);
});

test("a retry that runs out the shared deadline keeps the transport failure before it", async (t) => {
  const events = capture(t);
  await fixture(["fin", "hang"], { OLL_MODEL_REQUEST_ATTEMPTS: "2", OLL_TIMEOUT_MS: "600" }, async (served) => {
    await assert.rejects(callStructuredModel(await createStructuredModelClient(), request()), { code: "GEMINI_REQUEST_TIMEOUT" });
    assert.equal(served(), 2);
  });
  const failed = events().find((e) => e.stage === "model-call" && e.status === "failed");
  assert.equal(failed.error_code, "GEMINI_REQUEST_TIMEOUT");
  assert.deepEqual(failed.transport_history.map((h) => [h.request_attempt, h.cause_code ?? null, h.aborted_by ?? null]), [[1, "UND_ERR_SOCKET", null], [2, null, "deadline"]]);
  assert.equal(failed.transport_history[1].remaining_deadline_ms, 0);
});

test("a reply cut off after its headers is traced as a body failure and not retried", async (t) => {
  const events = capture(t);
  await fixture(["partial", "ok"], { OLL_MODEL_REQUEST_ATTEMPTS: "3" }, async (served) => {
    await assert.rejects(callStructuredModel(await createStructuredModelClient(), request()));
    assert.equal(served(), 1, "a body failure is not retried (unchanged policy)");
  });
  const transport = events().find((e) => e.stage === "model-transport");
  assert.equal(transport.phase, "body");
  assert.equal(transport.headers_received, true);
  assert.equal(transport.http_status, 200);
  assert.ok(Number.isInteger(transport.headers_ms));
  assert.equal(transport.cause_code, "UND_ERR_SOCKET");
  assert.ok(transport.socket_bytes_read_total > 0);
  assertSanitized(transport);
  const failed = events().find((e) => e.stage === "model-call" && e.status === "failed");
  assert.equal(failed.error_code, "MODEL_RESPONSE_FAILED", "surfaced code unchanged");
  assert.equal(failed.headers_received, true);
});

test("a success records its time to headers; HTTP retry policy is unchanged", async (t) => {
  const events = capture(t);
  await fixture(["503", "ok"], { OLL_MODEL_REQUEST_ATTEMPTS: "2" }, async (served) => {
    assert.equal(await callStructuredModel(await createStructuredModelClient(), request()), '{"ok":true}');
    assert.equal(served(), 2);
  });
  const completed = events().find((e) => e.stage === "model-call" && e.status === "completed");
  assert.ok(Number.isInteger(completed.headers_ms));
  assert.equal(completed.transport_history, undefined, "an HTTP error reply is not a transport failure");
  assert.equal(events().some((e) => e.stage === "model-transport"), false);
});

// Final-attempt diagnostics (2026-12-20 review): the model-call line's http_status and headers_received describe the
// final attempt only; a retried HTTP reply before it is listed in http_retries, transport failures in transport_history.
test("a retried 503 followed by a close before headers: the final line reports no status and no headers", async (t) => {
  const events = capture(t);
  await fixture(["503", "fin"], { OLL_MODEL_REQUEST_ATTEMPTS: "2" }, async (served) => {
    await assert.rejects(callStructuredModel(await createStructuredModelClient(), request()), { code: "GEMINI_TRANSPORT_FAILED" });
    assert.equal(served(), 2, "HTTP retry policy unchanged: the 503 is retried once");
  });
  const transport = events().filter((e) => e.stage === "model-transport");
  assert.deepEqual(transport.map((e) => [e.status, e.request_attempt, e.phase, e.headers_received]), [["failed", 2, "before_headers", false]]);
  const failed = events().find((e) => e.stage === "model-call" && e.status === "failed");
  assert.equal(failed.http_status, null, "the final attempt returned no HTTP status");
  assert.equal(failed.headers_received, false, "the final attempt received no headers");
  assert.equal(failed.error_code, "GEMINI_TRANSPORT_FAILED");
  assert.deepEqual(failed.http_retries.map((r) => [r.request_attempt, r.http_status]), [[1, 503]]);
  assert.ok(Number.isInteger(failed.http_retries[0].headers_ms));
  assert.deepEqual(failed.transport_history.map((h) => [h.request_attempt, h.phase, h.headers_received]), [[2, "before_headers", false]]);
  assertSanitized(failed);
});

test("a close before headers followed by success: the final line reports the success's status and headers", async (t) => {
  const events = capture(t);
  await fixture(["fin", "ok"], { OLL_MODEL_REQUEST_ATTEMPTS: "2" }, async (served) => {
    assert.equal(await callStructuredModel(await createStructuredModelClient(), request()), '{"ok":true}');
    assert.equal(served(), 2);
  });
  const completed = events().find((e) => e.stage === "model-call" && e.status === "completed");
  assert.equal(completed.http_status, 200);
  assert.equal(completed.request_attempts, 2);
  assert.ok(Number.isInteger(completed.headers_ms));
  assert.deepEqual(completed.transport_history.map((h) => [h.request_attempt, h.phase]), [[1, "before_headers"]]);
  assert.equal(completed.http_retries, undefined);
});

test("ordinary requests keep their final-line status: success, retried success, exhausted 503, plain 400", async (t) => {
  const cases = [
    [["ok"], 1, { status: "completed", http_status: 200, http_retries: [] }],
    [["503", "ok"], 2, { status: "completed", http_status: 200, http_retries: [[1, 503]] }],
    [["503", "503"], 2, { status: "failed", http_status: 503, headers_received: true, http_retries: [[1, 503]], error: true }],
    [["400"], 1, { status: "failed", http_status: 400, headers_received: true, http_retries: [], error: true }],
  ];
  for (const [steps, servedCount, want] of cases) {
    const events = capture(t);
    await fixture(steps, { OLL_MODEL_REQUEST_ATTEMPTS: "2" }, async (served) => {
      const call = callStructuredModel(await createStructuredModelClient(), request());
      if (want.error) await assert.rejects(call); else assert.equal(await call, '{"ok":true}');
      assert.equal(served(), servedCount, steps.join(","));
    });
    t.mock.restoreAll();
    const last = events().filter((e) => e.stage === "model-call" && e.status !== "started").at(-1);
    assert.equal(last.status, want.status, steps.join(","));
    assert.equal(last.http_status, want.http_status, steps.join(","));
    if (want.headers_received !== undefined) assert.equal(last.headers_received, want.headers_received, steps.join(","));
    assert.deepEqual((last.http_retries ?? []).map((r) => [r.request_attempt, r.http_status]), want.http_retries, steps.join(","));
    assert.equal(last.transport_history, undefined, steps.join(","));
    assert.equal(events().some((e) => e.stage === "model-transport"), false, steps.join(","));
  }
});
