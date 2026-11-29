// Owner, 2026-11-28 (review set 2: 13 of 77 lessons named a control): the model never names a control.
// - A tap card that builds its own practice (the place-value chart, the trade card, making ten; times ten and the
//   compare card until 2026-11-28, which now carry their own practice fields) takes a card practice, `card_activities`:
//   the card it is for (`course_visual`), the invitation, hints and praise; no number and no value. The program builds the task, its start and its target from the practice numbers,
//   as it did from a number task, so the lesson is the same apart from the words. A number task a reply still writes on
//   such a card is its practice too. The card is named, never inferred (review of #205): a card practice that names no
//   such card is left out and recorded, never moved to another card.
// - A number task's words are its goal (`goal`), never the control or how to work it; a reply written before says `prompt`.
// - A later section is never offered a number task on a number no learner moves (the walk beside the make-ten card).
// - After-class practice is not required: every practice field stays optional.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const run = (body, trials = "place_value_trade,make_ten,place_value_times_ten,place_value_compare") => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
  const api = await import(${here("../lesson-plan.js")});
  const sp = await import(${here("./sample-plans.mjs")});
  const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
  const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
  // Generates a lesson from the plan's sections as model replies; \`edit(draft, section)\` changes a reply first.
  const generate = async (plan, edit = () => {}, request = "Teach it.", language = "en-US") => {
    const compatible = sp.makeSamplePlanModelCompatible(structuredClone(plan));
    const drafts = compatible.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: compatible.version, moments, student_activities }));
    drafts.forEach((draft, index) => edit(draft, index + 1));
    const outline = H.stagedOutline(compatible, drafts);
    const log = { requests: [], rejected: [], adjustments: [], schemas: {} };
    try {
      log.lesson = (await api.generateLessonPlanWithModel(async (model) => {
        log.requests.push(model.label + (model.section ?? ""));
        log.schemas[model.label + (model.section ?? "")] = model.response_schema;
        if (model.label === "lesson-plan-bootstrap") return H.bootstrapModelResponse(model, outline, H.bootstrapSectionFromExact(outline, drafts[0]));
        return JSON.stringify(drafts[model.section - 1]);
      }, { turn_id: "card-practice", learner_request: request, language }, {
        max_attempts_per_part: 3,
        on_rejected_part: (part) => log.rejected.push([part.section, part.error.code, part.error.message.slice(0, 160)]),
        on_program_adjustment: (adjustment) => log.adjustments.push([adjustment.kind, adjustment.section, adjustment.number ?? null, adjustment.reason]),
      })).lesson;
    } catch (caught) { log.error = caught.message.slice(0, 300); }
    return log;
  };
  // The reply as one written before: the card's practice as a number task, words in \`prompt\`, on \`number\` with \`value\`.
  const asNumberTask = (number, value) => (draft) => {
    if (!draft.card_activities) return;
    draft.number_activities = draft.card_activities.map(({ course_visual: _card, goal, ...rest }) => ({ prompt: goal, ...rest, number, value_mantissa: value, value_scale: 0 }));
    delete draft.card_activities;
  };
  const cards = {
    place_value_chart: sp.placeValuePlan({ number: 60408, practice: 30705, given: "name", typed: false }),
    place_value_trade: sp.placeValueTradePlan({ operation: "add", numbers: [2658, 1573], practice: [4658, 1573] }),
    make_ten: sp.makeTenPlan({ numbers: [8, 6], practice: [7, 5] }),
    // (The times-ten and compare cards take no lesson numbers since 2026-11-28: each practice is the card's own field,
    // times_ten_practice and place_value_compare_practice, in its recipe's tests.)
  };
  ${body}
`], { env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: trials }, cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));

test("each card's practice written as a card practice builds the same lesson as the number task it replaces", () => {
  const result = run(`
    const out = {};
    for (const [name, plan] of Object.entries(cards)) {
      const card = await generate(plan);
      const sent = card.schemas["lesson-plan-bootstrap"]?.properties?.course?.properties?.first_section?.properties
        ?? card.schemas["lesson-plan-bootstrap"]?.properties?.first_section?.properties;
      // Old replies: the number the guidance named (the chart's own number, the others' fifth), any value; and the
      // card's practice number, on an outline whose ranges are single values: the card's practice too.
      const first = await generate(plan, asNumberTask(name === "place_value_chart" ? 1 : 5, 3));
      const fixed = structuredClone(plan);
      fixed.numbers.forEach((number) => { number.min = number.initial; number.max = number.initial; });
      const pinned = await generate(fixed, asNumberTask(name === "place_value_chart" ? 2 : 3, 7));
      const pinnedCard = await generate(fixed);
      out[name] = {
        errors: [card.error, first.error, pinned.error, pinnedCard.error].filter(Boolean),
        same: JSON.stringify(card.lesson) === JSON.stringify(first.lesson),
        samePinned: JSON.stringify(pinnedCard.lesson) === JSON.stringify(pinned.lesson),
        tasks: (card.lesson?.lesson.tasks ?? []).map((task) => [task.as, task.prompt, task.completion.kind, task.start?.kind ?? null]),
        drafted: Object.keys(sent ?? {}),
        removed: [...card.adjustments, ...first.adjustments, ...pinned.adjustments].filter(([kind]) => /removed/u.test(kind)),
      };
    }
    console.log(JSON.stringify(out));
  `);
  for (const [name, entry] of Object.entries(result)) {
    assert.deepEqual(entry.errors, [], name);
    assert.ok(entry.same, `${name}: the card practice and the number task build the same lesson`);
    assert.ok(entry.samePinned, `${name}: a number task on the card's practice number is the card's practice too`);
    assert.ok(entry.tasks.length >= 1 && entry.tasks[0][2] === "card_fact" && entry.tasks[0][3] === "practice", `${name}: ${JSON.stringify(entry.tasks)}`);
    assert.deepEqual(entry.removed, [], name);
    // The first request offers both, card practice first; neither is required.
    assert.deepEqual(entry.drafted.filter((key) => /_activities$/u.test(key)).slice(0, 2), ["card_activities", "number_activities"], name);
  }
});

test("a card practice names its card: in a later section too; a picture that builds no practice, or no card named, is recorded, not moved", () => {
  const result = run(`
    const plan = cards.make_ten;
    const inOne = await generate(plan);
    // The same practice, written in section 2 instead, naming the card section 1 drew (course visual 1).
    const moved = await generate(plan, (draft, section) => {
      if (section === 1) { globalThis.practice = draft.card_activities.map((entry) => ({ ...entry, course_visual: 1 })); delete draft.card_activities; }
      if (section === 2) draft.card_activities = globalThis.practice;
    });
    // A lesson whose only picture is a number line: a card practice naming it, or naming nothing.
    const line = await generate(sp.samplePlan("number_line"), (draft, section) => {
      if (section === 1) draft.card_activities = [{ course_visual: 1, goal: "After class, find 3 + 4.", hints: ["Start at 3."] }, { goal: "After class, find 2 + 5.", hints: ["Start at 2."] }];
    });
    const strip = (task) => { const { as: _as, ...rest } = task ?? {}; return rest; };
    const second = moved.schemas["lesson-plan-section2"]?.properties ?? {};
    console.log(JSON.stringify({
      errors: [inOne.error, moved.error, line.error].filter(Boolean),
      sameTask: JSON.stringify(strip(inOne.lesson.lesson.tasks[0])) === JSON.stringify(strip(moved.lesson.lesson.tasks[0])),
      movedAs: moved.lesson.lesson.tasks.map((task) => task.as),
      secondCards: second.card_activities?.items?.properties?.course_visual?.enum,
      secondRequired: second.card_activities?.items?.required,
      line: { tasks: line.lesson.lesson.tasks.map((task) => task.prompt), adjustments: line.adjustments.filter(([kind]) => /removed/u.test(kind)) },
    }));
  `);
  assert.deepEqual(result.errors, []);
  assert.ok(result.sameTask, "the task is the card's, whichever section invites it");
  assert.equal(result.movedAs[0], "section-02-task-01");
  // A later section is offered the practice cards on the board only: here the make-ten card, course visual 1.
  assert.deepEqual(result.secondCards, [1]);
  assert.deepEqual(result.secondRequired, ["course_visual", "goal", "hints"]);
  assert.deepEqual(result.line.adjustments, [["card_practice_removed", 1, null, "not_a_practice_card"], ["card_practice_removed", 1, null, "no_card_named"]]);
  assert.ok(!result.line.tasks.some((prompt) => /3 \+ 4|2 \+ 5/u.test(prompt)), JSON.stringify(result.line.tasks));
});

// Review of #205, B1: the card practice used to go to "the card this section draws, else the latest earlier one". These
// are the reviewer's cases (scratchpad review-205 scenH, scenA, scenG), with the card named.
test("review of #205 (scenH): the trade card's practice written in a section that draws a chart on its number stays the trade card's", () => {
  const result = run(`
    const plan = sp.placeValueTradePlan({ operation: "add", numbers: [2658, 1573], practice: [4658, 1573] });
    delete plan.sections[0].student_activities;
    plan.sections[1].reusable_items = [{ kind: "board_item", board_kind: "visual", capability: "place_value_chart" }];
    plan.sections[1].moments = [
      { narration: "The first number on the chart.", actions: [{ action: "create", kind: "visual", role: "supporting_visual", content: { capability: "place_value_chart", parameters: { given: "name" }, numbers: [1] }, placement: { relation: "new_region" }, reusable_item: 1 }] },
      ...sp.placeValueSteps(2658).map((value, index) => ({ narration: "Step " + (index + 1) + ".", actions: [{ action: "animate", number: 1, end_value: value, duration_intent: "brief", timing: "during_speech" }] })),
    ];
    // A third section, so its request lists the cards on the board after the chart is drawn.
    plan.sections[2] = { purpose: "Sum up", moments: [{ narration: "Summary.", actions: [{ action: "create", kind: "text", role: "follow_up_explanation", content: { text: "summary" }, placement: { relation: "new_region" } }] }] };
    const words = { goal: "After class, add 4658 + 1573 on the card.", hints: ["Start with the ones column."] };
    const out = {};
    for (const shape of ["trade", "chart", "number"]) {
      const log = await generate(plan, (draft, section) => {
        if (section !== 2) return;
        if (shape === "number") { draft.number_activities = [{ prompt: words.goal, hints: words.hints, number: 5, value_mantissa: 4, value_scale: 0 }]; delete draft.card_activities; }
        else { draft.card_activities = [{ course_visual: shape === "trade" ? 1 : 2, ...words }]; draft.number_activities = []; }
      });
      const second = log.schemas["lesson-plan-section2"]?.properties ?? {};
      out[shape] = { error: log.error, enum: second.card_activities?.items?.properties?.course_visual?.enum,
        third: log.schemas["lesson-plan-section3"]?.properties?.card_activities?.items?.properties?.course_visual?.enum,
        tasks: (log.lesson?.lesson.tasks ?? []).map((task) => [task.prompt, task.completion.node ?? null, Object.keys(task.start?.values ?? {}).some((name) => /status|finished/u.test(name))]),
        adjustments: log.adjustments.filter(([kind]) => /removed/u.test(kind)) };
    }
    console.log(JSON.stringify(out));
  `, "place_value_trade");
  assert.equal(result.trade.error, undefined, result.trade.error);
  // Section 2 offers the trade card (1) and the chart it draws (2), whose numbers are only this reply's. Section 3 offers the
  // trade card only: the chart was drawn on one number, with no practice number, so it can take no practice (round 2).
  assert.deepEqual(result.trade.enum, [1, 2]);
  assert.deepEqual(result.trade.third, [1]);
  // Named, the practice is the trade card's: its words on the trade card's task, as a number task on its fifth number was.
  assert.deepEqual(result.trade.tasks.filter(([prompt]) => prompt.includes("4658")).map(([, node]) => node), ["section-01-moment-01-item-01"]);
  assert.deepEqual(result.trade.tasks.filter(([prompt]) => prompt.includes("4658")), result.number.tasks.filter(([prompt]) => prompt.includes("4658")));
  assert.deepEqual(result.trade.adjustments, []);
  // Named the chart (one number, no practice number): recorded as it is lowered; never moved to the trade card.
  assert.ok(!result.chart.tasks.some(([prompt]) => prompt.includes("4658")), JSON.stringify(result.chart.tasks));
  assert.deepEqual(result.chart.adjustments.map(([kind, section, , reason]) => [kind, section, reason]), [["card_practice_removed", 2, "card_without_practice_number"]]);
});

// (The compare card here until 2026-11-28; it now carries its own practice field, so the make-ten card stands in.)
test("review of #205 (scenA, scenA-old): with the chart and the make-ten card in one section, each practice goes to the card it names or whose number it moves", () => {
  const result = run(`
    const build = (chartFirst) => {
      const plan = sp.makeTenPlan({ numbers: [8, 6], practice: [7, 5] });
      plan.numbers.push({ initial: 4530, min: 0, max: 4530, label: "the number" }, { initial: 3207, min: 0, max: 3207, label: "practice number" });
      plan.sections[0].reusable_items.push({ kind: "board_item", board_kind: "visual", capability: "place_value_chart" });
      const chartMoments = [{ narration: "On the chart.", actions: [{ action: "create", kind: "visual", role: "supporting_visual", content: { capability: "place_value_chart", parameters: { given: "name" }, numbers: [7, 8] }, placement: { relation: "new_region" }, reusable_item: 2 }] },
        ...sp.placeValueSteps(4530).map((value, index) => ({ narration: "Chart step " + (index + 1) + ".", actions: [{ action: "animate", number: 7, end_value: value, duration_intent: "brief", timing: "during_speech" }] }))];
      delete plan.sections[0].student_activities;
      if (chartFirst) {
        const compare = plan.sections[0].moments;
        chartMoments[0].actions[0].reusable_item = 1;
        compare[0].actions.find((action) => action.action === "create").reusable_item = 2;
        plan.sections[0].reusable_items = [plan.sections[0].reusable_items[1], plan.sections[0].reusable_items[0]];
        plan.sections[0].moments = [...chartMoments, ...compare];
        for (const moment of plan.sections[0].moments) moment.actions = moment.actions.filter((action) => action.action !== "focus");
        plan.close = { summary: "Review.", focus: [sp.reusable(1, 1)] };
        plan.sections[1].moments[0].actions = plan.sections[1].moments[0].actions.filter((action) => action.action === "create").map((action) => ({ ...action, placement: { relation: "new_region" } }));
      } else {
        plan.sections[0].moments.push(...chartMoments);
      }
      return plan;
    };
    const words = { compare: { goal: "After class, make ten with 7 + 5 on the card.", hints: ["Fill the bigger frame."] }, chart: { goal: "After class, build the number the card gives.", hints: ["Highest place first."] } };
    const out = {};
    for (const chartFirst of [false, true]) {
      const [compare, chart] = chartFirst ? [2, 1] : [1, 2];
      const log = await generate(build(chartFirst), (draft, section) => {
        if (section === 1) draft.card_activities = [{ course_visual: compare, ...words.compare }, { course_visual: chart, ...words.chart }];
      });
      // scenA-old: a reply written before, a number task on the make-ten card's count in the bigger frame (number 5).
      const old = await generate(build(chartFirst), (draft, section) => {
        if (section === 1) { draft.number_activities = [{ prompt: words.compare.goal, hints: words.compare.hints, number: 5, value_mantissa: 10, value_scale: 0 }]; delete draft.card_activities; }
      });
      const tasksOf = (entry) => (entry.lesson?.lesson.tasks ?? []).map((task) => [task.prompt, task.completion.fact ?? task.completion.kind]);
      out[chartFirst ? "chartFirst" : "compareFirst"] = { error: log.error ?? old.error, tasks: tasksOf(log), old: tasksOf(old),
        adjustments: [...log.adjustments, ...old.adjustments].filter(([kind]) => /removed/u.test(kind)) };
    }
    console.log(JSON.stringify(out));
  `, "make_ten");
  for (const [order, entry] of Object.entries(result)) {
    // The old shape: the make-ten card's words on the make-ten card's task, not the chart's (scenA-old), in either order.
    assert.deepEqual(entry.old.filter(([prompt]) => prompt.startsWith("After class, make")).map(([, fact]) => fact === "built"), [false], `${order}: ${JSON.stringify(entry.old)}`);
    assert.deepEqual(entry.old.filter(([prompt]) => prompt.startsWith("After class, make")), entry.tasks.filter(([prompt]) => prompt.startsWith("After class, make")), order);
    assert.equal(entry.error, undefined, `${order}: ${entry.error}`);
    assert.deepEqual(entry.adjustments, [], order);
    const factOf = (start) => entry.tasks.filter(([prompt]) => prompt.startsWith(start)).map(([, fact]) => fact);
    // The chart's task is "built"; the make-ten card's is not: each card's words on its own task.
    assert.deepEqual(factOf("After class, build"), ["built"], `${order}: ${JSON.stringify(entry.tasks)}`);
    assert.equal(factOf("After class, make").length, 1, `${order}: ${JSON.stringify(entry.tasks)}`);
    assert.notEqual(factOf("After class, make")[0], "built", order);
  }
});

test("review of #205 (scenG): trials off, a card practice naming the mat or a number line is recorded; their number tasks are kept", () => {
  const result = run(`
    const base = () => {
      const plan = sp.placeValuePlan({ number: 4050, practice: 3207, given: "name", typed: false });
      delete plan.sections[0].student_activities;
      return plan;
    };
    const mat = () => {
      const plan = base();
      plan.numbers.push({ initial: 14, min: 0, max: 20, label: "loose ones" }, { initial: 2, min: 0, max: 20, label: "tens" });
      plan.sections[1].reusable_items = [{ kind: "board_item", board_kind: "visual", capability: "base_ten_trade" }];
      plan.sections[1].moments = [
        { narration: "Now the blocks.", actions: [{ action: "create", kind: "visual", role: "supporting_visual", content: { capability: "base_ten_trade", parameters: {}, numbers: [3, 4] }, placement: { relation: "new_region" }, reusable_item: 1 }] },
        { narration: "Trade ten ones.", actions: [{ action: "animate", number: 3, end_value: 4, duration_intent: "brief", timing: "during_speech" }] },
      ];
      plan.sections[1].student_activities = [{ kind: "number_target", prompt: "After class, trade until 4 ones are left.", number_controls: [{ number: 3, controls: ["slider"] }], value: 4, tolerance: 0.5, hints: ["Ten ones make one ten."] }];
      return plan;
    };
    const line = () => {
      const plan = base();
      const nl = sp.samplePlan("number_line");
      plan.numbers.push({ ...nl.numbers[0], label: "where 0.75 lies" });
      const create = structuredClone(nl.sections[0].moments[0].actions.find((action) => action.action === "create"));
      create.content.numbers = [3];
      create.reusable_item = 1;
      create.role = "supporting_visual";
      plan.sections[1].reusable_items = [{ kind: "board_item", board_kind: "visual", capability: create.content.capability }];
      plan.sections[1].moments = [
        { narration: "Now a number line.", actions: [create] },
        { narration: "Move to 0.75.", actions: [{ action: "animate", number: 3, end_value: 0.75, duration_intent: "brief", timing: "during_speech" }] },
      ];
      plan.sections[1].student_activities = [{ kind: "number_target", prompt: "After class, find where 0.5 lies on the line.", number_controls: [{ number: 3, controls: ["slider"] }], value: 0.5, tolerance: 0.02, hints: ["Halfway between 0 and 1."] }];
      return plan;
    };
    const out = {};
    for (const [name, make] of Object.entries({ mat, line })) for (const shape of ["number", "card"]) {
      const log = await generate(make(), (draft, section) => {
        if (section !== 2 || shape !== "card") return;
        // Against the guidance: the picture's practice written as a card practice naming the picture (course visual 2).
        draft.card_activities = draft.number_activities.map(({ goal, prompt, hints }) => ({ course_visual: 2, goal: goal ?? prompt, hints }));
        draft.number_activities = [];
      });
      const second = log.schemas["lesson-plan-section2"]?.properties ?? {};
      out[name + "/" + shape] = { error: log.error, enum: second.card_activities?.items?.properties?.course_visual?.enum,
        tasks: (log.lesson?.lesson.tasks ?? []).map((task) => [task.prompt, task.completion.fact ?? task.completion.kind]),
        adjustments: log.adjustments.filter(([kind]) => /removed/u.test(kind)) };
    }
    console.log(JSON.stringify(out));
  `, "");
  for (const [name, entry] of Object.entries(result)) assert.equal(entry.error, undefined, `${name}: ${entry.error}`);
  // Section 2 offers the chart only as a card practice's card.
  assert.deepEqual(result["mat/card"].enum, [1]);
  for (const name of ["mat", "line"]) {
    assert.equal(result[`${name}/number`].tasks.length, 1, JSON.stringify(result[`${name}/number`].tasks));
    // Named the mat or the line: recorded, and never the chart's task.
    assert.deepEqual(result[`${name}/card`].tasks, [], name);
    assert.deepEqual(result[`${name}/card`].adjustments, [["card_practice_removed", 2, null, "not_a_practice_card"]], name);
  }
});

// Review of #205, round 2 (scratchpad review-205 scenL, scenM): a learner task whose words the plan cannot take (an empty
// or over-long goal, no hints) is left out and recorded with no repair call, whether the clean-up would keep the task or
// drop it; the same reply every attempt used to cost the repairs and then the lesson.
test("review of #205 (scenL, scenM): a task with malformed words is left out and recorded, with no extra call; the lesson is made", () => {
  const result = run(`
    const plan = sp.samplePlan("number_line");
    plan.numbers.push({ initial: 0, min: 0, max: 1, label: "unused value" });
    const bad = (number) => ({ goal: "After class, find 1.", hints: [], number, value_mantissa: 1, value_scale: 0 });
    const out = {};
    for (const [name, section, number, keep] of [["dropped-task-s2", 2, 2, false], ["kept-task-s2", 2, 1, true], ["dropped-task-s1", 1, 2, false]]) {
      const log = await generate(plan, (draft, at) => {
        if (at === section) draft.number_activities = [...(keep ? draft.number_activities : []), bad(number)];
      });
      out[name] = { error: log.error, requests: log.requests, rejected: log.rejected.length, tasks: (log.lesson?.lesson.tasks ?? []).length,
        adjustments: log.adjustments.filter(([kind]) => /removed/u.test(kind)) };
    }
    // Card practice, and a praise the plan cannot take (the task kept without it).
    const card = await generate(cards.make_ten, (draft, at) => { if (at === 1) draft.card_activities[0].goal = " "; });
    const praise = await generate(cards.make_ten, (draft, at) => { if (at === 1) draft.card_activities[0].success_message = "x".repeat(481); });
    out.card = { error: card.error, requests: card.requests, tasks: (card.lesson?.lesson.tasks ?? []).length, adjustments: card.adjustments.filter(([kind]) => /removed/u.test(kind)) };
    out.praise = { error: praise.error, requests: praise.requests, message: praise.lesson?.lesson.tasks?.[0] ? (praise.lesson.lesson.tasks[0].success_message ?? null) : "no task", adjustments: praise.adjustments.filter(([kind]) => /removed/u.test(kind)) };
    console.log(JSON.stringify(out));
  `, "make_ten");
  for (const name of ["dropped-task-s2", "kept-task-s2", "dropped-task-s1"]) {
    const entry = result[name];
    assert.equal(entry.error, undefined, `${name}: ${entry.error}`);
    assert.equal(entry.rejected, 0, name);
    assert.deepEqual(entry.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"], name);
    assert.deepEqual(entry.adjustments.filter(([, , , reason]) => reason === "words_malformed").map(([kind, section, number]) => [kind, section, number]),
      [["number_interaction_removed", name.endsWith("s1") ? 1 : 2, name.startsWith("kept") ? 1 : 2]], name);
  }
  // The kept task's well-written neighbour stays: one task in the lesson.
  assert.equal(result["kept-task-s2"].tasks, 1);
  assert.deepEqual(result.card.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"]);
  assert.deepEqual(result.card.adjustments, [["card_practice_removed", 1, null, "words_malformed"]]);
  assert.equal(result.card.tasks, 0);
  assert.deepEqual(result.praise.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"]);
  assert.equal(result.praise.message, null);
  assert.deepEqual(result.praise.adjustments, [["success_message_removed", 1, null, "words_malformed"]]);
});

test("a card's practice written twice is kept once and the second is recorded", () => {
  const result = run(`
    const plan = cards.make_ten;
    // Twice in section 1, and again in section 2.
    const twice = await generate(plan, (draft, section) => {
      if (section === 1) draft.card_activities = [...draft.card_activities, ...draft.card_activities];
    });
    const again = await generate(plan, (draft, section) => {
      if (section === 2) draft.card_activities = [{ course_visual: 1, goal: "After class, make ten again.", hints: ["Fill the frame."] }];
    });
    console.log(JSON.stringify({
      errors: [twice.error, again.error].filter(Boolean),
      twice: { tasks: twice.lesson.lesson.tasks.map((task) => task.as), adjustments: twice.adjustments.filter(([kind]) => /removed/u.test(kind)) },
      again: { tasks: again.lesson.lesson.tasks.map((task) => task.as), adjustments: again.adjustments.filter(([kind]) => /removed/u.test(kind)) },
    }));
  `);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.twice.tasks, ["section-01-task-01", "section-01-task-01-2"]);
  assert.deepEqual(result.twice.adjustments, [["activity_removed", 1, null, "duplicate_task"]]);
  assert.deepEqual(result.again.tasks, ["section-01-task-01", "section-01-task-01-2"]);
  assert.deepEqual(result.again.adjustments, [["activity_removed", 2, null, "duplicate_task"]]);
});

test("a number task's words are its goal; a reply that writes prompt builds the same lesson", () => {
  const result = run(`
    const plan = sp.samplePlan("number_line");
    const goal = await generate(plan);
    const prompt = await generate(plan, (draft) => {
      draft.number_activities = draft.number_activities.map(({ goal, ...rest }) => ({ prompt: goal, ...rest }));
    });
    const items = goal.schemas["lesson-plan-bootstrap"];
    const firstSection = (items.properties.course?.properties ?? items.properties).first_section;
    console.log(JSON.stringify({
      errors: [goal.error, prompt.error].filter(Boolean),
      written: plan.sections[0].student_activities.map((activity) => activity.prompt),
      tasks: goal.lesson.lesson.tasks.map((task) => task.prompt),
      same: JSON.stringify(goal.lesson) === JSON.stringify(prompt.lesson),
      number: firstSection.properties.number_activities.items,
      card: firstSection.properties.card_activities?.items,
    }));
  `, "");
  assert.deepEqual(result.errors, []);
  assert.ok(result.same);
  assert.deepEqual(result.tasks.slice(0, result.written.length), result.written);
  assert.deepEqual(Object.keys(result.number.properties), ["goal", "hints", "success_message", "number", "value_mantissa", "value_scale"]);
  assert.deepEqual(result.number.required, ["goal", "number", "value_mantissa", "value_scale", "hints"]);
  // The place-value chart is offered by default, so the first request offers a card practice with the trials off.
  // It names its card: any course visual in the first request (the outline is written with it).
  assert.deepEqual(Object.keys(result.card.properties), ["course_visual", "goal", "hints", "success_message"]);
  assert.deepEqual(result.card.required, ["course_visual", "goal", "hints"]);
  assert.deepEqual(result.card.properties.course_visual.enum, Array.from({ length: 16 }, (_unused, index) => index + 1));
});

test("MT-02, MT-09: a later section is offered no number task on the walk beside the make-ten card, nor on the card's numbers", () => {
  const result = run(`
    const { reusable_item: _slot, ...steps } = structuredClone(sp.samplePlan("number_line_steps").sections[0].moments[0].actions.find((action) => action.action === "create"));
    const plan = sp.makeTenPlan({ numbers: [4, 9], practice: [3, 8] });
    plan.sections[1].reusable_items = [...(plan.sections[1].reusable_items ?? []), { kind: "board_item", board_kind: "visual", capability: "number_line_steps" }];
    plan.sections[1].moments.push({ narration: "数轴上走。", actions: [{ ...steps, content: { ...steps.content, numbers: [7, 8, 9] }, role: "supporting_visual", placement: { relation: "new_region" }, reusable_item: plan.sections[1].reusable_items.length }] });
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    const compatible = sp.makeSamplePlanModelCompatible(plan);
    const drafts = compatible.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: compatible.version, moments, student_activities }));
    const outline = H.stagedOutline(compatible, drafts);
    outline.numbers = outline.numbers.slice(0, 4);
    const log = { schemas: {} };
    try {
      log.lesson = (await api.generateLessonPlanWithModel(async (request) => {
        log.schemas[request.label + (request.section ?? "")] = request.response_schema;
        if (request.label === "lesson-plan-bootstrap") return H.bootstrapModelResponse(request, outline, H.bootstrapSectionFromExact(outline, drafts[0]));
        const draft = structuredClone(drafts[request.section - 1]);
        const numbers = JSON.parse(request.prompt).course_and_section.numbers;
        log.listed = numbers.map((number) => number.number);
        const ids = ["数轴的起点（大数）", "补成十的一步", "剩下的一步"].map((label) => numbers.find((number) => number.label === label)?.number);
        for (const entry of Object.values(draft.course_visual_creates ?? {})) if (JSON.stringify(entry.content.numbers) === "[7,8,9]") entry.content.numbers = ids;
        return JSON.stringify(draft);
      }, { turn_id: "mt-02", learner_request: "4 + 9 怎么凑十？", language: "zh-CN" }, { max_attempts_per_part: 3 })).lesson;
    } catch (caught) { log.error = caught.message.slice(0, 300); }
    const section = log.schemas["lesson-plan-section2"];
    console.log(JSON.stringify({ error: log.error, listed: log.listed, keys: Object.keys(section?.properties ?? {}), required: section?.required ?? [] }));
  `, "make_ten");
  assert.equal(result.error, undefined, result.error);
  // The walk is listed for the line's create (and the card's numbers for its moves) ...
  assert.deepEqual(result.listed, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  // ... but no number task is offered: the walk has no learner control and the card's practice is a card practice.
  assert.ok(!result.keys.includes("number_activities"), JSON.stringify(result.keys));
  assert.ok(result.keys.includes("card_activities"));
  assert.ok(!result.required.some((key) => /_activities$/u.test(key)), "practice is never required");
});
