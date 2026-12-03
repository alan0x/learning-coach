// The figure after paid run 5 (2026-12-02):
// - on a figure no number moves, a part labelled "?" (what the question asks) does not write its size. The model wrote
//   `show_length` on such a part in 2 of 11 lessons, and the figure read "? = 4 m" from its first moment. A figure a
//   number moves keeps the size: it is a reading that changes, and the lesson tells the learner to watch it;
// - numbers the lesson planned and nothing uses are recorded once (a figure written with fixed values,
//   whose create listed no number, lost its planned number without a record).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);

function withTrial(script) {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: "figure" },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  }));
}

const wire = (figure, numbers = []) => withTrial(`
  const api = await import(${here("../lesson-plan.js")});
  console.log(JSON.stringify(api.RECIPE_HOOKS.figure.wire_parameters({ figure: ${JSON.stringify(figure)} }, ${JSON.stringify(numbers)})));
`);

// A triangle with one side and one angle asked, and one side and one angle shown.
const TRIANGLE = {
  frame: "plain", unit: "cm",
  points: [{ name: "A", x: "0", y: "0" }, { name: "B", x: "6", y: "0" }, { name: "C", x: "6", y: "8" }],
  segments: [
    { from: "A", to: "B", show_length: true, label: "AB" },
    { from: "B", to: "C", show_length: true, label: "?" },
    { from: "A", to: "C", show_length: true, label: " d ＝ ？ " },
    { from: "A", to: "C", label: "?" },
  ],
  angles: [{ at: "A", from: "B", to: "C", show: "size", label: "?" }, { at: "C", from: "A", to: "B", show: "size", label: "∠1" }, { at: "B", from: "A", to: "C", show: "mark", label: "?" }],
};

test("on a figure no number moves, a part labelled \"?\" does not write its size: show_length is left out, show: size becomes the mark, each recorded", () => {
  const wired = wire(TRIANGLE);
  const { segments, angles } = wired.parameters.figure;
  assert.deepEqual(segments.map((segment) => [segment.label, segment.show_length === true]),
    [["AB", true], ["?", false], [" d ＝ ？ ", false], ["?", false]]);
  assert.deepEqual(angles.map((angle) => [angle.label, angle.show]), [["?", "mark"], ["∠1", "size"], ["?", "mark"]]);
  const settled = wired.records.filter((record) => record.reason === "figure_point_settled").map((record) => record.detail);
  assert.deepEqual(settled, [
    "figure.segments[1]: the label \"?\" marks what the question asks and no number moves the figure: its size is not written on it (show_length left out)",
    "figure.segments[2]: the label \" d ＝ ？ \" marks what the question asks and no number moves the figure: its size is not written on it (show_length left out)",
    "figure.angles[0]: the label \"?\" marks what the question asks and no number moves the figure: its size is not written on it (show: size becomes mark)",
  ]);
});

test("a question mark elsewhere in a label, no size shown, or a figure a number moves: nothing changes and nothing is recorded", () => {
  const figure = { ...TRIANGLE,
    segments: [{ from: "A", to: "B", show_length: true, label: "AB?" }, { from: "B", to: "C", show_length: true, label: "? side" }, { from: "A", to: "C", label: "?" }, { from: "A", to: "C", show_length: true }],
    angles: [{ at: "A", from: "B", to: "C", show: "size", label: "x?" }, { at: "B", from: "A", to: "C", show: "mark", label: "?" }] };
  const wired = wire(figure);
  assert.deepEqual(wired.parameters.figure.segments, figure.segments);
  assert.deepEqual(wired.parameters.figure.angles, figure.angles);
  assert.deepEqual(wired.records.filter((record) => record.reason === "figure_point_settled"), []);
  // A comparison is not "name = ?": "AB >= ?" keeps its length. An entry that is no object shifts no index.
  const mixed = wire({ ...TRIANGLE, angles: [], segments: [null, { from: "A", to: "B", show_length: true, label: "AB >= ?" }, { from: "B", to: "C", show_length: true, label: "= ?" }, { from: "A", to: "C", show_length: true, label: "?" }, { from: "A", to: "B", show_length: true, label: "AB ＞＝ ？" }] });
  assert.deepEqual(mixed.parameters.figure.segments.map((segment) => segment?.show_length === true), [false, true, true, false, true]);
  assert.deepEqual(mixed.records.filter((record) => record.reason === "figure_point_settled").map((record) => record.detail),
    ["figure.segments[3]: the label \"?\" marks what the question asks and no number moves the figure: its size is not written on it (show_length left out)"]);
  // A figure a number moves keeps every size: the asked angle's reading changes with the slider.
  const moving = { ...TRIANGLE, points: [TRIANGLE.points[0], { name: "B", x: "n1", y: "0" }, TRIANGLE.points[2]] };
  const kept = wire(moving, [{ initial: 6, min: 2, max: 8, label: "AB" }]);
  assert.deepEqual(kept.parameters.figure.segments.map((segment) => segment.show_length === true), [true, true, true, false]);
  assert.deepEqual(kept.parameters.figure.angles.map((angle) => angle.show), ["size", "size", "mark"]);
  assert.deepEqual(kept.records.filter((record) => record.reason === "figure_point_settled"), []);
  // A figure with no points list is settled too (the builder refuses it later, in its own words).
  const bare = wire({ frame: "plain", segments: [{ from: "A", to: "B", show_length: true, label: "?" }] });
  assert.equal(bare.parameters.figure.segments[0].show_length, undefined);
});

// A plan with one figure visual on the first section, compiled through the real path.
const compileScript = (entries) => `
  const api = await import(${here("../lesson-plan.js")});
  const { samplePlan } = await import(${here("./sample-plans.mjs")});
  const out = {};
  for (const [id, example] of ${JSON.stringify(entries)}) {
    const plan = samplePlan("process_diagram");
    const visual = plan.sections[0].moments[0].actions[0].content;
    visual.capability = "figure";
    visual.parameters = { title: id, figure: example.figure };
    const numbers = api.RECIPE_HOOKS.figure.numbers_from_parameters(visual.parameters, { numberCount: example.numbers.length, limit: 4 });
    if (numbers.length) visual.numbers = numbers; else delete visual.numbers;
    if (example.numbers.length) plan.numbers = example.numbers.map((number) => ({ ...number })); else delete plan.numbers;
    plan.sections[0].reusable_items[0].capability = "figure";
    try {
      const compiled = api.compileAndValidateLessonPlan(plan, { language: "zh-CN" });
      const write = compiled.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).find((action) => action.kind === "geometry");
      out[id] = { content: write.content, variables: (compiled.lesson.lesson.variables ?? []).map((variable) => variable.as),
        unused: compiled.view_adjustments.filter((each) => each.reason === "planned_number_unused").map((each) => each.detail) };
    } catch (error) {
      out[id] = { error: error.code, message: error.message };
    }
  }
  console.log(JSON.stringify(out));
`;

test("compiled: the asked side is drawn with its \"?\" and no length; the other side keeps its length", () => {
  const result = withTrial(compileScript([["triangle", { figure: TRIANGLE, numbers: [] }]]));
  assert.equal(result.triangle.error, undefined, result.triangle.message);
  const { segments, angle_marks: marks } = result.triangle.content;
  const drawn = segments.filter((segment) => segment.label !== undefined || segment.show_length !== undefined).map((segment) => [segment.label ?? null, segment.show_length === true]);
  assert.deepEqual(drawn, [["AB", true], ["?", false], [" d ＝ ？ ", false], ["?", false]], JSON.stringify(segments));
  // Only the angle that is not asked writes its size.
  assert.deepEqual(marks.map((mark) => [mark.label ?? null, mark.show === "size"]), [["?", false], ["∠1", true], ["?", false]], JSON.stringify(marks));
});

test("numbers the lesson planned and nothing uses are recorded once per lesson; a used one is not", () => {
  const planned = [{ initial: 3, min: 1, max: 6, label: "first" }, { initial: 2, min: 0, max: 4, label: "second" }];
  const fixed = { frame: "plain", points: [{ name: "A", x: "0", y: "0" }, { name: "B", x: "3", y: "0" }], segments: [{ from: "A", to: "B" }] };
  const moving = { ...fixed, points: [fixed.points[0], { name: "B", x: "n1", y: "0" }] };
  const result = withTrial(compileScript([["fixed", { figure: fixed, numbers: planned }], ["moving", { figure: moving, numbers: planned }], ["none", { figure: fixed, numbers: [] }]]));
  for (const id of ["fixed", "moving", "none"]) assert.equal(result[id].error, undefined, `${id}: ${result[id].message}`);
  assert.deepEqual(result.fixed.variables, []);
  assert.deepEqual(result.fixed.unused, ["numbers: the lesson planned n1 (\"first\", starting at 3), n2 (\"second\", starting at 2) and nothing in it uses them: no slider"]);
  assert.deepEqual(result.moving.variables, ["number_01"]);
  assert.deepEqual(result.moving.unused, ["numbers: the lesson planned n2 (\"second\", starting at 2) and nothing in it uses it: no slider"]);
  assert.deepEqual(result.none.unused, []);
});

// A later moment's added parts, compiled through the real path (as figure-run4's).
const addScript = (cases) => `
  const api = await import(${here("../lesson-plan.js")});
  const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
  const out = {};
  for (const [id, { figure, parts, numbers }] of ${JSON.stringify(cases)}) {
    const plan = structuredClone(retiredCubeCourse);
    if (numbers) plan.numbers = numbers; else delete plan.numbers;
    for (const section of plan.sections) {
      for (const moment of section.moments) moment.actions = moment.actions.filter((action) => action.action !== "animate");
      if (section.student_activities) section.student_activities = section.student_activities.filter((activity) => activity.kind !== "number_target" && activity.kind !== "scene3d_view");
      if (!section.student_activities?.length) delete section.student_activities;
      for (const item of section.reusable_items ?? []) if (item.capability === "cube_with_section") item.capability = "figure";
      for (const moment of section.moments) for (const action of moment.actions) {
        if (action.content?.capability === "cube_with_section") action.content = { capability: "figure", parameters: { figure }, ...(numbers ? { numbers: [1] } : {}) };
      }
    }
    const item = plan.sections[0].reusable_items.findIndex((each) => each.capability === "figure") + 1;
    plan.sections[1].moments[0].actions.push({ action: "card_add", card: { section: 1, item }, parts });
    try {
      const compiled = api.compileAndValidateLessonPlan(plan, { language: "zh-CN" });
      const revise = compiled.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).find((action) => action.do === "revise");
      out[id] = { segments: revise.content.segments.map((segment) => [segment.label ?? null, segment.show_length === true]),
        settled: compiled.view_adjustments.filter((each) => each.reason === "figure_point_settled").map((each) => each.detail) };
    } catch (error) {
      out[id] = { error: error.code, message: error.message };
    }
  }
  console.log(JSON.stringify(out));
`;

test("a part a later moment adds with \"?\" and show_length is drawn without its length, recorded by the moment's own index; on a figure a number moves it keeps it", () => {
  const figure = { frame: "plain", points: TRIANGLE.points, segments: [{ from: "A", to: "B", show_length: true, label: "AB" }] };
  const result = withTrial(addScript([["added", { figure, parts: { segments: [{ from: "A", to: "C", show_length: true, label: "AC" }, { from: "B", to: "C", show_length: true, label: "?" }] } }]]));
  assert.equal(result.added.error, undefined, result.added.message);
  assert.deepEqual(result.added.segments, [["AB", true], ["AC", true], ["?", false]]);
  assert.equal(result.added.settled.length, 1, JSON.stringify(result.added.settled));
  assert.match(result.added.settled[0], /\.parts\.segments\[1\]: the label "\?" marks what the question asks and no number moves the figure: its size is not written on it \(show_length left out\)$/u);
  // The same added side on a figure a declared number moves keeps its length: it is a reading that changes.
  const moving = { ...figure, points: [TRIANGLE.points[0], { name: "B", x: "6", y: "0" }, TRIANGLE.points[2]], lesson_numbers: [{ number: "n1", is: "x", points: ["B"] }] };
  const kept = withTrial(addScript([["moving", { figure: moving, numbers: [{ initial: 6, min: 2, max: 8, label: "AB" }], parts: { segments: [{ from: "B", to: "C", show_length: true, label: "?" }] } }]]));
  assert.equal(kept.moving.error, undefined, kept.moving.message);
  assert.deepEqual(kept.moving.segments, [["AB", true], ["?", true]]);
  assert.deepEqual(kept.moving.settled, []);
});
