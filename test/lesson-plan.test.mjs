import assert from "node:assert/strict";
import test from "node:test";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";
import { checkNumericAnswer, evaluateMathExpression } from "octos-lesson-language";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const lessonPlanBundle = await build({
  entryPoints: [resolve(root, "src/lesson-plan-api.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  write: false,
  logLevel: "silent",
});
const lessonPlanApi = await import(
  `data:text/javascript;base64,${Buffer.from(lessonPlanBundle.outputFiles[0].contents).toString("base64")}`
);
const {
  LESSON_PLAN_CAPABILITIES,
  LESSON_PLAN_CAPABILITY_NAMES,
  LESSON_PLAN_CAPABILITY_NUMBER_INPUTS,
  LESSON_PLAN_CAPABILITY_REGISTRY,
  LESSON_PLAN_VISUAL_FEATURES,
  LessonPlanError,
  assembleLessonPlan,
  buildLessonPlanAdmissionOutlineJsonSchema,
  buildLessonPlanOutlineJsonSchema,
  buildLessonPlanSectionDraftJsonSchema,
  compileAndValidateLessonPlan,
  compileLessonPlan,
  deriveLessonRequestParts,
  includeWrittenCardsInFocus,
  generateLessonPlanWithModel,
  matchLessonPlanCapability,
  resolveLessonPlan,
  validateLessonPlanOutline,
} = lessonPlanApi;
const {
  sectionModelResponse,
  bootstrapModelResponse,
  bootstrapSectionFromExact,
  modelFormula,
  toModelSectionDraft,
  modelCourseVisualStructure,
  stagedOutline,
  modelActionCollectionNames,
} = modelResponseHelpers(LESSON_PLAN_CAPABILITY_REGISTRY);
import { completeLessonPlanFixtures } from "./lesson-plan-course-fixtures.mjs";
import { modelResponseHelpers } from "./model-responses.mjs";
import { localBoardItem, makeSamplePlanModelCompatible, reusable, samplePlan, staticFunctionTokens } from "./sample-plans.mjs";

// The legacy recipes (route B components have no sample plan: test/route-b-trial.test.mjs holds theirs).
const capabilities = Object.keys(LESSON_PLAN_CAPABILITIES).filter((name) => !LESSON_PLAN_CAPABILITY_REGISTRY[name].route_b);

test("model-facing visual requirements select the unique least-extra installed program", () => {
  assert.equal(
    matchLessonPlanCapability(["unit_circle", "projection", "cartesian_function_curve"]),
    "unit_circle_projection",
  );
  assert.equal(
    matchLessonPlanCapability(["polygon_pieces", "rigid_rearrangement", "area_relation"]),
    "geometric_rearrangement",
  );
  assert.throws(
    () => matchLessonPlanCapability(["solid_3d", "cartesian_function_curve"]),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_UNSUPPORTED_REQUIREMENT",
  );
  assert.equal(
    matchLessonPlanCapability(["unit_circle"]),
    "unit_circle_projection",
  );
  assert.equal(
    matchLessonPlanCapability(["function_surface_3d"]),
    "function_surface_with_section",
  );
  assert.throws(
    () => matchLessonPlanCapability(["section_plane"]),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_CAPABILITY_REQUIREMENTS"
      && /ambiguous between/u.test(error.message),
  );

  const outlineSchema = buildLessonPlanOutlineJsonSchema();
  const visualProperties = outlineSchema.properties.course_visuals.items.properties;
  assert.equal("capability" in visualProperties, false);
  assert.ok("required_features" in visualProperties);
  assert.deepEqual(
    visualProperties.required_features.items.enum,
    LESSON_PLAN_VISUAL_FEATURES,
  );
});

test("the capability registry separates model teaching choices from program execution policy", () => {
  const programOwned = new Set(["samples", "x_min", "x_max", "y_min", "y_max"]);
  for (const [name, capability] of Object.entries(LESSON_PLAN_CAPABILITY_REGISTRY)) {
    assert.equal(
      capability.number_input_policies.length,
      capability.number_inputs.length,
      `${name} number policy count`,
    );
    for (const parameter of capability.model_parameter_names) {
      assert.ok(capability.parameter_names.includes(parameter), `${name}.${parameter}`);
      assert.equal(programOwned.has(parameter), false, `${name}.${parameter}`);
    }
  }
});


test("every registered visual capability has a fixed valid Lesson Plan sample", () => {
  assert.equal(capabilities.length, 27);
  assert.deepEqual([...LESSON_PLAN_CAPABILITY_NAMES].sort(), [...capabilities].sort());
  for (const capability of capabilities) {
    assert.deepEqual(
      LESSON_PLAN_CAPABILITIES[capability],
      LESSON_PLAN_CAPABILITY_REGISTRY[capability].parts,
      capability,
    );
    assert.deepEqual(
      LESSON_PLAN_CAPABILITY_NUMBER_INPUTS[capability],
      LESSON_PLAN_CAPABILITY_REGISTRY[capability].number_inputs,
      capability,
    );
  }
  for (const capability of capabilities) {
    const resolved = resolveLessonPlan(samplePlan(capability));
    assert.equal(
      resolved.sections[0].reusable_items[0].target_id,
      "section-01-moment-01-item-01",
      capability,
    );
    assert.equal(
      resolved.references.at(-1).target_id,
      "section-01-moment-01-item-01",
      capability,
    );
  }
});

test("all fixed capability samples compile through the complete OLL validation pipeline", () => {
  const expectedKinds = {
    function_plot: ["plot"],
    unit_circle_projection: ["geometry", "plot"],
    circle_and_arc: ["geometry"],
    circle_polygon_bounds: ["geometry"],
    spring_and_mass: ["geometry", "plot"],
    function_surface_with_section: ["scene3d"],
    implicit_surface_with_section: ["scene3d"],
    coordinate_circle: ["geometry"],
    rectangle_unit_square_array: ["geometry"],
    geometric_rearrangement: ["geometry"],
    circle_area_rearrangement: ["geometry", "geometry"],
    process_diagram: ["diagram"],
    number_line: ["number_line"],
    number_line_compare: ["number_line"],
    number_line_solution: ["number_line"],
    number_line_rounding: ["number_line"],
    number_line_steps: ["number_line"],
    solid_3d: ["scene3d"],
    base_ten_trade: ["base_ten_trade"],
    place_value_chart: ["place_value_chart"],
    place_value_trade: ["place_value_trade"],
    make_ten: ["make_ten"],
    place_value_times_ten: ["place_value_times_ten"],
    place_value_compare: ["place_value_compare"],
    figure: ["geometry"],
    right_triangle_leg: ["geometry"],
    point_mirror_in_axis: ["geometry"],
  };
  for (const capability of capabilities) {
    const compiled = compileAndValidateLessonPlan(samplePlan(capability));
    assert.equal(compiled.lesson.steps.length, 2, capability);
    assert.ok(compiled.lesson.steps[0].beats[0].actions.length >= 2, capability);
    const writtenKinds = compiled.lesson.steps[0].beats[0].actions
      .filter((action) => action.do === "write")
      .map((action) => action.kind);
    assert.deepEqual(writtenKinds, expectedKinds[capability], capability);
  }
  assert.deepEqual(Object.keys(expectedKinds).sort(), [...capabilities].sort());
});

test("polygon bounds is a separate capability with integral side count, no angle interaction", () => {
  assert.equal(matchLessonPlanCapability(["inscribed_regular_polygon", "circumscribed_regular_polygon", "perimeter_bounds"]), "circle_polygon_bounds");
  const plan = samplePlan("circle_polygon_bounds");
  Object.assign(plan.numbers[0], { initial: 6, min: 6, max: 96, label: "多边形边数", unit: "边", student_control: {kind:"slider", step:.45} });
  plan.sections[0].student_activities[0].value = 47.7;
  plan.sections[0].moments[0].actions.find(a=>a.action === "animate").end_value = 95.7;
  const compiled = compileAndValidateLessonPlan(plan);
  assert.equal(compiled.lesson.lesson.tasks[0].completion.value, 48);
  const geometry = compiled.lesson.steps[0].beats[0].actions.find(a=>a.do==="write" && a.kind==="geometry").content;
  assert.equal(compiled.lesson.lesson.variables[0].control.step, 1);
  assert.equal(geometry.regular_polygons.length, 2);
  assert.deepEqual(geometry.regular_polygons.map(p=>p.relation), ["inscribed", "circumscribed"]);
  assert.ok(geometry.points.every(p=>!p.interaction));
  assert.equal(geometry.arcs, undefined);
  assert.ok(geometry.bindings.every(b=>b.target.endsWith(".sides") && b.expression==="round(number_01)"));
  assert.equal(geometry.circles[0].radius, 2);
});

test("a complete lesson compiles a cylinder as an implicit surface instead of a paraboloid", () => {
  const plan = samplePlan("implicit_surface_with_section");
  const parameters = plan.sections[0].moments[0].actions[0].content.parameters;
  parameters.expression = "x^2+y^2";
  parameters.level = 1;
  parameters.section_axis = "z";

  const compiled = compileAndValidateLessonPlan(plan);
  const scene = compiled.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "scene3d",
  );

  assert.ok(scene);
  assert.equal(scene.content.objects.length, 1);
  assert.equal(scene.content.objects[0].kind, "implicit_surface");
  assert.equal(scene.content.objects[0].expression, "x^2+y^2");
  assert.equal(scene.content.objects[0].level, 1);
  assert.equal(scene.content.sections[0].axis, "z");
  assert.equal(scene.content.sections[0].display, "plane_and_intersection");
  assert.deepEqual(scene.content.bindings, [{
    target: "section.value",
    expression: "number_01",
  }]);
});

test("the program expands an implicit sphere viewport until the whole surface fits", () => {
  const plan = samplePlan("implicit_surface_with_section");
  const parameters = plan.sections[0].moments[0].actions[0].content.parameters;
  parameters.expression = "x^2+y^2+z^2";
  parameters.level = 9;
  parameters.section_axis = "z";

  const compiled = compileAndValidateLessonPlan(plan);
  const scene = compiled.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "scene3d",
  );
  const surface = scene.content.objects[0];
  for (const range of [surface.x_range, surface.y_range, surface.z_range]) {
    assert.ok(range.min < -3, "the negative sphere boundary must fit");
    assert.ok(range.max > 3, "the positive sphere boundary must fit");
    assert.ok(range.max < 4, "the viewport should remain close enough to read the sphere");
  }
});

test("an unbounded cylinder keeps a finite independent-axis viewport", () => {
  const plan = samplePlan("implicit_surface_with_section");
  const parameters = plan.sections[0].moments[0].actions[0].content.parameters;
  parameters.expression = "x^2+y^2";
  parameters.level = 1;
  parameters.section_axis = "z";

  const compiled = compileAndValidateLessonPlan(plan);
  const scene = compiled.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "scene3d",
  );
  const surface = scene.content.objects[0];
  assert.ok(surface.x_range.min < -1 && surface.x_range.max > 1);
  assert.ok(surface.y_range.min < -1 && surface.y_range.max > 1);
  assert.deepEqual(surface.z_range, { min: -2, max: 2 });
});

test("process diagrams cannot advertise a numeric control they do not implement", () => {
  const plan = samplePlan("process_diagram");
  plan.numbers = [{
    initial: 0,
    min: 0,
    max: 1,
    label: "fake progress",
    student_control: { kind: "slider", step: 0.1 },
  }];
  plan.sections[0].moments[0].actions[0].content.numbers = [1];
  plan.sections[0].moments[0].actions.push({
    action: "animate",
    number: 1,
    end_value: 1,
  });
  assert.throws(
    () => compileAndValidateLessonPlan(plan),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_COMPILER_CONTROL_LIMIT",
  );
});

test("mentioning a variable without changing the visual is still rejected", () => {
  const plan = samplePlan("function_plot");
  plan.sections[0].moments[0].actions[0].content.parameters = {
    expression_tokens: [
      { kind: "input" },
      { kind: "number", number: 1 },
      { kind: "number", number: 1 },
      { kind: "operator", operator: "subtract" },
      { kind: "operator", operator: "add" },
    ],
  };
  assert.throws(
    () => compileAndValidateLessonPlan(plan),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_COMPILED_NO_EFFECT"
      && /does not change/.test(error.message),
  );
});

test("coordinate circle radius controls are compiled into a real visual binding", () => {
  const compiled = compileAndValidateLessonPlan(samplePlan("coordinate_circle"));
  const geometry = compiled.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "geometry",
  );
  assert.deepEqual(geometry.content.bindings, [
    { target: "circle.radius", expression: "number_01" },
  ]);
});

test("unit-square rectangle arrays compile rows, columns, and two integer controls", () => {
  const plan = samplePlan("coordinate_circle");
  plan.title = "Rectangle area from unit squares";
  plan.numbers = [
    {
      initial: 5,
      min: 1,
      max: 8,
      label: "columns / length",
      student_control: { kind: "slider", step: 0.25 },
    },
    {
      initial: 3,
      min: 1,
      max: 8,
      label: "rows / width",
      student_control: { kind: "slider", step: 0.25 },
    },
  ];
  plan.sections[0].reusable_items[0].capability = "rectangle_unit_square_array";
  const visual = plan.sections[0].moments[0].actions.find(
    (action) => action.action === "create" && action.kind === "visual",
  );
  visual.content = {
    capability: "rectangle_unit_square_array",
    parameters: { title: "5 × 3 unit-square rectangle" },
    numbers: [1, 2],
  };
  plan.sections[0].moments[0].actions.find(
    (action) => action.action === "animate",
  ).end_value = 6;
  plan.sections[0].student_activities = [
    {
      kind: "number_target",
      prompt: "Set the length to 6.",
      number_controls: [{ number: 1, controls: ["slider"] }],
      value: 6,
      tolerance: 0.1,
      hints: ["Move the length slider."],
    },
    {
      kind: "number_target",
      prompt: "Set the width to 4.",
      number_controls: [{ number: 2, controls: ["slider"] }],
      value: 4,
      tolerance: 0.1,
      hints: ["Move the width slider."],
    },
  ];

  const compiled = compileAndValidateLessonPlan(plan);
  const geometry = compiled.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "geometry",
  );
  assert.equal(compiled.lesson.lesson.variables[0].control.step, 1);
  assert.equal(compiled.lesson.lesson.variables[1].control.step, 1);
  assert.equal(geometry.content.polygons[0].as, "interior");
  assert.equal(geometry.content.segments.filter((segment) => segment.as.startsWith("column-")).length, 9);
  assert.equal(geometry.content.segments.filter((segment) => segment.as.startsWith("row-")).length, 9);
  assert.ok(geometry.content.bindings.some(
    (binding) => binding.target === "boundary-top-right.x" && binding.expression === "number_01",
  ));
  assert.ok(geometry.content.bindings.some(
    (binding) => binding.target === "boundary-top-right.y" && binding.expression === "number_02",
  ));
  assert.deepEqual(
    compiled.lesson.lesson.tasks.map((task) => task.allowed_operations[0].variable),
    ["number_01", "number_02"],
  );
});

test("geometric rearrangement moves congruent pieces with deterministic bindings", () => {
  const compiled = compileAndValidateLessonPlan(samplePlan("geometric_rearrangement"));
  const geometry = compiled.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "geometry",
  );
  assert.equal(geometry.content.bindings.length, 26);
  const piece2Y = geometry.content.bindings.find(
    (binding) => binding.target === "piece-2-point-1.y",
  );
  const piece3X = geometry.content.bindings.find(
    (binding) => binding.target === "piece-3-point-1.x",
  );
  assert.equal(evaluateMathExpression(piece2Y.expression, { number_01: 1 }), 2);
  assert.equal(evaluateMathExpression(piece3X.expression, { number_01: 1 }), 3);
});

test("every registered rearrangement recipe preserves each rigid piece at every progress value", () => {
  for (const construction of LESSON_PLAN_CAPABILITY_REGISTRY
    .geometric_rearrangement.parameter_options.construction) {
    const plan = samplePlan("geometric_rearrangement");
    plan.sections[0].moments[0].actions[0].content.parameters = {
      construction,
      leg_a: 3,
      leg_b: 2,
    };
    const compiled = compileAndValidateLessonPlan(plan);
    const geometry = compiled.lesson.steps[0].beats[0].actions.find(
      (action) => action.do === "write" && action.kind === "geometry",
    );
    const bindings = new Map(geometry.content.bindings.map((binding) => [binding.target, binding.expression]));
    const pointByAlias = new Map(geometry.content.points.map((point) => [point.as, point]));
    assert.ok(geometry.content.polygons.length >= 3, construction);

    for (const polygon of geometry.content.polygons.filter((candidate) => candidate.as.startsWith("piece-"))) {
      const coordinatesAt = (progress) => polygon.points.map((pointAlias) => {
        const point = pointByAlias.get(pointAlias);
        const xExpression = bindings.get(`${pointAlias}.x`);
        const yExpression = bindings.get(`${pointAlias}.y`);
        return [
          xExpression ? evaluateMathExpression(xExpression, { number_01: progress }) : point.x,
          yExpression ? evaluateMathExpression(yExpression, { number_01: progress }) : point.y,
        ];
      });
      const sideLengthsAt = (progress) => {
        const coordinates = coordinatesAt(progress);
        return coordinates.map(([x, y], index) => {
          const [nextX, nextY] = coordinates[(index + 1) % coordinates.length];
          return Math.hypot(nextX - x, nextY - y);
        });
      };
      const baseline = sideLengthsAt(0);
      for (const progress of [0.25, 0.5, 0.75, 1]) {
        const current = sideLengthsAt(progress);
        current.forEach((length, index) => {
          assert.ok(Math.abs(length - baseline[index]) < 1e-9, `${construction}/${polygon.as}/${progress}`);
        });
      }
    }
    if (construction === "triangle_to_rectangle") {
      assert.ok([...bindings.values()].some((expression) => expression.includes("cos(")));
      assert.ok([...bindings.values()].some((expression) => expression.includes("sin(")));
    }
  }
});

test("circle and arc converts degree controls to radians and binds radius to every dependent shape", () => {
  const plan = samplePlan("circle_and_arc");
  plan.numbers = [
    {
      initial: 60,
      min: 1,
      max: 360,
      label: "圆心角 n",
      unit: "度",
      student_control: { kind: "slider", step: 1 },
    },
    {
      initial: 5,
      min: 1,
      max: 10,
      label: "半径 r",
      unit: "cm",
      student_control: { kind: "slider", step: 0.5 },
    },
  ];
  const create = plan.sections[0].moments[0].actions[0];
  create.content.numbers = [1, 2];
  plan.sections[0].moments[0].actions[2].end_value = 120;
  plan.sections[0].student_activities[0].number_controls = [{ number: 2, controls: ["slider"] }];
  plan.sections[0].student_activities[0].value = 6;

  const compiled = compileAndValidateLessonPlan(plan);
  const geometry = compiled.lesson.steps[0].beats[0].actions
    .find((action) => action.do === "write" && action.kind === "geometry").content;
  const movingPoint = geometry.points.find((point) => point.as === "moving-point");
  assert.ok(Math.abs(movingPoint.x - 2.5) < 1e-9);
  assert.ok(Math.abs(movingPoint.y - (5 * Math.sqrt(3)) / 2) < 1e-9);
  assert.deepEqual(
    movingPoint.interaction,
    { kind: "angle_control", variable: "number_01", center: "center" },
    "direct dragging must write back using the variable's declared angle unit",
  );
  assert.equal(geometry.axes.x.max, 12.5);
  assert.deepEqual(
    geometry.bindings,
    [
      { target: "moving-point.x", expression: "number_02*cos((number_01)*pi/180)" },
      { target: "moving-point.y", expression: "number_02*sin((number_01)*pi/180)" },
      { target: "arc.end_angle", expression: "(number_01)*pi/180" },
      { target: "circle.radius", expression: "number_02" },
      { target: "arc.radius", expression: "number_02" },
    ],
  );
});

test("unit circle projection keeps degree controls in range across both linked views", () => {
  const plan = samplePlan("unit_circle_projection");
  plan.numbers = [{
    initial: 85,
    min: 0,
    max: 360,
    label: "旋转角度",
    unit: "度",
    student_control: { kind: "slider", step: 1 },
  }];
  plan.sections[0].moments[0].actions[0].content.numbers = [1];
  plan.sections[0].moments[0].actions[2].end_value = 178;
  plan.sections[0].student_activities[0].value = 90;
  plan.sections[0].student_activities[0].tolerance = 1;

  const compiled = compileAndValidateLessonPlan(plan);
  const writes = compiled.lesson.steps[0].beats[0].actions.filter((action) => action.do === "write");
  const geometry = writes.find((action) => action.kind === "geometry").content;
  const plot = writes.find((action) => action.kind === "plot").content;
  assert.deepEqual(geometry.bindings, [
    { target: "moving-point.x", expression: "cos((number_01)*pi/180)" },
    { target: "moving-point.y", expression: "sin((number_01)*pi/180)" },
    { target: "projection-foot.x", expression: "cos((number_01)*pi/180)" },
    { target: "angle.end_angle", expression: "(number_01)*pi/180" },
  ]);
  assert.deepEqual(plot.bindings, [
    { target: "moving-point.x", expression: "(number_01)*pi/180" },
    { target: "moving-point.y", expression: "sin((number_01)*pi/180)" },
  ]);

  for (const degrees of [0, 1, 85, 90, 178, 180, 270, 359, 360]) {
    const radians = degrees * Math.PI / 180;
    const value = (bindings, target) => evaluateMathExpression(
      bindings.find((binding) => binding.target === target).expression,
      { number_01: degrees },
    );
    const circleX = value(geometry.bindings, "moving-point.x");
    const circleY = value(geometry.bindings, "moving-point.y");
    const projectionX = value(geometry.bindings, "projection-foot.x");
    const arcEnd = value(geometry.bindings, "angle.end_angle");
    const plotX = value(plot.bindings, "moving-point.x");
    const plotY = value(plot.bindings, "moving-point.y");
    assert.ok(Math.abs(circleX - Math.cos(radians)) < 1e-9, `circle x at ${degrees}°`);
    assert.ok(Math.abs(circleY - Math.sin(radians)) < 1e-9, `circle y at ${degrees}°`);
    assert.ok(Math.abs(projectionX - Math.cos(radians)) < 1e-9, `projection at ${degrees}°`);
    assert.ok(Math.abs(arcEnd - radians) < 1e-9, `arc at ${degrees}°`);
    assert.ok(Math.abs(plotX - radians) < 1e-9, `plot x at ${degrees}°`);
    assert.ok(Math.abs(plotY - Math.sin(radians)) < 1e-9, `plot y at ${degrees}°`);
    assert.ok(plotX >= plot.axes.x.min && plotX <= plot.axes.x.max, `plot point visible at ${degrees}°`);
  }
});

test("installed visual capabilities normalize executable numeric ranges without a model retry", () => {
  // (The teaching cube's case left with cube_with_section, retired 2026-11-18; solid_3d makes its own slider.)
  const surface = structuredClone(completeLessonPlanFixtures.paraboloid_section);
  Object.assign(surface.numbers[0], { min: -100, max: 100, initial: 50 });
  const compiledSurface = compileAndValidateLessonPlan(surface).lesson;
  assert.deepEqual(
    {
      min: compiledSurface.lesson.variables[0].min,
      max: compiledSurface.lesson.variables[0].max,
      initial: compiledSurface.lesson.variables[0].initial,
    },
    { min: 0, max: 8, initial: 8 },
  );

  const radius = samplePlan("coordinate_circle");
  Object.assign(radius.numbers[0], { min: -5, max: 5, initial: -2 });
  const compiledRadius = compileAndValidateLessonPlan(radius).lesson.lesson.variables[0];
  assert.ok(compiledRadius.min > 0);
  assert.ok(compiledRadius.initial >= compiledRadius.min);
});

test("a slider cannot expose an impractical number of indistinguishable steps", () => {
  const plan = samplePlan("function_plot");
  plan.numbers[0] = {
    initial: 1,
    min: 1,
    max: 10_000,
    label: "sample index",
    student_control: { kind: "slider", step: 1 },
  };
  plan.sections[0].moments[0].actions.find(
    (action) => action.action === "animate",
  ).end_value = 2;
  plan.sections[0].student_activities[0].value = 2;
  assert.throws(
    () => compileAndValidateLessonPlan(plan),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_CONTROL_RESOLUTION",
  );

  const outline = {
    version: "0.1",
    title: "数值控件检查",
    goals: ["检查滑杆分辨率"],
    numbers: [plan.numbers[0]],
    sections: [{ purpose: "展示数值", allowed_capabilities: [] }],
    close: { summary: "检查完成" },
  };
  assert.throws(
    () => validateLessonPlanOutline(outline),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_CONTROL_RESOLUTION"
      && error.path === "$lessonPlanOutline.numbers[0].student_control.step",
  );
});

test("spring phase uses the same degree-to-radian rule as other angular visuals", () => {
  const plan = samplePlan("spring_and_mass");
  plan.numbers = [{
    initial: 180,
    min: 0,
    max: 360,
    label: "振动相位",
    unit: "度",
    student_control: { kind: "slider", step: 1 },
  }];
  plan.sections[0].moments[0].actions[2].end_value = 270;
  plan.sections[0].student_activities[0].value = 90;
  plan.sections[0].student_activities[0].tolerance = 1;

  const compiled = compileAndValidateLessonPlan(plan);
  const writes = compiled.lesson.steps[0].beats[0].actions.filter((action) => action.do === "write");
  const geometry = writes.find((action) => action.kind === "geometry").content;
  const plot = writes.find((action) => action.kind === "plot").content;
  assert.deepEqual(geometry.bindings, [
    { target: "mass.x", expression: "cos((number_01)*pi/180)" },
    { target: "force-tip.x", expression: "0.5*cos((number_01)*pi/180)" },
  ]);
  assert.deepEqual(plot.bindings, [
    { target: "moving-point.x", expression: "(number_01)*pi/180" },
    { target: "moving-point.y", expression: "cos((number_01)*pi/180)" },
  ]);
  assert.ok(Math.abs(geometry.points.find((point) => point.as === "mass").x + 1) < 1e-9);
  assert.ok(Math.abs(plot.points.find((point) => point.as === "moving-point").x - Math.PI) < 1e-9);
});

test("equivalent visuals in later sections reuse the first rendered board item", () => {
  const plan = samplePlan("circle_and_arc");
  plan.numbers.push({
    initial: 5,
    min: 1,
    max: 10,
    label: "radius",
    student_control: { kind: "slider", step: 0.5 },
  });
  plan.sections[1].moments.push({
    narration: "继续观察同一个圆。",
    actions: [{
      action: "create",
      kind: "visual",
      role: "same_circle_again",
      content: {
        capability: "circle_and_arc",
        parameters: { title: "换了标题但结构与状态相同" },
        numbers: [1, 2],
      },
      placement: { relation: "new_region" },
    }],
  });

  const compiled = compileAndValidateLessonPlan(plan);
  const writes = compiled.lesson.steps.flatMap((step) => step.beats)
    .flatMap((beat) => beat.actions)
    .filter((action) => action.do === "write" && action.kind === "geometry");
  assert.equal(writes.length, 1);
  assert.ok(writes[0].content.bindings.some((binding) =>
    binding.target === "circle.radius" && binding.expression === "number_02"));
  assert.deepEqual(compiled.lesson.steps[1].beats[1].actions, [{
    do: "focus",
    targets: ["section-01-moment-01-item-01"],
    intent: "继续观察已有的同一画面",
  }]);
});

test("presentation-only changes do not duplicate any current cross-subject visual capability", () => {
  for (const capability of capabilities) {
    const plan = samplePlan(capability);
    const baselineLesson = compileAndValidateLessonPlan(structuredClone(plan)).lesson;
    const baselineVisualWrites = baselineLesson.steps.flatMap((step) => step.beats)
      .flatMap((beat) => beat.actions)
      .filter((action) => action.do === "write"
        && ["plot", "geometry", "scene3d", "diagram", "number_line"].includes(action.kind));
    const original = plan.sections[0].moments[0].actions[0].content;
    const duplicate = structuredClone(original);
    duplicate.parameters = {
      ...(duplicate.parameters ?? {}),
      title: "A different title and viewing setup",
      ...(["function_plot", "function_surface_with_section"].includes(capability)
        ? { x_min: -9, x_max: 7, y_min: -8, y_max: 12 }
        : {}),
      ...(capability === "function_surface_with_section" ? { samples: 18 } : {}),
    };
    plan.sections[0].moments.push({
      narration: "Continue using the same teaching object.",
      delivery: "patient",
      actions: [{
        action: "create",
        kind: "visual",
        role: "same_object_with_different_presentation",
        content: duplicate,
        placement: { relation: "new_region" },
      }],
    });
    const lesson = compileAndValidateLessonPlan(plan).lesson;
    const visualWrites = lesson.steps.flatMap((step) => step.beats)
      .flatMap((beat) => beat.actions)
      .filter((action) => action.do === "write"
        && ["plot", "geometry", "scene3d", "diagram", "number_line"].includes(action.kind));
    assert.equal(visualWrites.length, baselineVisualWrites.length, capability);
  }
});

test("an explicit comparison may keep two otherwise equivalent views separate", () => {
  const plan = samplePlan("function_plot");
  plan.sections[0].moments.push({
    narration: "Compare a second view side by side.",
    delivery: "careful",
    actions: [{
      action: "create",
      kind: "visual",
      role: "comparison_view",
      content: {
        capability: "function_plot",
        parameters: { title: "Detailed comparison", expression: "x^3", sample_x_numbers: [1], x_min: -1, x_max: 1 },
        numbers: [1],
      },
      placement: { relation: "new_region" },
      distinct_visual: true,
    }],
  });
  const lesson = compileAndValidateLessonPlan(plan).lesson;
  const plots = lesson.steps.flatMap((step) => step.beats)
    .flatMap((beat) => beat.actions)
    .filter((action) => action.do === "write" && action.kind === "plot");
  assert.equal(plots.length, 2);
});

test("a comparison label cannot turn a presentation-only change into a second visual", () => {
  const plan = samplePlan("function_plot");
  const duplicate = structuredClone(plan.sections[0].moments[0].actions[0].content);
  duplicate.parameters = {
    ...(duplicate.parameters ?? {}),
    title: "Only the title and viewport changed",
    x_min: -20,
    x_max: 20,
  };
  plan.sections[0].moments.push({
    narration: "Compare this second view.",
    delivery: "careful",
    actions: [{
      action: "create",
      kind: "visual",
      role: "invalid_comparison_view",
      content: duplicate,
      placement: { relation: "new_region" },
      distinct_visual: true,
    }],
  });

  assert.throws(
    () => compileAndValidateLessonPlan(plan),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_COURSE_VISUAL",
  );
});

test("an animated or assessed number must drive at least one visual", () => {
  const plan = samplePlan("circle_and_arc");
  plan.sections[0].moments[0].actions[0].content.numbers = [];
  assert.throws(
    () => compileAndValidateLessonPlan(plan),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_UNBOUND_NUMBER",
  );

  const staticMultiNumberPlot = structuredClone(completeLessonPlanFixtures.quadratic_translation);
  const visual = staticMultiNumberPlot.sections[0].moments[0].actions[0].content;
  delete visual.parameters.expression_tokens;
  visual.parameters.expression = "x^2";
  visual.parameters.sample_x_numbers = [1, 2];
  staticMultiNumberPlot.sections[0].purpose = "观察两点";
  staticMultiNumberPlot.sections[0].moments[0].narration = "通过两个滑块观察 A、B 两个采样点。";
  const compiled = compileAndValidateLessonPlan(staticMultiNumberPlot);
  const plot = compiled.lesson.steps[0].beats[0].actions.find(action => action.kind === "plot");
  assert.equal(plot.content.points.length, 2);
  assert.equal(plot.content.measurement, "secant");
});

test("seven complete previously tested courses compile without model-authored identity", () => {
  // Eight until 2026-11-18: the cube-and-section course left with cube_with_section (retiredCubeCourse).
  assert.equal(Object.keys(completeLessonPlanFixtures).length, 7);
  for (const [name, plan] of Object.entries(completeLessonPlanFixtures)) {
    const compiled = compileAndValidateLessonPlan(plan);
    assert.equal(compiled.lesson.steps.length, 3, name);
    assert.equal(compiled.lesson.steps[1].beats[0].say.includes("保留刚才的画面"), true, name);
    assert.equal(compiled.lesson.lesson.variables[0].as, "number_01", name);
    assert.equal(compiled.lesson.close.focus[0], "section-01-moment-01-item-01", name);
  }
  assert.deepEqual(
    compileAndValidateLessonPlan(completeLessonPlanFixtures.natural_log_origin).lesson.lesson.adaptation.strategies,
    ["先用反函数建立直觉，再用面积定义解释运算规律"],
  );
});

test("quadratic translation uses h and k to move the entire compiled curve", () => {
  const compiled = compileAndValidateLessonPlan(completeLessonPlanFixtures.quadratic_translation).lesson;
  assert.deepEqual(
    compiled.lesson.variables.map((variable) => variable.as),
    ["number_01", "number_02"],
  );
  const plot = compiled.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  );
  const expression = plot.content.curves[0].expression;
  assert.equal(plot.content.points, undefined, "h and k must drive the curve, not a detached moving point");
  assert.equal(plot.content.bindings, undefined);
  for (const [h, k] of [[0, 0], [2, -1], [-3, 4], [5, -5]]) {
    assert.equal(
      evaluateMathExpression(expression, { x: h, number_01: h, number_02: k }),
      k,
      `the vertex must be (${h}, ${k})`,
    );
    assert.equal(
      evaluateMathExpression(expression, { x: h + 1, number_01: h, number_02: k }),
      k + 1,
      "translation must preserve the parabola's shape",
    );
  }
  assert.equal(compiled.lesson.tasks.length, 2);
  assert.deepEqual(
    compiled.lesson.tasks.map((task) => task.completion.expression),
    ["number_01", "number_02"],
  );
  assert.deepEqual(
    compiled.lesson.tasks.map((task) => task.completion.value),
    [2, -1],
  );
});

test("quadratic translation remains correct across deterministic random parameter combinations", () => {
  const compiled = compileAndValidateLessonPlan(completeLessonPlanFixtures.quadratic_translation).lesson;
  const plot = compiled.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  );
  const expression = plot.content.curves[0].expression;
  let state = 0x51a7c0de;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };

  for (let index = 0; index < 200; index += 1) {
    const h = -5 + random() * 10;
    const k = -5 + random() * 10;
    const offset = -6 + random() * 12;
    const variables = { x: h + offset, number_01: h, number_02: k };
    const actual = evaluateMathExpression(expression, variables);
    const expected = offset ** 2 + k;
    assert.ok(
      Math.abs(actual - expected) < 1e-9,
      `case ${index}: expected (${h} + ${offset} - ${h})^2 + ${k} = ${expected}, got ${actual}`,
    );

    const left = evaluateMathExpression(expression, {
      x: h - Math.abs(offset),
      number_01: h,
      number_02: k,
    });
    const right = evaluateMathExpression(expression, {
      x: h + Math.abs(offset),
      number_01: h,
      number_02: k,
    });
    assert.ok(Math.abs(left - right) < 1e-9, `case ${index}: translation must preserve symmetry`);
  }
});

test("a function curve supports exactly the declared maximum of four numeric parameters", () => {
  const plan = samplePlan("function_plot");
  plan.numbers = Array.from({ length: 4 }, (_, index) => ({
    initial: 0,
    min: -1,
    max: 1,
    label: `parameter ${index + 1}`,
    student_control: { kind: "slider", step: 0.1 },
  }));
  plan.sections[0].moments[0].actions[0].content.numbers = [1, 2, 3, 4];
  plan.sections[0].moments[0].actions[0].content.parameters = {
    expression_tokens: [
      { kind: "input" },
      { kind: "number", number: 1 },
      { kind: "operator", operator: "add" },
      { kind: "number", number: 2 },
      { kind: "operator", operator: "add" },
      { kind: "number", number: 3 },
      { kind: "operator", operator: "add" },
      { kind: "number", number: 4 },
      { kind: "operator", operator: "add" },
    ],
  };

  const compiled = compileAndValidateLessonPlan(plan).lesson;
  const plot = compiled.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  );
  assert.equal(
    evaluateMathExpression(plot.content.curves[0].expression, {
      x: 10,
      number_01: 1,
      number_02: 2,
      number_03: 3,
      number_04: 4,
    }),
    20,
  );
  assert.equal(compiled.lesson.variables.length, 4);

  const tooMany = structuredClone(plan);
  tooMany.numbers.push({
    initial: 0,
    min: -1,
    max: 1,
    label: "parameter 5",
    student_control: { kind: "slider", step: 0.1 },
  });
  tooMany.sections[0].moments[0].actions[0].content.numbers.push(5);
  tooMany.sections[0].moments[0].actions[0].content.parameters.expression_tokens.push(
    { kind: "number", number: 5 },
    { kind: "operator", operator: "add" },
  );
  assert.throws(
    () => compileAndValidateLessonPlan(tooMany),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_COMPILER_CONTROL_LIMIT",
  );
});

test("one function plot can render several static explicit curves without inventing controls", () => {
  const plan = samplePlan("function_plot");
  delete plan.numbers;
  delete plan.sections[0].moments[0].actions[0].content.numbers;
  plan.sections[0].moments[0].actions[0].content.parameters = {
    expressions: ["x", "x^2", "sin(x)"],
    curve_labels: ["y = x", "y = x^2", "y = sin(x)"],
  };
  plan.sections[0].moments[0].actions = plan.sections[0].moments[0].actions.filter(
    (action) => action.action !== "animate",
  );
  delete plan.sections[0].student_activities;

  const compiled = compileAndValidateLessonPlan(plan).lesson;
  const plot = compiled.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  );
  assert.deepEqual(
    plot.content.curves.map((curve) => [curve.expression, curve.label]),
    [
      ["x", "y = x"],
      ["x^2", "y = x^2"],
      ["sin(x)", "y = sin(x)"],
    ],
  );
  assert.equal(plot.content.points, undefined);
  assert.equal(compiled.lesson.variables, undefined);
});

test("the mathematical structure distinguishes a moving point from a changing curve", () => {
  const pointPlan = samplePlan("function_plot");
  const pointPlot = compileAndValidateLessonPlan(pointPlan).lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  );
  assert.equal(pointPlot.content.curves[0].expression, "x^2");
  assert.equal(pointPlot.content.points[0].as, "moving-point");

  const curvePlan = samplePlan("function_plot");
  curvePlan.sections[0].moments[0].actions[0].content.parameters = {
    expression_tokens: [
      { kind: "number", number: 1 },
      { kind: "input" },
      { kind: "literal", value: 2 },
      { kind: "operator", operator: "power" },
      { kind: "operator", operator: "multiply" },
    ],
  };
  const curvePlot = compileAndValidateLessonPlan(curvePlan).lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  );
  assert.match(curvePlot.content.curves[0].expression, /number_01/u);
  assert.equal(curvePlot.content.points, undefined);
});

test("a function plot never silently falls back to an unrelated quadratic", () => {
  const plan = samplePlan("function_plot");
  delete plan.sections[0].moments[0].actions[0].content.parameters.expression;
  assert.throws(
    () => compileAndValidateLessonPlan(plan),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_EXPRESSION"
      && /explicit mathematical expression/u.test(error.message),
  );
});

test("the compiler expands a plot axis to keep a moving point visible", () => {
  const plan = samplePlan("function_plot");
  plan.numbers[0] = {
    initial: 1,
    min: 1,
    max: 100,
    label: "sample index",
    student_control: { kind: "slider", step: 1 },
  };
  plan.sections[0].moments[0].actions[0].content.parameters = {
    expression: "(1+1/x)^x",
    sample_x_numbers: [1],
    x_min: 1,
    x_max: 4,
    y_min: 1,
    y_max: 3,
  };
  plan.sections[0].moments[0].actions.find(
    (action) => action.action === "animate",
  ).end_value = 2;
  plan.sections[0].student_activities[0].value = 2;
  const plot = compileAndValidateLessonPlan(plan).lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  ).content;
  // The initial point and the animation endpoint are shown; the unvisited slider end (100) is not.
  assert.ok(plot.axes.x.min <= 1 && plot.axes.x.max >= 2 && plot.axes.x.max < 100, JSON.stringify(plot.axes.x));
  assert.equal(plot.axes.follow_samples, true);
  assert.equal(plot.points[0].x, 1);
  assert.equal(plot.bindings[0].expression, "number_01");
});

test("a lesson number cannot silently replace the horizontal-axis input", () => {
  const plan = samplePlan("function_plot");
  plan.sections[0].moments[0].actions[0].content.parameters = {
    expression_tokens: [
      { kind: "literal", value: 1 },
      { kind: "literal", value: 1 },
      { kind: "number", number: 1 },
      { kind: "operator", operator: "divide" },
      { kind: "operator", operator: "add" },
      { kind: "number", number: 1 },
      { kind: "operator", operator: "power" },
    ],
  };
  assert.throws(
    () => compileAndValidateLessonPlan(plan),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_PLOT_INPUT",
  );
});

test("a one-variable sequence curve uses x while the lesson number moves one point", () => {
  const plan = samplePlan("function_plot");
  plan.numbers[0] = {
    initial: 1,
    min: 1,
    max: 100,
    label: "sample index n",
    student_control: { kind: "slider", step: 1 },
  };
  plan.sections[0].moments[0].actions[0].content.parameters = {
    expression: "(1+1/x)^x",
    sample_x_numbers: [1],
    x_min: 1,
    x_max: 100,
    y_min: 1.9,
    y_max: 2.8,
  };
  plan.sections[0].moments[0].actions.find(
    (action) => action.action === "animate",
  ).end_value = 100;
  plan.sections[0].student_activities[0].value = 100;

  const plot = compileAndValidateLessonPlan(plan).lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  ).content;
  assert.equal(plot.curves[0].expression, "(1+1/x)^x");
  assert.deepEqual(plot.bindings, [
    { target: "moving-point.x", expression: "number_01" },
    { target: "moving-point.y", expression: "(1+1/number_01)^number_01", hide_when_undefined: true },
  ]);
});

test("canonical function tokens can describe a one-variable sequence without turning the slider into a curve parameter", () => {
  const plan = samplePlan("function_plot");
  plan.numbers[0] = {
    initial: 1,
    min: 1,
    max: 100,
    label: "复利结算次数 n",
    student_control: { kind: "slider", step: 1 },
  };
  plan.sections[0].moments[0].actions[0].content.parameters = {
    expression_tokens: [
      { kind: "literal", value: 1 },
      { kind: "literal", value: 1 },
      { kind: "input" },
      { kind: "operator", operator: "divide" },
      { kind: "operator", operator: "add" },
      { kind: "input" },
      { kind: "operator", operator: "power" },
    ],
    sample_x_numbers: [1],
    x_min: 1,
    x_max: 100,
    y_min: 1.9,
    y_max: 2.8,
  };
  plan.sections[0].moments[0].actions.find(
    (action) => action.action === "animate",
  ).end_value = 100;
  plan.sections[0].student_activities[0].value = 100;

  const plot = compileAndValidateLessonPlan(plan).lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  ).content;
  assert.equal(plot.curves[0].expression, "((1)+((1)/(x)))^(x)");
  assert.deepEqual(plot.bindings, [
    { target: "moving-point.x", expression: "number_01" },
    { target: "moving-point.y", expression: "((1)+((1)/(number_01)))^(number_01)", hide_when_undefined: true },
  ]);
});

test("independently generated section drafts assemble by numeric position, not by names or completion order", () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers,
    course_visuals: [{
      capability: "unit_circle_projection",
      create_section: 1,
      use_sections: [1, 2, 3],
      relation: "primary",
      reusable_item: 1,
    }],
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2, 3] }],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual")
        .map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: plan.close,
  };
  const drafts = plan.sections.map(({ moments, student_activities }, index) => ({
    version: "0.1",
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  })).reverse();
  const assembled = assembleLessonPlan(outline, drafts);
  assert.deepEqual(assembled, plan);
  const compiled = compileAndValidateLessonPlan(assembled);
  assert.equal(compiled.lesson.steps[0].key, "section-01");
  assert.equal(compiled.lesson.steps[2].key, "section-03");

  assert.throws(
    () => assembleLessonPlan(outline, drafts.slice(1)),
    (error) => error instanceof LessonPlanError && error.code === "LESSON_PLAN_SECTION_DRAFTS",
  );
  const duplicate = structuredClone(drafts);
  duplicate[0].section = duplicate[1].section;
  assert.throws(
    () => assembleLessonPlan(outline, duplicate),
    (error) => error instanceof LessonPlanError && error.code === "LESSON_PLAN_SECTION_DRAFTS",
  );

  const unstableClose = structuredClone(outline);
  unstableClose.close.focus = [{ source: "local_board_item", moment: 1, item: 1 }];
  assert.throws(
    () => assembleLessonPlan(unstableClose, drafts),
    (error) => error instanceof LessonPlanError && error.code === "LESSON_PLAN_OUTLINE_REFERENCE",
  );
});

test("model-facing outline and section schemas stay small, flat, and free of business identity fields", () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers,
    course_visuals: [{
      capability: "unit_circle_projection",
      create_section: 1,
      use_sections: [1, 2, 3],
      relation: "primary",
      reusable_item: 1,
    }],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual")
        .map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: plan.close,
  };
  const outlineSchema = buildLessonPlanOutlineJsonSchema(1);
  const admissionOutlineSchema = buildLessonPlanAdmissionOutlineJsonSchema(1);
  const firstSectionSchema = buildLessonPlanSectionDraftJsonSchema(outline, 1);
  const textOnlySectionSchema = buildLessonPlanSectionDraftJsonSchema(outline, 2);
  const encoded = JSON.stringify({
    outlineSchema,
    admissionOutlineSchema,
    firstSectionSchema,
    textOnlySectionSchema,
  });
  assert.equal(encoded.includes("anyOf"), false);
  assert.equal(encoded.includes("oneOf"), false);
  assert.equal(encoded.includes("exclusiveMinimum"), false);
  assert.equal(encoded.includes("minLength"), false);
  assert.equal(encoded.includes("maxLength"), false);
  assert.equal(encoded.includes("minItems"), false);
  assert.equal(encoded.includes("maxItems"), false);
  assert.ok(JSON.stringify(outlineSchema).length < 8_000);
  assert.ok(JSON.stringify(firstSectionSchema).length < 16_000);

  const forbiddenKeys = new Set(["id", "as", "key", "target", "targets", "anchor", "variable", "bindings", "from", "to"]);
  const visit = (value) => {
    if (!value || typeof value !== "object") return;
    if (value.properties) {
      for (const key of Object.keys(value.properties)) assert.equal(forbiddenKeys.has(key), false, key);
      for (const required of value.required ?? []) assert.equal(required in value.properties, true, required);
    }
    for (const child of Object.values(value)) visit(child);
  };
  visit(outlineSchema);
  visit(firstSectionSchema);
  assert.equal("version" in outlineSchema.properties, false);
  assert.equal("request_part" in outlineSchema.properties.request_coverage.items.properties, false);
  assert.equal("create_section" in outlineSchema.properties.course_visuals.items.properties, false);
  assert.equal("version" in firstSectionSchema.properties, false);
  assert.equal("section" in firstSectionSchema.properties, false);
  const requiredVisual = firstSectionSchema.properties.course_visual_creates
    .properties.visual_1;
  assert.ok(firstSectionSchema.required.includes("course_visual_creates"));
  assert.ok(firstSectionSchema.properties.course_visual_creates.required.includes("visual_1"));
  assert.equal("capability" in requiredVisual.properties.content.properties, false);
  assert.equal("role" in requiredVisual.properties, false);
  assert.equal("placement" in requiredVisual.properties, false);
  const modelMoment = firstSectionSchema.properties.moments.items.properties;
  assert.equal("role" in modelMoment.math_creates.items.properties, false);
  assert.equal("placement" in modelMoment.math_creates.items.properties, false);
  assert.equal("role" in modelMoment.note_creates.items.properties, false);
  assert.equal("placement" in modelMoment.note_creates.items.properties, false);
  assert.equal("references" in modelMoment.focuses.items.properties, false);
  assert.equal("reference" in modelMoment.points.items.properties, false);
  assert.equal(
    outlineSchema.properties.numbers.items.properties.initial.$ref,
    "#/$defs/modelDecimal",
  );
  assert.equal("student_control" in outlineSchema.properties.numbers.items.properties, false);
  assert.equal(
    firstSectionSchema.properties.moments.items.properties.animations.items.properties.end_value.$ref,
    "#/$defs/modelDecimal",
  );
  assert.deepEqual(outlineSchema.$defs.modelDecimal.required, ["mantissa", "scale"]);
  const firstVisualParameters = requiredVisual.properties.content.properties.parameters.properties;
  assert.deepEqual(Object.keys(firstVisualParameters).sort(), ["projection", "title"]);
  for (const programOwnedKey of [
    "samples", "x_min", "x_max", "y_min", "y_max",
    "angular_tolerance_degrees", "zoom_tolerance_percent",
    "hint_after_attempts", "easing", "align", "gap",
  ]) {
    assert.equal(encoded.includes(`\"${programOwnedKey}\"`), false, programOwnedKey);
  }
  const textOnlyActions = textOnlySectionSchema.properties.moments.items.properties;
  assert.equal("visual_creates" in textOnlyActions, false);
  assert.ok("math_creates" in textOnlyActions);

  const drafts = plan.sections.map(({ moments, student_activities }, index) => ({
    version: "0.1",
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const invalid = structuredClone(drafts);
  invalid[0].moments[0].actions[0].content.capability = "cube_with_section";
  assert.throws(
    () => assembleLessonPlan(outline, invalid),
    (error) => error instanceof LessonPlanError && error.code === "LESSON_PLAN_CAPABILITY",
  );
});

test("formal section generation cannot assign reusable board positions", () => {
  const outlineSchema = buildLessonPlanOutlineJsonSchema();
  const modelReusable = outlineSchema.properties.sections.items.properties.reusable_items.items;
  assert.deepEqual(modelReusable.properties.kind.enum, ["board_item"]);
  assert.deepEqual(modelReusable.properties.board_kind.enum, ["math", "note"]);

  const outline = {
    version: "0.1",
    title: "几何重排",
    goals: ["解释面积关系"],
    numbers: [{ initial: 0, min: 0, max: 1, student_control: { kind: "slider", step: 0.01 } }],
    course_visuals: [{
      capability: "geometric_rearrangement",
      create_section: 2,
      use_sections: [2, 3],
      relation: "primary",
      reusable_item: 3,
    }],
    sections: [
      { purpose: "提出问题", allowed_capabilities: [], reusable_items: [] },
      {
        purpose: "完成重排",
        allowed_capabilities: ["geometric_rearrangement"],
        reusable_items: [
          { kind: "board_item", board_kind: "math" },
          { kind: "board_item", board_kind: "note" },
          { kind: "board_item", board_kind: "visual", capability: "geometric_rearrangement" },
        ],
      },
      { purpose: "总结", allowed_capabilities: [], reusable_items: [] },
    ],
    close: { summary: "面积保持不变。", focus: [{ source: "reusable", section: 2, item: 3 }] },
  };
  const schema = buildLessonPlanSectionDraftJsonSchema(outline, 2);
  assert.ok(schema.required.includes("reusable_board_creates"));
  assert.deepEqual(schema.properties.reusable_board_creates.required, ["item_1", "item_2"]);
  assert.deepEqual(
    Object.keys(schema.properties.reusable_board_creates.properties.item_1.properties.content.properties),
    ["latex"],
  );
  assert.deepEqual(
    Object.keys(schema.properties.reusable_board_creates.properties.item_2.properties.content.properties).sort(),
    ["items", "title"],
  );
  assert.equal(
    "reusable_item" in schema.properties.moments.items.properties.math_creates.items.properties,
    false,
  );
  assert.equal(
    "reusable_item" in schema.properties.moments.items.properties.note_creates.items.properties,
    false,
  );
});

test("every numbered request part must be taught or explicitly rejected", () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers,
    request_coverage: [
      { request_part: 1, treatment: "teach", sections: [1, 2] },
      { request_part: 2, treatment: "unsupported", sections: [], reason: "not available in this capability set" },
    ],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual")
        .map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: plan.close,
  };
  outline.course_visuals = [{
    capability: "unit_circle_projection",
    create_section: 1,
    use_sections: [1, 2, 3],
    relation: "primary",
    reusable_item: 1,
  }];
  assert.doesNotThrow(() => validateLessonPlanOutline(outline, 2));

  const missing = structuredClone(outline);
  missing.request_coverage.pop();
  assert.throws(
    () => validateLessonPlanOutline(missing, 2),
    (error) => error instanceof LessonPlanError && error.code === "LESSON_PLAN_REQUEST_COVERAGE",
  );

  const duplicated = structuredClone(outline);
  duplicated.request_coverage[1].request_part = 1;
  assert.throws(
    () => validateLessonPlanOutline(duplicated, 2),
    (error) => error instanceof LessonPlanError && error.code === "LESSON_PLAN_REQUEST_COVERAGE",
  );
});

test("model outline lowering completes omitted trailing request coverage without another outline call", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, drafts);
  outline.request_coverage = [{ treatment: "teach", sections: [1] }];
  const calls = [];

  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push({ label: request.label, section: request.section });
    if (request.label === "lesson-plan-bootstrap") {
      return bootstrapModelResponse(request, outline, drafts[0]);
    }
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-complete-omitted-request-coverage",
    learner_request: "先解释单位圆。再说明正弦投影。最后让我拖到最高点。",
    request_parts: ["先解释单位圆", "再说明正弦投影", "最后让我拖到最高点"],
  });

  assert.deepEqual(calls, [
    { label: "lesson-plan-bootstrap", section: undefined },
    { label: "lesson-plan-section", section: 2 },
    { label: "lesson-plan-section", section: 3 },
  ]);
  assert.deepEqual(generated.outline.request_coverage, [
    { request_part: 1, treatment: "teach", sections: [1] },
    { request_part: 2, treatment: "teach", sections: [2] },
    { request_part: 3, treatment: "teach", sections: [3] },
  ]);
});

test("a second course visual with the same capability requires an explicit comparison", () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers,
    course_visuals: [
      {
        capability: "unit_circle_projection",
        create_section: 1,
        use_sections: [1, 2, 3],
        relation: "primary",
        reusable_item: 1,
      },
      {
        capability: "unit_circle_projection",
        create_section: 1,
        use_sections: [1, 2, 3],
        relation: "supporting",
        related_visual: 1,
        reusable_item: 2,
      },
    ],
    sections: plan.sections.map(({ purpose, reusable_items, moments }, index) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual")
        .map((action) => action.content.capability))],
      reusable_items: index === 0
        ? [...(reusable_items ?? []), {
          kind: "board_item",
          board_kind: "visual",
          capability: "unit_circle_projection",
        }]
        : (reusable_items ?? []),
    })),
    close: plan.close,
  };

  assert.throws(
    () => validateLessonPlanOutline(outline),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_COURSE_VISUAL"
      && error.path === "$lessonPlanOutline.course_visuals[1]",
  );
  outline.course_visuals[1].relation = "comparison";
  assert.doesNotThrow(() => validateLessonPlanOutline(outline));
});

test("learner requests are split only at stable sequencing boundaries", () => {
  assert.deepEqual(
    deriveLessonRequestParts("请结合单位圆和 y=sin x 的函数图像，解释旋转如何变成周期波动。"),
    ["请结合单位圆和 y=sin x 的函数图像，解释旋转如何变成周期波动"],
  );
  assert.deepEqual(
    deriveLessonRequestParts("请用可旋转的正方体帮我理解顶点、棱和面。再展示一个水平截面，让我从不同角度观察，最后让我转到俯视方向。"),
    [
      "请用可旋转的正方体帮我理解顶点、棱和面",
      "再展示一个水平截面，让我从不同角度观察",
      "最后让我转到俯视方向",
    ],
  );
  assert.deepEqual(
    deriveLessonRequestParts("请解释自然对数的由来和推导方式。"),
    ["请解释自然对数的由来和推导方式"],
  );
});

test("changing model prose does not change program-assigned identity", () => {
  const first = samplePlan("unit_circle_projection");
  const second = structuredClone(first);
  second.title = "A completely different title";
  second.sections[0].moments[0].narration = "Different words and no shared visual name.";
  second.sections[1].moments[0].narration = "Changed again.";

  const firstResolved = resolveLessonPlan(first);
  const secondResolved = resolveLessonPlan(second);
  assert.deepEqual(firstResolved.numbers, secondResolved.numbers);
  assert.deepEqual(firstResolved.sections, secondResolved.sections);
  assert.deepEqual(
    firstResolved.references.map((item) => item.target_id),
    secondResolved.references.map((item) => item.target_id),
  );
});

test("a later section can return to a visual without using a model-authored name", () => {
  const resolved = resolveLessonPlan(samplePlan("function_plot"));
  const oldVisualReferences = resolved.references.filter(
    (item) => item.path.includes("sections[1]")
      && item.target_id === "section-01-moment-01-item-01",
  );
  assert.ok(oldVisualReferences.length >= 3);
});

test("ordered actions preserve same-moment create, connect, then emphasize", () => {
  const plan = samplePlan("coordinate_circle");
  plan.sections[0].moments[0].actions = [
    {
      action: "create",
      kind: "visual",
      role: "circle",
      content: { capability: "coordinate_circle", numbers: [1] },
      placement: { relation: "new_region" },
      reusable_item: 1,
    },
    {
      action: "create",
      kind: "text",
      role: "explanation",
      content: { text: "radius" },
      placement: { relation: "right_of", reference: localBoardItem(1, 1) },
    },
    {
      action: "connect",
      from_ref: localBoardItem(1, 1),
      to_ref: localBoardItem(1, 2),
      relation: "explains",
    },
    {
      action: "emphasize",
      reference: { source: "local_connection", moment: 1, item: 1 },
      emphasis: "focus",
    },
  ];
  const resolved = resolveLessonPlan(plan);
  assert.equal(resolved.sections[0].moments[0].connection_ids[0], "section-01-moment-01-connection-01");

  const invalid = structuredClone(plan);
  const emphasize = invalid.sections[0].moments[0].actions.pop();
  invalid.sections[0].moments[0].actions.splice(2, 0, emphasize);
  assert.throws(
    () => resolveLessonPlan(invalid),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_REFERENCE",
  );
});

test("model-authored business identity is rejected anywhere inside visual parameters", () => {
  const plan = samplePlan("function_plot");
  plan.sections[0].moments[0].actions[0].content.parameters = {
    style: { node_id: "model-chosen-id" },
  };
  assert.throws(
    () => resolveLessonPlan(plan),
    (error) => error instanceof LessonPlanError
      && error.code === "LESSON_PLAN_MODEL_ID",
  );
});

test("future reusable references, unfilled slots, and unknown capability parts fail clearly", async (t) => {
  await t.test("future section", () => {
    const plan = samplePlan("function_plot");
    plan.sections[0].moments[0].actions[0].placement = {
      relation: "near",
      reference: reusable(2, 1),
    };
    assert.throws(
      () => resolveLessonPlan(plan),
      (error) => error instanceof LessonPlanError
        && error.code === "LESSON_PLAN_REFERENCE_ORDER",
    );
  });

  await t.test("unfilled slot", () => {
    const plan = samplePlan("function_plot");
    delete plan.sections[0].moments[0].actions[0].reusable_item;
    assert.throws(
      () => resolveLessonPlan(plan),
      (error) => error instanceof LessonPlanError
        && error.code === "LESSON_PLAN_REUSABLE_UNFILLED",
    );
  });

  await t.test("unknown semantic part", () => {
    const plan = samplePlan("function_plot");
    plan.sections[1].moments[0].actions[0].reference.part = {
      kind: "capability",
      role: "a_part_that_does_not_exist",
    };
    assert.throws(
      () => resolveLessonPlan(plan),
      (error) => error instanceof LessonPlanError
        && error.code === "LESSON_PLAN_PART",
    );
  });
});

test("the data contract supports more than one numeric state without names", () => {
  const plan = samplePlan("function_surface_with_section");
  plan.numbers.push({ initial: 1, min: 0, max: 4, label: "second value" });
  plan.sections[0].moments[0].actions[0].content.numbers = [1, 2];
  const resolved = resolveLessonPlan(plan);
  assert.deepEqual(resolved.numbers, [
    { index: 1, variable_id: "number_01" },
    { index: 2, variable_id: "number_02" },
  ]);
});

test("identical executable student tasks from separate sections are emitted once", () => {
  const plan = structuredClone(completeLessonPlanFixtures.square_function);
  const duplicated = structuredClone(plan.sections[2].student_activities[0]);
  plan.sections[1].student_activities = [duplicated];
  const compiled = compileAndValidateLessonPlan(plan);
  assert.equal(compiled.lesson.lesson.tasks.length, 1);
  assert.equal(compiled.lesson.lesson.tasks[0].completion.value, 2);
});

test("host-provided board references are validated separately from generated identity", () => {
  const plan = samplePlan("process_diagram");
  plan.sections[0].moments[0].actions.unshift({
    action: "point_at",
    reference: { source: "host", reference: 1 },
  });
  const resolved = resolveLessonPlan(plan, {
    host_references: [{ target_id: "existing-board-node", type: "node" }],
  });
  assert.equal(resolved.references[0].target_id, "existing-board-node");
  assert.equal(resolved.references[0].authoring_alias, "host-01");
});

test("host-provided board items remain read-only", () => {
  const plan = samplePlan("process_diagram");
  plan.sections[0].moments[0].actions.push({
    action: "revise",
    reference: { source: "host", reference: 1 },
    kind: "text",
    content: { text: "不应覆盖旧白板内容" },
    reason: "验证只读边界",
  });
  assert.throws(
    () => resolveLessonPlan(plan, { host_references: [{ target_id: "existing-board-node", type: "node" }] }),
    (error) => error?.code === "LESSON_PLAN_ACTION_TARGET" && /read-only/.test(error.message),
  );
});

test("the compiler covers all current OLL write kinds and action kinds in one deterministic matrix", () => {
  const boardItem = (item, part) => ({
    source: "local_board_item",
    moment: 1,
    item,
    ...(part ? { part: { kind: "capability", role: part } } : {}),
  });
  const plan = {
    version: "0.1",
    title: "完整 OLL 动作与板书矩阵",
    goals: ["验证数据结构完整性"],
    numbers: [
      { initial: 0, min: -2, max: 3, student_control: { kind: "slider", step: 0.5 } },
      { initial: 1, min: 0, max: 2, student_control: { kind: "slider", step: 0.5 } },
    ],
    sections: [{
      purpose: "依次创建并操作所有当前 OLL 能力",
      reusable_items: [
        { kind: "board_item", board_kind: "visual", capability: "coordinate_circle" },
        { kind: "board_item", board_kind: "visual", capability: "function_plot" },
        { kind: "connection" },
        { kind: "group" },
      ],
      moments: [{
        narration: "按顺序创建十种板书，再执行全部九类动作。",
        actions: [
          { action: "create", kind: "text", role: "definition", content: { text: "普通文字" }, placement: { relation: "new_region" } },
          { action: "create", kind: "math", role: "derivation", content: { latex: "a^2+b^2=c^2" }, placement: { relation: "below", reference: boardItem(1) } },
          { action: "create", kind: "shape", role: "diagram", content: { text: "方向箭头" }, placement: { relation: "right_of", reference: boardItem(1) } },
          { action: "create", kind: "note", role: "conclusion", content: { title: "结论", items: ["第一项", "第二项"] }, placement: { relation: "below", reference: boardItem(2) } },
          { action: "create", kind: "table", role: "example", content: { columns: ["x", "y"], rows: [[0, 0], [1, 1]] }, placement: { relation: "right_of", reference: boardItem(4) } },
          { action: "create", kind: "image", role: "example", content: { resource: 1, alt: "受控测试图片" }, placement: { relation: "below", reference: boardItem(4) } },
          { action: "create", kind: "visual", role: "diagram", content: { capability: "process_diagram", parameters: { steps: ["观察", "计算", "验证"] } }, placement: { relation: "right_of", reference: boardItem(6) } },
          { action: "create", kind: "visual", role: "diagram", content: { capability: "coordinate_circle", parameters: {}, numbers: [2] }, placement: { relation: "below", reference: boardItem(6) }, reusable_item: 1 },
          { action: "create", kind: "visual", role: "diagram", content: { capability: "function_plot", parameters: { expression: "x^2", sample_x_numbers: [1] }, numbers: [1] }, placement: { relation: "right_of", reference: boardItem(8) }, reusable_item: 2 },
          { action: "create", kind: "visual", role: "diagram", content: { capability: "solid_3d", parameters: { solids: [{ shape: "box", length: 2, width: 2, height: 2 }], interaction: "cut" } }, placement: { relation: "below", reference: boardItem(8) } },
          { action: "revise", reference: boardItem(1), kind: "text", content: { text: "修订后的普通文字" }, reason: "补充说明" },
          { action: "connect", from_ref: boardItem(8, "circle"), to_ref: boardItem(9, "primary_curve"), relation: "compares_with", label: "图形比较", reusable_item: 3 },
          { action: "group", role: "comparison", label: "二维图形组", members: [boardItem(8), boardItem(9)], reusable_item: 4 },
          { action: "emphasize", reference: { source: "local_connection", moment: 1, item: 1 }, emphasis: "focus" },
          { action: "point_at", reference: { source: "host", reference: 1, part: { kind: "index", index: 1 } } },
          { action: "teacher_expression", expression: "encouraging" },
          { action: "animate", number: 1, end_value: 2, easing: "linear", duration_intent: "brief" },
          { action: "focus", references: [{ source: "local_group", moment: 1, item: 1 }, boardItem(10)], intent: "展示动作矩阵", timing: "after_speech" },
        ],
      }],
      student_activities: [{
        kind: "number_target",
        prompt: "调整两个数，使它们的和等于 2.5。",
        number_controls: [
          { number: 1, controls: ["slider"] },
          { number: 2, controls: ["slider"] },
        ],
        expression: [
          { kind: "number", number: 1 },
          { kind: "number", number: 2 },
          { kind: "operator", operator: "add" },
        ],
        value: 2.5,
        tolerance: 0.01,
        hints: ["两个滑杆都可以调整。"],
      }],
    }],
    close: {
      summary: "完成所有当前板书和动作的验证。",
      focus: [
        { source: "reusable", section: 1, item: 4 },
        { source: "host", reference: 1 },
      ],
    },
  };
  const compiled = compileAndValidateLessonPlan(plan, {
    image_resources: [{ asset_id: "asset-matrix-01" }],
    host_references: [{
      target_id: "existing-node-id",
      type: "node",
      parts: ["existing-fragment-id"],
    }],
    board_context: { board_id: "existing-board", revision: 3 },
  });
  const actions = compiled.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions);
  assert.deepEqual(
    new Set(actions.filter((action) => action.do === "write").map((action) => action.kind)),
    new Set(["text", "math", "shape", "note", "table", "image", "diagram", "geometry", "plot", "scene3d"]),
  );
  assert.deepEqual(
    new Set(actions.map((action) => action.do)),
    new Set(["write", "revise", "emphasize", "connect", "group", "focus", "point", "expression", "animate"]),
  );
  assert.equal(compiled.lesson.lesson.tasks[0].completion.expression, "(number_01)+(number_02)");
  // A3: the last formula, text or note the last section writes is named after the outline's own close.
  assert.deepEqual(compiled.lesson.close.focus, [
    "section-01-moment-01-group-01",
    "host-01",
    "section-01-moment-01-item-04",
  ]);
});

test("the staged model path generates sections in order and repairs only the invalid section", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers,
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2, 3] }],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual")
        .map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: plan.close,
  };
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: "0.1",
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  Object.assign(outline, modelCourseVisualStructure(plan, drafts));
  drafts[0].moments[0].animations.push({
    number: 1,
    end_value: 1,
    duration_intent: "brief",
    easing: "linear",
    timing: "during_speech",
  });
  drafts[0].number_activities.push({
    ...structuredClone(drafts[2].number_activities[0]),
    prompt: "请把角度调到 1.5 rad。",
    success_message: "角度已经调到 1.5 rad。",
    value_mantissa: 1_500_000,
    value_scale: 6,
  });
  // The model-facing contract can identify a reusable item from the current
  // section after creating it. The program must lower that positional
  // reference to the actual local item instead of treating it as a future
  // reference.
  drafts[0].moments[0].focuses[0].references = [{
    source: "reusable",
    section: 1,
    moment: 0,
    item: 1,
    host_reference: 0,
  }];
  drafts[0].course_visual_creates.visual_1.content.numbers = [];
  drafts[0].moments.push({
    narration: "继续观察刚才的画面。",
    delivery: "patient",
    ...Object.fromEntries(modelActionCollectionNames.map((name) => [name, []])),
  });
  // Presentation hints are allowed to be imprecise without making the course
  // structurally invalid. An impossible local item and capability part must
  // fall back to the latest valid visual, with the invalid part removed.
  drafts[1].moments[0].points[0].reference = {
    source: "local_board_item",
    section: 0,
    moment: 0,
    item: 999,
    host_reference: 0,
    part: { kind: "capability", role: "not-a-real-part", index: 0 },
  };
  // A probabilistic model may accidentally choose the current value as the
  // target. That is a mechanically meaningless task, so lowering must select
  // a reachable alternative without another model request.
  drafts[2].number_activities[0].value_mantissa = 0;
  drafts[2].number_activities[0].value_scale = 0;
  const calls = [];
  let active = 0;
  let peakActive = 0;
  let sectionTwoCalls = 0;
  const playablePrefixes = [];
  const rejectedParts = [];
  const modelOutline = structuredClone(outline);
  modelOutline.request_coverage = [
    { request_part: 1, treatment: "teach", sections: [1, 2, 3] },
    { request_part: 2, treatment: "teach", sections: [2] },
    { request_part: 3, treatment: "teach", sections: [3] },
  ];
  modelOutline.numbers = modelOutline.numbers.map((number) => ({
    ...number,
    initial: String(number.initial),
    min: String(number.min),
    max: String(number.max),
    ...(number.student_control ? {
      student_control: { ...number.student_control, step: String(number.student_control.step) },
    } : {}),
  }));
  modelOutline.request_coverage[0].reason = "";
  modelOutline.numbers[0].unit = "";
  // Simulate an old or out-of-contract model response with an unusably fine
  // step. The program must replace this mechanical value without asking the
  // model to repair any section.
  modelOutline.numbers[0].student_control.step = "0.000000001";
  modelOutline.close.focus = [{ source: "reusable", section: 99, item: 99 }];
  const model = async (request) => {
    active += 1;
    peakActive = Math.max(peakActive, active);
    calls.push(request);
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 2));
    active -= 1;
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, modelOutline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(modelOutline);
    const section = request.section;
    if (section === 2) {
      sectionTwoCalls += 1;
      if (sectionTwoCalls === 1) {
        const invalid = structuredClone(drafts[1]);
        invalid.section = 99;
        return JSON.stringify(invalid);
      }
    }
    return JSON.stringify(drafts[section - 1]);
  };
  const generated = await generateLessonPlanWithModel(model, {
    turn_id: "turn-lesson-plan-staged",
    learner_request: "请结合单位圆和正弦函数图像解释旋转如何变成周期波动。再说明关键角度，最后让我拖动到最高点。",
  }, {
    on_rejected_part: (event) => rejectedParts.push(event),
    on_playable_prefix: ({ completed_sections, compiled }) => {
      playablePrefixes.push({ completed_sections, step_count: compiled.lesson.steps.length });
    },
  });
  assert.equal(peakActive, 1);
  assert.equal(generated.model_calls, 4);
  assert.equal(sectionTwoCalls, 2);
  assert.deepEqual(calls.map((call) => call.label), [
    "lesson-plan-bootstrap",
    "lesson-plan-section",
    "lesson-plan-section",
    "lesson-plan-section",
  ]);
  const repairedSectionCall = calls.filter((call) => call.label === "lesson-plan-section"
    && call.section === 2).at(-1);
  assert.match(repairedSectionCall.prompt, /previous_validation_error/u);
  const sectionTwoPrompt = JSON.parse(repairedSectionCall.prompt);
  assert.equal(
    "number_state_at_start" in sectionTwoPrompt.course_and_section,
    false,
    "runtime number state belongs to the compiler/player, not the model prompt",
  );
  assert.equal(generated.lesson.steps.length, 3);
  assert.equal(typeof generated.outline.numbers[0].initial, "number");
  assert.ok(
    (generated.outline.numbers[0].max - generated.outline.numbers[0].min)
      / generated.outline.numbers[0].student_control.step <= 1_000,
  );
  assert.notEqual(generated.outline.numbers[0].student_control.step, 0.000000001);
  assert.equal("unit" in generated.outline.numbers[0], false);
  assert.equal("reason" in generated.outline.request_coverage[0], false);
  const outlineRequestParts = JSON.parse(calls[0].prompt).request_parts;
  assert.deepEqual(outlineRequestParts, [
    "请结合单位圆和正弦函数图像解释旋转如何变成周期波动",
    "再说明关键角度",
    "最后让我拖动到最高点",
  ]);
  assert.deepEqual(JSON.parse(calls[0].prompt).visual_recipe_columns, ["features", "numbers", "purpose"]);
  const bootstrapPrompt = JSON.parse(calls[0].prompt);
  assert.equal(bootstrapPrompt.first_section_to_write, 1);
  assert.match(bootstrapPrompt.first_section_rule, /outline is authoritative/u);
  assert.ok(generated.outline.close.focus.length > 0);
  for (const reference of generated.outline.close.focus) {
    assert.equal(reference.source, "reusable");
    assert.ok(reference.section <= generated.outline.sections.length);
    assert.ok(reference.item <= generated.outline.sections[reference.section - 1].reusable_items.length);
  }
  assert.deepEqual(playablePrefixes, [
    { completed_sections: 1, step_count: 1 },
    { completed_sections: 2, step_count: 2 },
    { completed_sections: 3, step_count: 3 },
  ]);
  assert.equal(rejectedParts.length, 1);
  assert.equal(rejectedParts[0].label, "lesson-plan-section");
  assert.equal(rejectedParts[0].section, 2);
  assert.equal(rejectedParts[0].attempt, 1);
  assert.equal(rejectedParts[0].error.code, "LESSON_PLAN_SECTION_DRAFTS");
  assert.deepEqual(generated.drafts[0].moments[0].actions.find((action) => action.action === "focus").references, [
    { source: "local_board_item", moment: 1, item: 1 },
  ]);
  assert.deepEqual(generated.drafts[0].moments[0].actions.find((action) => (
    action.action === "create" && action.kind === "visual"
  )).content.numbers, [1]);
  assert.deepEqual(generated.drafts[0].moments[1].actions, [{
    action: "focus",
    references: [{ source: "local_board_item", moment: 1, item: 1 }],
    intent: "继续观察当前画面",
    timing: "after_speech",
  }]);
  assert.deepEqual(generated.drafts[1].moments[0].actions.find((action) => action.action === "point_at").reference, {
    source: "reusable",
    section: 1,
    item: 1,
  });
  // A3 (owner, 2026-12-18): a target the number starts at stays the model's target; the task's practice starts away
  // from it (at the end of the range farther from it), and the lesson's own starting value is unchanged.
  assert.equal(generated.drafts[2].student_activities[0].value, generated.outline.numbers[0].initial);
  assert.ok(generated.drafts[2].student_activities[0].tolerance > 0);
  const task = generated.lesson.lesson.tasks.find((entry) => entry.as === "section-03-task-01");
  assert.equal(task.completion.value, 0);
  const variable = generated.lesson.lesson.variables.find((entry) => entry.as === task.completion.expression);
  assert.equal(variable.initial, 0);
  assert.deepEqual(task.start.variables, [variable.as]);
  assert.ok(Math.abs(task.start.values[variable.as] - variable.max) < 1e-9 && task.start.values[variable.as] <= variable.max);
});

test("sections are requested, repaired, and published independently", async (t) => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const buildModelParts = () => {
    const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
      version: "0.1",
      section: index + 1,
      moments,
      ...(student_activities ? { student_activities } : {}),
    }));
    const outline = {
      version: plan.version,
      title: plan.title,
      goals: plan.goals,
      numbers: plan.numbers.map((number) => ({
        ...number,
        initial: String(number.initial),
        min: String(number.min),
        max: String(number.max),
        ...(number.student_control ? {
          student_control: { ...number.student_control, step: String(number.student_control.step) },
        } : {}),
      })),
      request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2, 3] }],
      sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
        purpose,
        allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
          .filter((action) => action.action === "create" && action.kind === "visual")
          .map((action) => action.content.capability))],
        ...(reusable_items ? { reusable_items } : {}),
      })),
      close: { summary: plan.close.summary },
    };
    Object.assign(outline, modelCourseVisualStructure(plan, drafts));
    return { outline, drafts };
  };

  await t.test("one request per section is published in section order", async () => {
    const { outline, drafts } = buildModelParts();
    const completed = [];
    const published = [];
    const rejected = [];
    let active = 0;
    let peakActive = 0;
    const generated = await generateLessonPlanWithModel(async (request) => {
      if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
      if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
      active += 1;
      peakActive = Math.max(peakActive, active);
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 2));
      active -= 1;
      completed.push(request.section);
      return JSON.stringify(drafts[request.section - 1]);
    }, {
      turn_id: "turn-concurrent-sections",
      learner_request: "请结合单位圆和正弦函数图像解释旋转如何变成周期波动。",
      request_parts: ["请结合单位圆和正弦函数图像解释旋转如何变成周期波动。"],
    }, {
      on_playable_prefix: ({ completed_sections }) => published.push(completed_sections),
      on_rejected_part: (event) => rejected.push(event),
    });
    assert.equal(peakActive, 1);
    assert.equal(generated.model_calls, 3);
    assert.deepEqual(completed, [2, 3]);
    assert.deepEqual(published, [1, 2, 3]);
    assert.deepEqual(rejected, []);
  });

  await t.test("a missing fixed course visual repairs only its owning section", async () => {
    const { outline, drafts } = buildModelParts();
    const calls = [];
    const rejected = [];
    const generated = await generateLessonPlanWithModel(async (request) => {
      if (request.label === "lesson-plan-bootstrap") {
        const invalid = structuredClone(drafts[0]);
        delete invalid.course_visual_creates.visual_1;
        return bootstrapModelResponse(request, outline, invalid);
      }
      if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
      calls.push({ label: request.label, section: request.section });
      return JSON.stringify(drafts[request.section - 1]);
    }, {
      turn_id: "turn-missing-fixed-course-visual",
      learner_request: "请结合单位圆和正弦函数图像解释旋转如何变成周期波动。",
      request_parts: ["请结合单位圆和正弦函数图像解释旋转如何变成周期波动。"],
    }, {
      on_rejected_part: (event) => rejected.push(event),
    });

    assert.equal(generated.model_calls, 4);
    assert.deepEqual(calls, [
      { label: "lesson-plan-section", section: 1 },
      { label: "lesson-plan-section", section: 2 },
      { label: "lesson-plan-section", section: 3 },
    ]);
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].section, 1);
    assert.equal(rejected[0].error.code, "LESSON_PLAN_COURSE_VISUAL");
    assert.equal(generated.lesson.steps.length, 3);
  });

  await t.test("a malformed section response retries only that section", async () => {
    const { outline, drafts } = buildModelParts();
    const calls = [];
    const published = [];
    let sectionTwoCalls = 0;
    await generateLessonPlanWithModel(async (request) => {
      if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
      if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
      calls.push({ label: request.label, section: request.section });
      if (request.section === 2 && sectionTwoCalls++ === 0) {
        return "not-json";
      }
      return JSON.stringify(drafts[request.section - 1]);
    }, {
      turn_id: "turn-section-response-retry",
      learner_request: "请结合单位圆和正弦函数图像解释旋转如何变成周期波动。",
      request_parts: ["请结合单位圆和正弦函数图像解释旋转如何变成周期波动。"],
    }, {
      on_playable_prefix: ({ completed_sections }) => published.push(completed_sections),
    });
    assert.deepEqual(published, [1, 2, 3]);
    assert.deepEqual(calls, [
      { label: "lesson-plan-section", section: 2 },
      { label: "lesson-plan-section", section: 2 },
      { label: "lesson-plan-section", section: 3 },
    ]);
  });
});

test("a progressive prefix does not expose a control before its visual section exists", async () => {
  const plan = {
    version: "0.1",
    title: "用几何重排理解勾股定理",
    goals: ["通过刚体重排理解面积关系"],
    numbers: [{
      initial: 0,
      min: 0,
      max: 1,
      label: "重排进度",
      student_control: { kind: "slider", step: 0.01 },
    }],
    sections: [
      {
        purpose: "先写出要证明的面积关系",
        reusable_items: [{ kind: "board_item", board_kind: "math" }],
        moments: [{
          narration: "先看我们要证明的面积关系。",
          actions: [
            {
              action: "create",
              kind: "math",
              role: "goal",
              content: { latex: "a^2+b^2=c^2" },
              placement: { relation: "new_region" },
              reusable_item: 1,
            },
            {
              action: "focus",
              references: [localBoardItem(1, 1)],
              intent: "看清待证关系",
              timing: "after_speech",
            },
          ],
        }],
      },
      {
        purpose: "移动四个全等直角三角形",
        reusable_items: [{
          kind: "board_item",
          board_kind: "visual",
          capability: "geometric_rearrangement",
        }],
        moments: [{
          narration: "拖动进度，观察四个全等三角形只平移和旋转。",
          actions: [
            {
              action: "create",
              kind: "visual",
              role: "rearrangement",
              content: {
                capability: "geometric_rearrangement",
                parameters: { construction: "right_triangle_square", leg_a: 3, leg_b: 2 },
                numbers: [1],
              },
              placement: { relation: "new_region" },
              reusable_item: 1,
            },
            {
              action: "focus",
              references: [localBoardItem(1, 1)],
              intent: "观察几何重排",
              timing: "after_speech",
            },
          ],
        }],
      },
      {
        purpose: "回到重排画面总结",
        moments: [{
          narration: "图形没有变形，变化的只是排列方式。",
          actions: [{
            action: "focus",
            references: [reusable(2, 1)],
            intent: "总结重排结果",
            timing: "after_speech",
          }],
        }],
      },
    ],
    close: { summary: "刚体重排保持每块面积不变。", focus: [reusable(2, 1)] },
  };
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const visualStructure = modelCourseVisualStructure(plan, drafts);
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers.map((number) => ({
      ...number,
      initial: String(number.initial),
      min: String(number.min),
      max: String(number.max),
      student_control: { ...number.student_control, step: String(number.student_control.step) },
    })),
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2, 3] }],
    ...visualStructure,
    close: { summary: plan.close.summary },
  };
  const prefixes = [];
  const rejected = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-future-control",
    learner_request: "请用四个全等直角三角形的重排解释勾股定理。",
  }, {
    on_playable_prefix: ({ completed_sections, compiled }) => {
      prefixes.push({
        completed_sections,
        has_control: Boolean(compiled.lesson.lesson.variables?.[0]?.control),
      });
    },
    on_rejected_part: (event) => rejected.push(event),
  });

  assert.deepEqual(prefixes, [
    { completed_sections: 1, has_control: false },
    { completed_sections: 2, has_control: true },
    { completed_sections: 3, has_control: true },
  ]);
  assert.deepEqual(rejected, []);
  assert.ok(generated.lesson.lesson.variables[0].control);
  const geometry = generated.lesson.steps[1].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "geometry",
  );
  assert.ok(geometry.content.bindings.some((binding) => binding.expression.includes("number_01")));
});

test("the live path validates the combined outline before publishing its first section", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers,
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2, 3] }],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual")
        .map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: plan.close,
  };
  Object.assign(outline, modelCourseVisualStructure(plan, drafts));
  delete outline.version;
  outline.request_coverage.forEach((coverage) => { delete coverage.request_part; });
  outline.course_visuals.forEach((visual) => { delete visual.create_section; });
  for (const draft of drafts) {
    delete draft.version;
    delete draft.section;
    for (const entry of Object.values(draft.course_visual_creates ?? {})) {
      delete entry.role;
      delete entry.placement;
    }
    for (const entry of Object.values(draft.reusable_board_creates ?? {})) {
      delete entry.role;
      delete entry.placement;
    }
    for (const moment of draft.moments) {
      for (const collection of ["visual_creates", "math_creates", "note_creates"]) {
        for (const entry of moment[collection] ?? []) {
          delete entry.role;
          delete entry.placement;
        }
      }
    }
  }
  assert.ok(drafts[0].moments[0].focuses.length > 0);
  drafts[0].moments[0].focuses[0].references = [{
    source: "reusable",
    section: 99,
    item: 99,
  }];
  const calls = [];
  const prefixes = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push(request);
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-outline-then-sections",
    learner_request: "请结合单位圆和正弦图解释旋转如何变成周期波动。",
    request_parts: ["请结合单位圆和正弦图解释旋转如何变成周期波动。"],
  }, {
    on_playable_prefix: ({ completed_sections }) => prefixes.push(completed_sections),
  });

  assert.deepEqual(calls.map((call) => call.label), [
    "lesson-plan-bootstrap",
    ...drafts.slice(1).map(() => "lesson-plan-section"),
  ]);
  assert.equal(generated.model_calls, drafts.length);
  assert.equal(generated.outline.version, "0.1");
  assert.deepEqual(generated.outline.request_coverage.map((item) => item.request_part), [1]);
  assert.equal(generated.outline.course_visuals[0].create_section, 1);
  for (const draft of generated.drafts) {
    for (const action of draft.moments.flatMap((moment) => moment.actions)) {
      if (action.action !== "create") continue;
      assert.ok(action.role);
      assert.ok(action.placement?.relation);
    }
  }
  assert.deepEqual(prefixes, [1, 2, 3]);
  assert.equal(generated.lesson.steps.length, 3);
  assert.equal(calls[0].part, "bootstrap");
  assert.match(calls[0].system_prompt, /按独立教学目标和学习进程分节/u);
  assert.match(calls[0].system_prompt, /简单问题能围绕一个目标讲清时用 1 节/u);
  assert.match(calls[0].system_prompt, /拆成 2–4 节/u);
  assert.match(calls[0].system_prompt, /连续推导及须同步观察的画面留在同一节/u);
  assert.doesNotMatch(calls[0].system_prompt, /单主题默认一节/u);
  const bootstrapCourseSchema = calls[0].response_schema.properties.course
    ?? calls[0].response_schema;
  assert.ok(bootstrapCourseSchema.properties.outline.properties.course_visuals);
  assert.ok(bootstrapCourseSchema.properties.first_section.properties.moments);
  const compactOutlinePrompt = JSON.parse(calls[0].prompt);
  assert.equal(compactOutlinePrompt.course_context.input_modality, undefined);
  assert.equal(typeof compactOutlinePrompt.request_parts[0], "string");
  assert.deepEqual(compactOutlinePrompt.visual_recipe_columns, ["features", "numbers", "purpose"]);
  const firstSectionSchema = bootstrapCourseSchema.properties.first_section;
  assert.ok(firstSectionSchema.properties.moments.items.properties.visual_creates);
  assert.deepEqual(
    firstSectionSchema.properties.moments.items.properties.visual_creates.items.properties.course_visual.enum,
    Array.from({ length: 16 }, (_unused, index) => index + 1),
  );
  assert.equal(
    "capability" in firstSectionSchema.properties.moments.items.properties.visual_creates.items.properties.content.properties,
    false,
  );
  assert.ok(firstSectionSchema.properties.moments.items.properties.math_creates.items.properties.reusable_item);
  const firstSectionPrompt = JSON.parse(calls[0].prompt);
  assert.equal(firstSectionPrompt.first_section_to_write, 1);
  assert.equal(firstSectionPrompt.course_and_section, undefined);
});

test("an implicit-surface equality overrides a conflicting model level without regenerating the section", async () => {
  const plan = makeSamplePlanModelCompatible(samplePlan("implicit_surface_with_section"));
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const parameters = drafts[0].moments[0].visual_creates[0].content.parameters;
  parameters.expression = "x^2+y^2+z^2=4";
  parameters.level = 0;
  const outline = stagedOutline(plan, drafts);
  const calls = [];

  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push({ label: request.label, section: request.section });
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-program-supplies-implicit-level",
    learner_request: "请展示球面和水平截面。",
    request_parts: ["请展示球面和水平截面。"],
  }, { max_attempts_per_part: 1 });

  assert.deepEqual(calls, [
    { label: "lesson-plan-bootstrap", section: undefined },
    ...drafts.slice(1).map((_draft, index) => ({ label: "lesson-plan-section", section: index + 2 })),
  ]);
  const scene = generated.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "scene3d",
  );
  assert.ok(scene);
  assert.equal(scene.content.objects[0].expression, "x^2+y^2+z^2");
  assert.equal(scene.content.objects[0].level, 4);
});

test("an animation endpoint expands its numeric range without regenerating the section", async () => {
  const plan = makeSamplePlanModelCompatible(samplePlan("function_plot"));
  Object.assign(plan.numbers[0], { initial: 0, min: -1, max: 1 });
  plan.sections[0].moments[0].actions.find(
    (action) => action.action === "animate",
  ).end_value = 2;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, drafts);
  const calls = [];
  const rejected = [];

  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push({ label: request.label, section: request.section });
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-program-expands-animation-range",
    learner_request: "请展示参数改变函数图像的过程。",
    request_parts: ["请展示参数改变函数图像的过程。"],
  }, {
    max_attempts_per_part: 1,
    on_rejected_part: (event) => rejected.push(event),
  });

  assert.deepEqual(calls, [
    { label: "lesson-plan-bootstrap", section: undefined },
    ...drafts.slice(1).map((_draft, index) => ({ label: "lesson-plan-section", section: index + 2 })),
  ]);
  assert.deepEqual(rejected, []);
  assert.equal(generated.outline.numbers[0].min, -1);
  assert.equal(generated.outline.numbers[0].max, 2);
  assert.equal(generated.outline.numbers[0].student_control.step, 3 / 200);
  const animation = generated.lesson.steps.flatMap((step) => step.beats)
    .flatMap((beat) => beat.actions)
    .find((action) => action.do === "animate");
  assert.equal(animation.value, 2);
});

test("model numeric ranges are normalized before validation without another model request", async () => {
  for (const [range, expected] of [
    [{ min: 5, max: -5, initial: 2 }, { min: -5, max: 5, initial: 2 }],
    [{ min: -1, max: 1, initial: 3 }, { min: -1, max: 3, initial: 3 }],
    [{ min: 4, max: 4, initial: 4 }, undefined],
  ]) {
    const plan = makeSamplePlanModelCompatible(samplePlan("function_plot"));
    Object.assign(plan.numbers[0], range);
    const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
      version: plan.version,
      section: index + 1,
      moments,
      ...(student_activities ? { student_activities } : {}),
    }));
    const outline = stagedOutline(plan, drafts);
    let outlineCalls = 0;
    const rejected = [];
    const generated = await generateLessonPlanWithModel(async (request) => {
      if (request.label === "lesson-plan-bootstrap") {
        outlineCalls += 1;
        return bootstrapModelResponse(request, outline, drafts[0]);
      }
      if (request.label === "lesson-plan-outline") {
        outlineCalls += 1;
        return JSON.stringify(outline);
      }
      return sectionModelResponse(request, drafts);
    }, {
      turn_id: `turn-program-normalizes-number-range-${range.min}-${range.max}-${range.initial}`,
      learner_request: "请展示参数改变函数图像的过程。",
      request_parts: ["请展示参数改变函数图像的过程。"],
    }, {
      max_attempts_per_part: 1,
      on_rejected_part: (event) => rejected.push(event),
    });
    assert.equal(outlineCalls, 1);
    assert.deepEqual(rejected, []);
    if (expected) {
      assert.deepEqual({
        min: generated.outline.numbers[0].min,
        max: generated.outline.numbers[0].max,
        initial: generated.outline.numbers[0].initial,
      }, expected);
    } else {
      assert.ok(generated.outline.numbers[0].min < 4);
      assert.ok(generated.outline.numbers[0].max > 4);
      assert.equal(generated.outline.numbers[0].initial, 4);
    }
    const effective = generated.outline.numbers[0];
    assert.equal(
      effective.student_control.step,
      (effective.max - effective.min) / 200,
    );
  }
});

test("a same-moment presentation action cannot run before its target exists", async () => {
  const plan = makeSamplePlanModelCompatible(samplePlan("function_plot"));
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  drafts[0].moments[0].visual_creates[0].timing = "after_speech";
  drafts[0].moments[0].focuses[0].timing = "before_speech";
  const outline = stagedOutline(plan, drafts);
  const rejected = [];

  const generated = await generateLessonPlanWithModel(async (request) => {
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-program-orders-presentation-reference",
    learner_request: "请生成一节函数图像课程。",
    request_parts: ["请生成一节函数图像课程。"],
  }, {
    max_attempts_per_part: 1,
    on_rejected_part: (event) => rejected.push(event),
  });

  assert.deepEqual(rejected, []);
  const firstActions = generated.lesson.steps[0].beats[0].actions;
  const write = firstActions.find((action) => action.do === "write" && action.kind === "plot");
  const focus = firstActions.find((action) => action.do === "focus");
  assert.equal(write.when, "after_speech");
  assert.equal(focus.when, "after_speech");
});

test("a supporting visual that reuses an unrelated numeric control is removed without a model retry", async () => {
  const plan = makeSamplePlanModelCompatible(samplePlan("geometric_rearrangement"));
  plan.sections[0].reusable_items.push({
    kind: "board_item",
    board_kind: "visual",
    capability: "coordinate_circle",
  });
  plan.sections[0].moments[0].actions.splice(1, 0, {
    action: "create",
    kind: "visual",
    role: "unrelated_circle",
    content: {
      capability: "coordinate_circle",
      parameters: { radius: 5 },
      numbers: [1],
    },
    placement: { relation: "right_of", reference: localBoardItem(1, 1) },
    reusable_item: 2,
  });
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, drafts);
  const calls = [];

  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push({ label: request.label, section: request.section });
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-drop-mismatched-supporting-visual",
    learner_request: "请用图形重排解释勾股定理。",
    request_parts: ["请用图形重排解释勾股定理。"],
  }, { max_attempts_per_part: 1 });

  assert.deepEqual(calls, [
    { label: "lesson-plan-bootstrap", section: undefined },
    ...drafts.slice(1).map((_draft, index) => ({ label: "lesson-plan-section", section: index + 2 })),
  ]);
  assert.equal(generated.outline.course_visuals.length, 1);
  assert.equal(
    generated.lesson.steps[0].beats[0].actions.filter(
      (action) => action.do === "write" && action.kind === "geometry",
    ).length,
    1,
  );
});

test("an over-capacity process diagram is removed while ordinary course cards remain", async () => {
  const plan = makeSamplePlanModelCompatible(samplePlan("process_diagram"));
  plan.sections[0].moments[0].actions.splice(1, 0, {
    action: "create",
    kind: "math",
    role: "usable_formula",
    content: { latex: "S_n=\\frac{n(a_1+a_n)}{2}" },
    placement: { relation: "below", reference: localBoardItem(1, 1) },
  });
  const drafts = plan.sections.map(({ moments }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
  }));
  drafts[0].moments[0].visual_creates[0].content.parameters = {
    title: "超出普通流程图能力的复杂过程",
    steps: Array.from({ length: 9 }, (_unused, index) => `步骤 ${index + 1}`),
  };
  const outline = stagedOutline(plan, drafts);
  const calls = [];
  const adjustments = [];

  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push({ label: request.label, section: request.section });
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-drop-over-capacity-process-diagram",
    learner_request: "请推导等差数列求和公式。",
    request_parts: ["请推导等差数列求和公式。"],
  }, {
    max_attempts_per_part: 1,
    on_program_adjustment: (event) => adjustments.push(event),
  });

  assert.deepEqual(calls, [
    { label: "lesson-plan-bootstrap", section: undefined },
    ...drafts.slice(1).map((_draft, index) => ({ label: "lesson-plan-section", section: index + 2 })),
  ]);
  assert.equal(generated.outline.course_visuals.length, 0);
  assert.equal(
    generated.lesson.steps.flatMap((step) => step.beats)
      .flatMap((beat) => beat.actions)
      .filter((action) => action.do === "write" && action.kind === "diagram").length,
    0,
  );
  assert.ok(generated.lesson.steps[0].beats[0].actions.some(
    (action) => action.do === "write" && action.kind === "math",
  ));
  assert.deepEqual(adjustments, [{
    kind: "visual_removed",
    section: 1,
    capability: "process_diagram",
    reason: "step_count_out_of_range",
  }]);
});

test("a process diagram missing its ordered steps is removed without regenerating the section", async () => {
  const plan = makeSamplePlanModelCompatible(samplePlan("process_diagram"));
  plan.sections[0].moments[0].actions.push({
    action: "create",
    kind: "math",
    role: "usable_formula_without_diagram",
    content: { latex: "\\gcd(a,b)=\\gcd(b,r)" },
    placement: { relation: "new_region" },
  });
  const drafts = plan.sections.map(({ moments }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
  }));
  drafts[0].moments[0].visual_creates[0].content.parameters = {
    title: "辗转相除法",
    steps: ["252 除以 105 余 42", "105 除以 42 余 21", "42 除以 21 余 0"],
  };
  const outline = stagedOutline(plan, drafts);
  const incompleteFirstSection = structuredClone(drafts[0]);
  incompleteFirstSection.course_visual_creates.visual_1.content.parameters = {
    title: "辗转相除法",
  };
  const exactDrafts = structuredClone(drafts);
  Object.assign(outline, modelCourseVisualStructure(plan, exactDrafts));
  const calls = [];
  const adjustments = [];

  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push({ label: request.label, section: request.section });
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, incompleteFirstSection);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    if (request.section === 1) return JSON.stringify(incompleteFirstSection);
    return JSON.stringify(exactDrafts[request.section - 1]);
  }, {
    turn_id: "turn-repair-missing-process-steps",
    learner_request: "请用流程图解释辗转相除法。",
    request_parts: ["请用流程图解释辗转相除法。"],
  }, {
    max_attempts_per_part: 2,
    on_program_adjustment: (event) => adjustments.push(event),
  });

  assert.deepEqual(calls, [
    { label: "lesson-plan-bootstrap", section: undefined },
    ...exactDrafts.slice(1).map((_draft, index) => ({ label: "lesson-plan-section", section: index + 2 })),
  ]);
  const diagram = generated.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "diagram",
  );
  assert.equal(diagram, undefined);
  assert.deepEqual(adjustments, [{
    kind: "visual_removed",
    section: 1,
    capability: "process_diagram",
    reason: "missing_steps",
  }]);
});

test("identical math cards in one moment are deduplicated without a model retry", async () => {
  const plan = makeSamplePlanModelCompatible(samplePlan("process_diagram"));
  plan.sections[0].reusable_items.push({ kind: "board_item", board_kind: "math" });
  const firstDuplicateItem = plan.sections[0].moments[0].actions.filter(
    (action) => action.action === "create",
  ).length + 1;
  const duplicate = {
    action: "create",
    kind: "math",
    role: "same_formula_twice",
    content: { latex: "S_n=\\frac{n(a_1+a_n)}{2}" },
    placement: { relation: "new_region" },
  };
  const reusableDuplicate = structuredClone(duplicate);
  reusableDuplicate.reusable_item = 1;
  reusableDuplicate.placement = {
    relation: "below",
    reference: localBoardItem(1, firstDuplicateItem),
  };
  plan.sections[0].moments[0].actions.push(structuredClone(duplicate), reusableDuplicate);
  const drafts = plan.sections.map(({ moments }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
  }));
  const outline = stagedOutline(plan, drafts);
  const calls = [];
  const adjustments = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push({ label: request.label, section: request.section });
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-deduplicate-same-moment-math",
    learner_request: "请解释等差数列求和。",
    request_parts: ["请解释等差数列求和。"],
  }, {
    max_attempts_per_part: 1,
    on_program_adjustment: (event) => adjustments.push(event),
  });
  assert.deepEqual(calls, [
    { label: "lesson-plan-bootstrap", section: undefined },
    ...drafts.slice(1).map((_draft, index) => ({ label: "lesson-plan-section", section: index + 2 })),
  ]);
  const formulas = generated.lesson.steps[0].beats[0].actions.filter(
    (action) => action.do === "write" && action.kind === "math"
      && action.content.latex === "S_n=\\frac{n(a_1+a_n)}{2}",
  );
  assert.equal(formulas.length, 1);
  assert.ok(adjustments.some((event) => event.kind === "duplicate_board_item_removed"));
  const retainedDraftFormula = generated.drafts[0].moments[0].actions.find(
    (action) => action.action === "create" && action.kind === "math"
      && action.content.latex === "S_n=\\frac{n(a_1+a_n)}{2}",
  );
  assert.notDeepEqual(
    retainedDraftFormula.placement.reference,
    { source: "local_board_item", moment: 1, item: firstDuplicateItem },
    "the retained card must not keep a reference that becomes self-referential after deduplication",
  );
});

test("an ordinary process diagram with explicit short steps is preserved", async () => {
  const plan = makeSamplePlanModelCompatible(samplePlan("process_diagram"));
  const drafts = plan.sections.map(({ moments }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
  }));
  drafts[0].moments[0].visual_creates[0].content.parameters = {
    title: "首尾配对",
    steps: ["写出正序", "写出倒序", "上下配对", "求和"],
  };
  const outline = stagedOutline(plan, drafts);
  const executableOutline = {
    ...outline,
    course_visuals: outline.course_visuals.map((visual, index) => ({
      ...visual,
      capability: "process_diagram",
      reusable_item: index + 1,
    })),
    sections: outline.sections.map((section) => ({
      ...section,
      allowed_capabilities: ["process_diagram"],
    })),
  };
  const sectionSchema = buildLessonPlanSectionDraftJsonSchema(executableOutline, 1);
  const processParameters = sectionSchema.properties.course_visual_creates
    .properties.visual_1.properties.content.properties.parameters;
  assert.ok(processParameters.required.includes("steps"));
  assert.ok(
    sectionSchema.properties.course_visual_creates
      .properties.visual_1.properties.content.required.includes("parameters"),
  );

  const generated = await generateLessonPlanWithModel(async (request) => {
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-keep-ordinary-process-diagram",
    learner_request: "请用普通流程图说明首尾配对。",
    request_parts: ["请用普通流程图说明首尾配对。"],
  }, {
    max_attempts_per_part: 1,
  });

  const diagram = generated.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "diagram",
  );
  assert.ok(diagram);
  assert.deepEqual(
    diagram.content.elements.map((element) => element.label),
    ["写出正序", "写出倒序", "上下配对", "求和"],
  );
});

test("a spoken fragment can request clarification without compiling a guessed lesson", async () => {
  const requests = [];
  const prefixes = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    requests.push(request);
    return JSON.stringify({
      disposition: "clarify",
      learner_response: "你想了解这本书的哪一方面？",
      course: null,
    });
  }, {
    turn_id: "turn-voice-fragment",
    learner_request: "The book.",
    input_modality: "voice",
  }, {
    on_playable_prefix: (event) => prefixes.push(event),
  });

  assert.deepEqual(generated, {
    disposition: "clarify",
    learner_response: "你想了解这本书的哪一方面？",
    model_calls: 1,
  });
  assert.equal(requests.length, 1);
  assert.match(requests[0].system_prompt, /不要从可用画面或数学能力猜测/u);
  assert.deepEqual(
    requests[0].response_schema.properties.disposition.enum,
    ["generate_lesson", "clarify", "ignore"],
  );
  assert.deepEqual(
    requests[0].response_schema.required,
    ["disposition", "learner_response", "course"],
  );
  assert.deepEqual(prefixes, []);
});

test("a clear spoken learning request still compiles the ordinary complete lesson", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, drafts);

  const generated = await generateLessonPlanWithModel(async (request) => {
    if (request.label === "lesson-plan-bootstrap") {
      return bootstrapModelResponse(request, outline, drafts[0]);
    }
    if (request.label === "lesson-plan-outline") {
      return JSON.stringify({
        disposition: "generate_lesson",
        learner_response: "",
        course: outline,
      });
    }
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-clear-voice-course",
    learner_request: "请结合单位圆和正弦图解释周期波动。",
    request_parts: ["请结合单位圆和正弦图解释周期波动。"],
    input_modality: "voice",
  });

  assert.equal("lesson" in generated, true);
  assert.equal(generated.lesson.steps.length, 3);
});

test("the lesson admission schema requires one nullable outline", () => {
  const schema = buildLessonPlanAdmissionOutlineJsonSchema(1);
  assert.deepEqual(schema.required, ["disposition", "learner_response", "course"]);
  assert.equal(schema.properties.course.nullable, true);
  assert.ok(schema.properties.course.required.includes("sections"));
  assert.equal(schema.properties.outline, undefined);
  assert.equal(schema.properties.first_section, undefined);
});

test("the exact section schema withholds viewport parameters and the program computes them", async () => {
  const plan = completeLessonPlanFixtures.square_function;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers,
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1] }],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual")
        .map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: plan.close,
  };
  Object.assign(outline, modelCourseVisualStructure(plan, drafts, { canonical: false }));
  const parameters = drafts[0].moments[0].visual_creates[0].content.parameters;
  parameters.formulas = [parameters.expression];
  delete parameters.expression;
  modelCourseVisualStructure(plan, drafts);

  const calls = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push(request);
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-exact-section-program-viewport",
    learner_request: "请结合函数图像解释 y=x^2 为什么开口向上。",
    request_parts: ["请结合函数图像解释 y=x^2 为什么开口向上。"],
  });

  assert.deepEqual(calls.map(({ label, section }) => ({ label, section })), [
    { label: "lesson-plan-bootstrap", section: undefined },
    ...drafts.slice(1).map((_draft, index) => ({ label: "lesson-plan-section", section: index + 2 })),
  ]);
  assert.equal(generated.model_calls, drafts.length);
  const firstSectionSchema = calls[0].response_schema.properties.first_section;
  const visual = firstSectionSchema.properties.moments.items.properties.visual_creates.items;
  assert.equal("course_visual" in visual.properties, true);
  assert.equal("reusable_item" in visual.properties, true);
  for (const field of ["x_min", "x_max", "y_min", "y_max", "samples"]) {
    assert.equal(field in visual.properties.content.properties.parameters.properties, false);
  }
  const plot = generated.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  ).content;
  // The program frames the sample point; the model supplies no viewport.
  for (const point of plot.points) {
    assert.ok(point.x > plot.axes.x.min && point.x < plot.axes.x.max, JSON.stringify(plot.axes));
    assert.ok(point.y > plot.axes.y.min && point.y < plot.axes.y.max, JSON.stringify(plot.axes));
  }
  assert.equal(plot.axes.x.label, "x");
});

test("the accepted outline keeps authority over reusable items in the exact first section", async () => {
  const plan = completeLessonPlanFixtures.square_function;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, drafts);
  outline.sections[0].reusable_items.unshift({ kind: "board_item", board_kind: "note" });
  drafts[0].reusable_board_creates = {
    item_1: {
      moment: 1,
      timing: "after_speech",
      role: "planned_note",
      content: {
        title: "课程安排要求保留的说明",
        items: ["第一节漏写时不能反过来删除课程安排。"],
      },
      placement: { relation: "below", gap: "normal" },
    },
  };
  drafts[0].moments[0].note_creates ??= [];
  drafts[0].moments[0].note_creates.push({
    role: "temporary_note",
    content: { title: "临时观察", items: ["这张卡片不属于复用目录。"] },
    placement: { relation: "below", gap: "normal" },
    reusable_item: 2,
  });

  const calls = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push({ label: request.label, section: request.section });
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-outline-controls-reusable-items",
    learner_request: "请结合函数图像解释 y=x^2 为什么开口向上。",
    request_parts: ["请结合函数图像解释 y=x^2 为什么开口向上。"],
  }, {
    max_attempts_per_part: 1,
  });

  assert.deepEqual(calls, [
    { label: "lesson-plan-bootstrap", section: undefined },
    ...drafts.slice(1).map((_draft, index) => ({ label: "lesson-plan-section", section: index + 2 })),
  ]);
  assert.equal(generated.model_calls, drafts.length);
  assert.deepEqual(generated.outline.sections[0].reusable_items, [
    { kind: "board_item", board_kind: "note" },
    { kind: "board_item", board_kind: "visual", capability: "function_plot" },
  ]);
  assert.equal(generated.outline.course_visuals[0].reusable_item, 2);
  assert.equal(
    generated.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter(
      (action) => action.do === "write" && action.kind === "note",
    ).length,
    3,
  );
  assert.equal(
    generated.lesson.steps[0].beats[0].actions.filter(
      (action) => action.do === "write" && action.kind === "plot",
    ).length,
    1,
  );
});

test("the exact first-section repair schema cannot add visuals that the outline did not declare", async () => {
  const plan = completeLessonPlanFixtures.square_function;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, drafts);
  const invalidFirstSection = structuredClone(drafts[0]);
  delete invalidFirstSection.course_visual_creates.visual_1;
  const calls = [];
  await generateLessonPlanWithModel(async (request) => {
    calls.push(request);
    if (request.label === "lesson-plan-bootstrap") {
      return bootstrapModelResponse(request, outline, invalidFirstSection);
    }
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-exact-section-no-extra-visuals",
    learner_request: "请结合函数图像解释 y=x^2 为什么开口向上。",
    request_parts: ["请结合函数图像解释 y=x^2 为什么开口向上。"],
  });
  const sectionSchema = calls.find((call) => call.part === "section" && call.section === 1)
    .response_schema;
  assert.equal(sectionSchema.properties.course_visual_creates.type, "object");
  assert.equal(sectionSchema.properties.course_visual_creates.properties.visual_1.properties.course_visual, undefined);
  assert.equal("visual_creates" in sectionSchema.properties.moments.items.properties, false);
});

test("a valid combined first section avoids a separate formal section request", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const exactDrafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers,
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2, 3] }],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual")
        .map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: plan.close,
  };
  Object.assign(outline, modelCourseVisualStructure(plan, exactDrafts));
  const broadFirstSection = bootstrapSectionFromExact(outline, exactDrafts[0]);
  const calls = [];
  const rejected = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push({ label: request.label, section: request.section, attempt: request.attempt });
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, broadFirstSection);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, exactDrafts);
  }, {
    turn_id: "turn-outline-then-first-section",
    learner_request: "请结合单位圆和正弦图解释旋转如何变成周期波动。",
    request_parts: ["请结合单位圆和正弦图解释旋转如何变成周期波动。"],
  }, {
    max_attempts_per_part: 1,
    on_rejected_part: (event) => rejected.push(event),
  });

  assert.deepEqual(rejected, []);
  assert.deepEqual(calls, [
    { label: "lesson-plan-bootstrap", section: undefined, attempt: 1 },
    ...exactDrafts.slice(1).map((_draft, index) => ({
      label: "lesson-plan-section",
      section: index + 2,
      attempt: 1,
    })),
  ]);
  assert.equal(generated.lesson.steps.length, 3);
});

test("an incomplete but uniquely identifying surface feature selects the installed surface program", async () => {
  const plan = completeLessonPlanFixtures.paraboloid_section;
  const exactDrafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, exactDrafts);
  outline.course_visuals[0].required_features = ["function_surface_3d"];
  const broadFirstSection = bootstrapSectionFromExact(outline, exactDrafts[0]);
  const calls = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push({ label: request.label, section: request.section });
    if (request.label === "lesson-plan-bootstrap") {
      return bootstrapModelResponse(request, outline, broadFirstSection);
    }
    return sectionModelResponse(request, exactDrafts);
  }, {
    turn_id: "turn-incomplete-surface-feature",
    learner_request: "请用可旋转的三维图像解释 z=x^2+y^2，并展示水平截面。",
    request_parts: ["请用可旋转的三维图像解释 z=x^2+y^2，并展示水平截面。"],
  }, {
    max_attempts_per_part: 1,
  });

  assert.deepEqual(calls, [
    { label: "lesson-plan-bootstrap", section: undefined },
    ...exactDrafts.slice(1).map((_draft, index) => ({
      label: "lesson-plan-section",
      section: index + 2,
    })),
  ]);
  assert.equal(
    generated.outline.course_visuals[0].capability,
    "function_surface_with_section",
  );
  assert.equal(
    generated.lesson.steps[0].beats[0].actions.some(
      (action) => action.do === "write" && action.kind === "scene3d",
    ),
    true,
  );
});

test("a malformed first camera response asks for a clearer frame without resending the image", async () => {
  const calls = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push(request);
    return "not-json";
  }, {
    turn_id: "turn-camera-malformed",
    learner_request: "请解释这道题",
    request_parts: ["请解释这道题"],
    input_modality: "text",
    camera_input: true,
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].include_camera_media, true);
  assert.deepEqual(generated, {
    disposition: "clarify",
    learner_response: "我没能稳定读取这次摄像头画面，请把题目或物体放到画面中央后再试一次。",
    model_calls: 1,
  });
});

test("a malformed first ink-selection response asks the learner to rewrite or reselect", async () => {
  const calls = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push(request);
    return "not-json";
  }, {
    turn_id: "turn-selection-malformed",
    learner_request: "请讲讲这个公式怎么解",
    request_parts: ["请讲讲这个公式怎么解"],
    input_modality: "voice",
    selection_input: true,
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].include_camera_media, true);
  assert.match(calls[0].system_prompt, /白板框选出的手写内容/);
  assert.deepEqual(generated, {
    disposition: "clarify",
    learner_response: "我没能稳定读清这次手写选区，请重新框选，或者把公式写大一些再试一次。",
    model_calls: 1,
  });
});

test("provider output failures are not retried by the lesson authoring loop", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers,
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2, 3] }],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual")
        .map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: plan.close,
  };
  Object.assign(outline, modelCourseVisualStructure(plan, drafts));
  const truncated = () => Object.assign(
    new Error("Vertex response was truncated at maxOutputTokens"),
    { code: "VERTEX_RESPONSE_TRUNCATED" },
  );
  const outlineCalls = [];
  await assert.rejects(
    () => generateLessonPlanWithModel(async (request) => {
      outlineCalls.push(request.label);
      throw truncated();
    }, {
      turn_id: "turn-truncated-outline",
      learner_request: "请结合单位圆和正弦图解释旋转如何变成周期波动。",
      request_parts: ["请结合单位圆和正弦图解释旋转如何变成周期波动。"],
    }),
    (error) => error?.code === "VERTEX_RESPONSE_TRUNCATED",
  );
  assert.deepEqual(outlineCalls, ["lesson-plan-bootstrap", "lesson-plan-outline"]);

  const sectionCalls = [];
  await assert.rejects(
    () => generateLessonPlanWithModel(async (request) => {
      sectionCalls.push({ label: request.label, section: request.section });
      if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
      if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
      if (request.section === 2) throw truncated();
      return JSON.stringify(drafts[request.section - 1]);
    }, {
      turn_id: "turn-truncated-section",
      learner_request: "请结合单位圆和正弦图解释旋转如何变成周期波动。",
      request_parts: ["请结合单位圆和正弦图解释旋转如何变成周期波动。"],
    }),
    (error) => error?.code === "VERTEX_RESPONSE_TRUNCATED",
  );
  assert.equal(
    sectionCalls.filter(({ label, section }) => label === "lesson-plan-section" && section === 2).length,
    1,
  );
});

test("a malformed combined response falls back once to outline then section generation", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, drafts);
  const calls = [];

  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push({ label: request.label, section: request.section });
    if (request.label === "lesson-plan-bootstrap") return "{not-json";
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-malformed-bootstrap-fallback",
    learner_request: "请结合单位圆和正弦图解释旋转如何变成周期波动。",
    request_parts: ["请结合单位圆和正弦图解释旋转如何变成周期波动。"],
  }, { max_attempts_per_part: 1 });

  assert.equal(generated.lesson.steps.length, drafts.length);
  assert.equal(generated.model_calls, drafts.length + 2);
  assert.deepEqual(calls, [
    { label: "lesson-plan-bootstrap", section: undefined },
    { label: "lesson-plan-outline", section: undefined },
    ...drafts.map((_draft, index) => ({ label: "lesson-plan-section", section: index + 1 })),
  ]);
  assert.equal(calls.filter(({ label }) => label === "lesson-plan-bootstrap").length, 1);
});

test("a truncated streamed bootstrap reuses its valid outline and regenerates only section one", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, drafts);
  const completeEnvelope = JSON.stringify({
    disposition: "generate_lesson",
    learner_response: "",
    course: { outline, first_section: drafts[0] },
  });
  const firstSectionAt = completeEnvelope.indexOf('"first_section"');
  assert.ok(firstSectionAt > 0);
  const partialResponse = `${completeEnvelope.slice(0, firstSectionAt)}"first_section":{`;
  const calls = [];

  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push({ label: request.label, section: request.section });
    if (request.label === "lesson-plan-bootstrap") {
      throw Object.assign(new Error("Vertex response was truncated at maxOutputTokens"), {
        code: "VERTEX_RESPONSE_TRUNCATED",
        partialResponse,
      });
    }
    if (request.label === "lesson-plan-outline") {
      assert.fail("the completed streamed outline must not be requested again");
    }
    return JSON.stringify(drafts[request.section - 1]);
  }, {
    turn_id: "turn-streamed-outline-salvage",
    learner_request: "请结合单位圆和正弦图解释旋转如何变成周期波动。",
    request_parts: ["请结合单位圆和正弦图解释旋转如何变成周期波动。"],
  }, { max_attempts_per_part: 1 });

  assert.equal(generated.lesson.steps.length, drafts.length);
  assert.equal(generated.model_calls, drafts.length + 1);
  assert.deepEqual(calls, [
    { label: "lesson-plan-bootstrap", section: undefined },
    ...drafts.map((_draft, index) => ({ label: "lesson-plan-section", section: index + 1 })),
  ]);
});

test("a truncated camera bootstrap reuses both image observation and outline", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, drafts);
  const observation = {
    readability: "readable",
    observed_content: "纸上写着单位圆和 y=sin(x)",
    uncertainties: [],
  };
  const completeEnvelope = JSON.stringify({
    disposition: "generate_lesson",
    learner_response: "",
    image_observation: observation,
    course: { outline, first_section: drafts[0] },
  });
  const firstSectionAt = completeEnvelope.indexOf('"first_section"');
  const partialResponse = `${completeEnvelope.slice(0, firstSectionAt)}"first_section":{`;
  const calls = [];

  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push(request);
    if (request.label === "lesson-plan-bootstrap") {
      throw Object.assign(new Error("stream interrupted"), {
        code: "VERTEX_TRANSPORT_FAILED",
        partialResponse,
      });
    }
    if (request.label === "lesson-plan-outline") {
      assert.fail("camera outline must be reused instead of requesting the image again");
    }
    return JSON.stringify(drafts[request.section - 1]);
  }, {
    turn_id: "turn-streamed-camera-salvage",
    learner_request: "请结合纸上的内容讲一节课。",
    request_parts: ["请结合纸上的内容讲一节课。"],
    input_modality: "text",
    camera_input: true,
  }, { max_attempts_per_part: 1 });

  assert.deepEqual(generated.camera_observation, observation);
  assert.equal(generated.model_calls, drafts.length + 1);
  assert.equal(calls[0].include_camera_media, true);
  assert.equal(calls.slice(1).some((request) => request.include_camera_media === true), false);
  assert.equal(calls.some((request) => request.label === "lesson-plan-outline"), false);
});

test("an invalid camera observation in a streamed prefix asks for a clearer frame", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, drafts);
  const completeEnvelope = JSON.stringify({
    disposition: "generate_lesson",
    learner_response: "",
    image_observation: {
      readability: "readable",
      observed_content: "",
      uncertainties: [],
    },
    course: { outline, first_section: drafts[0] },
  });
  const firstSectionAt = completeEnvelope.indexOf('"first_section"');
  const partialResponse = `${completeEnvelope.slice(0, firstSectionAt)}"first_section":{`;
  const calls = [];

  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push(request);
    throw Object.assign(new Error("stream interrupted"), {
      code: "VERTEX_TRANSPORT_FAILED",
      partialResponse,
    });
  }, {
    turn_id: "turn-invalid-streamed-camera-observation",
    learner_request: "请结合纸上的内容讲一节课。",
    request_parts: ["请结合纸上的内容讲一节课。"],
    input_modality: "text",
    camera_input: true,
  }, { max_attempts_per_part: 1 });

  assert.equal(calls.length, 1);
  assert.deepEqual(generated, {
    disposition: "clarify",
    learner_response: "我没能稳定读取这次摄像头画面，请把题目或物体放到画面中央后再试一次。",
    model_calls: 1,
  });
});

// FIG-07 fallback (owner 2026-12-02): a first-section create written without its required fields gets those fields
// only, asked with the component's own schema; the section is lowered again with them, so a curve's positional tokens
// become the lesson's numbers exactly as when written inline. An answer that still lacks them falls to the section-1
// rewrite (one call more than before the fallback).
for (const answered of [true, false]) test(`a first-section plot created without its parameters: ${answered ? "only they are asked for and lowered as if written inline" : "an answer still without them falls to the section-1 rewrite"}`, async () => {
  const plan = completeLessonPlanFixtures.quadratic_translation;
  const decimal = (value) => ({ mantissa: Math.round(value * 10 ** 6), scale: 6 });
  const outline = {
    version: plan.version, title: plan.title, goals: plan.goals,
    numbers: plan.numbers.map((number) => ({ ...number, initial: decimal(number.initial), min: decimal(number.min), max: decimal(number.max),
      student_control: { ...number.student_control, step: decimal(number.student_control.step) } })),
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2, 3] }],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual").map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: { summary: plan.close.summary },
  };
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version, section: index + 1, moments, ...(student_activities ? { student_activities } : {}) }));
  Object.assign(outline, modelCourseVisualStructure(plan, drafts));
  const input = { turn_id: "turn-narrow-plot", learner_request: "用 h 和 k 移动整条抛物线。", request_parts: ["用 h 和 k 移动整条抛物线。"] };
  const inline = await generateLessonPlanWithModel(async (request) => (request.label === "lesson-plan-bootstrap"
    ? bootstrapModelResponse(request, outline, drafts[0]) : JSON.stringify(drafts[request.section - 1])), input);
  const written = drafts[0].course_visual_creates.visual_1.content.parameters;
  const calls = [];
  const adjustments = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push(`${request.part}${request.section ? ` ${request.section}` : ""}`);
    if (request.label === "lesson-plan-bootstrap") {
      const bare = structuredClone(drafts[0]);
      delete bare.course_visual_creates.visual_1.content.parameters;
      return bootstrapModelResponse(request, outline, bare);
    }
    if (request.part === "visual_parameters") {
      assert.deepEqual(JSON.parse(request.prompt).visual.missing, ["formulas"]);
      assert.deepEqual(request.response_schema.required, ["parameters"]);
      assert.ok(request.response_schema.properties.parameters.required.includes("formulas"));
      return JSON.stringify({ parameters: answered ? written : { title: "抛物线" } });
    }
    return JSON.stringify(drafts[request.section - 1]);
  }, input, { on_program_adjustment: (event) => adjustments.push(event.kind) });
  if (answered) {
    assert.deepEqual(calls, ["bootstrap", "visual_parameters 1", "section 2", "section 3"]);
    assert.ok(adjustments.includes("visual_parameters_requested"));
    assert.deepEqual(generated.lesson, inline.lesson);
  } else {
    assert.deepEqual(calls, ["bootstrap", "visual_parameters 1", "section 1", "section 2", "section 3"]);
    assert.deepEqual(generated.lesson, inline.lesson);
  }
});

test("the staged model path lowers positional curve tokens into a multi-number plot", async () => {
  const plan = completeLessonPlanFixtures.quadratic_translation;
  const decimal = (value) => ({ mantissa: Math.round(value * 10 ** 6), scale: 6 });
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers.map((number) => ({
      ...number,
      initial: decimal(number.initial),
      min: decimal(number.min),
      max: decimal(number.max),
      student_control: {
        ...number.student_control,
        step: decimal(number.student_control.step),
      },
    })),
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2, 3] }],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual")
        .map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: { summary: plan.close.summary },
  };
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  Object.assign(outline, modelCourseVisualStructure(plan, drafts));
  const calls = [];
  const rejectedParts = [];
  let firstSectionCalls = 0;
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push(request);
    if (request.label === "lesson-plan-bootstrap") {
      firstSectionCalls += 1;
      const invalid = structuredClone(drafts[0]);
      const visual = invalid.course_visual_creates.visual_1.content;
      delete visual.parameters.formulas;
      visual.parameters.expression = "x^2";
      visual.numbers = [1, 2];
      return bootstrapModelResponse(request, outline, invalid);
    }
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    if (request.section === 1) {
      firstSectionCalls += 1;
      if (firstSectionCalls === 1) {
        const invalid = structuredClone(drafts[0]);
        const visual = invalid.course_visual_creates.visual_1.content;
        delete visual.parameters.formulas;
        visual.parameters.expression = "x^2";
        visual.numbers = [1, 2];
        return JSON.stringify(invalid);
      }
    }
    return JSON.stringify(drafts[request.section - 1]);
  }, {
    turn_id: "turn-dynamic-quadratic",
    learner_request: "用 h 和 k 移动整条抛物线。",
    request_parts: ["用 h 和 k 移动整条抛物线。"],
  }, {
    on_rejected_part: (event) => rejectedParts.push(event),
  });

  assert.equal(generated.model_calls, 4);
  assert.equal(firstSectionCalls, 2);
  assert.deepEqual(
    calls.map(({ part, section, attempt }) => ({ part, section, attempt })),
    [
      { part: "bootstrap", section: undefined, attempt: 1 },
      { part: "section", section: 1, attempt: 1 },
      { part: "section", section: 2, attempt: 1 },
      { part: "section", section: 3, attempt: 1 },
    ],
  );
  assert.equal(rejectedParts.length, 1);
  assert.equal(rejectedParts[0].section, 1);
  assert.equal(rejectedParts[0].error.code, "LESSON_PLAN_INTERACTION_MISMATCH");
  assert.match(rejectedParts[0].error.message, /moving the whole curve/u);
  const repairedCall = calls.filter((call) => call.label === "lesson-plan-section"
    && call.section === 1).at(-1);
  assert.match(repairedCall.prompt, /previous_validation_error/u);
  assert.match(repairedCall.prompt, /moving the whole curve/u);
  const plot = generated.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  );
  assert.match(plot.content.curves[0].expression, /number_01/u);
  assert.match(plot.content.curves[0].expression, /number_02/u);
  assert.equal(plot.content.points, undefined);
  const firstSectionSchema = calls.find((call) => call.label === "lesson-plan-section").response_schema;
  const visualContentSchema = firstSectionSchema.properties.course_visual_creates.properties.visual_1
    .properties.content;
  const parameterSchema = visualContentSchema.properties.parameters;
  const parameters = parameterSchema.properties;
  assert.ok(visualContentSchema.required.includes("parameters"));
  assert.ok(parameterSchema.required.includes("formulas"));
  assert.ok(parameters.formulas);
  assert.equal(parameters.formulas.type, "array");
  assert.equal(parameters.formulas.items.type, "string");
  assert.equal(parameters.formula, undefined);
  assert.equal(parameters.expression, undefined);
  assert.equal(parameters.expressions, undefined);
  assert.equal(parameters.expression_tokens, undefined);
  assert.equal(parameters.number_effect, undefined);
});

test("the staged model path lowers several static formulas into one multi-curve plot", async () => {
  const plan = completeLessonPlanFixtures.square_function;
  const decimal = (value) => ({ mantissa: Math.round(value * 10 ** 6), scale: 6 });
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers.map((number) => ({
      ...number,
      initial: decimal(number.initial),
      min: decimal(number.min),
      max: decimal(number.max),
      student_control: {
        ...number.student_control,
        step: decimal(number.student_control.step),
      },
    })),
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2, 3] }],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual")
        .map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: { summary: plan.close.summary },
  };
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  Object.assign(outline, modelCourseVisualStructure(plan, drafts));
  const visual = drafts[0].course_visual_creates.visual_1.content;
  delete visual.parameters.sample_x_numbers;
  visual.parameters.formulas = ["x", "x^2", "log x", "log_2 x", "log_3(x)", "log4(x)"];
  visual.parameters.curve_labels = [
    "y = x",
    "y = x^2",
    "y = log(x)",
    "y = log₂(x)",
    "y = log₃(x), parenthesized",
    "y = log₄(x), compact",
  ];

  const calls = [];
  const programAdjustments = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push(request);
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-static-function-comparison",
    learner_request: "把 y=x、y=x^2 和 y=log(x) 画在同一个坐标系中。",
    request_parts: ["把 y=x、y=x^2 和 y=log(x) 画在同一个坐标系中。"],
  }, {
    on_program_adjustment: (adjustment) => programAdjustments.push(adjustment),
  });

  const plot = generated.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  );
  assert.deepEqual(
    plot.content.curves.map((curve) => [curve.expression, curve.label]),
    [
      ["x", "y = x"],
      ["(x)^(2)", "y = x^2"],
      ["log(x)", "y = log(x)"],
      ["(log(x))/(log(2))", "y = log₂(x)"],
      ["(log(x))/(log(3))", "y = log₃(x), parenthesized"],
      ["(log(x))/(log(4))", "y = log₄(x), compact"],
    ],
  );
  assert.equal(plot.content.points, undefined, "a static comparison must not inherit a stray moving point");
  assert.equal(
    generated.lesson.lesson.variables?.[0]?.control,
    undefined,
    "an unbound model number must not create a dead slider",
  );
  assert.equal(
    generated.lesson.steps.flatMap((step) => step.beats)
      .flatMap((beat) => beat.actions)
      .some((action) => action.do === "animate"),
    false,
    "an unbound model number must not leave a dead animation",
  );
  assert.equal(generated.lesson.lesson.activities, undefined);
  const laterSectionCall = calls.find((call) => (
    call.label === "lesson-plan-section" && call.section === 2
  ));
  const laterSectionPrompt = JSON.parse(laterSectionCall.prompt);
  const laterMomentProperties = laterSectionCall.response_schema
    .properties.moments.items.properties;
  assert.deepEqual(laterSectionPrompt.course_and_section.numbers, []);
  assert.equal("number_state_at_start" in laterSectionPrompt.course_and_section, false);
  assert.equal("animations" in laterMomentProperties, false);
  assert.equal("number_activities" in laterSectionCall.response_schema.properties, false);
  assert.ok(programAdjustments.some((adjustment) => (
    adjustment.kind === "number_interaction_removed"
      && adjustment.reason === "number_not_bound_to_any_executable_visual"
  )));
  assert.ok(programAdjustments.some((adjustment) => (
    adjustment.kind === "number_interaction_removed"
      && adjustment.reason === "activity_depends_on_number_without_an_executable_visual"
  )));

  const noisyDrafts = structuredClone(drafts);
  const noisyVisual = noisyDrafts[0].course_visual_creates.visual_1.content;
  noisyVisual.parameters.formulas = ["x", "x", "x^2"];
  noisyVisual.parameters.expression = "x^9";
  noisyVisual.parameters.expressions = ["x^8"];
  noisyVisual.parameters.curve_labels = ["mismatched label"];
  noisyVisual.numbers = [1];
  const normalized = await generateLessonPlanWithModel(async (request) => {
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, noisyDrafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, noisyDrafts);
  }, {
    turn_id: "turn-noisy-static-function-comparison",
    learner_request: "比较 y=x 和 y=x^2。",
    request_parts: ["比较 y=x 和 y=x^2。"],
  });
  const normalizedPlot = normalized.lesson.steps[0].beats[0].actions.find(
    (action) => action.do === "write" && action.kind === "plot",
  );
  assert.deepEqual(
    normalizedPlot.content.curves.map((curve) => [curve.expression, curve.label]),
    [
      ["x", "y = x"],
      ["(x)^(2)", "y = x²"],
    ],
  );
  assert.equal(normalizedPlot.content.points, undefined);
  assert.equal(normalized.lesson.lesson.variables?.[0]?.control, undefined);

  const invalidDrafts = structuredClone(drafts);
  invalidDrafts[0].course_visual_creates.visual_1.content.parameters.formulas = ["x+n1", "x^2"];
  let firstSectionAttempts = 0;
  const repaired = await generateLessonPlanWithModel(async (request) => {
    if (request.label === "lesson-plan-bootstrap") {
      firstSectionAttempts += 1;
      return bootstrapModelResponse(request, outline, invalidDrafts[0]);
    }
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    if (request.section === 1) {
      firstSectionAttempts += 1;
      if (firstSectionAttempts === 1) return sectionModelResponse(request, invalidDrafts);
    }
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-repaired-dynamic-function-comparison",
    learner_request: "比较 y=x、y=x^2 和 y=log(x)。",
    request_parts: ["比较 y=x、y=x^2 和 y=log(x)。"],
  });
  assert.equal(firstSectionAttempts, 2);
  assert.equal(repaired.lesson.steps.length, drafts.length);

  const unsupportedCalls = [];
  const unsupported = await generateLessonPlanWithModel(async (request) => {
    unsupportedCalls.push({ label: request.label, section: request.section });
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, invalidDrafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, invalidDrafts);
  }, {
    turn_id: "turn-invalid-dynamic-function-comparison",
    learner_request: "比较两条会随同一个数值变化的曲线。",
    request_parts: ["比较两条会随同一个数值变化的曲线。"],
  });
  assert.equal(unsupported.disposition, "unsupported");
  assert.match(unsupported.learner_response, /同一张函数图/u);
  assert.deepEqual(unsupportedCalls, [
    { label: "lesson-plan-bootstrap", section: undefined },
    { label: "lesson-plan-section", section: 1 },
  ]);
});

test("the course outline creates one visual position and later sections can only reuse it", async () => {
  const plan = completeLessonPlanFixtures.quadratic_translation;
  const decimal = (value) => ({ mantissa: Math.round(value * 10 ** 6), scale: 6 });
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers.map((number) => ({
      ...number,
      initial: decimal(number.initial),
      min: decimal(number.min),
      max: decimal(number.max),
      student_control: { ...number.student_control, step: decimal(number.student_control.step) },
    })),
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2, 3] }],
    course_visuals: [{
      required_features: ["cartesian_function_curve"],
      create_section: 1,
      use_sections: [1, 2, 3],
      relation: "primary",
    }],
    sections: plan.sections.map(({ purpose, reusable_items }) => ({
      purpose,
      reusable_items: (reusable_items ?? []).filter((item) => item.board_kind !== "visual"),
    })),
    close: { summary: plan.close.summary },
  };
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const firstVisual = drafts[0].moments.flatMap((moment) => moment.visual_creates)[0];
  const canonicalFirstVisual = structuredClone(firstVisual);
  delete canonicalFirstVisual.reusable_item;
  delete canonicalFirstVisual.content.capability;
  drafts[0].course_visual_creates = { visual_1: { moment: 1, ...canonicalFirstVisual } };
  delete drafts[0].moments[0].visual_creates;
  const calls = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push(request);
    if (request.part === "bootstrap") {
      return bootstrapModelResponse(request, outline, {
        moments: [{ narration: "先看这条曲线。", delivery: "patient" }],
      });
    }
    if (request.part === "outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-course-visual-registry",
    learner_request: "解释 h 和 k 如何平移同一条抛物线。",
    request_parts: ["解释 h 和 k 如何平移同一条抛物线。"],
  });

  assert.equal(generated.outline.course_visuals.length, 1);
  assert.deepEqual(generated.outline.course_visuals[0], {
    capability: "function_plot",
    create_section: 1,
    use_sections: [1, 2, 3],
    relation: "primary",
    reusable_item: 1,
  });
  const firstSectionCall = calls.find((call) => call.part === "section" && call.section === 1);
  const firstSectionPrompt = JSON.parse(firstSectionCall.prompt);
  assert.equal(firstSectionPrompt.lesson_outline, undefined);
  assert.equal(firstSectionPrompt.request_parts, undefined);
  assert.equal(firstSectionPrompt.course_and_section.section.section, 1);
  assert.deepEqual(firstSectionPrompt.course_and_section.previous_sections, []);
  assert.equal(firstSectionPrompt.visuals_for_section[0].mode, "create");
  const sharedSectionSchema = firstSectionCall.response_schema;
  assert.ok(sharedSectionSchema.properties.course_visual_creates.properties.visual_1);
  assert.equal("visual_creates" in sharedSectionSchema.properties.moments.items.properties, false);
  const plots = generated.lesson.steps.flatMap((step) => step.beats)
    .flatMap((beat) => beat.actions)
    .filter((action) => action.do === "write" && action.kind === "plot");
  assert.equal(plots.length, 1);
});

test("an explicitly unsupported request stops before any section model call", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const outline = {
    version: plan.version,
    title: plan.title,
    goals: plan.goals,
    numbers: plan.numbers,
    request_coverage: [
      { request_part: 1, treatment: "teach", sections: [1] },
      { request_part: 2, treatment: "unsupported", sections: [], reason: "the requested interaction is unavailable" },
    ],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual")
        .map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: plan.close,
  };
  Object.assign(outline, modelCourseVisualStructure(plan));
  const calls = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    calls.push(request.label);
    if (request.label === "lesson-plan-bootstrap") {
      return bootstrapModelResponse(request, outline, {
        moments: [{ narration: "", delivery: "neutral" }],
      });
    }
    return JSON.stringify(outline);
  }, {
      turn_id: "turn-unsupported-before-sections",
      learner_request: "请讲解这个概念，并展示当前不支持的交互。",
      request_parts: ["讲解这个概念", "展示当前不支持的交互"],
  });
  assert.deepEqual(generated, {
    disposition: "unsupported",
    learner_response: "目前还不能完整生成这节课：the requested interaction is unavailable",
    model_calls: 1,
  });
  assert.deepEqual(calls, ["lesson-plan-bootstrap"]);
});


test("automatic quadratic viewport keeps reachable vertices without flattening the initial curve", () => {
  const plan = structuredClone(completeLessonPlanFixtures.quadratic_translation);
  for (const section of plan.sections) for (const moment of section.moments) for (const action of moment.actions) {
    if (action.content?.capability === "function_plot") {
      for (const key of ["x_min", "x_max", "y_min", "y_max"]) delete action.content.parameters[key];
    }
  }
  const {lesson} = compileAndValidateLessonPlan(plan);
  const plot = lesson.steps.flatMap(s=>s.beats.flatMap(b=>b.actions)).find(a=>a.kind === "plot").content;
  // The initial vertex and its shape are framed with equal units; slider
  // extremes the lesson never shows do not widen the frame.
  assert.ok(plot.axes.x.min < -2 && plot.axes.x.max > 2, JSON.stringify(plot.axes));
  assert.ok(plot.axes.y.min < 0 && plot.axes.y.max > 4, JSON.stringify(plot.axes));
  assert.ok(plot.axes.x.max - plot.axes.x.min <= 16, "parameter extremes must not flatten the lesson");
  assert.ok(plot.axes.y.max - plot.axes.y.min <= 20, "parameter extremes must not flatten the lesson");
  assert.equal(plot.axes.equal_scale, true);
});


test("circle area uses true sectors whose total area is invariant during rearrangement", () => {
  const compiled = compileAndValidateLessonPlan(samplePlan("circle_area_rearrangement"));
  const panels = compiled.lesson.steps[0].beats[0].actions.filter(a => a.kind === "geometry");
  assert.deepEqual(panels.map(p => p.content.arcs.length), [8, 16]);
  for (const {content} of panels) {
    for (const progress of [0, .25, .5, 1]) {
      let area = 0;
      for (const arc of content.arcs) {
        assert.equal(arc.filled, true);
        const angle = key => {
          const binding = content.bindings.find(b => b.target === `${arc.as}.${key}`);
          return binding ? evaluateMathExpression(binding.expression, {number_01:progress}) : arc[key];
        };
        area += arc.radius ** 2 * (angle("end_angle") - angle("start_angle")) / 2;
      }
      assert.ok(Math.abs(area - Math.PI * content.arcs[0].radius ** 2) < 1e-9);
    }
  }
});

test("circle proof cannot be substituted with polygon rearrangement", () => {
  const plan = samplePlan("geometric_rearrangement");
  plan.sections[0].moments[0].narration = "把圆拼成矩形，推导圆的面积公式。";
  assert.throws(() => compileAndValidateLessonPlan(plan), error => error.code === "LESSON_PLAN_TEACHING_MISMATCH");
});

test("two independent point claims require two sample inputs", () => {
  const plan = samplePlan("function_plot");
  plan.sections[0].moments[0].narration = "移动两个点观察割线。";
  assert.throws(() => compileAndValidateLessonPlan(plan), error => error.code === "LESSON_PLAN_INTERACTION_MISMATCH");
});

test("slope parameter lessons supply fixed reference points with computed secant feedback", () => {
  const plan = samplePlan("function_plot");
  plan.title = "斜率是什么";
  const visual = plan.sections[0].moments[0].actions[0].content;
  delete visual.parameters.expression;
  delete visual.parameters.expressions;
  delete visual.parameters.sample_x_numbers;
  visual.parameters.expression_tokens = [
    {kind:"number",number:1}, {kind:"input"}, {kind:"operator",operator:"multiply"},
  ];
  const compiled = compileAndValidateLessonPlan(plan);
  const plot = compiled.lesson.steps[0].beats[0].actions.find(a => a.kind === "plot");
  assert.equal(plot.content.points.length, 2);
  assert.equal(plot.content.sample_input, "fixed_x");
  assert.equal(plot.content.measurement, "secant");
});


test("default two-point controls begin apart but remain independently bound", () => {
  const plan = structuredClone(completeLessonPlanFixtures.quadratic_translation);
  const visual = plan.sections[0].moments[0].actions[0].content;
  delete visual.parameters.expression_tokens;
  visual.parameters.expression = "x^2";
  visual.parameters.sample_x_numbers = [1, 2];
  plan.sections[0].purpose = "比较两点";
  plan.sections[0].moments[0].narration = "分别移动 A、B 观察割线。";
  const compiled = compileAndValidateLessonPlan(plan);
  const [a,b] = compiled.lesson.lesson.variables;
  assert.notEqual(a.initial,b.initial);
  const plot = compiled.lesson.steps[0].beats[0].actions.find(a => a.kind === "plot").content;
  const values = {[a.as]:1,[b.as]:3};
  const pointX = plot.bindings.filter(binding => binding.target.endsWith(".x"));
  assert.deepEqual(pointX.map(binding => evaluateMathExpression(binding.expression,values)),[1,3]);
});

test("a later chapter cannot claim that fixed-line sampling changes its slope", () => {
  const plan = structuredClone(completeLessonPlanFixtures.quadratic_translation);
  const visual = plan.sections[0].moments[0].actions[0].content;
  visual.parameters.expression_tokens = [{kind:"input"}];
  visual.parameters.sample_x_numbers = [1, 2];
  plan.sections[0].purpose = "固定直线上的点";
  plan.sections[0].moments[0].narration = "移动两点观察斜率保持不变。";
  plan.sections[1].moments[0].narration = "移动点 B，直线的斜率随之改变。";
  assert.throws(() => compileAndValidateLessonPlan(plan),error => error.code === "LESSON_PLAN_TEACHING_MISMATCH");
});


test("fixed-line slope definitions may refer to coordinate changes", () => {
  const plan = structuredClone(completeLessonPlanFixtures.quadratic_translation);
  plan.sections[0].moments[0].actions[0].content.parameters.expression_tokens = [{kind:"input"}];
  plan.sections[0].moments[0].actions[0].content.parameters.sample_x_numbers = [1, 2];
  plan.sections[0].purpose = "固定直线上的点";
  plan.sections[0].moments[0].narration = "斜率表示纵坐标变化量与横坐标变化量的比值。";
  assert.doesNotThrow(() => compileAndValidateLessonPlan(plan));
});


test("plot formula display labels use readable symbols with minimal parentheses", async () => {
  const bundle = await build({entryPoints:[resolve(root,"src/recipe-kit.ts")],bundle:true,platform:"node",format:"esm",write:false,logLevel:"silent"});
  const { formatMathExpressionDisplay, displayNumberSymbols } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`);
  const plan = { numbers: [
    { label: "顶点横坐标h", initial: -1, min: -3, max: 3 },
    { label: "顶点纵坐标k", initial: 4, min: -2, max: 6 },
  ]};
  const symbols = displayNumberSymbols(plan, [1, 2]);
  const fmt = (tokens) => formatMathExpressionDisplay(tokens, (index) => symbols.get(index) ?? `n${index}`);
  const number = (value) => ({ kind: "number", number: value });
  const literal = (value) => ({ kind: "literal", value });
  const operator = (op) => ({ kind: "operator", operator: op });
  assert.equal(fmt([{ kind: "input" }, number(1), operator("subtract"), literal(2), operator("power"), { kind: "negate" }, number(2), operator("add")]), "−(x − h)² + k");
  assert.equal(fmt([literal(2), { kind: "input" }, operator("multiply"), literal(3), operator("add")]), "2x + 3");
  assert.equal(fmt([literal(1), { kind: "input" }, literal(1), operator("add"), operator("divide")]), "1/(x + 1)");
  assert.equal(fmt([literal(2), literal(3), { kind: "negate" }, operator("multiply")]), "2·(−3)");
  assert.equal(fmt([{ kind: "input" }, number(1), { kind: "negate" }, operator("add")]), "x − h");
  assert.equal(fmt([{ kind: "input" }, number(1), { kind: "negate" }, operator("subtract")]), "x + h");
  assert.equal(fmt([{ kind: "input" }, literal(2), operator("power"), literal(3), operator("power")]), "(x²)³");
  assert.equal(fmt([literal(2), { kind: "input" }, operator("multiply"), { kind: "function", name: "sin" }]), "sin(2x)");
  assert.equal(fmt([literal(2), literal(3), operator("multiply")]), "2·3");

  const colliding = displayNumberSymbols({ numbers: [{ label: "系数" }, { label: "系数" }] }, [1, 2]);
  assert.equal(colliding.get(1), "系数₁");
  assert.equal(colliding.get(2), "系数₂");
  assert.equal(displayNumberSymbols({ numbers: [{ label: "时间" }] }, [1]).get(1), "时间");
  assert.equal(displayNumberSymbols({ numbers: [{ initial: 0 }] }, [1]).get(1), "n1");
  assert.equal(displayNumberSymbols({ numbers: [{ label: "旋转角 θ" }] }, [1]).get(1), "θ");
  assert.equal(displayNumberSymbols({ numbers: [{ label: "slope" }] }, [1]).get(1), "slope");
  const names = { numbers: [{ label: "h" }, { label: "h" }, { label: "h₁" }, { label: "x" }] };
  const ordered = displayNumberSymbols(names, [1, 2, 3, 4]);
  assert.equal(new Set(ordered.values()).size, 4);
  assert.notEqual(ordered.get(4), "x");
  assert.deepEqual(ordered, displayNumberSymbols(names, [4, 2, 1, 3]));
  assert.equal(fmt([literal(2), literal(3), {kind:"input"}, operator("power"), operator("multiply")]), "2·3^x");
  assert.equal(fmt([{kind:"input"}, literal(2), literal(3), operator("power"), operator("power")]), "x^(2³)");
});

test("later narration must not promise direct dragging of plot points", () => {
  const plan = structuredClone(completeLessonPlanFixtures.quadratic_translation);
  plan.sections[1].moments[0].narration = "现在拖动点 B。";
  // The words to the model state the fact and name no control (owner, 2026-11-28).
  assert.throws(() => compileAndValidateLessonPlan(plan),error => error.code === "LESSON_PLAN_INTERACTION_MISMATCH"
    && /cannot be dragged/.test(error.message) && !/slider|滑块|滑杆/i.test(error.message));
});

test("narration the point rewrite reached passes the drag check, with a drag form left beside it (owner, 2026-11-28)", () => {
  const plan=structuredClone(completeLessonPlanFixtures.quadratic_translation);
  Object.assign(plan.sections[0].moments[0].actions[0].content.parameters, { expression_tokens: [{kind:"input"}], sample_x_numbers: [1, 2] });
  plan.sections[0].purpose="观察固定直线";
  // The rewrite reaches "直接拖动点 A" but not "拖动一下 B 点". Before the rewrite stopped naming the slider, its "滑块"
  // let the narration pass; its own phrase does now, so no repair round is asked for.
  plan.sections[0].moments[0].narration="直接拖动点 A，再拖动一下 B 点，斜率保持不变。";
  const say=compileAndValidateLessonPlan(plan).lesson.steps[0].beats[0].say;
  assert.match(say,/改变点 A 的横坐标/);
  assert.doesNotMatch(say,/滑块|滑杆/);
  // Narration the rewrite never reached is still refused.
  plan.sections[0].moments[0].narration="再拖动一下 B 点，斜率保持不变。";
  assert.throws(() => compileAndValidateLessonPlan(plan),error => error.code === "LESSON_PLAN_INTERACTION_MISMATCH");
});

test("finite circle rearrangement must not claim an exact rectangle", () => {
  const plan=samplePlan("circle_area_rearrangement");
  plan.sections[0].moments[0].narration="拼成图形的高正好等于半径 r，底等于 πr。";
  assert.throws(() => compileAndValidateLessonPlan(plan),error => error.code === "LESSON_PLAN_TEACHING_MISMATCH");
  plan.sections[0].moments[0].narration="等分越来越细时，底趋近 πr，高趋近 r。";
  assert.doesNotThrow(() => compileAndValidateLessonPlan(plan));
});


test("known two-point input wording is normalized without a model repair", () => {
  const plan=structuredClone(completeLessonPlanFixtures.quadratic_translation);
  Object.assign(plan.sections[0].moments[0].actions[0].content.parameters, { expression_tokens: [{kind:"input"}], sample_x_numbers: [1, 2] });
  plan.sections[0].purpose="观察固定直线";
  plan.sections[0].moments[0].narration="请直接拖动点 B，斜率保持不变。";
  const compiled=compileAndValidateLessonPlan(plan);
  // The program says what changes, never the control or how to work it (owner, 2026-11-28).
  assert.match(compiled.lesson.steps[0].beats[0].say,/改变点 B 的横坐标/);
  assert.doesNotMatch(compiled.lesson.steps[0].beats[0].say,/滑块|拖/);
  assert.match(compiled.lesson.steps[0].beats[0].say,/斜率保持不变/);
});

test("fixed-line sample narration is normalized to the interaction that exists", () => {
  const plan=structuredClone(completeLessonPlanFixtures.quadratic_translation);
  Object.assign(plan.sections[0].moments[0].actions[0].content.parameters, { expression_tokens: [{kind:"input"}], sample_x_numbers: [1, 2] });
  plan.sections[0].purpose="观察固定直线";
  plan.sections[0].moments[0].narration="现在请调整点 A 或点 B 的位置，观察纵向与横向变化量如何影响斜率的大小。";
  const activity=plan.sections.flatMap(section=>section.student_activities??[])[0];
  activity.prompt="请调整点 A，观察斜率如何变化。";
  activity.hints=["注意直线的倾斜状态会相应改变。","纵向与横向距离的比值也会随之改变。"];
  activity.success_message="很好！你成功移动了点 B，直线的斜率已经更新。";
  const compiled=compileAndValidateLessonPlan(plan);
  assert.match(compiled.lesson.steps[0].beats[0].say,/改变点 A 或点 B 的横坐标/);
  assert.doesNotMatch(compiled.lesson.steps[0].beats[0].say,/滑块/);
  assert.match(compiled.lesson.steps[0].beats[0].say,/Δx 与 Δy 同比例变化/);
  assert.match(compiled.lesson.steps[0].beats[0].say,/斜率保持不变/);
  assert.doesNotMatch(compiled.lesson.steps[0].beats[0].say,/斜率数值会发生怎样的变化/);
  assert.match(compiled.lesson.lesson.tasks[0].prompt,/斜率保持不变/);
  assert.match(compiled.lesson.lesson.tasks[0].hints[0],/比值是否保持不变/);
  assert.match(compiled.lesson.lesson.tasks[0].hints[1],/比值是否保持不变/);
  assert.match(compiled.lesson.lesson.tasks[0].success_message,/斜率保持不变/);
});

test("a precise four-dimensional hypercube rotation is rejected before a model call", async () => {
  let calls=0;
  const generated=await generateLessonPlanWithModel(async () => {
    calls+=1;
    throw new Error("model should not be called");
  },{
    turn_id:"turn-local-unsupported-hypercube",
    learner_request:"画出四维超立方体的精确四维旋转",
    request_parts:["画出四维超立方体的精确四维旋转"],
  });
  assert.equal(calls,0);
  assert.equal(generated.disposition,"unsupported");
  assert.equal(generated.model_calls,0);
  assert.match(generated.learner_response,/不能精确模拟/);
});

test("an explicit two-point request converts a mistaken curve parameter into two sample controls", async () => {
  const plan=structuredClone(completeLessonPlanFixtures.quadratic_translation);
  const drafts=plan.sections.map(({moments,student_activities},index)=>toModelSectionDraft({
    version:plan.version,
    section:index+1,
    moments,
    ...(student_activities?{student_activities}:{}),
  }));
  const outline=stagedOutline(plan,drafts);
  drafts[0].course_visual_creates.visual_1.content.parameters.formulas=["x-n1-1"];
  drafts[0].moments[0].narration="移动点 A 或点 B 的位置，观察纵向高度差变大而横向距离不变。";
  const rejections=[];
  const generated=await generateLessonPlanWithModel(async request=>{
    if(request.label==="lesson-plan-bootstrap")return bootstrapModelResponse(request,outline,drafts[0]);
    return sectionModelResponse(request,drafts);
  },{
    turn_id:"turn-two-independent-points",
    learner_request:"用两个可以分别移动的点解释斜率。",
    request_parts:["用两个可以分别移动的点解释斜率。"],
  },{on_rejected_part:event=>rejections.push(event)});
  assert.deepEqual(rejections,[]);
  const plot=generated.lesson.steps.flatMap(step=>step.beats).flatMap(beat=>beat.actions)
    .find(action=>action.do==="write"&&action.kind==="plot").content;
  assert.equal(generated.lesson.lesson.variables[0].control.kind,"slider");
  assert.equal(generated.lesson.lesson.variables[1].control.kind,"slider");
  assert.equal(plot.points.length,2);
  assert.equal(plot.bindings.filter(binding=>binding.target.endsWith(".x")).length,2);
  assert.equal(plot.bindings.filter(binding=>binding.target.endsWith(".y")).length,2);
  assert.equal(plot.measurement,"secant");
  assert.doesNotMatch(plot.curves[0].expression,/number_0[12]/);
  assert.match(generated.lesson.steps[0].beats[0].say,/斜率保持不变/);
});


test("independent replay and practice starts are explicit without changing legacy defaults", () => {
  const plan = samplePlan("coordinate_circle");
  const legacy = compileAndValidateLessonPlan(plan);
  assert.equal(legacy.lesson.lesson.tasks[0].start, undefined);
  assert.equal(legacy.lesson.steps[1].beats[0].start, undefined);
  plan.sections[1].moments[0].restart_numbers = [1];
  const compiled = compileAndValidateLessonPlan(plan, { construction_rules: "explicit-v1" });
  assert.deepEqual(compiled.lesson.steps[1].beats[0].start, { kind: "replay", variables: ["number_01"] });
  assert.deepEqual(compiled.lesson.lesson.tasks[0].start, { kind: "practice", variables: ["number_01"] });
  plan.sections[1].moments[0].restart_numbers = [99];
  assert.throws(() => compileAndValidateLessonPlan(plan), /unknown restart number/);
});

test("circle radius formula reads its shared number without replacing it with radius or narrowing height", () => {
  const plan = samplePlan("coordinate_circle");
  plan.numbers[0] = { ...plan.numbers[0], initial: 1, min: 0, max: 8 };
  const visual = plan.sections[0].moments[0].actions.find(action => action.kind === "visual");
  visual.content.parameters = { radius_expression: "sqrt(n1)" };
  const compiled = compileAndValidateLessonPlan(plan);
  const circle = compiled.lesson.steps[0].beats[0].actions.find(action => action.kind === "geometry");
  assert.equal(compiled.lesson.lesson.variables[0].min, 0);
  assert.deepEqual(circle.content.bindings, [{ target: "circle.radius", expression: "sqrt(number_01)", allow_zero: true, label: { prefix: "r = ", precision: 2 } }]);
  assert.ok(circle.content.axes.x.max >= Math.sqrt(8));
  visual.content.parameters.radius_expression = "sqrt(unknown)";
  assert.throws(() => compileAndValidateLessonPlan(plan), /Unknown variable/);
});


test("live shared-height response survives generation sanitization and retains global request", async () => {
  const { readFile } = await import("node:fs/promises");
  const fixture = JSON.parse(await readFile(resolve(root, "test/fixtures/shared-height-circle-generation.json"), "utf8"));
  const responses = [...fixture.responses];
  const calls = [];
  const generated = await generateLessonPlanWithModel(async request => {
    calls.push(request);
    assert.equal(JSON.parse(request.prompt).course_context.learner_request, fixture.input.learner_request);
    assert.ok(responses.length, "unexpected repair call");
    return responses.shift();
  }, { ...fixture.input, turn_id: "replay-height-circle" });
  assert.equal(calls.length, 4);
  assert.equal(responses.length, 0);
  const writes = generated.lesson.steps.flatMap(s => s.beats).flatMap(b => b.actions).filter(a => a.do === "write");
  const circle = writes.find(a => a.kind === "geometry");
  assert.equal(circle.content.bindings[0].expression, "sqrt(number_01)");
  assert.equal(circle.content.bindings[0].allow_zero, true);
  assert.ok(writes.find(a => a.kind === "scene3d").content.bindings.some(b => b.expression === "number_01"));
});

test("static section zero and comparison axis labels are respected without invented secant", () => {
  const plan = samplePlan("function_surface_with_section");
  delete plan.numbers;
  delete plan.sections[0].student_activities;
  plan.sections[0].moments[0].actions = plan.sections[0].moments[0].actions.filter(a => a.action !== "animate");
  const visual = plan.sections[0].moments[0].actions.find(a => a.kind === "visual");
  delete visual.content.numbers;
  visual.content.parameters = { expression: "x^2-y^2", section_axis: "x", section_value: 0 };
  const scene = compileAndValidateLessonPlan(plan).lesson.steps[0].beats[0].actions.find(a => a.kind === "scene3d");
  assert.equal(scene.content.sections[0].value, 0);
  const comparison = samplePlan("function_plot");
  delete comparison.numbers;
  delete comparison.sections[0].student_activities;
  comparison.sections[0].moments[0].actions = comparison.sections[0].moments[0].actions.filter(a => a.action !== "animate");
  comparison.title = "slope tangent comparison";
  const plotVisual = comparison.sections[0].moments[0].actions.find(a => a.kind === "visual");
  delete plotVisual.content.numbers;
  plotVisual.content.parameters = { expressions: ["x^2+1", "2*x"], x_label: "x", y_label: "z" };
  const plot = compileAndValidateLessonPlan(comparison).lesson.steps[0].beats[0].actions.find(a => a.kind === "plot");
  assert.equal(plot.content.axes.y.label, "z");
  assert.equal(plot.content.points, undefined);
  assert.equal(plot.content.curves.length, 2);
});


test("later practice retains controls of earlier persistent visuals without a focus declaration", async () => {
  const { readFile } = await import("node:fs/promises");
  const fixture = JSON.parse(await readFile(resolve(root, "test/fixtures/later-practice-generation.json"), "utf8"));
  const responses = [...fixture.responses];
  let inspected = false;
  await generateLessonPlanWithModel(async request => {
    if (request.section === 4) {
      const prompt = JSON.parse(request.prompt);
      assert.deepEqual(prompt.visuals_for_section, []);
      assert.deepEqual(prompt.course_and_section.numbers.map(n => n.number), [1]);
      assert.ok(request.response_schema.properties.number_activities);
      inspected = true;
    }
    assert.ok(responses.length, "unexpected repair call");
    return responses.shift();
  }, { ...fixture.input, turn_id: "replay-later-practice" });
  assert.equal(inspected, true);
});

test("a later section's typed question becomes a numeric answer task; the first playable request stays unchanged", async () => {
  const { readFile } = await import("node:fs/promises");
  const fixture = JSON.parse(await readFile(resolve(root, "test/fixtures/later-practice-generation.json"), "utf8"));
  const responses = [...fixture.responses];
  const third = JSON.parse(responses[2]);
  third.answer_activities = [{
    prompt: "截线 g(x) = x^2 + 1 在 x = 3 处的切线斜率是多少？",
    answer: "6",
    check: "2*3",
    unit: "",
    hints: ["先求 g'(x)，再代入 x = 3。"],
  }];
  responses[2] = JSON.stringify(third);
  const schemas = [];
  const generated = await generateLessonPlanWithModel(async request => {
    schemas.push({ section: request.section, properties: Object.keys(request.response_schema.properties) });
    assert.ok(responses.length, "unexpected repair call");
    return responses.shift();
  }, { ...fixture.input, turn_id: "replay-typed-question" });
  const firstRequest = schemas[0];
  assert.equal(firstRequest.properties.includes("answer_activities"), false, "the bootstrap request does not grow");
  assert.ok(schemas.filter(call => call.section >= 2).every(call => call.properties.includes("answer_activities")));
  const task = generated.lesson.lesson.tasks.find(candidate => candidate.completion.kind === "numeric_answer");
  assert.equal(task.completion.answer, "6");
  assert.equal("unit" in task.completion, false, "an empty unit is no unit, not a rejected section");
  assert.deepEqual(task.allowed_operations, [{ kind: "answer_entry" }]);
  assert.ok(task.anchor.startsWith("section-03-"), "the question sits by a card of its own section");
});

test("a later section's typed question that fails its check is dropped without a repair call", async () => {
  const { readFile } = await import("node:fs/promises");
  const fixture = JSON.parse(await readFile(resolve(root, "test/fixtures/later-practice-generation.json"), "utf8"));
  const responses = [...fixture.responses];
  const third = JSON.parse(responses[2]);
  // From the P0 baseline (M07): a step of the algorithm written as the check.
  third.answer_activities = [
    { prompt: "323 和 221 的最大公约数是多少？", answer: "17", check: "323-221*1", hints: ["继续辗转相除。"] },
    { prompt: "x = 3 处的切线斜率是多少？", answer: "6", check: "2*3", hints: ["代入 x = 3。"] },
  ];
  responses[2] = JSON.stringify(third);
  const adjustments = [];
  const rejections = [];
  const generated = await generateLessonPlanWithModel(async () => {
    assert.ok(responses.length, "unexpected repair call");
    return responses.shift();
  }, { ...fixture.input, turn_id: "replay-dropped-question" }, {
    on_program_adjustment: event => { adjustments.push(event); },
    on_rejected_part: event => { rejections.push(event); },
  });
  assert.equal(responses.length, 0);
  assert.deepEqual(rejections, [], "no section is rejected for an optional question");
  assert.deepEqual(generated.lesson.lesson.tasks.filter(task => task.completion.kind === "numeric_answer").map(task => task.completion.answer), ["6"]);
  const dropped = adjustments.filter(event => event.kind === "answer_activity_removed");
  assert.equal(dropped.length, 1);
  assert.equal(dropped[0].section, 3);
  assert.match(dropped[0].reason, /answer 17 does not equal its check 323-221\*1/);
});

test("a later section's typed question with a blank hint is dropped, not a failed lesson", async () => {
  const { readFile } = await import("node:fs/promises");
  const fixture = JSON.parse(await readFile(resolve(root, "test/fixtures/later-practice-generation.json"), "utf8"));
  const responses = [...fixture.responses];
  const third = JSON.parse(responses[2]);
  third.answer_activities = [{ prompt: "x = 3 处的切线斜率是多少？", answer: "6", check: "2*3", hints: [" "] }];
  responses[2] = JSON.stringify(third);
  const adjustments = [];
  const generated = await generateLessonPlanWithModel(async () => {
    assert.ok(responses.length, "unexpected repair call");
    return responses.shift();
  }, { ...fixture.input, turn_id: "replay-blank-hint" }, { on_program_adjustment: event => { adjustments.push(event); } });
  assert.equal(generated.lesson.lesson.tasks?.some(task => task.completion.kind === "numeric_answer") ?? false, false);
  assert.match(adjustments.find(event => event.kind === "answer_activity_removed").reason, /hints\[0\]/);
});

test("a one-section lesson asks for practice after it is playable; bad or failed practice never costs the lesson", async () => {
  const { readFile } = await import("node:fs/promises");
  const fixture = JSON.parse(await readFile(resolve(root, "test/fixtures/later-practice-generation.json"), "utf8"));
  const bootstrap = JSON.parse(fixture.responses[0]);
  const outline = bootstrap.outline;
  outline.sections = [outline.sections[0]];
  outline.request_coverage = outline.request_coverage.map(item => ({ ...item, sections: [1] }));
  outline.course_visuals = outline.course_visuals.filter(v => v.use_sections.includes(1)).map(v => ({ ...v, use_sections: [1] }));
  const generate = async (practiceResponse) => {
    const events = [];
    const result = await generateLessonPlanWithModel(async request => {
      events.push(request.part);
      if (request.part === "bootstrap") return JSON.stringify(bootstrap);
      assert.equal(request.part, "practice");
      assert.deepEqual(Object.keys(request.response_schema.properties), ["answer_activities"]);
      assert.ok(JSON.parse(request.prompt).lesson.taught.length > 0);
      return practiceResponse();
    }, { ...fixture.input, turn_id: "one-section-practice" }, {
      on_playable_prefix: () => { events.push("playable"); },
    });
    return { events, tasks: result.lesson.lesson.tasks ?? [], steps: result.lesson.steps.length };
  };

  const good = await generate(() => JSON.stringify({ answer_activities: [
    { prompt: "当 y₀ = 2 时，截线在 x = 0 处的 z 值是多少？", answer: "4", check: "0^2+2^2", unit: "", hints: ["把 x = 0、y₀ = 2 代入。"] },
    { prompt: "答案和算式不一致的题", answer: "5", check: "2+2", hints: ["不会出现。"] },
  ] }));
  assert.deepEqual(good.events, ["bootstrap", "playable", "practice"], "practice waits until the section can play");
  assert.equal(good.steps, 1);
  assert.deepEqual(good.tasks.map(task => [task.completion.kind, task.completion.answer]), [["numeric_answer", "4"]],
    "a question that disagrees with its arithmetic is dropped, not repaired");
  assert.ok(good.tasks[0].anchor.startsWith("section-01-"));

  for (const failure of [() => "not json", () => { throw new Error("provider unavailable"); }, () => JSON.stringify({ answer_activities: [] })]) {
    const result = await generate(failure);
    assert.equal(result.steps, 1);
    assert.equal(result.tasks.length, 0, "the lesson is delivered exactly as before");
  }
});

test("new construction supplies opening context without advancing delayed visual content", () => {
  const plan = samplePlan("process_diagram");
  plan.sections[0].moments[0].actions[0].timing = "after_speech";
  const legacy = compileAndValidateLessonPlan(plan).lesson;
  const current = compileAndValidateLessonPlan(plan, { construction_rules: "explicit-v1" }).lesson;
  const preserved = compileAndValidateLessonPlan(plan, { construction_rules: "explicit-v1", opening_policy: { kind: "preserve" } }).lesson;
  const first = current.steps[0].beats[0];
  assert.equal(first.actions[0].as, "opening-title");
  assert.equal(first.actions[0].when, "before_speech");
  assert.deepEqual(first.actions.slice(1), legacy.steps[0].beats[0].actions);
  assert.deepEqual(preserved.steps[0].beats[0].actions, legacy.steps[0].beats[0].actions);
  assert.equal(first.say, legacy.steps[0].beats[0].say);
});

test("a focus frames the formulas and notes its moment wrote before it", () => {
  const actions = [
    { do: "write", as: "formula", kind: "math", when: "during_speech" },
    { do: "write", as: "later-note", kind: "note", when: "after_speech" },
    { do: "write", as: "diagram-card", kind: "plot", when: "during_speech" },
    { do: "focus", targets: ["circle"], when: "during_speech" },
    { do: "write", as: "after-focus", kind: "note", when: "during_speech" },
  ];
  includeWrittenCardsInFocus(actions);
  // The formula written before the focus joins it; a card written later in
  // the moment, or after speech, and non-text kinds are left alone.
  assert.deepEqual(actions[3].targets, ["circle", "formula"]);
  const repeated = [
    { do: "write", as: "formula", kind: "math" },
    { do: "focus", targets: ["formula", "circle"] },
  ];
  includeWrittenCardsInFocus(repeated);
  assert.deepEqual(repeated[1].targets, ["formula", "circle"]);
});

test("a thinking question compiles to an after-lesson reflection anchored to its card", () => {
  const plan = structuredClone(completeLessonPlanFixtures.unit_circle_to_sine);
  plan.sections[1].student_activities = [{
    kind: "reflection",
    prompt: "当 θ 增大到 π 时，sin θ 会怎样变化？",
    answer: "从 1 减小到 0。",
    reference: { source: "local_board_item", moment: 1, item: 2 },
  }];
  const { lesson } = compileLessonPlan(plan);
  assert.deepEqual(lesson.lesson.reflections, [{
    as: "section-02-reflection-01",
    prompt: "当 θ 增大到 π 时，sin θ 会怎样变化？",
    answer: "从 1 减小到 0。",
    anchor: "section-02-moment-01-item-02",
    availability: { kind: "after_lesson" },
  }]);
  assert.equal(lesson.lesson.tasks?.some((task) => task.prompt.includes("sin θ 会怎样")) ?? false, false,
    "a thinking question is not a practice task");
  const validated = compileAndValidateLessonPlan(plan);
  assert.equal(validated.lesson.lesson.reflections?.length, 1, "the pinned OLL validator accepts the reflection");
});

test("a typed question compiles to a numeric answer task by its card, checked against its arithmetic", () => {
  const plan = structuredClone(completeLessonPlanFixtures.unit_circle_to_sine);
  plan.sections[1].student_activities = [{
    kind: "numeric_answer",
    prompt: "一个圆的半径是 3/4，直径是多少？写成最简分数。",
    answer: "1 1/2",
    check: "2 * 3/4",
    simplest_fraction: true,
    reference: { source: "local_board_item", moment: 1, item: 2 },
    hints: ["直径是半径的 2 倍。"],
  }];
  const { lesson } = compileLessonPlan(plan);
  const task = lesson.lesson.tasks?.find((candidate) => candidate.completion.kind === "numeric_answer");
  assert.deepEqual(task, {
    as: "section-02-task-01",
    prompt: "一个圆的半径是 3/4，直径是多少？写成最简分数。",
    availability: { kind: "after_lesson" },
    hints: ["直径是半径的 2 倍。"],
    anchor: "section-02-moment-01-item-02",
    allowed_operations: [{ kind: "answer_entry" }],
    completion: { kind: "numeric_answer", answer: "1 1/2", form: "simplest_fraction" },
  });
  const validated = compileAndValidateLessonPlan(plan);
  assert.ok(validated.lesson.lesson.tasks?.some((candidate) => candidate.completion.kind === "numeric_answer"),
    "the OLL validator accepts the numeric answer task");

  const rejects = (change, pattern) => {
    const copy = structuredClone(plan);
    change(copy.sections[1].student_activities[0]);
    assert.throws(() => compileLessonPlan(copy), pattern);
  };
  rejects((activity) => { activity.answer = "1 1/4"; }, /does not equal its check/);
  rejects((activity) => { activity.check = "2 * r"; }, /arithmetic on numbers only/);
  rejects((activity) => { activity.answer = "6/4"; activity.check = "6/4"; }, /lowest terms/);
  rejects((activity) => { activity.answer = "one and a half"; }, /whole number, decimal, fraction or mixed number/);
  rejects((activity) => { activity.reference = { source: "close" }; }, /reference|board card/);
});

test("a rounded decimal answer matches its check to the places written, and the learner gets the same rounding", () => {
  const base = structuredClone(completeLessonPlanFixtures.unit_circle_to_sine);
  const withAnswer = (answer, check, prompt = "保留两位小数。") => {
    const plan = structuredClone(base);
    plan.sections[1].student_activities = [{
      kind: "numeric_answer", prompt, answer, check,
      reference: { source: "local_board_item", moment: 1, item: 2 }, hints: ["先算比值。"],
    }];
    return plan;
  };
  const completion = (answer, check, prompt) => compileAndValidateLessonPlan(withAnswer(answer, check, prompt)).lesson.lesson.tasks
    .find((task) => task.completion.kind === "numeric_answer").completion;
  // Answers the P0 baseline rejected as unequal although they were correctly rounded.
  assert.deepEqual(completion("11.21", "2.02/18.02*100"), { kind: "numeric_answer", answer: "11.21", tolerance: 0.005000005 });
  assert.equal(completion("27.29", "12.011/44.01*100").tolerance, 0.005000005);
  assert.equal(completion("2.0", "2*3.14*(0.98/9.8)^0.5").tolerance, 0.05000005);
  // An exact answer to a question that does not ask for rounding keeps exact grading.
  assert.deepEqual(completion("0.75", "3/4", "把 3/4 写成小数。"), { kind: "numeric_answer", answer: "0.75" });
  assert.deepEqual(completion("0.3", "0.1+0.2", "计算 0.1+0.2。"), { kind: "numeric_answer", answer: "0.3" });
  for (const [answer, check] of [
    ["12345678.90", "12345678.896"],
    ["12345678.90", "12345678.905"],
    ["1234.567890", "1234.5678904"],
  ]) {
    const graded = completion(answer, check);
    assert.ok(graded.tolerance > 0, `${answer} is a rounded answer`);
    assert.equal(checkNumericAnswer(graded, check).succeeded, true, `${check} for ${answer}`);
  }
  // Wrong rounding, and rounding outside decimals, are still mismatches.
  assert.throws(() => compileLessonPlan(withAnswer("11.22", "2.02/18.02*100")), /does not equal its check/);
  assert.throws(() => compileLessonPlan(withAnswer("12345678.90", "12345678.908")), /does not equal its check/);
  assert.equal(completion("11.2", "2.02/18.02*100").tolerance, 0.05000005, "one place written, one place checked");
  // On the rounding boundary the learner's unrounded value still passes the OLL grader, as does a full-width answer.
  for (const [answer, check, typed] of [["2.2", "2.15", "2.15"], ["-2.2", "-2.15", "-2.15"], ["２．２", "2.15", "2.15"]]) {
    const graded = completion(answer, check);
    assert.equal(checkNumericAnswer(graded, typed).succeeded, true, `${typed} for ${answer}`);
    assert.equal(checkNumericAnswer(graded, answer).succeeded, true, `${answer} itself`);
    assert.equal(checkNumericAnswer(graded, "2.26").succeeded, false);
  }
  assert.throws(() => compileLessonPlan(withAnswer("3", "7/2")), /does not equal its check/, "whole numbers stay exact");
  assert.throws(() => compileLessonPlan(withAnswer("1", "9.8*(2/(2*3.1415926))^2")), /does not equal its check/);
  assert.throws(() => compileLessonPlan(withAnswer("1/3", "0.33")), /does not equal its check/, "fractions stay exact");
});

test("an exact decimal computed in binary is graded exactly: no rounding tolerance for 0.60-0.58", () => {
  const base = structuredClone(completeLessonPlanFixtures.unit_circle_to_sine);
  const completion = (answer, check, prompt) => {
    const plan = structuredClone(base);
    plan.sections[1].student_activities = [{
      kind: "numeric_answer", prompt, answer, check,
      reference: { source: "local_board_item", moment: 1, item: 2 }, hints: ["先对齐小数点。"],
    }];
    return compileAndValidateLessonPlan(plan).lesson.lesson.tasks
      .find((task) => task.completion.kind === "numeric_answer").completion;
  };
  // Subtraction and cancellation leave binary noise well above EPSILON times the small result.
  for (const [answer, check, prompt, near] of [
    ["0.02", "0.60-0.58", "0.6 比 0.58 大多少？", ["0.024", "0.016", "0.025", "0.015"]],
    ["0.02", "0.5 - 0.48", "0.5 比 0.48 大多少？", ["0.024", "0.016"]],
    ["1.1", "3.3-2.2", "3.3 − 2.2 = ?", ["1.14", "1.06", "1.15"]],
    ["0.02", "100.02-100", "100.02 − 100 = ?", ["0.024", "0.016"]],
    ["0.01", "1000.01-1000", "1000.01 − 1000 = ?", ["0.014", "0.006"]],
  ]) {
    const graded = completion(answer, check, prompt);
    assert.deepEqual(graded, { kind: "numeric_answer", answer }, `${check} compiles to an exact ${answer}`);
    assert.equal(checkNumericAnswer(graded, answer).succeeded, true, `${answer} itself`);
    assert.equal(checkNumericAnswer(graded, `${answer}0`).succeeded, true, `${answer}0 is the same number`);
    for (const typed of near) assert.equal(checkNumericAnswer(graded, typed).succeeded, false, `${typed} is not ${answer}`);
  }
  // A question that asks for rounding still accepts anything that rounds to the answer, exact check or not.
  const rounded = completion("0.02", "0.60-0.58", "0.6 比 0.58 大多少？保留两位小数。");
  assert.equal(rounded.tolerance, 0.005000005);
  assert.equal(checkNumericAnswer(rounded, "0.024").succeeded, true);
  assert.equal(checkNumericAnswer(rounded, "0.026").succeeded, false);
  // A rounded check still gets half a unit, at either size, and a wrong rounding is still refused.
  assert.equal(completion("11.21", "2.02/18.02*100", "计算，结果用小数写。").tolerance, 0.005000005);
  assert.equal(completion("1.13", "3/sqrt(7)", "求斜率，结果用小数写。").tolerance > 0, true);
  assert.equal(completion("12345678.90", "12345678.896", "写出结果。").tolerance > 0, true);
  assert.throws(() => completion("12345678.90", "12345678.908", "写出结果。"), /does not equal its check/);
  assert.throws(() => completion("0.03", "0.60-0.58", "0.6 比 0.58 大多少？"), /does not equal its check/);
  // Whole numbers and fractions are unchanged: exact within a relative 1e-9, and a slip is refused.
  assert.deepEqual(completion("70", "0.7/0.01", "0.7 里有几个 0.01？"), { kind: "numeric_answer", answer: "70" });
  assert.throws(() => completion("3", "7/2", "写出结果。"), /does not equal its check/);
});


function appendStandaloneGraph(plan, parameters, numbers = [1]) {
  plan.sections[1].moments.push({ narration: "Continue observing the same mathematical state.", actions: [
    { action: "create", kind: "visual", role: "later_graph", content: { capability: "function_plot", parameters: { ...parameters, sample_x_numbers: numbers }, numbers },
      placement: { relation: "new_region" } },
    { action: "point_at", reference: localBoardItem(2, 1) },
    { action: "point_at", reference: { ...localBoardItem(2, 1), part: { kind: "capability", role: "primary_curve" } } },
  ] });
}

const allActions = lesson => lesson.steps.flatMap(step => step.beats.flatMap(beat => beat.actions));

test("composite subviews are reused across chapters with whole and fragment references redirected", () => {
  for (const projection of ["sin", "cos"]) {
    const plan = samplePlan("unit_circle_projection");
    plan.sections[0].moments[0].actions[0].content.parameters = { projection };
    appendStandaloneGraph(plan, { expression: `${projection}(x)`, title: "Another title", y_min: -1.5, y_max: 1.5 });
    const lesson = compileAndValidateLessonPlan(plan).lesson;
    const actions = allActions(lesson);
    const plots = actions.filter(a => a.do === "write" && a.kind === "plot");
    assert.equal(plots.length, 1, projection);
    const reused = lesson.steps[1].beats[1].actions;
    assert.equal(reused[0].do, "focus");
    assert.deepEqual(reused[0].targets, [plots[0].as]);
    assert.equal(reused[1].target, plots[0].as);
    assert.equal(reused[2].target, `${plots[0].as}#primary-curve`);
    assert.equal(actions.filter(a => a.do === "write" && a.kind === "geometry").length, 1);
    assert.equal(actions.filter(a => a.do === "connect").length, 1);
  }
});

test("rendered-card reuse applies to a physics composite without discarding its dimensional axes", () => {
  const plan = samplePlan("spring_and_mass");
  appendStandaloneGraph(plan, { expression: "cos(x)", x_label: "相位", y_label: "位移" });
  const lesson = compileAndValidateLessonPlan(plan).lesson;
  assert.equal(allActions(lesson).filter(a => a.do === "write" && a.kind === "plot").length, 1);
});

test("same expression with a different binding, curve, measurement or dimensional axes remains distinct", () => {
  for (const variant of ["function", "binding", "extra_curve", "axes", "measurement"]) {
    const plan = samplePlan("unit_circle_projection");
    plan.sections[0].moments[0].actions[0].content.parameters = { projection: "cos" };
    let numbers = [1];
    const parameters = { expression: "cos(x)" };
    if (variant === "function") parameters.expression = "sin(x)";
    if (variant === "extra_curve") { delete parameters.expression; parameters.expressions = ["cos(x)", "sin(x)"]; }
    if (variant === "axes") parameters.y_label = "distance (m)";
    if (["binding", "measurement"].includes(variant)) {
      plan.numbers.push({ ...structuredClone(plan.numbers[0]), label: "Independent input", unit: "m" });
      numbers = variant === "binding" ? [2] : [1, 2];
    }
    appendStandaloneGraph(plan, parameters, numbers);
    const lesson = compileAndValidateLessonPlan(plan).lesson;
    assert.equal(allActions(lesson).filter(a => a.do === "write" && a.kind === "plot").length, 2, variant);
  }
});

test("an earlier standalone view can be reused by a later composite without breaking connections", () => {
  const plan = samplePlan("function_plot");
  plan.sections[0].moments[0].actions[0].content.parameters = { expression: "sin(x)", sample_x_numbers: [1] };
  plan.sections[1].moments.push({ narration: "Relate this graph to a new geometric view.", actions: [
    { action: "create", kind: "visual", role: "composite", content: { capability: "unit_circle_projection", parameters: { projection: "sin" }, numbers: [1] }, placement: { relation: "new_region" } },
  ] });
  const lesson = compileAndValidateLessonPlan(plan).lesson;
  const actions = allActions(lesson);
  const plots = actions.filter(a => a.do === "write" && a.kind === "plot");
  assert.equal(plots.length, 1);
  const connection = actions.find(a => a.do === "connect");
  assert.equal(connection.to, plots[0].as);
  assert.ok(actions.find(a => a.do === "group").members.includes(plots[0].as));
});


test("cross-component duplicate comparison is resolved without another model request", async () => {
  const plan = structuredClone(completeLessonPlanFixtures.unit_circle_to_sine);
  plan.sections.push({ purpose: "Return to the same graph", moments: [{ narration: "继续观察函数图像。", actions: [
    { action: "create", kind: "visual", role: "comparison", content: { capability: "function_plot", parameters: { expression: "sin(x)", sample_x_numbers: [1] }, numbers: [1] }, placement: { relation: "new_region" } },
  ] }] });
  const drafts = plan.sections.map(({moments,student_activities},index)=>toModelSectionDraft({version:plan.version,section:index+1,moments,...student_activities?{student_activities}:{}}));
  const outline = stagedOutline(plan, drafts);
  outline.course_visuals[1].relation = "comparison";
  const calls = [], rejections = [];
  const generated = await generateLessonPlanWithModel(async request => {
    calls.push({label:request.label,section:request.section});
    return request.label === "lesson-plan-bootstrap" ? bootstrapModelResponse(request,outline,drafts[0])
      : request.label === "lesson-plan-outline" ? JSON.stringify(outline) : sectionModelResponse(request,drafts);
  }, {turn_id:"turn-cross-component-comparison-reuse",learner_request:"结合单位圆与函数图讲解周期变化。"}, {on_rejected_part:event=>rejections.push(event)});
  assert.equal(generated.model_calls, 4);
  assert.equal(calls.length, 4);
  assert.deepEqual(rejections, []);
  assert.equal(allActions(generated.lesson).filter(a=>a.do==="write"&&a.kind==="plot").length, 1);
});


test("Pythagorean labels name the actual triangle sides, outer frame and endpoint proof", () => {
  for (const [a, b] of [[3, 4], [4, 3], [2, 2], [0.5, 7]]) {
    const plan = samplePlan("geometric_rearrangement");
    plan.sections[0].moments[0].actions[0].content.parameters = { construction: "right_triangle_square", leg_a: a, leg_b: b };
    plan.sections[1].moments[0].actions[0].reference = reusable(1, 1, { kind: "capability", role: "hypotenuse" });
    const compiled = compileAndValidateLessonPlan(plan);
    const g = compiled.lesson.steps[0].beats[0].actions.find(a => a.kind === "geometry").content;
    const bindings = new Map(g.bindings.map(b => [b.target, b.expression]));
    const coordinate = (alias, progress) => {
      const p = g.points.find(p => p.as === alias);
      return ["x", "y"].map(axis => bindings.has(`${alias}.${axis}`)
        ? evaluateMathExpression(bindings.get(`${alias}.${axis}`), { number_01: progress }) : p[axis]);
    };
    for (const progress of [0, 0.5, 1]) for (const [id, label, length] of [
      ["leg-a", "a", a], ["leg-b", "b", b], ["hypotenuse", "c", Math.hypot(a, b)], ["target-edge-3", "a+b", a+b],
    ]) {
      const segment = g.segments.find(s => s.as === id);
      assert.equal(segment.label, label);
      const from = coordinate(segment.from, progress), to = coordinate(segment.to, progress);
      assert.ok(Math.abs(Math.hypot(to[0]-from[0], to[1]-from[1]) - length) < 1e-9);
    }
    assert.equal(g.segments.filter(s => s.as.startsWith("right-angle-")).length, 2);
    assert.match(g.caption, /起点留白 c².*终点留白 a²\+b²/);
    assert.ok(g.points.find(p => p.as === "central-area"));
    // Pythagoras follows from the two endpoint gaps, independent of leg order.
    const outer = (a+b)**2, triangles = 4*a*b/2;
    assert.ok(Math.abs(outer-triangles-(a*a+b*b)) < 1e-9);
  }
});


function rearrangementGenerationFixture(plan) {
  makeSamplePlanModelCompatible(plan);
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version, section: index + 1, moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  return { drafts, outline: stagedOutline(plan, drafts) };
}

test("reused rearrangement context carries endpoint facts and teacher state without another call", async () => {
  const plan = samplePlan("geometric_rearrangement");
  plan.sections[0].moments[0].actions[0].content.parameters = { construction: "right_triangle_square", leg_a: 3, leg_b: 4 };
  plan.sections[0].moments[0].actions.find(a => a.action === "animate").end_value = 1;
  const { drafts, outline } = rearrangementGenerationFixture(plan);
  drafts[1].moments[0].restart_numbers = [1];
  drafts[1].moments[0].animations.push({ number: 1, end_value: 1, duration_intent: "brief", timing: "during_speech" });
  const calls = [], prefixes = [], rejected = [];
  const generated = await generateLessonPlanWithModel(async request => {
    calls.push(request);
    if (request.part === "bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    const context = JSON.parse(request.prompt);
    const facts = context.visuals_for_section[0];
    assert.equal(facts.construction, "right_triangle_square");
    assert.match(facts.container, /边长a\+b/);
    assert.match(facts.at_start, /面积c²/);
    assert.match(facts.at_end, /a²和b²/);
    assert.deepEqual(facts.fixed_legs, { a: 3, b: 4 });
    assert.equal(facts.progress.current_value, 1);
    assert.equal(facts.progress.normalized, 1);
    assert.match(request.system_prompt, /a、b固定，控件只改变重排进度/);
    assert.equal(context.course_and_section.numbers[0].current_value, 1);
    return sectionModelResponse(request, drafts);
  }, { turn_id: "rearrangement-state", learner_request: "用图形解释勾股定理" }, {
    on_playable_prefix: event => prefixes.push(event), on_rejected_part: event => rejected.push(event),
  });
  assert.equal(generated.model_calls, 2);
  assert.equal(calls.length, 2);
  assert.deepEqual(rejected, []);
  assert.equal(prefixes[0].completed_sections, 1);
  assert.deepEqual(generated.lesson.steps[0], prefixes[0].compiled.lesson.steps[0]);
  assert.deepEqual(generated.lesson.steps[1].beats[0].start, { kind: "replay", variables: ["number_01"] });
  assert.equal(generated.lesson.steps[1].beats[0].actions.find(a => a.do === "animate").value, 1);
});

test("two rearrangements in one section retain their own facts, controls and constructions", async () => {
  const plan = samplePlan("geometric_rearrangement");
  plan.numbers.push({ ...plan.numbers[0], label: "second progress", initial: 0.25 });
  plan.sections[0].moments[0].actions[0].content.parameters = { construction: "right_triangle_square", leg_a: 3, leg_b: 4 };
  const comparison = structuredClone(plan.sections[0].moments[0].actions[0]);
  comparison.content.parameters = { construction: "square_area_identity", leg_a: 2, leg_b: 5 };
  comparison.content.numbers = [2]; comparison.reusable_item = 2; comparison.distinct_visual = true;
  plan.sections[0].reusable_items.push({ ...plan.sections[0].reusable_items[0] });
  plan.sections[0].moments[0].actions.splice(1, 0, comparison);
  const { drafts, outline } = rearrangementGenerationFixture(plan);
  outline.course_visuals[1].relation = "comparison";
  const calls = [];
  const result = await generateLessonPlanWithModel(async request => {
    calls.push(request);
    if (request.part === "bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    const [first, second] = JSON.parse(request.prompt).visuals_for_section;
    assert.equal(first.construction, "right_triangle_square");
    assert.equal(second.construction, "square_area_identity");
    assert.deepEqual(first.fixed_legs, { a: 3, b: 4 });
    assert.deepEqual(second.fixed_legs, { a: 2, b: 5 });
    assert.equal(first.progress.number, 1);
    assert.equal(first.progress.current_value, 0.75);
    assert.equal(second.progress.number, 2);
    assert.equal(second.progress.current_value, 0.25);
    assert.match(second.pieces, /无三角形/);
    return sectionModelResponse(request, drafts);
  }, { turn_id: "rearrangement-two-facts", learner_request: "比较两种面积拼图" }, { max_attempts_per_part: 1 });
  assert.equal(result.model_calls, 2);
  assert.equal(calls.length, 2);
});


test("observed rearrangement contradictions are checked across reuse, board math and practice", () => {
  const cases = [
    ["square_area_identity", "内部包含四个完全相同的直角三角形，重新摆放后证明勾股定理。"],
    ["right_triangle_square", "这个大正方形的边长为斜边c，所以它的总面积为c的平方。"],
    ["right_triangle_square", "中间小正方形的边长为b−a，其面积为(b−a)²。"],
  ];
  for (const [construction, narration] of cases) {
    const plan = samplePlan("geometric_rearrangement");
    plan.sections[0].moments[0].actions[0].content.parameters = { construction, leg_a: 3, leg_b: 4 };
    plan.sections[1].moments[0].narration = narration;
    assert.throws(() => compileAndValidateLessonPlan(plan), error =>
      error.code === "LESSON_PLAN_TEACHING_MISMATCH" && error.path.includes("sections[1]"));
  }
  const plan = samplePlan("geometric_rearrangement");
  plan.sections[1].moments[0].actions[1].kind = "math";
  plan.sections[1].moments[0].actions[1].content = { latex: "S_{\\text{大正方形}} = c^2" };
  assert.throws(() => compileAndValidateLessonPlan(plan), /LESSON_PLAN|right_triangle_square/);
  plan.sections[1].moments[0].actions[1].content = { latex: "(a+b)^2-4\\times ab/2=c^2=a^2+b^2" };
  plan.sections[0].student_activities[0].prompt = "拖动滑块改变斜边的长度。";
  assert.throws(() => compileAndValidateLessonPlan(plan), error =>
    error.code === "LESSON_PLAN_TEACHING_MISMATCH" && error.path.includes("student_activities"));
  plan.sections[0].student_activities[0].prompt = "拖动拼接进度滑块，将拼块完全拼合成斜边正方形。";
  assert.throws(() => compileAndValidateLessonPlan(plan), /end:.*a²和b²/);
});

test("a reflection tied to the diagram's explanation cannot reintroduce the wrong proof", () => {
  const plan = samplePlan("geometric_rearrangement");
  plan.sections[1].student_activities = [{ kind: "reflection", reference: localBoardItem(1, 1),
    prompt: "如何计算这个外框的面积？", answer: "这个大正方形的边长是c。" }];
  assert.throws(() => compileAndValidateLessonPlan(plan), error =>
    error.code === "LESSON_PLAN_TEACHING_MISMATCH" && error.path.includes("student_activities"));
});

test("rearrangement guards allow algebra supplements, negation, hypothetical proofs and numeric applications", () => {
  const plan = samplePlan("geometric_rearrangement");
  plan.title = "用完全平方公式辅助理解勾股定理";
  plan.sections[0].moments[0].actions[0].content.parameters = { construction: "square_area_identity" };
  plan.sections[1].moments[0].narration = "这张图没有四个全等直角三角形，只展示完全平方公式。另一种证明中图中有四个全等直角三角形。";
  compileAndValidateLessonPlan(plan);
  plan.sections[0].moments[0].actions[0].content.parameters = { construction: "right_triangle_square" };
  plan.sections[1].moments[0].narration = "这个大正方形的边长不是c，而是a+b。假设另一张图中大正方形的边长是c，就需要不同的构造。已知直角边3和4，算得斜边5。";
  compileAndValidateLessonPlan(plan);
  plan.sections[0].student_activities[0].prompt = "把进度调到一半，观察四块三角形的移动。";
  compileAndValidateLessonPlan(plan);
});

test("a bad later proof repairs only that section and keeps the published prefix", async () => {
  const plan = samplePlan("geometric_rearrangement");
  plan.sections[0].moments[0].actions.find(a => a.action === "animate").end_value = 1;
  const { drafts, outline } = rearrangementGenerationFixture(plan);
  const bad = structuredClone(drafts[1]);
  bad.moments[0].narration = "这个大正方形的边长为斜边c，所以面积为c²。";
  drafts[1].moments[0].narration = "外框边长a+b；比较初态c²和终态a²+b²的留白面积。";
  const calls = [], rejected = [], prefixes = [];
  const generated = await generateLessonPlanWithModel(async request => {
    calls.push({ part: request.part, section: request.section, attempt: request.attempt });
    if (request.part === "bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.attempt === 1) return sectionModelResponse(request, [drafts[0], bad]);
    const prompt = JSON.parse(request.prompt);
    assert.match(JSON.parse(prompt.previous_validation_error).message, /外框边长a\+b/);
    assert.equal(prompt.visuals_for_section[0].progress.current_value, 1);
    return sectionModelResponse(request, drafts);
  }, { turn_id: "rearrangement-repair", learner_request: "请用图形解释勾股定理" }, {
    on_rejected_part: event => rejected.push(event), on_playable_prefix: event => prefixes.push(event),
  });
  assert.deepEqual(calls, [
    { part: "bootstrap", section: undefined, attempt: 1 },
    { part: "section", section: 2, attempt: 1 },
    { part: "section", section: 2, attempt: 2 },
  ]);
  assert.equal(generated.model_calls, 3);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].section, 2);
  assert.deepEqual(generated.lesson.steps[0], prefixes[0].compiled.lesson.steps[0]);
});


test("the fixed rearrangement owns its visual title without changing the requested course title", () => {
  const plan = samplePlan("geometric_rearrangement");
  plan.title = "用图形理解勾股定理";
  plan.sections[0].moments[0].actions[0].content.parameters = {
    construction: "square_area_identity", title: "四个直角三角形证明勾股定理",
  };
  const compiled = compileAndValidateLessonPlan(plan);
  const geometry = compiled.lesson.steps[0].beats[0].actions.find(a => a.kind === "geometry").content;
  assert.equal(geometry.title, "正方形分块与面积恒等式");
  assert.match(geometry.caption, /两个正方形.*两个 ab 矩形/);
  assert.equal(compiled.lesson.lesson.title, plan.title);
});


test("real BYOK rearrangement responses preserve labeled geometry and an explicit second demonstration", async () => {
  const { readFile } = await import("node:fs/promises");
  const fixture = JSON.parse(await readFile(resolve(root, "test/fixtures/rearrangement-replay-generation.json"), "utf8"));
  const responses = [...fixture.responses], prefixes = [];
  const generated = await generateLessonPlanWithModel(async () => {
    assert.ok(responses.length, "unexpected repair call");
    return responses.shift();
  }, fixture.input, { on_playable_prefix: event => prefixes.push(event) });
  assert.equal(responses.length, 0);
  assert.equal(generated.model_calls, 2);
  assert.deepEqual(prefixes.map(p => p.completed_sections), [1, 2]);
  assert.deepEqual(generated.lesson.steps[0], prefixes[0].compiled.lesson.steps[0]);
  const geometry = generated.lesson.steps[0].beats.flatMap(b => b.actions).find(a => a.kind === "geometry").content;
  assert.deepEqual(geometry.segments.filter(s => ["leg-a", "leg-b", "hypotenuse"].includes(s.as)).map(s => s.label), ["a", "b", "c"]);
  const replay = generated.lesson.steps[1].beats.find(b => b.start?.kind === "replay");
  assert.deepEqual(replay.start.variables, ["number_01"]);
  assert.equal(replay.actions.find(a => a.do === "animate").value, 1);
});

test("plot text shows a lesson number's symbol instead of its formula placeholder", () => {
  const plan = samplePlan("function_plot");
  plan.numbers[0].label = "常数项b";
  plan.sections[0].moments[0].actions[0].content.parameters = {
    title: "y = 2x + n1",
    curve_label: "直线 y = 2x + n1",
    expression_tokens: [
      { kind: "literal", value: 2 },
      { kind: "input" },
      { kind: "operator", operator: "multiply" },
      { kind: "number", number: 1 },
      { kind: "operator", operator: "add" },
    ],
  };
  const plot = compileAndValidateLessonPlan(plan).lesson.steps[0].beats[0].actions
    .find((action) => action.do === "write" && action.kind === "plot");
  assert.equal(plot.content.title, "y = 2x + b");
  assert.equal(plot.content.curves[0].label, "直线 y = 2x + b");

  // Spoken narration gets the same treatment: learners never hear "n1".
  plan.sections[0].moments[0].narration = "现在看屏幕上的直线 y=2x+n1，当 n1 变大时直线向上平移。";
  const said = compileAndValidateLessonPlan(plan).lesson.steps[0].beats[0].say;
  assert.equal(said, "现在看屏幕上的直线 y=2x+b，当 b 变大时直线向上平移。");

  // A label without a trailing letter is shown whole; unknown placeholders stay.
  plan.numbers[0].label = "截距";
  plan.sections[0].moments[0].actions[0].content.parameters.title = "y = 2x + n1（n2 不存在）";
  const fallback = compileAndValidateLessonPlan(plan).lesson.steps[0].beats[0].actions
    .find((action) => action.do === "write" && action.kind === "plot");
  assert.equal(fallback.content.title, "y = 2x + 截距（n2 不存在）");
});

test("steepness check rejects the signed-k claim but not the learner's question or its rejection", () => {
  const withNarration = narration => {
    const plan = samplePlan("function_plot");
    plan.sections[0].moments[0].narration = narration;
    return () => compileAndValidateLessonPlan(plan);
  };
  assert.throws(withNarration("斜率 k 越大，直线就越陡。"), error => error.code === "LESSON_PLAN_TEACHING_MISMATCH");
  assert.doesNotThrow(withNarration("你问：斜率 k 越大，直线就一定越陡吗？我们先看 k 从 1 变到 3。"));
  assert.doesNotThrow(withNarration("斜率 k 越大，直线不一定越陡，因为负斜率也可能很陡。"));
  assert.doesNotThrow(withNarration("k 为正时，斜率越大直线越陡。"));
});

test("the board's current lesson and the teacher's experiences reach the planning call only; sections follow the outline", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, drafts);
  const seen = [];
  await generateLessonPlanWithModel(async (request) => {
    const context = JSON.parse(request.prompt).course_context;
    seen.push({ label: request.label, lesson: context.current_lesson ?? null, experiences: context.teacher_experiences ?? null,
      rule: /current_lesson 是同一块白板/u.test(request.system_prompt) && /teacher_experiences 是这位老师/u.test(request.system_prompt),
      later: /不补充新的地点、人物或经历/u.test(request.system_prompt) });
    if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, drafts[0]);
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-current-lesson-sections",
    learner_request: "反思题我不会",
    current_lesson: "本白板刚讲过的内容（学生看得到）：\n最近一节课：单位圆",
    teacher_experiences: "- 我在观星塔值夜，每隔一小时记一次气温。",
  });
  assert.equal(seen[0].label, "lesson-plan-bootstrap");
  assert.ok(seen[0].lesson && seen[0].experiences && seen[0].rule);
  const sections = seen.filter((call) => call.label === "lesson-plan-section");
  assert.ok(sections.length > 0);
  for (const call of sections) assert.ok(call.lesson === null && call.experiences === null && !call.rule);
  // Later sections keep the limits on carrying the experience forward.
  assert.ok(sections.every((call) => call.later));
});

test("a first section written after the planning call still sees the board's current lesson", async () => {
  const plan = completeLessonPlanFixtures.unit_circle_to_sine;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = stagedOutline(plan, drafts);
  const seen = [];
  await generateLessonPlanWithModel(async (request) => {
    seen.push({ label: request.label, section: request.section, lesson: JSON.parse(request.prompt).course_context.current_lesson ?? null });
    // The bootstrap answers with an outline only, so section 1 is written separately.
    if (request.label === "lesson-plan-bootstrap") return JSON.stringify({ outline });
    if (request.label === "lesson-plan-outline") return JSON.stringify(outline);
    return sectionModelResponse(request, drafts);
  }, {
    turn_id: "turn-current-lesson-first-section",
    learner_request: "反思题我不会",
    current_lesson: "本白板刚讲过的内容（学生看得到）：\n最近一节课：单位圆",
  }).catch(() => undefined);
  const first = seen.find((call) => call.label === "lesson-plan-section" && call.section === 1);
  assert.ok(first, JSON.stringify(seen.map((call) => [call.label, call.section])));
  assert.ok(first.lesson);
  for (const call of seen.filter((entry) => entry.label === "lesson-plan-section" && entry.section > 1)) assert.equal(call.lesson, null);
});

test("a rounding question accepts the unrounded value whichever way the model wrote its check", () => {
  const { roundingPlaces } = lessonPlanApi;
  for (const [prompt, answer, places] of [
    ["把 2.15 四舍五入保留一位小数。", "2.2", 1],
    ["把 -2.15 保留两位小数。", "-2.15", 2],
    ["精确到百分位。", "3.14", 2],
    ["精确到 0.01。", "3.14", 2],
    ["把 3.6 四舍五入到整数。", "4", 0],
    ["四舍五入，结果是多少？", "1.235", 3],
    ["Round 2.15 to the nearest tenth.", "2.2", 1],
    ["Give the answer to 2 decimal places.", "1.41", 2],
    ["Round to the nearest whole number.", "4", 0],
    ["Round your answer to the nearest 0.01.", "3.14", 2],
  ]) assert.equal(roundingPlaces(prompt, answer), places, prompt);
  for (const prompt of ["把 3/4 写成小数。", "计算 0.1+0.2。", "不用四舍五入，直接写出结果。", "Do not round your answer."]) {
    assert.equal(roundingPlaces(prompt, "0.75"), undefined, prompt);
  }

  const base = structuredClone(completeLessonPlanFixtures.unit_circle_to_sine);
  const completion = (prompt, answer, check) => {
    const plan = structuredClone(base);
    plan.sections[1].student_activities = [{
      kind: "numeric_answer", prompt, answer, check,
      reference: { source: "local_board_item", moment: 1, item: 2 }, hints: ["先看百分位。"],
    }];
    return compileAndValidateLessonPlan(plan).lesson.lesson.tasks.find((task) => task.completion.kind === "numeric_answer").completion;
  };
  // The E2E lesson 74859b6c wrote check = answer, which used to grade exactly.
  for (const [prompt, answer, unrounded, wrong] of [
    ["把 2.15 四舍五入保留一位小数。", "2.2", "2.15", ["2.26", "2.1", "2.14"]],
    ["把 -2.15 四舍五入保留一位小数。", "-2.2", "-2.15", ["-2.26", "-2.1", "2.2"]],
    ["Round 12345678.896 to two decimal places.", "12345678.90", "12345678.896", ["12345678.91", "12345678.8"]],
    ["把 3.6 四舍五入到整数。", "4", "3.6", ["3.4", "5"]],
  ]) {
    const graded = completion(prompt, answer, answer);
    assert.equal(checkNumericAnswer(graded, answer).succeeded, true, `${answer} itself`);
    assert.equal(checkNumericAnswer(graded, unrounded).succeeded, true, `${unrounded} for ${answer}`);
    for (const typed of wrong) assert.equal(checkNumericAnswer(graded, typed).succeeded, false, `${typed} for ${answer}`);
  }
});

test("a count the unit-square array cannot draw is refused, never clamped under the model's words (M2/M3 baseline)", () => {
  const arrayPlan = () => {
    const plan = samplePlan("rectangle_unit_square_array");
    plan.sections[0].student_activities = [];
    return plan;
  };
  const refusedFor = (plan) => {
    try { compileAndValidateLessonPlan(plan); } catch (error) { return error; }
    return undefined;
  };
  // Within the array's 8 a row it compiles as before (the slider range above 8 is still narrowed).
  const fits = arrayPlan();
  const compiled = compileAndValidateLessonPlan(fits).lesson.lesson.variables[0];
  assert.deepEqual([compiled.min, compiled.max, compiled.initial], [1, 8, 5]);

  // A starting count of 12 ("12 cookies") drew 8 squares before; now the outline owns the fault.
  const starts = arrayPlan();
  Object.assign(starts.numbers[0], { initial: 12, min: 10, max: 14 });
  starts.sections[0].moments[0].actions.find((action) => action.action === "animate").end_value = 13;
  const startError = refusedFor(starts);
  assert.equal(startError?.code, "LESSON_PLAN_OUTLINE_VISUAL");
  assert.equal(startError.capability, "rectangle_unit_square_array");
  assert.match(startError.message, /number 1 is 12/);

  // An animation to 10 squares would have stopped at 8. The section owns it, so the section is repaired.
  const animates = arrayPlan();
  animates.sections[0].moments[0].actions.find((action) => action.action === "animate").end_value = 10;
  const animateError = refusedFor(animates);
  assert.equal(animateError?.code, "LESSON_PLAN_NUMBER_NOT_DRAWABLE");
  assert.match(animateError.message, /number 1 would reach 10/);

  // A practice target of 9 squares is refused like an animation: the section sets a target the array draws.
  const asks = arrayPlan();
  asks.sections[0].student_activities = [{
    kind: "number_target", prompt: "Make 9 columns.", number_controls: [{ number: 1, controls: ["slider"] }],
    value: 9, tolerance: 0.1, hints: ["Move the slider."],
  }];
  const taskError = refusedFor(asks);
  assert.equal(taskError?.code, "LESSON_PLAN_NUMBER_NOT_DRAWABLE");
  assert.match(taskError.path, /student_activities\[0\]\.value$/);
  // A target the array draws is kept as written.
  asks.sections[0].student_activities[0].value = 7;
  assert.equal(compileAndValidateLessonPlan(asks).lesson.lesson.tasks.find((entry) => entry.completion?.expression).completion.value, 7);

  // Fractions of a square round to whole squares; that is not a change of count.
  const rounds = arrayPlan();
  rounds.numbers[0].initial = 5.4;
  assert.equal(compileAndValidateLessonPlan(rounds).lesson.lesson.variables[0].initial, 5);
});

test("a count shared with a visual of another range is refused when the shared range cannot hold it (M2/M3 baseline: a 3 by 3 square drawn 1 by 3)", () => {
  const plan = samplePlan("rectangle_unit_square_array");
  plan.sections[0].student_activities = [];
  Object.assign(plan.numbers[0], { initial: 3, min: 1, max: 6 });
  const surface = samplePlan("function_surface_with_section").sections[0].moments[0].actions.find((action) => action.action === "create" && action.kind === "visual");
  plan.sections[0].reusable_items.push({ kind: "board_item", board_kind: "visual", capability: "function_surface_with_section" });
  plan.sections[0].moments.push({
    narration: "Now the same count as a surface height.",
    delivery: "patient",
    actions: [{ ...structuredClone(surface), content: { ...structuredClone(surface.content), parameters: { title: "z=x²+y²", expression: "x^2+y^2", x_min: -1, x_max: 1, y_min: -1, y_max: 1, section_axis: "z" }, numbers: [1] }, placement: { relation: "new_region" }, reusable_item: 2 }],
  });
  // The section that shares it can fix it, so it is the section's fault, at the visual that shares it.
  assert.throws(() => compileAndValidateLessonPlan(plan), (error) => error.code === "LESSON_PLAN_SHARED_NUMBER"
    && error.capability === undefined && /number 1 is 3/.test(error.message) && /drive the function_surface_with_section visual/.test(error.message)
    && /moments\[1\]/.test(error.path));

  // A count beyond its own recipe's limit is the outline's fault even when the number is also shared.
  Object.assign(plan.numbers[0], { initial: 12, min: 10, max: 14 });
  plan.sections[0].moments[0].actions.find((action) => action.action === "animate").end_value = 13;
  assert.throws(() => compileAndValidateLessonPlan(plan), (error) => error.code === "LESSON_PLAN_OUTLINE_VISUAL"
    && error.capability === "rectangle_unit_square_array" && /number 1 is 12/.test(error.message));
});
