// Implementations on the figure (owner, 2026-12-03): a named component with inputs, whose picture and rules are written
// once, by us, in the figure's words. The model passes numbers and names; a slider only changes an input. Two of them,
// trials until the owner adopted both on 2026-12-04 ("Enable both components by default"):
// - right_triangle_leg: a right triangle with a hypotenuse of fixed length; one leg is the slider, the other follows;
// - point_mirror_in_axis: a point on the coordinate plane and its mirror image in the x axis or the y axis.
// An input takes a lesson number the way the other slider components do (circle_and_arc's angle and radius): the
// component lists its numbers by name, the lesson plans one for each in its outline, and that number is the slider, so
// narration, animations and tasks reach it in every section. The same input is a parameter of the same name: with no
// number bound the picture is drawn still from it.
// Paid runs 1 to 5 showed why: asked to write such a picture's rules itself, the model left them out (the triangle's
// top stayed where it was the 3 times its foot had a slider; the mirrored points had no slider in 5 of 5 lessons).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const TRIALS = "figure,right_triangle_leg,point_mirror_in_axis";

/**
 * Runs a script as the trials ran it (the switch is read once, when the module loads). All three are in the catalog
 * since 2026-12-04, so naming them changes nothing.
 */
function withTrials(script) {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: TRIALS },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  }));
}

// A three-section lesson written as the model writes it, with one visual of the component created in section `where`
// (and, when given, an animation and a "drag it to" task in that same section), read through the real generation path
// from stubbed replies; then played in OLL across its sliders.
const generate = (cases) => withTrials(`
  const api = await import(${here("../lesson-plan.js")});
  const oll = await import("octos-lesson-language");
  const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
  const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
  const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
  const out = {};
  for (const [id, example] of ${JSON.stringify(Object.entries(cases))}) {
    const where = example.where ?? 1;
    const plan = structuredClone(retiredCubeCourse);
    if (example.planned?.length) plan.numbers = example.planned; else delete plan.numbers;
    const [one, two, three] = plan.sections;
    const look = { action: "focus", references: [{ source: "reusable", section: 1, item: 1 }], intent: "look", timing: "after_speech" };
    const content = { capability: example.capability, parameters: example.parameters, ...(example.listed ? { numbers: example.listed } : {}) };
    const visual = { action: "create", kind: "visual", role: "diagram", content, reusable_item: 1,
      placement: where === 1 ? { relation: "new_region" } : { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" } };
    const item = { kind: "board_item", board_kind: "visual", capability: example.capability };
    const moves = example.animate ? [{ action: "animate", number: example.animate.number, end_value: example.animate.end_value, easing: "linear", duration_intent: "normal", timing: "during_speech" }] : [];
    const tasks = example.task ? [{ kind: "number_target", prompt: "把它拖到目标值。", number_controls: [{ number: example.task.number, controls: ["slider"] }], value: example.task.value, tolerance: 0.05,
      hints: ["看滑杆上的数。"], hint_after_attempts: 2, success_message: "对了。" }] : undefined;
    two.moments = two.moments.slice(0, 1); three.moments = three.moments.slice(0, 1);
    delete one.student_activities; delete two.student_activities; delete three.student_activities;
    if (where === 1) { one.reusable_items = [item]; one.moments[0].actions = [visual, ...moves]; two.moments[0].actions = [look]; if (tasks) one.student_activities = tasks; }
    else {
      one.reusable_items = [{ kind: "board_item", board_kind: "note" }];
      one.moments[0].actions = [{ action: "create", kind: "note", role: "explanation", content: { title: "t", items: ["a"] }, placement: { relation: "new_region" }, reusable_item: 1 }];
      two.reusable_items = [item]; two.moments[0].actions = [visual, ...moves]; if (tasks) two.student_activities = tasks;
    }
    three.moments[0].actions = [look];
    try {
      const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
      const outline = stagedOutline(plan, drafts);
      let calls = 0;
      let offered;
      const records = [];
      const generated = await api.generateLessonPlanWithModel(async (request) => {
        calls += 1;
        if (calls > 3) throw new Error("unexpected extra model request");
        if (request.label === "lesson-plan-bootstrap") {
          // The rows the model receives in its first request: [features, numbers, purpose].
          offered = JSON.parse(request.prompt).visual_recipes.map(([features, numbers]) => [features, numbers]);
          return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
        }
        return JSON.stringify(drafts[request.section - 1]);
      }, { turn_id: "implementation", learner_request: "q", language: "zh-CN" },
        { max_attempts_per_part: 1, on_program_adjustment: (adjustment) => records.push(adjustment.reason) });
      const steps = generated.lesson.steps;
      const write = steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).find((action) => action.kind === "geometry");
      const variables = generated.lesson.lesson.variables ?? [];
      let board = oll.reduceCanonicalEvents(oll.normalizeAuthoringLesson(generated.lesson, { lessonId: "t", boardId: "b", baseRevision: 0, regionIntent: "new_topic" }));
      const at = (count) => (variable) => Array.from({ length: count + 1 }, (_, index) => variable.min + (variable.max - variable.min) * index / count);
      const stops = variables.length === 0 ? [] : variables.length === 1 ? at(200)(variables[0]).map((value) => [value])
        : at(20)(variables[0]).flatMap((first) => at(20)(variables[1]).map((second) => [first, second]));
      const played = stops.map((stop) => {
        board = oll.setLessonVariables(board, Object.fromEntries(variables.map((variable, index) => [variable.as, stop[index]])));
        const drawn = Object.values(board.nodes).find((node) => node.kind === "geometry").content;
        return { stop, points: drawn.points.map((point) => [point.x, point.y]), axes: drawn.axes };
      });
      out[id] = {
        content: write.content, bindings: (write.content.bindings ?? []).map((binding) => [binding.target, binding.expression]), played, calls, offered, records: [...new Set(records)],
        variables: variables.map((variable) => ({ as: variable.as, label: variable.label, unit: variable.unit, initial: variable.initial, min: variable.min, max: variable.max, slider: variable.control?.kind === "slider" })),
        // What each section does to a slider, and the tasks that ask the learner to drag one.
        animations: steps.flatMap((step, index) => step.beats.flatMap((beat) => beat.actions).filter((action) => action.do === "animate").map((action) => [index + 1, action.variable, action.value])),
        tasks: (generated.lesson.lesson.tasks ?? []).map((task) => [task.as, task.completion?.expression, task.completion?.value, task.allowed_operations?.map((operation) => operation.variable)]),
      };
    } catch (error) {
      out[id] = { error: error.code ?? "error", path: error.path, message: error.message };
    }
  }
  console.log(JSON.stringify(out));
`);

// One visual of the capability compiled directly, as a plan holds it: what the compiler refuses, and what it draws.
const compile = (cases) => withTrials(`
  const api = await import(${here("../lesson-plan.js")});
  const { samplePlan } = await import(${here("./sample-plans.mjs")});
  const out = {};
  for (const [id, example] of ${JSON.stringify(Object.entries(cases))}) {
    const plan = samplePlan("process_diagram");
    const visual = plan.sections[0].moments[0].actions[0].content;
    visual.capability = example.capability;
    visual.parameters = example.parameters;
    if (example.listed) visual.numbers = example.listed; else delete visual.numbers;
    if (example.numbers?.length) plan.numbers = example.numbers.map((number) => ({ ...number })); else delete plan.numbers;
    plan.sections[0].reusable_items[0].capability = example.capability;
    try {
      const compiled = api.compileAndValidateLessonPlan(plan, { language: "zh-CN" });
      const write = compiled.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).find((action) => action.kind === "geometry");
      out[id] = { content: write.content, bindings: (write.content.bindings ?? []).map((binding) => [binding.target, binding.expression]), variables: compiled.lesson.lesson.variables ?? [] };
    } catch (error) {
      out[id] = { error: error.code, path: error.path, message: error.message };
    }
  }
  console.log(JSON.stringify(out));
`);

const TRIANGLE = { capability: "right_triangle_leg", parameters: { leg: 3, hypotenuse: 5, length_unit: "m", corner_label: "C", leg_end_label: "A", other_end_label: "B" } };
const MIRROR = { capability: "point_mirror_in_axis", parameters: { point_x: 3, point_y: 2, mirror_axis: "y", point_label: "B", image_label: "A" } };
const planned = (initial, min, max, label, unit) => ({ initial, min, max, label, ...(unit ? { unit } : {}) });
const LEG = planned(3, 1, 4, "已知直角边", "m");
const XY = [planned(3, 1, 6, "横坐标"), planned(2, 0, 4, "纵坐标")];
const ok = (result) => { for (const [id, each] of Object.entries(result)) assert.equal(each.error, undefined, `${id}: ${each.path} ${each.message}`); };
const hypotenuseStays = (id, played, length) => {
  for (const { stop, points: [corner, foot, top] } of played) {
    assert.deepEqual(corner, [0, 0]);
    assert.ok(Math.abs(foot[0] - stop[0]) < 1e-9 && foot[1] === 0 && top[0] === 0, `${id} at ${stop[0]}`);
    assert.ok(Math.abs(Math.hypot(foot[0] - top[0], foot[1] - top[1]) - length) < 1e-9 * length, `${id}: the hypotenuse at ${stop[0]}`);
  }
};

test("the implementations are offered by default since 2026-12-04 (owner), last in the catalog, after the figure, in the trial's order", () => {
  assert.deepEqual(api.RECIPE_CATALOG_ORDER.slice(-3), ["figure", "right_triangle_leg", "point_mirror_in_axis"]);
  assert.deepEqual(api.OFFERED_RECIPES.slice(-3), ["figure", "right_triangle_leg", "point_mirror_in_axis"]);
  for (const name of ["right_triangle_leg", "point_mirror_in_axis"]) {
    assert.equal(api.TRIAL_RECIPES.includes(name), false);
    assert.ok(api.LESSON_PLAN_CAPABILITY_NAMES.includes(name));
    assert.equal(api.RECIPE_PLUGIN[name], "math");
  }
  assert.deepEqual(api.SCHEMA_PROPERTY_ORDER.slice(-19, -8) /* the data chart trial's eight follow them */, ["leg", "hypotenuse", "length_unit", "corner_label", "leg_end_label", "other_end_label", "point_x", "point_y", "mirror_axis", "point_label", "image_label"]);
});

test("the first request the model receives lists each component's numbers by name", () => {
  const result = generate({ triangle: { ...TRIANGLE, planned: [LEG] }, mirror: { ...MIRROR, planned: XY } });
  ok(result);
  // Read from the request itself (the stubbed model's first call), not from the registry.
  for (const id of ["triangle", "mirror"]) {
    const rows = new Map(result[id].offered.map(([features, numbers]) => [features.join(), numbers]));
    assert.deepEqual(rows.get("right_triangle_leg"), ["leg"], id);
    assert.deepEqual(rows.get("point_mirror_in_axis"), ["point_x", "point_y"], id);
  }
});

test("each component lists its numbers by name, as the other slider components do, in the registry and the schemas", () => {
  const offered = withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    const createOf = (schema, name) => {
      let found;
      const visit = (value) => { if (!value || typeof value !== "object" || found) return; if (value.properties?.parameters?.properties?.[name]) { found = value; return; } Object.values(value).forEach(visit); };
      visit(schema);
      return found;
    };
    const text = (messages) => messages.map((message) => typeof message.content === "string" ? message.content : JSON.stringify(message.content)).join("\\n");
    console.log(JSON.stringify(Object.fromEntries([["right_triangle_leg", "hypotenuse"], ["point_mirror_in_axis", "mirror_axis"], ["circle_and_arc", "radius"]].map(([name, input]) => {
      const registry = api.LESSON_PLAN_CAPABILITY_REGISTRY[name];
      const create = createOf(api.buildLessonPlanBootstrapJsonSchema(2, [name]), input);
      // A later section's create, in a lesson that planned the component's numbers.
      const outline = { version: "0.1", title: "t", goals: ["g"], numbers: registry.number_inputs.map((label) => ({ initial: 1, min: 0, max: 5, label })),
        course_visuals: [{ capability: name, create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 }],
        sections: [{ purpose: "p", allowed_capabilities: [], reusable_items: [{ kind: "board_item", board_kind: "note" }] },
          { purpose: "p", allowed_capabilities: [name], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: name }] }],
        close: { summary: "s", focus: [{ source: "reusable", section: 1, item: 1 }] } };
      const later = createOf(api.buildLessonPlanSectionDraftJsonSchema(outline, 2), input);
      return [name, {
        inputs: registry.number_inputs, limit: api.LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[name], parameters: registry.model_parameter_names,
        schema: Object.keys(create.properties.parameters.properties), required: create.properties.parameters.required,
        list: later.properties.numbers?.items?.enum, line: api.recipeGuidance(name, api.LESSON_PLAN_CAPABILITY_NAMES) }];
    }))));
  `);
  const triangle = offered.right_triangle_leg, mirror = offered.point_mirror_in_axis, circle = offered.circle_and_arc;
  // The same shape as circle_and_arc: named numbers, each also a parameter of the same name, and a number list in a create.
  assert.deepEqual([circle.inputs, circle.limit, circle.list], [["angle", "radius"], 2, [1, 2]]);
  for (const name of circle.inputs) assert.ok(circle.parameters.includes(name));
  assert.deepEqual([triangle.inputs, triangle.limit, triangle.list], [["leg"], 1, [1]]);
  assert.deepEqual([mirror.inputs, mirror.limit, mirror.list], [["point_x", "point_y"], 2, [1, 2]]);
  assert.deepEqual(triangle.parameters, ["title", "leg", "hypotenuse", "length_unit", "corner_label", "leg_end_label", "other_end_label"]);
  assert.deepEqual(mirror.parameters, ["title", "point_x", "point_y", "mirror_axis", "point_label", "image_label"]);
  // No default is true of a question's picture: every value is passed.
  assert.deepEqual([triangle.required, mirror.required], [["leg", "hypotenuse"], ["point_x", "point_y", "mirror_axis"]]);
  for (const each of [triangle, mirror]) {
    for (const name of each.parameters.filter((parameter) => parameter !== "title")) assert.ok(each.schema.includes(name), name);
    for (const name of ["figure", "points", "lesson_numbers"]) assert.equal(each.schema.includes(name), false);
    // Its line names every parameter, and is described by its object, never by a test question's story or its numbers.
    for (const name of each.parameters.filter((parameter) => parameter !== "title")) assert.ok(each.line.includes(name), name);
    assert.doesNotMatch(each.line, /梯|墙|ladder|wall|[（(]\s*[-−]?\d/u);
  }
});

test("the owner's case: in the section that first draws the triangle, the narration moves the slider and a task asks the learner to drag it", () => {
  const result = generate({
    first: { ...TRIANGLE, planned: [LEG], animate: { number: 1, end_value: 4 }, task: { number: 1, value: 4 } },
    later: { ...TRIANGLE, planned: [LEG], where: 2, animate: { number: 1, end_value: 4 }, task: { number: 1, value: 4 } },
    mirror: { ...MIRROR, planned: XY, animate: { number: 2, end_value: 4 }, task: { number: 1, value: 5 } },
  });
  ok(result);
  for (const [id, section] of [["first", 1], ["later", 2]]) {
    const each = result[id];
    // No refusal, so no extra model call: three sections, three calls.
    assert.equal(each.calls, 3, id);
    assert.deepEqual(each.variables, [{ as: "number_01", label: "已知直角边", unit: "m", initial: 3, min: 1, max: 4, slider: true }], id);
    assert.deepEqual(each.animations, [[section, "number_01", 4]], id);
    assert.deepEqual(each.tasks.map(([, expression, value, variables]) => [expression, value, variables]), [["number_01", 4, ["number_01"]]], id);
    // The slider is the leg: the picture's rules name the lesson's number.
    assert.deepEqual(each.bindings, [["point-2.x", "(number_01)"], ["point-3.y", "(sqrt(5^2-number_01^2))"]], id);
    hypotenuseStays(id, each.played, 5);
  }
  assert.deepEqual(result.mirror.animations, [[1, "number_02", 4]]);
  assert.deepEqual(result.mirror.tasks.map(([, expression, value]) => [expression, value]), [["number_01", 5]]);
});

test("the right triangle: the leg's number is the slider, the hypotenuse keeps its length at every stop, the right angle stays, and the asked leg shows \"?\" with no size", () => {
  const result = generate({
    unlisted: { ...TRIANGLE, planned: [LEG] },
    listed: { ...TRIANGLE, planned: [LEG], listed: [1] },
    wide: { ...TRIANGLE, planned: [planned(3, 0, 10, "已知直角边", "m")] },
    second: { ...TRIANGLE, planned: [planned(5, 5, 5, "斜边"), LEG], listed: [2] },
    differs: { ...TRIANGLE, planned: [planned(4, 1, 4.5, "已知直角边", "m")] },
  });
  ok(result);
  // A lesson that planned the one number the component lists: it is the leg, whether or not the reply listed it.
  for (const id of ["unlisted", "listed"]) {
    assert.deepEqual(result[id].variables.map((variable) => [variable.as, variable.initial, variable.min, variable.max, variable.slider]), [["number_01", 3, 1, 4, true]], id);
    assert.equal(result[id].played.length, 201);
    hypotenuseStays(id, result[id].played, 5);
  }
  // The component owns the range: a planned 0 to 10 becomes the part the triangle can take.
  assert.deepEqual(result.wide.variables.map((variable) => [variable.initial, variable.min, variable.max]), [[3, 1, 4.75]]);
  hypotenuseStays("wide", result.wide.played, 5);
  // A lesson with more numbers than the component lists: the reply's list says which is the leg.
  assert.deepEqual(result.second.bindings[0], ["point-2.x", "(number_02)"]);
  // A number and the passed value that disagree: the number is the leg (as circle_and_arc's radius is), and it moves.
  assert.deepEqual(result.differs.content.points.map((point) => [point.x, point.y]), [[0, 0], [4, 0], [0, 3]]);
  assert.deepEqual(result.differs.bindings[0], ["point-2.x", "(number_01)"]);
  const { content } = result.unlisted;
  assert.deepEqual(content.points.map((point) => point.label), ["C", "A", "B"]);
  assert.deepEqual(content.segments.map((segment) => [segment.label ?? "", segment.show_length === true]), [["", true], ["", true], ["?", false]]);
  assert.equal(content.length_unit, "m");
  // The right-angle mark sits at the corner, between the two legs.
  const [corner, legEnd, otherEnd] = content.points.map((point) => point.as);
  assert.deepEqual(content.angle_marks.map((mark) => [mark.at, mark.from, mark.to, mark.show]), [[corner, legEnd, otherEnd, "mark"]]);
});

test("a reply that plans the numbers and leaves the same values out of its parameters still gets its sliders, with no extra call", () => {
  // The first request's create is shared by every component offered, so its schema cannot require one component's values.
  const result = generate({
    triangle: { capability: "right_triangle_leg", parameters: { hypotenuse: 5 }, planned: [LEG] },
    later: { capability: "right_triangle_leg", parameters: { hypotenuse: 5 }, planned: [LEG], where: 2 },
    mirror: { capability: "point_mirror_in_axis", parameters: { mirror_axis: "y" }, planned: XY },
  });
  ok(result);
  for (const id of ["triangle", "later"]) {
    assert.equal(result[id].calls, 3, id);
    assert.deepEqual(result[id].bindings, [["point-2.x", "(number_01)"], ["point-3.y", "(sqrt(5^2-number_01^2))"]], id);
    hypotenuseStays(id, result[id].played, 5);
  }
  assert.equal(result.mirror.calls, 3);
  assert.deepEqual(result.mirror.content.points.map((point) => [point.x, point.y]), [[3, 2], [-3, 2]]);
  assert.equal(result.mirror.bindings.length, 4);
});

test("with no number for an input the picture is drawn still from the passed value: no slider, no refusal, no extra call", () => {
  const result = generate({
    triangle: TRIANGLE,
    // Two numbers planned and none listed: no single number is the leg (as for any component), so it is drawn still.
    unsaid: { ...TRIANGLE, planned: [planned(5, 1, 10, "长度"), planned(3, 1, 10, "距离")] },
    mirror: MIRROR,
    mirrorX: { ...MIRROR, parameters: { ...MIRROR.parameters, mirror_axis: "x" } },
  });
  ok(result);
  for (const id of ["triangle", "unsaid"]) {
    assert.equal(result[id].calls, 3, id);
    assert.deepEqual(result[id].content.points.map((point) => [point.x, point.y]), [[0, 0], [3, 0], [0, 4]], id);
    assert.deepEqual([result[id].bindings, result[id].variables.filter((variable) => variable.slider)], [[], []], id);
  }
  // A number the lesson planned and no picture uses is recorded, once per number.
  assert.deepEqual([result.triangle.records, result.unsaid.records], [[], ["planned_number_unused"]]);
  assert.deepEqual(result.mirror.content.points.map((point) => [point.x, point.y, point.label]), [[3, 2, "B"], [-3, 2, "A"]]);
  assert.deepEqual(result.mirrorX.content.points.map((point) => [point.x, point.y]), [[3, 2], [3, -2]]);
  assert.deepEqual([result.mirror.bindings, result.mirror.variables], [[], []]);
});

test("the mirror image: across both sliders (21 by 21 values, a sample of their stops) the image is the point's mirror in the named axis, and both stay in the picture", () => {
  const wide = [planned(3, -10, 10, "横坐标"), planned(2, -10, 10, "纵坐标")];
  const result = generate({
    listed: { ...MIRROR, planned: XY, listed: [1, 2] },
    unlisted: { ...MIRROR, planned: XY },
    x: { ...MIRROR, planned: XY, parameters: { ...MIRROR.parameters, mirror_axis: "x" } },
    wide: { ...MIRROR, planned: wide },
    wideX: { capability: "point_mirror_in_axis", parameters: { point_x: 3, point_y: 2, mirror_axis: "x" }, planned: wide },
    later: { ...MIRROR, planned: XY, where: 2 },
  });
  ok(result);
  assert.deepEqual(result.listed.content.points.map((point) => [point.label, point.show_coordinates]), [["B", true], ["A", true]]);
  assert.deepEqual(result.wideX.content.points.map((point) => point.label), ["P", "P′"]);
  assert.deepEqual(result.listed.content.segments.map((segment) => segment.show_length === true), [false]);
  for (const id of ["listed", "unlisted", "later"]) {
    assert.deepEqual(result[id].variables.map((variable) => [variable.as, variable.label, variable.initial, variable.min, variable.max, variable.slider]),
      [["number_01", "横坐标", 3, 1, 6, true], ["number_02", "纵坐标", 2, 0, 4, true]], id);
  }
  for (const [id, axis] of [["listed", "y"], ["unlisted", "y"], ["x", "x"], ["wide", "y"], ["wideX", "x"], ["later", "y"]]) {
    assert.equal(result[id].calls, 3, id);
    assert.equal(result[id].played.length, 441, id);
    for (const { stop, points: [point, image], axes } of result[id].played) {
      assert.ok(Math.abs(point[0] - stop[0]) < 1e-9 && Math.abs(point[1] - stop[1]) < 1e-9, `${id} at ${stop}`);
      const mirrored = axis === "y" ? [-point[0], point[1]] : [point[0], -point[1]];
      assert.ok(Math.abs(image[0] - mirrored[0]) < 1e-9 && Math.abs(image[1] - mirrored[1]) < 1e-9, `${id} at ${stop}`);
      for (const [px, py] of [point, image]) assert.ok(px > axes.x.min && px < axes.x.max && py > axes.y.min && py < axes.y.max, `${id} at ${stop}: inside the plane`);
    }
  }
  // The plane runs both ways from the mirror axis.
  assert.deepEqual([result.listed.content.axes.x.min, result.listed.content.axes.x.max], [-7, 7]);
  assert.deepEqual([result.wideX.content.axes.y.min, result.wideX.content.axes.y.max], [-11, 11]);
});

test("the mirror image takes its numbers in the listed order, x then y; an input with no number stays as passed", () => {
  const result = generate({
    // Exactly the two numbers the component lists: they are x and y in that order, whatever list the reply wrote.
    swapped: { ...MIRROR, planned: XY, listed: [2, 1] },
    // One number: it is the first input, the point's x; the y stays as passed.
    one: { ...MIRROR, planned: [XY[0]], listed: [1] },
    oneUnlisted: { ...MIRROR, planned: [XY[0]] },
    // More numbers than inputs: the reply's list says which two, in order.
    three: { ...MIRROR, planned: [planned(1, 0, 2, "别的数"), ...XY], listed: [2, 3] },
  });
  ok(result);
  assert.deepEqual(result.swapped.bindings.slice(0, 2), [["point-1.x", "(number_01)"], ["point-1.y", "(number_02)"]]);
  assert.deepEqual(result.one.bindings.map(([target]) => target), ["point-1.x", "point-2.x"]);
  assert.deepEqual(result.one.content.points.map((point) => [point.x, point.y]), [[3, 2], [-3, 2]]);
  assert.equal(result.one.played.length, 201);
  for (const { stop, points: [point, image] } of result.one.played) {
    assert.ok(Math.abs(point[0] - stop[0]) < 1e-9 && point[1] === 2 && Math.abs(image[0] + stop[0]) < 1e-9 && image[1] === 2, `at ${stop}`);
  }
  // One number and no list: no component guesses which input it is; the picture is still and the number is recorded.
  assert.deepEqual([result.oneUnlisted.bindings, result.oneUnlisted.records], [[], ["planned_number_unused"]]);
  assert.deepEqual(result.three.bindings.slice(0, 2), [["point-1.x", "(number_02)"], ["point-1.y", "(number_03)"]]);
});

test("the leg's range is what the triangle can be, for a number another picture shares too, and a later section never changes it", () => {
  const result = withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    const { samplePlan } = await import(${here("./sample-plans.mjs")});
    const range = (shared, start) => {
      const plan = samplePlan("process_diagram");
      plan.numbers = [{ initial: 3, min: 0.1, max: 4.99, label: "leg", student_control: { kind: "slider", step: 0.5 }, ...start }];
      const [first, second] = plan.sections;
      first.moments[0].actions[0].content = { capability: "right_triangle_leg", parameters: { leg: 3, hypotenuse: 5 }, numbers: [1] };
      first.reusable_items[0].capability = "right_triangle_leg";
      if (shared) {
        // The next section draws another picture on the same number.
        second.reusable_items = [{ kind: "board_item", board_kind: "visual", capability: shared.capability }];
        second.moments[0].actions.push({ action: "create", kind: "visual", role: "diagram", content: shared, reusable_item: 1,
          placement: { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" } });
      }
      try {
        const [number] = api.compileAndValidateLessonPlan(plan, { language: "zh-CN" }).lesson.lesson.variables;
        return [number.initial, number.min, number.max, number.control.step];
      } catch (error) { return error.message; }
    };
    const figure = { capability: "figure", parameters: { figure: { frame: "plain", points: [{ name: "A", x: "0", y: "0" }, { name: "B", x: "n1", y: "0" }], segments: [{ from: "A", to: "B" }] } } };
    const longer = { capability: "right_triangle_leg", parameters: { leg: 3, hypotenuse: 6 }, numbers: [1] };
    console.log(JSON.stringify({ alone: range(), figure: range(figure), longer: range(longer), small: range(undefined, { initial: 0.2, min: 0.001, max: 4 }) }));
  `);
  // The planned 0.1 to 4.99 becomes the part a triangle with a hypotenuse of 5 can take.
  assert.deepEqual(result.alone, [3, 1, 4.75, 0.01875]);
  // A later section's picture on the same number changes nothing: what the first section showed stays as shown.
  assert.deepEqual(result.figure, result.alone);
  // A later triangle with another hypotenuse on the same leg changes nothing either: it moves over the shown range.
  assert.deepEqual(result.longer, result.alone);
  // The leg's own start is never left out of its range.
  assert.deepEqual(result.small.slice(0, 3), [0.2, 0.2, 4]);
});

test("a second triangle on a slider that is already set never changes it: it moves over the shown range where every value is a triangle, and is drawn still where not", () => {
  // Owner, 2026-12-03 (option A): a lesson comparing two triangles of different sizes on one slider used to stop at
  // its second part. The first triangle on a number sets its range; a later one keeps it or is drawn still.
  const result = withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    const oll = await import("octos-lesson-language");
    const { samplePlan } = await import(${here("./sample-plans.mjs")});
    const lesson = (first, later, start, together) => {
      const plan = samplePlan("process_diagram");
      // The slider as generation makes it: a control whose step is the range over 200.
      plan.numbers = [{ label: "leg", student_control: { kind: "slider", step: (start.max - start.min) / 200 }, ...start }];
      const focusesBefore = plan.sections.flatMap((section) => section.moments).flatMap((moment) => moment.actions).filter((action) => action.action === "focus").length;
      const [one, two] = plan.sections;
      one.moments[0].actions[0].content = { capability: "right_triangle_leg", parameters: first, numbers: [1] };
      one.reusable_items[0].capability = "right_triangle_leg";
      const second = { action: "create", kind: "visual", role: "diagram", content: { capability: "right_triangle_leg", parameters: later, numbers: [1] }, reusable_item: together ? 2 : 1,
        placement: together ? { relation: "new_region" } : { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" } };
      const item = { kind: "board_item", board_kind: "visual", capability: "right_triangle_leg" };
      if (together) { one.reusable_items.push(item); one.moments[0].actions.push(second); }
      else { two.reusable_items = [item]; two.moments[0].actions.push(second); }
      try {
        const compiled = api.compileAndValidateLessonPlan(plan, { language: "zh-CN" });
        const [number] = compiled.lesson.lesson.variables;
        const writes = compiled.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.kind === "geometry");
        // Every stop of the slider: each triangle's hypotenuse as drawn, and whether a point has no place.
        let board = oll.reduceCanonicalEvents(oll.normalizeAuthoringLesson(compiled.lesson, { lessonId: "t", boardId: "b", baseRevision: 0, regionIntent: "new_topic" }));
        // Every stop of the slider as compiled: from its least value by its own step.
        const stops = Math.round((number.max - number.min) / number.control.step);
        const lengths = [new Set(), new Set()]; let lost = 0; const follows = [0, 0];
        for (let index = 0; index <= stops; index += 1) {
          const value = Math.min(number.max, number.min + number.control.step * index);
          board = oll.setLessonVariables(board, { [number.as]: value });
          Object.values(board.nodes).filter((node) => node.kind === "geometry").forEach((node, at) => {
            const [, a, b] = node.content.points;
            if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) lost += 1; else lengths[at].add(Math.hypot(a.x - b.x, a.y - b.y).toFixed(6));
            // The stops at which this triangle's leg is the slider's value.
            if (Math.abs(a.x - value) < 1e-9) follows[at] += 1;
          });
        }
        const focuses = compiled.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.do === "focus").length;
        return { range: [number.initial, number.min, number.max], bound: writes.map((write) => (write.content.bindings ?? []).length > 0), legs: writes.map((write) => write.content.points[1].x),
          follows: follows.slice(0, writes.length), stops, slider: number.control.kind, focuses, focusesBefore, units: writes.map((write) => write.content.length_unit ?? null),
          lengths: lengths.map((each) => [...each].map(Number)), lost, records: compiled.view_adjustments.filter((each) => each.reason.startsWith("triangle_")).map((each) => [each.section, each.reason]) };
      } catch (error) { return { error: error.path + ": " + error.message }; }
    };
    // A triangle in the second section on a number the first section shows on the drawing component.
    const afterFigure = (start, later) => {
      const plan = samplePlan("process_diagram");
      plan.numbers = [{ label: "leg", ...start }];
      const [one, two] = plan.sections;
      one.moments[0].actions[0].content = { capability: "figure", parameters: { figure: { frame: "plain", points: [{ name: "A", x: "0", y: "0" }, { name: "B", x: "n1", y: "0" }], segments: [{ from: "A", to: "B" }] } } };
      one.reusable_items[0].capability = "figure";
      two.reusable_items = [{ kind: "board_item", board_kind: "visual", capability: "right_triangle_leg" }];
      two.moments[0].actions.push({ action: "create", kind: "visual", role: "diagram", content: { capability: "right_triangle_leg", parameters: later, numbers: [1] }, reusable_item: 1,
        placement: { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" } });
      try {
        const compiled = api.compileAndValidateLessonPlan(plan, { language: "zh-CN" });
        const [number] = compiled.lesson.lesson.variables;
        const triangle = compiled.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.kind === "geometry")[1];
        return { range: [number.initial, number.min, number.max], bound: (triangle.content.bindings ?? []).length > 0, records: compiled.view_adjustments.filter((each) => each.reason.startsWith("triangle_")).map((each) => each.reason) };
      } catch (error) { return { error: error.path + ": " + error.message }; }
    };
    console.log(JSON.stringify({
      // The shown 1 to 4 holds only triangles of a hypotenuse of 10: the second moves with the first.
      fits: lesson({ leg: 3, hypotenuse: 5 }, { leg: 3, hypotenuse: 10 }, { initial: 3, min: 1, max: 4 }),
      // The review's case: 9.25 to 16.75 and 1.9 to 9.4 are both 7.5 wide, so the step is the same either way.
      past: lesson({ leg: 9.4, hypotenuse: 20 }, { leg: 9.4, hypotenuse: 9.5 }, { initial: 9.4, min: 9.25, max: 16.75 }),
      // The slider's start is itself past the second hypotenuse: the second is drawn still from its own leg.
      startPast: lesson({ leg: 6, hypotenuse: 10 }, { leg: 3, hypotenuse: 5 }, { initial: 6, min: 2, max: 9 }),
      // Both in one section, six times apart, either way round.
      together: lesson({ leg: 3, hypotenuse: 5 }, { leg: 3, hypotenuse: 30 }, { initial: 3, min: 1, max: 4 }, true),
      togetherSmall: lesson({ leg: 3, hypotenuse: 30 }, { leg: 3, hypotenuse: 5 }, { initial: 3, min: 1, max: 28 }, true),
      // The second left its leg out (the lesson planned the number): drawn still at the number's start.
      noLeg: lesson({ leg: 3, hypotenuse: 20 }, { hypotenuse: 9 }, { initial: 3, min: 1, max: 15 }),
      // The same triangle again changes nothing and says nothing.
      same: lesson({ leg: 3, hypotenuse: 5 }, { leg: 3, hypotenuse: 5 }, { initial: 3, min: 1, max: 4 }),
      // A leg written as text is refused, not replaced by the number's start.
      textLeg: lesson({ leg: 4, hypotenuse: 10 }, { leg: "3", hypotenuse: 5 }, { initial: 4, min: 2, max: 9 }),
      // A shown slider the rule for positive numbers would change (a step that is not the range over 200; a bottom
      // under a thousandth of the top) cannot be kept: the triangle is drawn still, and the lesson is made.
      oddStep: afterFigure({ initial: 3, min: 1, max: 4, student_control: { kind: "slider", step: 0.5 } }, { leg: 3, hypotenuse: 10 }),
      // A still triangle keeps the number's unit, as a moving one shows it.
      unit: lesson({ leg: 6, hypotenuse: 10 }, { leg: 3, hypotenuse: 5 }, { initial: 6, min: 2, max: 9, unit: "m" }),
      lowBottom: afterFigure({ initial: 3, min: 0.002, max: 4 }, { leg: 3, hypotenuse: 10 }),
      afterFigure: afterFigure({ initial: 3, min: 1, max: 4, student_control: { kind: "slider", step: 0.015 } }, { leg: 3, hypotenuse: 10 }),
      // A control with no step written would get one: not kept either.
      noStep: afterFigure({ initial: 3, min: 1, max: 4, student_control: { kind: "slider" } }, { leg: 3, hypotenuse: 10 }),
      // The low floor is a tenth of the hypotenuse, read to six decimals (3 * 0.1 is not 0.3 in floats): at a tenth
      // the triangle moves, under it it is drawn still.
      tenth: afterFigure({ initial: 1, min: 0.3, max: 2 }, { leg: 1, hypotenuse: 3 }),
      underTenth: afterFigure({ initial: 1, min: 0.29, max: 2 }, { leg: 1, hypotenuse: 3 }),
      // A tenth whose seventh decimal is a 5 (review of #240, round 2): still a tenth.
      tenthLong: afterFigure({ initial: 1.0000025, min: 1.0000025, max: 4 }, { leg: 2, hypotenuse: 10.000025 }),
    }));
  `);
  for (const [id, each] of Object.entries(result)) if (id !== "textLeg") assert.equal(each.error, undefined, `${id}: ${each.error}`);
  const { fits, past, startPast, together, togetherSmall, noLeg, same, textLeg, oddStep, lowBottom, afterFigure, noStep, unit, tenth, underTenth, tenthLong } = result;
  // The range is the first triangle's, whatever comes after.
  assert.deepEqual([fits.range, past.range, startPast.range, together.range, togetherSmall.range, noLeg.range, same.range],
    [[3, 1, 4], [9.4, 9.25, 16.75], [6, 2, 9], [3, 1, 4], [3, 3, 28], [3, 3, 15], [3, 1, 4]]);
  // Every lesson has a slider of 200 steps, and the stops played are its own.
  for (const [id, each] of Object.entries({ fits, past, startPast, together, togetherSmall, noLeg, same })) assert.deepEqual([each.slider, each.stops], ["slider", 200], id);
  // Moves with the slider, each hypotenuse keeping its own length at all 201 stops.
  // (In "fits" the slider's least value, 1, is exactly a tenth of the second hypotenuse.)
  for (const [id, each, second] of [["fits", fits, 10]]) {
    assert.deepEqual([each.bound, each.lengths, each.lost], [[true, true], [[5], [second]], 0], id);
    // Both legs are the slider's value at every stop: the second really moves.
    assert.deepEqual(each.follows, [201, 201], id);
    assert.deepEqual(each.records.map(([, reason]) => reason), ["triangle_keeps_shown_range"], id);
  }
  // Drawn still, from its own leg (or the number's start): the first still moves, and no point loses its place.
  for (const [id, each, lengths, legs] of [["past", past, [[20], [9.5]], [9.4, 9.4]], ["startPast", startPast, [[10], [5]], [6, 3]], ["togetherSmall", togetherSmall, [[30], [5]], [3, 3]], ["noLeg", noLeg, [[20], [9]], [3, 3]],
    // A needle (owner, 2026-12-03): the slider's least value, 1, is a thirtieth of the second hypotenuse.
    ["together", together, [[5], [30]], [3, 3]]]) {
    assert.deepEqual([each.bound, each.lengths, each.lost, each.legs], [[true, false], lengths, 0, legs], id);
    assert.equal(each.follows[0], 201, id);
    assert.ok(each.follows[1] <= 1, `${id}: the still triangle's leg is the slider's value at ${each.follows[1]} stops`);
    assert.deepEqual(each.records.map(([, reason]) => reason), ["triangle_drawn_still"], id);
  }
  // An equal picture is drawn once and shown again (the shared rule for equal pictures): one picture, one more focus.
  assert.deepEqual([same.bound, same.records, same.focuses - same.focusesBefore], [[true], [], 1]);
  assert.match(textLeg.error, /leg/u);
  assert.deepEqual([unit.bound, unit.units], [[true, false], ["m", "m"]]);
  assert.deepEqual([oddStep.bound, oddStep.range, oddStep.records], [false, [3, 1, 4], ["triangle_drawn_still"]]);
  assert.deepEqual([lowBottom.bound, lowBottom.range, lowBottom.records], [false, [3, 0.002, 4], ["triangle_drawn_still"]]);
  assert.deepEqual([afterFigure.bound, afterFigure.range, afterFigure.records], [true, [3, 1, 4], ["triangle_keeps_shown_range"]]);
  assert.deepEqual([noStep.bound, noStep.range, noStep.records], [false, [3, 1, 4], ["triangle_drawn_still"]]);
  assert.deepEqual([tenth.bound, tenth.range, tenth.records], [true, [1, 0.3, 2], ["triangle_keeps_shown_range"]]);
  assert.deepEqual([underTenth.bound, underTenth.range, underTenth.records], [false, [1, 0.29, 2], ["triangle_drawn_still"]]);
  // (Its own range is the shown one, as its start is the least value: nothing to record.)
  assert.deepEqual([tenthLong.bound, tenthLong.range, tenthLong.records], [true, [1.0000025, 1.0000025, 4], []]);
});

test("a triangle drawn still is told so: the next section's request shows it with no number, and an equal picture on another number does not take it over", () => {
  // Codex review of #239 (two findings left open there). A later section was told the still triangle shows the slider's
  // value, and a still triangle equal to a picture on another number became a focus on that moving picture.
  const result = withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const { samplePlan } = await import(${here("./sample-plans.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const item = { kind: "board_item", board_kind: "visual", capability: "right_triangle_leg" };
    const below = { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" };
    const tri = (parameters, numbers, slot, placement) => ({ action: "create", kind: "visual", role: "diagram", content: { capability: "right_triangle_leg", parameters, numbers }, reusable_item: slot, placement });
    // Through generation: a triangle in section 1, a second in section 2, and what section 3's request says of both.
    const told = async (number, first, second) => {
      const plan = structuredClone(retiredCubeCourse);
      plan.numbers = [{ label: "leg", unit: "m", ...number }];
      const [one, two, three] = plan.sections;
      const look = { action: "focus", references: [{ source: "reusable", section: 1, item: 1 }], intent: "look", timing: "after_speech" };
      two.moments = two.moments.slice(0, 1); three.moments = three.moments.slice(0, 1);
      delete one.student_activities; delete two.student_activities; delete three.student_activities;
      one.reusable_items = [item]; one.moments[0].actions = [tri(first, [1], 1, { relation: "new_region" })];
      two.reusable_items = [item]; two.moments[0].actions = [tri(second, [1], 1, below)];
      three.moments[0].actions = [look];
      const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
      const outline = stagedOutline(plan, drafts);
      outline.course_visuals = outline.course_visuals.map((visual, index) => index === 1 ? { ...visual, relation: "comparison", related_visual: 1 } : visual);
      const find = (value, key, found = []) => { if (value && typeof value === "object") for (const [name, child] of Object.entries(value)) { if (name === key) found.push(child); find(child, key, found); } return found; };
      let calls = 0, now, drew;
      const generated = await api.generateLessonPlanWithModel(async (request) => {
        calls += 1;
        if (calls > 3) throw new Error("unexpected extra model request");
        if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
        if (request.section === 3) { const prompt = JSON.parse(request.prompt); [now] = find(prompt, "pictures_now"); drew = find(prompt, "drew").flat(); }
        return JSON.stringify(drafts[request.section - 1]);
      }, { turn_id: "told", learner_request: "q", language: "zh-CN" }, { max_attempts_per_part: 1 });
      const writes = generated.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.kind === "geometry");
      const numbers = (pictures) => pictures.map((picture) => (picture.numbers ?? []).map((each) => each.number));
      return { calls, bound: writes.map((write) => (write.content.bindings ?? []).length > 0), now: numbers(now), drew: numbers(drew) };
    };
    // Compiled: a triangle on each of two numbers, then one on the first number with the second's lengths.
    const plan = samplePlan("process_diagram");
    plan.numbers = [{ label: "a", initial: 6, min: 2, max: 9 }, { label: "b", initial: 2, min: 1, max: 4 }];
    const [one, two] = plan.sections;
    one.reusable_items = [item, item];
    one.moments[0].actions = [tri({ leg: 6, hypotenuse: 10 }, [1], 1, { relation: "new_region" }), tri({ leg: 3, hypotenuse: 5 }, [2], 2, { relation: "new_region" })];
    two.reusable_items = [item];
    const at = two.moments[0].actions.push(tri({ leg: 3, hypotenuse: 5 }, [1], 1, below));
    const compiled = api.compileAndValidateLessonPlan(plan, { language: "zh-CN" });
    const writes = compiled.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.kind === "geometry");
    console.log(JSON.stringify({
      still: await told({ initial: 6, min: 2, max: 9 }, { leg: 6, hypotenuse: 10 }, { leg: 3, hypotenuse: 5 }),
      moves: await told({ initial: 3, min: 1, max: 4 }, { leg: 3, hypotenuse: 5 }, { leg: 3, hypotenuse: 10 }),
      equal: { bindings: writes.map((write) => (write.content.bindings ?? []).map((binding) => binding.expression)), legs: writes.map((write) => write.content.points[1].x),
        places: compiled.pictures_without_numbers, want: [{ section: 2, moment: 1, action: at }] },
    }));
  `);
  // The still triangle: drawn unbound, and section 3 is told it shows no number (the first still shows number 1).
  assert.deepEqual(result.still, { calls: 3, bound: [true, false], now: [[1], []], drew: [[1], []] });
  // A second triangle that moves is told as before.
  assert.deepEqual(result.moves, { calls: 3, bound: [true, true], now: [[1], [1]], drew: [[1], [1]] });
  // Three pictures: the third stands still at its own leg and takes no number from its equal on number 2.
  assert.deepEqual(result.equal.bindings.map((each) => each.length), [2, 2, 0]);
  assert.match(result.equal.bindings[1].join(" "), /number_02/u);
  assert.deepEqual(result.equal.legs, [6, 2, 3]);
  assert.deepEqual(result.equal.places, result.equal.want);
});

test("lengths are judged as the picture reads them, to six decimals; a fixed mirror point and its image are rounded once", () => {
  const result = compile({
    // 0.0010003 and 0.0010004 are one length to six decimals: no triangle, still or moving.
    still: { capability: "right_triangle_leg", parameters: { leg: 0.0010003, hypotenuse: 0.0010004 } },
    moving: { capability: "right_triangle_leg", parameters: { leg: 0.0010003, hypotenuse: 0.0010004 }, listed: [1], numbers: [planned(0.0010003, 0.0005, 0.00100035, "leg")] },
    decimals: { capability: "right_triangle_leg", parameters: { leg: 7.25, hypotenuse: 12.75 } },
    right: { capability: "point_mirror_in_axis", parameters: { point_x: 0.0000005, point_y: 3, mirror_axis: "y" } },
    left: { capability: "point_mirror_in_axis", parameters: { point_x: -0.0000005, point_y: 3, mirror_axis: "y" } },
    below: { capability: "point_mirror_in_axis", parameters: { point_x: 2, point_y: -0.0000005, mirror_axis: "x" } },
  });
  for (const id of ["still", "moving"]) {
    assert.equal(result[id].error, "LESSON_PLAN_CAPABILITY_PARAMETER", id);
    assert.match(result[id].message, /must be shorter than the hypotenuse \(0\.001\), read to six decimals/u, id);
  }
  const place = (id) => result[id].content.points.map((point) => [point.x, point.y]);
  assert.ok(Math.abs(place("decimals")[2][1] - Math.sqrt(12.75 ** 2 - 7.25 ** 2)) < 1e-9);
  // The image is the written point with one sign changed, whatever the rounding did to it.
  for (const id of ["right", "left"]) { const [[x, y], [mx, my]] = place(id); assert.deepEqual([mx, my], [x === 0 ? 0 : -x, y], id); }
  assert.deepEqual(place("right"), [[0.000001, 3], [-0.000001, 3]]);
  { const [[x, y], [mx, my]] = place("below"); assert.deepEqual([mx, my], [x, y === 0 ? 0 : -y]); }
});

test("the right triangle refuses what cannot be a triangle, with the fact", () => {
  const leg = (range) => ({ ...LEG, ...range });
  const result = compile({
    long: { ...TRIANGLE, numbers: [leg({ initial: 6, min: 1, max: 8 })], listed: [1] },
    equal: { ...TRIANGLE, numbers: [leg({ initial: 5, min: 1, max: 5 })], listed: [1] },
    longPassed: { ...TRIANGLE, parameters: { leg: 7, hypotenuse: 5 } },
    noHypotenuse: { ...TRIANGLE, parameters: { leg: 3 } },
    zero: { ...TRIANGLE, parameters: { leg: 3, hypotenuse: 0 } },
    huge: { ...TRIANGLE, parameters: { leg: 3, hypotenuse: 3e21 } },
    noLeg: { ...TRIANGLE, parameters: { hypotenuse: 5 } },
    point: { ...TRIANGLE, parameters: { leg: 3, hypotenuse: 5, points: [{ name: "B", x: "0", y: "4" }] } },
  });
  assert.match(result.long.message, /the leg \(6\) must be shorter than the hypotenuse \(5\)/u);
  assert.match(result.equal.message, /the leg \(5\) must be shorter than the hypotenuse \(5\)/u);
  assert.match(result.longPassed.message, /the leg \(7\) must be shorter than the hypotenuse \(5\)/u);
  assert.match(result.noHypotenuse.message, /hypotenuse as a positive number/u);
  assert.match(result.zero.message, /hypotenuse as a positive number/u);
  assert.match(result.huge.message, /must be from 0\.001 to 1000000/u);
  assert.match(result.noLeg.message, /leg as a positive number/u);
  assert.equal(result.point.error, "LESSON_PLAN_CAPABILITY_PARAMETER");
});

test("the mirror image refuses a missing axis or coordinate, with the fact", () => {
  const result = compile({
    axis: { ...MIRROR, parameters: { point_x: 3, point_y: 2 } },
    other: { ...MIRROR, parameters: { point_x: 3, point_y: 2, mirror_axis: "y=x" } },
    noY: { ...MIRROR, parameters: { point_x: 3, mirror_axis: "y" } },
    far: { ...MIRROR, parameters: { point_x: 3e21, point_y: 2, mirror_axis: "y" } },
    farNumber: { ...MIRROR, numbers: [planned(3e21, 1e21, 6e21, "x"), XY[1]], listed: [1, 2] },
  });
  assert.match(result.axis.message, /mirror_axis as x or y/u);
  assert.match(result.other.message, /mirror_axis as x or y/u);
  assert.match(result.noY.message, /point_y as a number/u);
  assert.match(result.far.message, /must stay within 1000000 of zero/u);
  assert.match(result.farNumber.message, /must stay within 1000000 of zero/u);
});

test("small sizes and long units: the hypotenuse is not rounded away, and a unit the player cannot write is left off", () => {
  const result = generate({
    small: { capability: "right_triangle_leg", parameters: { leg: 0.0006, hypotenuse: 0.0012 }, planned: [planned(0.0006, 0.0003, 0.0009, "leg")] },
    unit: { ...TRIANGLE, parameters: { ...TRIANGLE.parameters, length_unit: "nautical mile (nmi)" }, planned: [planned(3, 1, 4, "leg", "nautical mile (nmi)")] },
    numberUnit: { capability: "right_triangle_leg", parameters: { leg: 3, hypotenuse: 5 }, planned: [LEG] },
  });
  ok(result);
  hypotenuseStays("small", result.small.played, 0.0012);
  assert.equal(result.unit.content.length_unit, undefined);
  // With no length_unit passed, the picture takes the number's unit.
  assert.equal(result.numberUnit.content.length_unit, "m");
});

test("a lesson that planned exactly the component's inputs gives them in order; any other count keeps the reply's list", () => {
  const hooks = api.RECIPE_HOOKS;
  assert.deepEqual(hooks.right_triangle_leg.numbers_from_parameters({}, { numberCount: 1, limit: 1 }), [1]);
  assert.deepEqual(hooks.right_triangle_leg.numbers_from_parameters({}, { numberCount: 2, limit: 1 }), []);
  assert.deepEqual(hooks.right_triangle_leg.numbers_from_parameters({}, { numberCount: 0, limit: 1 }), []);
  assert.deepEqual(hooks.point_mirror_in_axis.numbers_from_parameters({}, { numberCount: 2, limit: 2 }), [1, 2]);
  assert.deepEqual(hooks.point_mirror_in_axis.numbers_from_parameters({}, { numberCount: 1, limit: 2 }), []);
  assert.deepEqual(hooks.point_mirror_in_axis.numbers_from_parameters({}, { numberCount: 3, limit: 2 }), []);
});
