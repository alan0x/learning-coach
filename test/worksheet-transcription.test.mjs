import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import Ajv from "ajv";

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

/** Runs the built tool against a model that answers `reply`: an object, a text, or `{ status, body }`. */
async function run(input, reply, { route = "gemini", files = { "sheet.png": PNG }, attempts = "1" } = {}) {
  const requests = [];
  const server = createServer(async (incoming, response) => {
    let body = ""; for await (const chunk of incoming) body += chunk;
    requests.push(JSON.parse(body));
    if (reply?.hang) return;
    if (reply?.status) { response.writeHead(reply.status, { "content-type": "application/json" }); response.end(JSON.stringify(reply.body ?? {})); return; }
    const text = typeof reply === "string" ? reply : JSON.stringify(reply);
    if (route === "gemini") {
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
    const env = { ...process.env, OLL_MODEL_REQUEST_ATTEMPTS: attempts, OCTOS_WORK_DIR: workDirectory,
      ...(route === "gemini"
        ? { OCTOS_PROFILE_LLM_PROVIDER: "google", OCTOS_PROFILE_LLM_MODEL: "gemini-test", GEMINI_API_KEY: "fixture-key-123", GEMINI_BASE_URL: base }
        : { OLL_PROVIDER: "openai-compatible", OLL_MODEL: "text-model", OPENAI_API_KEY: "fixture-key-123", OPENAI_BASE_URL: base }) };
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
    return { exitCode, stderr, trace, requests, result: JSON.parse(lines[0]) };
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
    [{ changed: undefined }, { status: "read", text: "14", confidence: "medium" }],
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

test("a request with an answer in it, or any other unknown field, is refused before a model is called", async () => {
  const item = request().items[0];
  const refused = [
    request({ answers: { q2: "14" } }), request({ reference_answer: "14" }), request({ items: [{ ...item, answer: "14" }] }), request({ items: [{ ...item, accepted_answers: ["14"] }] }),
    request({ items: [{ ...item, prompt: "36 + □ = 50" }] }), request({ format: "other" }), request({ version: 2 }), request({ worksheet_id: "" }), request({ submission_id: "../x" }),
    request({ items: [] }), request({ items: Array.from({ length: 11 }, (_, index) => ({ ...item, item_id: `i${index}`, label: String(index) })) }),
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
  // Not among the tools a model may call in an ordinary conversation.
  assert.deepEqual(tool.contexts, ["octos-learn-worksheet"]);
  const validate = new Ajv({ strict: false }).compile(action.input_schema);
  const { worksheet_media: _media, ...asked } = request();
  assert.ok(validate({ ...asked, paths: ["sheet.png"] }), JSON.stringify(validate.errors));
  for (const extra of [{ answers: {} }, { items: [{ ...asked.items[0], answer: "14" }] }, { paths: ["a.png", "b.png"] }, { paths: [] }]) assert.ok(!validate({ ...asked, paths: ["sheet.png"], ...extra }));
  assert.ok(new Ajv({ strict: false }).compile(tool.input_schema)(request()));
});
