// Implementations on the figure (owner, 2026-12-03): a named component with inputs, whose picture and rules are written
// once, by us, in the figure's words. The model passes numbers and names; a slider only changes an input. Two trials:
// - right_triangle_leg: a right triangle with a hypotenuse of fixed length; one leg is the slider, the other follows;
// - point_mirror_in_axis: a point on the coordinate plane and its mirror image in the x axis or the y axis.
// Paid runs 1 to 5 showed why: asked to write such a picture's rules itself, the model left them out (the triangle's
// top stayed where it was the 3 times its foot had a slider; the mirrored points had no slider in 5 of 5 lessons).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const TRIALS = "figure,right_triangle_leg,point_mirror_in_axis";

/** Runs a script with the trials on (the switch is read once, when the module loads). */
function withTrials(script) {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: TRIALS },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  }));
}

// One visual of the capability on the first section, compiled; then the lesson played in OLL at each given stop.
const run = (cases) => withTrials(`
  const api = await import(${here("../lesson-plan.js")});
  const oll = await import("octos-lesson-language");
  const { samplePlan } = await import(${here("./sample-plans.mjs")});
  const out = {};
  for (const [id, example] of ${JSON.stringify(Object.entries(cases))}) {
    const plan = samplePlan("process_diagram");
    const visual = plan.sections[0].moments[0].actions[0].content;
    visual.capability = example.capability;
    visual.parameters = example.parameters;
    if (example.listed) visual.numbers = example.listed; else delete visual.numbers;
    if (example.numbers.length) plan.numbers = example.numbers.map((number) => ({ ...number })); else delete plan.numbers;
    plan.sections[0].reusable_items[0].capability = example.capability;
    try {
      const compiled = api.compileAndValidateLessonPlan(plan, { language: "zh-CN" });
      const write = compiled.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).find((action) => action.kind === "geometry");
      const variables = compiled.lesson.lesson.variables ?? [];
      let board = oll.reduceCanonicalEvents(oll.normalizeAuthoringLesson(compiled.lesson, { lessonId: "t", boardId: "b", baseRevision: 0, regionIntent: "new_topic" }));
      const at = (count) => (variable) => Array.from({ length: count + 1 }, (_, index) => variable.min + (variable.max - variable.min) * index / count);
      const stops = variables.length === 1 ? at(200)(variables[0]).map((value) => [value])
        : at(20)(variables[0]).flatMap((first) => at(20)(variables[1]).map((second) => [first, second]));
      const played = stops.map((stop) => {
        board = oll.setLessonVariables(board, Object.fromEntries(variables.map((variable, index) => [variable.as, stop[index]])));
        const content = Object.values(board.nodes).find((node) => node.kind === "geometry").content;
        return { stop, points: content.points.map((point) => [point.x, point.y]), axes: content.axes };
      });
      out[id] = { content: write.content, variables, played };
    } catch (error) {
      out[id] = { error: error.code, path: error.path, message: error.message };
    }
  }
  console.log(JSON.stringify(out));
`);

const leg = (range = {}) => ({ initial: 3, min: 1, max: 4, label: "已知直角边", unit: "m", ...range });
const TRIANGLE = { capability: "right_triangle_leg", parameters: { hypotenuse: 5, corner_label: "C", leg_end_label: "A", other_end_label: "B" }, numbers: [leg()], listed: [1] };
const coordinate = (initial, min, max, label) => ({ initial, min, max, label });
const MIRROR = { capability: "point_mirror_in_axis", parameters: { mirror_axis: "y", point_label: "B", image_label: "A" }, numbers: [coordinate(3, 1, 6, "横坐标"), coordinate(2, 0, 4, "纵坐标")], listed: [1, 2] };

test("the implementations are trials: installed by the math plugin, offered only when named, after the figure", () => {
  assert.deepEqual(api.TRIAL_RECIPES.slice(-3), ["figure", "right_triangle_leg", "point_mirror_in_axis"]);
  for (const name of ["right_triangle_leg", "point_mirror_in_axis"]) {
    assert.equal(api.OFFERED_RECIPES.includes(name), false);
    assert.equal(api.RECIPE_CATALOG_ORDER.includes(name), false);
    assert.equal(api.RECIPE_PLUGIN[name], "math");
  }
  assert.deepEqual(api.SCHEMA_PROPERTY_ORDER.slice(-8), ["hypotenuse", "length_unit", "corner_label", "leg_end_label", "other_end_label", "mirror_axis", "point_label", "image_label"]);
});

test("the model passes inputs only: neither component takes a point, a figure or a formula", () => {
  const offered = withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(Object.fromEntries(["right_triangle_leg", "point_mirror_in_axis"].map((name) => [name, {
      inputs: api.LESSON_PLAN_CAPABILITY_REGISTRY[name].number_inputs, parameters: api.LESSON_PLAN_CAPABILITY_REGISTRY[name].model_parameter_names,
      line: api.recipeGuidance(name, api.LESSON_PLAN_CAPABILITY_NAMES) }]))));
  `);
  assert.deepEqual(offered.right_triangle_leg.inputs, ["leg"]);
  assert.deepEqual(offered.right_triangle_leg.parameters, ["title", "hypotenuse", "length_unit", "corner_label", "leg_end_label", "other_end_label"]);
  assert.deepEqual(offered.point_mirror_in_axis.inputs, ["point_x", "point_y"]);
  assert.deepEqual(offered.point_mirror_in_axis.parameters, ["title", "mirror_axis", "point_label", "image_label"]);
  // Each is described by its object, never by a test question's story or its numbers.
  for (const { line } of Object.values(offered)) assert.doesNotMatch(line, /梯|墙|ladder|wall|[（(]\s*[-−]?\d/u);
});

test("the right triangle: the hypotenuse keeps its length at every slider stop, the right angle stays, and the asked leg shows \"?\" with no size", () => {
  const result = run({ planned: TRIANGLE, wide: { ...TRIANGLE, numbers: [leg({ min: 0, max: 10 })] }, unlisted: { ...TRIANGLE, listed: undefined } });
  for (const id of ["planned", "wide"]) assert.equal(result[id].error, undefined, `${id}: ${result[id].path} ${result[id].message}`);
  const { content, variables, played } = result.planned;
  assert.deepEqual(content.points.map((point) => point.label), ["C", "A", "B"]);
  assert.deepEqual(content.segments.map((segment) => [segment.label ?? "", segment.show_length === true]), [["", true], ["", true], ["?", false]]);
  assert.equal(content.length_unit, "m");
  // (The slider itself is added when a reply is read, not by this direct compile.)
  assert.deepEqual(variables.map((variable) => [variable.min, variable.max, variable.initial]), [[1, 4, 3]]);
  assert.equal(played.length, 201);
  for (const { stop, points: [corner, foot, top] } of played) {
    assert.deepEqual(corner, [0, 0]);
    assert.ok(Math.abs(foot[0] - stop[0]) < 1e-9 && foot[1] === 0 && top[0] === 0, `at ${stop[0]}`);
    assert.ok(Math.abs(Math.hypot(foot[0] - top[0], foot[1] - top[1]) - 5) < 1e-9, `the hypotenuse at ${stop[0]}`);
  }
  // The component owns the range: a planned 0 to 10 becomes the part the triangle can take, and every stop is still right.
  assert.deepEqual(result.wide.variables.map((variable) => [variable.min, variable.max, variable.initial]), [[0.5, 4.75, 3]]);
  for (const { points: [, foot, top] } of result.wide.played) assert.ok(Math.abs(Math.hypot(foot[0] - top[0], foot[1] - top[1]) - 5) < 1e-9);
  // A visual compiled with no number list has no leg to draw: the reply's list is filled in before this, by the hook below.
  assert.equal(result.unlisted.error, "LESSON_PLAN_CAPABILITY_PARAMETER");
});

test("the right triangle refuses what cannot be a triangle, with the fact", () => {
  const result = run({
    long: { ...TRIANGLE, numbers: [leg({ initial: 6, min: 1, max: 8 })] },
    equal: { ...TRIANGLE, numbers: [leg({ initial: 5, min: 1, max: 5 })] },
    none: { ...TRIANGLE, parameters: {} },
    zero: { ...TRIANGLE, parameters: { hypotenuse: 0 } },
    point: { ...TRIANGLE, parameters: { hypotenuse: 5, points: [{ name: "B", x: "0", y: "4" }] } },
  });
  assert.match(result.long.message, /the leg \(6\) must be shorter than the hypotenuse \(5\)/u);
  assert.match(result.equal.message, /the leg \(5\) must be shorter than the hypotenuse \(5\)/u);
  assert.match(result.none.message, /hypotenuse as a positive number/u);
  assert.match(result.zero.message, /hypotenuse as a positive number/u);
  assert.equal(result.point.error, "LESSON_PLAN_CAPABILITY_PARAMETER");
});

test("the mirror image: at every stop of both sliders the image is the point's mirror in the named axis, and both stay in the picture", () => {
  const wide = [coordinate(3, -10, 10, "横坐标"), coordinate(2, -10, 10, "纵坐标")];
  const result = run({ y: MIRROR, x: { ...MIRROR, parameters: { ...MIRROR.parameters, mirror_axis: "x" } }, wide: { ...MIRROR, numbers: wide }, wideX: { ...MIRROR, parameters: { mirror_axis: "x" }, numbers: wide } });
  for (const id of Object.keys(result)) assert.equal(result[id].error, undefined, `${id}: ${result[id].path} ${result[id].message}`);
  assert.deepEqual(result.y.content.points.map((point) => [point.label, point.show_coordinates]), [["B", true], ["A", true]]);
  assert.deepEqual(result.wideX.content.points.map((point) => point.label), ["P", "P′"]);
  assert.deepEqual(result.y.content.segments.map((segment) => segment.show_length === true), [false]);
  assert.deepEqual(result.y.variables.map((variable) => [variable.min, variable.max, variable.initial]), [[1, 6, 3], [0, 4, 2]]);
  for (const [id, axis] of [["y", "y"], ["x", "x"], ["wide", "y"], ["wideX", "x"]]) {
    assert.equal(result[id].played.length, 441);
    for (const { stop, points: [point, image], axes } of result[id].played) {
      assert.deepEqual(point, stop, `${id} at ${stop}`);
      // "+ 0": a mirrored 0 is 0, not −0.
      assert.deepEqual(image.map((value) => value + 0), axis === "y" ? [-stop[0] + 0, stop[1]] : [stop[0], -stop[1] + 0], `${id} at ${stop}`);
      for (const [px, py] of [point, image]) assert.ok(px > axes.x.min && px < axes.x.max && py > axes.y.min && py < axes.y.max, `${id} at ${stop}: inside the plane`);
    }
  }
  // The plane runs both ways from the mirror axis.
  assert.deepEqual([result.y.content.axes.x.min, result.y.content.axes.x.max], [-7, 7]);
  assert.deepEqual([result.wideX.content.axes.y.min, result.wideX.content.axes.y.max], [-11, 11]);
});

test("the mirror image refuses a missing axis or a missing coordinate, with the fact", () => {
  const result = run({
    axis: { ...MIRROR, parameters: {} },
    other: { ...MIRROR, parameters: { mirror_axis: "y=x" } },
    one: { ...MIRROR, listed: [1] },
    same: { ...MIRROR, listed: [1, 1] },
  });
  assert.match(result.axis.message, /mirror_axis as x or y/u);
  assert.match(result.other.message, /mirror_axis as x or y/u);
  assert.match(result.one.message, /two lesson numbers, in order: the point's x and its y/u);
  assert.equal(result.same.error !== undefined, true);
});

test("a lesson that planned exactly the component's inputs gives them in order, whatever list the reply wrote; any other count keeps the reply's list", () => {
  const hooks = api.RECIPE_HOOKS;
  assert.deepEqual(hooks.right_triangle_leg.numbers_from_parameters({}, { numberCount: 1, limit: 1 }), [1]);
  assert.deepEqual(hooks.right_triangle_leg.numbers_from_parameters({}, { numberCount: 2, limit: 1 }), []);
  assert.deepEqual(hooks.right_triangle_leg.numbers_from_parameters({}, { numberCount: 0, limit: 1 }), []);
  assert.deepEqual(hooks.point_mirror_in_axis.numbers_from_parameters({}, { numberCount: 2, limit: 2 }), [1, 2]);
  assert.deepEqual(hooks.point_mirror_in_axis.numbers_from_parameters({}, { numberCount: 1, limit: 2 }), []);
  assert.deepEqual(hooks.point_mirror_in_axis.numbers_from_parameters({}, { numberCount: 3, limit: 2 }), []);
});
