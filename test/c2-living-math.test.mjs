// C2 (Living Math lite, OLL decision 0046; owner, 2026-12-18): continued lines, marks and links. The schema offers
// `continues` (in the first request only when it costs nothing: gate F1-D) and, from section 2, marks and links on math
// lines named by handle; the program resolves each in the order the lesson plays and leaves out, recorded, any it
// cannot resolve, never refusing the lesson or asking again.
import assert from "node:assert/strict";
import test from "node:test";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const { completeLessonPlanFixtures } = await import(new URL("./lesson-plan-course-fixtures.mjs", import.meta.url));

const actions = (lesson) => lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions);
const math = (latex, extra = {}) => ({ action: "create", kind: "math", role: "derivation", content: { latex }, placement: { relation: "new_region" }, ...extra });

/**
 * A three-section lesson with math lines: section 1 writes A `F = m a` (after the speech); section 2 has the fixture's
 * B `y=(x-h)^2+k...`, then writes C `a = \frac{F}{m}` and D `a = \frac{12}{3}`; section 3 writes E `a = 4`. Marks and
 * links go on section 2's or 3's moment.
 */
function plan({ continues = {}, marks2, links2, marks3, timing2 } = {}) {
  const value = structuredClone(completeLessonPlanFixtures.quadratic_translation);
  value.sections[0].moments[0].actions.push(math("F = m a", { timing: "after_speech", ...(continues.A ? { continues: true } : {}) }));
  const second = value.sections[1].moments[0];
  second.actions.push(math("a = \\frac{F}{m}", { ...(timing2 ? { timing: timing2 } : {}), ...(continues.B ? { continues: true } : {}) }));
  second.actions.push(math("a = \\frac{12}{3}", continues.C ? { continues: true } : {}));
  if (marks2) second.math_marks = marks2;
  if (links2) second.math_links = links2;
  const third = value.sections[2].moments[0];
  third.actions.push(math("a = 4", continues.D ? { continues: true } : {}));
  if (marks3) third.math_marks = marks3;
  return value;
}
const compile = (value) => api.compileAndValidateLessonPlan(value);
const left = (compiled) => compiled.view_adjustments.filter((each) => /^(mark_|continues_)/u.test(each.reason)).map((each) => each.reason);
const writeOf = (lesson, latex) => actions(lesson).find((action) => action.do === "write" && action.content?.latex === latex);

test("handles letter every math line in write order: section, moment, then the moment's creates", () => {
  const lines = api.mathLineHandles(plan().sections);
  assert.deepEqual(lines.map((line) => line.handle), ["A", "B", "C", "D", "E"]);
  assert.deepEqual([0, 2, 3, 4].map((index) => lines[index].latex), ["F = m a", "a = \\frac{F}{m}", "a = \\frac{12}{3}", "a = 4"]);
  const compiled = compile(plan());
  for (const line of lines) assert.equal(writeOf(compiled.lesson, line.latex).as, line.alias);
});

test("nothing stated, nothing changes: the lesson is the one compiled without the fields", () => {
  const compiled = compile(plan());
  assert.equal(actions(compiled.lesson).some((action) => action.do === "mark" || action.do === "link" || action.continues), false);
  assert.deepEqual(left(compiled), []);
});

test("continues names the math line played just before it, across sections too", () => {
  const compiled = compile(plan({ continues: { B: true, C: true, D: true } }));
  const [B, C] = ["a = \\frac{F}{m}", "a = \\frac{12}{3}"].map((latex) => writeOf(compiled.lesson, latex).as);
  // The fixture's own line plays first in section 2: the first line written there continues it.
  assert.equal(writeOf(compiled.lesson, "a = \\frac{F}{m}").continues, "section-02-moment-01-item-01");
  assert.equal(writeOf(compiled.lesson, "a = \\frac{12}{3}").continues, B);
  assert.equal(writeOf(compiled.lesson, "a = 4").continues, C);
  assert.deepEqual(left(compiled), []);
});

test("continues on the lesson's first math line continues nothing: written without it, recorded", () => {
  const compiled = compile(plan({ continues: { A: true } }));
  assert.equal(writeOf(compiled.lesson, "F = m a").continues, undefined);
  assert.deepEqual(left(compiled), ["continues_left_out"]);
});

test("continues follows the order the lesson plays: a line written after the speech is not before one written during it", () => {
  // In section 2, a = F/m is written after the speech and a = 12/3 during it: a = 12/3 plays first and continues the
  // fixture's line; a = F/m plays just after a = 12/3, which the moment lists after it, so OLL cannot name it: its
  // highlight is left out, recorded, and never replaced by an older line.
  const compiled = compile(plan({ continues: { B: true, C: true }, timing2: "after_speech" }));
  assert.equal(writeOf(compiled.lesson, "a = \\frac{12}{3}").continues, "section-02-moment-01-item-01");
  assert.equal(writeOf(compiled.lesson, "a = \\frac{F}{m}").continues, undefined);
  assert.deepEqual(left(compiled), ["continues_left_out"]);
});

// The free table: each handle outcome, for a mark and for each end of a link.
const cases = [
  ["resolved: an earlier section's line", { line: "A", text: "m" }, undefined],
  ["resolved: this moment's own line", { line: "C", text: "\\frac{F}{m}" }, undefined],
  ["resolved: last (the latest line played before it)", { line: "last", text: "12" }, undefined],
  ["resolved: the nth match", { line: "D", text: "a", nth: 1 }, undefined],
  ["unknown handle", { line: "Q", text: "m" }, "mark_line_unknown"],
  ["a handle no line has (letters past the lesson's lines)", { line: "H", text: "m" }, "mark_line_unknown"],
  ["not yet written (a later section's line)", { line: "E", text: "4" }, "mark_line_not_yet_written"],
  ["text not in the line", { line: "A", text: "v" }, "mark_text_not_found"],
  ["nth beyond the matches", { line: "A", text: "m", nth: 2 }, "mark_nth_beyond"],
  ["text the board cannot read (an id the model writes)", { line: "A", text: "\\htmlId{x}{m}" }, "mark_text_not_found"],
];
for (const [name, target, reason] of cases) {
  test(`a mark: ${name}`, () => {
    const compiled = compile(plan({ marks2: [{ ...target, style: "loop", label: "看这里" }] }));
    const marks = actions(compiled.lesson).filter((action) => action.do === "mark");
    if (reason) {
      assert.equal(marks.length, 0);
      assert.deepEqual(left(compiled), [reason]);
      return;
    }
    assert.equal(marks.length, 1);
    assert.deepEqual(left(compiled), []);
    assert.equal(marks[0].style, "loop");
    assert.equal(marks[0].label, "看这里");
    assert.equal(marks[0].target.text, target.text);
  });
  test(`a link: its from end ${name}`, () => {
    const compiled = compile(plan({ links2: [{ from: target, to: { line: "D", text: "12" } }] }));
    const links = actions(compiled.lesson).filter((action) => action.do === "link");
    assert.equal(links.length, reason ? 0 : 1);
    assert.deepEqual(left(compiled), reason ? [reason] : []);
  });
}

test("a mark plays during the speech, or after it when its line is written after the speech in the same moment", () => {
  const during = compile(plan({ marks2: [{ line: "A", text: "m", style: "box" }] }));
  assert.equal(actions(during.lesson).find((action) => action.do === "mark").when, "during_speech");
  const after = compile(plan({ marks2: [{ line: "C", text: "F", style: "box" }], timing2: "after_speech" }));
  assert.equal(actions(after.lesson).find((action) => action.do === "mark").when, "after_speech");
  // An earlier section's line written after its speech: already on the board.
  const earlier = compile(plan({ marks3: [{ line: "A", text: "F", style: "underline" }] }));
  assert.equal(actions(earlier.lesson).find((action) => action.do === "mark").when, "during_speech");
});

test("each mark and link targets the line's alias, with nth only past the first", () => {
  const compiled = compile(plan({ marks2: [{ line: "C", text: "a", style: "loop" }], links2: [{ from: { line: "A", text: "m" }, to: { line: "C", text: "m" }, label: "除以 m" }] }));
  const [A, B] = ["F = m a", "a = \\frac{F}{m}"].map((latex) => writeOf(compiled.lesson, latex).as);
  const mark = actions(compiled.lesson).find((action) => action.do === "mark");
  assert.deepEqual(mark.target, { node: B, text: "a" });
  const link = actions(compiled.lesson).find((action) => action.do === "link");
  assert.deepEqual([link.from, link.to, link.label], [{ node: A, text: "m" }, { node: B, text: "m" }, "除以 m"]);
  const second = compile(plan({ marks2: [{ line: "D", text: "a", nth: 1, style: "loop" }, { line: "A", text: "m", nth: 1, style: "loop" }] }));
  assert.ok(actions(second.lesson).filter((action) => action.do === "mark").every((each) => each.target.nth === undefined));
});

test("a label longer than 12 characters is left out, recorded; the mark stays", () => {
  const compiled = compile(plan({ marks2: [{ line: "A", text: "m", style: "loop", label: "这是一个特别特别特别长的说明" }] }));
  const mark = actions(compiled.lesson).find((action) => action.do === "mark");
  assert.ok(mark);
  assert.equal(mark.label, undefined);
  assert.deepEqual(left(compiled), ["mark_label_left_out"]);
});

test("one mark left out leaves the others and the rest of the lesson as they are", () => {
  const both = compile(plan({ marks2: [{ line: "Q", text: "m", style: "loop" }, { line: "A", text: "m", style: "box" }] }));
  const one = compile(plan({ marks2: [{ line: "A", text: "m", style: "box" }] }));
  assert.deepEqual(both.lesson.steps, one.lesson.steps);
});

// The schema: what each request offers.
const outline = {
  version: "0.1", title: "Two parts", goals: ["one", "two"],
  request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2] }],
  sections: [{ purpose: "First", allowed_capabilities: [], reusable_items: [] }, { purpose: "Second", allowed_capabilities: [], reusable_items: [] }],
  close: { summary: "Review.", focus: [], result: { kind: "math", line: "x = 2" } },
};
const find = (node, key) => {
  if (!node || typeof node !== "object") return undefined;
  if (node.properties?.[key]) return node.properties[key];
  for (const value of Object.values(node)) { const hit = find(value, key); if (hit) return hit; }
  return undefined;
};

test("section 1 offers continues only; section 2 offers continues, marks and links on 16 handles and last", () => {
  const first = api.buildLessonPlanSectionDraftJsonSchema(outline, 1);
  assert.deepEqual(find(first, "continues"), { type: "boolean" });
  assert.equal(find(first, "math_marks"), undefined);
  const second = api.buildLessonPlanSectionDraftJsonSchema(outline, 2);
  assert.deepEqual(find(second, "continues"), { type: "boolean" });
  const marks = find(second, "math_marks");
  assert.deepEqual(marks.items.properties.line.enum, ["last", ..."ABCDEFGHIJKLMNOP"]);
  assert.deepEqual(marks.items.properties.style.enum, ["loop", "underline", "box"]);
  assert.deepEqual(marks.items.required, ["line", "text", "style"]);
  assert.deepEqual(find(second, "math_links").items.required, ["from", "to"]);
});

test("the first request offers continues when it adds no relaxation and stays within the budget (gate F1-D)", () => {
  for (const builder of ["buildLessonPlanBootstrapJsonSchema", "buildLessonPlanAdmissionBootstrapJsonSchema", "buildCameraLessonPlanAdmissionBootstrapJsonSchema"]) {
    const schema = api[builder](1, ["function_plot"]);
    assert.deepEqual(find(schema, "continues"), { type: "boolean" }, builder);
    assert.equal(find(schema, "math_marks"), undefined, builder);
    assert.ok(api.inlinedSchemaBytes(schema) <= api.PROVIDER_SCHEMA_BUDGET_BYTES);
  }
  // The legacy triple whose camera request relaxes with it (the wider sweep's five): sent without it, as before.
  const triple = ["solid_3d", "place_value_times_ten", "figure"];
  const camera = api.buildCameraLessonPlanAdmissionBootstrapJsonSchema(8, triple);
  assert.equal(find(camera, "continues"), undefined);
});

// Through the generation path, with offline replies: the plan above as a model writes it (bootstrap with section 1,
// then sections 2 and 3), marks, a link and a continued line stated in section 2.
const { modelResponseHelpers } = await import(new URL("./model-responses.mjs", import.meta.url));
const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
async function generate(edit, offered = ["function_plot"]) {
  const value = plan();
  const drafts = value.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: value.version, moments, student_activities }, value));
  edit(drafts);
  const outline = H.stagedOutline(value, drafts);
  const first = H.bootstrapSectionFromExact(outline, structuredClone(drafts[0]));
  const log = { requests: [], adjustments: [], rejected: [] };
  const result = await api.generateLessonPlanWithModel(async (request) => {
    log.requests.push({ label: request.label, section: request.section, system: request.system_prompt, prompt: JSON.parse(request.prompt), schema: request.response_schema });
    if (log.requests.length > 8) throw new Error("too many requests");
    if (request.part === "practice") return JSON.stringify({ answer_activities: [] });
    if (request.label === "lesson-plan-bootstrap") return H.bootstrapModelResponse(request, outline, first);
    return JSON.stringify(drafts[request.section - 1]);
  }, { turn_id: "c2", learner_request: "Teach me", request_parts: ["Teach me"], language: "zh-CN", offered_recipes: offered }, {
    max_attempts_per_part: 2,
    on_rejected_part: (part) => log.rejected.push(`${part.error.code} ${part.error.message}`),
    on_program_adjustment: (adjustment) => log.adjustments.push(adjustment),
  });
  return { log, lesson: result.lesson };
}
const annotate = (drafts) => {
  const moment = drafts[1].moments[0];
  moment.math_creates.at(-1).continues = true;
  moment.math_marks = [{ line: "A", text: "m", style: "loop", label: "质量" }, { line: "Q", text: "m", style: "box" }];
  moment.math_links = [{ from: { line: "A", text: "m" }, to: { line: "C", text: "m" } }];
};

test("generation: section requests list the earlier sections' lines by handle, the next handle, and describe the fields offered", async () => {
  const { log } = await generate(annotate);
  assert.deepEqual(log.requests.map((request) => request.label + (request.section ?? "")), ["lesson-plan-bootstrap", "lesson-plan-section2", "lesson-plan-section3"]);
  const [bootstrap, second, third] = log.requests;
  assert.deepEqual(second.prompt.earlier_math_lines, [{ h: "A", latex: "F = m a" }]);
  assert.equal(second.prompt.next_handle, "B");
  assert.deepEqual(third.prompt.earlier_math_lines.map((line) => line.h), ["A", "B", "C", "D"]);
  assert.equal(third.prompt.next_handle, "E");
  for (const request of [second, third]) {
    assert.ok(find(request.schema, "math_marks") && find(request.schema, "math_links"));
    for (const field of ["math_creates 的 continues", "math_marks 在黑板上", "math_links 用一条弧线"]) assert.ok(request.system.includes(`- ${field}`), field);
  }
  // The first request: continues offered (F1-D) and described; no marks, no handles.
  assert.deepEqual(find(bootstrap.schema, "continues"), { type: "boolean" });
  assert.ok(bootstrap.system.includes("- math_creates 的 continues"));
  assert.equal(bootstrap.system.includes("math_marks"), false);
  assert.equal("earlier_math_lines" in bootstrap.prompt, false);
});

test("generation: the stated mark, link and continued line are in the lesson; the unknown handle is left out, recorded, never asked again", async () => {
  const { log, lesson } = await generate(annotate);
  assert.deepEqual(log.rejected, []);
  assert.equal(log.requests.length, 3);
  const all = actions(lesson);
  assert.equal(writeOf(lesson, "a = \\frac{12}{3}").continues, writeOf(lesson, "a = \\frac{F}{m}").as);
  const A = writeOf(lesson, "F = m a").as;
  assert.deepEqual(all.filter((action) => action.do === "mark"), [{ do: "mark", target: { node: A, text: "m" }, style: "loop", label: "质量", when: "during_speech" }]);
  assert.deepEqual(all.filter((action) => action.do === "link").map((link) => [link.from, link.to]), [[{ node: A, text: "m" }, { node: writeOf(lesson, "a = \\frac{F}{m}").as, text: "m" }]]);
  const recorded = log.adjustments.filter((adjustment) => adjustment.kind === "math_annotation_left_out");
  assert.deepEqual(recorded.map((adjustment) => [adjustment.reason, adjustment.section]), [["mark_line_unknown", 2]]);
});

test("generation: a lesson stating none of the fields is the lesson compiled without them", async () => {
  const { log, lesson } = await generate(() => {});
  assert.equal(actions(lesson).some((action) => action.do === "mark" || action.do === "link" || action.continues), false);
  assert.equal(log.adjustments.some((adjustment) => adjustment.kind === "math_annotation_left_out"), false);
});

test("generation: a continued line in the first request's section 1 is read and highlighted (F1-D offered it)", async () => {
  const { log, lesson } = await generate((drafts) => {
    const moment = drafts[0].moments[0];
    moment.math_creates.push({ ...structuredClone(moment.math_creates.at(-1)), content: { latex: "F = 12" }, continues: true });
  });
  assert.deepEqual(log.rejected, []);
  assert.equal(writeOf(lesson, "F = 12").continues, writeOf(lesson, "F = m a").as);
});

// A reply's fields the board cannot draw: each left out (or its label dropped), recorded, and never a rejected part
// or another request.
const good = { line: "A", text: "m", style: "loop" };
const malformed = [
  ["an empty label", (m) => { m.math_marks = [{ ...good, label: "" }]; }, ["mark_label_left_out"], 1],
  ["a blank label", (m) => { m.math_marks = [{ ...good, label: "   " }]; }, ["mark_label_left_out"], 1],
  ["a style outside loop, underline and box", (m) => { m.math_marks = [{ ...good, style: "circle" }]; }, ["mark_malformed"], 0],
  ["nth 0", (m) => { m.math_marks = [{ ...good, nth: 0 }]; }, ["mark_malformed"], 0],
  ["nth 12", (m) => { m.math_marks = [{ ...good, nth: 12 }]; }, ["mark_malformed"], 0],
  ["nth 1.5", (m) => { m.math_marks = [{ ...good, nth: 1.5 }]; }, ["mark_malformed"], 0],
  ["an empty text", (m) => { m.math_marks = [{ ...good, text: "" }]; }, ["mark_malformed"], 0],
  ["a link without its to end", (m) => { m.math_links = [{ from: { line: "A", text: "m" } }]; }, ["mark_malformed"], 0],
  ["a field a mark does not have", (m) => { m.math_marks = [{ ...good, color: "red" }]; }, ["mark_field_ignored"], 1],
  ["marks that are no list", (m) => { m.math_marks = { ...good }; }, ["mark_malformed"], 0],
  ["continues that is not true or false", (m) => { m.math_creates.at(-1).continues = "A"; }, ["continues_left_out"], 0],
];
for (const [name, edit, reasons, marks] of malformed) {
  test(`generation: ${name} is left out, recorded, never refused or asked again`, async () => {
    const { log, lesson } = await generate((drafts) => edit(drafts[1].moments[0]));
    assert.deepEqual(log.rejected, []);
    assert.equal(log.requests.length, 3);
    assert.deepEqual(log.adjustments.filter((each) => each.kind === "math_annotation_left_out").map((each) => each.reason), reasons);
    assert.equal(actions(lesson).filter((action) => action.do === "mark").length, marks);
  });
}

test("generation: last naming a line written after the speech plays after the speech", async () => {
  const { lesson } = await generate((drafts) => {
    const moment = drafts[1].moments[0];
    moment.math_creates.at(-1).timing = "after_speech";
    moment.math_marks = [{ line: "last", text: "12", style: "box" }];
  });
  const mark = actions(lesson).find((action) => action.do === "mark");
  assert.deepEqual([mark.target.node, mark.when], [writeOf(lesson, "a = \\frac{12}{3}").as, "after_speech"]);
});
