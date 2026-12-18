// C1 (owner, 2026-12-18): the lesson's result is its last card and the one card its close names. The outline states it
// (close.result_kind, close.result; the schema requires both); the program writes it in the last section's last moment
// after the speech, below the last card, and names it alone in close.focus (B1's takeaway; OLL's end framing).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const { completeLessonPlanFixtures } = await import(new URL("./lesson-plan-course-fixtures.mjs", import.meta.url));
const run5 = JSON.parse(await readFile(new URL("./fixtures/number-line-run5-replies.json", import.meta.url), "utf8"));

const writes = (lesson) => lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.do === "write");
const withResult = (name, result) => {
  const plan = structuredClone(completeLessonPlanFixtures[name]);
  if (result) plan.close.result = result;
  return plan;
};

for (const name of ["quadratic_translation", "unit_circle_to_sine"]) {
  test(`a math result is the lesson's last card, after the speech, below the last card, and the one card the close names (${name})`, () => {
    const before = api.compileAndValidateLessonPlan(withResult(name));
    const compiled = api.compileAndValidateLessonPlan(withResult(name, { kind: "math", line: "y_{\\max} = 4" }));
    const beat = compiled.lesson.steps.at(-1).beats.at(-1);
    const card = beat.actions.at(-1);
    assert.deepEqual(card, {
      do: "write", as: "lesson-result", kind: "math", role: "derivation", content: { latex: "y_{\\max} = 4" },
      place: { relation: "below", anchor: writes(before.lesson).at(-1).as }, when: "after_speech",
    });
    assert.deepEqual(compiled.lesson.close.focus, ["lesson-result"]);
    // Nothing else changes: the same steps without the card.
    const without = structuredClone(compiled.lesson.steps);
    without.at(-1).beats.at(-1).actions.pop();
    assert.deepEqual(without, before.lesson.steps);
  });
}

test("a text result is written as text, its role explanation, and named alone", () => {
  const compiled = api.compileAndValidateLessonPlan(withResult("quadratic_translation", { kind: "text", line: "The vertex moves with h and k." }));
  const card = writes(compiled.lesson).at(-1);
  assert.equal(card.as, "lesson-result");
  assert.equal(card.kind, "text");
  assert.equal(card.role, "explanation");
  assert.deepEqual(card.content, { text: "The vertex moves with h and k." });
  assert.deepEqual(compiled.lesson.close.focus, ["lesson-result"]);
});

test("a result the lesson already wrote (spacing aside) is that card: named alone, never written twice", () => {
  const plan = withResult("quadratic_translation");
  const placement = { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" };
  plan.sections.at(-1).moments.at(-1).actions.push({ action: "create", kind: "math", role: "conclusion", content: { latex: "y_{\\max}=4" }, placement });
  const before = api.compileAndValidateLessonPlan(structuredClone(plan));
  plan.close.result = { kind: "math", line: "y_{\\max} = 4" };
  const compiled = api.compileAndValidateLessonPlan(plan);
  const same = writes(compiled.lesson).find((action) => action.content?.latex === "y_{\\max}=4");
  assert.ok(same);
  assert.equal(writes(compiled.lesson).some((action) => action.as === "lesson-result"), false);
  assert.deepEqual(compiled.lesson.steps, before.lesson.steps);
  assert.deepEqual(compiled.lesson.close.focus, [same.as]);
});

test("a card revised away from the result is not the result: it is matched as last shown, and the result is written", () => {
  const plan = withResult("quadratic_translation");
  const placement = { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" };
  const moments = plan.sections.at(-1).moments;
  moments.at(-1).actions.push({ action: "create", kind: "math", role: "conclusion", content: { latex: "y_{\\max} = 4" }, placement });
  const compiledBefore = api.compileAndValidateLessonPlan(structuredClone(plan));
  const written = writes(compiledBefore.lesson).at(-1);
  const local = { source: "local_board_item", moment: moments.length, item: moments.at(-1).actions.filter((action) => action.action === "create").length };
  moments.push({ narration: "改一下。", delivery: "neutral", actions: [{ action: "revise", reference: local, kind: "math", content: { latex: "y_{\\max} = 5" }, reason: "改正" }] });
  plan.close.result = { kind: "math", line: "y_{\\max} = 4" };
  const compiled = api.compileAndValidateLessonPlan(plan);
  assert.ok(compiled.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).some((action) => action.do === "revise" && action.target === written.as));
  assert.equal(writes(compiled.lesson).at(-1).as, "lesson-result");
  assert.deepEqual(compiled.lesson.close.focus, ["lesson-result"]);
  // And a card revised to the result is that card.
  plan.close.result = { kind: "math", line: "y_{\\max} = 5" };
  const revisedTo = api.compileAndValidateLessonPlan(plan);
  assert.equal(writes(revisedTo.lesson).some((action) => action.as === "lesson-result"), false);
  assert.deepEqual(revisedTo.lesson.close.focus, [written.as]);
});

test("a card with the result's content written as a wrong attempt or a question is not the result", () => {
  for (const role of ["wrong_attempt", "question"]) {
    const plan = withResult("quadratic_translation");
    const placement = { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" };
    plan.sections.at(-1).moments.at(-1).actions.push({ action: "create", kind: "math", role, content: { latex: "y_{\\max} = 4" }, placement });
    plan.close.result = { kind: "math", line: "y_{\\max} = 4" };
    const compiled = api.compileAndValidateLessonPlan(plan);
    assert.equal(writes(compiled.lesson).at(-1).as, "lesson-result", role);
    assert.deepEqual(compiled.lesson.close.focus, ["lesson-result"], role);
  }
});

test("practice keeps the anchor the lesson states: the result is written below the same card, and the player orders it above the practice", () => {
  const plan = withResult("quadratic_translation");
  const placement = { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" };
  const last = plan.sections.at(-1);
  last.moments.at(-1).actions.push({ action: "create", kind: "math", role: "derivation", content: { latex: "y = (x - 2)^2 + 1" }, placement });
  const item = last.moments.at(-1).actions.filter((action) => action.action === "create").length;
  const reflection = { kind: "reflection", reference: { source: "local_board_item", moment: last.moments.length, item }, prompt: "顶点在哪里？", answer: "在 (2, 1)。" };
  last.student_activities = [...(last.student_activities ?? []), reflection];
  const before = api.compileAndValidateLessonPlan(structuredClone(plan));
  plan.close.result = { kind: "math", line: "(2, 1)" };
  const compiled = api.compileAndValidateLessonPlan(plan);
  // The result goes below the card the reflection is anchored to; the reflection's anchor is unchanged.
  assert.deepEqual(compiled.lesson.lesson.reflections, before.lesson.lesson.reflections);
  assert.deepEqual(compiled.lesson.lesson.tasks, before.lesson.lesson.tasks);
  const lastPrefix = `section-${String(plan.sections.length).padStart(2, "0")}-`;
  assert.equal(writes(compiled.lesson).at(-1).place.anchor, compiled.lesson.lesson.reflections.find((each) => each.as.startsWith(lastPrefix)).anchor);
});

for (const [why, line, kind] of [["asks a question", "x = ?", "math"], ["asks in Chinese", "最大值是多少？", "text"], ["leaves \\square to fill", "k_{\\max} = \\square", "math"], ["leaves a ___ blank", "答案是 ___", "text"], ["leaves an empty underline", "x = \\underline{\\quad}", "math"]]) {
  test(`a result that ${why} concludes nothing (A3's safeguard): left out, recorded, and the close is as without one`, () => {
    const plan = withResult("quadratic_translation");
    const placement = { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" };
    plan.sections.at(-1).moments.at(-1).actions.push({ action: "create", kind: "math", role: "derivation", content: { latex: "y_{\\max} = 4" }, placement });
    const without = api.compileAndValidateLessonPlan(structuredClone(plan));
    plan.close.result = { kind, line };
    const compiled = api.compileAndValidateLessonPlan(plan);
    assert.equal(writes(compiled.lesson).some((action) => action.as === "lesson-result"), false);
    assert.deepEqual(compiled.lesson.close.focus, without.lesson.close.focus);
    assert.deepEqual(compiled.lesson.steps, without.lesson.steps);
    assert.ok(compiled.view_adjustments.some((adjustment) => adjustment.reason === "result_left_out" && /close\.result/u.test(adjustment.detail)), JSON.stringify(compiled.view_adjustments));
  });
}

test("without a result the close is as before: the outline's focus, then the last formula or note (A3)", () => {
  const plan = withResult("quadratic_translation");
  const placement = { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" };
  plan.sections.at(-1).moments.at(-1).actions.push({ action: "create", kind: "math", role: "conclusion", content: { latex: "y_{\\max} = 4" }, placement });
  const compiled = api.compileAndValidateLessonPlan(plan);
  assert.ok(compiled.lesson.close.focus.length >= 2);
  assert.equal(compiled.lesson.close.focus.at(-1), writes(compiled.lesson).at(-1).as);
  assert.equal(writes(compiled.lesson).some((action) => action.as === "lesson-result"), false);
});

test("a math result the board cannot show as a formula is written as text, recorded, and still named (A2's fallback)", () => {
  const compiled = api.compileAndValidateLessonPlan(withResult("quadratic_translation", { kind: "math", line: "A = \\frac{A_0}{\\sin(\\theta)" }));
  const card = writes(compiled.lesson).at(-1);
  assert.equal(card.as, "lesson-result");
  assert.ok(typeof card.content.text === "string" && !("latex" in card.content), JSON.stringify(card.content));
  assert.ok(compiled.view_adjustments.some((adjustment) => adjustment.reason === "math_as_text" && /close\.result/u.test(adjustment.detail)), JSON.stringify(compiled.view_adjustments));
  assert.deepEqual(compiled.lesson.close.focus, ["lesson-result"]);
});

test("a plan's close.result must be {kind: math or text, line}; anything else is refused at validation (the reply's is settled first)", () => {
  for (const result of [{ kind: "chart", line: "x" }, { kind: "math", line: "  " }, { kind: "math" }, "x = 2", { kind: "text", line: "x".repeat(api.LESSON_RESULT_MAX + 1) }]) {
    assert.throws(() => api.compileAndValidateLessonPlan(withResult("quadratic_translation", result)), /result/u, JSON.stringify(result).slice(0, 60));
  }
});

test("an outline ended early (sections removed) states no result: the result was the removed sections' to reach", () => {
  const outline = {
    version: "0.1", title: "Two parts", goals: ["one", "two"], numbers: [{ initial: 1, min: 0, max: 2 }],
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2] }, { request_part: 2, treatment: "teach", sections: [2] }],
    course_visuals: [{ capability: "number_line", create_section: 1, use_sections: [1, 2], relation: "primary", reusable_item: 1 }],
    sections: [
      { purpose: "First", allowed_capabilities: ["number_line"], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "number_line" }] },
      { purpose: "Second", allowed_capabilities: ["number_line"], reusable_items: [{ kind: "board_item", board_kind: "note" }] },
    ],
    close: { summary: "Review.", focus: [{ source: "reusable", section: 2, item: 1 }], result: { kind: "math", line: "x = 2" } },
  };
  const shorter = api.endOutlineBefore(outline, 2, 2);
  assert.ok(shorter);
  assert.equal("result" in shorter.close, false);
  assert.deepEqual(outline.close.result, { kind: "math", line: "x = 2" });
});

// Through the generation path: a one-section lesson writes its last section in the first request, so its first part
// (the whole lesson) carries the card.
async function firstPart(close) {
  const reply = structuredClone(run5.turns.find((turn) => turn.pair === 42).replies[0]);
  assert.equal(reply.course.outline.sections.length, 1);
  Object.assign(reply.course.outline.close, close);
  const rejected = [], adjustments = []; let lesson;
  class Stop extends Error {}
  try {
    await api.generateLessonPlanWithModel(async (request) => { if (request.label !== "lesson-plan-bootstrap") throw new Stop(); return JSON.stringify(reply); },
      { turn_id: "c1", learner_request: "数轴上表示 -2 < x < 3。", language: "zh-CN", input_modality: "text", request_source: "self_contained" },
      { on_playable_prefix: ({ compiled }) => { lesson ??= compiled.lesson; throw new Stop(); },
        on_rejected_part: (part) => rejected.push(`${part.error.code} ${part.error.message}`),
        on_program_adjustment: (event) => adjustments.push(event) });
  } catch (error) { if (!(error instanceof Stop)) rejected.push(error.message); }
  assert.ok(lesson, rejected.join(" | "));
  return { lesson, adjustments };
}

test("generation: a one-section lesson's first part writes the stated result as its last card and names it alone", async () => {
  const { lesson, adjustments } = await firstPart({ result_kind: "math", result: "-2 < x < 3" });
  const card = writes(lesson).at(-1);
  assert.equal(card.as, "lesson-result");
  assert.deepEqual(card.content, { latex: "-2 < x < 3" });
  assert.deepEqual(lesson.close.focus, ["lesson-result"]);
  assert.equal(adjustments.some((event) => event.kind === "result_left_out"), false);
});

test("generation: result_kind none states no single result: no card, nothing recorded, and the close is as before", async () => {
  const { lesson, adjustments } = await firstPart({ result_kind: "none", result: "" });
  const { lesson: without } = await firstPart({});
  assert.equal(writes(lesson).some((action) => action.as === "lesson-result"), false);
  assert.deepEqual(lesson.close, without.close);
  assert.deepEqual(lesson.steps, without.steps);
  assert.equal(adjustments.some((event) => event.kind === "result_left_out"), false);
});

test("generation: a line written beside result_kind none is not a result: no card, recorded (result_kind_none)", async () => {
  const { lesson, adjustments } = await firstPart({ result_kind: "none", result: "-2 < x < 3" });
  assert.equal(writes(lesson).some((action) => action.as === "lesson-result"), false);
  assert.ok(adjustments.some((event) => event.kind === "result_left_out" && event.reason === "result_kind_none"), JSON.stringify(adjustments.map((event) => event.kind)));
});

for (const [why, close] of [["an unknown kind", { result_kind: "chart", result: "-2 < x < 3" }], ["an empty line", { result_kind: "text", result: " " }], ["a line with no kind", { result: "-2 < x < 3" }]]) {
  test(`generation: a result with ${why} is left out, recorded; the lesson closes as before`, async () => {
    const { lesson, adjustments } = await firstPart(close);
    assert.equal(writes(lesson).some((action) => action.as === "lesson-result"), false);
    assert.ok(lesson.close.focus.length >= 1);
    assert.ok(adjustments.some((event) => event.kind === "result_left_out" && event.reason === "result_unreadable"), JSON.stringify(adjustments.map((event) => event.kind)));
  });
}

test("the outline schema requires the result flat: result_kind (math, text or none), then result (a string)", () => {
  const schema = api.buildLessonPlanOutlineJsonSchema(0, [], []);
  const find = (node) => {
    if (!node || typeof node !== "object") return undefined;
    if (node.properties?.summary && node.properties?.result) return node;
    for (const value of Object.values(node)) { const hit = find(value); if (hit) return hit; }
    return undefined;
  };
  const close = find(schema);
  assert.deepEqual(close.properties.result_kind, { enum: ["math", "text", "none"] });
  assert.deepEqual(close.properties.result, { type: "string" });
  assert.deepEqual(close.required, ["summary", "result_kind", "result"]);
});
