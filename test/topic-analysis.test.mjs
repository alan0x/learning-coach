import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const directory = join(root, "data/topic-catalog");
const metadata = JSON.parse(await readFile(join(directory, "metadata.json"), "utf8"));
const bundle = await build({ entryPoints: [join(root, "src/topic-analysis.ts")], bundle: true, platform: "node", format: "esm", write: false });
const { loadTopicCatalog } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`);
const catalog = loadTopicCatalog(directory);
const slope = "cn:math:g8:linear-functions";
const ohm = "cn:phys:g9:ohm";
const jobId = "a".repeat(64);
const capability = "fixture-capability_0123456789ABCDEFGHIJKLMN";
const input = {
  schema: 1, input_sha256: "b".repeat(64), source_kind: "question_submitted", taxonomy: metadata,
  units: [{ unit_id: "question", kind: "question", content: "斜率是什么？", media_references: [], missing_media: false }],
};

test("Chinese and English curriculum terms rank the intended Mathematics topic first", () => {
  for (const [id, queries] of [
    [slope, ["斜率", "一次函数", "如何求斜率？", "slope of a line", "slope", "gradient", "两点作图", "Two point graphs"]],
    ["cn:math:g1:additive-comparison", ["比较求差", "连续两问"]],
    ["cn:math:g2:cardinal-directions", ["东南西北", "四个方向"]],
    ["cn:math:g3:number-codes", ["数字编码", "用数字编码表示日期"]],
    ["cn:math:g4:triangle-classification", ["三角形分类", "按边分类"]],
    ["cn:math:g4:day-trip", ["旅游计划"]],
    ["cn:math:g6:water-survey", ["节水方案"]],
    ["cn:math:g6:lunch-survey", ["营养午餐", "读图比较营养午餐方案"]],
    ["cn:math:g2:corners", ["两点之间线段最短", "用无刻度直尺和圆规作等长线段"]],
    ["cn:math:g4:wide-product", ["计算器", "用计算器核查"]],
    ["cn:math:g4:bar-charts", ["复式条形图"]],
    ["cn:math:g5:polygon", ["平行四边形面积", "画对应高"]],
    ["cn:math:g5:factors", ["最大公因数", "最小公倍数"]],
    ["cn:math:g5:sliding-curtain", ["拉窗帘"]],
    ["cn:math:g8:pythagorean-theorem", ["勾股定理"]],
    ["cn:math:g9:inscribed-angle", ["圆周角"]],
    ["cn:math:g5:fraction-sums", ["分数加减"]],
    ["cn:math:g6:circle", ["circle", "圆"]],
    ["cn:math:g6:ratios", ["比", "比？", "ratio"]],
    ["cn:math:g3:fractions", ["fractions"]],
    ["cn:math:g3:perimeter", ["perimeter"]],
    ["cn:math:g9:quadratic-functions", ["quadratic"]],
  ]) {
    for (const query of queries) {
      const hits = catalog.search(query);
      assert.equal(hits[0]?.id, id, query);
      assert.ok(hits.every((topic) => topic.subject === "Mathematics"), query);
    }
  }
});

test("punctuation preserves phrase ranking and the minimum evidence for long Chinese queries", () => {
  assert.deepEqual(catalog.search("比？"), catalog.search("比"));
  assert.deepEqual(catalog.search('“ratio,”'), catalog.search("ratio"));
  assert.deepEqual(catalog.search("《欧姆定律》"), []);
  assert.equal(catalog.search("《欧姆定律》", 1, { includeDisabled: true })[0]?.id, ohm);
});

test("disabled subjects require an explicit search opt-in and remain ineligible for mapping", async () => {
  assert.deepEqual(catalog.enabledSubjects, new Set(["Mathematics"]));
  const { topics } = JSON.parse(await readFile(join(directory, "catalog.json"), "utf8"));
  assert.equal(topics.filter(({ id }) => catalog.has(id)).length, 252);
  for (const { id, subject } of topics) {
    assert.equal(catalog.isEnabled(id), subject === "Mathematics", id);
    assert.equal(catalog.has(id), catalog.isEnabled(id), id);
  }
  for (const [query, subject, id] of [
    ["欧姆定律", "Physics", ohm],
    ["光合作用", "Biology", "cn:bio:g7:leaf-photosynthesis"],
    ["鸦片战争", "History", "cn:hist:g8:opium-wars"],
    ["音序查字法", "Chinese", "cn:zh:g1:pinyin-dictionary"],
  ]) {
    assert.deepEqual(catalog.search(query), [], query);
    const hits = catalog.search(query, undefined, { includeDisabled: true });
    assert.equal(hits[0]?.id, id, query);
    assert.ok(hits.every((topic) => topic.subject === subject), query);
    assert.equal(catalog.has(id), false);
    assert.deepEqual(catalog.search(query, 1, { includeDisabled: false }), []);
  }
});

test("catalog loading requires known enabled subjects and checks the optional enabled count", async (t) => {
  const temp = await mkdtemp(join(tmpdir(), "topic-catalog-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  await copyFile(join(directory, "catalog.json"), join(temp, "catalog.json"));
  const load = async (overrides) => {
    await writeFile(join(temp, "metadata.json"), JSON.stringify({ ...metadata, ...overrides }));
    return loadTopicCatalog(temp);
  };
  for (const enabled_subjects of [undefined, null, [], "Mathematics", [42], [""], ["Mathematics", "Unknown"]]) {
    await assert.rejects(load({ enabled_subjects }), /Invalid enabled subjects/);
  }
  for (const enabled_topic_count of [0, metadata.enabled_topic_count - 1, String(metadata.enabled_topic_count), null]) {
    await assert.rejects(load({ enabled_topic_count }), /Invalid enabled topic count/);
  }
  const physics = await load({ enabled_subjects: ["Physics"], enabled_topic_count: undefined });
  assert.equal(physics.has(ohm), true);
  assert.equal(physics.has(slope), false);
  const both = await load({ enabled_subjects: ["Mathematics", "Physics"], enabled_topic_count: metadata.subjects.Mathematics + metadata.subjects.Physics });
  assert.ok(both.has(slope) && both.has(ohm));
});

async function listen(handler) {
  const server = createServer(handler);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}
const reply = (value) => JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: typeof value === "string" ? value : JSON.stringify(value) }] } }] });

async function run({ model, history, toolInput = { job_id: jobId, capability, input } }) {
  const prompts = [], callbacks = [];
  const modelServer = await listen(async (request, response) => {
    let body = ""; for await (const chunk of request) body += chunk;
    prompts.push(JSON.parse(body));
    const next = model[prompts.length - 1];
    response.writeHead(next.status ?? 200, { "content-type": "application/json", "retry-after": "0.001" });
    response.end(next.status ? '{"error":{"message":"fixture outage"}}' : reply(next));
  });
  const historyServer = await listen(async (request, response) => {
    let body = ""; for await (const chunk of request) body += chunk;
    callbacks.push({ url: request.url, authorization: request.headers.authorization, body: JSON.parse(body) });
    response.writeHead(history?.status ?? 200, { "content-type": "application/json" });
    response.end(JSON.stringify(history?.body ?? { recorded: true }));
  });
  const workDirectory = await mkdtemp(join(tmpdir(), "topic-analysis-"));
  try {
    const env = { ...process.env, OCTOS_PROFILE_LLM_PROVIDER: "google", OCTOS_PROFILE_LLM_MODEL: "gemini-test", GEMINI_API_KEY: "fixture-key",
      GEMINI_BASE_URL: modelServer.url, OLL_MODEL_REQUEST_ATTEMPTS: "1", OCTOS_WORK_DIR: workDirectory, OCTOS_LEARN_HISTORY_URL: historyServer.url };
    const child = spawn(resolve(root, "main"), ["oll_analyze_topics"], { env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.stdin.end(JSON.stringify(toolInput));
    const exitCode = await new Promise((done, reject) => { child.once("close", done); child.once("error", reject); });
    return { exitCode, stdout, stderr, prompts, callbacks, result: JSON.parse(stdout.trim().split("\n").at(-1)) };
  } finally {
    await new Promise((done) => modelServer.server.close(done));
    await new Promise((done) => historyServer.server.close(done));
    await rm(workDirectory, { recursive: true, force: true });
  }
}

test("searches the bundled catalog, classifies with its candidates and hands the result back with the capability", async () => {
  const outcome = await run({ model: [
    { queries: ["slope of a line", "gradient", "斜率", "一次函数", "欧姆定律"] },
    { units: [{ unit_id: "question", status: "mapped", topics: [{ topic_id: slope, quote: "斜率" }], reason: "Asks what slope is." }] },
  ] });
  assert.equal(outcome.exitCode, 0, outcome.stderr);
  assert.equal(outcome.result.success, true);
  assert.equal(outcome.callbacks.length, 1);
  const [callback] = outcome.callbacks;
  assert.equal(callback.url, `/api/learn/history/analysis/callback/${jobId}`);
  assert.equal(callback.authorization, `Bearer ${capability}`);
  assert.deepEqual(callback.body, { result: { schema: 1, input_sha256: input.input_sha256,
    units: [{ unit_id: "question", status: "mapped", topics: [{ topic_id: slope, quote: "斜率" }], reason: "Asks what slope is." }] } });
  // The second call only offers topics the lexical search actually returned.
  const second = outcome.prompts[1].contents[0].parts[0].text;
  const listed = JSON.parse(second.split("\n").at(-1));
  assert.ok(listed.every(({ id }) => catalog.has(id)));
  const topic = listed.find(({ id }) => id === slope);
  assert.equal(topic.name, "一次函数的图像与性质");
  assert.match(topic.nameEn, /Slope/);
  assert.equal(topic.stage, "middle");
  assert.equal(topic.grade, 8);
  assert.ok(topic.keywords.includes("gradient"));
  assert.ok(topic.subskills.includes("两点作图"));
  assert.ok(!outcome.stderr.includes("fixture-key") && !outcome.stderr.includes(capability), "credentials must not be logged");
});

test("a classifier cannot send a disabled or unlisted topic to learner history", async () => {
  for (const topic_id of [ohm, "cn:math:g6:circle"]) {
    const outcome = await run({ model: [
      { queries: ["斜率", "欧姆定律"] },
      { units: [{ unit_id: "question", status: "mapped", topics: [{ topic_id, quote: "斜率" }], reason: "x" }] },
    ] });
    assert.equal(outcome.result.success, false);
    assert.equal(outcome.callbacks.length, 1);
    assert.equal(outcome.callbacks[0].body.failure, "invalid-analysis-result");
    assert.equal(outcome.callbacks[0].body.result, undefined);
  }
});

test("a model outage is reported as a failed turn, which the service may retry once", async () => {
  const outcome = await run({ model: [{ status: 503 }] });
  assert.equal(outcome.result.success, false);
  assert.equal(outcome.callbacks.length, 1);
  assert.equal(outcome.callbacks[0].body.failure, "analysis-turn-failed");
  assert.match(outcome.callbacks[0].body.detail, /^[\x20-\x7e]{1,200}$/);
});

test("a reply that is not JSON is reported as unparseable, which is not retried", async () => {
  const outcome = await run({ model: [{ queries: ["slope"] }, "not json"] });
  assert.equal(outcome.result.success, false);
  assert.equal(outcome.callbacks[0].body.failure, "unparseable-analysis-result");
});

test("a result the service rejects is reported as not accepted", async () => {
  const outcome = await run({
    model: [{ queries: ["slope"] }, { units: [{ unit_id: "question", status: "mapped", topics: [{ topic_id: slope, quote: "不在原文里" }], reason: "x" }] }],
    history: { status: 400, body: { error: "Analysis evidence or catalog reference is invalid" } },
  });
  assert.equal(outcome.result.success, false);
  assert.match(outcome.result.output, /did not accept.*400.*evidence/);
});

test("history errors cannot expose a full or truncated capability on stdout or stderr", async () => {
  const prefix = capability.slice(0, 16);
  for (const [error, expected] of [
    [`Rejected Bearer ${capability}`, "Rejected Bearer [redacted]"],
    // The 200-character limit lands inside the capability before redaction.
    [`${"x".repeat(184)}${capability} rejected`, `${"x".repeat(184)}[redacted] rejec`],
    [`Rejected Bearer ${prefix}...`, "[redacted]"],
  ]) {
    const outcome = await run({
      model: [{ queries: ["slope"] }, { units: [{ unit_id: "question", status: "unknown", topics: [], reason: "x" }] }],
      history: { status: 403, body: { error } },
    });
    assert.equal(outcome.exitCode, 1);
    assert.equal(outcome.result.output, `The history service did not accept the analysis (403: ${expected}).`);
    for (const stream of [outcome.stdout, outcome.stderr]) {
      assert.ok(!stream.includes(prefix));
    }
  }
});

test("material for another catalog version is never sent to the model", async () => {
  const outcome = await run({ model: [], toolInput: { job_id: jobId, capability, input: { ...input, taxonomy: { ...metadata, catalog_sha256: "d".repeat(64) } } } });
  assert.equal(outcome.prompts.length, 0);
  assert.equal(outcome.callbacks[0].body.failure, "invalid-analysis-result");
  assert.match(outcome.callbacks[0].body.detail, /different topic catalog/);
});

test("malformed tool input is refused before any request", async () => {
  const outcome = await run({ model: [], toolInput: { job_id: "x", capability, input } });
  assert.equal(outcome.result.success, false);
  assert.equal(outcome.prompts.length + outcome.callbacks.length, 0);
});
