// The provider qualification suite (eval/provider-qualification-cases.json, scripts/eval-provider.mjs): the case file
// keeps up with what Coach offers, and the harness's own checks do what they say. No model call.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { checkExpectations, cutNarration, loadCases, selectCases, summarize } from "../scripts/eval-provider.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const cases = loadCases();
const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));

test("every component line Coach offers has a qualification case", () => {
  // A new component is a new schema and new rules for the model: a model qualifies on it before it is trusted with it.
  const legacy = api.OFFERED_RECIPES.filter((component) => !api.ROUTE_B_RETIRES.includes(component));
  const routeB = api.ROUTE_B_OFFERED.map((component) => api.ROUTE_B_NAMES[component]);
  const covered = new Set(cases.map((each) => each.component).filter(Boolean));
  const missing = [...new Set([...legacy, ...routeB])].filter((line) => !covered.has(line));
  assert.deepEqual(missing, [], `add a case to eval/provider-qualification-cases.json for: ${missing.join(", ")}`);
  const stale = [...covered].filter((line) => !legacy.includes(line) && !routeB.includes(line));
  assert.deepEqual(stale, [], `cases name components Coach no longer offers: ${stale.join(", ")}`);
});

test("cases are well formed: unique ids, known tools, images present, scores for components", () => {
  const tools = new Set(manifest.tools.map((each) => each.name));
  assert.equal(new Set(cases.map((each) => each.id)).size, cases.length);
  for (const each of cases) {
    assert.ok(tools.has(each.tool), `${each.id}: unknown tool ${each.tool}`);
    assert.ok(["core", "full"].includes(each.tier), `${each.id}: tier`);
    assert.ok(each.source, `${each.id}: source`);
    assert.equal("turn_id" in each.input, false, `${each.id}: the harness writes turn_id`);
    if (each.image) {
      assert.ok(existsSync(new URL(`../eval/provider-qualification/images/${each.image}`, import.meta.url)), `${each.id}: image`);
      assert.ok(each.media_field, `${each.id}: media_field`);
    }
    if (each.component) assert.equal(each.input.component_scores?.[each.component], 0.9, `${each.id}: Jev score for ${each.component}`);
  }
  for (const group of ["legacy-component", "route-b-component", "board-writing", "image-lesson", "selection", "teaching"]) {
    assert.ok(cases.some((each) => each.group === group && each.tier === "core"), `core tier has ${group}`);
    assert.ok(cases.some((each) => each.group === group && each.input.language?.startsWith?.("zh")) || ["selection", "teaching"].includes(group), `${group} has Chinese`);
  }
});

test("selection by tier and by id or group", () => {
  assert.ok(selectCases(cases, { tier: "core" }).every((each) => each.tier === "core"));
  assert.equal(selectCases(cases, { tier: "full" }).length, cases.length);
  assert.deepEqual(selectCases(cases, { only: "RB-clock,teaching" }).map((each) => each.group).filter((g) => g !== "teaching"), ["route-b-component", "route-b-component"]);
});

test("cut narration: a spoken line that stops mid-sentence, in either language", () => {
  const lesson = {
    steps: [{ beats: [
      { say: "先说细胞膜。上节课我们说它是" },
      { say: "Rise is 8 minus 2, and the run is 4 minus 1, so the slope is" },
      { say: "细胞膜控制物质进出细胞。" },
      { say: "So the slope is 2." },
      // A quoted question ends the sentence with its closing quote, curly or ASCII.
      { say: "The question is: 'What is the chance that a pet owner is a girl?'" },
      { say: "好！" },
    ] }],
    // A task is an instruction and often has no full stop; it is not narration.
    lesson: { tasks: [{ prompt: "拖动滑杆将底数 a 调整为 3.5" }] },
    close: { summary: "两条直线的交点是方程组的解，因为交点坐标同时满足两条直线的方程——这正是方程组" },
  };
  assert.deepEqual(cutNarration(lesson).map((each) => each.path), ["steps[].beats[].say", "steps[].beats[].say", "close.summary"]);
});

test("expectations: disposition, classification, review statuses and LaTeX", () => {
  const ok = { success: true, structured_metadata: { lesson_disposition: "clarify" } };
  assert.deepEqual(checkExpectations({ lesson_disposition: "clarify" }, ok), []);
  assert.equal(checkExpectations({ lesson_disposition: "clarify" }, { success: true, structured_metadata: {} }).length, 1);
  assert.deepEqual(checkExpectations({ lesson_disposition: "lesson" }, { success: true, structured_metadata: {} }), []);
  assert.deepEqual(checkExpectations({ lesson_disposition: "lesson" }, ok), ["lesson_disposition clarify (expected lesson)"]);
  const review = { structured_metadata: { teach_review: { cards: [{ key: "card-1", status: "good" }, { key: "card-2", status: "good" }] } } };
  assert.deepEqual(checkExpectations({ review_statuses: { "card-1": "good", "card-2": "check" } }, review), ["review card-2 good (expected check)"]);
  const ink = { structured_metadata: { teach_ink_to_math: { latex: "\\dfrac{3}{4} + \\dfrac{1}{6}" } } };
  assert.deepEqual(checkExpectations({ ink_latex: "\\frac{3}{4}+\\frac{1}{6}" }, ink), []);
  assert.deepEqual(checkExpectations({ ink_latex: "\\frac{3}{4}+\\frac{1}{6}" }, { structured_metadata: { teach_ink_to_math: { latex: "3/4 + 1/6 = ?" } } }), []);
  assert.equal(checkExpectations({ ink_latex: "\\frac{3}{4}+\\frac{1}{6}" }, { structured_metadata: { teach_ink_to_math: { latex: "3/4 + 1/5" } } }).length, 1);
  assert.deepEqual(checkExpectations({ selection_kind: "math" }, { structured_metadata: { selection_classification: { kind: "text" } } }), ["selection kind text (expected math)"]);
  const task = (kind) => ({ lesson: { tasks: [{ completion: { kind } }] } });
  assert.deepEqual(checkExpectations({ component_answer_task: true }, ok, task("component_answer")), []);
  assert.equal(checkExpectations({ component_answer_task: true }, ok, task("numeric_answer")).length, 1);
  assert.equal(checkExpectations({ component_answer_task: true }, ok, undefined).length, 1);
});

test("summary: a case whose component was not offered is the case's fault, not the model's", () => {
  const row = (id, extra) => ({ id, group: "g", pass: true, success: true, error_code: null, expectation_failures: [], elapsed_ms: 1000, model_calls: 1, failed_calls: [], finish_reasons: ["STOP"], prompt_tokens: 1, output_tokens: 1, thought_tokens: 0, rejections: [], cut_narration: [], ...extra });
  const summary = summarize([
    row("a"),
    row("b", { cut_narration: [{ path: "say", tail: "它是" }] }),
    row("c", { pass: false, success: false, error_code: "X_FAILED", failed_calls: ["lesson-plan-section:X_RESPONSE_TRUNCATED"] }),
    row("d", { component: "clock", component_offered: false, pass: false }),
  ]);
  assert.equal(summary.pass, 2);
  assert.equal(summary.clean_pass, 1);
  assert.deepEqual(summary.invalid_cases, ["d"]);
  assert.equal(summary.pass_rate, 2 / 3);
  assert.deepEqual(summary.error_codes, [["X_FAILED", 1]]);
  // A truncated reply is refused before its finish reason is logged; it is counted from the failed call.
  assert.equal(summary.truncated_calls, 1);
});
