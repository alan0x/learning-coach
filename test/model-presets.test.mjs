// Phase 3 Helium preset (src/model-presets.ts): the exact model ID gemini-helium gets MEDIUM thinking on the lesson's
// opening requests and the frozen P1 paragraph on bootstrap, outline and section requests; every other model is
// unchanged. Offline: a loopback stub answers; the request bodies Coach sends are compared.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import {
  callStructuredModel, COMPACT_JSON_INSTRUCTION, createStructuredModelClient,
  PHASE3_HELIUM_MODEL, PHASE3_TEACHING_PARAGRAPH, presetSystemTexts, presetThinkingLevel,
} from "../main";

const ENV = ["OLL_PROVIDER", "OLL_MODEL", "GEMINI_API_KEY", "GEMINI_BASE_URL", "OCTOS_PROFILE_LLM_PROVIDER", "OCTOS_PROFILE_LLM_MODEL",
  "OLL_MODEL_REQUEST_ATTEMPTS", "OLL_THINKING_LEVEL", "OLL_TASK_THINKING_LEVEL", "OLL_SECTION_THINKING_LEVEL"];
async function withEnv(values, run) {
  const saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
  try { for (const k of ENV) delete process.env[k]; Object.assign(process.env, values); return await run(); }
  finally { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
}

// Every lesson-plan request kind, as the generator labels it (practice and visual parameters ride the section label).
const KINDS = [
  { kind: "bootstrap", label: "lesson-plan-bootstrap", part: "bootstrap", section: 1 },
  { kind: "outline", label: "lesson-plan-outline", part: "outline" },
  { kind: "section", label: "lesson-plan-section", part: "section", section: 2 },
  { kind: "practice", label: "lesson-plan-section", part: "practice", section: 2 },
  { kind: "visual_parameters", label: "lesson-plan-section", part: "visual_parameters", section: 1 },
];
const schema = { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] };
const request = ({ label, part, section }) => ({ label, turnId: "preset-test", systemPrompt: "Own system prompt.", prompt: "{\"task\":1}",
  responseSchema: schema, lessonPlanPart: part, ...(section ? { lessonPlanSection: section } : {}), lessonPlanAttempt: 1 });

async function capture(model, extraEnv = {}) {
  const received = [];
  const server = createServer(async (req, res) => {
    let body = ""; for await (const chunk of req) body += chunk;
    received.push({ url: req.url, body });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "{\"ok\":true}" }] } }] }));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    await withEnv({ OCTOS_PROFILE_LLM_PROVIDER: "google", OCTOS_PROFILE_LLM_MODEL: model, GEMINI_API_KEY: "fixture-key",
      GEMINI_BASE_URL: `http://127.0.0.1:${server.address().port}`, OLL_MODEL_REQUEST_ATTEMPTS: "1", ...extraEnv }, async () => {
      const client = await createStructuredModelClient();
      for (const kind of KINDS) await callStructuredModel(client, request(kind));
    });
  } finally { await new Promise((done) => server.close(done)); }
  return KINDS.map((kind, i) => ({ ...kind, url: received[i].url, raw: received[i].body, body: JSON.parse(received[i].body) }));
}
const texts = (body) => body.systemInstruction.parts.map((part) => part.text);
const sha = (text) => createHash("sha256").update(text).digest("hex");

test("the frozen P1 paragraph is carried exactly (170 characters, sha256 of the trimmed frozen file)", () => {
  assert.equal(PHASE3_HELIUM_MODEL, "gemini-helium");
  assert.equal([...PHASE3_TEACHING_PARAGRAPH].length, 170);
  assert.equal(sha(PHASE3_TEACHING_PARAGRAPH), "0e68894ddccbba8d0f0f56ff21d44b6d241c42405930966d725a19373ec3783e");
  assert.equal(PHASE3_TEACHING_PARAGRAPH, PHASE3_TEACHING_PARAGRAPH.trim());
});

test("gemini-helium: MEDIUM on bootstrap and outline, LOW after; P1 between the own prompt and the compact line on bootstrap, outline and section only", async () => {
  for (const sent of await capture("gemini-helium")) {
    assert.equal(sent.url, "/models/gemini-helium:generateContent");
    const opening = sent.kind === "bootstrap" || sent.kind === "outline";
    assert.equal(sent.body.generationConfig.thinkingConfig.thinkingLevel, opening ? "MEDIUM" : "LOW", sent.kind);
    const withP1 = ["bootstrap", "outline", "section"].includes(sent.kind);
    assert.deepEqual(texts(sent.body), withP1
      ? ["Own system prompt.", PHASE3_TEACHING_PARAGRAPH, COMPACT_JSON_INSTRUCTION]
      : ["Own system prompt.", COMPACT_JSON_INSTRUCTION], sent.kind);
  }
});

test("gemini-3.6-flash and other models: no preset; every request is byte-identical to a model without any preset", async () => {
  const flash = await capture("gemini-3.6-flash");
  const plain = await capture("gemini-test");
  for (const [i, sent] of flash.entries()) {
    assert.equal(sent.raw, plain[i].raw, sent.kind);
    assert.equal(sent.body.generationConfig.thinkingConfig.thinkingLevel, "LOW", sent.kind);
    assert.deepEqual(texts(sent.body), ["Own system prompt.", COMPACT_JSON_INSTRUCTION], sent.kind);
    assert.ok(!sent.raw.includes(PHASE3_TEACHING_PARAGRAPH), sent.kind);
  }
  // Only the exact ID: a versioned or neighbouring name gets no preset either.
  for (const model of ["gemini-helium-001", "gemini-helium-latest", "models/gemini-helium", "gemini-4-neon"]) {
    const other = await capture(model);
    for (const [i, sent] of other.entries()) assert.equal(sent.raw, plain[i].raw, `${model} ${sent.kind}`);
  }
});

test("an explicit thinking environment setting still wins over the Helium preset", async () => {
  const forced = await capture("gemini-helium", { OLL_TASK_THINKING_LEVEL: "LOW", OLL_SECTION_THINKING_LEVEL: "HIGH" });
  assert.deepEqual(forced.map((sent) => sent.body.generationConfig.thinkingConfig.thinkingLevel), ["LOW", "LOW", "HIGH", "HIGH", "HIGH"]);
  assert.deepEqual(forced.map((sent) => texts(sent.body).length), [3, 3, 3, 2, 2], "P1 placement does not depend on the thinking setting");
});

test("the shared request builder applies model limits after resolving a global thinking override", async () => {
  for (const [model, expected] of [["gemini-3.6-flash", "MINIMAL"], ["gemini-helium", "LOW"], ["gemini-2.5-pro", undefined]]) {
    for (const { body, kind } of await capture(model, { OLL_THINKING_LEVEL: "minimal" })) {
      assert.equal(body.generationConfig.thinkingConfig?.thinkingLevel, expected, `${model} ${kind}`);
    }
  }
});

test("the preset helpers: thinking only on the opening labels, P1 only on bootstrap, outline and section parts", () => {
  assert.equal(presetThinkingLevel("gemini-helium", "lesson-plan-bootstrap"), "MEDIUM");
  assert.equal(presetThinkingLevel("gemini-helium", "lesson-plan-outline"), "MEDIUM");
  for (const label of ["lesson-plan-section", "selection-classification", "selection-enhancement", "topic-analysis-search", "teach-review"]) {
    assert.equal(presetThinkingLevel("gemini-helium", label), undefined, label);
  }
  for (const part of ["practice", "visual_parameters", undefined]) assert.deepEqual(presetSystemTexts("gemini-helium", part), [], String(part));
  for (const model of ["gemini-3.6-flash", undefined, "GEMINI-HELIUM"]) {
    assert.equal(presetThinkingLevel(model, "lesson-plan-bootstrap"), undefined);
    assert.deepEqual(presetSystemTexts(model, "bootstrap"), []);
  }
});
