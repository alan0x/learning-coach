// After-class practice is not required (owner, 2026-11-28). The trade card, the make-ten card and the compare card
// take their practice pair only when the lesson gives one: a card on the question's pair and its demonstration's
// number alone has no practice (`recipeNumberPlaces`: those numbers at places 0, 1 and 4 of the card's order). An
// outline that declares only the pair gets the demonstration's number from the program, after it; a create naming
// the pair is bound to all three. The card is drawn, its demonstration plays, a later section is told where it stands
// and no practice; a task written on the card anyway is dropped and recorded, never the lesson. With a practice
// nothing changes. Each card with and without practice, drawn in section 1 and in a later section, through the whole
// generation path (outline, supplied numbers, binding, sections, facts) with stubbed replies.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const run = (body, trials = "make_ten,place_value_trade,place_value_compare") => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
  const api = await import(${here("../lesson-plan.js")});
  const sp = await import(${here("./sample-plans.mjs")});
  const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
  const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
  const KINDS = {
    make_ten: { plan: (practice) => sp.makeTenPlan({ numbers: [8, 6], ...(practice ? { practice: [7, 5] } : {}) }), now: "in_bigger_frame_now", end: 10, request: "8 + 6 怎么凑十？" },
    place_value_trade: { plan: (practice) => sp.placeValueTradePlan({ operation: "add", numbers: [3486, 2795], ...(practice ? { practice: [1578, 2645] } : {}) }), now: "columns_finished", end: 4, request: "3486 + 2795 怎么进位？" },
    place_value_compare: { plan: (practice) => sp.comparePlan({ numbers: ["4530", "4503"], ...(practice ? { practice: ["5602", "5620"] } : {}) }), now: "compared_now", end: 4, request: "4530 和 4503 哪个大？" },
  };
  // The card in section 1 (as the sample writes it), or in section 2 after a section of notes.
  const later = (plan) => {
    const intro = { purpose: "Read the question", reusable_items: [{ kind: "board_item", board_kind: "note" }], moments: [{ narration: "先读题。",
      actions: [{ action: "create", kind: "note", role: "explanation", content: { title: "题目", items: ["先读题。"] }, placement: { relation: "new_region" }, reusable_item: 1 }] }] };
    plan.sections = [intro, plan.sections[0], JSON.parse(JSON.stringify(plan.sections[1]).replaceAll('"section":1', '"section":2'))];
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 2, item: 1 }] };
    return plan;
  };
  // opts: practice (the lesson gives one), section (where the card is drawn), declared (how many numbers the outline
  // declares; the program supplies the rest), names (the card's create names only its first so many numbers), task (a
  // task on the card's demonstration number written anyway), mutate(plan), language.
  const lesson = async (kind, opts = {}) => {
    const plan = KINDS[kind].plan(opts.practice);
    if (opts.task && !opts.practice) {
      const number = plan.numbers.length;
      plan.sections[0].student_activities = [{ kind: "number_target", prompt: "课后在卡片上试一试。", number_controls: [{ number, controls: ["slider"] }], value: KINDS[kind].end, tolerance: 0.5, hints: ["看卡片。"] }];
    }
    if (opts.section === 2) later(plan);
    opts.mutate?.(plan);
    const compatible = sp.makeSamplePlanModelCompatible(plan);
    const drafts = compatible.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: compatible.version, moments, student_activities }));
    if (opts.names !== undefined) for (const draft of drafts) for (const create of Object.values(draft.course_visual_creates ?? {})) create.content.numbers = create.content.numbers.slice(0, opts.names);
    const outline = H.stagedOutline(compatible, drafts);
    if (opts.declared !== undefined) outline.numbers = outline.numbers.slice(0, opts.declared);
    const log = { requests: [], prompts: [], schemas: [], adjustments: [], rejected: [] };
    try {
      const generated = await api.generateLessonPlanWithModel(async (request) => {
        log.requests.push(request.label + (request.section ?? ""));
        log.prompts.push(request.prompt);
        log.schemas.push(JSON.stringify(request.response_schema ?? {}));
        if (log.requests.length > 12) throw new Error("too many requests");
        if (request.label === "lesson-plan-bootstrap") return H.bootstrapModelResponse(request, outline, H.bootstrapSectionFromExact(outline, drafts[0]));
        if (request.label === "lesson-plan-outline") throw new Error("replacement outline asked");
        return JSON.stringify(drafts[request.section - 1]);
      }, { turn_id: "practice-optional", learner_request: KINDS[kind].request, language: opts.language ?? "zh-CN" }, {
        max_attempts_per_part: 3,
        on_program_adjustment: (adjustment) => log.adjustments.push([adjustment.kind, adjustment.section, adjustment.capability ?? null, adjustment.reason]),
        on_rejected_part: (part) => log.rejected.push([part.section, part.error.code, part.error.message.slice(0, 300)]),
      });
      log.lesson = generated.lesson;
      log.numbers = generated.outline.numbers.map(({ initial, label }) => [initial, label]);
    } catch (caught) { log.error = caught.message.slice(0, 300); }
    const actions = log.lesson ? log.lesson.steps.flatMap((step, at) => step.beats.flatMap((beat) => beat.actions.map((action) => ({ ...action, step: at + 1 })))) : [];
    const card = actions.find((action) => action.do === "write" && action.kind === kind);
    const cardSection = opts.section ?? 1;
    const after = log.prompts[log.requests.lastIndexOf("lesson-plan-section" + (cardSection + 1))];
    const afterSchema = log.schemas[log.requests.lastIndexOf("lesson-plan-section" + (cardSection + 1))];
    const facts = after && JSON.stringify(JSON.parse(after));
    return {
      error: log.error, requests: log.requests, rejected: log.rejected, adjustments: log.adjustments, numbers: log.numbers,
      card: card && { step: card.step, a: card.content.a, b: card.content.b },
      moved: actions.filter((action) => action.do === "animate").map((action) => [action.step, action.variable.replace(/^section_\\d+_moment_\\d+_item_\\d+_/u, ""), action.value]),
      tasks: (log.lesson?.lesson.tasks ?? []).map((task) => task.completion.kind),
      variables: (log.lesson?.lesson.variables ?? []).map((variable) => variable.as.replace(/^section_\\d+_moment_\\d+_item_\\d+_/u, "")),
      practiceTold: facts ? facts.includes("after_class_practice") : null,
      // The section after the card is offered a card practice on it only when the card holds a practice pair (#205).
      practiceOffered: afterSchema ? afterSchema.includes("card_activities") : null,
      standsAt: facts ? new RegExp('"' + KINDS[kind].now + '":(\\\\d+)', "u").exec(facts)?.[1] ?? null : null,
    };
  };
  ${body}
`], {
  env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: trials }, cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8",
}));

const LABEL = { make_ten: "大数那一框里有几个", place_value_trade: "做完了几列", place_value_compare: "从左边起比了几位" };
const END = { make_ten: ["filled", 10], place_value_trade: ["finished", 4], place_value_compare: ["compared", 4] };

test("the registry: the practice is optional on the three cards; without it each is drawn on its pair and demonstration number", () => {
  const result = run(`
    console.log(JSON.stringify(Object.fromEntries(["make_ten", "place_value_trade", "place_value_compare", "place_value_times_ten", "place_value_chart"].map((kind) => [kind, {
      places: [api.recipeNumberPlaces(kind, 3), api.recipeNumberPlaces(kind, 5), api.recipeNumberPlaces(kind, 6)],
      layouts: api.recipeNumberLayouts(kind).map((layout) => [layout.count, layout.inputs.map((input) => input.label)]),
      min: api.recipeMinLessonNumbers(kind),
      roles: [0, 1, 2].map((index) => api.recipeNumberRole(kind, index, 3)),
    }]))));
  `, "make_ten,place_value_trade,place_value_compare,place_value_times_ten");
  for (const kind of ["make_ten", "place_value_trade", "place_value_compare"]) {
    assert.deepEqual(result[kind].places[0], [0, 1, 4], kind);
    assert.deepEqual(result[kind].roles, ["problem", "problem", "demonstration"], kind);
    assert.equal(result[kind].min, 3, kind);
  }
  // Every other count fills the places in order, as before.
  assert.deepEqual(result.place_value_trade.places.slice(1), [[0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]]);
  // Without practice the program supplies the demonstration's number alone: make ten has no count moved then.
  assert.deepEqual(result.make_ten.layouts, [[6, ["大数那一框里有几个", "移过去几个"]], [3, ["大数那一框里有几个"]]]);
  assert.deepEqual(result.place_value_trade.layouts, [[5, ["做完了几列"]], [3, ["做完了几列"]]]);
  assert.deepEqual(result.place_value_compare.layouts, [[5, ["从左边起比了几位"]], [3, ["从左边起比了几位"]]]);
  // The times-ten card (redesigned on another track) and the chart are as they were.
  assert.deepEqual(result.place_value_times_ten.places, [[0, 1, 2], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]]);
  assert.deepEqual(result.place_value_times_ten.layouts.map(([count]) => count), [5]);
  assert.equal(result.place_value_times_ten.min, 5);
  assert.deepEqual(result.place_value_chart.layouts.map(([count]) => count), [2]);
});

for (const kind of ["make_ten", "place_value_trade", "place_value_compare"]) {
  for (const section of [1, 2]) {
    test(`${kind} in section ${section}: without practice the card is drawn on the pair and the program's demonstration number, plays to the end, and a later section is told no practice`, () => {
      const result = run(`console.log(JSON.stringify({
        without: await lesson(${JSON.stringify(kind)}, { section: ${section}, declared: 2, names: 2 }),
        own: await lesson(${JSON.stringify(kind)}, { section: ${section} }),
        with: await lesson(${JSON.stringify(kind)}, { section: ${section}, practice: true, declared: 4, names: 4 }),
      }));`);
      const [variable, end] = END[kind];
      for (const [name, each] of Object.entries(result)) {
        assert.equal(each.error, undefined, `${name}: ${each.error}`);
        assert.deepEqual(each.rejected, [], name);
        assert.deepEqual(each.adjustments.filter(([adjusted]) => adjusted === "visual_removed" || adjusted === "sections_removed"), [], name);
        // One request a section: nothing is retried.
        assert.deepEqual(each.requests, ["lesson-plan-bootstrap", ...(section === 2 ? ["lesson-plan-section2", "lesson-plan-section3"] : ["lesson-plan-section2"])], name);
        assert.equal(each.card.step, section, name);
        assert.ok(each.moved.some(([step, moved, value]) => step === section && moved === variable && value === end), `${name}: ${JSON.stringify(each.moved)}`);
        // The section after the card is told where the demonstration stands: at its end.
        assert.equal(each.standsAt, String(end), name);
      }
      // Without practice: the outline's pair, then the program's demonstration number (or the model's own), and no
      // practice anywhere: no task, nothing told.
      assert.deepEqual(result.without.numbers.map(([, label]) => label), ["first number", "second number", LABEL[kind]]);
      assert.deepEqual(result.own.numbers.length, 3);
      for (const each of [result.without, result.own]) {
        assert.deepEqual(each.tasks, []);
        assert.equal(each.practiceTold, false);
        assert.equal(each.practiceOffered, false);
        assert.deepEqual(each.adjustments.filter(([, , , reason]) => reason === "no_practice_number"), []);
      }
      // With practice, as before: the practice pair, the program's numbers after it, the task on the card, told.
      assert.equal(result.with.numbers.length, kind === "make_ten" ? 6 : 5);
      assert.deepEqual(result.with.numbers.slice(4, 5).map(([, label]) => label), [LABEL[kind]]);
      assert.ok(result.with.tasks.length >= 1 && result.with.tasks[0] === "card_fact", JSON.stringify(result.with.tasks));
      assert.equal(result.with.practiceTold, true);
      assert.equal(result.with.practiceOffered, true);
      // The same card's variables with or without practice.
      assert.deepEqual(result.without.variables, result.with.variables);
      assert.deepEqual(result.own.variables, result.with.variables);
    });
  }
}

test("a practice written on a card without practice is dropped and recorded; the card and the lesson stay", () => {
  // The model's card practice (card_activities) naming the card: recorded as card_without_practice_number (#205's check,
  // reading the card's numbers at their places).
  const result = run(`console.log(JSON.stringify(await Promise.all(["make_ten", "place_value_trade", "place_value_compare"].map((kind) => lesson(kind, { task: true })))));`);
  for (const each of result) {
    assert.equal(each.error, undefined, each.error);
    assert.deepEqual(each.rejected, []);
    assert.deepEqual(each.tasks, []);
    assert.ok(each.card);
    assert.deepEqual(each.adjustments.filter(([kind]) => kind === "card_practice_removed" || kind === "activity_removed"), [["card_practice_removed", 1, null, "card_without_practice_number"]]);
  }
  // A number task that still reaches the card (a plan written directly) is the card's own drop: no_practice_number.
  const compiled = run(`console.log(JSON.stringify([
    sp.makeTenPlan({ numbers: [8, 6], task: true }),
    sp.placeValueTradePlan({ operation: "add", numbers: [3486, 2795], task: true }),
    sp.comparePlan({ numbers: ["4530", "4503"], task: true }),
  ].map((plan) => { const lesson = api.compileAndValidateLessonPlan(plan, { language: "en-US" }); return [lesson.lesson.lesson.tasks?.length ?? 0, lesson.program_adjustments.map(({ kind, reason }) => [kind, reason])]; })));`);
  for (const [tasks, adjustments] of compiled) {
    assert.equal(tasks, 0);
    assert.deepEqual(adjustments, [["activity_removed", "no_practice_number"]]);
  }
});

test("a move of a card's question number without practice is refused with what the number is and the number the demonstration moves", () => {
  const result = run(`
    const compiled = (kind, plan) => { try { api.compileLessonPlan(plan, { language: "en-US" }); return "compiled"; } catch (error) { return error.message; } };
    const trade = sp.placeValueTradePlan({ operation: "add", numbers: [3486, 2795] });
    trade.sections[0].moments[1].actions[0].number = 1;
    const ten = sp.makeTenPlan({ numbers: [8, 6] });
    ten.sections[0].moments[1].actions[0].number = 2;
    console.log(JSON.stringify([compiled("place_value_trade", trade), compiled("make_ten", ten)]));
  `);
  assert.match(result[0], /lesson number 1 is the place-value trade card's first number 3486, which stays as written; the demonstration moves lesson number 3, the columns finished/u);
  assert.match(result[1], /lesson number 2 is the make-ten card's second addend 6, which stays as written; the demonstration moves lesson number 3, the count in the bigger frame/u);
});

test("a second card after a first card without practice: drawn on its own example; there is no practice to keep", () => {
  const result = run(`
    const second = async (kind, example, moves) => {
      const plan = KINDS[kind].plan(false);
      const card = structuredClone(plan.sections[0].moments[0].actions[0]);
      plan.sections[1].reusable_items = [{ kind: "board_item", board_kind: "visual", capability: kind }];
      plan.sections[1].moments.push({ narration: "再看一个例子。", actions: [{ ...card, content: { ...card.content, parameters: { ...(card.content.parameters ?? {}), ...example }, numbers: [1, 2] }, reusable_item: 1 }] },
        ...moves.map((value) => ({ narration: "看。", actions: [{ action: "animate", number: 4, end_value: value, duration_intent: "brief", timing: "during_speech" }] })));
      return lesson(kind, { declared: 2, names: 2, mutate: (each) => { each.sections = plan.sections; each.numbers = plan.numbers; } });
    };
    console.log(JSON.stringify([
      await second("make_ten", { example_first_addend: 9, example_second_addend: 4 }, [10]),
      await second("place_value_trade", { example_first_number: 4527, example_second_number: 1396 }, [2, 4]),
    ]));
  `);
  for (const [index, each] of result.entries()) {
    assert.equal(each.error, undefined, each.error);
    assert.deepEqual(each.rejected, []);
    assert.deepEqual(each.adjustments.filter(([kind]) => kind === "visual_removed"), []);
    // The first card's three numbers, then the second card's demonstration number the program appends.
    assert.equal(each.numbers.length, 4);
    assert.match(each.numbers[3][1], /^第二个例子：/u);
    assert.ok(each.moved.some(([step]) => step === 2), JSON.stringify(each.moved));
    assert.deepEqual(each.tasks, []);
    assert.equal(each.variables.filter((alias) => alias === (index === 0 ? "filled" : "finished")).length, 2);
  }
});

test("make ten without practice and the number line that walks the sum again in section 2 (the outline then holds six numbers)", () => {
  const result = run(`
    const walk = { purpose: "Walk it", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "number_line_steps" }], moments: [
      { narration: "在数轴上走一遍。", actions: [{ action: "create", kind: "visual", role: "supporting_visual", content: { capability: "number_line_steps", parameters: {}, numbers: [4, 5, 6] }, placement: { relation: "new_region" }, reusable_item: 1 }] }] };
    console.log(JSON.stringify(await lesson("make_ten", { declared: 2, names: 2, mutate: (plan) => { plan.sections[1] = walk; } })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.rejected, []);
  assert.deepEqual(result.adjustments.filter(([kind]) => kind === "visual_removed"), []);
  // The card's three numbers, then the walk's three the program appends before section 2: six, read as no practice.
  assert.deepEqual(result.numbers.map(([value]) => value), [8, 6, 8, 8, 2, 4]);
  assert.deepEqual(result.tasks, []);
  assert.ok(result.moved.some(([step, variable, value]) => step === 1 && variable === "filled" && value === 10));
});

test("the budget for a card planned after section 1 counts a card without practice too (plannedCardOverflow, plannedSecondCardOverflow)", () => {
  const result = run(`
    const outline = (numbers, sections) => ({ version: "0.1", title: "Add", goals: ["one"], numbers: numbers.map((initial) => ({ initial, min: 0, max: Math.max(initial, 1) })),
      course_visuals: sections.map((section, index) => ({ capability: index ? "place_value_trade" : "place_value_trade", create_section: section, use_sections: [section], relation: "primary", reusable_item: 1 })),
      sections: [1, 2, 3].map(() => ({ purpose: "Teach", allowed_capabilities: ["place_value_trade", "place_value_chart"] })), close: { summary: "Review." } });
    const sectionOne = { moments: [{ narration: "A chart.", actions: [{ action: "create", kind: "visual", role: "main_visual", content: { capability: "place_value_chart", parameters: { given: "numeral" }, numbers: [] }, placement: { relation: "new_region" } }] }] };
    const without = outline([3486, 2795, 0], [2]);
    const withPractice = outline([3486, 2795, 4587, 1645, 0], [2]);
    console.log(JSON.stringify({
      without: [api.plannedCardOverflow(without, sectionOne, 9) ?? null, api.plannedCardOverflow(without, sectionOne, 10)],
      with: [api.plannedCardOverflow(withPractice, sectionOne, 9) ?? null, api.plannedCardOverflow(withPractice, sectionOne, 10)],
      second: [api.plannedSecondCardOverflow(outline([3486, 2795, 0], [2, 3]), 8), api.plannedSecondCardOverflow(outline([3486, 2795, 0], [2, 3]), 9)],
    }));
  `);
  // 3486 + 2795 takes four columns: the card needs up to 3 + 4 = 7 of the 16, with or without practice.
  for (const each of [result.without, result.with]) {
    assert.equal(each[0], null);
    assert.deepEqual([each[1].capability, each[1].card], ["place_value_chart", "place_value_trade"]);
    assert.match(each[1].detail, /section 1 uses 10 and the place_value_trade card planned for section 2 needs up to 7/u);
  }
  assert.deepEqual(result.second[0], []);
  assert.deepEqual(result.second[1].map(({ capability, section }) => [capability, section]), [["place_value_trade", 3]]);
});
