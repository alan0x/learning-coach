// A3 review fixes (owner, 2026-12-18): the section schema's budget, exact degree units, the practice target's range and
// entry state, fraction-token boundaries, the leak check's notation and scope, and the close's takeaways. Each is checked
// on cases unlike the checkpoint questions it came from.
import assert from "node:assert/strict";
import test from "node:test";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

// ---- 1. The section schema's budget ---------------------------------------------------------------------------------

const outlineOf = (visuals, numberCount, math = false) => ({
  version: "0.1", title: "t", goals: ["g"],
  ...(numberCount ? { numbers: Array.from({ length: numberCount }, (_unused, index) => ({ initial: 1, min: 0, max: 10, label: `a${index + 1}` })) } : {}),
  course_visuals: visuals.map((capability, index) => ({
    capability, create_section: 1, use_sections: [1], reusable_item: index + 1,
    relation: index === 0 ? "primary" : visuals.every((each) => each === "function_plot") ? "comparison" : "supporting",
  })),
  sections: [{
    purpose: "p", allowed_capabilities: [...new Set(visuals)],
    reusable_items: [...visuals.map((capability) => ({ kind: "board_item", board_kind: "visual", capability })), ...(math ? [{ kind: "board_item", board_kind: "math" }] : [])],
  }],
  close: { summary: "s", focus: [{ source: "reusable", section: 1, item: 1 }] },
});
const sectionSchema = (outline) => api.buildLessonPlanSectionDraftJsonSchema(outline, 1);
const offersPointChoice = (schema) => JSON.stringify(schema).includes('"slider":{"enum"');

test("fix 1 (review): the two point forms are offered only where the section schema, as sent, stays within the budget", () => {
  // The review's two cases: with the two forms they were 14,031 and 14,046 inlined bytes; without, 13,850 and 13,341.
  // Since a thinking question is prompt-only (36 B less), the first fits with the two forms (13,995 B).
  for (const [outline, offered] of [[outlineOf(["function_plot", "figure", "solid_3d"], 9), true], [outlineOf(Array(5).fill("function_plot"), 1, true), false]]) {
    const schema = sectionSchema(outline);
    assert.ok(api.inlinedSchemaBytes(schema) <= api.PROVIDER_SCHEMA_BUDGET_BYTES, `${api.inlinedSchemaBytes(schema)} B`);
    assert.equal(offersPointChoice(schema), offered, offered ? "within the budget with the two forms" : "past the budget with the two forms: the point is the one object it is in the first request");
  }
  // One plot with one number keeps the two forms.
  const small = sectionSchema(outlineOf(["function_plot"], 1));
  assert.equal(offersPointChoice(small), true);
  assert.ok(api.inlinedSchemaBytes(small) <= api.PROVIDER_SCHEMA_BUDGET_BYTES);
});

test("fix 1 (review): every section schema that offers the two point forms is within the budget (a plot beside any one other recipe, or up to six plots)", () => {
  const others = api.LESSON_PLAN_CAPABILITY_NAMES.filter((name) => name !== "function_plot");
  const sets = [["function_plot"], ...others.map((other) => ["function_plot", other])];
  const over = []; let offered = 0;
  for (const numberCount of [0, 1, 9, 16]) {
    for (const visuals of sets) {
      let schema;
      try { schema = sectionSchema(outlineOf(visuals, numberCount)); } catch { continue; }
      if (!offersPointChoice(schema)) continue;
      offered += 1;
      if (api.inlinedSchemaBytes(schema) > api.PROVIDER_SCHEMA_BUDGET_BYTES) over.push(`${visuals.join("+")} n=${numberCount}`);
    }
    for (let plots = 2; plots <= 6; plots += 1) for (const math of [false, true]) {
      const schema = sectionSchema(outlineOf(Array(plots).fill("function_plot"), numberCount, math));
      if (!offersPointChoice(schema)) continue;
      offered += 1;
      if (api.inlinedSchemaBytes(schema) > api.PROVIDER_SCHEMA_BUDGET_BYTES) over.push(`${plots} plots${math ? " + math" : ""} n=${numberCount}`);
    }
  }
  assert.deepEqual(over, []);
  assert.ok(offered > 50, `the two forms are still offered widely (${offered})`);
});

// ---- 2. Exact degree units ------------------------------------------------------------------------------------------

const { samplePlan } = await import(new URL("./sample-plans.mjs", import.meta.url));
const compileFigure = (figure, numbers) => {
  const plan = samplePlan("process_diagram");
  const visual = plan.sections[0].moments[0].actions[0].content;
  visual.capability = "figure";
  visual.parameters = { title: "t", figure };
  const used = api.RECIPE_HOOKS.figure.numbers_from_parameters(visual.parameters, { numberCount: numbers.length, limit: 4 });
  if (used.length) visual.numbers = used; else delete visual.numbers;
  plan.numbers = numbers.map((number) => ({ ...number }));
  plan.sections[0].reusable_items[0].capability = "figure";
  try {
    const compiled = api.compileAndValidateLessonPlan(plan, {});
    return { variables: compiled.lesson.lesson.variables ?? [] };
  } catch (error) { return { error: error.code, message: error.message }; }
};
const onCircle = (angle) => ({
  frame: "plain",
  points: [{ name: "O", x: "0", y: "0" }, { name: "A", x: "3", y: "0" }, { name: "P", from: "O", angle, on: "circle", of: ["O"] }],
  circles: [{ center: "O", through: "A" }],
  segments: [{ from: "O", to: "P" }],
});

test("fix 2 (review): a number is an angle's only when its unit is degrees, written as one; °C, 摄氏度, 速度, deg/s and rad are not", () => {
  const wired = (unit) => {
    const figure = { ...onCircle("30"), lesson_numbers: [{ number: "n1", is: "angle", points: ["P"] }] };
    const result = api.RECIPE_HOOKS.figure.wire_parameters({ figure }, [{ initial: 30, min: 0, max: 90, label: "a", unit }]);
    return result.parameters.figure.points.find((point) => point.name === "P").angle;
  };
  for (const unit of ["°", "度", "deg", "degree", "degrees", "DEG", " ° "]) assert.equal(wired(unit), "n1", unit);
  for (const unit of ["°C", "°F", "摄氏度", "速度", "deg/s", "rad", "弧度", "m"]) assert.equal(wired(unit), "30", unit);
});

test("fix 2 (review): a reply's own angle \"n1\" is refused for a number that is not an angle (a slope, °C), as a wrong unit always was; an unnamed number becomes degrees", () => {
  const slope = compileFigure(onCircle("n1"), [{ initial: 1, min: -2, max: 2, label: "斜率 k" }]);
  assert.equal(slope.error, "LESSON_PLAN_CAPABILITY_PARAMETER");
  assert.match(slope.message, /斜率 k/u);
  assert.equal(compileFigure(onCircle("n1"), [{ initial: 20, min: 0, max: 40, label: "气温", unit: "°C" }]).error, "LESSON_PLAN_CAPABILITY_PARAMETER");
  const turn = compileFigure(onCircle("n1"), [{ initial: 30, min: 0, max: 180, label: "旋转角" }]);
  assert.equal(turn.error, undefined, turn.message);
  assert.equal(turn.variables[0].unit, "°");
});

test("fix 2 (review): the figure guide writes the on-circle point as its schema takes it, and that point compiles", () => {
  const guide = api.LESSON_PLAN_CAPABILITY_REGISTRY.figure.model_guidance;
  const written = /(\{"name":"P"[^）]*\})/u.exec(guide)?.[1];
  assert.ok(written, "the guide writes the point");
  // The angle written as a value, as the guide has every declared position written (its number goes in lesson_numbers).
  assert.deepEqual(JSON.parse(written), { name: "P", from: "O", angle: "60", on: "circle", of: ["O"] });
  // As written, and with its angle declared on a lesson number, which the program writes there.
  assert.equal(compileFigure(onCircle("60"), []).error, undefined);
  const declared = api.RECIPE_HOOKS.figure.wire_parameters({ figure: { ...onCircle("60"), lesson_numbers: [{ number: "n1", is: "angle", points: ["P"] }] } }, [{ initial: 60, min: 0, max: 360, label: "角", unit: "°" }]);
  assert.equal(declared.parameters.figure.points.find((point) => point.name === "P").angle, "n1");
  const example = compileFigure(declared.parameters.figure, [{ initial: 60, min: 0, max: 360, label: "角", unit: "°" }]);
  assert.equal(example.error, undefined, example.message);
});

// ---- 3. The practice target: its range, the value the task opens on, the slider's stops -----------------------------

import { readFile } from "node:fs/promises";
const run5 = JSON.parse(await readFile(new URL("./fixtures/number-line-run5-replies.json", import.meta.url), "utf8"));
const decimal = (value) => ({ mantissa: Math.round(value * 100), scale: 2 });
// A function plot as a model writes it; a number is [initial, min, max, label, step?].
const plotReply = ({ formula, xLabel, points, numbers = [], animations, tasks = [] }) => {
  const base = structuredClone(run5.turns.find((turn) => turn.pair === 42).replies[0]);
  base.course.outline.numbers = numbers.map(([initial, min, max, label, step]) => ({ initial: decimal(initial), min: decimal(min), max: decimal(max), label, unit: "", student_control: { kind: "slider", ...(step ? { step: decimal(step) } : {}) } }));
  base.course.outline.course_visuals = [{ required_features: ["cartesian_function_curve"], use_sections: [1], relation: "primary" }];
  base.course.first_section = {
    moments: [{ narration: "看图像。", delivery: "patient",
      visual_creates: [{ course_visual: 1, content: { parameters: { formulas: [formula], ...(xLabel ? { x_label: xLabel } : {}), ...(points ? { points } : {}) }, numbers: numbers.map((_n, i) => i + 1) } }],
      math_creates: [{ reusable_item: 1, content: { latex: "f(x)" } }],
      ...(animations ? { animations: animations.map(([number, value]) => ({ number, end_value: decimal(value), duration_intent: "normal" })) } : {}) },
    { narration: "下课后你来试试。", delivery: "patient" }],
    number_activities: tasks.map(([number, value, goal]) => ({ goal, hints: ["看曲线。"], success_message: "找到了。", number, value_mantissa: Math.round(value * 100), value_scale: 2 })),
  };
  return JSON.stringify(base);
};
async function firstSection(text) {
  const rejected = []; const adjustments = []; let lesson;
  class Stop extends Error {}
  try {
    await api.generateLessonPlanWithModel(async (request) => { if (request.label !== "lesson-plan-bootstrap") throw new Stop(); return text; },
      { turn_id: "a3r", learner_request: "看图像。", language: "zh-CN", input_modality: "text", request_source: "self_contained" },
      { on_playable_prefix: ({ compiled }) => { lesson ??= compiled.lesson; throw new Stop(); },
        on_rejected_part: (part) => rejected.push(`${part.error.code} ${part.error.message}`),
        on_program_adjustment: (event) => adjustments.push(event) });
  } catch (error) { if (!(error instanceof Stop)) rejected.push(error.message); }
  return { lesson, rejected, adjustments };
}
const tasksOf = (lesson) => lesson.lesson.tasks.filter((entry) => entry.completion?.kind === "expression_target");

test("fix 3 (review): a target outside its number's range is left out, recorded, never held to the range's end", async () => {
  // Range 0 to 5, target 10: held, it would ask for 10 and check 5.
  const { lesson, rejected, adjustments } = await firstSection(plotReply({ formula: "x*(10-2*x)", xLabel: "t", numbers: [[1, 0, 5, "t"]], animations: [[1, 2]], tasks: [[1, 10, "把 t 移到 10。"], [1, 2.5, "把 t 移到面积最大的地方。"]] }));
  assert.ok(lesson, rejected.join(" | "));
  assert.deepEqual(tasksOf(lesson).map((task) => task.completion.value), [2.5]);
  const record = adjustments.find((event) => event.reason === "target_out_of_range");
  assert.ok(record, JSON.stringify(adjustments));
  assert.equal(record.kind, "number_interaction_removed");
  assert.match(record.detail, /the target 10 is outside n1's range 0 to 5/u);
});

// A plan compiled directly (a library caller's, tasks opening on the board unless `construction_rules` is explicit-v1):
// a plot of `expression` with a point dragged by the one number, an animation to `end`, a task to `targets`.
const plotPlan = ({ expression, number, end, targets, tolerance }) => {
  const plan = samplePlan("function_plot");
  plan.numbers = [number];
  plan.sections[0].moments[0].actions[0].content.parameters.expression = expression;
  plan.sections[0].moments[0].actions[2].end_value = end;
  const [task] = plan.sections[0].student_activities;
  plan.sections[0].student_activities = targets.map((value, index) => ({ ...structuredClone(task), prompt: `Move it to ${value} (${index + 1}).`, value, tolerance }));
  return plan;
};
const starts = (plan, rules) => {
  const compiled = api.compileAndValidateLessonPlan(plan, rules ? { construction_rules: rules } : {});
  return compiled.lesson.lesson.tasks.map((task) => task.start?.values?.number_01 ?? (task.start ? "initial" : "board"));
};
const slider = (initial, min, max, step) => ({ initial, min, max, label: "t", student_control: { kind: "slider", step } });

test("fix 3 (review): a task that opens on the board starts away from the value the lesson's end leaves; a generated lesson's opens on the starting value", () => {
  // t starts at 0, the lesson moves it to 0.5, the target.
  const plan = () => plotPlan({ expression: "x^2", number: slider(0, -1, 1, 0.05), end: 0.5, targets: [0.5], tolerance: 0.02 });
  assert.deepEqual(starts(plan()), [0]);
  // Generated lessons give every number task a practice start: it opens on t's starting value, 0, which does not meet it.
  assert.deepEqual(starts(plan(), "explicit-v1"), ["initial"]);
});

test("fix 3 (review): a task after another on the same number, opening on the board, starts away from where that one was met", () => {
  // 0.75, then 0.76: the learner stops within 0.02 of 0.75, which can meet 0.76. (The same task twice is left out as a
  // duplicate, addTask.)
  const plan = () => plotPlan({ expression: "x^2", number: slider(0, -1, 1, 0.05), end: 0.25, targets: [0.75, 0.76], tolerance: 0.02 });
  const [first, second] = starts(plan());
  assert.equal(first, "board");
  assert.equal(typeof second, "number");
  assert.ok(Math.abs(second - 0.76) > 0.02, `second starts at ${second}`);
  assert.deepEqual(starts(plan(), "explicit-v1"), ["initial", "initial"]);
});

test("fix 3 (review): a practice start is a stop of the slider: 0 to 5 by 2 starts at 4, never 5", () => {
  for (const rules of [undefined, "explicit-v1"]) {
    const [start] = starts(plotPlan({ expression: "x^2", number: slider(0, 0, 5, 2), end: 2, targets: [0], tolerance: 0.5 }), rules);
    assert.equal(start, 4, String(rules));
  }
});

test("fix 3 (review): a practice start is never where the picture has no value while a drawable stop exists (1/x at x = 0)", () => {
  // A point dragged along y = 1/x by x in -2 to 2, starting at the target 1: 0 would be first, and 1/0 has no value.
  const [start] = starts(plotPlan({ expression: "1/x", number: { ...slider(1, -2, 2, 0.5), label: "x" }, end: 1.5, targets: [1], tolerance: 0.1 }), "explicit-v1");
  assert.equal(start, -2);
  // A curve with a value at 0 starts there, as before.
  assert.equal(starts(plotPlan({ expression: "x^2", number: { ...slider(1, -2, 2, 0.5), label: "x" }, end: 1.5, targets: [1], tolerance: 0.1 }), "explicit-v1")[0], 0);
});

// ---- 4. Fraction tokens: the offer filter and the strips' stand-ins -------------------------------------------------

test("fix 4 (review): a fraction ending a sentence is read; a date is not; very many fractions do not throw", () => {
  const scores = { fraction_strips: 0.9, fraction_parts: 0.6, number_line_points: 0.5, none: 0.05 };
  for (const request of ["Compare 1/13 and 13/131.", "比较 2/17 和 3/19。", "Which is larger: 5/14?", "比较 4／13 与 1／3！"]) {
    const scope = api.componentScopeFor(scores, request);
    assert.deepEqual(scope.picked.map(({ component }) => component), ["math/number_line_points@1"], request);
    assert.ok(scope.beyond_card_range, request);
  }
  // A date's numbers are no fractions: the offer is as without the request.
  for (const request of ["2026/12/18 作业：比较 1/3 和 1/4。", "Due 12/18/2026: compare 1/3 and 1/4."]) {
    const scope = api.componentScopeFor(scores, request);
    assert.equal(scope.picked[0].component, "math/fraction_strips@1", request);
    assert.equal(scope.beyond_card_range, undefined, request);
  }
  assert.deepEqual(api.requestDenominators("2026/12/18, 0.5/2, 1/2,3/4 and 7/15."), [2, 4, 15]);
  assert.doesNotThrow(() => api.componentScopeFor(scores, "1/2 ".repeat(300_000) + "1/50"));
  assert.equal(api.componentScopeFor(scores, "1/2 ".repeat(300_000) + "1/50").beyond_card_range[0].denominator, 50);
});

test("fix 4 (review): a strip's label is read as the values it names: a sum of its own value stays, an approximation of another goes", async () => {
  const { runScenarios, outline, moment, create } = await import(new URL("./route-b-scenarios.mjs", import.meta.url));
  const FS = "math/fraction_strips@1";
  const lesson = (strips) => ({
    bootstrap: [{ outline: outline([{ feature: "fraction_strips" }]), first_section: { moments: [moment("Two strips.", { visual_creates: [create(1, { strips })] })] } }],
    section_1: [{ moments: [moment("Without the strips.")], reusable_board_creates: { item_1: { moment: 1, content: { title: "Compare", items: ["3 × 71 = 213 < 259 = 37 × 7"] } } } }],
    section_2: [{ moments: [moment("Done.")] }],
  });
  const out = runScenarios([
    // Its own value and an approximation of another (3/7 stands in for 37/71 here).
    { name: "approximate", offered: [FS], replies: lesson([{ numerator: 3, denominator: 7, label: "3/7 ≈ 37/71" }, { numerator: 1, denominator: 2, label: "1/2" }]) },
    // A sum that is the strip's own value, a difference too, and a restatement.
    { name: "sum", offered: [FS], replies: lesson([{ numerator: 3, denominator: 4, label: "1/2 + 1/4" }, { numerator: 2, denominator: 3, label: "1 − 1/3 = 2/3" }]) },
  ]);
  assert.equal(out.approximate.writes.length, 0);
  assert.ok(out.approximate.adjustments.some((each) => each.kind === "visual_removed" && each.reason === "card_cannot_show_question"));
  assert.match(out.approximate.rejected[0].message, /strips\[0\] is 3\/7, labelled "3\/7 ≈ 37\/71" \(37\/71\)/u);
  assert.equal(out.sum.error, undefined, JSON.stringify(out.sum.error));
  assert.equal(out.sum.writes.length, 1);
  assert.ok(!out.sum.adjustments.some((each) => each.kind === "visual_removed"));
  // The values a label names, as read.
  assert.deepEqual(api.writtenFractionValues("1/2 + 1/4 = 3/4").values.map((each) => each.value), [0.75, 0.75]);
  assert.equal(api.writtenFractionValues("约 1/3").approximate, true);
  assert.deepEqual(api.writtenFractionValues("二分之一").values, []);
});

// ---- 5. The leak check: notation, length, a clause of choices --------------------------------------------------------

test("fix 5 (review): an answer is found in any notation of its number; a clause listing choices is not an example of it", () => {
  const shown = (prompt, answer) => api.answerShownInPrompt(prompt, answer) !== undefined;
  assert.ok(shown("What is half of 1? (Write a decimal, e.g. .5)", "0.5"));
  assert.ok(shown("What is half of 1? (Write a decimal, e.g. 0.5)", ".5"));
  assert.ok(shown("约分 6/8，填最简分数（如 3／4）。", "3/4"));
  assert.ok(shown("气温下降了多少度？（填负数，如 −3）", "-3"));
  assert.ok(shown("一共有多少本书？（请填整数，如 26.）", "26"));
  // Choices: the question's own options.
  assert.ok(!shown("Compare, e.g. 3/4 or 3/8. Which is larger?", "3/4"));
  assert.ok(!shown("比较两个数，如 0.5 还是 0.45，哪个大？", "0.5"));
  assert.ok(!shown("Which is larger (for example 2/5 vs 3/7)?", "3/7"));
});

test("fix 5 (review): only a typed question's longest prompt is read, on the section path and the practice path alike", () => {
  const long = "数".repeat(200_000) + "（如 12）";
  const started = performance.now();
  assert.equal(api.answerShownInPrompt(long, "12"), undefined);
  assert.equal(api.answerShownInPrompt("如 ".repeat(100_000), "12"), undefined);
  assert.ok(performance.now() - started < 1000);
  assert.equal(api.TYPED_QUESTION_PROMPT_MAX, 480);
});

// ---- 6. The close's takeaway ----------------------------------------------------------------------------------------

const { completeLessonPlanFixtures } = await import(new URL("./lesson-plan-course-fixtures.mjs", import.meta.url));

test("fix 6 (review): a card with a blank to fill, or written as a wrong attempt, a counterexample, a practice or a question, is not the close's takeaway", () => {
  const placement = { relation: "below", reference: { source: "reusable", section: 1, item: 1 }, gap: "normal" };
  const blanks = [["math", { latex: "6 + 9 = \\square" }], ["math", { latex: "7 + \\underline{\\quad} = 10" }], ["note", { title: "填空", items: ["0.3 = ___ 个十分之一"] }], ["math", { latex: "3 + \\Box = 5" }]];
  const roles = ["wrong_attempt", "counterexample", "practice", "question"];
  const cases = [...blanks.map(([kind, content]) => ({ kind, role: kind === "math" ? "derivation" : "explanation", content })),
    ...roles.map((role) => ({ kind: "math", role, content: { latex: "y = x^2 + 1" } }))];
  for (const last of cases) {
    const plan = structuredClone(completeLessonPlanFixtures.quadratic_translation);
    const actions = plan.sections.at(-1).moments.at(-1).actions;
    actions.push({ action: "create", kind: "math", role: "derivation", content: { latex: "y_{\\max} = 4" }, placement });
    actions.push({ action: "create", ...last, placement });
    const compiled = api.compileAndValidateLessonPlan(plan);
    const written = compiled.lesson.steps.at(-1).beats.flatMap((beat) => beat.actions).filter((action) => action.do === "write" && ["math", "note"].includes(action.kind));
    const [conclusion, excluded] = written.slice(-2);
    assert.equal(conclusion.content.latex, "y_{\\max} = 4", JSON.stringify(last));
    assert.ok(compiled.lesson.close.focus.includes(conclusion.as), JSON.stringify(last));
    assert.ok(!compiled.lesson.close.focus.includes(excluded.as), JSON.stringify(last));
  }
});

test("fix 3 (review): through generation too, a dragged point on 1/x with 0 in its range starts at a drawable stop, the target kept", async () => {
  // x from -2 to 2 starting at the target 1 (main moved the target to -2). A range ending at 0 is refused, as on main.
  const { lesson, rejected } = await firstSection(plotReply({ formula: "1/x", xLabel: "x", points: [{ slider: "n1" }], numbers: [[1, -2, 2, "x"]], tasks: [[1, 1, "把点移到 x = 1。"]] }));
  assert.ok(lesson, rejected.join(" | "));
  const [task] = tasksOf(lesson);
  assert.equal(task.completion.value, 1);
  assert.equal(task.start.values.number_01, -2);
});

// ---- Second review round: four edge cases ----------------------------------------------------------------------------

test("round 2, 1: a target past its number's range by less than half a step is left out too (5.01 on 0 to 5), the range's ends kept", async () => {
  const { lesson, rejected, adjustments } = await firstSection(plotReply({ formula: "x*(10-2*x)", xLabel: "t", numbers: [[1, 0, 5, "t"]], animations: [[1, 2]], tasks: [[1, 5.01, "把 t 移到 5.01。"], [1, 5, "把 t 移到 5。"], [1, 2.5, "把 t 移到面积最大的地方。"]] }));
  assert.ok(lesson, rejected.join(" | "));
  assert.deepEqual(tasksOf(lesson).map((task) => task.completion.value), [5, 2.5]);
  assert.match(adjustments.find((event) => event.reason === "target_out_of_range").detail, /the target 5\.01 is outside n1's range 0 to 5/u);
});

test("round 2, 2: a task left out as a duplicate is never the task before another (0.25, 0.75, 0.25, 0.76)", () => {
  // The second 0.25 is left out (addTask), so 0.76 follows 0.75, whose stop can meet it: it starts away.
  const plan = plotPlan({ expression: "x^2", number: slider(0, -1, 1, 0.05), end: 0, targets: [0.25, 0.75, 0.25, 0.76], tolerance: 0.02 });
  const result = starts(plan);
  assert.equal(result.length, 3);
  assert.deepEqual(result.slice(0, 2), ["board", "board"]);
  assert.equal(typeof result[2], "number");
  assert.ok(Math.abs(result[2] - 0.76) > 0.02, `starts at ${result[2]}`);
});

test("round 2, 3: an expression dividing by 0, or with a fraction over 0, names no value", () => {
  const values = (text) => api.writtenFractionValues(text).values.map((each) => each.value);
  assert.deepEqual(values("1/2 ÷ 0"), []);
  assert.deepEqual(values("1/2 ÷ 1/0"), []);
  assert.deepEqual(values("1/0 × 0"), []);
  assert.deepEqual(values("2 1/0"), []);
  assert.deepEqual(values("1/2 ÷ 1/4"), [2]);
  assert.deepEqual(values("0/3 + 1/2"), [0.5]);
});

test("round 2, 4: the stop of \"vs.\" does not end the clause: \"e.g. 3/4 vs. 3/8\" lists choices", () => {
  const shown = (prompt, answer) => api.answerShownInPrompt(prompt, answer) !== undefined;
  assert.ok(!shown("Which is larger (e.g. 3/4 vs. 3/8)?", "3/4"));
  assert.ok(!shown("Which is larger, e.g. 3/4 vs. 3/8? Explain.", "3/8"));
  // A full stop after a number still ends the clause.
  assert.ok(shown("Write it in lowest terms, e.g. 3/4. Then compare it with 3/8.", "3/4"));
});
