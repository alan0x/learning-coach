// The figure after paid run 4 (owner, 2026-12-02; OLL decision 0030):
// - a line through one point in a direction (`on: line`, `of` one point, `line_angle`): where the figure draws one point
//   of the line only, `on` could not be written without inventing a hidden point;
// - an added segment whose two ends stay at one place is left out and recorded (it would draw nothing but its label);
// - an angle mark is drawn with its sides (OLL's builder; checked here through Coach's compile).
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
      out[id] = { content: write.content, variables: compiled.lesson.lesson.variables ?? [], numbers };
    } catch (error) {
      out[id] = { error: error.code, path: error.path, message: error.message };
    }
  }
  console.log(JSON.stringify(out));
`;

const wire = (figure, numbers) => withTrial(`
  const api = await import(${here("../lesson-plan.js")});
  console.log(JSON.stringify(api.RECIPE_HOOKS.figure.wire_parameters({ figure: ${JSON.stringify(figure)} }, ${JSON.stringify(numbers)})));
`);

// A rod on two tracks; the second track is drawn with one point only (its corner O).
const ROD = {
  numbers: [{ initial: 3, min: 1, max: 4.5, label: "一端到角的距离" }],
  figure: {
    frame: "plain",
    points: [{ name: "O", x: "0", y: "0" }, { name: "A", x: "n1", y: "0" },
      { name: "B", from: "A", distance: "5", on: "line", of: ["O"], line_angle: "90" }],
    segments: [{ from: "O", to: "A" }, { from: "O", to: "B" }, { from: "A", to: "B", show_length: true }],
  },
};

test("a line through one point in a direction: on line, of one point, line_angle; the length holds", () => {
  const result = withTrial(compileScript(Object.entries({ rod: ROD, down: { ...ROD, figure: { ...ROD.figure, points: [...ROD.figure.points.slice(0, 2), { ...ROD.figure.points[2], line_angle: "270" }] } } })));
  for (const id of ["rod", "down"]) assert.equal(result[id].error, undefined, `${id}: ${result[id].message}`);
  const point = (id, label) => result[id].content.points.find((each) => each.label === label);
  const top = point("rod", "B");
  assert.deepEqual(top.crossing.line.length, 2, JSON.stringify(top));
  assert.equal(top.first_radius, 5);
  assert.ok(Math.abs(top.x) < 1e-9 && Math.abs(top.y - 4) < 1e-9, JSON.stringify(top));
  assert.ok(Math.abs(point("down", "B").y + 4) < 1e-9, "270 is the other way along the line");
  assert.deepEqual(result.rod.numbers, [1]);
});

test("a line's direction may be a lesson number, in degrees", () => {
  const turning = { numbers: [{ initial: 60, min: 30, max: 150, label: "方向" }], figure: { frame: "plain",
    points: [{ name: "M", x: "0", y: "0" }, { name: "A", x: "0", y: "2" }, { name: "P", from: "A", distance: "3", on: "line", of: ["M"], line_angle: "n1" }] } };
  const result = withTrial(compileScript([["turning", turning]]));
  assert.equal(result.turning.error, undefined, result.turning.message);
  assert.deepEqual(result.turning.numbers, [1]);
  assert.equal(result.turning.variables.find((variable) => variable.as === "number_01").unit, "°");
});

test("a line's direction where it means nothing is left out and recorded; one point with no direction is refused in the model's words", () => {
  const twoPoints = wire({ ...ROD.figure, points: [ROD.figure.points[0], { name: "W", x: "0", y: "6" }, ROD.figure.points[1],
    { ...ROD.figure.points[2], of: ["O", "W"] }] }, ROD.numbers);
  assert.equal(twoPoints.parameters.figure.points[3].line_angle, undefined);
  assert.match(twoPoints.records.find((record) => record.reason === "figure_point_settled").detail,
    /figure\.points\[3\]: B's line_angle "90" means nothing with two points on its line and is left out/u);
  const onCircle = wire({ ...ROD.figure, circles: [{ center: "O", radius: "4" }], points: [...ROD.figure.points.slice(0, 2),
    { name: "B", from: "A", distance: "5", on: "circle", of: ["O"], line_angle: "90" }] }, ROD.numbers);
  assert.equal(onCircle.parameters.figure.points[2].line_angle, undefined);
  assert.match(onCircle.records.find((record) => record.reason === "figure_point_settled").detail, /line_angle "90" means nothing where it lies on no line/u);
  const noDirection = { ...ROD, figure: { ...ROD.figure, points: [...ROD.figure.points.slice(0, 2), { name: "B", from: "A", distance: "5", on: "line", of: ["O"] }] } };
  const refused = withTrial(compileScript([["noDirection", noDirection]]));
  assert.equal(refused.noDirection.error, "LESSON_PLAN_CAPABILITY_PARAMETER");
  assert.match(refused.noDirection.message, /points\[2\]\.of: a point on a line: of is two points on the line, or one point with line_angle/u);
});

test("an angle with no drawn sides is drawn with them", () => {
  const bare = { numbers: [], figure: { frame: "plain",
    points: [{ name: "O", x: "0", y: "0" }, { name: "A", x: "4", y: "0" }, { name: "B", x: "0", y: "4" }],
    segments: [{ from: "O", to: "A" }], angles: [{ at: "O", from: "A", to: "B", show: "mark" }] } };
  const result = withTrial(compileScript([["bare", bare]]));
  assert.equal(result.bare.error, undefined, result.bare.message);
  assert.deepEqual(result.bare.content.segments.map((segment) => segment.as), ["segment-1", "angle-1-side-2"]);
});

test("an added segment whose two ends stay at one place is left out and recorded; the moment's other parts are added", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const figure = { frame: "plain", points: [{ name: "O", x: "0", y: "0" }, { name: "P", x: "-4", y: "0" }, { name: "A", x: "4", y: "0" },
      { name: "B", from: "O", distance: "4", angle: "n1" }], circles: [{ center: "O", radius: "4" }],
      segments: [{ from: "P", to: "A" }, { from: "P", to: "B" }], lesson_numbers: [{ number: "n1", is: "angle", points: ["B"] }] };
    const plan = structuredClone(retiredCubeCourse);
    plan.numbers = [{ initial: 80, min: 30, max: 140, label: "圆心角", unit: "°" }];
    for (const section of plan.sections) {
      for (const moment of section.moments) moment.actions = moment.actions.filter((action) => action.action !== "animate");
      if (section.student_activities) section.student_activities = section.student_activities.filter((activity) => activity.kind !== "number_target" && activity.kind !== "scene3d_view");
      if (!section.student_activities?.length) delete section.student_activities;
      for (const item of section.reusable_items ?? []) if (item.capability === "cube_with_section") item.capability = "figure";
      for (const moment of section.moments) for (const action of moment.actions) {
        if (action.content?.capability === "cube_with_section") action.content = { capability: "figure", parameters: { figure } };
      }
    }
    const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
    const outline = stagedOutline(plan, drafts);
    drafts[0].course_visual_creates.visual_1.content = { parameters: { figure } };
    // D is written where P already is: the diameter PD draws nothing; OB is a real part.
    drafts[1].moments[0].figure_additions = [{ course_visual: 1, points: [{ name: "D", from: "O", distance: "4", angle: "180" }],
      segments: [{ from: "P", to: "D", label: "直径 PD" }, { from: "O", to: "B" }] }];
    const recorded = [];
    let calls = 0;
    const later = [];
    const generated = await api.generateLessonPlanWithModel(async (request) => {
      calls += 1;
      if (request.section === 3) {
        const find = (value) => !value || typeof value !== "object" ? undefined : value.figure_on_board ?? Object.values(value).map(find).find(Boolean);
        let prompt; try { prompt = JSON.parse(request.prompt); } catch { prompt = undefined; }
        later.push(prompt ? (find(prompt)?.segments ?? []).map((segment) => segment.from + segment.to) : String(request.prompt).slice(0, 300));
      }
      if (calls > 6) throw new Error("unexpected extra model request");
      if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
      return JSON.stringify(drafts[request.section - 1]);
    }, { turn_id: "figure-coincident", learner_request: "圆周角", language: "zh-CN" },
      { max_attempts_per_part: 1, on_program_adjustment: (adjustment) => recorded.push(adjustment) });
    const actions = generated.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions);
    const write = actions.find((action) => action.kind === "geometry");
    const revise = actions.find((action) => action.do === "revise" && action.target === write.as);
    const label = (alias) => revise.content.points.find((point) => point.as === alias)?.label;
    const board = later;
    console.log(JSON.stringify({ calls, segments: revise.content.segments.map((segment) => [label(segment.from), label(segment.to), segment.label ?? null]),
      left: recorded.filter((adjustment) => adjustment.reason === "card_add_left_out").map((adjustment) => adjustment.detail), board }));
  `);
  assert.deepEqual(result.segments, [["P", "A", null], ["P", "B", null], ["O", "B", null]], JSON.stringify(result));
  assert.equal(result.left.length, 2);
  assert.match(result.left[0], /segments\[0\]: left out, its two ends "P" and "D" are at one place: it would draw nothing/u);
  // D itself, used by nothing kept, would write its name over P's (owner, 2026-12-02).
  assert.match(result.left[1], /points\[0\]: left out, "D" stays where "P" is and nothing added uses it/u);
  // Codex review of #235: section 3 reuses the figure and is told the parts as kept, without PD.
  assert.ok(result.board.length > 0, "section 3 is told the figure on the board");
  for (const segments of result.board) assert.deepEqual(segments, ["PA", "PB", "OB"], JSON.stringify(result.board));
});

// Codex review of #235, round 1: a figure with a later moment's parts, compiled through the real path.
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
      const label = (alias) => revise.content.points.find((point) => point.as === alias)?.label;
      out[id] = { segments: revise ? revise.content.segments.filter((segment) => !/side/u.test(segment.as)).map((segment) => label(segment.from) + label(segment.to)) : null,
        left: compiled.view_adjustments.filter((each) => each.reason === "card_add_left_out").map((each) => each.detail), adds: compiled.card_adds ?? [] };
    } catch (error) {
      out[id] = { error: error.code, message: error.message };
    }
  }
  console.log(JSON.stringify(out));
`;
const CIRCLE = { frame: "plain", points: [{ name: "O", x: "0", y: "0" }, { name: "P", x: "-4", y: "0" }, { name: "B", x: "0", y: "4" }], segments: [{ from: "P", to: "B" }] };

test("an added segment from a point to itself is left out and recorded; records name a part by the moment's own index", () => {
  const result = withTrial(addScript([
    ["self", { figure: CIRCLE, parts: { segments: [{ from: "P", to: "P" }, { from: "O", to: "B" }] } }],
    ["skipped", { figure: CIRCLE, parts: { points: [{ name: "D", x: "-4", y: "0" }], segments: [null, { from: "P", to: "D" }, { from: "O", to: "B" }] } }],
  ]));
  assert.deepEqual(result.self.segments, ["PB", "OB"], JSON.stringify(result.self));
  assert.match(result.self.left.join("\n"), /segments\[0\]: left out, its two ends are the one point "P": it would draw nothing/u);
  assert.deepEqual(result.skipped.segments, ["PB", "OB"], JSON.stringify(result.skipped));
  assert.match(result.skipped.left.join("\n"), /segments\[1\]: left out, its two ends "P" and "D" are at one place/u);
});

test("an added segment with length between the ends of a number's range is kept", () => {
  const result = withTrial(addScript([["between", {
    numbers: [{ initial: 1, min: 0, max: 2, label: "t" }],
    figure: { frame: "plain", points: [{ name: "A", x: "0", y: "0" }, { name: "B", x: "n1*(n1-1)*(n1-2)", y: "0" }, { name: "C", x: "0", y: "3" }], segments: [{ from: "A", to: "C" }],
      lesson_numbers: [{ number: "n1", is: "x", points: ["B"] }] },
    parts: { segments: [{ from: "A", to: "B" }] },
  }]]));
  assert.deepEqual(result.between.segments, ["AC", "AB"], JSON.stringify(result.between));
  assert.deepEqual(result.between.left, []);
});

test("a line's direction on a point given by x and y is left out and recorded, never read as an angle", () => {
  const figure = { frame: "plain", points: [{ name: "O", x: "0", y: "0" }, { name: "A", x: "1", y: "2", on: "line", of: ["O"], line_angle: "n1" }, { name: "B", x: "n1", y: "0" }],
    segments: [{ from: "O", to: "A" }, { from: "O", to: "B" }] };
  const wired = wire(figure, [{ initial: 3, min: 1, max: 5, label: "长", unit: "cm" }]);
  assert.equal(wired.parameters.figure.points[1].line_angle, undefined);
  assert.match(wired.records.find((record) => record.reason === "figure_point_settled").detail, /points\[1\]: A's line_angle "n1" means nothing for a point given by x and y and is left out/u);
  const compiled = withTrial(compileScript([["coordinates", { numbers: [{ initial: 3, min: 1, max: 5, label: "长", unit: "cm" }], figure }]]));
  assert.equal(compiled.coordinates.error, undefined, compiled.coordinates.message);
});

test("the card text names no example question's scene", () => {
  const api = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(api.LESSON_PLAN_CAPABILITY_REGISTRY.figure.model_guidance));
  `);
  for (const word of ["梯", "墙", "截线", "ladder", "wall", "transversal"]) assert.ok(!api.includes(word), `the card text names ${word}`);
  assert.match(api, /line_angle 写直线的方向/u);
});

// Codex review of #235, round 2.
test("a segment's two ends are compared by name as the builder reads it; an unknown point is still refused", () => {
  const result = withTrial(addScript([
    ["spaced", { figure: CIRCLE, parts: { segments: [{ from: "P", to: " P " }, { from: "O", to: "B" }] } }],
    ["unknown", { figure: CIRCLE, parts: { segments: [{ from: "Q", to: "Q" }] } }],
  ]));
  assert.deepEqual(result.spaced.segments, ["PB", "OB"], JSON.stringify(result.spaced));
  assert.match(result.spaced.left.join("\n"), /segments\[0\]: left out, its two ends are the one point "P"/u);
  assert.equal(result.unknown.error, "LESSON_PLAN_CAPABILITY_PARAMETER", JSON.stringify(result.unknown));
});

test("where an added part is left out as the numbers move, the parts kept are the settled ones", () => {
  const result = withTrial(addScript([["settled", {
    numbers: [{ initial: 1, min: 1, max: 2, label: "t" }],
    figure: { frame: "plain", points: [{ name: "O", x: "0", y: "0" }, { name: "A", x: "n1", y: "0" }, { name: "B", x: "0", y: "1" }], segments: [{ from: "O", to: "A" }],
      lesson_numbers: [{ number: "n1", is: "x", points: ["A"] }] },
    parts: { points: [{ name: "C", from: "O", distance: "1", angle: "45", on: "line", of: ["O", "A"] }], segments: [{ from: "B", to: "C" }], arcs: [{ center: "O", through: ["A", "B"] }] },
  }]]));
  assert.equal(result.settled.error, undefined, result.settled.message);
  assert.match(result.settled.left.join("\n"), /arcs\[0\]: left out/u, JSON.stringify(result.settled));
  const point = result.settled.adds[0].parts.points[0];
  assert.equal(point.name, "C");
  assert.equal(point.angle, undefined, JSON.stringify(point));
  assert.equal(point.distance, "1");
});

test("an added point at an earlier point's place is kept where a kept part uses it", () => {
  const result = withTrial(addScript([
    ["used", { figure: CIRCLE, parts: { points: [{ name: "D", x: "-4", y: "0" }], segments: [{ from: "D", to: "B", label: "DB" }] } }],
    ["unused", { figure: CIRCLE, parts: { points: [{ name: "D", x: "-4", y: "0" }, { name: "E", x: "4", y: "0" }], segments: [{ from: "O", to: "E" }] } }],
  ]));
  assert.deepEqual(result.used.segments, ["PB", "DB"], JSON.stringify(result.used));
  assert.deepEqual(result.used.left, []);
  assert.deepEqual(result.unused.segments, ["PB", "OE"], JSON.stringify(result.unused));
  assert.match(result.unused.left.join("\n"), /points\[0\]: left out, "D" stays where "P" is/u);
});

// Codex review of #236, round 1: an added point used only by another one left out goes too.
test("an added point used only by an added point left out is left out too", () => {
  const result = withTrial(addScript([
    ["chain", { figure: CIRCLE, parts: { points: [{ name: "D", x: "-4", y: "0" }, { name: "E", image_of: "D", move: "slide", by: ["0", "0"] }] } }],
  ]));
  const left = result.chain.left.join("\n");
  assert.match(left, /"D" stays where "P" is/u, JSON.stringify(result.chain));
  assert.match(left, /"E" stays where "P" is/u, JSON.stringify(result.chain));
});

// Codex review of #236, round 1: which create is asked for, with its moment, and a provider-compatible schema.
test("two first-section figures: the one written without its figure is asked for, with its moment; ambiguous ones are not", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const figure = { frame: "plain", points: [{ name: "A", x: "0", y: "0" }, { name: "B", x: "4", y: "0" }], segments: [{ from: "A", to: "B" }] };
    const triangle = { frame: "plain", points: [{ name: "P", x: "0", y: "0" }, { name: "Q", x: "3", y: "0" }, { name: "R", x: "0", y: "3" }], polygons: [{ corners: ["P", "Q", "R"] }] };
    const plan = structuredClone(retiredCubeCourse);
    delete plan.numbers;
    for (const section of plan.sections) {
      for (const moment of section.moments) moment.actions = moment.actions.filter((action) => action.action !== "animate");
      if (section.student_activities) section.student_activities = section.student_activities.filter((activity) => activity.kind !== "number_target" && activity.kind !== "scene3d_view");
      if (!section.student_activities?.length) delete section.student_activities;
      for (const item of section.reusable_items ?? []) if (item.capability === "cube_with_section") item.capability = "figure";
      for (const moment of section.moments) for (const action of moment.actions) {
        if (action.content?.capability === "cube_with_section") action.content = { capability: "figure", parameters: { figure } };
      }
    }
    const first = plan.sections[0];
    const create = first.moments.flatMap((moment) => moment.actions).find((action) => action.action === "create" && action.kind === "visual");
    first.reusable_items.push({ kind: "board_item", board_kind: "visual", capability: "figure" });
    first.moments[0].actions.push({ ...structuredClone(create), content: { capability: "figure", parameters: { figure: triangle } }, placement: { relation: "right_of", anchor: { section: 1, item: 1 } }, reusable_item: first.reusable_items.length });
    const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
    const outline = stagedOutline(plan, drafts);
    outline.course_visuals[1].relation = "comparison";
    const creates = (section) => section.moments.flatMap((moment) => moment.visual_creates ?? []);
    const run = async (habit) => {
      const calls = []; let asked; let schema;
      const generated = await api.generateLessonPlanWithModel(async (request) => {
        calls.push(request.part);
        if (calls.length > 8) throw new Error("unexpected extra model request");
        if (request.label === "lesson-plan-bootstrap") { const section = bootstrapSectionFromExact(outline, structuredClone(drafts[0])); habit?.(section); return bootstrapModelResponse(request, outline, section); }
        if (request.part === "visual_parameters") {
          asked = JSON.parse(request.prompt).visual; schema = JSON.stringify(request.response_schema);
          return JSON.stringify({ parameters: { figure: asked.course_visual === 2 ? triangle : figure } });
        }
        return JSON.stringify(drafts[request.section - 1]);
      }, { turn_id: "two-figures", learner_request: "线段和三角形", language: "zh-CN" }, { max_attempts_per_part: 1 });
      return { calls, asked: asked && { course_visual: asked.course_visual, moment: asked.moment, narration: asked.narration }, schema, lesson: generated.lesson };
    };
    const inline = await run();
    const out = { narration: drafts[0].moments[0].narration };
    for (const [name, habit] of [
      ["second", (section) => { delete creates(section).find((entry) => entry.course_visual === 2).content.parameters; }],
      ["first", (section) => { delete creates(section).find((entry) => entry.course_visual === 1).content.parameters; }],
      ["by component", (section) => { const entry = creates(section).find((each) => each.course_visual === 2); delete entry.course_visual; entry.content = { capability: "figure" }; }],
      ["both", (section) => { for (const entry of creates(section)) delete entry.content.parameters; }],
    ]) {
      const each = await run(habit);
      out[name] = { calls: each.calls, asked: each.asked, same: JSON.stringify(each.lesson) === JSON.stringify(inline.lesson), array_lengths: /"(?:min|max)Items"/u.test(each.schema ?? "") };
    }
    console.log(JSON.stringify(out));
  `);
  for (const [name, position] of [["second", 2], ["first", 1], ["by component", 2]]) {
    const each = result[name];
    assert.deepEqual(each.calls, ["bootstrap", "visual_parameters", "section", "section"], `${name}: ${JSON.stringify(each)}`);
    assert.deepEqual(each.asked, { course_visual: position, moment: 1, narration: result.narration }, name);
    assert.equal(each.same, true, `${name}: the lesson as with the figure written inline`);
    assert.equal(each.array_lengths, false, `${name}: the schema has no array-length keywords`);
  }
  // Both written without: the refusal does not tell them apart, so section 1 is written again, as before.
  assert.deepEqual(result.both.calls, ["bootstrap", "section", "section", "section"], JSON.stringify(result.both));
});

test("a supporting diagram the compiler removes before the refused figure: the figure is asked for, the diagram stays removed (Codex review of #236, round 2)", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const figure = { frame: "plain", points: [{ name: "A", x: "0", y: "0" }, { name: "B", x: "4", y: "0" }], segments: [{ from: "A", to: "B" }] };
    const triangle = { frame: "plain", points: [{ name: "P", x: "0", y: "0" }, { name: "Q", x: "3", y: "0" }, { name: "R", x: "0", y: "3" }], polygons: [{ corners: ["P", "Q", "R"] }] };
    const plan = structuredClone(retiredCubeCourse);
    delete plan.numbers;
    for (const section of plan.sections) {
      for (const moment of section.moments) moment.actions = moment.actions.filter((action) => action.action !== "animate");
      if (section.student_activities) section.student_activities = section.student_activities.filter((activity) => activity.kind !== "number_target" && activity.kind !== "scene3d_view");
      if (!section.student_activities?.length) delete section.student_activities;
      for (const item of section.reusable_items ?? []) if (item.capability === "cube_with_section") item.capability = "figure";
      for (const moment of section.moments) for (const action of moment.actions) {
        if (action.content?.capability === "cube_with_section") action.content = { capability: "figure", parameters: { figure } };
      }
    }
    const first = plan.sections[0];
    const create = first.moments.flatMap((moment) => moment.actions).find((action) => action.action === "create" && action.kind === "visual");
    first.reusable_items.push({ kind: "board_item", board_kind: "visual", capability: "figure" });
    first.moments[0].actions.push({ ...structuredClone(create), content: { capability: "figure", parameters: { figure: triangle } }, placement: { relation: "right_of", anchor: { section: 1, item: 1 } }, reusable_item: first.reusable_items.length });
    first.reusable_items.push({ kind: "board_item", board_kind: "visual", capability: "process_diagram" });
    // Before the second figure in the moment, so removing it moves the figure's place among the actions.
    first.moments[0].actions.splice(1, 0, { ...structuredClone(create), role: "supporting_visual", content: { capability: "process_diagram", parameters: { steps: ["画线段", "取中点"] } }, placement: { relation: "below", anchor: { section: 1, item: 1 } }, reusable_item: first.reusable_items.length });
    const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
    const outline = stagedOutline(plan, drafts);
    // The diagram is written first in the moment, so it is course visual 2 and the second figure 3.
    outline.course_visuals[2].relation = "comparison";
    outline.course_visuals[2].related_visual = 1;
    const creates = (section) => section.moments.flatMap((moment) => moment.visual_creates ?? []);
    const run = async (habit) => {
      const calls = []; let asked; let schema;
      const generated = await api.generateLessonPlanWithModel(async (request) => {
        calls.push(request.part);
        if (calls.length > 8) throw new Error("unexpected extra model request");
        if (request.label === "lesson-plan-bootstrap") { const section = bootstrapSectionFromExact(outline, structuredClone(drafts[0])); habit?.(section); return bootstrapModelResponse(request, outline, section); }
        if (request.part === "visual_parameters") {
          asked = JSON.parse(request.prompt).visual; schema = JSON.stringify(request.response_schema);
          return JSON.stringify({ parameters: { figure: asked.course_visual === 3 ? triangle : figure } });
        }
        return JSON.stringify(drafts[request.section - 1]);
      }, { turn_id: "two-figures", learner_request: "线段和三角形", language: "zh-CN" }, { max_attempts_per_part: 1 });
      return { calls, asked: asked && { course_visual: asked.course_visual, moment: asked.moment, narration: asked.narration }, schema, lesson: generated.lesson };
    };
    const inline = await run();
    const out = { narration: drafts[0].moments[0].narration };
    const withoutDiagram = await run((section) => { delete creates(section).find((entry) => entry.course_visual === 2).content.parameters; });
    out.diagram_removed = withoutDiagram.calls;
    out.diagram_kinds = JSON.stringify(withoutDiagram.lesson).includes('"kind":"process"');
    for (const [name, habit] of [
      ["diagram and second", (section) => { for (const position of [2, 3]) delete creates(section).find((entry) => entry.course_visual === position).content.parameters; }],
    ]) {
      const each = await run(habit);
      out[name] = { calls: each.calls, asked: each.asked, same: JSON.stringify(each.lesson) === JSON.stringify(inline.lesson), array_lengths: /"(?:min|max)Items"/u.test(each.schema ?? "") };
    }
    console.log(JSON.stringify(out));
  `);
  // The diagram without its steps alone: the program removes it, as before, with no request.
  assert.deepEqual(result.diagram_removed, ["bootstrap", "section", "section"], JSON.stringify(result));
  const each = result["diagram and second"];
  assert.deepEqual(each.calls, ["bootstrap", "visual_parameters", "section", "section"], JSON.stringify(each));
  assert.deepEqual(each.asked, { course_visual: 3, moment: 1, narration: result.narration });
  assert.equal(each.array_lengths, false);
});

// Codex review of #236, round 2: the answer's decimals ({ mantissa, scale }, as the provider schema asks) are read as
// numbers wherever the create was written, here in course_visual_creates.
test("a parameters answer in decimals completes a create written in course_visual_creates as one written inline", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const sp = await import(${here("./sample-plans.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const plan = sp.makeSamplePlanModelCompatible(sp.samplePlan("implicit_surface_with_section"));
    const drafts = plan.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }, plan));
    const outline = H.stagedOutline(plan, drafts);
    const decimals = (value) => typeof value === "number" ? { mantissa: Math.round(value * 1e6), scale: 6 }
      : Array.isArray(value) ? value.map(decimals) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, decimals(each)])) : value;
    let written;
    const run = async (keyed) => {
      const calls = [];
      const generated = await api.generateLessonPlanWithModel(async (request) => {
        calls.push(request.part);
        if (calls.length > 8) throw new Error("unexpected extra model request");
        if (request.part === "practice") return JSON.stringify({ answer_activities: [] });
        if (request.label === "lesson-plan-bootstrap") {
          const first = H.bootstrapSectionFromExact(outline, structuredClone(drafts[0]));
          if (keyed) {
            const moment = first.moments.findIndex((each) => each.visual_creates?.length);
            const entry = first.moments[moment].visual_creates.shift();
            written = entry.content.parameters;
            delete entry.content.parameters;
            first.course_visual_creates = { visual_1: { ...entry, moment: moment + 1 } };
          }
          return H.bootstrapModelResponse(request, outline, first);
        }
        if (request.part === "visual_parameters") return JSON.stringify({ parameters: decimals(written) });
        return JSON.stringify(drafts[request.section - 1]);
      }, { turn_id: "keyed", learner_request: "sample", language: "en-US" }, { max_attempts_per_part: 1 });
      return { calls, lesson: JSON.stringify(generated.lesson) };
    };
    const inline = await run(false);
    const keyed = await run(true);
    console.log(JSON.stringify({ calls: keyed.calls, same: keyed.lesson === inline.lesson, numbers: /[0-9]/u.test(JSON.stringify(written)) }));
  `, "");
  assert.deepEqual(result.calls, ["bootstrap", "visual_parameters", "section"], JSON.stringify(result));
  assert.equal(result.same, true);
  assert.equal(result.numbers, true, "the parameters carry numbers, sent as decimals");
});

// Codex review of #236, round 2: a point kept hidden is still there for a later moment that names it.
test("an added point at an earlier point's place, unused in its moment, is kept hidden: a later moment may use it", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const figure = { frame: "plain", points: [{ name: "A", x: "0", y: "0" }, { name: "B", x: "4", y: "0" }], segments: [{ from: "A", to: "B" }] };
    const plan = structuredClone(retiredCubeCourse);
    delete plan.numbers;
    for (const section of plan.sections) {
      for (const moment of section.moments) moment.actions = moment.actions.filter((action) => action.action !== "animate");
      if (section.student_activities) section.student_activities = section.student_activities.filter((activity) => activity.kind !== "number_target" && activity.kind !== "scene3d_view");
      if (!section.student_activities?.length) delete section.student_activities;
      for (const item of section.reusable_items ?? []) if (item.capability === "cube_with_section") item.capability = "figure";
      for (const moment of section.moments) for (const action of moment.actions) if (action.content?.capability === "cube_with_section") action.content = { capability: "figure", parameters: { figure } };
    }
    const item = plan.sections[0].reusable_items.findIndex((each) => each.capability === "figure") + 1;
    const second = plan.sections[1];
    while (second.moments.length < 2) second.moments.push({ narration: "再看一步。", actions: [] });
    second.moments[0].actions.push({ action: "card_add", card: { section: 1, item }, parts: { points: [{ name: "K", x: "1", y: "1" }, { name: "D", x: "0", y: "0" }] } });
    second.moments[1].actions.push({ action: "card_add", card: { section: 1, item }, parts: { segments: [{ from: "D", to: "B" }] } });
    try {
      const compiled = api.compileAndValidateLessonPlan(plan, { language: "zh-CN" });
      const revises = compiled.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.do === "revise");
      const last = revises.at(-1).content;
      const d = last.points.find((point) => point.label === "D" || point.as?.endsWith("point-4"));
      console.log(JSON.stringify({ revises: revises.length, segments: last.segments.length, hidden: last.points.filter((point) => point.visible === false).length,
        left: compiled.view_adjustments.filter((each) => each.reason === "card_add_left_out").map((each) => each.detail) }));
    } catch (error) { console.log(JSON.stringify({ error: error.message })); }
  `);
  assert.equal(result.error, undefined, JSON.stringify(result));
  assert.equal(result.revises, 2);
  assert.equal(result.segments, 2, "AB and the later DB");
  assert.equal(result.hidden, 1, "D, kept hidden");
  // The record names D by its own index in its moment (round 2: not shifted by a point before it).
  assert.match(result.left.join("\n"), /points\[1\]: left out, "D" stays where "A" is/u, JSON.stringify(result.left));
});

// Owner, 2026-12-02 (paid run 4's FIG-07): a first-section visual created without its component's parameters.
test("a first-section figure created without its parameters: only they are asked for, with the figure's own schema; the section is kept", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const figure = { frame: "plain", points: [{ name: "A", x: "0", y: "0" }, { name: "B", x: "4", y: "0" }], segments: [{ from: "A", to: "B" }] };
    const plan = structuredClone(retiredCubeCourse);
    delete plan.numbers;
    for (const section of plan.sections) {
      for (const moment of section.moments) moment.actions = moment.actions.filter((action) => action.action !== "animate");
      if (section.student_activities) section.student_activities = section.student_activities.filter((activity) => activity.kind !== "number_target" && activity.kind !== "scene3d_view");
      if (!section.student_activities?.length) delete section.student_activities;
      for (const item of section.reusable_items ?? []) if (item.capability === "cube_with_section") item.capability = "figure";
      for (const moment of section.moments) for (const action of moment.actions) {
        if (action.content?.capability === "cube_with_section") action.content = { capability: "figure", parameters: { figure } };
      }
    }
    const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
    const outline = stagedOutline(plan, drafts);
    drafts[0].course_visual_creates.visual_1.content = {};
    const calls = []; const adjustments = []; let narrow;
    const generated = await api.generateLessonPlanWithModel(async (request) => {
      calls.push(request.part);
      if (calls.length > 6) throw new Error("unexpected extra model request");
      if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
      if (request.part === "visual_parameters") { narrow = { prompt: JSON.parse(request.prompt), schema: request.response_schema }; return JSON.stringify({ parameters: { figure } }); }
      return JSON.stringify(drafts[request.section - 1]);
    }, { turn_id: "figure-narrow", learner_request: "线段", language: "zh-CN" },
      { max_attempts_per_part: 1, on_program_adjustment: (adjustment) => adjustments.push(adjustment) });
    const drawn = generated.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.kind === "geometry").length;
    console.log(JSON.stringify({ calls, drawn, missing: narrow?.prompt.visual.missing, required: narrow?.schema.properties.parameters.required,
      recorded: adjustments.filter((each) => each.kind === "visual_parameters_requested").map((each) => each.detail) }));
  `);
  assert.deepEqual(result.calls.slice(0, 2), ["bootstrap", "visual_parameters"], JSON.stringify(result));
  assert.equal(result.calls.filter((part) => part === "section").length, 2, "sections 2 and 3 only: section 1 is not written again");
  assert.deepEqual(result.missing, ["figure"]);
  assert.deepEqual(result.required, ["figure"]);
  assert.equal(result.drawn, 1);
  assert.deepEqual(result.recorded, ["section 1, course visual 1 (figure): created without figure"]);
});
