// Implementations on the figure (owner, 2026-12-03): a named component with inputs, whose picture and rules are written
// once, by us, in the figure's words. The model passes its inputs by name (a leg of 3, a hypotenuse of 5) and plans no
// lesson number; the program makes each slider from its input, so a slider only changes an input. Two trials:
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

// A three-section lesson written as the model writes it, with one visual of the component created in section `where`,
// read through the real generation path from stubbed replies; then played in OLL at every stop of its sliders.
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
    two.moments = two.moments.slice(0, 1); three.moments = three.moments.slice(0, 1);
    if (where === 1) { one.reusable_items = [item]; one.moments[0].actions = [visual]; two.moments[0].actions = [look]; }
    else {
      one.reusable_items = [{ kind: "board_item", board_kind: "note" }];
      one.moments[0].actions = [{ action: "create", kind: "note", role: "explanation", content: { title: "t", items: ["a"] }, placement: { relation: "new_region" }, reusable_item: 1 }];
      two.reusable_items = [item]; two.moments[0].actions = [visual];
    }
    three.moments[0].actions = [look];
    delete two.student_activities; delete three.student_activities;
    try {
      const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
      const outline = stagedOutline(plan, drafts);
      let calls = 0;
      const records = [];
      const generated = await api.generateLessonPlanWithModel(async (request) => {
        calls += 1;
        if (calls > 3) throw new Error("unexpected extra model request");
        if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
        return JSON.stringify(drafts[request.section - 1]);
      }, { turn_id: "implementation", learner_request: "q", language: "zh-CN" },
        { max_attempts_per_part: 1, on_program_adjustment: (adjustment) => records.push(adjustment.reason) });
      const write = generated.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).find((action) => action.kind === "geometry");
      const variables = generated.lesson.lesson.variables ?? [];
      let board = oll.reduceCanonicalEvents(oll.normalizeAuthoringLesson(generated.lesson, { lessonId: "t", boardId: "b", baseRevision: 0, regionIntent: "new_topic" }));
      const stopsOf = (variable) => Array.from({ length: Math.round((variable.max - variable.min) / variable.control.step) + 1 }, (_, index) => Math.round((variable.min + index * variable.control.step) * 1e6) / 1e6);
      const stops = variables.length === 0 ? [] : variables.length === 1 ? stopsOf(variables[0]).map((value) => [value])
        : stopsOf(variables[0]).flatMap((first) => stopsOf(variables[1]).map((second) => [first, second]));
      const played = stops.map((stop) => {
        board = oll.setLessonVariables(board, Object.fromEntries(variables.map((variable, index) => [variable.as, stop[index]])));
        const drawn = Object.values(board.nodes).find((node) => node.kind === "geometry").content;
        return { stop, points: drawn.points.map((point) => [point.x, point.y]), axes: drawn.axes };
      });
      out[id] = { content: write.content, variables: variables.map((variable) => ({ label: variable.label, unit: variable.unit, initial: variable.initial, min: variable.min, max: variable.max, step: variable.control?.step })), played, calls, records: [...new Set(records)] };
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
      out[id] = { content: write.content, variables: compiled.lesson.lesson.variables ?? [] };
    } catch (error) {
      out[id] = { error: error.code, path: error.path, message: error.message };
    }
  }
  console.log(JSON.stringify(out));
`);

const TRIANGLE = { capability: "right_triangle_leg", parameters: { leg: 3, hypotenuse: 5, length_unit: "m", corner_label: "C", leg_end_label: "A", other_end_label: "B" } };
const MIRROR = { capability: "point_mirror_in_axis", parameters: { point_x: 3, point_y: 2, mirror_axis: "y", point_label: "B", image_label: "A" } };
const planned = (initial, min, max, label) => ({ initial, min, max, label });
const wire = (name, parameters, numbers = []) => api.RECIPE_HOOKS[name].wire_parameters(parameters, numbers, { number_count: numbers.length });

test("the implementations are trials: installed by the math plugin, offered only when named, after the figure", () => {
  assert.deepEqual(api.TRIAL_RECIPES.slice(-3), ["figure", "right_triangle_leg", "point_mirror_in_axis"]);
  for (const name of ["right_triangle_leg", "point_mirror_in_axis"]) {
    assert.equal(api.OFFERED_RECIPES.includes(name), false);
    assert.equal(api.RECIPE_CATALOG_ORDER.includes(name), false);
    assert.equal(api.RECIPE_PLUGIN[name], "math");
  }
  assert.deepEqual(api.SCHEMA_PROPERTY_ORDER.slice(-12), ["leg", "hypotenuse", "length_unit", "leg_name", "corner_label", "leg_end_label", "other_end_label", "point_x", "point_y", "mirror_axis", "point_label", "image_label"]);
});

test("the model passes named inputs only: no lesson number to plan, no number list, no point, figure or formula", () => {
  const offered = withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    const createOf = (schema, name) => {
      let found;
      const visit = (value) => { if (!value || typeof value !== "object" || found) return; if (value.properties?.parameters?.properties?.[name]) { found = value; return; } Object.values(value).forEach(visit); };
      visit(schema);
      return found;
    };
    console.log(JSON.stringify(Object.fromEntries([["right_triangle_leg", "hypotenuse"], ["point_mirror_in_axis", "mirror_axis"]].map(([name, input]) => {
      const create = createOf(api.buildLessonPlanBootstrapJsonSchema(2, [name]), input);
      // A later section's create, in a lesson that planned a number anyway.
      const outline = { version: "0.1", title: "t", goals: ["g"], numbers: [{ initial: 1, min: 0, max: 5, label: "a" }],
        course_visuals: [{ capability: name, create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 }],
        sections: [{ purpose: "p", allowed_capabilities: [], reusable_items: [{ kind: "board_item", board_kind: "note" }] },
          { purpose: "p", allowed_capabilities: [name], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: name }] }],
        close: { summary: "s", focus: [{ source: "reusable", section: 1, item: 1 }] } };
      const later = createOf(api.buildLessonPlanSectionDraftJsonSchema(outline, 2), input);
      return [name, {
        planned: api.LESSON_PLAN_CAPABILITY_REGISTRY[name].number_inputs, limit: api.LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[name],
        parameters: api.LESSON_PLAN_CAPABILITY_REGISTRY[name].model_parameter_names,
        schema: Object.keys(create.properties.parameters.properties), required: create.properties.parameters.required, list: "numbers" in later.properties,
        line: api.recipeGuidance(name, api.LESSON_PLAN_CAPABILITY_NAMES) }];
    }))));
  `);
  const triangle = offered.right_triangle_leg, mirror = offered.point_mirror_in_axis;
  // The outline is asked to plan no number for either; the sliders are the program's (one, and two).
  assert.deepEqual([triangle.planned, triangle.limit, mirror.planned, mirror.limit], [[], 1, [], 2]);
  assert.deepEqual(triangle.parameters, ["title", "leg", "hypotenuse", "length_unit", "leg_name", "corner_label", "leg_end_label", "other_end_label"]);
  assert.deepEqual(mirror.parameters, ["title", "point_x", "point_y", "mirror_axis", "point_label", "image_label"]);
  assert.deepEqual([triangle.required, mirror.required], [["leg", "hypotenuse"], ["point_x", "point_y", "mirror_axis"]]);
  for (const each of [triangle, mirror]) {
    // Its own create offers no number list. (The first request's create is shared by every component and has one; what a
    // reply writes there is replaced by the program's sliders: the "listed" cases below.)
    assert.equal(each.list, false);
    for (const name of each.parameters.filter((parameter) => parameter !== "title")) assert.ok(each.schema.includes(name), name);
    for (const name of ["figure", "points", "lesson_numbers"]) assert.equal(each.schema.includes(name), false);
    // Each is described by its object, never by a test question's story or its numbers.
    assert.doesNotMatch(each.line, /梯|墙|ladder|wall|[（(]\s*[-−]?\d/u);
  }
});

test("the right triangle: whatever numbers the lesson planned, the program's slider moves the leg, the hypotenuse keeps its length, the right angle stays, and the asked leg shows \"?\" with no size", () => {
  const result = generate({
    none: TRIANGLE,
    one: { ...TRIANGLE, planned: [planned(3, 1, 4, "梯底离墙距离")], listed: [1] },
    lengthFirst: { ...TRIANGLE, planned: [planned(5, 1, 10, "长度"), planned(3, 1, 10, "距离")], listed: [1, 2] },
    fixedLength: { ...TRIANGLE, planned: [planned(3, 1, 4, "距离"), planned(5, 5, 5, "长度")] },
    later: { ...TRIANGLE, where: 2 },
    named: { ...TRIANGLE, parameters: { ...TRIANGLE.parameters, leg_name: "底端到墙脚的距离" } },
  });
  for (const [id, each] of Object.entries(result)) {
    assert.equal(each.error, undefined, `${id}: ${each.path} ${each.message}`);
    // No refusal, so no extra model call: three sections, three calls.
    assert.equal(each.calls, 3, id);
    assert.deepEqual(each.variables, [{ label: id === "named" ? "底端到墙脚的距离" : "CA", unit: "m", initial: 3, min: 1, max: 4.7, step: 0.1 }], id);
    assert.deepEqual(each.records.filter((reason) => !/planned_number_unused/u.test(reason)), [], id);
    assert.equal(each.played.length, 38, id);
    for (const { stop, points: [corner, foot, top] } of each.played) {
      assert.deepEqual(corner, [0, 0]);
      assert.ok(Math.abs(foot[0] - stop[0]) < 1e-9 && foot[1] === 0 && top[0] === 0, `${id} at ${stop[0]}`);
      assert.ok(Math.abs(Math.hypot(foot[0] - top[0], foot[1] - top[1]) - 5) < 1e-9, `${id}: the hypotenuse at ${stop[0]}`);
    }
  }
  // A number the lesson planned and the component does not use is recorded, once.
  assert.deepEqual([result.none.records, result.one.records], [[], ["planned_number_unused"]]);
  const { content } = result.none;
  assert.deepEqual(content.points.map((point) => point.label), ["C", "A", "B"]);
  assert.deepEqual(content.segments.map((segment) => [segment.label ?? "", segment.show_length === true]), [["", true], ["", true], ["?", false]]);
  assert.equal(content.length_unit, "m");
  // The right-angle mark sits at the corner, between the two legs.
  const [corner, legEnd, otherEnd] = content.points.map((point) => point.as);
  assert.deepEqual(content.angle_marks.map((mark) => [mark.at, mark.from, mark.to, mark.show]), [[corner, legEnd, otherEnd, "mark"]]);
});

test("values that are not round in binary still get their sliders, and every stop is right", () => {
  const result = generate({
    close: { ...TRIANGLE, parameters: { leg: 2.4, hypotenuse: 2.6 } },
    small: { ...TRIANGLE, parameters: { leg: 0.7, hypotenuse: 1.3 } },
    text: { ...TRIANGLE, parameters: { leg: "0.3", hypotenuse: "0.5" } },
    thirds: { ...TRIANGLE, parameters: { leg: 1 / 3, hypotenuse: 2 / 3 } },
    point: { ...MIRROR, parameters: { point_x: 1.1, point_y: -0.3, mirror_axis: "x" } },
    fine: { ...MIRROR, parameters: { point_x: 0.07, point_y: 2.345, mirror_axis: "y" } },
  });
  const hypotenuse = { close: 2.6, small: 1.3, text: 0.5, thirds: 0.666667 };
  for (const [id, each] of Object.entries(result)) {
    assert.equal(each.error, undefined, `${id}: ${each.path} ${each.message}`);
    assert.deepEqual([each.calls, each.records], [3, []], id);
    const sliders = id in hypotenuse ? 1 : 2;
    // Bound, not listed and left still: each slider has a step, and the picture follows each of them.
    assert.equal(each.variables.length, sliders, id);
    for (const variable of each.variables) assert.ok(variable.step > 0 && variable.min < variable.initial + 1e-9 && variable.initial < variable.max + 1e-9, `${id}: ${JSON.stringify(variable)}`);
    assert.ok(each.played.length >= 15, `${id}: ${each.played.length} stops`);
    assert.equal(new Set(each.played.map(({ points }) => JSON.stringify(points))).size, each.played.length, `${id}: every stop draws its own picture`);
    for (const { stop, points } of each.played) {
      if (id in hypotenuse) {
        const [, foot, top] = points;
        assert.ok(Math.abs(foot[0] - stop[0]) < 1e-9 && Math.abs(Math.hypot(foot[0] - top[0], foot[1] - top[1]) - hypotenuse[id]) < 1e-6, `${id} at ${stop[0]}`);
      } else {
        const [point, image] = points;
        assert.ok(Math.abs(point[0] - stop[0]) < 1e-9 && Math.abs(point[1] - stop[1]) < 1e-9, `${id} at ${stop}`);
        assert.ok(id === "point" ? Math.abs(image[0] - stop[0]) < 1e-9 && Math.abs(image[1] + stop[1]) < 1e-9 : Math.abs(image[0] + stop[0]) < 1e-9 && Math.abs(image[1] - stop[1]) < 1e-9, `${id} at ${stop}`);
      }
    }
    // The start is one of the stops.
    assert.ok(each.played.some(({ stop }) => stop.every((value, index) => Math.abs(value - each.variables[index].initial) < 1e-9)), `${id}: the start is a stop`);
  }
});

test("the leg's slider starts on the leg as passed, stops on round values and stays inside the triangle", () => {
  const slider = (leg, hypotenuse) => { const [made] = wire("right_triangle_leg", { leg, hypotenuse }).added_numbers; return [made.min, made.max, made.student_control.step]; };
  assert.deepEqual(slider(3, 5), [1, 4.7, 0.1]);
  assert.deepEqual(slider(6, 10), [2, 9.5, 0.5]);
  assert.deepEqual(slider(5, 13), [3, 12, 0.5]);
  assert.deepEqual(slider(2.4, 2.6), [0.6, 2.4, 0.1]);
  // A leg outside the usual share of the hypotenuse is still the start, and the range reaches it.
  assert.deepEqual(slider(4.9, 5), [1, 4.9, 0.1]);
  assert.deepEqual(slider(0.2, 5), [0.2, 4.7, 0.1]);
  // The slider comes after the numbers the lesson holds, and is never one of them: a planned number with the very
  // same label, start and range stays its own.
  const first = wire("right_triangle_leg", { leg: 3, hypotenuse: 5 }, [planned(3, 1, 4, "planned")]);
  assert.deepEqual([first.numbers, first.added_numbers.length], [[2], 1]);
  const same = wire("right_triangle_leg", { leg: 3, hypotenuse: 5 }, [{ ...first.added_numbers[0] }]);
  assert.deepEqual([same.numbers, same.added_numbers.length], [[2], 1]);
  // A name or unit a lesson number cannot carry is left for the default name, and no unit.
  const long = wire("right_triangle_leg", { leg: 3, hypotenuse: 5, leg_name: "名".repeat(81), length_unit: "🧮".repeat(9) }).added_numbers[0];
  assert.deepEqual([long.label, long.unit], ["CA", undefined]);
  // A lesson already holding all the numbers it can: the triangle is drawn still, and that is recorded.
  const full = wire("right_triangle_leg", { leg: 3, hypotenuse: 5 }, Array.from({ length: 16 }, (_, index) => planned(index, 0, 20, `n${index}`)));
  assert.deepEqual([full.numbers, full.added_numbers, full.records.map((record) => record.reason)], [[], undefined, ["component_input_without_slider"]]);
  // Inputs that make no triangle make no slider; the compiler says why (below).
  assert.deepEqual(wire("right_triangle_leg", { leg: 6, hypotenuse: 5 }).numbers, []);
});

test("the right triangle with no slider is the same triangle drawn still; what cannot be a triangle is refused with the fact", () => {
  const result = compile({
    still: TRIANGLE,
    notOurs: { ...TRIANGLE, numbers: [planned(4, 1, 10, "another number")], listed: [1] },
    small: { ...TRIANGLE, parameters: { leg: 0.0003, hypotenuse: 0.0005 } },
    longUnit: { ...TRIANGLE, parameters: { leg: 3, hypotenuse: 5, length_unit: "nautical mile (nmi)" } },
    long: { ...TRIANGLE, parameters: { leg: 6, hypotenuse: 5 } },
    equal: { ...TRIANGLE, parameters: { leg: 5, hypotenuse: 5 } },
    noLeg: { ...TRIANGLE, parameters: { hypotenuse: 5 } },
    noHypotenuse: { ...TRIANGLE, parameters: { leg: 3 } },
    zero: { ...TRIANGLE, parameters: { leg: 3, hypotenuse: 0 } },
    point: { ...TRIANGLE, parameters: { leg: 3, hypotenuse: 5, points: [{ name: "B", x: "0", y: "4" }] } },
  });
  for (const id of ["still", "notOurs", "longUnit"]) {
    assert.equal(result[id].error, undefined, `${id}: ${result[id].path} ${result[id].message}`);
    assert.deepEqual(result[id].content.points.map((point) => [point.x, point.y]), [[0, 0], [3, 0], [0, 4]], id);
    assert.equal((result[id].content.bindings ?? []).length, 0, id);
  }
  // A unit too long for the player to write is left off, not refused.
  assert.equal(result.longUnit.content.length_unit, undefined);
  assert.match(result.small.message, /between 0\.001 and 1000000/u);
  assert.match(result.long.message, /the leg \(6\) must be shorter than the hypotenuse \(5\)/u);
  assert.match(result.equal.message, /the leg \(5\) must be shorter than the hypotenuse \(5\)/u);
  assert.match(result.noLeg.message, /leg as a positive number/u);
  assert.match(result.noHypotenuse.message, /hypotenuse as a positive number/u);
  assert.match(result.zero.message, /hypotenuse as a positive number/u);
  assert.equal(result.point.error, "LESSON_PLAN_CAPABILITY_PARAMETER");
});

test("the mirror image: whatever numbers the lesson planned, at every stop of both sliders the image is the point's mirror in the named axis, and both stay in the picture", () => {
  const inX = { ...MIRROR, parameters: { point_x: 2.5, point_y: -1.5, mirror_axis: "x" } };
  const result = generate({
    y: MIRROR,
    x: inX,
    twoXs: { ...MIRROR, planned: [planned(-3, -5, 5, "点A横坐标"), planned(3, -5, 5, "点B横坐标")], listed: [1, 2] },
    absolute: { ...MIRROR, planned: [planned(3, 1, 6, "横坐标绝对值")], listed: [1] },
    later: { ...MIRROR, where: 2 },
  });
  for (const [id, each] of Object.entries(result)) {
    assert.equal(each.error, undefined, `${id}: ${each.path} ${each.message}`);
    assert.equal(each.calls, 3, id);
    assert.deepEqual(each.records.filter((reason) => !/planned_number_unused/u.test(reason)), [], id);
    const axis = id === "x" ? "x" : "y";
    assert.deepEqual(each.variables, id === "x"
      ? [{ label: "P: x", initial: 2.5, min: -6, max: 6, step: 0.5 }, { label: "P: y", initial: -1.5, min: -5, max: 5, step: 0.5 }]
      : [{ label: "B: x", initial: 3, min: -6, max: 6, step: 1 }, { label: "B: y", initial: 2, min: -5, max: 5, step: 1 }], id);
    assert.equal(each.played.length, id === "x" ? 25 * 21 : 13 * 11, id);
    // It starts as the question gives it.
    assert.deepEqual(each.content.points.map((point) => [point.x, point.y]), id === "x" ? [[2.5, -1.5], [2.5, 1.5]] : [[3, 2], [-3, 2]], id);
    for (const { stop, points: [point, image], axes } of each.played) {
      assert.deepEqual(point, stop, `${id} at ${stop}`);
      // "+ 0": a mirrored 0 is 0, not −0.
      assert.deepEqual(image.map((value) => value + 0), axis === "y" ? [-stop[0] + 0, stop[1]] : [stop[0], -stop[1] + 0], `${id} at ${stop}`);
      for (const [px, py] of [point, image]) assert.ok(px > axes.x.min && px < axes.x.max && py > axes.y.min && py < axes.y.max, `${id} at ${stop}: inside the plane`);
    }
  }
  assert.deepEqual(result.y.content.points.map((point) => [point.label, point.show_coordinates]), [["B", true], ["A", true]]);
  assert.deepEqual(result.x.content.points.map((point) => point.label), ["P", "P′"]);
  assert.deepEqual(result.y.content.segments.map((segment) => segment.show_length === true), [false]);
  // The plane runs the same way both sides of each axis, one past the sliders' reach.
  assert.deepEqual([result.y.content.axes.x.min, result.y.content.axes.x.max, result.y.content.axes.y.min, result.y.content.axes.y.max], [-7, 7, -6, 6]);
});

test("the mirror image with no sliders is the same picture drawn still; a missing axis or coordinate is refused with the fact", () => {
  const result = compile({
    still: MIRROR,
    notOurs: { ...MIRROR, numbers: [planned(-3, -5, 5, "A"), planned(3, -5, 5, "B")], listed: [1, 2] },
    axis: { ...MIRROR, parameters: { point_x: 3, point_y: 2 } },
    other: { ...MIRROR, parameters: { point_x: 3, point_y: 2, mirror_axis: "y=x" } },
    noY: { ...MIRROR, parameters: { point_x: 3, mirror_axis: "y" } },
    far: { ...MIRROR, parameters: { point_x: 3e21, point_y: 2, mirror_axis: "y" } },
  });
  for (const id of ["still", "notOurs"]) {
    assert.equal(result[id].error, undefined, `${id}: ${result[id].path} ${result[id].message}`);
    assert.deepEqual(result[id].content.points.map((point) => [point.x, point.y]), [[3, 2], [-3, 2]], id);
    assert.equal((result[id].content.bindings ?? []).length, 0, id);
  }
  assert.match(result.axis.message, /mirror_axis as x or y/u);
  assert.match(result.other.message, /mirror_axis as x or y/u);
  assert.match(result.noY.message, /point_y as a number/u);
  assert.match(result.far.message, /between -1000000 and 1000000/u);
  // Two sliders or none: a lesson with room for only one more number draws the picture still.
  const full = wire("point_mirror_in_axis", MIRROR.parameters, Array.from({ length: 15 }, (_, index) => planned(index, 0, 20, `n${index}`)));
  assert.deepEqual([full.numbers, full.added_numbers, full.records.map((record) => record.reason)], [[], undefined, ["component_input_without_slider"]]);
});

// Lessons with more than one picture, animations, and replies that are refused and repaired: each case names what each
// section draws, the animations written, and (`firstTry`) text replaced in section 2's first reply.
const lessons = (cases) => withTrials(`
  const api = await import(${here("../lesson-plan.js")});
  const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
  const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
  const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
  const out = {};
  for (const [id, example] of ${JSON.stringify(Object.entries(cases))}) {
    const plan = structuredClone(retiredCubeCourse);
    delete plan.numbers;
    const [one, two, three] = plan.sections;
    const look = { action: "focus", references: [{ source: "reusable", section: 1, item: 1 }], intent: "look", timing: "after_speech" };
    const note = { action: "create", kind: "note", role: "explanation", content: { title: "t", items: ["a"] }, placement: { relation: "new_region" }, reusable_item: 1 };
    const draw = (contents, first) => contents.map((content, index) => ({ action: "create", kind: "visual", role: "diagram", content, reusable_item: index + 1,
      placement: index ? { relation: "below", reference: { source: "local_board_item", moment: 1, item: index }, gap: "normal" }
        : first ? { relation: "new_region" } : { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" } }));
    const items = (contents) => contents.map((content) => ({ kind: "board_item", board_kind: "visual", capability: content.capability }));
    two.moments = two.moments.slice(0, 1); three.moments = three.moments.slice(0, 1);
    delete two.student_activities; delete three.student_activities;
    if (example.first) { one.reusable_items = items(example.first); one.moments[0].actions = draw(example.first, true); }
    else { one.reusable_items = [{ kind: "board_item", board_kind: "note" }]; one.moments[0].actions = [note]; }
    if (example.second) { two.reusable_items = items(example.second); two.moments[0].actions = draw(example.second, false); } else two.moments[0].actions = [look];
    three.moments[0].actions = [look];
    try {
      const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
      const outline = stagedOutline(plan, drafts);
      for (const { section, number, end_value } of example.animations ?? []) drafts[section - 1].moments[0].animations = [{ number, end_value, easing: "linear", duration_intent: "normal", timing: "during_speech" }];
      let calls = 0, tries = 0;
      const records = [], prefixes = [];
      const generated = await api.generateLessonPlanWithModel(async (request) => {
        calls += 1;
        if (calls > 5) throw new Error("unexpected extra model request");
        if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
        let text = JSON.stringify(drafts[request.section - 1]);
        if (request.section === 2 && example.firstTry && (tries += 1) === 1) for (const [from, to] of example.firstTry) text = text.replace(from, to);
        return text;
      }, { turn_id: "implementation", learner_request: "q", language: "zh-CN" },
        { max_attempts_per_part: 2, on_program_adjustment: (adjustment) => records.push(adjustment.reason),
          on_playable_prefix: (event) => prefixes.push(event.compiled.lesson.lesson.variables ?? []) });
      const pictures = generated.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.kind === "geometry")
        .map((action) => [...new Set((action.content.bindings ?? []).map((binding) => binding.expression.match(/number_\\d+/u)[0]))].sort());
      const variables = (generated.lesson.lesson.variables ?? []).map((variable) => [variable.label, variable.initial, variable.min, variable.max, variable.control?.step ?? null]);
      const moves = (JSON.stringify(generated.lesson).match(/"variable":"number_\\d+","value":[-\\d.]+/gu) ?? []);
      // Once a part is out, every number in it keeps its definition in each later part.
      let changed = 0;
      for (const [index, earlier] of prefixes.entries()) for (const variable of earlier) for (const later of prefixes.slice(index + 1)) {
        if (JSON.stringify(later.find((each) => each.as === variable.as)) !== JSON.stringify(variable)) changed += 1;
      }
      out[id] = { variables, pictures, moves, calls, records: [...new Set(records)], parts: prefixes.length, changed };
    } catch (error) {
      out[id] = { error: error.code ?? "error", path: error.path, message: error.message };
    }
  }
  console.log(JSON.stringify(out));
`);

const ARC = { capability: "circle_and_arc", parameters: { radius: 1, angle: 1 } };
const LEG = ["CA", 3, 1, 4.7, 0.1], X = ["B: x", 3, -6, 6, 1], Y = ["B: y", 2, -5, 5, 1];

test("the program's slider belongs to the picture that made it: another picture, an animation or a task written in the same reply cannot take it", () => {
  const result = lessons({
    triangleThenArc: { first: [TRIANGLE, ARC] },
    arcThenTriangle: { first: [ARC, TRIANGLE] },
    animatedMirror: { first: [MIRROR], animations: [{ section: 1, number: 1, end_value: 20 }] },
    animatedTriangle: { first: [TRIANGLE], animations: [{ section: 1, number: 1, end_value: 5 }] },
    later: { first: [TRIANGLE], animations: [{ section: 2, number: 1, end_value: 4 }] },
  });
  for (const [id, each] of Object.entries(result)) {
    assert.equal(each.error, undefined, `${id}: ${each.path} ${each.message}`);
    assert.deepEqual([each.calls, each.parts, each.changed], [3, 3, 0], id);
  }
  // An arc with no number list stays still wherever it is written: it does not take the triangle's slider.
  assert.deepEqual(result.triangleThenArc.pictures, [["number_01"], []]);
  assert.deepEqual(result.arcThenTriangle.pictures, [[], ["number_01"]]);
  // The reply was not shown the number, so its "number 1" is not this slider: the slider keeps its range and stops.
  assert.deepEqual([result.animatedMirror.variables, result.animatedMirror.moves, result.animatedMirror.records], [[X, Y], [], ["animation_number_not_shown"]]);
  assert.deepEqual([result.animatedTriangle.variables, result.animatedTriangle.moves, result.animatedTriangle.records], [[LEG], [], ["animation_number_not_shown"]]);
  // A later section is shown the slider and may move it.
  assert.deepEqual([result.later.variables, result.later.moves, result.later.records], [[LEG], ['"variable":"number_01","value":4'], []]);
});

test("a section read again starts without the sliders its first reading made: a refused reply leaves no number behind", () => {
  const result = lessons({
    // Refused as it is read (a second moment that is no moment), after the triangle's slider was made for leg 4.
    refusedInReading: { second: [TRIANGLE], firstTry: [['"leg":3', '"leg":4'], ['"moments":[', '"moments":["not a moment",']] },
    // Read whole, the mirror's two sliders made for x = -2, then the compiler refuses the triangle (leg 6 of 5).
    refusedByCompiler: { second: [MIRROR, TRIANGLE], firstTry: [['"leg":3', '"leg":6'], ['"point_x":3', '"point_x":-2']] },
  });
  for (const [id, each] of Object.entries(result)) {
    assert.equal(each.error, undefined, `${id}: ${each.path} ${each.message}`);
    // One refusal, one more model call; the numbers are the repair's only.
    assert.deepEqual([each.calls, each.changed, each.records], [4, 0, []], id);
  }
  assert.deepEqual([result.refusedInReading.variables, result.refusedInReading.pictures], [[LEG], [["number_01"]]]);
  assert.deepEqual([result.refusedByCompiler.variables, result.refusedByCompiler.pictures], [[X, Y, LEG], [["number_01", "number_02"], ["number_03"]]]);
});
