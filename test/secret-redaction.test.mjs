// A provider may echo the key it was sent: in an error body ("Incorrect API key provided: sk-…") or in a stream's abort
// message. Nothing Coach writes may carry it: stderr (stage logs, raw-reply frames), the generation trace, or the tool
// result on stdout. Each case runs the built `main` as Octos runs it, against a fixture provider that echoes the key.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const KEY = "sk-synthetic-echo-0123456789abcdef";
const lesson = { language: "en-US", topic: "Finding slope", topic_type: "on_map_lit", goals: ["Find the slope from two points"] };
const cards = [{ key: "card-1", title: "Pick two points", said: "Point A is at 1, 2 and B is at 4, 8.", board: ["point A (1, 2)"] }];
const input = { turn_id: "redaction", lesson, cards, card_key: "card-1" };

async function run(routeEnv, respond) {
  const server = createServer(async (request, response) => {
    for await (const _chunk of request);
    respond(request, response);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const workDirectory = await mkdtemp(join(tmpdir(), "secret-redaction-"));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const env = { ...process.env, OLL_MODEL_REQUEST_ATTEMPTS: "1", OLL_DEBUG_GENERATION: "1", OCTOS_WORK_DIR: workDirectory, ...routeEnv(base) };
    const child = spawn(resolve(root, "main"), ["oll_teach_octo_question"], { env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.stdin.end(JSON.stringify(input));
    await new Promise((done, reject) => { child.once("close", done); child.once("error", reject); });
    const trace = await readFile(join(workDirectory, "study", "oll", "redaction.generation-trace.jsonl"), "utf8");
    return { stdout, stderr, trace };
  } finally {
    await new Promise((done) => server.close(done));
    await rm(workDirectory, { recursive: true, force: true });
  }
}

const openAiRoute = (base) => ({ OLL_PROVIDER: "openai-compatible", OLL_MODEL: "echo-model", OPENAI_API_KEY: KEY, OPENAI_BASE_URL: `${base}/v1` });
const geminiRoute = (base) => ({ OCTOS_PROFILE_LLM_PROVIDER: "google", OCTOS_PROFILE_LLM_MODEL: "gemini-test", GEMINI_API_KEY: KEY, GEMINI_BASE_URL: base });
const echoedKey = (request) => (request.headers.authorization ?? "").replace(/^Bearer /u, "") || request.headers["x-goog-api-key"];

function assertNoKey(outcome) {
  for (const [sink, text] of Object.entries(outcome)) {
    assert.ok(!text.includes(KEY), `${sink} carries the key`);
    assert.ok(!text.includes(KEY.slice(3)), `${sink} carries the key without its prefix`);
  }
  assert.match(outcome.stderr + outcome.trace + outcome.stdout, /\[redacted\]/u, "the echoed key was written, redacted");
}

test("a refused key echoed in the provider's error body is redacted everywhere Coach writes", async () => {
  const outcome = await run(openAiRoute, (request, response) => {
    response.writeHead(401, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { message: `Incorrect API key provided: ${echoedKey(request)}`, code: "invalid_api_key" } }));
  });
  assertNoKey(outcome);
  assert.match(outcome.stdout, /OPENAI_COMPATIBLE_AUTH_FAILED/u);
});

test("a key echoed in a stream's abort message is redacted from the trace and the raw-reply frames", async () => {
  const outcome = await run(openAiRoute, (request, response) => {
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "{\"question\":" }, finish_reason: null }] })}\n\n`
      + `data: ${JSON.stringify({ error: { message: `request with key ${echoedKey(request)} was aborted` } })}\n\n`);
  });
  assertNoKey(outcome);
  assert.match(outcome.trace, /provider_abort/u);
});

test("the Gemini route's key is redacted the same way; its request is unchanged", async () => {
  const outcome = await run(geminiRoute, (request, response) => {
    response.writeHead(400, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { code: 400, message: `API key not valid: ${echoedKey(request)}`, status: "INVALID_ARGUMENT" } }));
  });
  assertNoKey(outcome);
});
