import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import Ajv from "ajv";
import { callStructuredModel, resolveWorksheetTranscriptionRoute, worksheetTranscriptionThinkingLevel } from "../main";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(await readFile(join(root, "manifest.json"), "utf8"));
const TOOL = "oll_transcribe_worksheet";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const request = (change = {}) => ({
  format: "octos.worksheet-transcription-request", version: 1, worksheet_id: "sheet-1", submission_id: "sub-1",
  items: [{ item_id: "q2", label: "2", answer_format: "number" }, { item_id: "q4", label: "4", answer_format: "fraction" }, { item_id: "q5", label: "5", answer_format: "row", blanks: 2 }],
  worksheet_media: "sheet.png", ...change,
});
const box = (label, texts, change = {}) => ({ label, readable: true, texts, changed: false, other_reading: "", confidence: "high", ...change });
const all = [box("2", ["14"]), box("4", ["3/4"]), box("5", ["3", "2"])];

/** Runs the built tool against a local model. A function can choose a different reply for each attempt. */
async function run(input, respond, { route = "gemini", model, files = { "sheet.png": PNG }, attempts = "1", extra = {} } = {}) {
  const requests = [], calls = [];
  const server = createServer(async (incoming, response) => {
    let body = ""; for await (const chunk of incoming) body += chunk;
    requests.push(JSON.parse(body));
    calls.push({ url: incoming.url, credential: incoming.headers["x-goog-api-key"] ?? incoming.headers.authorization });
    const reply = typeof respond === "function" ? respond(calls.length, requests.at(-1)) : respond;
    if (reply?.hang) return;
    if (reply?.requestId) response.setHeader("x-request-id", reply.requestId);
    if (reply?.raw) { response.writeHead(200, { "content-type": reply.type ?? "application/json" }); response.end(reply.raw(body)); return; }
    if (reply?.status) { response.writeHead(reply.status, { "content-type": "application/json" }); response.end(JSON.stringify(typeof reply.body === "function" ? reply.body(body) : reply.body ?? {})); return; }
    const text = typeof reply === "string" ? reply : JSON.stringify(reply);
    if (route !== "openai") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] }));
    } else {
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(`data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`);
    }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const workDirectory = await mkdtemp(join(tmpdir(), "worksheet-"));
  try {
    for (const [name, data] of Object.entries(files)) await writeFile(join(workDirectory, name), data);
    const base = `http://127.0.0.1:${server.address().port}`;
    // Named one by one: nothing of this machine's own model settings or keys reaches the tool.
    const providers = {
      gemini: { OCTOS_PROFILE_LLM_PROVIDER: "google", OCTOS_PROFILE_LLM_MODEL: model ?? "gemini-test", GEMINI_API_KEY: "fixture-key-123", OCTOS_PROFILE_LLM_BASE_URL: base },
      vertex: { OCTOS_PROFILE_LLM_PROVIDER: "vertex", OCTOS_PROFILE_LLM_MODEL: model ?? "gemini-test", VERTEX_ACCESS_TOKEN: "fixture-token-123",
        GOOGLE_CLOUD_PROJECT: "test-project", GOOGLE_CLOUD_LOCATION: "global", VERTEX_BASE_URL: base, VERTEX_REQUEST_ATTEMPTS: attempts },
      openai: { OLL_PROVIDER: "openai-compatible", OLL_MODEL: model ?? "text-model", OPENAI_API_KEY: "fixture-key-123", OPENAI_BASE_URL: base },
    };
    const env = { PATH: process.env.PATH, HOME: workDirectory, TMPDIR: workDirectory, OLL_MODEL_REQUEST_ATTEMPTS: attempts, OCTOS_WORK_DIR: workDirectory, ...extra, ...providers[route] };
    const child = spawn(resolve(root, "main"), [TOOL], { env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.stdin.end(typeof input === "string" ? input : JSON.stringify(input));
    const exitCode = await new Promise((done, reject) => { child.once("close", done); child.once("error", reject); });
    const lines = stdout.trim().split("\n").filter(Boolean);
    assert.equal(lines.length, 1, `one result: ${stdout}\n${stderr}`);
    const traces = await readdir(join(workDirectory, "study", "oll")).catch(() => []);
    const trace = traces.length ? await readFile(join(workDirectory, "study", "oll", traces[0]), "utf8") : "";
    return { exitCode, stderr, trace, requests, calls, result: JSON.parse(lines[0]) };
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
    await rm(workDirectory, { recursive: true, force: true });
  }
}
const items = (outcome) => outcome.result.structured_metadata.worksheet_transcription.items;
const failed = (outcome, code, retryable) => {
  assert.notEqual(outcome.exitCode, 0);
  assert.equal(outcome.result.success, false);
  assert.deepEqual(outcome.result.structured_metadata, { error_code: code, retryable });
  assert.equal(outcome.result.error_code, code);
};

const flash = "gemini-3.6-flash";
const highTier = ["gemini-helium", "gemini-3.1-pro-preview", "gemini-3-pro-preview", "gemini-2.5-pro"];
const unchanged = ["gemini-3-flash-preview", "gemini-2.5-flash", "gemini-helium-custom", "gemini-3.1-pro", "models/gemini-helium", "custom-pro"];
const thinking = (body) => body.generationConfig.thinkingConfig?.thinkingLevel;

test("the worksheet tool declares its own and the global thinking settings", () => {
  const { env } = manifest.tools.find(({ name }) => name === TOOL);
  assert.ok(env.includes("OLL_WORKSHEET_TRANSCRIPTION_THINKING_LEVEL"));
  assert.ok(env.includes("OLL_THINKING_LEVEL"));
  assert.ok(!env.includes("OLL_SELECTION_CLASSIFICATION_THINKING_LEVEL"));
});

test("only exact high-tier Google routes change model, preserving the profile and its revision", () => {
  for (const provider of ["gemini", "vertex", "openai-compatible", "other"]) {
    for (const model of [...highTier, flash, ...unchanged]) {
      const primary = Object.freeze({ source: "profile", configRevision: "rev-1", provider, model });
      const route = resolveWorksheetTranscriptionRoute(primary);
      const google = provider === "gemini" || provider === "vertex";
      if (google && highTier.includes(model)) assert.deepEqual(route, { ...primary, model: flash });
      else assert.equal(route, primary);
      assert.equal(worksheetTranscriptionThinkingLevel(primary, {}), google && model === flash ? "MINIMAL" : undefined);
    }
  }
});

test("worksheet thinking honors explicit levels and ignores selection classification settings", async () => {
  const client = { provider: "gemini", model: flash };
  for (const [extra, expected] of [
    [{ OLL_SELECTION_CLASSIFICATION_THINKING_LEVEL: "HIGH" }, "MINIMAL"],
    [{ OLL_WORKSHEET_TRANSCRIPTION_THINKING_LEVEL: "  ", OLL_THINKING_LEVEL: "medium" }, "MEDIUM"],
    [{ OLL_WORKSHEET_TRANSCRIPTION_THINKING_LEVEL: " high ", OLL_THINKING_LEVEL: "LOW" }, "HIGH"],
  ]) {
    assert.equal(worksheetTranscriptionThinkingLevel(client, extra), expected);
    const outcome = await run(request(), { boxes: all }, { model: "gemini-helium", extra });
    assert.equal(thinking(outcome.requests[0]), expected);
  }
  assert.throws(() => worksheetTranscriptionThinkingLevel(client, { OLL_WORKSHEET_TRANSCRIPTION_THINKING_LEVEL: "off" }),
    /OLL_WORKSHEET_TRANSCRIPTION_THINKING_LEVEL/);
});

test("MINIMAL overrides apply only to Gemini 3 Flash and are rechecked on fallback", async () => {
  for (const name of ["OLL_WORKSHEET_TRANSCRIPTION_THINKING_LEVEL", "OLL_THINKING_LEVEL"]) {
    const extra = { [name]: " minimal " };
    for (const model of [flash, "gemini-3-flash-preview", "gemini-3.1-flash-lite"]) {
      assert.equal(worksheetTranscriptionThinkingLevel({ provider: "vertex", model }, extra), "MINIMAL");
    }
    for (const model of ["gemini-helium", "gemini-3.1-pro-preview", "gemini-3-pro-preview", "custom-flash"]) {
      assert.equal(worksheetTranscriptionThinkingLevel({ provider: "gemini", model }, extra), "LOW");
      const outcome = await run(request(), (attempt) => attempt === 1 && model !== "custom-flash"
        ? { status: 404 } : { boxes: all }, { model, extra });
      assert.equal(outcome.exitCode, 0, outcome.stderr);
      assert.deepEqual(outcome.requests.map(thinking), model === "custom-flash" ? ["LOW"] : ["MINIMAL", "LOW"]);
    }
  }
});

test("Gemini 2.5 rejects thinkingLevel and reads the worksheet on direct and fallback routes", async () => {
  for (const route of ["gemini", "vertex"]) {
    for (const model of ["gemini-2.5-pro", "gemini-2.5-flash"]) {
      const extra = { OLL_THINKING_LEVEL: "HIGH" };
      assert.equal(worksheetTranscriptionThinkingLevel({ provider: route, model }, extra), undefined);
      const fallback = model === "gemini-2.5-pro";
      const outcome = await run(request(), (attempt, body) => {
        if (fallback && attempt === 1) return { status: 404 };
        if ("thinkingLevel" in (body.generationConfig.thinkingConfig ?? {})) {
          return { status: 400, body: { error: { message: "Unknown field thinkingLevel" } } };
        }
        return { boxes: all };
      }, { route, model, extra });
      assert.equal(outcome.exitCode, 0, outcome.stderr);
      assert.equal(items(outcome)[0].text, "14");
      assert.ok(outcome.calls.at(-1).url.endsWith(`/models/${model}:generateContent`));
      assert.deepEqual(outcome.requests.map(thinking), fallback ? ["HIGH", undefined] : [undefined]);
      assert.equal(outcome.requests.at(-1).generationConfig.thinkingConfig, undefined);
    }
  }
});

test("the built tool sends the selected model and thinking level on the wire", async () => {
  for (const model of [...highTier, flash, ...unchanged]) {
    const outcome = await run(request(), { boxes: all }, { model, extra: { OLL_SELECTION_CLASSIFICATION_THINKING_LEVEL: "HIGH" } });
    assert.equal(outcome.exitCode, 0, outcome.stderr);
    const fast = highTier.includes(model) || model === flash;
    assert.deepEqual(outcome.calls, [{ url: `/models/${encodeURIComponent(fast ? flash : model.replace(/^models\//u, ""))}:generateContent`, credential: "fixture-key-123" }]);
    assert.equal(thinking(outcome.requests[0]), fast ? "MINIMAL" : model === "gemini-2.5-flash" ? undefined : "LOW");
  }
});

test("OpenAI-compatible requests ignore invalid Google thinking settings", async () => {
  const extra = { OLL_WORKSHEET_TRANSCRIPTION_THINKING_LEVEL: "off", OLL_THINKING_LEVEL: "off" };
  const model = "gemini-helium";
  assert.equal(worksheetTranscriptionThinkingLevel({ provider: "openai-compatible", model }, extra), undefined);
  const outcome = await run(request(), { boxes: all }, { route: "openai", model, extra });
  assert.equal(outcome.exitCode, 0, outcome.stderr);
  assert.equal(outcome.requests[0].model, "gemini-helium");
  assert.equal(outcome.requests[0].generationConfig, undefined);
  assert.equal(outcome.requests[0].thinkingConfig, undefined);
});

test("a denied or absent Flash model falls back once with the same credentials, image and profile", async () => {
  for (const route of ["gemini", "vertex"]) {
    for (const status of [403, 404]) {
      const outcome = await run(request(), (attempt) => attempt === 1
        ? { status, body: (body) => ({ error: { message: `private refusal fixture-key-123 fixture-token-123 ${body}` } }) }
        : { requestId: "private-header", raw: () => JSON.stringify({
            usageMetadata: { trafficType: "private-traffic" },
            candidates: [{ content: { parts: [{ text: JSON.stringify({ boxes: [box("2", ["90817263"])] }) }] } }],
          }) },
      { route, model: "gemini-helium", attempts: "3", extra: {
        OLL_DEBUG_GENERATION: "1", OCTOS_PROFILE_LLM_CONFIG_REVISION: "rev-1", OLL_SELECTION_CLASSIFICATION_THINKING_LEVEL: "HIGH",
      } });
      assert.equal(outcome.exitCode, 0, outcome.stderr);
      assert.equal(items(outcome)[0].text, "90817263");
      const prefix = route === "vertex" ? "/projects/test-project/locations/global/publishers/google" : "";
      assert.deepEqual(outcome.calls, [flash, "gemini-helium"].map((model) => ({
        url: `${prefix}/models/${model}:generateContent`, credential: route === "vertex" ? "Bearer fixture-token-123" : "fixture-key-123",
      })));
      assert.deepEqual(outcome.requests.map(thinking), ["MINIMAL", "LOW"]);
      assert.deepEqual(outcome.requests[1].contents, outcome.requests[0].contents);
      const events = outcome.trace.trim().split("\n").map(JSON.parse);
      const fallbacks = events.filter((event) => event.status === "fallback_to_primary");
      assert.equal(fallbacks.length, 1);
      assert.equal(fallbacks[0].stage, "worksheet-transcription");
      assert.equal(fallbacks[0].from_model, flash);
      assert.equal(fallbacks[0].to_model, "gemini-helium");
      assert.deepEqual(events.filter((e) => e.stage === "model-call" && e.status === "started").map((e) => e.config_revision), ["rev-1", "rev-1"]);
      for (const secret of ["private refusal", "fixture-key-123", "fixture-token-123", "private-header", "private-traffic", "90817263", PNG.toString("base64").slice(8, 40)]) {
        assert.ok(!(outcome.stderr + outcome.trace).includes(secret));
      }
    }
  }
});

test("global Google 403s stop after Flash without retaining any provider text", async () => {
  for (const route of ["gemini", "vertex"]) {
    for (const error of [
      ...["API_KEY_INVALID", "ACCESS_TOKEN_SCOPE_INSUFFICIENT", "SERVICE_DISABLED", "BILLING_DISABLED",
        "USER_PROJECT_DENIED", "ACCESS_TOKEN_TYPE_UNSUPPORTED"]
        .map((reason) => ({ message: "Model access denied", details: [{ reason }] })),
      { message: "Permission denied on resource project test-project" },
      { message: "Billing must be enabled to use this model" },
      { message: "Permission denied for API key" },
    ]) {
      const outcome = await run(request(), { status: 403, body: (body) => ({
        error: { status: "PERMISSION_DENIED", ...error, message: `${error.message} private-denial fixture-key-123 ${body}` },
      }) }, { route, model: "gemini-helium", attempts: "3", extra: { OLL_DEBUG_GENERATION: "1" } });
      failed(outcome, "WORKSHEET_READING_FAILED", true);
      assert.equal(outcome.calls.length, 1, error.details?.[0].reason ?? error.message);
      assert.doesNotMatch(outcome.trace, /fallback_to_primary/u);
      const kept = outcome.stderr + outcome.trace + JSON.stringify(outcome.result);
      for (const secret of [error.message, "private-denial", "fixture-key-123", PNG.toString("base64").slice(8, 40)]) {
        assert.ok(!kept.includes(secret));
      }
    }
  }
});

test("PERMISSION_DENIED for a model within a project still allows one fallback", async () => {
  for (const message of [
    "Project test-project cannot access publisher model projects/test-project/locations/global/publishers/google/models/gemini-3.6-flash",
    "Permission denied for project demo to use model gemini-3.6-flash",
    "Permission denied on resource project demo to access model gemini-3.6-flash",
  ]) {
    const outcome = await run(request(), (attempt) => attempt === 1
      ? { status: 403, body: { error: { status: "PERMISSION_DENIED", message } } }
      : { boxes: all }, { route: "vertex", model: "gemini-3-pro-preview" });
    assert.equal(outcome.exitCode, 0, message);
    assert.equal(outcome.calls.length, 2);
    assert.ok(outcome.calls[1].url.endsWith("/models/gemini-3-pro-preview:generateContent"));
  }
});

test("a thinking setting in a separate clause does not turn an image refusal into a model refusal", async (t) => {
  const client = { provider: "gemini", model: flash, endpoint: "https://example.invalid", apiKey: "fixture-key",
    maxTokens: 512, timeoutMs: 5000, requestAttempts: 1 };
  const input = { label: "worksheet-transcription", confidential: true, turnId: "worksheet-test",
    systemPrompt: "Read the worksheet.", prompt: "Read the boxes.", thinkingLevel: "MINIMAL" };
  const fetch = t.mock.method(globalThis, "fetch");
  for (const message of [
    "Invalid image data. Supplied thinkingConfig.thinkingLevel=MINIMAL",
    "Supplied thinkingConfig.thinkingLevel=MINIMAL; image inputs are unsupported",
  ]) {
    fetch.mock.mockImplementation(async () => Response.json({ error: { message } }, { status: 400 }));
    await assert.rejects(callStructuredModel(client, input), {
      refusal: { status: 400, globalAuth: false, image: true, model: false },
    });
  }
});

test("model and image refusals allow fallback, and the primary only gets one attempt", async () => {
  for (const message of ["Unsupported model", "This endpoint does not support image inputs", "Invalid thinkingLevel",
    "thinking_config is not allowed", "Unknown field thinkingLevel", "MODEL_NOT_FOUND"]) {
    const outcome = await run(request(), (attempt) => attempt === 1
      ? { status: 400, body: { error: { message } } }
      : { status: 503, body: (body) => ({ error: { message: `private reply fixture-key-123 ${body}` } }) },
    { model: "gemini-2.5-pro", attempts: "3", extra: { OLL_DEBUG_GENERATION: "1" } });
    failed(outcome, "WORKSHEET_READING_FAILED", true);
    assert.equal(outcome.calls[1].url, "/models/gemini-2.5-pro:generateContent");
    assert.deepEqual(outcome.requests.map(thinking), ["MINIMAL", undefined]);
    const kept = outcome.stderr + outcome.trace + JSON.stringify(outcome.result);
    for (const secret of [message, "private reply", "fixture-key-123", PNG.toString("base64").slice(8, 40)]) assert.ok(!kept.includes(secret));
  }
});

test("no fallback for unchanged routes, invalid keys, unrelated requests, rate limits, server errors or invalid replies", async () => {
  for (const [model, reply] of [
    [flash, { status: 404 }], ["custom-pro", { status: 403 }],
    ["gemini-helium", { status: 400, body: { error: { message: "Request too large. Supplied thinkingConfig.thinkingLevel = MINIMAL" } } }],
    ["gemini-3-pro-preview", { status: 400, body: { error: { message: "Invalid request. Supplied thinkingConfig.thinkingLevel=MINIMAL" } } }],
    ["gemini-helium", { status: 422, body: { error: { message: "Request included thinking_level" } } }],
    ["gemini-helium", { status: 400, body: { error: { message: "Invalid image data for this model" } } }],
    ["gemini-helium", { status: 400, body: { error: { message: "No model access", details: [{ reason: "API_KEY_INVALID" }] } } }],
    ["gemini-helium", { status: 401 }], ["gemini-helium", { status: 429 }], ["gemini-helium", { status: 503 }],
    ["gemini-helium", "not JSON"],
  ]) {
    const outcome = await run(request(), reply, { model });
    assert.equal(outcome.result.success, false);
    assert.equal(outcome.calls.length, 1);
    assert.doesNotMatch(outcome.trace, /fallback_to_primary/u);
  }
});

test("a refusal arriving after the worksheet deadline cannot start another request", async () => {
  // Advance the child's clock when the response arrives, without actually waiting a minute.
  for (const [elapsed, extra] of [[60001, {}], [5001, { OLL_TIMEOUT_MS: "5000" }]]) {
    const preload = `
      const original = globalThis.fetch, now = Date.now;
      globalThis.fetch = async (...args) => {
        const response = await original(...args);
        Date.now = () => now() + ${elapsed};
        return response;
      };`;
    const outcome = await run(request(), { status: 404 }, { model: "gemini-helium", extra: {
      ...extra, NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(preload)}`,
    } });
    failed(outcome, "WORKSHEET_READING_FAILED", true);
    assert.equal(outcome.calls.length, 1);
    assert.doesNotMatch(outcome.trace, /fallback_to_primary/u);
  }
});

test("the primary gets only the unused portion of OLL_TIMEOUT_MS", async () => {
  // Charge Flash eight seconds of a ten-second budget, then observe the fallback signal.
  const preload = `
    const original = globalThis.fetch, now = Date.now, timeout = AbortSignal.timeout;
    let elapsed = 0;
    Date.now = () => now() + elapsed;
    AbortSignal.timeout = (ms) => {
      if (elapsed) process.stderr.write("fallback-timeout=" + ms + "\\n");
      return timeout(ms);
    };
    globalThis.fetch = async (...args) => {
      const response = await original(...args);
      elapsed = 8000;
      return response;
    };`;
  const outcome = await run(request(), (attempt) => attempt === 1 ? { status: 404 } : { boxes: all },
    { model: "gemini-helium", extra: {
      OLL_TIMEOUT_MS: "10000", NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(preload)}`,
    } });
  assert.equal(outcome.exitCode, 0, outcome.stderr);
  assert.equal(outcome.calls.length, 2);
  const remaining = Number(outcome.stderr.match(/fallback-timeout=(\d+)/u)?.[1]);
  assert.ok(remaining > 0 && remaining <= 2000, outcome.stderr);
});

test("a stalled Flash request or primary fallback stops at the server's shorter deadline", async () => {
  for (const stallAt of [1, 2]) {
    const start = Date.now();
    const outcome = await run(request(), (attempt) => attempt === stallAt ? { hang: true } : { status: 404 },
      { model: "gemini-helium", attempts: "3", extra: { OLL_TOTAL_TIMEOUT_MS: "600" } });
    failed(outcome, "WORKSHEET_READING_FAILED", true);
    assert.equal(outcome.calls.length, stallAt);
    assert.ok(Date.now() - start < 10_000);
  }
});

test("each answer comes back as written, for its own question, in the agreed form", async () => {
  const outcome = await run(request(), { boxes: all });
  assert.equal(outcome.exitCode, 0, outcome.stderr);
  assert.deepEqual(outcome.result.structured_metadata, { worksheet_transcription: {
    format: "octos.worksheet-transcription", version: 1, worksheet_id: "sheet-1", submission_id: "sub-1",
    items: [
      { item_id: "q2", status: "read", text: "14", confidence: "high" },
      { item_id: "q4", status: "read", text: "3/4", confidence: "high" },
      { item_id: "q5", status: "read", texts: ["3", "2"], confidence: "high" },
    ],
  } });
});

test("the model gets the image and the instructions, and nothing about the questions", async () => {
  const one = await run(request(), { boxes: all });
  const other = await run(request({ worksheet_id: "other", submission_id: "sub-9", items: [{ item_id: "secret-family", label: "2", answer_format: "number" }] }), { boxes: all });
  assert.equal(one.requests.length, 1);
  // Whatever is asked about, the request to the model is the same: nothing in it could hint at an answer.
  assert.deepEqual(one.requests, other.requests);
  const sent = JSON.stringify(one.requests[0]);
  assert.ok(sent.includes(PNG.toString("base64")));
  assert.match(sent, /never solve, check, complete or correct/);
  assert.match(sent, /A wrong, odd or unlikely number is copied as it stands/);
  for (const absent of ["sheet-1", "sub-1", "q2", "answer_format"]) assert.ok(!sent.includes(absent), absent);
});

test("forty boxes in several columns are matched by the number in each, whatever order they are reported in", async () => {
  const labels = Array.from({ length: 40 }, (_, index) => String(index + 1));
  const asked = labels.map((label) => ({ item_id: Number(label) <= 20 ? `w${label}` : `q${Number(label) - 20}`, label, answer_format: "number" }));
  // Down each of three columns instead of along the rows, as a model may go.
  const byColumn = [0, 1, 2].flatMap((column) => labels.filter((_, index) => index % 3 === column));
  for (const order of [labels, byColumn]) {
    const outcome = await run(request({ items: asked }), { boxes: order.map((label) => box(label, [String(Number(label) + 100)])) });
    assert.equal(outcome.exitCode, 0, outcome.stderr);
    assert.deepEqual(items(outcome), asked.map(({ item_id, label }) => ({ item_id, status: "read", text: String(Number(label) + 100), confidence: "high" })));
    assert.equal(outcome.requests[0].generationConfig.maxOutputTokens, 8192);
  }
  // One box taken for its neighbour: neither of the two is believed.
  const mixed = await run(request({ items: asked.slice(0, 4) }), { boxes: [box("1", ["7"]), box("2", ["8"]), box("2", ["9"]), box("4", ["6"])] });
  assert.deepEqual(items(mixed).map(({ status }) => status), ["read", "unclear", "service_error", "read"]);
});

test("the model is told that boxes can stand side by side", async () => {
  const sent = JSON.stringify((await run(request(), { boxes: all })).requests[0]);
  assert.match(sent, /in one column or in several side by side/);
  assert.match(sent, /belongs to the number inside the same border/);
});

test("a reply about other boxes is matched to the questions asked, never filled in", async () => {
  const outcome = await run(request(), { boxes: [box("1", ["9"]), box("2.", ["7"]), box("5", ["3", "2"]), box("5", ["8", "2"]), "x"] });
  assert.deepEqual(items(outcome), [
    { item_id: "q2", status: "read", text: "7", confidence: "high" },
    { item_id: "q4", status: "service_error" }, // Left out of the reply: not read, and can be tried again.
    { item_id: "q5", status: "unclear" }, // Two readings of one box: neither is taken.
  ]);
});

test("what is not plain is unclear or less sure, whatever the model says of itself", async () => {
  const only = [{ item_id: "q2", label: "2", answer_format: "number" }];
  const cases = [
    [{ readable: false, texts: ["14"] }, { status: "unclear" }],
    [{ texts: [""] }, { status: "unclear" }],
    [{ texts: ["1?"] }, { status: "unclear" }],
    [{ texts: ["-"] }, { status: "unclear" }],
    [{ texts: ["1", "4"] }, { status: "unclear" }],
    [{ texts: ["x".repeat(65)] }, { status: "unclear" }],
    [{ texts: "14" }, { status: "unclear" }],
    [{ confidence: "certain" }, { status: "unclear" }],
    [{ changed: true }, { status: "read", text: "14", confidence: "medium" }],
    [{ changed: undefined }, { status: "unclear" }],
    [{ changed: "false" }, { status: "unclear" }],
    [{ readable: "true" }, { status: "unclear" }],
    [{ texts: [14] }, { status: "unclear" }],
    [{ other_reading: 7 }, { status: "unclear" }],
    [{ other_reading: null }, { status: "unclear" }],
    [{ other_reading: "74" }, { status: "read", text: "14", confidence: "low" }],
    [{ other_reading: "14" }, { status: "read", text: "14", confidence: "high" }],
    [{ texts: [" 14  米 "], confidence: "medium" }, { status: "read", text: "14 米", confidence: "medium" }],
  ];
  // One request a question, all in one image: the same rule applied to each.
  const labels = cases.map((_, index) => String(index + 1));
  for (let start = 0; start < cases.length; start += 10) {
    const part = cases.slice(start, start + 10);
    const outcome = await run(request({ items: part.map((_, index) => ({ ...only[0], item_id: `i${index}`, label: labels[start + index] })) }),
      { boxes: part.map(([change], index) => box(labels[start + index], ["14"], change)) });
    assert.deepEqual(items(outcome), part.map(([, expected], index) => ({ item_id: `i${index}`, ...expected })));
  }
});

test("a divided box needs every part read", async () => {
  for (const texts of [["3"], ["3", ""], ["3", "2", "1"]]) {
    const outcome = await run(request({ items: [{ item_id: "q5", label: "5", answer_format: "row", blanks: 2 }] }), { boxes: [box("5", texts)] });
    assert.deepEqual(items(outcome), [{ item_id: "q5", status: "unclear" }]);
  }
});

test("a label that is not a text is no label", async () => {
  const one = request({ items: [{ item_id: "q2", label: "2", answer_format: "number" }] });
  for (const label of [["2"], 2, null, { 2: "2" }]) failed(await run(one, { boxes: [box(label, ["14"])] }), "WORKSHEET_IMAGE_NOT_READ", false);
  // Beside a proper one it is no second reading of the box either.
  assert.deepEqual(items(await run(one, { boxes: [box("2", ["14"]), box(["2"], ["15"])] })), [{ item_id: "q2", status: "read", text: "14", confidence: "high" }]);
});

test("a divided box with another reading of any part is never sure", async () => {
  const row = request({ items: [{ item_id: "q5", label: "5", answer_format: "row", blanks: 2 }] });
  // "7" is the second part and also what the first could be: which one is meant cannot be told.
  for (const other_reading of ["7", "1", "9", "1 7"]) {
    assert.deepEqual(items(await run(row, { boxes: [box("5", ["1", "7"], { other_reading })] })), [{ item_id: "q5", status: "read", texts: ["1", "7"], confidence: "low" }]);
  }
});

test("a request with an answer in it, or any other unknown field, is refused before a model is called", async () => {
  const item = request().items[0];
  const refused = [
    request({ answers: { q2: "14" } }), request({ reference_answer: "14" }), request({ items: [{ ...item, answer: "14" }] }), request({ items: [{ ...item, accepted_answers: ["14"] }] }),
    request({ items: [{ ...item, prompt: "36 + □ = 50" }] }), request({ format: "other" }), request({ version: 2 }), request({ worksheet_id: "" }), request({ submission_id: "../x" }),
    request({ items: [] }), request({ items: Array.from({ length: 41 }, (_, index) => ({ ...item, item_id: `i${index}`, label: String(index) })) }),
    request({ items: [item, { ...item, item_id: "q3" }] }), request({ items: [item, { ...item, label: "3" }] }), request({ items: [{ ...item, label: "2 (answer 14)" }] }),
    request({ items: [{ ...item, answer_format: "text" }] }), request({ items: [{ ...item, answer_format: "row" }] }), request({ items: [{ ...item, blanks: 2 }] }), request({ worksheet_media: "" }), "not json", "[]",
  ];
  const outcomes = await Promise.all(refused.map((input) => run(input, { boxes: all })));
  outcomes.forEach((outcome, index) => {
    failed(outcome, "WORKSHEET_REQUEST_INVALID", false);
    assert.equal(outcome.requests.length, 0, `case ${index}`);
  });
});

test("an image that is missing, not an image, or outside the workspace is its own failure", async () => {
  for (const [input, files] of [[request(), {}], [request(), { "sheet.png": Buffer.from("text") }], [request(), { "sheet.png": Buffer.alloc(0) }], [request({ worksheet_media: "../../etc/hosts" }), {}]]) {
    const outcome = await run(input, { boxes: all }, { files });
    failed(outcome, "WORKSHEET_IMAGE_INVALID", false);
    assert.equal(outcome.requests.length, 0);
  }
});

test("a model without vision is named as such, however its server says so", async () => {
  const messages = ["No endpoints found that support image input", "Invalid content type. image_url is only supported by certain models.", "This model does not support image inputs", "text-model is not a multimodal model",
    "Failed to deserialize the JSON body: messages[1]: unknown variant `image_url`, expected `text`", "At most 0 image(s) may be provided in one request."];
  const outcomes = await Promise.all(messages.map((message) => run(request(), { status: message.startsWith("No endpoints") ? 404 : 400, body: { error: { message } } }, { route: "openai" })));
  outcomes.forEach((outcome) => failed(outcome, "WORKSHEET_VISION_UNSUPPORTED", false));
  // A server that drops the image without a word: the model then has no numbered boxes to report.
  failed(await run(request(), { boxes: [] }, { route: "openai" }), "WORKSHEET_IMAGE_NOT_READ", false);
  failed(await run(request(), { boxes: [box("1", ["12"])] }, { route: "openai" }), "WORKSHEET_IMAGE_NOT_READ", false);
});

test("the OpenAI-compatible route reads the same way", async () => {
  const outcome = await run(request(), { boxes: all }, { route: "openai" });
  assert.equal(outcome.exitCode, 0, outcome.stderr);
  assert.equal(items(outcome)[0].text, "14");
  assert.ok(JSON.stringify(outcome.requests[0]).includes(`data:image/png;base64,${PNG.toString("base64")}`));
});

test("any other failure can be tried again, and says nothing of the provider's text or key", async () => {
  for (const status of [500, 429, 401]) {
    const outcome = await run(request(), { status, body: { error: { message: "refused fixture-key-123 at internal-host" } } });
    failed(outcome, "WORKSHEET_READING_FAILED", true);
    assert.ok(!JSON.stringify(outcome.result).includes("internal-host"));
    assert.ok(!`${outcome.stderr}${outcome.trace}`.includes("fixture-key-123"));
  }
  for (const reply of ["not json", { items: [] }, "[]"]) failed(await run(request(), reply), "WORKSHEET_REPLY_INVALID", true);
  assert.equal(items(await run(request(), `\`\`\`json\n${JSON.stringify({ boxes: all })}\n\`\`\``))[0].text, "14");
});

test("nothing a provider sends back is kept, for it can repeat the child's handwriting", async () => {
  const image = PNG.toString("base64"), part = image.slice(8, 40);
  const echo = (body) => ({ error: { message: `Invalid request: ${body}`, details: [body] } });
  const cases = [
    [{ status: 400, body: echo }, "gemini"], [{ status: 400, body: echo }, "openai"], [{ status: 422, body: (body) => ({ detail: body }) }, "openai"], [{ status: 500, body: echo }, "gemini"],
    [{ raw: (body) => `not json ${body}` }, "gemini"], [{ raw: (body) => image + body }, "gemini"], [{ raw: (body) => JSON.stringify({ abortMessage: body, candidates: [{ finishReason: body, content: { parts: [] } }] }) }, "gemini"],
    [{ raw: (body) => `data: ${JSON.stringify({ error: { message: body } })}\n\n`, type: "text/event-stream" }, "openai"], [{ raw: (body) => `data: ${image}${body}\n\n`, type: "text/event-stream" }, "openai"],
    // The reply is good and holds what the child wrote: the debug setting does not print it.
    [{ boxes: [box("2", [part])] }, "gemini"], [{ boxes: [box("2", [part])] }, "openai"],
  ];
  const outcomes = await Promise.all(cases.map(([reply, route]) => run(request(), reply, { route, attempts: "2", extra: { OLL_DEBUG_GENERATION: "1" } })));
  outcomes.forEach((outcome, index) => {
    assert.ok(outcome.requests.length > 0 && JSON.stringify(outcome.requests[0]).includes(image), `case ${index} sent the image`);
    assert.match(outcome.trace, /"label":"worksheet-transcription"/, `case ${index} is traced`);
    for (const [where, kept] of [["stderr", outcome.stderr], ["trace", outcome.trace]]) assert.ok(!kept.includes(part), `case ${index} ${where}: ${kept}`);
    if (index < 9) {
      assert.ok(!JSON.stringify(outcome.result).includes(part), `case ${index} result`);
      // A refusal that repeats the request talks of images without being about them.
      assert.notEqual(outcome.result.error_code, "WORKSHEET_VISION_UNSUPPORTED", `case ${index}`);
    }
  });
});

test("a shorter time set for the server is kept", async () => {
  for (const name of ["OLL_TOTAL_TIMEOUT_MS", "OLL_TIMEOUT_MS"]) {
    const startedAt = Date.now();
    failed(await run(request(), { hang: true }, { extra: { [name]: "400" } }), "WORKSHEET_READING_FAILED", true);
    assert.ok(Date.now() - startedAt < 10_000, name);
  }
});

test("the test's tool sees none of this machine's settings", async () => {
  process.env.VERTEX_ACCESS_TOKEN = "a-real-key"; process.env.OPENAI_BASE_URL = "http://127.0.0.1:9/real";
  try {
    const outcome = await run(request(), { boxes: all });
    assert.equal(outcome.requests.length, 1);
    assert.equal(outcome.exitCode, 0, outcome.stderr);
  } finally { delete process.env.VERTEX_ACCESS_TOKEN; delete process.env.OPENAI_BASE_URL; }
  assert.ok(!/\.\.\.process\.env/u.test((await readFile(fileURLToPath(import.meta.url), "utf8")).replace(/assert\.ok.*$/gmu, "")));
});

test("the trace counts readings and does not keep what the child wrote", async () => {
  const outcome = await run(request({ items: [{ item_id: "q2", label: "2", answer_format: "number" }] }), { boxes: [box("2", ["90817263"])] });
  assert.match(outcome.trace, /"stage":"worksheet-transcription","status":"completed","read":1,"unclear":0/);
  assert.ok(!outcome.trace.includes("90817263"));
});

test("the action runs in the background with one image, and its schema has no room for an answer", () => {
  const action = manifest.actions.find(({ id }) => id === "learning.worksheet.transcribe"), tool = manifest.tools.find(({ name }) => name === TOOL);
  assert.equal(action.execution, "background");
  assert.deepEqual(action.binding, { type: "tool", tool: TOOL, input_mode: "file_each", file_argument: "worksheet_media", file_materialization: "workspace_relative" });
  assert.deepEqual([action.input_schema.properties.paths.minItems, action.input_schema.properties.paths.maxItems], [1, 1]);
  // Octos runs an action's tool from the session's registry, where no context is ever active, and refuses a tool with
  // `contexts` there ("is not available in the active context"). So it has none; nor `spawn_only`, which is for chats.
  assert.equal(tool.contexts, undefined);
  assert.equal(tool.spawn_only, undefined);
  // What keeps a conversation out: a model that finds the tool is not told the format, and a call without it is refused
  // (see "a request with an answer in it, or any other unknown field").
  assert.ok(!JSON.stringify(tool).includes("octos.worksheet-transcription-request"));
  const validate = new Ajv({ strict: false }).compile(action.input_schema);
  const { worksheet_media: _media, ...asked } = request();
  assert.ok(validate({ ...asked, paths: ["sheet.png"] }), JSON.stringify(validate.errors));
  for (const extra of [{ answers: {} }, { items: [{ ...asked.items[0], answer: "14" }] }, { paths: ["a.png", "b.png"] }, { paths: [] }]) assert.ok(!validate({ ...asked, paths: ["sheet.png"], ...extra }));
  assert.ok(new Ajv({ strict: false }).compile(tool.input_schema)(request()));
});

test("the action's schema takes what the tool takes, and refuses what it refuses", async () => {
  const action = manifest.actions.find(({ id }) => id === "learning.worksheet.transcribe"), validate = new Ajv({ strict: false }).compile(action.input_schema);
  const item = request().items[0];
  const many = (count) => Array.from({ length: count }, (_, index) => ({ ...item, item_id: `i${index}`, label: String(index) }));
  const cases = [
    [{}, true], [{ items: many(40) }, true], [{ items: many(41) }, false], [{ items: [] }, false],
    [{ worksheet_id: "" }, false], [{ worksheet_id: "x".repeat(128) }, true], [{ worksheet_id: "x".repeat(129) }, false], [{ submission_id: "../x" }, false], [{ submission_id: "a b" }, false],
    [{ items: [{ ...item, item_id: "" }] }, false], [{ items: [{ ...item, label: "12345" }] }, false], [{ items: [{ ...item, label: "热身" }] }, false], [{ items: [{ ...item, label: "W1" }] }, true],
    [{ items: [{ ...item, blanks: 2 }] }, false], [{ items: [{ ...item, answer_format: "row" }] }, false], [{ items: [{ ...item, answer_format: "row", blanks: 6 }] }, true], [{ items: [{ ...item, answer_format: "row", blanks: 7 }] }, false],
    [{ version: 2 }, false], [{ format: "other" }, false], [{ format: undefined }, false],
  ];
  const outcomes = await Promise.all(cases.map(([change]) => run(request(change), { boxes: [box("none", ["1"])] })));
  cases.forEach(([change, fits], index) => {
    const { worksheet_media: _media, ...asked } = JSON.parse(JSON.stringify(request(change)));
    assert.equal(validate({ ...asked, paths: ["sheet.png"] }), fits, `schema: ${JSON.stringify(change).slice(0, 90)}`);
    assert.equal(outcomes[index].result.error_code !== "WORKSHEET_REQUEST_INVALID", fits, `tool: ${JSON.stringify(change).slice(0, 90)}`);
  });
});
