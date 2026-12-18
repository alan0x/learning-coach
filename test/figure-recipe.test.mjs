// The figure (OLL decision 0030; Learn docs/INSTRUMENT_PLAN.md phase 1). Offered by default since 2026-12-03 (the
// owner's approval, step 1.6); a trial before that. The model
// writes the figure as typed values in `parameters.figure`: points, segments, rays, lines, polygons, circles, arcs and
// angle marks; OLL's figure builder draws it and the player computes every length and angle shown. The eight example
// questions of the scope note (Learn docs/instrument-plan/figure-scope.md) are written here as the model would write
// them, and each compiles through the real path into a lesson OLL validates.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);

/** Runs a script as the trial ran it. The figure is in the catalog since 2026-12-03, so naming it changes nothing. */
function withTrial(script) {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: "figure" },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  }));
}

test("the figure is offered by default since 2026-12-03 (owner), in the catalog where its runs offered it, before the two components built on it, installed by the math plugin", () => {
  assert.equal(api.TRIAL_RECIPES.includes("figure"), false);
  assert.equal(api.RECIPE_CATALOG_ORDER.at(-3), "figure"); // the two components built on it follow it since 2026-12-04
  assert.ok(api.OFFERED_RECIPES.includes("figure"));
  assert.ok(api.LESSON_PLAN_CAPABILITY_NAMES.includes("figure"));
  assert.equal(api.RECIPE_PLUGIN.figure, "math");
  assert.equal(api.SCHEMA_PROPERTY_ORDER.at(-12), "figure");
});

const step = (max) => ({ initial: 0, min: 0, max, label: "step" });

// The scope note's eight examples, as the model writes them: values as text, lesson numbers as n1, n2.
const EXAMPLES = {
  "fig-1-map-walk": {
    language: "en-US", numbers: [step(2)],
    figure: {
      frame: "coordinates", x: { min: "0", max: "8" }, y: { min: "0", max: "6" }, unit: "blocks",
      points: [{ name: "School", x: "2", y: "5" }, { name: "Pool", x: "7", y: "1" }, { name: "corner", x: "7", y: "5", label: "", appears: { number: "n1", from: "1" } }],
      segments: [
        { from: "School", to: "corner", show_length: true, appears: { number: "n1", from: "1" } },
        { from: "corner", to: "Pool", show_length: true, appears: { number: "n1", from: "2" } },
      ],
    },
  },
  "fig-2-reflect-points": {
    language: "zh-CN", numbers: [{ initial: -3, min: -4, max: -1, label: "P 的横坐标" }, { initial: 2, min: -3, max: 3, label: "P 的纵坐标" }],
    figure: {
      frame: "coordinates", x: { min: "-5", max: "5" }, y: { min: "-4", max: "4" },
      points: [
        { name: "O", x: "0", y: "0", hidden: true }, { name: "up", x: "0", y: "1", hidden: true },
        { name: "P", x: "n1", y: "n2" }, { name: "P′", image_of: "P", move: "reflect", by: ["O", "up"] },
      ],
      segments: [{ from: "P", to: "P′", dashed: true, show_length: true }],
    },
  },
  "fig-3-ladder": {
    language: "zh-CN", numbers: [],
    figure: {
      frame: "plain", unit: "米",
      points: [{ name: "C", x: "0", y: "0" }, { name: "A", x: "0", y: "4" }, { name: "B", x: "3", y: "0" }],
      segments: [{ from: "C", to: "A", label: "?" }, { from: "C", to: "B", show_length: true }, { from: "A", to: "B", show_length: true }],
      angles: [{ at: "C", from: "B", to: "A", show: "mark" }],
    },
  },
  "fig-4-straight-angle": {
    language: "en-US", numbers: [{ initial: 65, min: 10, max: 170, label: "angle BOC" }],
    figure: {
      frame: "plain",
      points: [{ name: "O", x: "0", y: "0" }, { name: "A", x: "-3", y: "0" }, { name: "B", x: "3", y: "0" }, { name: "C", from: "O", distance: "3", angle: "n1" }],
      segments: [{ from: "A", to: "B", kind: "line" }, { from: "O", to: "C", kind: "ray" }],
      angles: [{ at: "O", from: "B", to: "C", show: "size" }, { at: "O", from: "C", to: "A", show: "size" }],
    },
  },
  "fig-5-parallel-lines": {
    language: "zh-CN", numbers: [{ initial: 70, min: 35, max: 145, label: "截线的角度", unit: "度" }],
    figure: {
      frame: "plain",
      points: [
        { name: "P", x: "0", y: "0" }, { name: "a1", x: "-4", y: "0", hidden: true }, { name: "a2", x: "4", y: "0", hidden: true },
        { name: "b1", x: "-4", y: "2.5", hidden: true }, { name: "b2", x: "4", y: "2.5", hidden: true },
        { name: "Q", from: "P", distance: "2.5/sin(n1*pi/180)", angle: "n1" },
        { name: "T", from: "P", distance: "2.5/sin(n1*pi/180)+1.5", angle: "n1", hidden: true },
      ],
      segments: [{ from: "a1", to: "a2", kind: "line" }, { from: "b1", to: "b2", kind: "line" }, { from: "P", to: "Q", kind: "line" }],
      angles: [
        { at: "P", from: "a2", to: "Q", show: "size", label: "∠1" },
        { at: "Q", from: "b2", to: "T", show: "size", label: "∠2" },
        { at: "Q", from: "b1", to: "P", show: "size", label: "∠3" },
      ],
    },
  },
  "fig-6-rotate-triangle": {
    language: "en-US", numbers: [{ initial: 0, min: 0, max: 90, label: "turn" }],
    figure: {
      frame: "coordinates", x: { min: "-4", max: "5" }, y: { min: "-1", max: "5" },
      points: [
        { name: "O", x: "0", y: "0" }, { name: "A", x: "1", y: "1" }, { name: "B", x: "4", y: "1" }, { name: "C", x: "1", y: "3" },
        { name: "A′", image_of: "A", move: "turn", by: ["n1", "O"] },
        { name: "B′", image_of: "B", move: "turn", by: ["n1", "O"] },
        { name: "C′", image_of: "C", move: "turn", by: ["n1", "O"] },
      ],
      polygons: [{ corners: ["A", "B", "C"] }, { corners: ["A′", "B′", "C′"] }],
    },
  },
  "fig-7-perpendicular-bisector": {
    language: "zh-CN", numbers: [step(4)],
    figure: {
      frame: "plain", unit: "厘米",
      points: [
        { name: "A", x: "-3", y: "0" }, { name: "B", x: "3", y: "0" },
        { name: "P", x: "0", y: "sqrt(7)", appears: { number: "n1", from: "2" } },
        { name: "Q", x: "0", y: "-sqrt(7)", appears: { number: "n1", from: "2" } },
        { name: "M", x: "0", y: "0", appears: { number: "n1", from: "3" } },
      ],
      segments: [
        { from: "A", to: "B" },
        { from: "P", to: "Q", kind: "line", appears: { number: "n1", from: "3" } },
        { from: "A", to: "P", dashed: true, show_length: true, appears: { number: "n1", from: "4" } },
        { from: "B", to: "P", dashed: true, show_length: true, appears: { number: "n1", from: "4" } },
      ],
      arcs: [
        { center: "A", radius: "4", from: "-50", to: "50", appears: { number: "n1", from: "1" } },
        { center: "B", radius: "4", from: "130", to: "230", appears: { number: "n1", from: "2" } },
      ],
      angles: [{ at: "M", from: "B", to: "P", show: "mark", appears: { number: "n1", from: "4" } }],
    },
  },
  "fig-8-inscribed-angle": {
    language: "en-US", numbers: [{ initial: 90, min: 40, max: 140, label: "where P is" }],
    figure: {
      frame: "plain",
      points: [
        { name: "O", x: "0", y: "0" }, { name: "A", from: "O", distance: "3", angle: "210" },
        { name: "B", from: "O", distance: "3", angle: "330" }, { name: "P", from: "O", distance: "3", angle: "n1" },
      ],
      circles: [{ center: "O", radius: "3" }],
      segments: [{ from: "O", to: "A" }, { from: "O", to: "B" }, { from: "P", to: "A" }, { from: "P", to: "B" }],
      angles: [{ at: "O", from: "A", to: "B", show: "size" }, { at: "P", from: "A", to: "B", show: "size" }],
    },
  },
};

// A plan with one figure visual on the first section; its numbers are the lesson's, as a lowered reply carries them.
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
      const compiled = api.compileAndValidateLessonPlan(plan, { language: example.language });
      const write = compiled.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).find((action) => action.kind === "geometry");
      out[id] = { content: write.content, variables: compiled.lesson.lesson.variables ?? [], numbers };
    } catch (error) {
      out[id] = { error: error.code, path: error.path, message: error.message };
    }
  }
  console.log(JSON.stringify(out));
`;

test("each of the scope note's eight figures, written as the model writes it, compiles into a lesson OLL validates", () => {
  const result = withTrial(compileScript(Object.entries(EXAMPLES)));
  for (const id of Object.keys(EXAMPLES)) assert.equal(result[id].error, undefined, `${id}: ${result[id].path} ${result[id].message}`);

  // 1: a numbered plane; the walk's legs appear by step and show their lengths, computed by the player.
  const walk = result["fig-1-map-walk"].content;
  assert.equal(walk.frame, undefined);
  assert.deepEqual(walk.segments.map((segment) => [segment.show_length, segment.appears_from?.value]), [[true, 1], [true, 2]]);
  assert.equal(walk.length_unit, "blocks");
  assert.deepEqual(result["fig-1-map-walk"].numbers, [1]);

  // 2: P moves by two sliders; its mirror image follows as formulas in the lesson's variables.
  const mirror = result["fig-2-reflect-points"].content;
  assert.ok(mirror.bindings.some((binding) => /number_01/u.test(binding.expression)));
  assert.ok(mirror.bindings.some((binding) => /number_02/u.test(binding.expression)));

  // 3: a plain page, a right-angle mark, the asked side labelled "?", no binding.
  const ladder = result["fig-3-ladder"].content;
  assert.equal(ladder.frame, "plain");
  assert.equal(ladder.bindings, undefined);
  assert.deepEqual(ladder.angle_marks.map((mark) => mark.show), ["mark"]);
  assert.equal(ladder.segments[0].label, "?");

  // 4: the line and the ray reach the frame's edge; C turns by drag, so its number is in degrees.
  const straight = result["fig-4-straight-angle"];
  assert.deepEqual(straight.content.segments.map((segment) => segment.extend), ["line", "ray"]);
  assert.equal(straight.variables.find((variable) => variable.as === "number_01").unit, "°");

  // 5: a number already declared in degrees keeps its unit.
  assert.equal(result["fig-5-parallel-lines"].variables.find((variable) => variable.as === "number_01").unit, "度");

  // 6: the quarter turn: three image points follow one number.
  assert.deepEqual(result["fig-6-rotate-triangle"].numbers, [1]);
  assert.equal(result["fig-6-rotate-triangle"].content.polygons.length, 2);

  // 7: the construction appears in four steps; the arcs take degrees, written out in radians by the builder.
  const bisector = result["fig-7-perpendicular-bisector"].content;
  assert.deepEqual(bisector.arcs.map((arc) => arc.appears_from.value), [1, 2]);
  assert.ok(Math.abs(bisector.arcs[0].start_angle + 50 * Math.PI / 180) < 1e-9 && Math.abs(bisector.arcs[0].end_angle - 50 * Math.PI / 180) < 1e-9);

  // 8: P turns round the far side by drag; both angle sizes are the player's.
  const inscribed = result["fig-8-inscribed-angle"];
  assert.equal(inscribed.variables.find((variable) => variable.as === "number_01").unit, "°");
  assert.deepEqual(inscribed.content.angle_marks.map((mark) => mark.show), ["size", "size"]);
});

test("a figure that cannot be drawn as written is refused with its reason, never repaired", () => {
  const base = EXAMPLES["fig-4-straight-angle"];
  const variants = {
    // n2 is not one of the lesson's numbers.
    "unknown-number": { ...base, figure: { ...base.figure, points: [...base.figure.points.slice(0, 3), { name: "C", from: "O", distance: "3", angle: "n2" }] } },
    // A point given two ways.
    "two-ways": { ...base, figure: { ...base.figure, points: [...base.figure.points.slice(0, 3), { name: "C", x: "1", y: "1", from: "O", distance: "3", angle: "n1" }] } },
    // A segment to a point never written.
    "unknown-point": { ...base, figure: { ...base.figure, segments: [{ from: "A", to: "Z" }] } },
    // An angle number the lesson declared in radians.
    "radians": { ...base, numbers: [{ initial: 1, min: 0.2, max: 3, label: "angle", unit: "rad" }] },
    // No frame.
    "no-frame": { ...base, figure: { ...base.figure, frame: undefined } },
  };
  const result = withTrial(compileScript(Object.entries(variants)));
  assert.equal(result["unknown-number"].error, "LESSON_PLAN_NUMBER_REFERENCE");
  for (const id of ["two-ways", "unknown-point", "radians", "no-frame"]) assert.equal(result[id].error, "LESSON_PLAN_CAPABILITY_PARAMETER", `${id}: ${result[id].message}`);
  assert.match(result.radians.message, /degrees/u);
  assert.match(result["unknown-point"].message, /'Z'/u);
});

test("the provider schema: a request offering the figure carries its one object; values are text, never decimals", () => {
  const schema = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(api.RECIPE_SCHEMA_PROPERTIES.figure));
  `);
  assert.deepEqual(Object.keys(schema), ["figure"]);
  assert.deepEqual(schema.figure.required, ["frame", "points"]);
  // Every part the guidance lets the model mark with "?" has a label (review of #226).
  for (const part of ["points", "segments", "polygons", "circles", "arcs", "angles"]) assert.ok(schema.figure.properties[part].items.properties.label, part);
  assert.equal(JSON.stringify(schema).includes("\"type\":\"number\""), false, "no number field: each would become a decimal's mantissa and scale");
});

test("a stubbed generation run: the model's figure is lowered, reads its lesson number from its formula and reaches the lesson", () => {
  const straight = EXAMPLES["fig-4-straight-angle"];
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    // A known two-section course with its visual swapped for the figure and its one number made the angle (no unit).
    const plan = structuredClone(retiredCubeCourse);
    plan.numbers = [${JSON.stringify(straight.numbers[0])}];
    for (const section of plan.sections) {
      for (const moment of section.moments) moment.actions = moment.actions.filter((action) => action.action !== "animate");
      if (section.student_activities) section.student_activities = section.student_activities.filter((activity) => activity.kind !== "number_target" && activity.kind !== "scene3d_view");
      if (!section.student_activities?.length) delete section.student_activities;
      for (const item of section.reusable_items ?? []) if (item.capability === "cube_with_section") item.capability = "figure";
      for (const moment of section.moments) for (const action of moment.actions) {
        if (action.content?.capability === "cube_with_section") action.content = { capability: "figure", parameters: { figure: ${JSON.stringify(straight.figure)} } };
      }
    }
    const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
    const outline = stagedOutline(plan, drafts);
    drafts[0].course_visual_creates.visual_1.content = { parameters: { title: "Angles on a straight line", figure: ${JSON.stringify(straight.figure)} } };
    let calls = 0;
    const generated = await api.generateLessonPlanWithModel(async (request) => {
      calls += 1;
      if (calls > 6) throw new Error("unexpected extra model request");
      if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
      return JSON.stringify(drafts[request.section - 1]);
    }, { turn_id: "figure-stub", learner_request: "Two angles make a straight line. One is 65 degrees. What is the other?", language: "en-US" }, { max_attempts_per_part: 1 });
    const write = generated.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).find((action) => action.kind === "geometry");
    console.log(JSON.stringify({ content: write.content, variables: generated.lesson.lesson.variables ?? [], plugins: generated.plugins }));
  `);
  assert.equal(result.content.title, "Angles on a straight line");
  assert.deepEqual(result.content.segments.map((segment) => segment.extend), ["line", "ray"]);
  assert.deepEqual(result.content.angle_marks.map((mark) => mark.show), ["size", "size"]);
  const angle = result.variables.find((variable) => variable.as === "number_01");
  assert.deepEqual([angle.initial, angle.min, angle.max, angle.unit], [65, 10, 170, "°"]);
  assert.deepEqual(result.plugins, { math: "0.27.0", shared: "0.4.0" });
});

test("review of #226: the model's own formula length, empty fields left out, its own words in a refusal, the right section", () => {
  const base = EXAMPLES["fig-4-straight-angle"];
  const three = [{ initial: 80, min: 60, max: 100, label: "a" }, { initial: 90, min: 70, max: 110, label: "b" }, { initial: 100, min: 80, max: 120, label: "c" }];
  const variants = {
    // 12 characters as written; 33 once n1, n2, n3 are the lesson's variables. The limit is the model's text.
    "fourth-angle": { ...base, numbers: three, figure: { ...base.figure, points: [...base.figure.points.slice(0, 3), { name: "C", from: "O", distance: "3", angle: "360-n1-n2-n3" }] } },
    // Unused position fields written empty or null are fields left out.
    "empty-fields": { ...base, figure: { ...base.figure, x: null, points: [...base.figure.points.slice(0, 3), { name: "C", from: "O", distance: "3", angle: "n1", x: "", y: "", image_of: null }] } },
    // A slide's bad formula is named by the model's field, by[0].
    "bad-slide": { ...base, figure: { ...base.figure, points: [...base.figure.points, { name: "D", image_of: "C", move: "slide", by: ["n1+", "0"] }] } },
    // A grid needs its ranges.
    "grid-no-range": { ...base, figure: { ...base.figure, frame: "grid" } },
  };
  const result = withTrial(compileScript(Object.entries(variants)));
  assert.equal(result["fourth-angle"].error, undefined, result["fourth-angle"].message);
  assert.ok(result["fourth-angle"].content.bindings.some((binding) => binding.expression.includes("number_03")));
  assert.equal(result["fourth-angle"].content.bindings.some((binding) => /\bn\d\b/u.test(binding.expression)), false);
  assert.equal(result["empty-fields"].error, undefined, result["empty-fields"].message);
  assert.equal(result["bad-slide"].error, "LESSON_PLAN_CAPABILITY_PARAMETER");
  assert.match(result["bad-slide"].message, /by\[0\]/u);
  assert.doesNotMatch(result["bad-slide"].message, /move\.|number_0/u);
  assert.match(result["grid-no-range"].message, /range/u);
  // The figure is created in the first section: a unit refusal names it, so a repair rewrites that section.
  const radians = withTrial(compileScript([["radians", { ...base, numbers: [{ initial: 1, min: 0.2, max: 3, label: "angle", unit: "rad" }] }]]));
  assert.match(radians.radians.path, /sections\[0\]/u);
});

test("paid run 1 (2026-12-01): a construction's step number, which only shows parts, is a number the learner can move", () => {
  // FIG-07 was lost: its practice asked the learner to move the step number to the last step, and the compiled-effect
  // check, which read only formulas, refused the task three times ("does not affect any compiled visual").
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { samplePlan } = await import(${here("./sample-plans.mjs")});
    const out = {};
    for (const [id, target, sliderStep] of [["in-range", 4, 1], ["no-part-at-the-end", 4, 1], ["hidden-only", 4, 1], ["unreachable-step", 3, 3]]) {
      const plan = samplePlan("process_diagram");
      const visual = plan.sections[0].moments[0].actions[0].content;
      visual.capability = "figure";
      const figure = ${JSON.stringify(EXAMPLES["fig-7-perpendicular-bisector"].figure)};
      // A figure whose parts all show from 1 on still changes as the number crosses 1; one whose step lies outside the
      // number's range does not change at all.
      if (id === "no-part-at-the-end") for (const part of [...figure.points, ...figure.segments, ...figure.arcs, ...figure.angles]) if (part.appears) part.appears.from = "9";
      // Review of #227: a step only on a hidden helper point shows nothing; a step the slider cannot land on (0 to 4
      // by 3 stops at 0 and 3) is never reached.
      if (id === "hidden-only") {
        for (const part of [...figure.points, ...figure.segments, ...figure.arcs, ...figure.angles]) delete part.appears;
        figure.points.push({ name: "H", x: "0", y: "1", hidden: true, appears: { number: "n1", from: "2" } });
      }
      if (id === "unreachable-step") {
        for (const part of [...figure.points, ...figure.segments, ...figure.arcs, ...figure.angles]) delete part.appears;
        figure.segments[0].appears = { number: "n1", from: "4" };
      }
      visual.parameters = { title: "construction", figure };
      visual.numbers = [1];
      plan.numbers = [{ initial: 0, min: 0, max: 4, label: "step", student_control: { kind: "slider", step: sliderStep } }];
      plan.sections[0].reusable_items[0].capability = "figure";
      plan.sections[0].student_activities = [{ kind: "number_target", prompt: "Move to the last step.", number_controls: [{ number: 1, controls: ["slider"] }], value: target, tolerance: 0.5, hints: ["Watch the figure."], hint_after_attempts: 2, success_message: "Done." }];
      try {
        const compiled = api.compileAndValidateLessonPlan(plan, { language: "en-US" });
        out[id] = { tasks: (compiled.lesson.lesson.tasks ?? []).length };
      } catch (error) {
        out[id] = { error: error.code, path: error.path, message: error.message };
      }
    }
    console.log(JSON.stringify(out));
  `);
  assert.equal(result["in-range"].error, undefined, result["in-range"].message);
  assert.equal(result["in-range"].tasks, 1);
  assert.equal(result["no-part-at-the-end"].error, "LESSON_PLAN_COMPILED_NO_EFFECT");
  assert.equal(result["hidden-only"].error, "LESSON_PLAN_COMPILED_NO_EFFECT");
  assert.equal(result["unreachable-step"].error, "LESSON_PLAN_COMPILED_NO_EFFECT");
});

// Amendment 1 (owner, 2026-12-01): paid run 1's construction, as the model would now write it. Section 1 draws the segment,
// the two compass arcs and their crossings, computed; section 2 adds what its proof names (AC, BC, AD, BD, the point O
// where AB and CD cross, the right angle there) to the same figure.
const CONSTRUCTION = {
  frame: "plain", unit: "cm",
  points: [
    { name: "A", x: "-3", y: "0" }, { name: "B", x: "3", y: "0" },
    { name: "C", crossing: "circles", of: ["A", "B"], radii: ["4.6", "4.6"], side: "left" },
    { name: "D", crossing: "circles", of: ["A", "B"], radii: ["4.6", "4.6"], side: "right" },
  ],
  arcs: [{ center: "A", through: ["C", "D"] }, { center: "B", through: ["C", "D"] }],
  segments: [{ from: "A", to: "B" }, { from: "C", to: "D", kind: "line" }],
};
const PROOF_PARTS = {
  segments: [{ from: "A", to: "C" }, { from: "B", to: "C" }, { from: "A", to: "D" }, { from: "B", to: "D" }],
  points: [{ name: "O", crossing: "lines", of: ["A", "B", "C", "D"], show_coordinates: true }],
  angles: [{ at: "O", from: "B", to: "C", show: "mark" }],
};

test("amendment 1: a later section is offered figure_additions for a figure planned up to it; the first request is not", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const outline = {
      version: "0.1", title: "t", goals: ["g"],
      course_visuals: [{ capability: "figure", create_section: 1, use_sections: [1, 2], relation: "primary", reusable_item: 1 }],
      sections: [
        { purpose: "p", allowed_capabilities: ["figure"], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "figure" }] },
        { purpose: "p", allowed_capabilities: [], reusable_items: [{ kind: "board_item", board_kind: "note" }] },
      ],
      close: { summary: "s", focus: [{ source: "reusable", section: 1, item: 1 }] },
    };
    const later = JSON.stringify(api.buildLessonPlanSectionDraftJsonSchema(outline, 2));
    const first = JSON.stringify(api.buildLessonPlanBootstrapJsonSchema(2, ["figure"]));
    console.log(JSON.stringify({ later: later.includes("figure_additions"), first: first.includes("figure_additions") }));
  `);
  assert.deepEqual(result, { later: true, first: false });
});

test("amendment 1: a stubbed run draws the construction with computed crossings, and section 2 adds the proof's parts to the same figure", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const plan = structuredClone(retiredCubeCourse);
    delete plan.numbers;
    for (const section of plan.sections) {
      for (const moment of section.moments) moment.actions = moment.actions.filter((action) => action.action !== "animate");
      if (section.student_activities) section.student_activities = section.student_activities.filter((activity) => activity.kind !== "number_target" && activity.kind !== "scene3d_view");
      if (!section.student_activities?.length) delete section.student_activities;
      for (const item of section.reusable_items ?? []) if (item.capability === "cube_with_section") item.capability = "figure";
      for (const moment of section.moments) for (const action of moment.actions) {
        if (action.content?.capability === "cube_with_section") action.content = { capability: "figure", parameters: { figure: ${JSON.stringify(CONSTRUCTION)} } };
      }
    }
    const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
    const outline = stagedOutline(plan, drafts);
    drafts[0].course_visual_creates.visual_1.content = { parameters: { title: "Perpendicular bisector", figure: ${JSON.stringify(CONSTRUCTION)} } };
    // The course's one visual (visual_1), now the figure; the outline names its visuals by feature, not by recipe.
    const figureVisual = 1;
    drafts[1].moments[0].figure_additions = [{ course_visual: figureVisual, ...${JSON.stringify(PROOF_PARTS)} }];
    let calls = 0;
    const generated = await api.generateLessonPlanWithModel(async (request) => {
      calls += 1;
      if (calls > 6) throw new Error("unexpected extra model request");
      if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
      return JSON.stringify(drafts[request.section - 1]);
    }, { turn_id: "figure-additions", learner_request: "How do you construct a perpendicular bisector with a compass?", language: "en-US" }, { max_attempts_per_part: 1 });
    const actions = generated.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions);
    const write = actions.find((action) => action.kind === "geometry");
    const revise = actions.find((action) => action.do === "revise" && action.target === write.as);
    console.log(JSON.stringify({ write: write.content, revise: revise?.content }));
  `);
  const { write, revise } = result;
  const height = Math.sqrt(4.6 * 4.6 - 9);
  const at = (content, label) => content.points.find((point) => point.label === label);
  // Section 1: the crossings are computed, and each arc spans both, so the arcs meet at C and D.
  assert.ok(Math.abs(at(write, "C").y - height) < 1e-9 && Math.abs(at(write, "D").y + height) < 1e-9);
  const covers = (arc, point) => {
    const center = write.points.find((each) => each.as === arc.center);
    const angle = Math.atan2(point.y - center.y, point.x - center.x);
    return [-1, 0, 1].some((turn) => arc.start_angle <= angle + turn * 2 * Math.PI && angle + turn * 2 * Math.PI <= arc.end_angle);
  };
  for (const arc of write.arcs) assert.ok(covers(arc, at(write, "C")) && covers(arc, at(write, "D")), JSON.stringify(arc));
  // Section 2: the same figure with the proof's parts added after the first, in the same frame.
  assert.ok(revise, "the figure is revised with the added parts");
  assert.equal(revise.segments.length, write.segments.length + 4);
  assert.equal(at(revise, "O").show_coordinates, true);
  assert.ok(Math.abs(at(revise, "O").x) < 1e-9 && Math.abs(at(revise, "O").y) < 1e-9);
  assert.deepEqual(revise.angle_marks.map((mark) => mark.show), ["mark"]);
  assert.deepEqual(revise.axes, write.axes);
  assert.deepEqual(revise.points.slice(0, write.points.length).map((point) => point.as), write.points.map((point) => point.as));
});

test("amendment 1, item 4: a slider the outline planned that the figure never uses is recorded, not lost unseen", () => {
  // Paid run 1's FIG-02: the outline planned n1 = A's x and n2 = B's x, the create listed them, and the figure wrote -3
  // and 3. The lesson then has no slider; now the run records it where the reply is read.
  const example = EXAMPLES["fig-2-reflect-points"];
  const fixed = { frame: "coordinates", x: { min: "-5", max: "5" }, y: { min: "-1", max: "4" },
    points: [{ name: "A", x: "-3", y: "2" }, { name: "B", x: "3", y: "2" }], segments: [{ from: "A", to: "B" }] };
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const plan = structuredClone(retiredCubeCourse);
    plan.numbers = ${JSON.stringify(example.numbers)};
    for (const section of plan.sections) {
      for (const moment of section.moments) moment.actions = moment.actions.filter((action) => action.action !== "animate");
      if (section.student_activities) section.student_activities = section.student_activities.filter((activity) => activity.kind !== "number_target" && activity.kind !== "scene3d_view");
      if (!section.student_activities?.length) delete section.student_activities;
      for (const item of section.reusable_items ?? []) if (item.capability === "cube_with_section") item.capability = "figure";
      for (const moment of section.moments) for (const action of moment.actions) {
        if (action.content?.capability === "cube_with_section") action.content = { capability: "figure", parameters: { figure: ${JSON.stringify(fixed)} } };
      }
    }
    const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
    const outline = stagedOutline(plan, drafts);
    drafts[0].course_visual_creates.visual_1.content = { parameters: { figure: ${JSON.stringify(fixed)} }, numbers: [1, 2] };
    let calls = 0;
    const recorded = [];
    await api.generateLessonPlanWithModel(async (request) => {
      calls += 1;
      if (calls > 6) throw new Error("unexpected extra model request");
      if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
      return JSON.stringify(drafts[request.section - 1]);
    }, { turn_id: "figure-unused", learner_request: "点 (-3, 2) 和点 (3, 2) 关于哪条坐标轴对称？", language: "zh-CN" },
      { max_attempts_per_part: 1, on_program_adjustment: (adjustment) => recorded.push(adjustment) });
    console.log(JSON.stringify(recorded.filter((adjustment) => adjustment.reason === "figure_numbers_unused")));
  `);
  assert.equal(result.length, 1, JSON.stringify(result));
  assert.match(result[0].detail, /n1, n2/u);
});

test("review of #228: an added part is refused by its own index, and an added angle's number is in degrees", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const run = (figure, parts, numbers) => {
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
        const compiled = api.compileAndValidateLessonPlan(plan, { language: "en-US" });
        return { variables: compiled.lesson.lesson.variables ?? [] };
      } catch (error) {
        return { error: error.code, path: error.path, message: error.message };
      }
    };
    const square = { frame: "plain", points: [{ name: "A", x: "0", y: "0" }, { name: "B", x: "2", y: "0" }, { name: "C", x: "2", y: "2" }, { name: "D", x: "0", y: "2" }], polygons: [{ corners: ["A", "B", "C", "D"] }] };
    const bad = run(square, { points: [{ name: "Q", crossing: "lines", of: ["A", "C", "B"] }] });
    const turned = { frame: "plain", points: [{ name: "O", x: "0", y: "0" }, { name: "P", x: "n1", y: "0" }], segments: [{ from: "O", to: "P" }] };
    const degrees = run(turned, { points: [{ name: "R", from: "O", distance: "2", angle: "n1" }] }, [{ initial: 40, min: 10, max: 80, label: "a" }]);
    // Review of #229 (Codex): an added part takes no appears, though the provider schema no longer offers it.
    const appearing = run(turned, { points: [{ name: "R", x: "1", y: "1", appears: { number: "n1", from: "50" } }] }, [{ initial: 40, min: 10, max: 80, label: "a" }]);
    console.log(JSON.stringify({ bad, degrees, appearing }));
  `);
  assert.equal(result.bad.error, "LESSON_PLAN_CAPABILITY_PARAMETER", JSON.stringify(result.bad));
  assert.match(result.bad.path, /\.parts\.points\[0\]\.of$/u);
  assert.doesNotMatch(result.bad.path, /figure\.points\[4\]/u);
  assert.equal(result.degrees.error, undefined, result.degrees.message);
  assert.equal(result.degrees.variables.find((variable) => variable.as === "number_01")?.unit, "°");
  assert.equal(result.appearing.error, "LESSON_PLAN_CAPABILITY_PARAMETER", JSON.stringify(result.appearing));
  assert.match(result.appearing.path, /\.parts\.points\[0\]\.appears$/u);
});

test("paid run 2 (2026-12-01): a part's appears names a lesson number from the section's own numbers; '1' is refused, never read as n1", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const outline = (numbers) => ({
      version: "0.1", title: "t", goals: ["g"], ...(numbers ? { numbers: Array.from({ length: numbers }, () => ({ initial: 0, min: 0, max: 2, label: "step" })) } : {}),
      course_visuals: [{ capability: "figure", create_section: 1, use_sections: [1, 2], relation: "primary", reusable_item: 1 }],
      sections: [
        { purpose: "p", allowed_capabilities: ["figure"], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "figure" }] },
        { purpose: "p", allowed_capabilities: [], reusable_items: [{ kind: "board_item", board_kind: "note" }] },
      ],
      close: { summary: "s", focus: [{ source: "reusable", section: 1, item: 1 }] },
    });
    const appears = (schema) => {
      const found = [];
      const visit = (value) => {
        if (Array.isArray(value)) return value.forEach(visit);
        if (!value || typeof value !== "object") return;
        if (value.properties?.appears) found.push(value.properties.appears.properties);
        Object.values(value).forEach(visit);
      };
      visit(schema);
      return found;
    };
    const two = api.buildLessonPlanSectionDraftJsonSchema(outline(2), 1);
    const later = api.buildLessonPlanSectionDraftJsonSchema(outline(2), 2, [2]);
    // Review of #229 (Codex): a section drawing the figure with only n2 allowed offers only n2.
    const restricted = api.buildLessonPlanSectionDraftJsonSchema(outline(2), 1, [2]);
    const none = api.buildLessonPlanSectionDraftJsonSchema(outline(0), 1);
    const first = api.buildLessonPlanBootstrapJsonSchema(2, ["figure"]);
    const sent = [two, later, none, first, api.buildLessonPlanAdmissionBootstrapJsonSchema(2, ["figure"]), api.buildCameraLessonPlanAdmissionBootstrapJsonSchema(2, ["figure"])];
    console.log(JSON.stringify({
      two: appears(two).map((properties) => properties.number),
      later: appears(later).map((properties) => properties.number),
      restricted: appears(restricted).map((properties) => properties.number),
      none: appears(none).map((properties) => Object.keys(properties)),
      first: [...new Set(appears(first).map((properties) => JSON.stringify(properties.number)))],
      marked: sent.filter((schema) => JSON.stringify(schema).includes("coach_lesson_number_name")).length,
      recipe: JSON.stringify(api.RECIPE_SCHEMA_PROPERTIES.figure).includes("coach_lesson_number_name"),
    }));
  `);
  // Section 1 draws the figure: both of the lesson's numbers, by name, in every part kind.
  assert.equal(result.two.length, 6, "six part kinds, in course_visual_creates");
  for (const number of result.two) assert.deepEqual(number, { enum: ["n1", "n2"] });
  // Parts a moment adds (figure_additions) appear at that moment: no appears, in section 1 or later (review of #229,
  // round 2: a later section offered numbers the figure's own need not include, always refused then).
  assert.deepEqual(result.later, []);
  assert.equal(result.restricted.length, 6);
  for (const number of result.restricted) assert.deepEqual(number, { enum: ["n2"] });
  // A lesson with no numbers has nothing for appears to name, and no appears (review of #229: one with only its from is
  // always refused).
  assert.deepEqual(result.none, []);
  // The first request, written with its outline, offers the 16 numbers an outline may plan.
  assert.deepEqual(result.first, [JSON.stringify({ enum: Array.from({ length: 16 }, (_unused, index) => `n${index + 1}`) })]);
  // The mark is Coach's own, never sent; the recipe's shared schema keeps it for the next request.
  assert.equal(result.marked, 0);
  assert.equal(result.recipe, true);

  // Written another way, the part is refused at its own field (one "parameters" in the path); never read as n1.
  const base = EXAMPLES["fig-1-map-walk"];
  const withAppears = (number) => ({ ...base, figure: { ...base.figure, segments: [{ ...base.figure.segments[0], appears: { number, from: "1" } }, base.figure.segments[1]] } });
  const refused = withTrial(compileScript([["position", withAppears("1")], ["not-the-lessons", withAppears("n2")], ["by-name", withAppears("n1")], ["padded", withAppears("n01")]]));
  assert.equal(refused.position.error, "LESSON_PLAN_CAPABILITY_PARAMETER", refused.position.message);
  assert.match(refused.position.path, /\.content\.parameters\.figure\.segments\[0\]\.appears\.number$/u);
  assert.match(refused.position.message, /n1, n2…; '1' is not one/u);
  // A name the lesson has no number for is refused as any formula's is.
  assert.equal(refused["not-the-lessons"].error, "LESSON_PLAN_NUMBER_REFERENCE");
  for (const id of ["position", "not-the-lessons"]) assert.doesNotMatch(refused[id].path, /parameters\.parameters/u, refused[id].path);
  assert.equal(refused["by-name"].error, undefined, refused["by-name"].message);
  // Review of #229: "n01" is not how the lesson names n1, refused at the same field with the same reason.
  assert.match(refused.padded.path, /\.appears\.number$/u);
  assert.match(refused.padded.message, /'n01' is not one/u);
});

test("paid run 2 (2026-12-01): a point whose coordinates the player shows keeps its label's words, not the coordinates written into it", () => {
  const base = EXAMPLES["fig-6-rotate-triangle"];
  const labelled = (labels, show) => ({
    ...base,
    figure: { ...base.figure, points: base.figure.points.map((point, index) => (labels[index] === undefined ? point : { ...point, label: labels[index], ...(show ? { show_coordinates: true } : {}) })) },
  });
  const result = withTrial(compileScript([
    ["shown", labelled(["School (2, 5)", "A(1,1)", "（3，4）"], true)],
    ["full-width", labelled(["学校：（-1.5，3）"], true)],
    ["not-shown", labelled(["School (2, 5)"], false)],
    // Review of #229: an empty label stays empty; coordinates written as the formulas a moving point takes, a fraction, a
    // leading-dot decimal or with a full stop after them are the coordinates too.
    ["formulas", labelled(["", "School (n1, 5)", "P(x, y)", "A(1/2, .5).", "B (2*n1, n2+1)"], true)],
    // Round 2: brackets inside the pair, implicit products, subscripts, roots.
    ["nested", labelled(["School (2*(n1+1), 3)", "C(2n1, 3)", "P(x1, y1)", "Q(√2, 1)"], true)],
    // Codex: brackets at any depth; a word in brackets with no comma stays.
    ["deeper", labelled(["A (sqrt((n1+1)*2), 0)", "Mid (AB)", "（1，（2））。"], true)],
    // Codex: no label, coordinates written into the name: the shown label is the name without them.
    ["name", { language: "en-US", numbers: [], figure: { frame: "coordinates", x: { min: "-1", max: "5" }, y: { min: "-1", max: "5" },
      points: [{ name: "O", x: "0", y: "0" }, { name: "B(2,1)", x: "2", y: "1", show_coordinates: true }], segments: [{ from: "O", to: "B(2,1)" }] } }],
    // Confirmation review: words in brackets with a comma stay; punctuation after the pair and "=" before it go; an empty
    // label is no label.
    ["words", labelled(["Home (start, 8 am)", "公园（东门、西门）", "A(2,5)?", "B = (2, 5)..."], true)],
    ["empty-name", { language: "en-US", numbers: [], figure: { frame: "coordinates", x: { min: "-1", max: "5" }, y: { min: "-1", max: "5" },
      points: [{ name: "O", x: "0", y: "0" }, { name: "B(2,1)", label: "", x: "2", y: "1", show_coordinates: true }], segments: [{ from: "O", to: "B(2,1)" }] } }],
  ]));
  for (const id of ["shown", "full-width", "not-shown", "formulas", "nested", "deeper", "name", "words", "empty-name"]) assert.equal(result[id].error, undefined, `${id}: ${result[id].message}`);
  const labels = (id) => result[id].content.points.map((point) => point.label);
  // The words stay; a label of only coordinates shows the coordinates alone; the player writes the live ones after it.
  assert.deepEqual(labels("shown").slice(0, 3), ["School", "A", ""]);
  assert.deepEqual(labels("formulas").slice(0, 5), ["", "School", "P", "A", "B"]);
  assert.deepEqual(labels("nested").slice(0, 4), ["School", "C", "P", "Q"]);
  assert.deepEqual(labels("deeper").slice(0, 3), ["A", "Mid (AB)", ""]);
  assert.equal(labels("name")[1], "B");
  assert.deepEqual(labels("words").slice(0, 4), ["Home (start, 8 am)", "公园（东门、西门）", "A", "B"]);
  assert.equal(labels("empty-name")[1], "B");
  assert.equal(labels("full-width")[0], "学校");
  // Without show_coordinates the label is the model's, as written.
  assert.equal(labels("not-shown")[0], "School (2, 5)");
});

test("amendment 2 (after paid run 2): crossings and an arc through points that a slider moves compile as constructions the player computes", () => {
  // FIG-05 as the model would write it now: the parallels, and a line turning about M that crosses them at P and Q.
  const parallels = {
    language: "zh-CN", numbers: [{ initial: 50, min: 30, max: 150, label: "截线的角度", unit: "度" }],
    figure: {
      frame: "plain",
      points: [
        { name: "a1", x: "-4", y: "1", hidden: true }, { name: "a2", x: "4", y: "1", hidden: true },
        { name: "b1", x: "-4", y: "-1", hidden: true }, { name: "b2", x: "4", y: "-1", hidden: true },
        { name: "M", x: "0", y: "0", hidden: true }, { name: "T", from: "M", distance: "3", angle: "n1", hidden: true },
        { name: "P", crossing: "lines", of: ["a1", "a2", "M", "T"] }, { name: "Q", crossing: "lines", of: ["b1", "b2", "M", "T"] },
      ],
      segments: [{ from: "a1", to: "a2", kind: "line" }, { from: "b1", to: "b2", kind: "line" }, { from: "Q", to: "P", kind: "line" }],
      angles: [{ at: "P", from: "a2", to: "T", show: "size", label: "∠1" }, { at: "Q", from: "b2", to: "P", show: "size", label: "∠2" }],
    },
  };
  // A compass whose opening is the slider, and FIG-08's arc through a point that turns.
  const compass = {
    language: "en-US", numbers: [{ initial: 4, min: 3.5, max: 6, label: "opening" }],
    figure: {
      frame: "plain",
      points: [
        { name: "A", x: "-3", y: "0" }, { name: "B", x: "3", y: "0" },
        { name: "C", crossing: "circles", of: ["A", "B"], radii: ["n1", "n1"], side: "left" },
      ],
      segments: [{ from: "A", to: "C" }, { from: "B", to: "C" }],
    },
  };
  const arc = {
    language: "en-US", numbers: [{ initial: 40, min: 10, max: 80, label: "half the central angle" }],
    figure: {
      frame: "plain",
      points: [{ name: "O", x: "0", y: "0" }, { name: "A", x: "4", y: "0" }, { name: "B", from: "O", distance: "4", angle: "2*n1" }],
      segments: [{ from: "O", to: "A" }, { from: "O", to: "B" }],
      arcs: [{ center: "O", through: ["A", "B"] }],
    },
  };
  // Measuring a point from a crossing that moves has no formula: refused with its reason.
  const measured = { ...parallels, figure: { ...parallels.figure, points: [...parallels.figure.points, { name: "R", from: "P", distance: "1", angle: "0" }] } };
  const result = withTrial(compileScript([["parallels", parallels], ["compass", compass], ["arc", arc], ["measured", measured]]));
  for (const id of ["parallels", "compass", "arc"]) assert.equal(result[id].error, undefined, `${id}: ${result[id].path} ${result[id].message}`);

  const points = result.parallels.content.points;
  const crossing = (label) => points.find((point) => point.label === label).crossing;
  assert.deepEqual(crossing("P").lines.length, 4);
  assert.deepEqual(crossing("Q").lines.length, 4);
  const p = points.find((point) => point.label === "P");
  assert.ok(Math.abs(p.x - 1 / Math.tan(50 * Math.PI / 180)) < 1e-9 && p.y === 1, `P at the starting angle: ${p.x}, ${p.y}`);
  assert.ok(!result.parallels.content.bindings.some((binding) => /\.(x|y)$/u.test(binding.target) && binding.target.startsWith(p.as)), "a crossing's place is never bound");

  const c = result.compass.content.points.find((point) => point.label === "C");
  assert.deepEqual([c.crossing.circles.length, c.crossing.side], [2, "left"]);
  for (const radius of ["first_radius", "second_radius"]) {
    assert.ok(result.compass.content.bindings.some((binding) => binding.target === `${c.as}.${radius}` && /number_01/u.test(binding.expression)), `${radius} follows the opening`);
  }

  const [drawn] = result.arc.content.arcs;
  assert.equal(drawn.through.length, 2);
  assert.ok(!result.arc.content.bindings.some((binding) => binding.target.startsWith(`${drawn.as}.`)), "an arc through points is never bound");

  assert.equal(result.measured.error, "LESSON_PLAN_CAPABILITY_PARAMETER");
  assert.match(result.measured.message, /crossing a lesson number moves/u);
});

test("paid run 3 (2026-12-02): a segment or angle whose measure the player shows keeps its label's words, not the measure written into it", () => {
  const figure = (segmentLabels, angleLabels, show = true, unit) => ({ language: "zh-CN", numbers: [], figure: { frame: "plain", ...(unit ? { unit } : {}),
    points: [{ name: "C", x: "0", y: "0" }, { name: "A", x: "3", y: "0" }, { name: "B", x: "0", y: "4" }],
    segments: segmentLabels.map((label, index) => ({ from: ["C", "C", "A"][index % 3], to: ["A", "B", "B"][index % 3], label, ...(show ? { show_length: true } : {}) })),
    angles: angleLabels.map((label) => ({ at: "C", from: "A", to: "B", show: show ? "size" : "mark", label })) } });
  const result = withTrial(compileScript([
    ["shown", figure(["底边3m", "梯长 = 5 米", "AB: 4."], ["65°", "θ = 90°", "∠1"])],
    ["kept", figure(["l2", "?", "Right 5 blocks"], ["∠ABC", "90", "x"], true, "blocks")],
    ["not-shown", figure(["底边3m", "?", "l1"], ["65°"], false)],
  ]));
  for (const id of ["shown", "kept", "not-shown"]) assert.equal(result[id].error, undefined, `${id}: ${result[id].message}`);
  const labels = (id, field) => result[id].content[field].map((part) => part.label);
  // The words stay and a label of only a measure is empty: the player writes the live measure after it. With no unit on
  // the figure (paid run 3's FIG-03), any length unit counts.
  assert.deepEqual(labels("shown", "segments"), ["底边", "梯长", "AB"]);
  assert.deepEqual(labels("shown", "angle_marks"), [undefined, "θ", "∠1"]);
  // A name ending in a digit, a question mark, and words stay; the figure's own unit is a unit ("5 blocks").
  assert.deepEqual(labels("kept", "segments"), ["l2", "?", "Right"]);
  assert.deepEqual(labels("kept", "angle_marks"), ["∠ABC", undefined, "x"]);
  // Without a shown measure the label is the model's, as written.
  assert.deepEqual(labels("not-shown", "segments"), ["底边3m", "?", "l1"]);
  assert.deepEqual(labels("not-shown", "angle_marks"), ["65°"]);
});

test("code review of #231: a number that is not the shown measure stays in the label", () => {
  const figure = (unit, segmentLabels, angleLabels) => ({ language: "zh-CN", numbers: [], figure: { frame: "plain", ...(unit ? { unit } : {}),
    points: [{ name: "C", x: "0", y: "0" }, { name: "A", x: "3", y: "0" }, { name: "B", x: "0", y: "4" }],
    segments: segmentLabels.map((label, index) => ({ from: ["C", "C", "A"][index % 3], to: ["A", "B", "B"][index % 3], label, show_length: true })),
    angles: angleLabels.map((label) => ({ at: "C", from: "A", to: "B", show: "size", label })) } });
  const result = withTrial(compileScript([
    ["names", figure(undefined, ["l1 m", "AB=1/2 m", "比例 1:2", "线段1", "底边3"], ["1", "2", "∠1 = 30°", "9°"])],
    ["scale", figure("格", ["实际 300 米", "实际 = 300 米", "长 3 格"], ["turn after 5 格"])],
    ["spelling", figure("m", ["长 3 米", "AB = 3 metres", "5 km"], [])],
    ["words", figure(undefined, ["底边长为3米", "AB is 5 cm", "AB = 3 cm?", "AB = ?"], [])],
    ["no-letter-unit", figure("1", ["底边3m"], [])],
  ]));
  for (const id of ["names", "scale", "spelling", "words", "no-letter-unit"]) assert.equal(result[id].error, undefined, `${id}: ${result[id].message}`);
  const labels = (id, field) => result[id].content[field].map((part) => part.label);
  // A name ending in a digit, a fraction or a ratio, and an unmarked number after a word stay; Chinese angle names "1", "2" stay.
  assert.deepEqual(labels("names", "segments"), ["l1 m", "AB=1/2 m", "比例 1:2", "线段1", "底边3"]);
  assert.deepEqual(labels("names", "angle_marks"), ["1", "2", "∠1", undefined]);
  // Another unit than the figure's is a different quantity (a scale drawing); an angle is measured only in degrees.
  assert.deepEqual(labels("scale", "segments"), ["实际 300 米", "实际 = 300 米", "长"]);
  assert.deepEqual(labels("scale", "angle_marks"), ["turn after 5 格"]);
  // The figure's unit in any spelling counts as its own.
  assert.deepEqual(labels("spelling", "segments"), ["长", "AB", "5 km"]);
  // A connecting word goes with the measure; trailing punctuation does not hide it; "?" stays.
  assert.deepEqual(labels("words", "segments"), ["底边长", "AB", "AB", "AB = ?"]);
  // A unit with no letter in it is no unit, so any length unit counts.
  assert.deepEqual(labels("no-letter-unit", "segments"), ["底边"]);
});

// Decision 0030 amendment 3, step A (owner, 2026-12-02): the figure says what each of its lesson numbers is, and Coach
// writes the number where it goes. Paid runs 1 to 3 lost 16 sliders the figure listed but never wrote in.
test("amendment 3, step A: a declared number is written where it goes, whatever the field held, and every entry is recorded", () => {
  const wire = (figure, numbers) => withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(api.RECIPE_HOOKS.figure.wire_parameters({ figure: ${JSON.stringify(figure)} }, ${JSON.stringify(numbers)})));
  `);
  const numbers = [
    { initial: 2, min: 0, max: 8, label: "A 的横坐标" }, { initial: 5, min: 0, max: 6, label: "A 的纵坐标" },
    { initial: 3, min: 1, max: 5, label: "距离" }, { initial: 30, min: 0, max: 90, label: "转角", unit: "cm" },
  ];
  const result = wire({
    frame: "plain",
    points: [
      { name: "A", x: "2", y: "n2" }, { name: "B", x: "0", y: "0" }, { name: "C", from: "B", distance: "2*n1", angle: "45" },
      { name: "D", x: "7", y: "5" }, { name: "A′", image_of: "A", move: "slide", by: ["1", "0"] },
    ],
    lesson_numbers: [
      { number: "n1", is: "x", points: ["A", "D"] },
      { number: "n2", is: "y", points: ["A"] },
      { number: "n3", is: "distance", points: ["C"] },
      { number: "n1", is: "x", points: ["A"] },
      { number: "n3", is: "slide_x", points: ["A′", "Nowhere", "B"] },
      { number: "n4", is: "direction", points: ["C"] },
      { number: "n9", is: "x", points: ["B"] },
      { number: "n2", is: "step" },
    ],
  }, numbers);
  const points = Object.fromEntries(result.parameters.figure.points.map((point) => [point.name, point]));
  // Written where declared: a starting value is rescued, the number's own name stays, another formula is overridden.
  assert.deepEqual([points.A.x, points.D.x, points.A.y, points.C.distance, points["A′"].by], ["n1", "n1", "n2", "n3", ["n3", "0"]]);
  // A field nothing declares keeps what the model wrote; the declarations stay in the figure as written.
  assert.deepEqual([points.B.x, points.C.angle, result.parameters.figure.lesson_numbers.length], ["0", "45", 8]);
  const reasons = result.records.map((record) => `${record.reason} ${record.number ?? ""}`.trim());
  assert.deepEqual(reasons, [
    "figure_number_rescued 1", "figure_number_rescued 1", "figure_number_already 2", "figure_number_overridden 3",
    "figure_number_meaning_skipped 1", "figure_number_rescued 3", "figure_number_meaning_skipped 3", "figure_number_meaning_skipped 3",
    "figure_number_meaning_skipped 4", "figure_number_meaning_skipped 9", "figure_number_step 2",
  ]);
  const details = result.records.map((record) => record.detail).join("\n");
  assert.match(details, /figure\.lesson_numbers\[3\]: A's x is declared twice; the first entry stands/u);
  assert.match(details, /no point is named 'Nowhere'/u);
  assert.match(details, /B is given by x and y, so it has no slide_x/u);
  assert.match(details, /n4 is an angle of the figure, in degrees; its unit is 'cm'/u);
  assert.match(details, /n9 is not one of the lesson's numbers/u);
  assert.match(details, /A's x is n1, was "2"/u);
  assert.equal(result.records.filter((record) => record.reason !== "figure_number_meaning_skipped").length, 6);
  // The numbers it declares count as listed, whether or not they fit.
  const declared = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(api.RECIPE_HOOKS.figure.declared_numbers({ figure: { lesson_numbers: [{ number: "n3" }, { number: "n1" }, { number: "7" }, { number: "n3" }] } })));
  `);
  assert.deepEqual(declared, [1, 3]);
});

test("amendment 3, step A: a declaration that stops the figure from building is left out and recorded, never a refusal", () => {
  // An arc through two points keeps them equally far from its centre; n1 moving A away from O breaks that. The model's
  // own figure (A fixed) builds, so the program keeps it, without the slider, and records why.
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const figure = { frame: "plain", points: [{ name: "O", x: "0", y: "0" }, { name: "A", x: "1", y: "0" }, { name: "B", x: "0", y: "1" }, { name: "P", x: "3", y: "3" }],
      arcs: [{ center: "O", through: ["A", "B"] }], segments: [{ from: "O", to: "P" }],
      lesson_numbers: [{ number: "n1", is: "x", points: ["A"] }, { number: "n2", is: "y", points: ["P"] }] };
    const numbers = [{ initial: 1, min: 1, max: 2, label: "A" }, { initial: 3, min: 0, max: 4, label: "P" }];
    console.log(JSON.stringify(api.RECIPE_HOOKS.figure.wire_parameters({ figure }, numbers)));
  `);
  const points = Object.fromEntries(result.parameters.figure.points.map((point) => [point.name, point]));
  assert.deepEqual([points.A.x, points.P.y], ["1", "n2"]);
  assert.deepEqual(result.records.map((record) => record.reason), ["figure_number_rescued", "figure_number_meaning_skipped"]);
  // Each record names the entry as the model wrote it (review of #233): P's is the second, the one left out the first.
  assert.match(result.records[0].detail, /figure\.lesson_numbers\[1\]: P's y is n2/u);
  assert.match(result.records[1].detail, /figure\.lesson_numbers\[0\]: left out, the figure does not build with it/u);
});

test("review of #233: a formula that uses the number stays, the limit counts the figure as rewritten, and only the lesson's numbers count as planned", () => {
  const wire = (figure, numbers) => withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(api.RECIPE_HOOKS.figure.wire_parameters({ figure: ${JSON.stringify(figure)} }, ${JSON.stringify(numbers)})));
  `);
  const number = (initial) => ({ initial, min: 0, max: 10, label: "n" });
  // "180-n1" is the model's relation to n1: declaring n1 as C's direction keeps it.
  const kept = wire({ frame: "plain", points: [{ name: "O", x: "0", y: "0" }, { name: "C", from: "O", distance: "3", angle: "180-n1" }],
    lesson_numbers: [{ number: "n1", is: "direction", points: ["C"] }] }, [{ initial: 30, min: 0, max: 90, label: "a" }]);
  assert.equal(kept.parameters.figure.points[1].angle, "180-n1");
  assert.equal(kept.records[0].reason, "figure_number_already");
  assert.match(kept.records[0].detail, /keeps its formula "180-n1", which uses n1/u);
  // n1 replaces n2 in A's x: the figure then uses n1, n3, n4, n5, four numbers, within the limit.
  const swapped = wire({ frame: "plain", points: [{ name: "A", x: "n2", y: "n3" }, { name: "B", x: "n4", y: "n5" }],
    lesson_numbers: [{ number: "n1", is: "x", points: ["A"] }] }, [1, 2, 3, 4, 5].map(number));
  assert.equal(swapped.parameters.figure.points[0].x, "n1");
  assert.equal(swapped.records[0].reason, "figure_number_overridden");
  // A fifth number is still past it, and the field keeps what the model wrote.
  const fifth = wire({ frame: "plain", points: [{ name: "A", x: "n2", y: "n3" }, { name: "B", x: "n4", y: "1" }, { name: "C", x: "0", y: "n5" }],
    lesson_numbers: [{ number: "n1", is: "y", points: ["B"] }] }, [1, 2, 3, 4, 5].map(number));
  assert.equal(fifth.parameters.figure.points[1].y, "1");
  assert.match(fifth.records[0].detail, /a figure uses at most 4 lesson numbers/u);
});

test("Codex review of #233: one declaration is counted whole against the limit; entries that hold together stay", () => {
  const wire = (figure, numbers) => withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(api.RECIPE_HOOKS.figure.wire_parameters({ figure: ${JSON.stringify(figure)} }, ${JSON.stringify(numbers)})));
  `);
  const number = (initial) => ({ initial, min: 0, max: 10, label: "n" });
  // n1 replaces n2 in both A's and B's x: n1, n3, n4 and n5 are four numbers, though either write alone makes five.
  const both = wire({ frame: "plain", points: [{ name: "A", x: "n2", y: "n3" }, { name: "B", x: "n2", y: "n4" }, { name: "C", x: "n5", y: "0" }],
    lesson_numbers: [{ number: "n1", is: "x", points: ["A", "B"] }] }, [1, 2, 3, 4, 5].map(number));
  assert.deepEqual(both.parameters.figure.points.map((point) => point.x), ["n1", "n1", "n5"]);
  assert.deepEqual(both.records.map((record) => record.reason), ["figure_number_overridden", "figure_number_overridden"]);
  // A and B move together along the arc about O; the entry moving O breaks it alone, and alone is left out.
  const arc = wire({ frame: "plain", points: [{ name: "O", x: "0", y: "0" }, { name: "A", x: "1", y: "0" }, { name: "B", x: "0", y: "1" }],
    arcs: [{ center: "O", through: ["A", "B"] }],
    lesson_numbers: [{ number: "n1", is: "x", points: ["A"] }, { number: "n1", is: "y", points: ["B"] }, { number: "n2", is: "x", points: ["O"] }] },
  [{ initial: 1, min: 1, max: 2, label: "r" }, { initial: 0.25, min: 0, max: 1, label: "o" }]);
  const points = Object.fromEntries(arc.parameters.figure.points.map((point) => [point.name, point]));
  assert.deepEqual([points.A.x, points.B.y, points.O.x], ["n1", "n1", "0"]);
  assert.deepEqual(arc.records.map((record) => record.reason), ["figure_number_rescued", "figure_number_rescued", "figure_number_meaning_skipped"]);
  assert.match(arc.records[2].detail, /figure\.lesson_numbers\[2\]: left out, the figure does not build with it/u);
});

test("amendment 3, step A: the schema offers lesson_numbers after the points, naming the section's numbers, and none where it has no number", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const figureOf = (schema) => {
      let found;
      const visit = (value) => { if (!value || typeof value !== "object" || found) return; if (value.properties?.figure?.properties?.lesson_numbers || value.properties?.figure?.properties?.points) { found = value.properties.figure; return; } Object.values(value).forEach(visit); };
      visit(schema);
      return found;
    };
    const first = figureOf(api.buildLessonPlanBootstrapJsonSchema(2, ["figure"]));
    const outline = (numbers) => ({ version: "0.1", title: "t", goals: ["g"], numbers,
      course_visuals: [{ capability: "figure", create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 }],
      sections: [{ purpose: "p", allowed_capabilities: [], reusable_items: [{ kind: "board_item", board_kind: "note" }] },
        { purpose: "p", allowed_capabilities: ["figure"], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "figure" }] }],
      close: { summary: "s", focus: [{ source: "reusable", section: 1, item: 1 }] } });
    const later = figureOf(api.buildLessonPlanSectionDraftJsonSchema(outline([{ initial: 1, min: 0, max: 5, label: "a" }, { initial: 2, min: 0, max: 5, label: "b" }]), 2));
    const none = figureOf(api.buildLessonPlanSectionDraftJsonSchema(outline([]), 2));
    console.log(JSON.stringify({
      order: Object.keys(first.properties).slice(0, 3),
      first: first.properties.lesson_numbers.items.properties.number.enum.length,
      is: first.properties.lesson_numbers.items.properties.is.enum,
      later: later.properties.lesson_numbers?.items.properties.number.enum,
      none: Object.keys(none.properties).includes("lesson_numbers"),
    }));
  `);
  assert.deepEqual(result.order, ["frame", "points", "lesson_numbers"]);
  assert.equal(result.first, 16);
  assert.deepEqual(result.is, ["x", "y", "distance", "direction", "angle", "slide_x", "slide_y", "turn", "scale", "step"]);
  assert.deepEqual(result.later, ["n1", "n2"]);
  assert.equal(result.none, false);
});

test("amendment 3, step A, end to end: declared numbers that the figure wrote as starting values still drive it", () => {
  // Paid run 1's FIG-02 shape: the outline planned A's x and B's x, and the figure wrote -3 and 3. Declared, both are
  // sliders: nothing is recorded unused, both are recorded rescued, and the drawn points follow the lesson numbers.
  const numbers = [{ initial: -3, min: -4, max: -1, label: "A 的横坐标" }, { initial: 3, min: 1, max: 4, label: "B 的横坐标" }];
  const declared = { frame: "coordinates", x: { min: "-5", max: "5" }, y: { min: "-1", max: "4" },
    points: [{ name: "A", x: "-3", y: "2" }, { name: "B", x: "3", y: "2" }], segments: [{ from: "A", to: "B" }],
    lesson_numbers: [{ number: "n1", is: "x", points: ["A"] }, { number: "n2", is: "x", points: ["B"] }, { number: "n9", is: "y", points: ["B"] }] };
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const plan = structuredClone(retiredCubeCourse);
    plan.numbers = ${JSON.stringify(numbers)};
    for (const section of plan.sections) {
      for (const moment of section.moments) moment.actions = moment.actions.filter((action) => action.action !== "animate");
      if (section.student_activities) section.student_activities = section.student_activities.filter((activity) => activity.kind !== "number_target" && activity.kind !== "scene3d_view");
      if (!section.student_activities?.length) delete section.student_activities;
      for (const item of section.reusable_items ?? []) if (item.capability === "cube_with_section") item.capability = "figure";
      for (const moment of section.moments) for (const action of moment.actions) {
        if (action.content?.capability === "cube_with_section") action.content = { capability: "figure", parameters: { figure: ${JSON.stringify(declared)} } };
      }
    }
    const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
    const outline = stagedOutline(plan, drafts);
    drafts[0].course_visual_creates.visual_1.content = { parameters: { figure: ${JSON.stringify(declared)} } };
    let calls = 0;
    const recorded = [];
    const generated = await api.generateLessonPlanWithModel(async (request) => {
      calls += 1;
      if (calls > 6) throw new Error("unexpected extra model request");
      if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
      return JSON.stringify(drafts[request.section - 1]);
    }, { turn_id: "figure-declared", learner_request: "两个点关于哪条直线对称？", language: "zh-CN" },
      { max_attempts_per_part: 1, on_program_adjustment: (adjustment) => recorded.push(adjustment) });
    const write = generated.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).find((action) => action.kind === "geometry");
    console.log(JSON.stringify({ reasons: recorded.map((adjustment) => adjustment.reason).filter((reason) => /figure/u.test(reason)), bindings: write.content.bindings, variables: generated.lesson.variables ?? null, calls }));
  `);
  // n9 is no lesson number: skipped, and not reported as a number the outline planned (review of #233).
  assert.deepEqual(result.reasons, ["figure_number_rescued", "figure_number_rescued", "figure_number_meaning_skipped"]);
  const bound = new Set(result.bindings.map((binding) => binding.expression));
  assert.equal(bound.size, 2, JSON.stringify(result.bindings));
  assert.ok([...bound].every((expression) => /number_0[12]/u.test(expression)), JSON.stringify(result.bindings));
});

test("Codex review of #233: on a figure with declarations, a later part that cannot hold as the numbers move is left out and recorded, not refused", () => {
  // Section 1 declares A's x as n1; section 2 adds a segment and an arc about O through A and B, which holds only while
  // A stays put. The segment is added, the arc is left out and recorded, and no repair is asked for. A figure that wrote
  // n1 itself, with no declaration, is refused as before.
  const run = (declare) => withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const figure = { frame: "plain", points: [{ name: "O", x: "0", y: "0" }, { name: "A", x: ${declare ? '"1"' : '"n1"'}, y: "0" }, { name: "B", x: "0", y: "1" }],
      segments: [{ from: "O", to: "A" }], ${declare ? 'lesson_numbers: [{ number: "n1", is: "x", points: ["A"] }]' : ""} };
    const plan = structuredClone(retiredCubeCourse);
    plan.numbers = [{ initial: 1, min: 1, max: 2, label: "A 的横坐标" }];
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
    drafts[1].moments[0].figure_additions = [{ course_visual: 1, segments: [{ from: "A", to: "B" }], arcs: [{ center: "O", through: ["A", "B"] }] }];
    const labels = [];
    const recorded = [];
    try {
      const generated = await api.generateLessonPlanWithModel(async (request) => {
        labels.push(request.label);
        if (labels.length > 6) throw new Error("unexpected extra model request");
        if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
        return JSON.stringify(drafts[request.section - 1]);
      }, { turn_id: "figure-added-left-out", learner_request: "圆弧", language: "zh-CN" },
        { max_attempts_per_part: 1, on_program_adjustment: (adjustment) => recorded.push(adjustment) });
      const actions = generated.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions);
      const write = actions.find((action) => action.kind === "geometry");
      const revise = actions.find((action) => action.do === "revise" && action.target === write.as);
      console.log(JSON.stringify({ labels, bound: (write.content.bindings ?? []).length, segments: [write.content.segments.length, revise?.content.segments.length], arcs: revise?.content.arcs ?? null,
        left: recorded.filter((adjustment) => adjustment.reason === "card_add_left_out").map((adjustment) => adjustment.detail) }));
    } catch (error) {
      console.log(JSON.stringify({ labels, error: error.message }));
    }
  `);
  const declared = run(true);
  assert.equal(declared.error, undefined, declared.error);
  assert.deepEqual(declared.labels, ["lesson-plan-bootstrap", "lesson-plan-section", "lesson-plan-section"]);
  assert.ok(declared.bound > 0, "A follows n1");
  assert.deepEqual([declared.segments, declared.arcs], [[1, 2], null]);
  assert.equal(declared.left.length, 1);
  assert.match(declared.left[0], /parts\.arcs\[0\]: left out, it does not hold as the lesson numbers move: .*not the same distance from the center/u);
  const written = run(false);
  assert.match(written.error, /arcs\[0\]\.through: the two points are not the same distance from the center/u);
});

test("Codex review of #231: a thousands separator, spelled-out degrees and a unit written as one symbol", () => {
  const figure = (unit, segmentLabels, angleLabels) => ({ language: "zh-CN", numbers: [], figure: { frame: "plain", ...(unit ? { unit } : {}),
    points: [{ name: "C", x: "0", y: "0" }, { name: "A", x: "3", y: "0" }, { name: "B", x: "0", y: "4" }],
    segments: segmentLabels.map((label, index) => ({ from: ["C", "C", "A"][index % 3], to: ["A", "B", "B"][index % 3], label, show_length: true })),
    angles: angleLabels.map((label) => ({ at: "C", from: "A", to: "B", show: "size", label })) } });
  const labels = withTrial(compileScript([
    ["plain", figure(undefined, ["OA = 1,000 m", "AB 1,000 m"], ["θ = 90 degrees", "45 deg"])],
    ["symbol", figure("㎝", ["Actual length = 300 m", "长 = 3 cm"], [])],
  ]));
  for (const id of ["plain", "symbol"]) assert.equal(labels[id].error, undefined, `${id}: ${labels[id].message}`);
  const shown = (id, field) => labels[id].content[field].map((part) => part.label);
  assert.deepEqual(shown("plain", "segments"), ["OA", "AB"]);
  assert.deepEqual(shown("plain", "angle_marks"), ["θ", undefined]);
  // "㎝" is centimetres: metres are another unit and stay; centimetres are its own.
  assert.deepEqual(shown("symbol", "segments"), ["Actual length = 300 m", "长"]);
});

// Amendment 3, step B: a point given from another says where it lies (`on` a line or circle, `of` its points) and keeps
// its distance or its angle; `angle_from` measures the angle from the ray toward another point.
const LADDER = {
  numbers: [{ initial: 3, min: 1, max: 4.5, label: "梯脚离墙" }],
  figure: {
    frame: "plain",
    points: [{ name: "O", x: "0", y: "0" }, { name: "W", x: "0", y: "6" }, { name: "A", x: "n1", y: "0" },
      // The wall named top first: the crossing between its two points is still the one up the wall.
      { name: "B", from: "A", distance: "5", on: "line", of: ["W", "O"] }],
    segments: [{ from: "O", to: "W" }, { from: "O", to: "A" }, { from: "A", to: "B", show_length: true }],
  },
};
const TRANSVERSAL = {
  // An angle's number states its unit (A3: the program writes a number into an angle only when its unit is degrees).
  numbers: [{ initial: 60, min: 30, max: 150, label: "转角", unit: "°" }],
  figure: {
    frame: "plain",
    points: [{ name: "V", x: "0", y: "0" }, { name: "U", x: "4", y: "0" }, { name: "L", x: "-4", y: "2" }, { name: "R", x: "4", y: "2" },
      { name: "P", from: "V", angle: "n1", angle_from: "U", on: "line", of: ["L", "R"] }],
    segments: [{ from: "V", to: "U", kind: "line" }, { from: "L", to: "R", kind: "line" }, { from: "V", to: "P", kind: "line" }],
    angles: [{ at: "V", from: "U", to: "P", show: "size" }],
  },
};
const INSCRIBED = {
  numbers: [{ initial: 35, min: 5, max: 55, label: "圆周角" }],
  figure: {
    frame: "plain",
    // The circle written through a point, as a model may write it.
    points: [{ name: "O", x: "0", y: "0" }, { name: "A", x: "-3", y: "0" }, { name: "B", x: "3", y: "0" },
      { name: "P", from: "A", angle: "n1", angle_from: "B", side: "right", on: "circle", of: ["O"] }],
    circles: [{ center: "O", through: "A" }],
    segments: [{ from: "A", to: "B" }, { from: "A", to: "P" }, { from: "B", to: "P" }],
    angles: [{ at: "A", from: "B", to: "P", show: "size" }],
  },
};

test("amendment 3, step B: on and of become where the point lies: the player's constructions, computed as the number moves", () => {
  const result = withTrial(compileScript(Object.entries({ ladder: LADDER, transversal: TRANSVERSAL, inscribed: INSCRIBED })));
  for (const id of ["ladder", "transversal", "inscribed"]) assert.equal(result[id].error, undefined, `${id}: ${result[id].path} ${result[id].message}`);
  const point = (id, label) => result[id].content.points.find((each) => each.label === label);
  // The ladder's top: a line and a circle about the foot, the length fixed.
  const top = point("ladder", "B");
  assert.ok(top.crossing.line && top.crossing.circle, JSON.stringify(top));
  assert.equal(top.first_radius, 5);
  // The transversal: the arm through its hidden point meets line 2; the angle is the slider's, in degrees.
  assert.ok(point("transversal", "P").crossing.lines, JSON.stringify(point("transversal", "P")));
  assert.equal(result.transversal.variables.find((variable) => variable.as === "number_01").unit, "°");
  // The inscribed angle on a circle written through a point: the arm's ray meets it.
  const inscribed = point("inscribed", "P");
  assert.equal(inscribed.crossing.ray, true, JSON.stringify(inscribed));
});

test("amendment 3, step B: the reply is settled to what OLL takes, by program, and every change is recorded", () => {
  const wire = (figure, numbers) => withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(api.RECIPE_HOOKS.figure.wire_parameters({ figure: ${JSON.stringify(figure)} }, ${JSON.stringify(numbers)})));
  `);
  // Both a distance and an angle on a point that lies on a line: the declared one stays, else the one naming a number.
  const both = (lesson_numbers, angle) => wire({ ...TRANSVERSAL.figure, lesson_numbers,
    points: [...TRANSVERSAL.figure.points.slice(0, 4), { name: "P", from: "V", distance: "3", angle, angle_from: "U", on: "line", of: ["L", "R"] }] }, TRANSVERSAL.numbers);
  const kept = (result) => { const p = result.parameters.figure.points[4]; return [p.distance ?? null, p.angle ?? null]; };
  assert.deepEqual(kept(both([], "n1")), [null, "n1"]);
  assert.deepEqual(kept(both([{ number: "n1", is: "angle", points: ["P"] }], "60")), [null, "n1"]);
  assert.deepEqual(kept(both([{ number: "n1", is: "distance", points: ["P"] }], "60")), ["n1", null]);
  const settled = both([], "n1").records.filter((record) => record.reason === "figure_point_settled");
  assert.equal(settled.length, 1);
  assert.match(settled[0].detail, /figure\.points\[4\]: P lies on a line: keeps its angle "n1"; its distance "3" is left out/u);
  // A declaration fills the field a point on a line keeps; the other is where it lies, so it is skipped and recorded.
  const other = wire({ ...TRANSVERSAL.figure, points: [...TRANSVERSAL.figure.points.slice(0, 4), { ...TRANSVERSAL.figure.points[4], angle: "60" }],
    lesson_numbers: [{ number: "n1", is: "distance", points: ["P"] }, { number: "n1", is: "direction", points: ["P"] }] }, TRANSVERSAL.numbers);
  assert.deepEqual(other.records.map((record) => record.reason), ["figure_number_meaning_skipped", "figure_number_rescued"]);
  assert.match(other.records[0].detail, /P lies on a line and keeps its angle; where it lies gives its distance/u);
  assert.equal(other.parameters.figure.points[4].angle, "n1");
  // A written side where the figure has no place there: left out, recorded, and the side with a place is taken.
  const below = { ...TRANSVERSAL.figure, points: [...TRANSVERSAL.figure.points.slice(0, 2), { name: "L", x: "-4", y: "-2" }, { name: "R", x: "4", y: "-2" },
    { ...TRANSVERSAL.figure.points[4], side: "left" }] };
  const sided = wire(below, TRANSVERSAL.numbers);
  assert.equal(sided.parameters.figure.points[4].side, undefined);
  assert.match(sided.records.find((record) => record.reason === "figure_point_settled").detail, /figure\.points\[4\]: P's side "left" is left out/u);
  // A side that means nothing for the point (a distance on a line) is dropped, as before step B.
  const ladder = wire({ ...LADDER.figure, points: [...LADDER.figure.points.slice(0, 3), { ...LADDER.figure.points[3], side: "left" }] }, LADDER.numbers);
  assert.equal(ladder.parameters.figure.points[3].side, undefined);
});

test("amendment 3, step B: a refusal names the model's own fields, on and of", () => {
  // (A written side with no place is settled, not refused: the test above.) A line through one point twice is refused.
  const behind = { ...TRANSVERSAL, figure: { ...TRANSVERSAL.figure, points: [...TRANSVERSAL.figure.points.slice(0, 4),
    { ...TRANSVERSAL.figure.points[4], of: ["L", "L"] }] } };
  const wrongOf = { ...LADDER, figure: { ...LADDER.figure, points: [...LADDER.figure.points.slice(0, 3), { ...LADDER.figure.points[3], of: ["W"] }] } };
  const result = withTrial(compileScript(Object.entries({ behind, wrongOf })));
  assert.equal(result.behind.error, "LESSON_PLAN_CAPABILITY_PARAMETER");
  assert.match(result.behind.message, /points\[4\]\.of/u);
  assert.doesNotMatch(result.behind.message, /on_line|on_circle/u);
  assert.match(result.wrongOf.message, /of is two points on the line/u);
});

test("review of #234: kept as a distance, the angle's ray goes too; only the side that has no place is left out; a declaration counts where it took effect", () => {
  const wire = (figure, numbers) => withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(api.RECIPE_HOOKS.figure.wire_parameters({ figure: ${JSON.stringify(figure)} }, ${JSON.stringify(numbers)})));
  `);
  const [V, U, L, R] = TRANSVERSAL.figure.points;
  // A distance that names the number is kept; angle_from goes with the angle, and the figure builds.
  const distance = wire({ ...TRANSVERSAL.figure, angles: [], points: [V, U, L, R, { name: "P", from: "V", distance: "n1", angle: "60", angle_from: "U", on: "line", of: ["L", "R"] }] },
    [{ initial: 3, min: 2.5, max: 6, label: "距离" }]);
  const p = distance.parameters.figure.points[4];
  assert.deepEqual([p.distance, p.angle, p.angle_from], ["n1", undefined, undefined]);
  assert.match(distance.records.find((record) => record.reason === "figure_point_settled").detail, /its angle "60" and its angle_from "U" are left out/u);
  const built = withTrial(compileScript([["distance", { numbers: [{ initial: 3, min: 2.5, max: 6, label: "距离" }], figure: distance.parameters.figure }]]));
  assert.equal(built.distance.error, undefined, built.distance.message);
  // Two sides written: P's holds (below the diameter), Q's has no place; only Q's is left out.
  const two = wire({ ...INSCRIBED.figure, angles: [], points: [...INSCRIBED.figure.points,
    { name: "S", x: "-3", y: "-5" }, { name: "T", x: "3", y: "-5" },
    { name: "Q", from: "O", angle: "30", angle_from: "B", side: "left", on: "line", of: ["S", "T"] }] }, INSCRIBED.numbers);
  const sides = Object.fromEntries(two.parameters.figure.points.map((point) => [point.name, point.side]));
  assert.deepEqual([sides.P, sides.Q], ["right", undefined]);
  assert.deepEqual(two.records.filter((record) => record.reason === "figure_point_settled").map((record) => record.detail),
    ["figure.points[6]: Q's side \"left\" is left out: the figure builds with the side where it has a place"]);
  // n9 is not one of the lesson's numbers: its declaration does not decide that P keeps its angle.
  const n9 = wire({ ...TRANSVERSAL.figure, angles: [], points: [V, U, L, R, { name: "P", from: "V", distance: "n1", angle: "60", on: "line", of: ["L", "R"] }],
    lesson_numbers: [{ number: "n9", is: "angle", points: ["P"] }] }, [{ initial: 3, min: 2.5, max: 6, label: "距离" }]);
  assert.deepEqual([n9.parameters.figure.points[4].distance, n9.parameters.figure.points[4].angle], ["n1", undefined]);
});

test("review of #234: a point added later is settled too, and recorded by its own index", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const figure = ${JSON.stringify({ ...TRANSVERSAL.figure, angles: [] })};
    const plan = structuredClone(retiredCubeCourse);
    plan.numbers = ${JSON.stringify(TRANSVERSAL.numbers)};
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
    drafts[1].moments[0].figure_additions = [{ course_visual: 1, points: [{ name: "Q", from: "V", distance: "3", angle: "180-n1", angle_from: "U", on: "line", of: ["L", "R"] }] }];
    const recorded = [];
    let calls = 0;
    const generated = await api.generateLessonPlanWithModel(async (request) => {
      calls += 1;
      if (calls > 6) throw new Error("unexpected extra model request");
      if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
      return JSON.stringify(drafts[request.section - 1]);
    }, { turn_id: "figure-added-settled", learner_request: "截线", language: "zh-CN" },
      { max_attempts_per_part: 1, on_program_adjustment: (adjustment) => recorded.push(adjustment) });
    console.log(JSON.stringify({ calls, settled: recorded.filter((adjustment) => adjustment.reason === "figure_point_settled").map((adjustment) => adjustment.detail) }));
  `);
  assert.equal(result.settled.length, 1, JSON.stringify(result));
  assert.match(result.settled[0], /points\[0\]: Q lies on a line: keeps its angle "180-n1"; its distance "3" is left out/u);
  assert.doesNotMatch(result.settled[0], /points\[5\]/u);
});

test("Codex review of #234: settling is order-free, keeps the field that builds, and records every change", () => {
  const wire = (figure, numbers) => withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(api.RECIPE_HOOKS.figure.wire_parameters({ figure: ${JSON.stringify(figure)} }, ${JSON.stringify(numbers)})));
  `);
  const [V, U, L, R] = TRANSVERSAL.figure.points;
  const base = { ...TRANSVERSAL.figure, angles: [] };
  const two = [{ initial: 3, min: 2.5, max: 6, label: "距离" }, { initial: 60, min: 30, max: 150, label: "角" }];
  const kept = (result) => { const p = result.parameters.figure.points[4]; return [p.distance ?? null, p.angle ?? null]; };
  // Both declared: the entries' order does not decide.
  const P = { name: "P", from: "V", distance: "3", angle: "60", on: "line", of: ["L", "R"] };
  const forward = wire({ ...base, points: [V, U, L, R, P], lesson_numbers: [{ number: "n1", is: "distance", points: ["P"] }, { number: "n2", is: "angle", points: ["P"] }] }, two);
  const backward = wire({ ...base, points: [V, U, L, R, P], lesson_numbers: [{ number: "n2", is: "angle", points: ["P"] }, { number: "n1", is: "distance", points: ["P"] }] }, two);
  assert.deepEqual(kept(forward), kept(backward));
  // An angle declared with a number in metres does not decide.
  const metres = wire({ ...base, points: [V, U, L, R, { ...P, distance: "n1", angle: "n2" }], lesson_numbers: [{ number: "n2", is: "angle", points: ["P"] }, { number: "n1", is: "distance", points: ["P"] }] },
    [two[0], { ...two[1], unit: "m" }]);
  assert.deepEqual(kept(metres), ["n1", null]);
  // A distance that never reaches the line: its angle is kept, and why is recorded.
  const short = wire({ ...base, points: [V, U, L, R, { ...P, distance: "1" }] }, [two[1]]);
  assert.deepEqual(kept(short), [null, "60"]);
  assert.match(short.records.find((record) => record.reason === "figure_point_settled").detail, /keeps its angle "60", the figure building only with it/u);
  // A stray angle_from on a distance, and a side that means nothing, are left out and recorded.
  const stray = wire({ ...base, points: [V, U, L, R, { name: "P", from: "V", distance: "3", angle_from: "U", side: "right", on: "line", of: ["L", "R"] }] }, [two[0]]);
  assert.deepEqual([stray.parameters.figure.points[4].angle_from, stray.parameters.figure.points[4].side], [undefined, undefined]);
  const details = stray.records.filter((record) => record.reason === "figure_point_settled").map((record) => record.detail).join("\n");
  assert.match(details, /no angle: its angle_from "U" is left out/u);
  assert.match(details, /side "right" means nothing for it/u);
  // Two sides with no place and one that holds: only the two are left out.
  const three = wire({ ...INSCRIBED.figure, angles: [], points: [...INSCRIBED.figure.points,
    { name: "S", x: "-3", y: "-5" }, { name: "T", x: "3", y: "-5" },
    { name: "Q", from: "O", angle: "30", angle_from: "B", side: "left", on: "line", of: ["S", "T"] },
    { name: "W", from: "O", angle: "50", angle_from: "B", side: "left", on: "line", of: ["S", "T"] }] }, INSCRIBED.numbers);
  const sides = Object.fromEntries(three.parameters.figure.points.map((point) => [point.name, point.side]));
  assert.deepEqual([sides.P, sides.Q, sides.W], ["right", undefined, undefined]);
});

test("Codex review of #234: an added point is settled before its fields are checked", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const figure = { frame: "plain", points: [{ name: "V", x: "0", y: "0" }, { name: "L", x: "-4", y: "2" }, { name: "R", x: "4", y: "2" }, { name: "A", x: "n1", y: "0" }], segments: [{ from: "L", to: "R" }, { from: "V", to: "A" }] };
    const plan = structuredClone(retiredCubeCourse);
    plan.numbers = [{ initial: 3, min: 2.5, max: 4, label: "长", unit: "m" }];
    for (const section of plan.sections) {
      for (const moment of section.moments) moment.actions = moment.actions.filter((action) => action.action !== "animate");
      if (section.student_activities) section.student_activities = section.student_activities.filter((activity) => activity.kind !== "number_target" && activity.kind !== "scene3d_view");
      if (!section.student_activities?.length) delete section.student_activities;
      for (const item of section.reusable_items ?? []) if (item.capability === "cube_with_section") item.capability = "figure";
      for (const moment of section.moments) for (const action of moment.actions) {
        if (action.content?.capability === "cube_with_section") action.content = { capability: "figure", parameters: { figure }, numbers: [1] };
      }
    }
    const item = plan.sections[0].reusable_items.findIndex((each) => each.capability === "figure") + 1;
    plan.sections[1].moments[0].actions.push({ action: "card_add", card: { section: 1, item }, parts: { points: [{ name: "P", from: "V", distance: "n1", angle: "n1", on: "line", of: ["L", "R"] }] } });
    try {
      api.compileAndValidateLessonPlan(plan, { language: "zh-CN" });
      console.log(JSON.stringify({ ok: true }));
    } catch (error) {
      console.log(JSON.stringify({ error: error.code, message: error.message }));
    }
  `);
  assert.deepEqual(result, { ok: true }, JSON.stringify(result));
});
