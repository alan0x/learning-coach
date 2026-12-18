// A3 (owner, 2026-12-18): reliable delivery and visual/practice truth. Each fix is checked on cases unlike the four
// checkpoint questions it came from: another variable name on a plot's axis (t, a), another circle problem, another
// large denominator, other prompts that write their answer, and other lessons' conclusions.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const { generateLessonPlanWithModel } = api;
const run5 = JSON.parse(await readFile(new URL("./fixtures/number-line-run5-replies.json", import.meta.url), "utf8"));
const decimal = (value) => ({ mantissa: Math.round(value * 100), scale: 2 });

// A function plot written as a model writes it, with the axis's name (x_label) and optional number tasks.
const plotReply = ({ formula, xLabel, points, numbers = [], animations, tasks = [] }) => {
  const base = structuredClone(run5.turns.find((turn) => turn.pair === 42).replies[0]);
  base.course.outline.numbers = numbers.map(([initial, min, max, label]) => ({ initial: decimal(initial), min: decimal(min), max: decimal(max), label, unit: "", student_control: { kind: "slider" } }));
  base.course.outline.course_visuals = [{ required_features: ["cartesian_function_curve"], use_sections: [1], relation: "primary" }];
  base.course.first_section = {
    moments: [{ narration: "看图像。", delivery: "patient",
      visual_creates: [{ course_visual: 1, content: { parameters: { formulas: [formula], ...(xLabel ? { x_label: xLabel } : {}), ...(points ? { points } : {}) }, numbers: numbers.map((_n, i) => i + 1) } }],
      math_creates: [{ reusable_item: 1, content: { latex: "f(x)" } }],
      ...(animations ? { animations: animations.map(([number, value]) => ({ number, end_value: decimal(value), duration_intent: "normal" })) } : {}) },
    { narration: "下课后你来试试。", delivery: "patient" }],
    number_activities: tasks.map(([number, value, goal]) => ({ goal, hints: ["看曲线的最高点。"], success_message: "找到了。", number, value_mantissa: Math.round(value * 100), value_scale: 2 })),
  };
  return JSON.stringify(base);
};

async function firstSection(text) {
  const rejected = []; const adjustments = []; let lesson;
  class Stop extends Error {}
  try {
    await generateLessonPlanWithModel(async (request) => { if (request.label !== "lesson-plan-bootstrap") throw new Stop(); return text; },
      { turn_id: "a3", learner_request: "求最大面积。", language: "zh-CN", input_modality: "text", request_source: "self_contained" },
      { on_playable_prefix: ({ compiled }) => { lesson ??= compiled.lesson; throw new Stop(); },
        on_rejected_part: (part) => rejected.push(`${part.error.code} ${part.error.message}`),
        on_program_adjustment: (event) => adjustments.push(event) });
  } catch (error) { if (!(error instanceof Stop)) rejected.push(error.message); }
  return { lesson, rejected, adjustments };
}
const plotOf = (lesson) => lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).find((action) => action.do === "write" && action.kind === "plot").content;

for (const label of ["t", "a"]) {
  test(`fix 1: a number named as the plot's axis (${label}) moves a point along a fixed curve, as an x-named number does`, async () => {
    // A rectangle's area for side t (or a): the curve is fixed, the number is the point's place on it.
    const { lesson, rejected, adjustments } = await firstSection(plotReply({ formula: "x*(10-2*x)", xLabel: label, numbers: [[1, 0, 5, label]], animations: [[1, 2.5]] }));
    assert.ok(lesson, rejected.join(" | "));
    assert.ok(plotOf(lesson).bindings.some((binding) => binding.target.endsWith(".x") && binding.expression === "number_01"), JSON.stringify(plotOf(lesson).bindings));
    assert.ok(adjustments.some((event) => event.reason === "x_position_numbers_as_moving_points"));
  });
}

test("fix 1: a number that is not the axis's name is still not taken as a point's x; the refusal names it and both ways to use it", async () => {
  const { lesson, rejected } = await firstSection(plotReply({ formula: "x*(10-2*x)", xLabel: "t", numbers: [[1, 0, 5, "宽度 w"]], animations: [[1, 2.5]] }));
  assert.equal(lesson, undefined);
  const refusal = rejected.find((miss) => miss.startsWith("LESSON_PLAN_INTERACTION_MISMATCH"));
  assert.ok(refusal, rejected.join(" | "));
  assert.match(refusal, /n1 is not on this plot/u);
  assert.match(refusal, /reference n1 in the formula/u);
  assert.match(refusal, /\{slider: "n1"\}/u);
});

test("fix 1: a task the number starts at keeps its target; the practice starts away from it, the lesson's start unchanged", async () => {
  // "Move t to the vertex, t = 2.5" with t starting at 2.5 (Q1's shape, another variable and curve).
  const { lesson, rejected } = await firstSection(plotReply({ formula: "x*(10-2*x)", xLabel: "t", numbers: [[2.5, 0, 5, "t"]], animations: [[1, 1]], tasks: [[1, 2.5, "把 t 移到面积最大的地方。"]] }));
  assert.ok(lesson, rejected.join(" | "));
  const task = lesson.lesson.tasks.find((entry) => entry.completion?.kind === "expression_target");
  const variable = lesson.lesson.variables.find((entry) => entry.as === "number_01");
  assert.equal(task.completion.value, 2.5);
  assert.equal(variable.initial, 2.5);
  const start = task.start.values.number_01;
  assert.ok(Math.abs(start - 2.5) > task.completion.tolerance && start >= variable.min && start <= variable.max, `practice starts at ${start}`);
});

const { completeLessonPlanFixtures } = await import(new URL("./lesson-plan-course-fixtures.mjs", import.meta.url));
const { modelResponseHelpers } = await import(new URL("./model-responses.mjs", import.meta.url));
const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
const nodes = function* (node) {
  if (Array.isArray(node)) for (const each of node) yield* nodes(each);
  else if (node && typeof node === "object") { yield node; for (const each of Object.values(node)) yield* nodes(each); }
};

test("fix 1: a section's own request (Q1's re-asks) takes a point as fixed {x, y} or dragged {slider}, never both; the first request is as before", async () => {
  // The first reply writes {x, y, slider} in one point, as Q1 did: refused, and section 1 is asked again on its own.
  const mixed = plotReply({ formula: "x*(10-2*x)", xLabel: "t", points: [{ x: decimal(1), y: decimal(8), slider: "n1" }], numbers: [[1, 0, 5, "t"]], animations: [[1, 2.5]] });
  const schemas = []; const rejected = [];
  class Stop extends Error {}
  try {
    await generateLessonPlanWithModel(async (request) => {
      if (request.label === "lesson-plan-bootstrap") return mixed;
      schemas.push(request.response_schema);
      throw new Stop();
    }, { turn_id: "a3-points", learner_request: "求最大面积。", language: "zh-CN", input_modality: "text", request_source: "self_contained" },
    { on_rejected_part: (part) => rejected.push(`${part.error.code} ${part.error.message}`) });
  } catch (error) { if (!(error instanceof Stop)) throw error; }
  assert.ok(rejected.some((miss) => miss.startsWith("LESSON_PLAN_POINT")), rejected.join(" | "));
  assert.equal(schemas.length, 1);
  const choices = [...nodes(schemas[0])].filter((node) => Array.isArray(node.anyOf) && node.anyOf.some((branch) => branch?.properties?.slider));
  assert.ok(choices.length > 0, "the re-ask has the point choice");
  for (const choice of choices) {
    assert.deepEqual(choice.anyOf.map((branch) => [Object.keys(branch.properties).sort(), [...branch.required].sort(), branch.additionalProperties]),
      [[["label", "x", "y"], ["x", "y"], false], [["label", "slider"], ["slider"], false]]);
    // The slider is a lesson number by name, never a label ("t", or Q1's "m").
    assert.deepEqual(choice.anyOf[1].properties.slider, { enum: ["n1"] });
  }
  // No point object with x, y and slider together is left in the re-ask.
  assert.ok(![...nodes(schemas[0])].some((node) => node.properties && "slider" in node.properties && "x" in node.properties));
  // The first request keeps its one point object, byte for byte (its size is every offer's budget).
  const first = api.buildLessonPlanBootstrapJsonSchema(0, ["function_plot"]);
  assert.ok([...nodes(first)].some((node) => node.properties && ["label", "slider", "x", "y"].every((key) => key in node.properties)));
  assert.ok(![...nodes(first)].some((node) => Array.isArray(node.anyOf) && node.anyOf.some((branch) => branch?.properties?.slider)));
});

test("fix 1: the re-ask names every lesson number as a slider (n1 to nN, what the lowering takes)", async () => {
  const mixed = plotReply({ formula: "x*(10-2*x)", xLabel: "t", points: [{ x: decimal(1), y: decimal(8), slider: "n1" }], numbers: [[1, 0, 5, "t"], [2, 0, 4, "k"]], animations: [[1, 2.5]] });
  const schemas = [];
  class Stop extends Error {}
  try {
    await generateLessonPlanWithModel(async (request) => {
      if (request.label === "lesson-plan-bootstrap") return mixed;
      schemas.push(request.response_schema);
      throw new Stop();
    }, { turn_id: "a3-sliders", learner_request: "求最大面积。", language: "zh-CN", input_modality: "text", request_source: "self_contained" });
  } catch (error) { if (!(error instanceof Stop)) throw error; }
  assert.equal(schemas.length, 1);
  const choices = [...nodes(schemas[0])].filter((node) => Array.isArray(node.anyOf) && node.anyOf.some((branch) => branch?.properties?.slider));
  assert.ok(choices.length > 0);
  for (const choice of choices) assert.deepEqual(choice.anyOf[1].properties.slider, { enum: ["n1", "n2"] });
});

// Fix 2: another circle problem. A number is written into a point's angle only on a fact that it is that angle.
const circleFigure = (angle) => ({
  frame: "coordinates",
  points: [{ name: "O", x: "0", y: "0" }, { name: "B", x: "6", y: "0" }, { name: "Q", from: "O", distance: "3", angle }],
  circles: [{ center: "O", radius: "3" }],
  segments: [{ from: "B", to: "Q", kind: "line" }],
  lesson_numbers: [{ number: "n1", is: "angle", points: ["Q"] }],
  x: { min: "-4", max: "7" }, y: { min: "-4", max: "4" },
});
const wired = (angle, number) => {
  const result = api.RECIPE_HOOKS.figure.wire_parameters({ figure: circleFigure(angle) }, [number]);
  return { angle: result.parameters.figure.points[2].angle, reasons: result.records.map((record) => record.reason), details: result.records.map((record) => record.detail) };
};

test("fix 2: a number with no unit is never written into a point's angle on a circle, whatever its range; recorded", () => {
  // x² + y² = 9, the slope of BQ from B(6, 0): "斜率 k" from -1 to 1 declared as Q's angle, Q written at 40°, and at 0°,
  // a value the slope's range holds.
  for (const angle of ["40", "0"]) {
    const slope = wired(angle, { initial: 0, min: -1, max: 1, label: "斜率 k", unit: "" });
    assert.equal(slope.angle, angle);
    assert.deepEqual(slope.reasons, ["figure_number_meaning_skipped"]);
    // Named a slope, it is no angle at all (A3 review); the field keeps what the model wrote either way.
    assert.match(slope.details[0], /it is '斜率 k', not an angle/u);
  }
  // A unitless angle-like number is not wired either: the unit is the fact the program reads.
  assert.equal(wired("40", { initial: 40, min: 0, max: 360, label: "转角 θ", unit: "" }).angle, "40");
});

test("fix 2: an angle is wired when the number's unit is degrees; one in radians is not, as before", () => {
  assert.equal(wired("40", { initial: 40, min: 0, max: 360, label: "θ", unit: "°" }).angle, "n1");
  assert.equal(wired("400", { initial: 40, min: 0, max: 90, label: "θ", unit: "度" }).angle, "n1");
  assert.deepEqual(wired("40", { initial: 1, min: 0, max: 6.28, label: "θ", unit: "rad" }).reasons, ["figure_number_meaning_skipped"]);
  // A field the model itself wrote as the number's name is its own, unit or none.
  const own = api.RECIPE_HOOKS.figure.wire_parameters({ figure: circleFigure("n1") }, [{ initial: 0, min: -1, max: 1, label: "k", unit: "" }]);
  assert.equal(own.parameters.figure.points[2].angle, "n1");
  assert.deepEqual(own.records.map((record) => record.reason), ["figure_number_already"]);
});

// Fix 3a: a typed question whose prompt writes its own answer as the example or a restatement.
test("fix 3: a prompt that writes its answer as the example or restatement is found, in Chinese and English", () => {
  const shown = (prompt, answer) => api.answerShownInPrompt(prompt, answer);
  assert.match(shown("请比较 3/19 与 30/193，并填写 3/19 对应的同分子分数（即 30/190 的分母 190）。", "190"), /即 30\/190 的分母 190/u);
  assert.ok(shown("一块饼平均分成 8 份，吃了 3 份，吃了几分之几？（请填分数，如 3/8）", "3/8"));
  assert.ok(shown("What is 7 × 6? (Type a whole number, e.g. 42)", "42"));
  assert.ok(shown("0.25 等于几分之几？（写成最简分数，比如 1/4）", "1/4"));
  assert.ok(shown("How many quarters make 2 1/4? (for example 2 1/4 is nine quarters)", "9") === undefined);
  assert.ok(shown("Write 2 1/2 as a mixed number, i.e. 2 1/2.", "2 1/2"));
});

test("fix 3: a number the question itself names is not the example; another written form of the answer is not either", () => {
  const shown = (prompt, answer) => api.answerShownInPrompt(prompt, answer);
  assert.equal(shown("Which decimal is larger: 0.45 or 0.5?", "0.5"), undefined);
  assert.equal(shown("数据 1, 4, 4, 4, 7 的众数是多少？", "4"), undefined);
  assert.equal(shown("把 6/8 化成最简分数（如 2/4 化成 1/2）。", "3/4"), undefined);
  assert.equal(shown("如果 x + 3 = 7，x 是多少？", "4"), undefined);
  assert.equal(shown("比较 -8 与 -2，如果 -8 < -2，请输入 -8 的绝对值。", "8"), undefined);
  assert.equal(shown("（请填小数，如 0.5）3/4 等于多少？", "0.75"), undefined);
});

test("fix 3: in generation, such a question is left out and recorded, never rewritten; the section stays", async () => {
  const reply = JSON.parse(plotReply({ formula: "x^2", numbers: [], tasks: [] }));
  reply.course.first_section.answer_activities = [
    { prompt: "一块饼平均分成 8 份，吃了 3 份，吃了几分之几？（请填分数，如 3/8）", answer: "3/8", check: "3/8", hints: ["数一数涂了几份。"], success_message: "对了。", course_visual: 1 },
    { prompt: "一块饼平均分成 8 份，吃了 5 份，吃了几分之几？", answer: "5/8", check: "5/8", hints: ["数一数涂了几份。"], success_message: "对了。", course_visual: 1 },
  ];
  const { lesson, rejected, adjustments } = await firstSection(JSON.stringify(reply));
  assert.ok(lesson, rejected.join(" | "));
  const answers = lesson.lesson.tasks.filter((task) => task.completion?.kind === "numeric_answer").map((task) => task.completion.answer);
  assert.deepEqual(answers, ["5/8"]);
  const left = adjustments.find((event) => event.reason === "answer_shown_in_prompt");
  assert.ok(left, JSON.stringify(adjustments));
  assert.equal(left.kind, "answer_activity_removed");
  assert.match(left.detail, /如 3\/8/u);
});

// Fix 3b: a fraction card is not offered for a request whose fractions it cannot draw.
test("fix 3: a request's denominators past what a fraction card draws leave that card out of the offer, recorded", () => {
  const scores = { fraction_strips: 0.9, fraction_parts: 0.6, number_line_points: 0.5, none: 0.05 };
  for (const request of ["Compare 7/15 and 1/2.", "比较 \\frac{3}{25} 和 \\frac{1}{8} 的大小", "2 3/16 和 2 1/4 哪个大？", "比较 4／13 与 1／3"]) {
    const scope = api.componentScopeFor(scores, request);
    assert.deepEqual(scope.picked.map(({ component }) => component), ["math/number_line_points@1"], request);
    assert.deepEqual(scope.beyond_card_range.map(({ line, limit }) => [line, limit]), [["fraction_parts", 12], ["fraction_strips", 12]], request);
  }
  // Within twelfths, or with no fraction written as digits, the offer is as before.
  for (const request of ["Compare 5/12 and 1/2.", "比较十一分之一和一百一十一分之十一", undefined]) {
    const scope = api.componentScopeFor(scores, request);
    assert.equal(scope.picked[0].component, "math/fraction_strips@1", String(request));
    assert.equal(scope.beyond_card_range, undefined);
  }
  // The pick is the one without the request, less the cards past their range: never a card it would not offer. Strips
  // alone on top (Q4's shape: the next route B line under the floor, a legacy line at 0.01) leave the board.
  const table = [
    { scores: { fraction_strips: 0.88, number_line_points: 0.07, place_value_compare: 0.01, ratio_table: 0.01, none: 0.01 }, picked: [] },
    { scores: { fraction_strips: 0.9, fraction_parts: 0.6, number_line_points: 0.5, none: 0.05 }, picked: ["math/number_line_points@1"] },
    { scores: { number_line_points: 0.8, fraction_strips: 0.5, ratio_table: 0.3, none: 0.05 }, picked: ["math/number_line_points@1", "math/ratio_table@1"] },
    { scores: { place_value_compare: 0.7, fraction_strips: 0.2, none: 0.05 }, picked: ["place_value_compare"] },
  ];
  for (const { scores: row, picked } of table) {
    const without = api.componentScopeFor(row).picked.map(({ component }) => component);
    const scope = api.componentScopeFor(row, "比较 1/11 和 11/111 的大小");
    const got = scope.picked.map(({ component }) => component);
    assert.deepEqual(got, picked, JSON.stringify(row));
    assert.ok(got.every((component) => without.includes(component)), JSON.stringify(row));
    if (!got.length) assert.equal(scope.protocol, "none");
  }
  assert.deepEqual(api.requestDenominators("1/11, 11/111, \\dfrac{2}{3}, 3⁄20 and 2 5/14"), [11, 111, 20, 14, 3]);
});

// Fix 4: the card the lesson ends on is among what its close names.
test("fix 4: the last formula or note the last section writes is named in the close, after the outline's own", () => {
  for (const name of ["quadratic_translation", "unit_circle_to_sine"]) {
    const plan = structuredClone(completeLessonPlanFixtures[name]);
    const last = plan.sections.at(-1);
    last.moments.at(-1).actions.push({ action: "create", kind: "math", role: "conclusion", content: { latex: "y_{\\max} = 4" }, placement: { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" } });
    const compiled = api.compileAndValidateLessonPlan(plan);
    const focus = compiled.lesson.close.focus;
    const written = compiled.lesson.steps.at(-1).beats.flatMap((beat) => beat.actions).filter((action) => action.do === "write" && action.kind === "math").at(-1);
    assert.equal(written.content.latex, "y_{\\max} = 4", name);
    assert.equal(focus.at(-1), written.as, name);
    assert.equal(focus.filter((target) => target === written.as).length, 1, name);
  }
});

test("fix 4: a card that writes a question mark asks and concludes nothing: the close names the last card without one", () => {
  const plan = structuredClone(completeLessonPlanFixtures.quadratic_translation);
  const actions = plan.sections.at(-1).moments.at(-1).actions;
  const placement = { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" };
  actions.push({ action: "create", kind: "math", role: "conclusion", content: { latex: "y_{\\max} = 4" }, placement });
  actions.push({ action: "create", kind: "math", role: "example", content: { latex: "y = (x - 5)^2 + ?" }, placement });
  const compiled = api.compileAndValidateLessonPlan(plan);
  const maths = compiled.lesson.steps.at(-1).beats.flatMap((beat) => beat.actions).filter((action) => action.do === "write" && action.kind === "math");
  const [conclusion, question] = maths.slice(-2);
  assert.match(question.content.latex, /\?/u);
  assert.ok(compiled.lesson.close.focus.includes(conclusion.as));
  assert.ok(!compiled.lesson.close.focus.includes(question.as));
});

test("fix 3: a one-section lesson's practice request: a question that writes its answer is left out, recorded; the other stays", async () => {
  const plan = structuredClone(completeLessonPlanFixtures.quadratic_translation);
  plan.sections = [plan.sections[0]];
  delete plan.sections[0].student_activities;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
  const outline = H.stagedOutline(plan, drafts);
  const adjustments = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    if (request.label === "lesson-plan-bootstrap") return H.bootstrapModelResponse(request, outline, H.bootstrapSectionFromExact(outline, drafts[0]));
    if (request.part === "practice") return JSON.stringify({ answer_activities: [
      { prompt: "抛物线 y = (x - 2)² + 1 的顶点横坐标是多少？（填一个数，如 2）", answer: "2", check: "2", hints: ["看括号里减去的数。"] },
      { prompt: "抛物线 y = (x - 3)² + 1 的顶点横坐标是多少？", answer: "3", check: "3", hints: ["看括号里减去的数。"] },
    ] });
    return JSON.stringify(drafts[request.section - 1]);
  }, { turn_id: "a3-practice", learner_request: "二次函数的顶点", language: "zh-CN" }, { on_program_adjustment: (event) => adjustments.push(event) });
  const answers = generated.lesson.lesson.tasks.filter((task) => task.completion?.kind === "numeric_answer").map((task) => task.completion.answer);
  assert.deepEqual(answers, ["3"]);
  const left = adjustments.find((event) => event.reason === "answer_shown_in_prompt");
  assert.ok(left, JSON.stringify(adjustments));
  assert.match(left.detail, /如 2/u);
});

// Fix 3b: a strips card whose row stands in for another fraction cannot show the question: it goes as a card limit does.
test("fix 3: a fraction-row card whose label names another fraction goes as a card limit (section 1 and later); own-value labels stay", async () => {
  const { runScenarios, outline, moment, create } = await import(new URL("./route-b-scenarios.mjs", import.meta.url));
  const FS = "math/fraction_strips@1";
  // 3/7 against 37/71 (not Q4's numbers): the second strip, 1/2, is labelled as the 71sths it stands for.
  const standIn = { strips: [{ numerator: 3, denominator: 7, label: "3/7" }, { numerator: 1, denominator: 2, label: "约等于 37/71" }] };
  const own = { strips: [{ numerator: 1, denominator: 2, label: "1/2 = 2/4" }, { numerator: 2, denominator: 3, label: "2/3 比 3/4 小" }] };
  const note = (title) => ({ item_1: { moment: 1, content: { title, items: ["3 × 71 = 213 > 259 = 37 × 7?"] } } });
  const out = runScenarios([
    { name: "first", offered: [FS], replies: {
      bootstrap: [{ outline: outline([{ feature: "fraction_strips" }]), first_section: { moments: [moment("Two strips.", { visual_creates: [create(1, standIn)] })] } }],
      section_1: [{ moments: [moment("Cross-multiply.")], reusable_board_creates: note("Cross-multiply") }],
      section_2: [{ moments: [moment("So 3/7 < 37/71.")] }],
    } },
    { name: "later", offered: [FS], replies: {
      bootstrap: [{ outline: outline([{ feature: "fraction_strips", create: 2 }]), first_section: { moments: [moment("The fractions.", { note_creates: [{ reusable_item: 1, content: { title: "Fractions", items: ["3/7, 37/71"] } }] })] } }],
      section_1: [{ moments: [moment("The fractions.")], reusable_board_creates: note("Fractions") }],
      section_2: [{ moments: [moment("Two strips.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: standIn } } } }, { moments: [moment("Without the strips.")] }],
    } },
    { name: "own", offered: [FS], replies: {
      bootstrap: [{ outline: outline([{ feature: "fraction_strips" }]), first_section: { moments: [moment("Two strips.", { visual_creates: [create(1, own)] })] } }],
      section_2: [{ moments: [moment("Done.")] }],
    } },
  ]);
  for (const name of ["first", "later"]) {
    const run = out[name];
    assert.equal(run.error, undefined, `${name}: ${JSON.stringify(run.error)}`);
    assert.equal(run.writes.length, 0, name);
    assert.ok(run.adjustments.some((each) => each.kind === "visual_removed" && each.reason === "card_cannot_show_question"), name);
    assert.match(run.rejected[0].message, /strips\[1\] is 1\/2, labelled "约等于 37\/71"/u, name);
    // The attempt that drew it is not a repair: one more call for the section, never a request to draw it again.
    assert.equal(run.calls.filter((call) => call === (name === "first" ? "section_1" : "section_2")).length, name === "first" ? 1 : 2, name);
  }
  assert.equal(out.own.error, undefined);
  assert.equal(out.own.writes.length, 1);
  assert.ok(!out.own.adjustments.some((each) => each.kind === "visual_removed"));
});

test("fix 1: a plot's parameters asked for alone: one unbounded piece, the plot's formula, is read as that formula, recorded", async () => {
  const plan = completeLessonPlanFixtures.quadratic_translation;
  const decimal6 = (value) => ({ mantissa: Math.round(value * 10 ** 6), scale: 6 });
  const outline = {
    version: plan.version, title: plan.title, goals: plan.goals,
    numbers: plan.numbers.map((number) => ({ ...number, initial: decimal6(number.initial), min: decimal6(number.min), max: decimal6(number.max),
      student_control: { ...number.student_control, step: decimal6(number.student_control.step) } })),
    request_coverage: [{ request_part: 1, treatment: "teach", sections: [1, 2, 3] }],
    sections: plan.sections.map(({ purpose, reusable_items, moments }) => ({
      purpose,
      allowed_capabilities: [...new Set(moments.flatMap((moment) => moment.actions)
        .filter((action) => action.action === "create" && action.kind === "visual").map((action) => action.content.capability))],
      ...(reusable_items ? { reusable_items } : {}),
    })),
    close: { summary: plan.close.summary },
  };
  const drafts = plan.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({
    version: plan.version, section: index + 1, moments, ...(student_activities ? { student_activities } : {}) }));
  Object.assign(outline, H.modelCourseVisualStructure(plan, drafts));
  const written = drafts[0].course_visual_creates.visual_1.content.parameters;
  const calls = [], adjustments = [];
  await generateLessonPlanWithModel(async (request) => {
    calls.push(`${request.part}${request.section ? ` ${request.section}` : ""}`);
    if (request.label === "lesson-plan-bootstrap") {
      const bare = structuredClone(drafts[0]);
      delete bare.course_visual_creates.visual_1.content.parameters;
      return H.bootstrapModelResponse(request, outline, bare);
    }
    if (request.part === "visual_parameters") {
      const { formulas, ...rest } = written;
      return JSON.stringify({ parameters: { ...rest, formulas, pieces: [{ formula: ` ${formulas[0]} ` }] } });
    }
    return JSON.stringify(drafts[request.section - 1]);
  }, { turn_id: "a3-parameters-ask", learner_request: "用 h 和 k 移动整条抛物线。", request_parts: ["用 h 和 k 移动整条抛物线。"] },
  { on_program_adjustment: (event) => adjustments.push(`${event.kind}/${event.reason}`) });
  assert.deepEqual(calls, ["bootstrap", "visual_parameters 1", "section 2", "section 3"]);
  assert.ok(adjustments.includes("plot_view_adjusted/single_piece_read_as_formula"), adjustments.join(", "));
});

test("fix 1: a fixed point {x, y} written in the section re-ask is read through the anyOf as numbers", async () => {
  // The first reply mixes a point (refused); the re-ask writes a fixed point, as model decimals, on a curve n1 shifts.
  const mixed = plotReply({ formula: "x^2 + n1", xLabel: "x", points: [{ x: decimal(1), y: decimal(1), slider: "n1" }], numbers: [[0, -3, 3, "c"]], animations: [[1, 2]] });
  const first = JSON.parse(mixed).course.first_section;
  const reask = {
    moments: first.moments.map(({ visual_creates, ...moment }) => moment),
    course_visual_creates: { visual_1: { moment: 1, content: { parameters: { formulas: ["x^2 + n1"], x_label: "x", points: [{ x: { mantissa: 15, scale: 1 }, y: { mantissa: 225, scale: 2 }, label: "P" }] }, numbers: [1] } } },
    reusable_board_creates: { item_1: { moment: 1, content: { latex: "f(x)" } } },
  };
  const rejected = []; let lesson; let schema;
  class Stop extends Error {}
  try {
    await generateLessonPlanWithModel(async (request) => {
      if (request.label === "lesson-plan-bootstrap") return mixed;
      if (request.section === 1 && request.part === "section") { schema = request.response_schema; return JSON.stringify(reask); }
      throw new Stop();
    }, { turn_id: "a3-fixed", learner_request: "抛物线上下平移。", language: "zh-CN", input_modality: "text", request_source: "self_contained" },
    { on_playable_prefix: ({ compiled }) => { lesson ??= compiled.lesson; throw new Stop(); },
      on_rejected_part: (part) => rejected.push(`${part.error.code} ${part.error.message}`) });
  } catch (error) { if (!(error instanceof Stop)) rejected.push(error.message); }
  assert.ok(schema, "section 1 was asked again");
  assert.ok(rejected[0]?.startsWith("LESSON_PLAN_POINT"), rejected.join(" | "));
  assert.ok(lesson, rejected.join(" | "));
  // The re-ask offered the point choice, and the fixed point came through it as numbers, its y following the curve.
  assert.ok([...nodes(schema)].some((node) => Array.isArray(node.anyOf) && node.anyOf.some((branch) => branch?.properties?.slider)));
  const plot = plotOf(lesson);
  assert.deepEqual(plot.points.map(({ x, y, label }) => ({ x, y, label })), [{ x: 1.5, y: 2.25, label: "P" }]);
  assert.ok(plot.bindings.some((binding) => binding.target.endsWith(".y") && binding.expression.includes("number_01")));
});
