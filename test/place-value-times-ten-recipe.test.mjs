// The place-value times-ten recipe (OLL decision 0028, need 35P-04): the same amount counted in another unit, a
// count (3 tenths = ? thousandths) or a times pair (700 is ? times 70). A trial, off by default.
// Owner, 2026-11-28: the component defines its data; the program never infers the question from where a number stands.
// The model states the question in the card's parameters (`times_ten_question`: kind, amount, unit, asked_unit), moves
// the card's own "counted in" by targets on the card (`times_ten_moves`: next_unit, unit_asked, start_unit) and, when it
// wants one, writes the after-class practice on the card (`times_ten_practice`: an amount and its unit). The card takes
// no lesson numbers, so no animation can reach what it keeps as written, and a lesson without practice keeps the card.
// A question the card cannot show takes the card out of its section at once (`LESSON_PLAN_CARD_LIMIT`), never a request
// to write the question again; a practice it cannot set drops that task alone.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const CASES = JSON.parse(readFileSync(new URL("../testsuite/place-value-times-ten-dev-cases.json", import.meta.url), "utf8")).cases;
const short = (name) => name.replace(/^section_0\d_moment_0\d_item_0\d_/u, "");

/** Runs a script in its own process with the trial on. */
function withTrial(script, trial = "") {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: trial },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
  }));
}

const question = (kind, amount, unit, asked_unit) => ({ kind, amount, unit, asked_unit });
// Each served development case as the model states it, and a practice of the card's own kind (an amount and its unit).
const FORMS = {
  "PF-01": [question("count", 1, "thousands", "tens"), { amount: 2, unit: "thousands" }],
  "PF-02": [question("count", 4, "hundreds", "ones"), { amount: 7, unit: "hundreds" }],
  "PF-03": [question("count", 6, "thousands", "hundreds"), { amount: 4, unit: "thousands" }],
  "PF-04": [question("count", 30, "tens", "hundreds"), { amount: 50, unit: "tens" }],
  "PF-05": [question("count", 40, "hundredths", "tenths"), { amount: 70, unit: "hundredths" }],
  "PF-06": [question("count", 500, "thousandths", "tenths"), { amount: 300, unit: "thousandths" }],
  "PF-07": [question("times", 7, "hundreds", "tens"), { amount: 4, unit: "thousands" }],
  "PF-08": [question("times", 8, "thousands", "hundreds"), { amount: 5, unit: "hundreds" }],
  "PF-09": [question("times", 3, "hundreds", "tens"), { amount: 6, unit: "thousands" }],
  "PF-10": [question("times", 6, "ten_thousands", "thousands"), { amount: 9, unit: "tenths" }],
  "PF-11": [question("count", 7, "tenths", "hundredths"), { amount: 3, unit: "tenths" }],
  "PF-12": [question("count", 2, "tenths", "thousandths"), { amount: 5, unit: "ones" }],
  "PF-13": [question("count", 6, "tenths", "thousandths"), { amount: 4, unit: "tenths" }],
  "PF-14": [question("times", 3, "ones", "tenths"), { amount: 6, unit: "tenths" }],
  "PF-15": [question("times", 4, "tenths", "hundredths"), { amount: 7, unit: "ones" }],
};
const TENTHS = question("count", 3, "tenths", "thousandths");

// One lesson per entry: [id, timesTenPlan options, language, judge case or null], compiled through the full OLL
// validation; the result keeps the lesson, the program's adjustments and the judge's verdict.
const compileScript = (entries) => `
  const api = await import(${here("../lesson-plan.js")});
  const { timesTenPlan } = await import(${here("./sample-plans.mjs")});
  const { judgePlaceValueTimesTen } = await import(${here("../scripts/place-value-times-ten-judge.mjs")});
  const out = {};
  for (const [id, options, language, item] of ${JSON.stringify(entries)}) {
    try {
      const compiled = api.compileAndValidateLessonPlan(timesTenPlan(options), { language });
      out[id] = { lesson: compiled.lesson, adjustments: compiled.program_adjustments, view: compiled.view_adjustments, verdict: item ? judgePlaceValueTimesTen(item, compiled.lesson) : undefined };
    } catch (error) {
      out[id] = { error: error.code, path: error.path, message: error.message, capability: error.capability };
    }
  }
  console.log(JSON.stringify(out));
`;

/**
 * A stubbed generation run of a times-ten plan (the model's replies are fixed lesson plans, in the model's format):
 * `mutate(plan)` shapes the plan, `reply(request, draft)` may change a section's reply. Each published part's variables
 * are kept (normalized by OLL) for the part-extension check, with the requests, prompts and adjustments.
 */
const generate = (body) => withTrial(`
  const api = await import(${here("../lesson-plan.js")});
  const sp = await import(${here("./sample-plans.mjs")});
  const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
  const { normalizeAuthoringLesson } = await import("octos-lesson-language");
  const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
  const run = async (plan, { reply, request = "3 tenths = ? thousandths", language = "en-US", bootstrapHabit, primarySecond, outlineHabit } = {}) => {
    const compatible = sp.makeSamplePlanModelCompatible(plan);
    const drafts = compatible.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: compatible.version, moments, student_activities }, compatible));
    const outline = H.stagedOutline(compatible, drafts);
    // A later card planned on its own (not supporting the first), as an outline may plan a second example.
    if (primarySecond) for (const visual of outline.course_visuals.slice(1)) { visual.relation = "primary"; delete visual.related_visual; }
    // The outline as a model may plan it otherwise (another order of its course visuals, another relation).
    outlineHabit?.(outline, drafts);
    const log = { requests: [], prompts: [], rejected: [], adjustments: [], published: [] };
    try {
      const generated = await api.generateLessonPlanWithModel(async (next) => {
        log.requests.push(next.label + (next.section ?? "") + (next.part === "practice" ? "-practice" : ""));
        log.prompts.push(next.prompt);
        if (log.requests.length > 12) throw new Error("too many requests");
        if (next.part === "practice") return JSON.stringify({ answer_activities: [] });
        if (next.label === "lesson-plan-bootstrap") {
          const first = H.bootstrapSectionFromExact(outline, structuredClone(reply?.(next, drafts[0]) ?? drafts[0]));
          bootstrapHabit?.(first);
          return H.bootstrapModelResponse(next, outline, first);
        }
        const draft = structuredClone(drafts[next.section - 1]);
        return JSON.stringify(reply?.(next, draft) ?? draft);
      }, { turn_id: "times-ten", learner_request: request, language }, {
        max_attempts_per_part: 3,
        on_rejected_part: (part) => log.rejected.push([part.label + (part.section ?? ""), part.error.code, part.error.message.slice(0, 300)]),
        on_program_adjustment: (adjustment) => log.adjustments.push([adjustment.kind, adjustment.section, adjustment.capability ?? null, adjustment.reason]),
        on_playable_prefix: ({ compiled }) => log.published.push(normalizeAuthoringLesson(compiled.lesson, { lessonId: "p", boardId: "b", baseRevision: 0, regionIntent: "new_topic" })[0].lesson.variables ?? []),
      });
      log.lesson = generated.lesson;
    } catch (caught) { log.error = caught.message.slice(0, 400); }
    // Every variable a published part declared is declared the same in the next part.
    log.changed = log.published.slice(1).flatMap((now, k) => log.published[k].filter((before) => JSON.stringify(now.find((each) => each.as === before.as)) !== JSON.stringify(before)).map((before) => before.as));
    const actions = log.lesson ? log.lesson.steps.flatMap((step, at) => step.beats.flatMap((beat) => beat.actions.map((action) => ({ ...action, step: at + 1, start: beat.start })))) : [];
    log.cards = actions.filter((action) => action.do === "write" && action.kind === "place_value_times_ten").map((action) => ({ step: action.step, as: action.as, content: action.content }));
    log.moved = actions.filter((action) => action.do === "animate").map((action) => [action.step, action.variable, action.value]);
    log.replays = log.lesson ? log.lesson.steps.flatMap((step, at) => step.beats.flatMap((beat) => (beat.start?.variables ? [at + 1] : []))) : [];
    log.sections = log.lesson?.steps.length;
    log.variables = (log.lesson?.lesson.variables ?? []).map((variable) => variable.as);
    log.tasks = (log.lesson?.lesson.tasks ?? []).map((task) => [task.completion.kind, task.start?.values ?? null]);
    log.parts = log.published.map((variables) => variables.map((variable) => variable.as));
    delete log.published;
    delete log.lesson;
    return log;
  };
  ${body}
`, "place_value_times_ten,make_ten,place_value_trade,place_value_compare");

/** A section 2 that teaches with the card already drawn: `actions` in its moments, `activities` its own. */
const sectionTwo = (moments, activities) => `{ purpose: "More", moments: ${moments}, ${activities ? `student_activities: ${activities}` : ""} }`;

// ---------------------------------------------------------------------------------------------------------------------
// 1. Published parts extend: nothing the card declared changes when its practice, its moves or a second card come later.

test("parts extend: the card's variables are declared once, over its whole range, whatever later sections add", () => {
  const result = generate(`
    const out = {};
    // The practice written in section 2, the card's moves in section 2, and a section that names no card.
    const later = sp.timesTenPlan({ question: ${JSON.stringify(TENTHS)}, moves: ["next_unit"] });
    later.sections[1] = ${sectionTwo(`[{ narration: "Further.", actions: [{ action: "card_move", card: { section: 1, item: 1 }, to: "unit_asked", timing: "during_speech" }] }]`,
      `[{ kind: "card_practice", card: { section: 1, item: 1 }, amount: 5, unit: "ones", prompt: "After class, count 5 ones in hundredths.", hints: ["Count the hundredths column."] }]`)};
    later.sections[2] = { purpose: "Sum up", moments: [{ narration: "Done.", actions: [{ action: "create", kind: "note", role: "explanation", content: { title: "3 tenths", items: ["300 thousandths"] }, placement: { relation: "new_region" } }] }] };
    out.later = await run(later);
    console.log(JSON.stringify(out));
  `);
  const { later } = result;
  assert.equal(later.error, undefined, later.error);
  assert.deepEqual(later.rejected, []);
  assert.ok(later.parts.length >= 3, JSON.stringify(later.parts));
  assert.deepEqual(later.changed, []);
  // The card's five variables are in the first part already; nothing is added for the practice or the moves.
  assert.deepEqual(later.parts[0].map(short), ["amount", "target", "counted_in", "moved_once", "moved_twice"]);
  assert.deepEqual(later.parts.at(-1), later.parts[0]);
  // Section 2's move plays the card on to the unit asked; the practice starts the card on 5 ones in hundredths.
  assert.deepEqual(later.moved.map(([step, variable, value]) => [step, short(variable), value]), [[1, "counted_in", 10], [2, "counted_in", 1]]);
  assert.deepEqual(later.tasks.map(([kind, start]) => [kind, start && Object.fromEntries(Object.entries(start).map(([name, value]) => [short(name), value]))]), [
    ["card_fact", { amount: 5000, target: 10, counted_in: 1000, moved_once: 0, moved_twice: 0 }],
    ["numeric_row", null],
  ]);
});

test("parts extend with a second card: it adds its one variable, counted in, and changes none", () => {
  const result = generate(`
    const plan = sp.timesTenPlan({ question: ${JSON.stringify(TENTHS)}, practice: { amount: 5, unit: "ones" } });
    plan.sections[1] = { purpose: "Another example", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "place_value_times_ten" }], moments: [
      { narration: "Another example.", actions: [{ action: "create", kind: "visual", role: "main_visual", content: { capability: "place_value_times_ten", parameters: { times_ten_question: ${JSON.stringify(question("times", 7, "hundreds", "tens"))} } }, placement: { relation: "new_region" }, reusable_item: 1 }] },
      { narration: "Watch.", actions: [{ action: "card_move", card: { section: 2, item: 1 }, to: "unit_asked", timing: "during_speech" }] },
    ] };
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    console.log(JSON.stringify(await run(plan)));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual([result.rejected, result.changed], [[], []]);
  assert.deepEqual(result.parts.map((part) => part.length), [5, 6]);
  assert.deepEqual(result.parts[1].slice(5), ["section_02_moment_01_item_01_counted_in"]);
  // The second card is its own question, drawn as stated, and binds counted in alone.
  const second = result.cards[1];
  assert.deepEqual([second.content.question, second.content.amount, second.content.target, second.content.bindings.map((binding) => binding.target)], ["times", 700000, 70000, ["counted_in"]]);
  assert.deepEqual(result.moved.filter(([step]) => step === 2).map(([, variable, value]) => [variable, value]), [["section_02_moment_01_item_01_counted_in", 70000]]);
  // Section 2 was told the lesson's first card and its practice, so its own example is another.
  const told = JSON.parse(result.prompts[result.requests.indexOf("lesson-plan-section2")]).visuals_for_section.find((visual) => visual.course_visual === 2);
  assert.deepEqual([told.lesson_first_card, told.after_class_practice], [TENTHS, { amount: 5, unit: "ones" }]);
});

// The two-step lesson the guidance names (owner review of PF-07, 2026-11-29: a later card shows the next step, not the
// first card's question again): a count first, then the times relation on the same digits on a second card.
test("a second card may show the next step on the same digits: a count, then its times pair", () => {
  const count = question("count", 6, "hundreds", "tens");
  const result = generate(`
    const plan = sp.timesTenPlan({ question: ${JSON.stringify(count)} });
    plan.sections[1] = { purpose: "The next step", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "place_value_times_ten" }], moments: [
      { narration: "The next step.", actions: [{ action: "create", kind: "visual", role: "main_visual", content: { capability: "place_value_times_ten", parameters: { times_ten_question: ${JSON.stringify(question("times", 6, "hundreds", "tens"))} } }, placement: { relation: "new_region" }, reusable_item: 1 }] },
      { narration: "Watch.", actions: [{ action: "card_move", card: { section: 2, item: 1 }, to: "unit_asked", timing: "during_speech" }] },
    ] };
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    console.log(JSON.stringify(await run(plan)));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual([result.rejected, result.changed], [[], []]);
  assert.deepEqual(result.cards.map((card) => [card.step, card.content.question, card.content.amount, card.content.target]), [[1, "count", 600000, 10000], [2, "times", 600000, 60000]]);
});

// ---------------------------------------------------------------------------------------------------------------------
// 2. Trial-off identity, and what the trial adds.

test("place_value_times_ten is offered by default since 2026-11-29 (owner); the card takes no lesson numbers and its guidance says so", () => {
  assert.equal(api.TRIAL_RECIPES.includes("place_value_times_ten"), false);
  assert.equal(api.RECIPE_CATALOG_ORDER.at(-5), "place_value_times_ten"); // the figure follows since 2026-12-03, the two components built on it since 2026-12-04
  assert.ok(api.OFFERED_RECIPES.includes("place_value_times_ten"));
  assert.ok(api.LESSON_PLAN_CAPABILITY_NAMES.includes("place_value_times_ten"));
  assert.equal(api.RECIPE_PLUGIN.place_value_times_ten, "math");
  const offered = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const entry = api.LESSON_PLAN_CAPABILITY_REGISTRY.place_value_times_ten;
    console.log(JSON.stringify({ names: api.LESSON_PLAN_CAPABILITY_NAMES, entry, hooks: Object.keys(api.RECIPE_HOOKS.place_value_times_ten), schema: api.RECIPE_SCHEMA_PROPERTIES.place_value_times_ten, order: api.SCHEMA_PROPERTY_ORDER.filter((name) => name === "times_ten_question") }));
  `);
  const { entry } = offered;
  assert.ok(offered.names.includes("place_value_times_ten"));
  // No lesson numbers, no program number, no minimum: a lesson without practice keeps the card (owner, 2026-11-28).
  assert.deepEqual([entry.number_inputs, entry.numbers_in_parameters, entry.program_number_inputs, entry.min_lesson_numbers, entry.wrong_number_moves, entry.number_roles], [[], true, undefined, undefined, undefined, undefined]);
  assert.deepEqual(offered.hooks, ["planned_variables"]);
  assert.deepEqual([entry.second_card, entry.second_card_label], [true, undefined]);
  assert.deepEqual(entry.card_moves, { collection: "times_ten_moves", target: "counted_in", targets: ["next_unit", "unit_asked", "start_unit"], restart: "start_unit" });
  assert.equal(entry.card_practice.collection, "times_ten_practice");
  assert.deepEqual(offered.schema.times_ten_question.required, ["kind", "amount", "unit", "asked_unit"]);
  assert.deepEqual(offered.order, ["times_ten_question"]);
  const guidance = entry.model_guidance;
  for (const said of ["这张卡片不用 outline 的 numbers", "times_ten_question", "times_ten_moves", "next_unit", "unit_asked", "start_unit", "times_ten_practice", "倍数题比的是相邻的两位", "练习：要留练习时写一道 times_ten_practice", "goal 只请孩子课后在卡片上做练习的量"]) {
    assert.ok(guidance.includes(said), said);
  }
  // Nothing of the old positional form is left (the five numbers, a fifth number, a start unit to write).
  for (const gone of ["五个", "第五个数", "start_unit（", "unit_asked 问的单位", "practice_amount", "数值目标题"]) assert.equal(guidance.includes(gone), false, gone);
  assert.ok(!/滑块|slider|拖|按钮/u.test(guidance), "the guidance names no control");
  // Tracked, not capped (owner, 2026-11-24).
  assert.equal(Buffer.byteLength(guidance), 3251);
});

test("the schemas: a request not offering the card has nothing of it; one offering it, the question, the card's moves and its practice", () => {
  const capture = `
    const api = await import(${here("../lesson-plan.js")});
    const outline = { version: "0.1", title: "t", goals: ["g"], numbers: [],
      course_visuals: [
        { capability: "place_value_times_ten", create_section: 1, use_sections: [1, 2], relation: "primary", reusable_item: 1 },
        { capability: "place_value_times_ten", create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 },
      ],
      sections: [1, 2].map(() => ({ purpose: "p", allowed_capabilities: ["place_value_times_ten"], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "place_value_times_ten" }] })),
      close: { summary: "s", focus: [{ source: "reusable", section: 1, item: 1 }] } };
    const offered = OFFERED;
    const bootstrap = JSON.stringify(offered ? api.buildLessonPlanBootstrapJsonSchema(1, offered) : api.buildLessonPlanBootstrapJsonSchema(1));
    let section2;
    try { section2 = api.buildLessonPlanSectionDraftJsonSchema(outline, 2, []); } catch (error) { section2 = { error: error.message }; }
    console.log(JSON.stringify({ bootstrap, section2 }));
  `;
  const without = JSON.stringify(api.LESSON_PLAN_CAPABILITY_NAMES.filter((name) => name !== "place_value_times_ten"));
  const off = withTrial(capture.replace("OFFERED", without).replace(/const outline[\s\S]*?close: \{[^}]*\} \};/u, "const outline = undefined;").replace(/let section2;[\s\S]*?\}\n/u, "const section2 = null;\n"));
  for (const name of ["times_ten", "card_practice", "counted_in"]) assert.equal(off.bootstrap.includes(name), false, name);
  const on = withTrial(capture.replace("OFFERED", "undefined"));
  for (const name of ['"times_ten_question"', '"times_ten_moves"', '"times_ten_practice"', '"next_unit"', '"thousandths"']) assert.ok(on.bootstrap.includes(name), name);
  // A later section names only the cards of the kind planned up to it; the practice only the lesson's first card.
  const moment = on.section2.properties.moments.items.properties;
  assert.deepEqual(moment.times_ten_moves.items.properties.course_visual, { enum: [1, 2] });
  assert.deepEqual(on.section2.properties.times_ten_practice.properties.course_visual, { enum: [1] });
  assert.deepEqual(on.section2.properties.course_visual_creates.properties.visual_2.properties.content.required, ["parameters"]);
  assert.deepEqual(on.section2.properties.course_visual_creates.properties.visual_2.properties.content.properties.parameters.required, ["times_ten_question"]);
});

// ---------------------------------------------------------------------------------------------------------------------
// 3. Mixed trials: the other cards keep their own numbers and moves with the times-ten card offered.

test("mixed trials: make ten, the trade card and the compare card still move with the times-ten card offered; a target on another card is left out", () => {
  const result = generate(`
    const out = {};
    for (const [name, plan] of [
      ["make_ten", sp.makeTenPlan({ numbers: [8, 6], practice: [7, 5] })],
      ["trade", sp.placeValueTradePlan({ operation: "add", numbers: [3486, 2795], practice: [1578, 2645] })],
      ["compare", sp.comparePlan({ numbers: ["4530", "4503"], practice: ["6281", "6218"] })],
    ]) {
      const log = await run(plan, { request: "8 + 6" });
      out[name] = { error: log.error, rejected: log.rejected, moved: log.moved.length, tasks: log.tasks.length };
    }
    // A make-ten lesson whose bootstrap names its card in times_ten_moves: left out and recorded; its own move plays.
    const made = sp.makeTenPlan({ numbers: [8, 6], practice: [7, 5] });
    out.named = await run(made, { request: "8 + 6", reply: (request, draft) => {
      if (request.label === "lesson-plan-bootstrap") draft.moments[0].times_ten_moves = [{ course_visual: 1, counted_in: "unit_asked" }];
      return draft;
    } });
    console.log(JSON.stringify(out));
  `);
  for (const name of ["make_ten", "trade", "compare"]) {
    assert.equal(result[name].error, undefined, `${name}: ${result[name].error}`);
    assert.deepEqual(result[name].rejected, [], name);
    assert.ok(result[name].moved > 0, `${name}: the card moves`);
    assert.ok(result[name].tasks > 0, `${name}: its practice`);
  }
  assert.equal(result.named.error, undefined, result.named.error);
  assert.ok(result.named.adjustments.some(([kind, section, , reason]) => kind === "plot_view_adjusted" && section === 1 && reason === "card_move_left_out"), JSON.stringify(result.named.adjustments));
  assert.ok(result.named.moved.length > 0);
});

// ---------------------------------------------------------------------------------------------------------------------
// 4. The stated question: every served case, drawn as stated.

test("every development case, stated in the form, compiles as stated and passes the judge, in English and in Chinese", () => {
  const served = CASES.filter((item) => !item.expect.forbid);
  assert.equal(served.length, 15);
  const entries = served.flatMap((item) => ["en-US", "zh-CN"].map((language) => [`${item.id} ${language}`, { question: FORMS[item.id][0], practice: FORMS[item.id][1] }, language, item]));
  const result = withTrial(compileScript(entries));
  for (const [id, options, language, item] of entries) {
    assert.ok(!result[id].error, `${id}: ${result[id].message}`);
    assert.deepEqual(result[id].verdict.checks.filter((check) => !check.pass), [], id);
    assert.deepEqual(result[id].verdict.notes.filter((note) => !note.pass), [], id);
    assert.deepEqual(result[id].adjustments, [], id);
    const write = result[id].lesson.steps[0].beats[0].actions[0];
    assert.equal(write.kind, "place_value_times_ten", id);
    // The card shows the question as stated: PF-04 puts thirty tens together into hundreds (review 2 drew the
    // reverse); PF-09 compares 300 and 30 (review 2 drew a count); PF-14 compares 3 and 0.3.
    assert.equal(write.content.question, item.expect.ask, id);
    if (item.expect.ask === "count") assert.equal(write.content.toward, Number(item.expect.target) > Number(item.expect.start) ? "left" : "right", id);
    assert.equal(write.content.language, language === "zh-CN" ? "zh-CN" : undefined, id);
    const variables = result[id].lesson.lesson.variables;
    assert.deepEqual(variables.filter((variable) => /^number_\d+$/u.test(variable.as) || variable.control), [], id);
    assert.equal(variables.length, write.content.apart === 2 ? 5 : 4, id);
    assert.ok(options.practice, id);
  }
});

test("the card shows the question as stated, never another reading of its numbers: a property over the form", () => {
  // Every stated question over the card's places and a spread of amounts: either the card draws exactly the stated
  // question, direction and places apart, or the compile names the card's limit (never another question).
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { timesTenPlan } = await import(${here("./sample-plans.mjs")});
    const places = ["millions", "hundred_thousands", "ten_thousands", "thousands", "hundreds", "tens", "ones", "tenths", "hundredths", "thousandths"];
    const place = (name) => 6 - places.indexOf(name);
    const out = { drawn: 0, limits: 0, wrong: [] };
    for (const kind of ["count", "times"]) for (const unit of places) for (const asked_unit of places) for (const amount of [1, 2, 9, 10, 30, 90, 100, 500, 900, 35]) {
      const stated = { kind, amount, unit, asked_unit };
      try {
        const compiled = api.compileAndValidateLessonPlan(timesTenPlan({ question: stated, moves: [] }), { language: "en-US" });
        const content = compiled.lesson.steps[0].beats[0].actions[0].content;
        const toward = kind === "times" ? "right" : place(asked_unit) < place(unit) ? "right" : "left";
        const apart = kind === "times" ? 1 : Math.abs(place(unit) - place(asked_unit));
        // A times pair stated either way round is the same pair, drawn larger first (review of #206).
        const amountValue = amount * 10 ** ((kind === "times" ? Math.max(place(unit), place(asked_unit)) : place(unit)) + 3);
        if (content.question !== kind || content.toward !== toward || content.apart !== apart || content.amount !== amountValue) out.wrong.push([stated, content.question, content.toward, content.apart, content.amount]);
        else out.drawn += 1;
      } catch (error) {
        if (error.code === "LESSON_PLAN_CARD_LIMIT" && error.capability === "place_value_times_ten") out.limits += 1;
        else out.wrong.push([stated, error.code, error.message.slice(0, 120)]);
      }
    }
    console.log(JSON.stringify(out));
  `);
  assert.deepEqual(result.wrong, []);
  assert.equal(result.drawn + result.limits, 2 * 10 * 10 * 10);
  assert.ok(result.drawn >= 150, `${result.drawn} drawn`);
});

test("a question the card cannot show names its limit and the card, in the question's own words; none reaches OLL", () => {
  const result = withTrial(compileScript([
    ["same unit", { question: question("count", 3, "tens", "tens") }, "en-US"],
    ["three apart", { question: question("count", 3, "thousands", "ones") }, "en-US"],
    ["not one digit", { question: question("count", 35, "tenths", "hundredths") }, "en-US"],
    ["breaking too many", { question: question("count", 30, "tens", "ones") }, "en-US"],
    ["putting together, not whole", { question: question("count", 3, "tens", "hundreds") }, "en-US"],
    ["putting together too many", { question: question("count", 100, "tenths", "ones") }, "en-US"],
    ["out of the chart", { question: question("count", 100, "hundred_thousands", "millions") }, "en-US"],
    ["times not neighbours", { question: question("times", 7, "hundreds", "ones") }, "en-US"],
    ["times digit 1", { question: question("times", 1, "hundreds", "tens") }, "en-US"],
    ["unstated", { question: undefined }, "en-US"],
  ]));
  const expected = {
    "same unit": /3 tens asked in tens is the same unit/u,
    "three apart": /thousands and ones are 3 places apart/u,
    "not one digit": /35 tenths is not one digit in one place/u,
    "breaking too many": /30 tens broken into ones: the card breaks 1 to 9 disks/u,
    "putting together, not whole": /3 tens is not a whole number of hundreds/u,
    "putting together too many": /100 tenths make 10 ones: the card puts together 1 to 9/u,
    "out of the chart": /100 hundred thousands is not one digit in one place of the card's chart/u,
    "times not neighbours": /a times question compares neighbouring places: hundreds and the place next to it \(not ones\)/u,
    unstated: /the times-ten card states its question in times_ten_question/u,
  };
  // A times pair whose digit is 1 (100 and 10) is drawn since the OLL pin includes OLL #132 (math 0.12.1).
  assert.equal(result["times digit 1"].error, undefined, "times digit 1 is drawn");
  for (const [id, pattern] of Object.entries(expected)) {
    assert.deepEqual([result[id].error, result[id].capability], ["LESSON_PLAN_CARD_LIMIT", "place_value_times_ten"], id);
    assert.match(result[id].message, /the times-ten card cannot show this question: /u, id);
    assert.match(result[id].message, pattern, id);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 5. The demonstration: targets on the card.

test("the demonstration is targets on the card: the next unit, the unit asked, the start again; a target reached plays nothing", () => {
  const result = withTrial(compileScript([
    ["straight", { question: TENTHS }, "en-US"],
    ["one by one", { question: TENTHS, moves: ["next_unit", "next_unit"] }, "zh-CN"],
    ["partway", { question: TENTHS, moves: ["next_unit"] }, "en-US"],
    ["reached", { question: TENTHS, moves: ["unit_asked", "next_unit"] }, "en-US"],
    ["again", { question: TENTHS, moves: ["unit_asked", "start_unit", "unit_asked"] }, "en-US"],
    ["times", { question: question("times", 7, "hundreds", "tens"), moves: ["next_unit"] }, "en-US"],
    ["together", { question: question("count", 500, "thousandths", "tenths"), moves: ["next_unit", "unit_asked"] }, "en-US"],
    ["still", { question: TENTHS, moves: [] }, "en-US"],
  ]));
  const played = (id) => result[id].lesson.steps[0].beats.map((beat) => [beat.start?.variables?.map(short) ?? null, beat.actions.map((action) => (action.do === "animate" ? [short(action.variable), action.value] : action.do))]);
  for (const id of Object.keys(result)) assert.ok(!result[id].error, `${id}: ${result[id].message}`);
  assert.deepEqual(played("straight").slice(1), [[null, [["counted_in", 10], ["counted_in", 1]]]]);
  assert.deepEqual(played("one by one").slice(1), [[null, [["counted_in", 10]]], [null, [["counted_in", 1]]]]);
  assert.deepEqual(played("partway").slice(1), [[null, [["counted_in", 10]]]]);
  assert.deepEqual(played("reached").slice(1), [[null, [["counted_in", 10], ["counted_in", 1]]], [null, ["focus"]]]);
  assert.ok(result.reached.view.some((each) => each.reason === "card_target_reached"), JSON.stringify(result.reached.view));
  // Start again: the replay lays the card fresh (its own variables only), then it plays to the unit asked once more.
  assert.deepEqual(played("again").slice(1), [
    [null, [["counted_in", 10], ["counted_in", 1]]],
    [["counted_in", "moved_once", "moved_twice"], ["focus"]],
    [null, [["counted_in", 10], ["counted_in", 1]]],
  ]);
  assert.deepEqual(played("times").slice(1), [[null, [["counted_in", 70000]]]]);
  assert.deepEqual(played("together").slice(1), [[null, [["counted_in", 10]]], [null, [["counted_in", 100]]]]);
  assert.deepEqual(played("still").length, 1);
});

test("a target in the card's own moment plays no earlier than the card is written; a target before its card is left out", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { timesTenPlan } = await import(${here("./sample-plans.mjs")});
    const same = timesTenPlan({ question: ${JSON.stringify(TENTHS)}, moves: [] });
    same.sections[0].moments[0].actions[0].timing = "after_speech";
    same.sections[0].moments[0].actions.push({ action: "card_move", card: { section: 1, item: 1 }, to: "unit_asked", timing: "before_speech" });
    // The card drawn in moment 2; moment 1 names it first.
    const before = timesTenPlan({ question: ${JSON.stringify(TENTHS)}, moves: [] });
    const create = before.sections[0].moments[0].actions[0];
    before.sections[0].moments = [{ narration: "First.", actions: [{ action: "card_move", card: { section: 1, item: 1 }, to: "unit_asked" }] }, { narration: "The card.", actions: [create] }];
    const out = {};
    for (const [name, plan] of [["same", same], ["before", before]]) {
      try {
        const compiled = api.compileAndValidateLessonPlan(plan, { language: "en-US" });
        out[name] = { beats: compiled.lesson.steps[0].beats.map((beat) => beat.actions.map((action) => [action.do, action.when ?? null])), view: compiled.view_adjustments.map((each) => each.reason) };
      } catch (error) { out[name] = { error: error.message }; }
    }
    console.log(JSON.stringify(out));
  `);
  assert.equal(result.same.error, undefined, result.same.error);
  assert.deepEqual(result.same.beats[0].filter(([kind]) => kind === "animate").map(([, when]) => when), ["after_speech", "after_speech"]);
  assert.equal(result.before.error, undefined, result.before.error);
  assert.deepEqual(result.before.beats[0], [["expression", "after_speech"]]);
  assert.ok(result.before.view.includes("card_move_left_out"));
});

// ---------------------------------------------------------------------------------------------------------------------
// 6–7. The practice: optional; of the card's own kind; a practice the card cannot set goes alone.

test("a practice field the plan cannot take (an amount as text, not whole, or missing; no unit) leaves that task out, recorded; never a repair (review of #216)", () => {
  const result = generate(`
    const out = {};
    for (const [name, change] of [["text", (entry) => { entry.amount = "3"; }], ["fraction", (entry) => { entry.amount = 2.5; }], ["missing", (entry) => { delete entry.amount; }], ["no unit", (entry) => { delete entry.unit; }]]) {
      const plan = sp.timesTenPlan({ question: ${JSON.stringify(TENTHS)}, practice: { amount: 5, unit: "ones" } });
      out[name] = await run(plan, { reply: (request, draft) => { for (const entry of [].concat(draft.times_ten_practice ?? [])) change(entry); return draft; } });
    }
    console.log(JSON.stringify(out));
  `);
  for (const name of ["text", "fraction", "missing", "no unit"]) {
    const each = result[name];
    assert.equal(each.error, undefined, `${name}: ${each.error}`);
    assert.deepEqual([each.requests, each.rejected, each.tasks], [["lesson-plan-bootstrap", "lesson-plan-section2"], [], []], name);
    assert.deepEqual(each.adjustments.filter(([kind]) => kind === "card_practice_removed"), [["card_practice_removed", 1, null, "field_malformed"]], name);
    assert.equal(each.cards.length, 1, `${name}: the card stays`);
  }
});

test("the paid run on d1e16fd: praise that states the practice's count ends the practice, on its answer row; the task stays", () => {
  // 9 of 22 times-ten practices were lost to praise such as this run's, shown on the tap just before the row asked for it.
  const seven = question("count", 7, "tenths", "hundredths");
  const result = withTrial(compileScript([
    ["run", { question: seven, practice: { amount: 5, unit: "tenths" }, praise: "Great job! 5 tenths is equal to 50 hundredths" }, "en-US"],
    ["zh", { question: seven, practice: { amount: 5, unit: "tenths" }, praise: "真棒！5个十分之一就是50个百分之一。" }, "zh-CN"],
    // The goal and hints still may not write it: the learner reads them before finding it.
    ["goal", { question: seven, practice: { amount: 5, unit: "tenths" }, prompt: "After class: 5 tenths is 50 hundredths." }, "en-US"],
  ]));
  for (const id of ["run", "zh"]) {
    assert.ok(!result[id].error, `${id}: ${result[id].message}`);
    assert.deepEqual(result[id].adjustments, [], id);
    const tasks = result[id].lesson.lesson.tasks;
    assert.deepEqual(tasks.map((task) => [task.completion.kind, task.success_message ?? null]),
      [["card_fact", null], ["numeric_row", id === "run" ? "Great job! 5 tenths is equal to 50 hundredths" : "真棒！5个十分之一就是50个百分之一。"]], id);
  }
  assert.deepEqual(result.goal.lesson.lesson.tasks ?? [], []);
  assert.deepEqual(result.goal.adjustments.map((each) => each.reason), ["practice_answer_in_words"]);
});

test("practice is optional: a lesson with none keeps the card, with no task", () => {
  const result = withTrial(compileScript([["none", { question: TENTHS }, "en-US"]]));
  assert.ok(!result.none.error, result.none.message);
  assert.deepEqual(result.none.lesson.lesson.tasks ?? [], []);
  assert.equal(result.none.lesson.steps[0].beats[0].actions[0].kind, "place_value_times_ten");
});

test("the practice is an amount of the card's own kind, its unit asked the program's; one the card cannot set drops that task alone", () => {
  const result = withTrial(compileScript([
    ["count", { question: TENTHS, practice: { amount: 5, unit: "ones" } }, "en-US"],
    ["times", { question: question("times", 7, "hundreds", "tens"), practice: { amount: 4, unit: "thousands" } }, "zh-CN"],
    ["together", { question: question("count", 40, "hundredths", "tenths"), practice: { amount: 70, unit: "hundredths" } }, "en-US"],
    ["the card's own", { question: TENTHS, practice: { amount: 3, unit: "tenths" } }, "en-US"],
    ["off the chart", { question: TENTHS, practice: { amount: 5, unit: "hundredths" } }, "en-US"],
    ["beyond the card", { question: TENTHS, practice: { amount: 35, unit: "ones" } }, "en-US"],
    ["not whole", { question: question("count", 40, "hundredths", "tenths"), practice: { amount: 7, unit: "hundredths" } }, "en-US"],
    ["words", { question: TENTHS, practice: { amount: 5, unit: "ones" }, prompt: "After class: 5 ones are 500 hundredths. Show it." }, "en-US"],
  ]));
  const start = (id) => Object.fromEntries(Object.entries(result[id].lesson.lesson.tasks[0].start.values).map(([name, value]) => [short(name), value]));
  for (const id of Object.keys(result)) assert.ok(!result[id].error, `${id}: ${result[id].message}`);
  assert.deepEqual(start("count"), { amount: 5000, target: 10, counted_in: 1000, moved_once: 0, moved_twice: 0 });
  assert.deepEqual(result.count.lesson.lesson.tasks.map((task) => task.completion.kind), ["card_fact", "numeric_row"]);
  assert.deepEqual(start("times"), { amount: 4000000, target: 400000, counted_in: 1000000, moved_once: 0 });
  assert.deepEqual(start("together"), { amount: 700, target: 100, counted_in: 10, moved_once: 0 });
  for (const [id, pattern] of [
    ["the card's own", /the practice is the card's own question/u],
    ["off the chart", /5 hundredths has no unit two places right on the card's chart/u],
    ["beyond the card", /35 ones is not one digit in one place/u],
    ["not whole", /7 hundredths is not a whole number of tenths/u],
    ["words", /the task's words write the count/u],
  ]) {
    assert.deepEqual(result[id].lesson.lesson.tasks ?? [], [], id);
    assert.equal(result[id].adjustments.length, 1, id);
    assert.equal(result[id].adjustments[0].kind, "activity_removed", id);
    assert.match(result[id].adjustments[0].detail, pattern, id);
    assert.equal(result[id].lesson.steps[0].beats[0].actions[0].kind, "place_value_times_ten", `${id}: the card stays`);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 8. A question the card cannot show takes the card out at once: section 1 in place, a later section written again.

test("a question beyond the card in section 1: the card goes in place, the outline kept, and section 1 is written once more", () => {
  const result = generate(`
    const out = {};
    for (const [name, stated] of [["beyond", ${JSON.stringify(question("count", 35, "tenths", "hundredths"))}], ["unstated", undefined]]) {
      const plan = sp.timesTenPlan({ question: stated, practice: { amount: 5, unit: "ones" } });
      // Written again without the card, section 1 fills the note slot it is given.
      out[name] = await run(plan, { reply: (request, draft) => (request.label === "lesson-plan-section" && request.section === 1 && JSON.parse(request.prompt).removed_picture
        ? { moments: [{ narration: "Three tenths.", delivery: "neutral" }], reusable_board_creates: { item_1: { moment: 1, content: { title: "Tenths", items: ["0.3"] } } } }
        : draft) });
    }
    console.log(JSON.stringify(out));
  `);
  for (const name of ["beyond", "unstated"]) {
    const each = result[name];
    assert.equal(each.error, undefined, `${name}: ${each.error}`);
    // One call more, never a request to write the question again, never an outline rewrite.
    assert.deepEqual(each.requests, ["lesson-plan-bootstrap", "lesson-plan-section1", "lesson-plan-section2"], name);
    assert.deepEqual(each.adjustments.filter(([kind]) => kind === "visual_removed"), [["visual_removed", 1, "place_value_times_ten", "card_cannot_show_question"]], name);
    assert.deepEqual(each.rejected.map(([label, code]) => [label, code]), [["lesson-plan-section1", "LESSON_PLAN_CARD_LIMIT"]], name);
    assert.deepEqual(each.cards, [], name);
    const rewritten = JSON.parse(each.prompts[each.requests.indexOf("lesson-plan-section1")]);
    assert.match(rewritten.removed_picture, /count_in_another_unit/u, name);
    assert.equal(rewritten.previous_validation_error, undefined, name);
  }
});

test("a lesson whose only course visual is the card: section 1 is given a note slot and written once more, never lost", () => {
  const result = generate(`
    const plan = sp.timesTenPlan({ question: ${JSON.stringify(question("times", 7, "hundreds", "ones"))} });
    plan.sections = [plan.sections[0]];
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    console.log(JSON.stringify(await run(plan, { reply: (request, draft) => (request.label === "lesson-plan-section" && request.section === 1 && JSON.parse(request.prompt).removed_picture
      ? { moments: [{ narration: "700 is 70 tens.", delivery: "neutral" }], reusable_board_creates: { item_1: { moment: 1, content: { title: "700", items: ["70 tens"] } } } }
      : draft) })));
  `);
  assert.equal(result.error, undefined, result.error);
  // (A one-section lesson then asks for its typed practice questions, as any lesson without a later section does.)
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section1", "lesson-plan-section1-practice"], JSON.stringify(result.rejected));
  assert.deepEqual(result.adjustments.filter(([kind]) => kind === "visual_removed" || kind === "reusable_item_added"), [
    ["visual_removed", 1, "place_value_times_ten", "card_cannot_show_question"],
    ["reusable_item_added", 1, null, "section_lost_its_only_item"],
  ]);
  assert.deepEqual(result.cards, []);
});

test("a second card beyond the card in a later section: that section is written once more without it", () => {
  const result = generate(`
    const plan = sp.timesTenPlan({ question: ${JSON.stringify(TENTHS)} });
    plan.sections[1] = { purpose: "Another example", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "place_value_times_ten" }], moments: [
      { narration: "Another example.", actions: [{ action: "create", kind: "visual", role: "main_visual", content: { capability: "place_value_times_ten", parameters: { times_ten_question: ${JSON.stringify(question("count", 3, "tens", "tens"))} } }, placement: { relation: "new_region" }, reusable_item: 1 }] },
    ] };
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    console.log(JSON.stringify(await run(plan, { reply: (request, draft) => {
      if (request.section === 2 && JSON.parse(request.prompt).removed_picture) return { moments: [{ narration: "Back to the first card.", delivery: "neutral", times_ten_moves: [{ course_visual: 1, counted_in: "start_unit" }] }] };
      return draft;
    } })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section2", "lesson-plan-section2"]);
  assert.deepEqual(result.adjustments.filter(([kind]) => kind === "visual_removed"), [["visual_removed", 2, "place_value_times_ten", "card_cannot_show_question"]]);
  assert.deepEqual(result.cards.length, 1);
  assert.deepEqual(result.changed, []);
});

// ---------------------------------------------------------------------------------------------------------------------
// 9–11. The facts a later section reads, the stubbed run end to end, and the budget.

test("section facts: the card in its own terms, at the step the earlier sections compiled to", () => {
  const facts = api.SECTION_FACTS.place_value_times_ten;
  assert.deepEqual(facts({ section: 1, mode: "create", numbers: [], state: new Map() }), {});
  const established = { capability: "place_value_times_ten", parameters: { times_ten_question: TENTHS } };
  const half = facts({ section: 2, mode: "reuse", established, numbers: [], state: new Map(), language: "en-US", card: { step: 1, practice: { amount: 5, unit: "ones" } } }).facts;
  assert.deepEqual(half, {
    question: TENTHS, answer: { count: 300 },
    counted_in_path: [0.1, 0.01, 0.001], counted_in_now: 0.01,
    chart_now: [
      { column: "Tenths", disks: 0, rows_of_ten: 0, squares: 0 },
      { column: "Hundredths", disks: 0, rows_of_ten: 3, squares: 0 },
      { column: "Thousandths", disks: 0, rows_of_ten: 0, squares: 0 },
    ],
    next: [{ target: "next_unit", counted_in: 0.001, does: "Break every hundredth into ten thousandths." }],
    after_class_practice: { amount: 5, unit: "ones" },
  });
  const start = facts({ section: 2, mode: "reuse", established, numbers: [], state: new Map(), language: "zh-CN", card: { step: 0 } }).facts;
  assert.deepEqual([start.counted_in_now, start.next.map((each) => each.target), start.next[0].does], [0.1, ["next_unit", "unit_asked"], "把每个十分之一拆成十个百分之一。"]);
  const times = facts({ section: 3, mode: "reuse", established: { capability: "place_value_times_ten", parameters: { times_ten_question: question("times", 7, "hundreds", "tens") } }, numbers: [], state: new Map(), language: "en-US", card: { step: 1 } }).facts;
  assert.deepEqual([times.answer, times.counted_in_path, times.reached_target, "next" in times], [{ renamed: 70, times: 10 }, [100, 70], true, false]);
  // A question the card cannot show: no facts.
  assert.deepEqual(facts({ section: 2, mode: "reuse", established: { capability: "place_value_times_ten", parameters: { times_ten_question: question("count", 35, "tenths", "ones") } }, numbers: [], state: new Map() }), {});
});

test("a stubbed generation run: no outline numbers, the card counted to thousandths by targets, the practice and its row; section 2 told where it stands", () => {
  const result = generate(`
    const plan = sp.timesTenPlan({ question: ${JSON.stringify(question("count", 2, "tenths", "thousandths"))}, practice: { amount: 5, unit: "ones" }, moves: ["next_unit", "unit_asked"] });
    console.log(JSON.stringify(await run(plan, { request: "2个十分之一等于几个千分之一？女儿说是20个。" })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"]);
  assert.deepEqual([result.rejected, result.adjustments, result.changed], [[], [], []]);
  assert.deepEqual(result.moved.map(([, variable, value]) => [short(variable), value]), [["counted_in", 10], ["counted_in", 1]]);
  assert.deepEqual([result.cards[0].content.amount, result.cards[0].content.target, result.cards[0].content.counted_in], [200, 1, 100]);
  assert.deepEqual(result.tasks.map(([kind]) => kind), ["card_fact", "numeric_row"]);
  const told = JSON.parse(result.prompts[1]);
  const card = told.visuals_for_section.find((visual) => visual.capability === "place_value_times_ten");
  assert.deepEqual([card.counted_in_now, card.reached_target, card.after_class_practice], [0.001, true, { amount: 5, unit: "ones" }]);
  assert.deepEqual(told.course_and_section.numbers ?? [], []);
  // Section 1's record says what the targets did, by course visual.
  assert.ok(JSON.stringify(told.course_and_section.previous_sections).includes('"card_moves":[{"course_visual":1,"target":"next_unit"}]'));
});

test("the budget: the first card plans five variables, a second card one", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const outline = { numbers: [], course_visuals: [
      { capability: "place_value_times_ten", create_section: 1, use_sections: [1], relation: "primary", reusable_item: 1 },
      { capability: "place_value_times_ten", create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 },
    ] };
    console.log(JSON.stringify({ fifteen: api.plannedSecondCardOverflow(outline, 15), sixteen: api.plannedSecondCardOverflow(outline, 16), planned: api.RECIPE_HOOKS.place_value_times_ten.planned_variables([]) }));
  `);
  assert.deepEqual([result.fifteen, result.sixteen.map(({ capability, section }) => [capability, section]), result.planned], [[], [["place_value_times_ten", 2]], 5]);
});

test("the fixed sample (used for request hashes with the trial on) compiles through the full OLL validation", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { samplePlan, makeSamplePlanModelCompatible } = await import(${here("./sample-plans.mjs")});
    const compiled = api.compileAndValidateLessonPlan(makeSamplePlanModelCompatible(samplePlan("place_value_times_ten")), { language: "en-US" });
    console.log(JSON.stringify({ kinds: compiled.lesson.lesson.tasks.map((task) => task.completion.kind), adjustments: compiled.program_adjustments }));
  `);
  assert.deepEqual(result, { kinds: ["card_fact", "numeric_row"], adjustments: [] });
});

// ---------------------------------------------------------------------------------------------------------------------
// Review of the design (advisor): the old habits of the positional card, two planned cards, and a practice grid.

test("old habits in a bootstrap that states the question: numbers on the create, an animation, a number task, a replay of a number; each left out and recorded, no call more", () => {
  const result = generate(`
    const habits = {
      numbers: (draft) => { draft.moments[0].visual_creates[0].content.numbers = [1, 2, 3, 4, 5]; },
      animations: (draft) => { draft.moments[1].animations = [{ number: 5, end_value: 0.001, timing: "during_speech" }]; },
      number_activities: (draft) => { draft.number_activities = [{ prompt: "Try 5 ones.", hints: ["h"], number: 5, value_mantissa: 1, value_scale: 2 }]; },
      restart_numbers: (draft) => { draft.moments[1].restart_numbers = [5]; },
      // #205's card practice on this card, which carries its own (times_ten_practice).
      card_activities: (draft) => { draft.card_activities = [{ course_visual: 1, goal: "After class: count 5 ones on the card.", hints: ["Count the column."] }]; },
    };
    const out = {};
    for (const [name, habit] of Object.entries(habits)) for (const declared of [0, 5]) {
      const plan = sp.timesTenPlan({ question: ${JSON.stringify(TENTHS)}, practice: { amount: 5, unit: "ones" }, moves: ["next_unit", "unit_asked"] });
      // The outline declares the old five numbers, or none.
      if (declared) plan.numbers = [0.3, 0.001, 5, 0.01, 0.1].map((initial, index) => ({ initial, min: 0, max: 1, label: "old " + (index + 1) }));
      const log = await run(plan, { bootstrapHabit: habit });
      out[name + "@" + declared] = log;
    }
    console.log(JSON.stringify(out));
  `);
  for (const [name, log] of Object.entries(result)) {
    assert.equal(log.error, undefined, `${name}: ${log.error}`);
    assert.deepEqual(log.rejected, [], name);
    assert.deepEqual(log.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"], name);
    assert.equal(log.cards.length, 1, name);
    assert.deepEqual(log.moved.map(([, variable, value]) => [short(variable), value]), [["counted_in", 10], ["counted_in", 1]], name);
    assert.deepEqual(log.tasks.map(([kind]) => kind), ["card_fact", "numeric_row"], name);
  }
  // The five old numbers the outline declares are used by nothing: one record for the lesson, whatever the habit.
  for (const name of Object.keys(result)) {
    assert.equal(result[name].adjustments.filter(([, , , reason]) => reason === "planned_number_unused").length, name.endsWith("@5") ? 1 : 0, name);
  }
  const reasons = (name) => result[name].adjustments.map(([, , , reason]) => reason).filter((reason) => reason !== "planned_number_unused");
  assert.deepEqual([reasons("numbers@0"), reasons("numbers@5")], [["card_numbers_not_read"], ["card_numbers_not_read"]]);
  assert.deepEqual([reasons("animations@0"), reasons("animations@5")], [["number_not_bound_to_any_executable_visual"], ["number_not_bound_to_any_executable_visual"]]);
  assert.deepEqual([reasons("number_activities@0"), reasons("number_activities@5")], [["activity_number_not_declared"], ["activity_depends_on_number_without_an_executable_visual"]]);
  // A replay of a declared number that no picture binds replays nothing (as before); one the outline does not declare is recorded.
  assert.deepEqual([reasons("restart_numbers@0"), reasons("restart_numbers@5")], [["restart_number_not_declared"], []]);
  assert.deepEqual([reasons("card_activities@0"), reasons("card_activities@5")], [["not_a_practice_card"], ["not_a_practice_card"]]);
});

test("two planned cards, the first beyond the card: the first goes in place and the second, stating its own question, stays as the lesson's card", () => {
  const result = generate(`
    const plan = sp.timesTenPlan({ question: ${JSON.stringify(question("count", 35, "tenths", "hundredths"))} });
    plan.sections[1] = { purpose: "Another example", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "place_value_times_ten" }], moments: [
      { narration: "Another example.", actions: [{ action: "create", kind: "visual", role: "main_visual", content: { capability: "place_value_times_ten", parameters: { times_ten_question: ${JSON.stringify(question("times", 7, "hundreds", "tens"))} } }, placement: { relation: "new_region" }, reusable_item: 1 }] },
      { narration: "Watch.", actions: [{ action: "card_move", card: { section: 2, item: 1 }, to: "unit_asked", timing: "during_speech" }] },
    ] };
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 2, item: 1 }] };
    console.log(JSON.stringify(await run(plan, { primarySecond: true, reply: (request, draft) => {
      if (request.label !== "lesson-plan-section") return draft;
      const prompt = JSON.parse(request.prompt);
      if (request.section === 1 && prompt.removed_picture) return { moments: [{ narration: "Tenths.", delivery: "neutral" }], reusable_board_creates: { item_1: { moment: 1, content: { title: "Tenths", items: ["0.35"] } } } };
      // The second card is now the outline's first course visual: section 2 names it as its request does.
      if (request.section === 2 && draft.course_visual_creates?.visual_2) {
        draft.course_visual_creates = { visual_1: draft.course_visual_creates.visual_2 };
        for (const moment of draft.moments) for (const move of moment.times_ten_moves ?? []) move.course_visual = 1;
      }
      return draft;
    } })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section1", "lesson-plan-section2"]);
  assert.deepEqual(result.adjustments.filter(([kind]) => kind === "visual_removed"), [["visual_removed", 1, "place_value_times_ten", "card_cannot_show_question"]]);
  assert.deepEqual(result.cards.map((card) => [card.step, card.content.question]), [[2, "times"]]);
  // Now the lesson's first card, it binds its five variables (four: one place apart) and plays to its end.
  assert.equal(result.variables.length, 4);
  assert.deepEqual(result.changed, []);
});

test("a practice over a grid of amounts and units on several cards: never a thrown compile; a task, or a recorded drop", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { timesTenPlan } = await import(${here("./sample-plans.mjs")});
    const places = ["millions", "hundred_thousands", "ten_thousands", "thousands", "hundreds", "tens", "ones", "tenths", "hundredths", "thousandths"];
    const cards = [${JSON.stringify(TENTHS)}, ${JSON.stringify(question("count", 30, "tens", "hundreds"))}, ${JSON.stringify(question("count", 500, "thousandths", "tenths"))}, ${JSON.stringify(question("times", 7, "hundreds", "tens"))}, ${JSON.stringify(question("count", 6, "thousands", "hundreds"))}];
    const out = { tasks: 0, drops: 0, thrown: [] };
    for (const stated of cards) for (const unit of places) for (const amount of [1, 3, 9, 10, 40, 100, 500, 35, 12]) {
      try {
        const compiled = api.compileAndValidateLessonPlan(timesTenPlan({ question: stated, practice: { amount, unit } }), { language: "en-US" });
        const tasks = compiled.lesson.lesson.tasks ?? [];
        if (tasks.length === 2) out.tasks += 1;
        else if (!tasks.length && compiled.program_adjustments.some((each) => each.kind === "activity_removed")) out.drops += 1;
        else out.thrown.push([stated, amount, unit, "neither a task nor a recorded drop"]);
      } catch (error) { out.thrown.push([stated, amount, unit, error.code, error.message.slice(0, 120)]); }
    }
    console.log(JSON.stringify(out));
  `);
  assert.deepEqual(result.thrown, []);
  assert.equal(result.tasks + result.drops, 5 * 10 * 9);
  assert.ok(result.tasks > 40, `${result.tasks} tasks`);
});

// ---------------------------------------------------------------------------------------------------------------------
// Review of #206, round 1: what a later section is told, a withdrawal across sections, a times pair stated smaller
// first, a target the clean-up leaves out, and #205's words for the card's own practice.

test("B1: a later section is told the card as it played, never as written: a target before its card, a replay and a target in one moment", () => {
  const result = generate(`
    const move = (to) => ({ action: "card_move", card: { section: 1, item: 1 }, to, timing: "during_speech" });
    const shapes = {
      as_written: () => {},
      // The target comes before the card is drawn: it is left out, so the card still shows its start.
      before_card: (plan) => { const first = plan.sections[0]; const create = first.moments[0]; create.actions[1].references[0].moment = 2; first.moments = [{ narration: "Let's count first.", actions: [move("unit_asked")] }, create]; },
      // A replay plays first in its moment, then the target: the card shows the next unit, never its start.
      forward_then_replay: (plan) => { plan.sections[0].moments[1].actions = [move("next_unit"), move("start_unit")]; },
      reached_then_replay: (plan) => { plan.sections[0].moments[1].actions = [move("unit_asked"), move("start_unit")]; },
    };
    const out = {};
    for (const [name, shape] of Object.entries(shapes)) {
      const plan = sp.timesTenPlan({ question: ${JSON.stringify(TENTHS)}, moves: ["unit_asked"] });
      shape(plan);
      let told, record;
      // Section 2 follows what it is told: the first target the facts offer, or unit_asked when told it is reached.
      const log = await run(plan, { reply: (request, draft) => {
        if (request.label !== "lesson-plan-section" || request.section !== 2) return draft;
        const prompt = JSON.parse(request.prompt);
        told = prompt.visuals_for_section.find((visual) => visual.capability === "place_value_times_ten");
        record = JSON.stringify(prompt.course_and_section.previous_sections);
        draft.moments.push({ narration: "Now.", delivery: "neutral", times_ten_moves: [{ course_visual: 1, counted_in: told.next?.[0]?.target ?? "unit_asked" }] });
        return draft;
      } });
      out[name] = { error: log.error, rejected: log.rejected, adjustments: log.adjustments, moved: log.moved, told, record };
    }
    console.log(JSON.stringify(out));
  `);
  const played = (name, step) => result[name].moved.filter(([at]) => at === step).map(([, , value]) => value);
  const movesIn = (name) => JSON.parse(result[name].record.match(/"card_moves":(\[[^\]]*\])/u)?.[1] ?? "[]").map((move) => move.target);
  for (const name of Object.keys(result)) {
    assert.equal(result[name].error, undefined, `${name}: ${result[name].error}`);
    assert.deepEqual(result[name].rejected, [], name);
  }
  // [section 1 plays, what section 2 is told (now, reached, next), section 1's record, section 2 plays]
  const expected = {
    as_written: [[10, 1], [0.001, true, []], ["unit_asked"], []],
    before_card: [[], [0.1, undefined, ["next_unit", "unit_asked"]], [], [10]],
    forward_then_replay: [[10], [0.01, undefined, ["next_unit"]], ["start_unit", "next_unit"], [1]],
    reached_then_replay: [[10, 1], [0.001, true, []], ["start_unit", "unit_asked"], []],
  };
  for (const [name, [first, told, record, second]] of Object.entries(expected)) {
    const card = result[name].told;
    assert.deepEqual(played(name, 1), first, `${name}: section 1 plays`);
    assert.deepEqual([card.counted_in_now, card.reached_target, (card.next ?? []).map((each) => each.target)], told, `${name}: section 2 is told`);
    assert.deepEqual(movesIn(name), record, `${name}: section 1's record`);
    // What section 2 is told is where its own target plays from.
    assert.deepEqual(played(name, 2), second, `${name}: section 2 plays`);
  }
  assert.ok(result.before_card.adjustments.some(([kind, section, , reason]) => kind === "plot_view_adjusted" && section === 1 && reason === "card_move_left_out"));
  assert.ok(result.as_written.adjustments.some(([kind, section, , reason]) => kind === "plot_view_adjusted" && section === 2 && reason === "card_target_reached"));
});

test("B1: the card's slot moved up by the clean-up (a diagram before it removed): section 2 is told where it played, by course visual", () => {
  const result = generate(`
    const plan = sp.timesTenPlan({ question: ${JSON.stringify(TENTHS)}, moves: ["next_unit"] });
    const first = plan.sections[0];
    // Section 1 draws a diagram (item 1) the clean-up removes (more steps than it draws), then the card (item 2).
    first.reusable_items.unshift({ kind: "board_item", board_kind: "visual", capability: "process_diagram" });
    for (const moment of first.moments) for (const action of moment.actions) {
      if (action.action === "create" && action.reusable_item === 1) action.reusable_item = 2;
      if (action.action === "card_move") action.card = { section: 1, item: 2 };
      for (const reference of action.references ?? []) if (reference.source === "local_board_item" && reference.moment === 1) reference.item += 1;
    }
    first.moments[0].actions.unshift({ action: "create", kind: "visual", role: "main_visual", content: { capability: "process_diagram", parameters: { title: "Too many", steps: Array.from({ length: 9 }, (_unused, index) => "step " + (index + 1)) } }, placement: { relation: "new_region" }, reusable_item: 1 });
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 2 }] };
    let told, record;
    const log = await run(plan, { primarySecond: true, reply: (request, draft) => {
      if (request.label !== "lesson-plan-section" || request.section !== 2) return draft;
      const prompt = JSON.parse(request.prompt);
      told = prompt.visuals_for_section.find((visual) => visual.capability === "place_value_times_ten");
      record = JSON.stringify(prompt.course_and_section.previous_sections);
      draft.moments.push({ narration: "Now.", delivery: "neutral", times_ten_moves: [{ course_visual: told.course_visual, counted_in: told.next?.[0]?.target ?? "unit_asked" }] });
      return draft;
    } });
    console.log(JSON.stringify({ ...log, told, record }));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual([result.requests, result.rejected], [["lesson-plan-bootstrap", "lesson-plan-section2"], []]);
  assert.deepEqual(result.adjustments, [["visual_removed", 1, "process_diagram", "step_count_out_of_range"]]);
  assert.deepEqual([result.told.course_visual, result.told.counted_in_now, result.told.next.map((each) => each.target)], [2, 0.01, ["next_unit"]]);
  assert.ok(result.record.includes('"card_moves":[{"course_visual":2,"target":"next_unit"}]'), result.record);
  assert.deepEqual(result.moved.map(([step, variable, value]) => [step, short(variable), value]), [[1, "counted_in", 10], [2, "counted_in", 1]]);
});

test("fold-in 1: a later card that cannot show its question goes, though an earlier picture was declared related to it; the lesson is kept", () => {
  const result = generate(`
    const diagram = sp.samplePlan("process_diagram");
    diagram.sections[0].moments[0].actions[0].content.parameters = { steps: ["look", "count", "check"] };
    const tt = sp.timesTenPlan({ question: ${JSON.stringify(question("count", 35, "tenths", "hundredths"))}, moves: ["unit_asked"] });
    const plan = structuredClone(diagram);
    const cardSection = structuredClone(tt.sections[0]);
    for (const moment of cardSection.moments) for (const action of moment.actions) if (action.action === "card_move") action.card = { section: 2, item: 1 };
    plan.sections = [diagram.sections[0], cardSection, { purpose: "Wrap", moments: [{ narration: "Done.", actions: [{ action: "create", kind: "note", role: "explanation", content: { title: "Recap", items: ["35 tenths"] }, placement: { relation: "new_region" } }] }] }];
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    console.log(JSON.stringify(await run(plan, {
      // The outline lists section 2's card first (primary) and declares section 1's diagram supporting it.
      outlineHabit: (outline, drafts) => {
        const [diagramVisual, card] = outline.course_visuals;
        outline.course_visuals = [{ ...card, relation: "primary" }, { ...diagramVisual, relation: "supporting", related_visual: 1 }];
        delete outline.course_visuals[0].related_visual;
        const rekey = (object, from, to) => { if (object?.[from]) { object[to] = object[from]; delete object[from]; } };
        rekey(drafts[0].course_visual_creates, "visual_1", "visual_2");
        rekey(drafts[1].course_visual_creates, "visual_2", "visual_1");
        for (const moment of drafts[1].moments) for (const move of moment.times_ten_moves ?? []) move.course_visual = 1;
      },
      // Written again without the card (its schema no longer offers one), section 2 teaches in words.
      reply: (request, draft) => (request.label === "lesson-plan-section" && request.section === 2 && JSON.parse(request.prompt).removed_picture
        ? { moments: [{ narration: "35 tenths are 350 hundredths.", delivery: "neutral" }] } : draft),
    })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section2", "lesson-plan-section2", "lesson-plan-section3"]);
  assert.deepEqual(result.rejected.map(([label, code]) => [label, code]), [["lesson-plan-section2", "LESSON_PLAN_CARD_LIMIT"]]);
  assert.deepEqual(result.adjustments.filter(([kind]) => kind === "visual_removed" || kind === "sections_removed"), [["visual_removed", 2, "place_value_times_ten", "card_cannot_show_question"]]);
  assert.deepEqual([result.sections, result.cards, result.changed], [3, [], []]);
});

test("fold-in 1: withdrawing a later card keeps every earlier picture: one related to it stays, unlinked, over a sweep of outlines", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const TT = "place_value_times_ten";
    const OTHERS = [TT, "place_value_chart", "process_diagram", "make_ten"];
    let seed = 7;
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const out = { valid: 0, kept: 0, lost: [], unlinked: 0, wrong: [] };
    for (let trial = 0; trial < 20000; trial += 1) {
      // Outlines as lowering builds them: each visual's reusable item and allowed capability from its course visual.
      const count = 2 + rnd(3);
      const sections = Array.from({ length: count }, () => ({ purpose: "p", allowed_capabilities: [], reusable_items: rnd(3) === 0 ? [{ kind: "board_item", board_kind: "note" }] : [] }));
      const n = 1 + rnd(4);
      const visuals = [];
      const cardAt = rnd(n);
      const cardSection = 2 + rnd(count - 1);
      for (let i = 0; i < n; i += 1) {
        const capability = i === cardAt ? TT : OTHERS[rnd(OTHERS.length)];
        const create = i === cardAt ? cardSection : 1 + rnd(count);
        const uses = [...new Set([create, ...Array.from({ length: rnd(count) }, () => create + rnd(count - create + 1))])].filter((use) => use <= count).sort();
        const relation = i === 0 ? "primary" : ["primary", "supporting", "comparison"][rnd(3)];
        const visual = { capability, create_section: create, use_sections: uses, relation };
        if (relation !== "primary") visual.related_visual = 1 + rnd(i);
        const section = sections[create - 1];
        if (!section.allowed_capabilities.includes(capability)) section.allowed_capabilities.push(capability);
        section.reusable_items.push({ kind: "board_item", board_kind: "visual", capability });
        visual.reusable_item = section.reusable_items.length;
        visuals.push(visual);
      }
      const focus = [...visuals].reverse().slice(0, 2).map((visual) => ({ source: "reusable", section: visual.create_section, item: visual.reusable_item }));
      const outline = { version: "0.1", title: "t", goals: ["g"], numbers: [], sections, course_visuals: visuals, close: { summary: "s", focus } };
      if (!sections[0].reusable_items.length) continue;
      try { api.validateLessonPlanOutline(outline, 0); } catch { continue; }
      out.valid += 1;
      const withdrawn = api.withdrawSectionVisual(outline, cardSection, TT, 0);
      if (!withdrawn) { out.lost.push(visuals); continue; }
      out.kept += 1;
      // Every picture an earlier section drew is still there, in order; one related to a picture that went is primary.
      const earlier = visuals.filter((visual) => visual.create_section < cardSection);
      const kept = withdrawn.course_visuals.filter((visual) => visual.create_section < cardSection);
      if (JSON.stringify(kept.map((visual) => [visual.capability, visual.create_section])) !== JSON.stringify(earlier.map((visual) => [visual.capability, visual.create_section]))) out.wrong.push(["earlier picture lost", visuals]);
      if (withdrawn.course_visuals.some((visual) => visual.capability === TT && visual.create_section === cardSection)) out.wrong.push(["card kept", visuals]);
      for (const visual of withdrawn.course_visuals) {
        if (visual.related_visual !== undefined && (visual.relation === "primary" || !withdrawn.course_visuals[visual.related_visual - 1])) out.wrong.push(["dangling relation", visuals]);
      }
      if (earlier.some((visual) => visual.related_visual !== undefined && visuals[visual.related_visual - 1].create_section >= cardSection && visuals[visual.related_visual - 1].capability === TT)) out.unlinked += 1;
    }
    console.log(JSON.stringify({ ...out, lost: out.lost.slice(0, 2), wrong: out.wrong.slice(0, 2) }));
  `);
  assert.deepEqual([result.lost, result.wrong], [[], []]);
  assert.equal(result.kept, result.valid);
  // The review's sweep found 17 such outlines lost; each is now kept with its earlier picture unlinked.
  assert.ok(result.unlinked >= 17, `${result.unlinked} unlinked`);
});

test("fold-in 2: a times pair stated smaller first is the same pair: drawn larger first, the stated order recorded, the judge passing", () => {
  const judged = (id) => CASES.find((item) => item.id === id);
  const result = withTrial(compileScript([
    ["PF-14 as served", { question: question("times", 3, "ones", "tenths") }, "en-US", judged("PF-14")],
    ["PF-14 smaller first", { question: question("times", 3, "tenths", "ones") }, "en-US", judged("PF-14")],
    ["PF-07 as served", { question: question("times", 7, "hundreds", "tens") }, "zh-CN", judged("PF-07")],
    ["PF-07 smaller first", { question: question("times", 7, "tens", "hundreds") }, "zh-CN", judged("PF-07")],
    ["smaller first, practice", { question: question("times", 3, "tenths", "ones"), practice: { amount: 6, unit: "hundredths" } }, "en-US"],
  ]));
  for (const id of Object.keys(result)) assert.ok(!result[id].error, `${id}: ${result[id].message}`);
  const card = (id) => result[id].lesson.steps[0].beats[0].actions[0].content;
  for (const pair of ["PF-14", "PF-07"]) {
    assert.deepEqual(card(`${pair} smaller first`), card(`${pair} as served`), pair);
    assert.equal(result[`${pair} smaller first`].verdict.pass, true, JSON.stringify(result[`${pair} smaller first`].verdict.checks.filter((check) => !check.pass)));
    assert.deepEqual(result[`${pair} as served`].view, [], pair);
    assert.deepEqual(result[`${pair} smaller first`].view.map((each) => each.reason), ["times_pair_shown_larger_first"], pair);
  }
  assert.match(result["PF-14 smaller first"].view[0].detail, /stated as 3 tenths against ones; the card asks the same pair larger first, 3 is \? times 0\.3/u);
  // The practice stands as the card's does from its stated unit: 6 hundredths against tenths, asked 0.6 is ? times 0.06.
  const start = Object.fromEntries(Object.entries(result["smaller first, practice"].lesson.lesson.tasks[0].start.values).map(([name, value]) => [short(name), value]));
  assert.deepEqual([start.amount, start.target], [600, 60]);
  // A later section is told the question as stated, and the card as it shows the pair (as for the served order).
  const factsOf = (stated) => api.SECTION_FACTS.place_value_times_ten({ section: 2, mode: "reuse", established: { capability: "place_value_times_ten", parameters: { times_ten_question: stated } }, numbers: [], state: new Map(), language: "en-US", card: { step: 0 } }).facts;
  const smaller = factsOf(question("times", 3, "tenths", "ones"));
  const { question: servedQuestion, ...served } = factsOf(question("times", 3, "ones", "tenths"));
  const { question: statedQuestion, ...shown } = smaller;
  assert.deepEqual([statedQuestion, servedQuestion], [question("times", 3, "tenths", "ones"), question("times", 3, "ones", "tenths")]);
  assert.deepEqual(shown, served);
  assert.deepEqual([shown.counted_in_path, shown.answer], [[1, 0.3], { renamed: 30, times: 10 }]);
});

test("fold-in 3: a target on a card the clean-up takes out goes with the card, recorded", () => {
  const result = generate(`
    // Section 1's diagram has more steps than the diagram draws (the clean-up removes it); section 2's card supports it.
    const diagram = sp.samplePlan("process_diagram");
    diagram.sections[0].moments[0].actions[0].content.parameters = { title: "Too many", steps: Array.from({ length: 9 }, (_unused, index) => "step " + (index + 1)) };
    const tt = sp.timesTenPlan({ question: ${JSON.stringify(TENTHS)}, moves: ["next_unit"] });
    const plan = structuredClone(diagram);
    const cardSection = structuredClone(tt.sections[0]);
    for (const moment of cardSection.moments) for (const action of moment.actions) if (action.action === "card_move") action.card = { section: 2, item: 1 };
    plan.sections = [structuredClone(diagram.sections[0]), cardSection];
    plan.sections[0].reusable_items.unshift({ kind: "board_item", board_kind: "note" });
    for (const action of plan.sections[0].moments[0].actions) if (action.reusable_item === 1) action.reusable_item = 2;
    plan.sections[0].moments[0].actions.unshift({ action: "create", kind: "note", role: "explanation", content: { title: "Steps", items: ["look"] }, placement: { relation: "new_region" }, reusable_item: 1 });
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    console.log(JSON.stringify(await run(plan)));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"]);
  assert.deepEqual(result.adjustments, [
    ["visual_removed", 1, "process_diagram", "step_count_out_of_range"],
    ["number_interaction_removed", 2, null, "card_removed:card_move"],
  ]);
  assert.deepEqual([result.cards, result.moved], [[], []]);
});

test("#205: the card's own practice takes a learner task's words (a goal); words the plan cannot take leave it out, recorded, no call more", () => {
  const result = generate(`
    const out = {};
    const habits = {
      goal: () => {},
      // A reply written before #205 says prompt: it is read as the goal.
      prompt: (first) => { for (const item of [].concat(first.times_ten_practice)) { item.prompt = item.goal; delete item.goal; } },
      empty_goal: (first) => { for (const item of [].concat(first.times_ten_practice)) item.goal = " "; },
      no_hints: (first) => { for (const item of [].concat(first.times_ten_practice)) item.hints = []; },
      long_praise: (first) => { for (const item of [].concat(first.times_ten_practice)) item.success_message = "x".repeat(481); },
    };
    for (const [name, habit] of Object.entries(habits)) {
      const plan = sp.timesTenPlan({ question: ${JSON.stringify(TENTHS)}, practice: { amount: 5, unit: "ones" } });
      out[name] = await run(plan, { bootstrapHabit: habit });
    }
    console.log(JSON.stringify(out));
  `);
  for (const [name, log] of Object.entries(result)) {
    assert.equal(log.error, undefined, `${name}: ${log.error}`);
    assert.deepEqual([log.requests, log.rejected], [["lesson-plan-bootstrap", "lesson-plan-section2"], []], name);
    assert.equal(log.cards.length, 1, `${name}: the card stays`);
  }
  for (const name of ["goal", "prompt"]) assert.deepEqual([result[name].tasks.map(([kind]) => kind), result[name].adjustments], [["card_fact", "numeric_row"], []], name);
  for (const name of ["empty_goal", "no_hints"]) {
    assert.deepEqual(result[name].tasks, [], name);
    assert.deepEqual(result[name].adjustments, [["card_practice_removed", 1, null, "words_malformed"]], name);
  }
  // Praise it cannot take goes alone; the task stays.
  assert.deepEqual([result.long_praise.tasks.length, result.long_praise.adjustments], [2, [["success_message_removed", 1, null, "words_malformed"]]]);
});

test("#205: with the card offered, the core rules send its practice to its own field, never card_activities or number_activities; in a request not offering it, they are unchanged", () => {
  const script = `
    const api = await import(${here("../lesson-plan.js")});
    const sp = await import(${here("./sample-plans.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const plan = sp.makeSamplePlanModelCompatible(sp.samplePlan("number_line_steps"));
    const drafts = plan.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }, plan));
    const outline = H.stagedOutline(plan, drafts);
    const systems = {};
    await api.generateLessonPlanWithModel(async (next) => {
      systems[next.label + (next.section ?? "")] ??= next.system_prompt;
      if (next.part === "practice") return JSON.stringify({ answer_activities: [] });
      if (next.label === "lesson-plan-bootstrap") return H.bootstrapModelResponse(next, outline, H.bootstrapSectionFromExact(outline, structuredClone(drafts[0])));
      return JSON.stringify(drafts[next.section - 1]);
    }, { turn_id: "rules", learner_request: "steps", language: "en-US", offered_recipes: OFFERED }, { max_attempts_per_part: 1 });
    console.log(JSON.stringify(systems));
  `;
  const rule = "- 卡片说明写了自己的练习字段（times_ten_practice）的，那张卡片的练习只写在那里，不写在 card_activities 或 number_activities。";
  // The times-ten card alone of the four place-value cards (each names its own practice field), then none of them.
  const others = ["place_value_trade", "make_ten", "place_value_compare"];
  const offered = (left) => JSON.stringify(api.LESSON_PLAN_CAPABILITY_NAMES.filter((name) => !left.includes(name)));
  const on = withTrial(script.replace("OFFERED", offered(others)));
  const off = withTrial(script.replace("OFFERED", offered([...others, "place_value_times_ten"])));
  assert.ok(Object.keys(on).length >= 2);
  for (const label of ["lesson-plan-bootstrap", "lesson-plan-section2"]) {
    assert.ok(on[label].includes(rule), `${label}: the rule with the card offered`);
    assert.equal(off[label].includes("times_ten_practice"), false, `${label}: nothing of it with the card off`);
    assert.equal(on[label].replace(`\n${rule}`, ""), off[label], `${label}: the rule is the only difference`);
  }
  // Its guidance names only its own field (the card takes no lesson numbers and is no card of card_activities).
  const guidance = withTrial(`const api = await import(${here("../lesson-plan.js")}); console.log(JSON.stringify(api.LESSON_PLAN_CAPABILITY_REGISTRY.place_value_times_ten.model_guidance));`);
  assert.equal(/card_activities|number_activities/u.test(guidance), false);
});

test("noted in review: with the trial off, a bootstrap's number task or replay on a number the outline does not declare is left out, recorded, no repair", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const sp = await import(${here("./sample-plans.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const out = {};
    for (const habit of ["task", "restart"]) {
      const plan = sp.makeSamplePlanModelCompatible(sp.samplePlan("number_line_steps"));
      const drafts = plan.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }, plan));
      const outline = H.stagedOutline(plan, drafts);
      const log = { requests: [], rejected: [], adjustments: [] };
      try {
        await api.generateLessonPlanWithModel(async (next) => {
          log.requests.push(next.label + (next.section ?? "") + (next.part === "practice" ? "-practice" : ""));
          if (next.part === "practice") return JSON.stringify({ answer_activities: [] });
          if (next.label === "lesson-plan-bootstrap") {
            const first = H.bootstrapSectionFromExact(outline, structuredClone(drafts[0]));
            if (habit === "task") first.number_activities = [{ goal: "Try.", hints: ["h"], number: 9, value_mantissa: 1, value_scale: 0 }];
            else first.moments[0].restart_numbers = [9];
            return H.bootstrapModelResponse(next, outline, first);
          }
          return JSON.stringify(drafts[next.section - 1]);
        }, { turn_id: "off", learner_request: "steps on a number line", language: "en-US" }, {
          max_attempts_per_part: 3,
          on_rejected_part: (part) => log.rejected.push([part.label + (part.section ?? ""), part.error.code]),
          on_program_adjustment: (adjustment) => log.adjustments.push(adjustment.reason),
        });
      } catch (caught) { log.error = caught.message; }
      out[habit] = log;
    }
    console.log(JSON.stringify(out));
  `, "");
  for (const [habit, reason] of [["task", "activity_number_not_declared"], ["restart", "restart_number_not_declared"]]) {
    assert.equal(result[habit].error, undefined, `${habit}: ${result[habit].error}`);
    assert.deepEqual(result[habit].rejected, [], habit);
    assert.equal(result[habit].requests.filter((label) => label === "lesson-plan-bootstrap").length, 1, habit);
    assert.ok(result[habit].adjustments.includes(reason), `${habit}: ${JSON.stringify(result[habit].adjustments)}`);
  }
});
