// The place-value trade recipe (OLL decision 0026, need 35P-07): adding and subtracting on the place-value chart,
// drawn as the written column method. A trial, off by default.
// Owner, 2026-11-28: the component defines its data; the program never infers the question from where a number stands
// (trade-explicit-design.md; the lead's decisions in three-cards-explicit-contract.md). The model states the question
// in the card's parameters (`place_value_trade_question`: operation, first_number, second_number, in the question's
// order), moves the card's own "columns finished" by targets on the card (`place_value_trade_moves`: next_column,
// all_columns, start_over) and, when it wants one, writes the after-class practice on the card
// (`place_value_trade_practice`: another pair). The card takes no lesson numbers, so no animation can reach what it
// keeps as written, and a lesson without practice keeps the card. A question the card cannot show takes the card out of
// its section at once (`LESSON_PLAN_CARD_LIMIT`), never a request to write the question again; a practice it cannot set
// drops that task alone. A later card of the kind states its own question and operation and only demonstrates.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const CASES = JSON.parse(readFileSync(new URL("../testsuite/place-value-trade-dev-cases.json", import.meta.url), "utf8")).cases;
const short = (name) => name.replace(/^section_0\d_moment_0\d_item_0\d_/u, "");

/** Runs a script in its own process with the trial on. */
function withTrial(script, trial = "") {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: trial },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  }));
}

const question = (operation, first_number, second_number) => ({ operation, first_number, second_number });
// Each served development case's practice pair: another pair of the card's own operation and columns.
const PRACTICE = {
  "PT-01": [4658, 1573], "PT-02": [3876, 2459], "PT-03": [3870, 4136], "PT-04": [57846, 32175], "PT-05": [3998, 2002],
  "PT-06": [8461, 3729], "PT-07": [9361, 4582], "PT-08": [7104, 2968], "PT-09": [40002, 3585], "PT-10": [5000, 2376],
  "PT-11": [7003, 4865], "PT-12": [3.86, 2.57], "PT-13": [2.79, 5.64], "PT-14": [7, 2.48], "PT-15": [9.3, 4.68],
};
const optionsOf = (item) => ({ operation: item.expect.operation, numbers: item.expect.numbers.map(Number), practice: PRACTICE[item.id] });
const ADD = { operation: "add", numbers: [3486, 2739] };

// One lesson per entry: [id, placeValueTradePlan options, language, judge case or null], compiled through the full OLL
// validation; the result keeps the lesson, the program's adjustments and the judge's verdict.
const compileScript = (entries) => `
  const api = await import(${here("../lesson-plan.js")});
  const { placeValueTradePlan } = await import(${here("./sample-plans.mjs")});
  const { judgePlaceValueTrade } = await import(${here("../scripts/place-value-trade-judge.mjs")});
  const out = {};
  for (const [id, options, language, item] of ${JSON.stringify(entries)}) {
    try {
      const compiled = api.compileAndValidateLessonPlan(placeValueTradePlan(options), { language });
      out[id] = { lesson: compiled.lesson, adjustments: compiled.program_adjustments, view: compiled.view_adjustments, moves: compiled.card_moves ?? [], verdict: item ? judgePlaceValueTrade(item, compiled.lesson) : undefined };
    } catch (error) {
      out[id] = { error: error.code, path: error.path, message: error.message, capability: error.capability };
    }
  }
  console.log(JSON.stringify(out));
`;

/**
 * A stubbed generation run of a trade plan (the model's replies are fixed lesson plans, in the model's format):
 * `reply(request, draft)` may change a section's reply. Each published part's variables are kept (normalized by OLL)
 * for the part-extension check, with the requests, prompts and adjustments.
 */
const generate = (body) => withTrial(`
  const api = await import(${here("../lesson-plan.js")});
  const sp = await import(${here("./sample-plans.mjs")});
  const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
  const { normalizeAuthoringLesson } = await import("octos-lesson-language");
  const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
  const run = async (plan, { reply, request = "3486 + 2739 怎么算？", language = "en-US", primarySecond, bootstrapHabit, keep } = {}) => {
    const compatible = sp.makeSamplePlanModelCompatible(plan);
    const drafts = compatible.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: compatible.version, moments, student_activities }, compatible));
    const outline = H.stagedOutline(compatible, drafts);
    if (primarySecond) for (const visual of outline.course_visuals.slice(1)) { visual.relation = "primary"; delete visual.related_visual; }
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
      }, { turn_id: "trade", learner_request: request, language }, {
        max_attempts_per_part: 3,
        on_rejected_part: (part) => log.rejected.push([part.label + (part.section ?? ""), part.error.code, part.error.message.slice(0, 300)]),
        on_program_adjustment: (adjustment) => log.adjustments.push([adjustment.kind, adjustment.section, adjustment.capability ?? null, adjustment.reason]),
        on_playable_prefix: ({ compiled }) => log.published.push(normalizeAuthoringLesson(compiled.lesson, { lessonId: "p", boardId: "b", baseRevision: 0, regionIntent: "new_topic" })[0].lesson.variables ?? []),
      });
      log.lesson = generated.lesson;
    } catch (caught) { log.error = caught.message.slice(0, 400); }
    // Every variable a published part declared is declared the same in the next part.
    log.changed = log.published.slice(1).flatMap((now, k) => log.published[k].filter((before) => JSON.stringify(now.find((each) => each.as === before.as)) !== JSON.stringify(before)).map((before) => before.as));
    const actions = log.lesson ? log.lesson.steps.flatMap((step, at) => step.beats.flatMap((beat) => beat.actions.map((action) => ({ ...action, step: at + 1 })))) : [];
    log.cards = actions.filter((action) => action.do === "write" && action.kind === "place_value_trade").map((action) => ({ step: action.step, as: action.as, content: action.content }));
    log.moved = actions.filter((action) => action.do === "animate").map((action) => [action.step, action.variable, action.value]);
    log.variables = (log.lesson?.lesson.variables ?? []).map((variable) => [variable.as, variable.min, variable.max]);
    log.tasks = (log.lesson?.lesson.tasks ?? []).map((task) => [task.completion.kind, task.start?.values ?? null, task.completion.answer ?? null]);
    log.parts = log.published.map((variables) => variables.map((variable) => variable.as));
    delete log.published;
    if (!keep) delete log.lesson;
    return log;
  };
  ${body}
`, "place_value_trade,make_ten,place_value_times_ten,place_value_compare");

/** Section 2 of a plan, as source a script can call: a second card on `stated` (item 1) and its targets. */
const secondCardSectionOf = `(stated, moves) => ({ purpose: "Another example", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "place_value_trade" }], moments: [
  { narration: "Another example.", actions: [{ action: "create", kind: "visual", role: "main_visual", content: { capability: "place_value_trade", parameters: { place_value_trade_question: stated } }, placement: { relation: "new_region" }, reusable_item: 1 }] },
  ...moves.map((to) => ({ narration: "Watch.", actions: [{ action: "card_move", card: { section: 2, item: 1 }, to, timing: "during_speech" }] })),
] })`;
/** Section 2 of a plan, re-slotted: the card it draws (item 1) and what it does with it. */
const secondCardSection = (stated, moves = ["all_columns"]) => `{ purpose: "Another example", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "place_value_trade" }], moments: [
  { narration: "Another example.", actions: [{ action: "create", kind: "visual", role: "main_visual", content: { capability: "place_value_trade", parameters: { place_value_trade_question: ${JSON.stringify(stated)} } }, placement: { relation: "new_region" }, reusable_item: 1 }] },
  ...${JSON.stringify(moves)}.map((to) => ({ narration: "Watch.", actions: [{ action: "card_move", card: { section: 2, item: 1 }, to, timing: "during_speech" }] })),
] }`;

// ---------------------------------------------------------------------------------------------------------------------
// 1. The recipe: a trial; no lesson numbers; its fields; its guidance.

test("place_value_trade is offered by default since 2026-11-29 (owner); the card takes no lesson numbers and its guidance says so", () => {
  assert.equal(api.TRIAL_RECIPES.includes("place_value_trade"), false);
  assert.equal(api.RECIPE_CATALOG_ORDER.at(-7), "place_value_trade"); // the figure follows since 2026-12-03, the two components built on it since 2026-12-04
  assert.ok(api.OFFERED_RECIPES.includes("place_value_trade"));
  assert.ok(api.LESSON_PLAN_CAPABILITY_NAMES.includes("place_value_trade"));
  assert.equal(api.RECIPE_PLUGIN.place_value_trade, "math");
  const offered = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const entry = api.LESSON_PLAN_CAPABILITY_REGISTRY.place_value_trade;
    console.log(JSON.stringify({ entry, hooks: Object.keys(api.RECIPE_HOOKS.place_value_trade), schema: api.RECIPE_SCHEMA_PROPERTIES.place_value_trade, planned: api.RECIPE_HOOKS.place_value_trade.planned_variables([]) }));
  `);
  const { entry } = offered;
  assert.deepEqual([entry.number_inputs, entry.numbers_in_parameters, entry.program_number_inputs, entry.min_lesson_numbers, entry.wrong_number_moves, entry.number_roles], [[], true, undefined, undefined, undefined, undefined]);
  assert.deepEqual([entry.second_card, entry.second_card_label, entry.second_card_parameters], [true, undefined, undefined]);
  assert.deepEqual(entry.card_moves, { collection: "place_value_trade_moves", target: "columns_finished", targets: ["next_column", "all_columns", "start_over"], restart: "start_over" });
  assert.deepEqual(entry.card_practice, { collection: "place_value_trade_practice", properties: { first_number: { type: "number" }, second_number: { type: "number" } } });
  assert.deepEqual(entry.parameter_names, ["place_value_trade_question"]);
  assert.deepEqual(offered.schema, { place_value_trade_question: { type: "object", properties: {
    operation: { enum: ["add", "subtract"] }, first_number: { type: "number" }, second_number: { type: "number" },
  }, required: ["operation", "first_number", "second_number"] } });
  // The pair is the section's own, unknown when section 1 is checked: the card plans its most (lead, 2026-11-28).
  assert.deepEqual([offered.hooks, offered.planned], [["planned_variables"], 9]);
  const guidance = entry.model_guidance;
  for (const said of ["这张卡片不用 outline 的 numbers", "place_value_trade_question", "照题目的顺序", "place_value_trade_moves", "next_column", "all_columns", "start_over",
    "第二张卡片的 place_value_trade_question 写另一个例子", "练习：要留练习时写一道 place_value_trade_practice", "goal 只请孩子课后在卡片上做练习的数"]) {
    assert.ok(guidance.includes(said), said);
  }
  // Nothing of the old positional form is left (five numbers, columns finished written and animated, example parameters).
  for (const gone of ["五个数", "做完了几列从最右边一列数起", "动画到 1、2", "example_first_number", "card_activities", "运算和第一张一样"]) assert.equal(guidance.includes(gone), false, gone);
  assert.ok(!/滑块|slider|拖|按钮/u.test(guidance), "the guidance names no control");
  // Tracked, not capped (owner, 2026-11-24).
  assert.equal(Buffer.byteLength(guidance), 2735);
});

test("the schemas: a request not offering the card has nothing of it; one offering it, the question, the card's moves and its practice", () => {
  const capture = `
    const api = await import(${here("../lesson-plan.js")});
    const outline = { version: "0.1", title: "t", goals: ["g"], numbers: [],
      course_visuals: [
        { capability: "place_value_trade", create_section: 1, use_sections: [1, 2], relation: "primary", reusable_item: 1 },
        { capability: "place_value_trade", create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 },
      ],
      sections: [1, 2].map(() => ({ purpose: "p", allowed_capabilities: ["place_value_trade"], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "place_value_trade" }] })),
      close: { summary: "s", focus: [{ source: "reusable", section: 1, item: 1 }] } };
    const offered = OFFERED;
    const bootstrap = JSON.stringify(offered ? api.buildLessonPlanBootstrapJsonSchema(1, offered) : api.buildLessonPlanBootstrapJsonSchema(1));
    let section2;
    try { section2 = api.buildLessonPlanSectionDraftJsonSchema(outline, 2, []); } catch (error) { section2 = { error: error.message }; }
    console.log(JSON.stringify({ bootstrap, section2 }));
  `;
  const without = JSON.stringify(api.LESSON_PLAN_CAPABILITY_NAMES.filter((name) => name !== "place_value_trade"));
  const off = withTrial(capture.replace("OFFERED", without).replace(/const outline[\s\S]*?close: \{[^}]*\} \};/u, "const outline = undefined;").replace(/let section2;[\s\S]*?\}\n/u, "const section2 = null;\n"));
  for (const name of ["place_value_trade", "columns_finished", "next_column"]) assert.equal(off.bootstrap.includes(name), false, name);
  const on = withTrial(capture.replace("OFFERED", "undefined"));
  for (const name of ['"place_value_trade_question"', '"place_value_trade_moves"', '"place_value_trade_practice"', '"next_column"', '"start_over"']) assert.ok(on.bootstrap.includes(name), name);
  // Nothing of the old form: the trade card is not a card_activities card any more, and states no example parameters.
  assert.equal(on.bootstrap.includes('"example_first_number"'), false);
  const moment = on.section2.properties.moments.items.properties;
  assert.deepEqual(moment.place_value_trade_moves.items.properties.course_visual, { enum: [1, 2] });
  assert.deepEqual(on.section2.properties.place_value_trade_practice.properties.course_visual, { enum: [1] });
  assert.deepEqual(on.section2.properties.course_visual_creates.properties.visual_2.properties.content.properties.parameters.required, ["place_value_trade_question"]);
});

// ---------------------------------------------------------------------------------------------------------------------
// 2. The stated question: every served case drawn as stated; anything else is the card's limit, in OLL's words.

test("every development case, stated in the form, compiles as stated and passes the judge, in English and in Chinese", () => {
  const served = CASES.filter((item) => !item.expect.forbid);
  assert.equal(served.length, 15);
  const entries = served.flatMap((item) => ["en-US", "zh-CN"].map((language) => [`${item.id} ${language}`, optionsOf(item), language, item]));
  const result = withTrial(compileScript(entries));
  for (const [id, , language, item] of entries) {
    assert.ok(!result[id].error, `${id}: ${result[id].message}`);
    assert.deepEqual(result[id].verdict.checks.filter((check) => !check.pass), [], id);
    // The ideal lesson plays every column, leaves the learner a task on the card and asks for the answer.
    assert.deepEqual(result[id].verdict.notes.filter((note) => !note.pass), [], id);
    assert.equal(result[id].verdict.moved, true, id);
    assert.deepEqual(result[id].adjustments, [], id);
    const write = result[id].lesson.steps[0].beats[0].actions[0];
    assert.equal(write.content.operation, item.expect.operation, id);
    assert.equal(write.content.language, language === "zh-CN" ? "zh-CN" : undefined, id);
    const variables = result[id].lesson.lesson.variables;
    // Only the card's own variables (3 + its columns), none a lesson number, none with a control.
    assert.deepEqual(variables.filter((variable) => /^number_\d+$/u.test(variable.as) || variable.control), [], id);
    assert.equal(variables.length, 3 + write.content.places.length, id);
  }
});

test("the card shows the question as stated, never another: a property over the form", () => {
  // Every stated question over a spread of pairs, both operations and both orders: either the card draws exactly the
  // stated operation and pair (in thousandths), or the compile names the card's limit (never another question).
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { placeValueTradePlan } = await import(${here("./sample-plans.mjs")});
    const values = [0, 5, 9, 38, 47, 99, 506, 999, 3486, 2739, 1000, 5000, 50003, 999999, 1000000, 2.75, 1.48, 0.35, 0.48, 8.2, 3.75, 1.234, 999999.99];
    const out = { drawn: 0, limits: 0, wrong: [] };
    for (const operation of ["add", "subtract"]) for (const a of values) for (const b of values) {
      const stated = { operation, first_number: a, second_number: b };
      try {
        const compiled = api.compileAndValidateLessonPlan(placeValueTradePlan({ operation, numbers: [a, b], moves: [], question: stated }), { language: "en-US" });
        const content = compiled.lesson.steps[0].beats[0].actions[0].content;
        if (content.operation !== operation || content.a !== Math.round(a * 1000) || content.b !== Math.round(b * 1000)) out.wrong.push([stated, content.operation, content.a, content.b]);
        else out.drawn += 1;
      } catch (error) {
        if (error.code === "LESSON_PLAN_CARD_LIMIT" && error.capability === "place_value_trade") out.limits += 1;
        else out.wrong.push([stated, error.code, error.message.slice(0, 160)]);
      }
    }
    console.log(JSON.stringify(out));
  `);
  assert.deepEqual(result.wrong, []);
  assert.equal(result.drawn + result.limits, 2 * 23 * 23);
  assert.ok(result.drawn >= 150, `${result.drawn} drawn`);
});

test("a question the card cannot show names its limit and the card, in OLL's words; a subtraction stated smaller first is withdrawn, never swapped", () => {
  const result = withTrial(compileScript([
    ["no trade", { operation: "add", numbers: [1234, 4321], question: question("add", 1234, 4321) }, "en-US"],
    ["negative", { operation: "subtract", numbers: [1468, 3000], question: question("subtract", 1468, 3000) }, "en-US"],
    ["decimals", { operation: "add", numbers: [2.755, 1.48], question: question("add", 2.755, 1.48) }, "en-US"],
    ["too wide", { operation: "add", numbers: [999999.99, 1.48], question: question("add", 999999.99, 1.48) }, "en-US"],
    ["unreadable", { operation: "add", numbers: [-5, 8], question: question("add", -5, 8) }, "en-US"],
    ["unstated", { operation: "add", numbers: [3486, 2739], question: null }, "en-US"],
    ["no operation", { operation: "add", numbers: [3486, 2739], question: { first_number: 3486, second_number: 2739 } }, "en-US"],
  ]));
  const expected = {
    "no trade": /1,234 \+ 4,321 has no column that carries: this card is for trading \(no_trade\)/u,
    negative: /1,468 − 3,000 is below zero: the first number is the larger \(negative\)/u,
    decimals: /a number has more than two decimals \(decimals\)/u,
    "too wide": /needs 9 columns; the card draws at most 6/u,
    unreadable: /whole numbers of thousandths from 0 to 999,999\.99 \(unreadable\)/u,
    unstated: /the place-value trade card states its question in place_value_trade_question/u,
    "no operation": /place_value_trade_question\.operation is add or subtract/u,
  };
  for (const [id, pattern] of Object.entries(expected)) {
    assert.deepEqual([result[id].error, result[id].capability], ["LESSON_PLAN_CARD_LIMIT", "place_value_trade"], id);
    assert.match(result[id].path, /\.place_value_trade_question$/u, id);
    assert.match(result[id].message, /the place-value trade card cannot show this question: /u, id);
    assert.match(result[id].message, pattern, id);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 3. The demonstration: targets on the card, never a value the model writes.

test("the demonstration is targets on the card: the next column, every column, the start again; a target reached plays nothing", () => {
  const result = withTrial(compileScript([
    ["one by one", { ...ADD, moves: ["next_column", "next_column", "next_column", "next_column"] }, "en-US"],
    ["all", { ...ADD, moves: ["all_columns"] }, "zh-CN"],
    ["partway", { ...ADD, moves: ["next_column", "next_column"] }, "en-US"],
    ["reached", { ...ADD, moves: ["all_columns", "next_column"] }, "en-US"],
    ["again", { ...ADD, moves: ["next_column", "start_over", "all_columns"] }, "en-US"],
    ["decimals", { operation: "subtract", numbers: [5, 1.36], moves: ["next_column", "all_columns"] }, "en-US"],
    ["over and partway", { ...ADD, moves: ["all_columns", "start_over", "next_column"] }, "en-US"],
    ["still", { ...ADD, moves: [] }, "en-US"],
  ]));
  for (const id of Object.keys(result)) assert.ok(!result[id].error, `${id}: ${result[id].message}`);
  const played = (id) => result[id].lesson.steps[0].beats.slice(1).map((beat) => [beat.start?.variables?.map(short) ?? null, beat.actions.map((action) => (action.do === "animate" ? [short(action.variable), action.value] : action.do))]);
  assert.deepEqual(played("one by one"), [1, 2, 3, 4].map((value) => [null, [["finished", value]]]));
  // Every column to the answer: one column at a time, in one moment.
  assert.deepEqual(played("all"), [[null, [["finished", 1], ["finished", 2], ["finished", 3], ["finished", 4]]]]);
  assert.deepEqual(played("partway"), [[null, [["finished", 1]]], [null, [["finished", 2]]]]);
  assert.deepEqual(played("reached").at(-1), [null, ["focus"]]);
  assert.ok(result.reached.view.some((each) => each.reason === "card_target_reached"), JSON.stringify(result.reached.view));
  // Start over: the replay lays the card fresh (columns finished and every column's status), then it plays again.
  assert.deepEqual(played("again"), [
    [null, [["finished", 1]]],
    [["finished", "thousands_status", "hundreds_status", "tens_status", "ones_status"], ["focus"]],
    [null, [["finished", 1], ["finished", 2], ["finished", 3], ["finished", 4]]],
  ]);
  assert.deepEqual(result.again.moves.map((move) => [move.target, move.step]), [["next_column", 1], ["start_over", 0], ["all_columns", 4]]);
  assert.deepEqual(played("decimals"), [[null, [["finished", 1]]], [null, [["finished", 2], ["finished", 3]]]]);
  assert.deepEqual(played("still"), []);
  // The judge reads each: the furthest a run reaches, and whether the card moved at all.
  const verdict = (id) => withTrial(`
    const { judgePlaceValueTrade } = await import(${here("../scripts/place-value-trade-judge.mjs")});
    console.log(JSON.stringify(judgePlaceValueTrade({ id: "x", expect: { operation: "add", numbers: ["3486", "2739"], result: "6225" } }, ${JSON.stringify(result[id].lesson)})));
  `);
  assert.deepEqual(verdict("again").notes.filter((note) => !note.pass && /finishes every column/u.test(note.check)), []);
  assert.deepEqual([verdict("still").moved, verdict("partway").moved], [false, true]);
  assert.ok(verdict("partway").notes.some((note) => !note.pass && /finishes every column/u.test(note.check)));
  // Every column once, then the card started over and stopped after one column: the last run is noted unfinished.
  assert.deepEqual(verdict("over and partway").notes.filter((note) => !note.pass && /finishes every column/u.test(note.check)).map((note) => note.detail), ["columns finished 1 of 4"]);
});

// ---------------------------------------------------------------------------------------------------------------------
// 4. The practice: optional; another pair of the card's own operation and columns; one the card cannot set goes alone.

test("practice is optional: a lesson with none keeps the card, with no task", () => {
  const result = withTrial(compileScript([["none", { ...ADD }, "en-US"]]));
  assert.ok(!result.none.error, result.none.message);
  assert.deepEqual(result.none.lesson.lesson.tasks ?? [], []);
  assert.equal(result.none.lesson.steps[0].beats[0].actions[0].kind, "place_value_trade");
});

test("the practice is another pair of the card's operation and columns, then the answer it shows; one the card cannot set drops that task alone", () => {
  const result = withTrial(compileScript([
    ["add", { ...ADD, practice: [4658, 1573] }, "en-US"],
    ["subtract", { operation: "subtract", numbers: [8.2, 3.75], practice: [9.3, 4.68] }, "zh-CN"],
    ["either order", { ...ADD, practice: [2739, 3486] }, "en-US"],
    ["the question's own", { ...ADD, practice: [3486, 2739] }, "en-US"],
    ["other columns", { ...ADD, practice: [6658, 4573] }, "en-US"],
    ["no trade", { ...ADD, practice: [1234, 4321] }, "en-US"],
    ["below zero", { operation: "subtract", numbers: [7352, 2618], practice: [3729, 8461] }, "en-US"],
    ["words", { ...ADD, practice: [4658, 1573], prompt: "After class: 4658 + 1573 = 6231. Show it on the card." }, "en-US"],
    // The praise shows on the answer row that ends the practice, where 6231 is right (the paid run on d1e16fd).
    ["praise", { ...ADD, practice: [4658, 1573], praise: "Well done: 4658 + 1573 = 6231." }, "en-US"],
    ["false praise", { ...ADD, practice: [4658, 1573], praise: "Well done: 4658 + 1573 = 6131." }, "en-US"],
    ["praise kept", { ...ADD, practice: [4658, 1573], praise: "Well done: every column is finished." }, "en-US"],
  ]));
  for (const id of Object.keys(result)) assert.ok(!result[id].error, `${id}: ${result[id].message}`);
  const start = (id) => Object.fromEntries(Object.entries(result[id].lesson.lesson.tasks[0].start.values).map(([name, value]) => [short(name), value]));
  assert.deepEqual(start("add"), { a: 4658000, b: 1573000, finished: 0, thousands_status: 0, hundreds_status: 0, tens_status: 0, ones_status: 0 });
  assert.deepEqual(result.add.lesson.lesson.tasks.map((task) => [task.completion.kind, task.completion.answer ?? task.completion.fact]), [["card_fact", "complete"], ["numeric_answer", "6231"]]);
  assert.deepEqual(result.subtract.lesson.lesson.tasks.map((task) => task.completion.answer ?? task.completion.fact), ["complete", "4.62"]);
  const ends = (id) => result[id].lesson.lesson.tasks.map((each) => each.success_message ?? null);
  assert.deepEqual([ends("praise kept"), result["praise kept"].adjustments], [[null, "Well done: every column is finished."], []]);
  assert.deepEqual([ends("praise"), result.praise.adjustments], [[null, "Well done: 4658 + 1573 = 6231."], []]);
  assert.deepEqual([ends("false praise"), result["false praise"].adjustments.map((each) => each.reason)], [[null, null], ["praise_false_arithmetic"]]);
  // The same numbers in the other order are another pair to OLL (its rule): a practice.
  assert.equal(result["either order"].lesson.lesson.tasks.length, 2);
  for (const [id, pattern] of [
    ["the question's own", /the practice is the card's own question/u],
    ["other columns", /6658 \+ 4573 needs the columns from ten thousands to ones; the card draws thousands to ones/u],
    ["no trade", /no column that carries/u],
    ["below zero", /is below zero/u],
    ["words", /the task's words write 6231/u],
  ]) {
    assert.deepEqual(result[id].lesson.lesson.tasks ?? [], [], id);
    assert.equal(result[id].adjustments.length, 1, id);
    assert.equal(result[id].adjustments[0].kind, "activity_removed", id);
    assert.equal(result[id].adjustments[0].reason, id === "words" ? "practice_answer_in_words" : "practice_not_drawable", id);
    assert.match(result[id].adjustments[0].detail, pattern, id);
    assert.equal(result[id].lesson.steps[0].beats[0].actions[0].kind, "place_value_trade", `${id}: the card stays`);
  }
});

test("parts extend: a practice written in section 2 and kept (9.3 − 4.68 on 8.2 − 3.75) changes no published variable", () => {
  const result = generate(`
    const plan = sp.placeValueTradePlan({ operation: "subtract", numbers: [8.2, 3.75], moves: ["next_column"] });
    plan.sections[1] = { purpose: "More", moments: [{ narration: "Every column.", actions: [{ action: "card_move", card: { section: 1, item: 1 }, to: "all_columns", timing: "during_speech" }] }],
      student_activities: [{ kind: "card_practice", card: { section: 1, item: 1 }, first_number: 9.3, second_number: 4.68, prompt: "After class, subtract the new pair on the card.", hints: ["Start with the hundredths."] }] };
    console.log(JSON.stringify(await run(plan, { request: "8.2 − 3.75" })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual([result.rejected, result.changed, result.adjustments], [[], [], []]);
  assert.ok(result.parts.length >= 2, JSON.stringify(result.parts));
  assert.deepEqual(result.parts.at(-1), result.parts[0]);
  // The pair over 0 to 9.99 (ones to hundredths), whatever the practice: the ranges are those section 1 published.
  assert.deepEqual(result.variables.slice(0, 3).map(([alias, min, max]) => [short(alias), min, max]), [["a", 0, 9990], ["b", 0, 9990], ["finished", 0, 3]]);
  assert.deepEqual(result.tasks.map(([kind, start, answer]) => [kind, start && [start[Object.keys(start)[0]], start[Object.keys(start)[1]]], answer]), [["card_fact", [9300, 4680], null], ["numeric_answer", null, "4.62"]]);
});

test("parts extend: the card's pair is bound over the whole range its columns hold, so a later practice changes nothing published", () => {
  const result = generate(`
    // The practice and the last move written in section 2: nothing the card declared in section 1 changes.
    const plan = sp.placeValueTradePlan({ operation: "add", numbers: [3486, 2739], moves: ["next_column"] });
    plan.sections[1] = { purpose: "More", moments: [{ narration: "Every column.", actions: [{ action: "card_move", card: { section: 1, item: 1 }, to: "all_columns", timing: "during_speech" }] }],
      student_activities: [{ kind: "card_practice", card: { section: 1, item: 1 }, first_number: 9999, second_number: 1, prompt: "After class, add the new pair on the card.", hints: ["Start with the ones."] }] };
    console.log(JSON.stringify(await run(plan)));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual([result.rejected, result.changed], [[], []]);
  assert.ok(result.parts.length >= 2, JSON.stringify(result.parts));
  assert.deepEqual(result.parts.at(-1), result.parts[0]);
  // The pair over 0 to 9,999 (thousands to ones), columns finished 0 to 4, each status 0 to 2.
  assert.deepEqual(result.variables.map(([alias, min, max]) => [short(alias), min, max]), [
    ["a", 0, 9999000], ["b", 0, 9999000], ["finished", 0, 4],
    ["thousands_status", 0, 2], ["hundreds_status", 0, 2], ["tens_status", 0, 2], ["ones_status", 0, 2],
  ]);
  // 9,999 + 1 = 10,000 needs a ten-thousands column the card does not draw: that practice goes alone, the card stays.
  assert.deepEqual(result.tasks, []);
  assert.deepEqual(result.moved.map(([step, variable, value]) => [step, short(variable), value]), [[1, "finished", 1], [2, "finished", 2], [2, "finished", 3], [2, "finished", 4]]);
});

// ---------------------------------------------------------------------------------------------------------------------
// 5. The second card: its own question and operation, a demonstration only; facts, never a refusal.

test("a second card states its own question and operation: it binds columns finished alone, and section 2 is told the first card and its practice", () => {
  const result = generate(`
    const out = {};
    for (const [name, stated] of [["subtract", { operation: "subtract", first_number: 8452, second_number: 3671 }], ["the question's pair", { operation: "add", first_number: 2739, second_number: 3486 }], ["other places", { operation: "add", first_number: 5.67, second_number: 2.48 }]]) {
      const plan = sp.placeValueTradePlan({ operation: "add", numbers: [3486, 2739], practice: [4658, 1573] });
      plan.sections[1] = (${secondCardSectionOf})(stated, ["all_columns"]);
      plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
      out[name] = await run(plan, { primarySecond: true });
    }
    console.log(JSON.stringify(out));
  `);
  for (const [name, each] of Object.entries(result)) {
    assert.equal(each.error, undefined, `${name}: ${each.error}`);
    assert.deepEqual([each.rejected, each.changed], [[], []], name);
    assert.equal(each.cards.length, 2, `${name}: ${JSON.stringify([each.adjustments, each.rejected, each.requests])}`);
    // The first card's seven variables, then the second card's columns finished alone.
    assert.deepEqual(each.parts.map((part) => part.length), [7, 8], name);
    assert.deepEqual(each.cards[1].content.bindings.map((binding) => binding.target), ["finished"], name);
    const told = JSON.parse(each.prompts[each.requests.indexOf("lesson-plan-section2")]).visuals_for_section.find((visual) => visual.course_visual === 2);
    assert.deepEqual([told.lesson_first_card, told.after_class_practice], [{ operation: "add", first_number: 3486, second_number: 2739 }, { first_number: 4658, second_number: 1573 }], name);
  }
  // Its own operation, its own columns (5.67 + 2.48 on ones to hundredths beside a card on thousands to ones).
  assert.deepEqual([result.subtract.cards[1].content.operation, result.subtract.cards[1].content.a, result.subtract.cards[1].content.b], ["subtract", 8452000, 3671000]);
  assert.deepEqual(result["other places"].cards[1].content.places.map((place) => place.place), [0, -1, -2]);
  // The question's pair (the other order) on the second card is drawn as stated: information and a judge count, never a
  // refusal. (A second card stated exactly as the first is the same picture: the compiler shows the first again.)
  assert.deepEqual([result["the question's pair"].cards[1].content.a, result["the question's pair"].cards[1].content.b], [2739000, 3486000]);
  // The second card plays every column; the practice stays on the first card.
  assert.deepEqual(result.subtract.moved.filter(([step]) => step === 2).map(([, variable, value]) => [short(variable), value]), [["finished", 1], ["finished", 2], ["finished", 3], ["finished", 4]]);
  assert.deepEqual(result.subtract.tasks.map(([kind]) => kind), ["card_fact", "numeric_answer"]);
});

test("the budget: the first card plans nine variables, a second card one", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    // The first card planned for section 2 beside a chart in section 1 (PT-15's shape): it reserves 9, its most.
    const planned = { numbers: [], course_visuals: [
      { capability: "place_value_chart", create_section: 1, use_sections: [1], relation: "primary", reusable_item: 1 },
      { capability: "place_value_trade", create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 },
    ] };
    const sectionOne = { moments: [{ actions: [{ action: "create", kind: "visual", content: { capability: "place_value_chart", parameters: { given: "name" }, numbers: [1] } }] }] };
    const overflow = (declared) => api.plannedCardOverflow(planned, sectionOne, declared);
    const outline = { numbers: [], course_visuals: [
      { capability: "place_value_trade", create_section: 1, use_sections: [1], relation: "primary", reusable_item: 1 },
      { capability: "place_value_trade", create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 },
    ] };
    console.log(JSON.stringify({ fifteen: api.plannedSecondCardOverflow(outline, 15), sixteen: api.plannedSecondCardOverflow(outline, 16), seven: overflow(7) ?? null, eight: overflow(8) ?? null }));
  `, "place_value_trade");
  assert.deepEqual([result.fifteen, result.sixteen.map(({ capability, section }) => [capability, section])], [[], [["place_value_trade", 2]]]);
  // 7 + 9 = 16 fits; 8 + 9 does not, and the chart in section 1 is the picture named to go.
  assert.equal(result.seven, null);
  assert.deepEqual([result.eight.capability, result.eight.card], ["place_value_chart", "place_value_trade"]);
  assert.match(result.eight.detail, /section 1 uses 8 and the place_value_trade card planned for section 2 needs up to 9/u);
});

// ---------------------------------------------------------------------------------------------------------------------
// 6. A question the card cannot show takes the card out at once: section 1 in place, a later section written again.

test("a question beyond the card in section 1: the card goes in place, the outline kept, and section 1 is written once more", () => {
  const result = generate(`
    const out = {};
    for (const [name, stated] of [["no trade", { operation: "add", first_number: 1234, second_number: 4321 }], ["smaller first", { operation: "subtract", first_number: 1468, second_number: 3000 }], ["unstated", null]]) {
      const plan = sp.placeValueTradePlan({ operation: "add", numbers: [3486, 2739], practice: [4658, 1573], question: stated });
      out[name] = await run(plan, { reply: (request, draft) => (request.label === "lesson-plan-section" && request.section === 1 && JSON.parse(request.prompt).removed_picture
        ? { moments: [{ narration: "Column by column.", delivery: "neutral" }], reusable_board_creates: { item_1: { moment: 1, content: { title: "Column method", items: ["3000 − 1468"] } } } }
        : draft) });
    }
    console.log(JSON.stringify(out));
  `);
  for (const [name, each] of Object.entries(result)) {
    assert.equal(each.error, undefined, `${name}: ${each.error}`);
    // One call more, never a request to write the question again, never an outline rewrite.
    assert.deepEqual(each.requests, ["lesson-plan-bootstrap", "lesson-plan-section1", "lesson-plan-section2"], name);
    assert.deepEqual(each.adjustments.filter(([kind]) => kind === "visual_removed"), [["visual_removed", 1, "place_value_trade", "card_cannot_show_question"]], name);
    assert.deepEqual(each.rejected.map(([label, code]) => [label, code]), [["lesson-plan-section1", "LESSON_PLAN_CARD_LIMIT"]], name);
    assert.deepEqual(each.cards, [], name);
    const rewritten = JSON.parse(each.prompts[each.requests.indexOf("lesson-plan-section1")]);
    assert.match(rewritten.removed_picture, /column_add_subtract_trades/u, name);
    assert.equal(rewritten.previous_validation_error, undefined, name);
  }
});

test("a second card beyond the card in a later section: that section is written once more without it", () => {
  const result = generate(`
    const plan = sp.placeValueTradePlan({ operation: "add", numbers: [3486, 2739] });
    plan.sections[1] = ${secondCardSection(question("add", 1234, 4321))};
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    console.log(JSON.stringify(await run(plan, { primarySecond: true, reply: (request, draft) => {
      if (request.section === 2 && JSON.parse(request.prompt).removed_picture) return { moments: [{ narration: "Back to the first card.", delivery: "neutral", place_value_trade_moves: [{ course_visual: 1, columns_finished: "start_over" }] }] };
      return draft;
    } })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section2", "lesson-plan-section2"]);
  assert.deepEqual(result.adjustments.filter(([kind]) => kind === "visual_removed"), [["visual_removed", 2, "place_value_trade", "card_cannot_show_question"]]);
  assert.deepEqual([result.cards.length, result.changed], [1, []]);
});

// ---------------------------------------------------------------------------------------------------------------------
// 7. The facts a later section reads, a stubbed run end to end, the fixed sample, and the old positional habits.

test("section facts: the card in its own terms, at the step the earlier sections compiled to", () => {
  const facts = api.SECTION_FACTS.place_value_trade;
  assert.deepEqual(facts({ section: 1, mode: "create", numbers: [], state: new Map() }), {});
  const stated = question("add", 3486, 2739);
  const established = { capability: "place_value_trade", parameters: { place_value_trade_question: stated } };
  const two = facts({ section: 2, mode: "reuse", established, numbers: [], state: new Map(), language: "en-US", card: { step: 2, practice: { first_number: 4658, second_number: 1573 } } }).facts;
  assert.deepEqual(two, {
    question: stated, answer: 6225,
    columns: ["Thousands", "Hundreds", "Tens", "Ones"],
    columns_finished: 2,
    // 6 + 9 = 15 ones: 5 stay, a ten carried; 8 + 3 + 1 = 12 tens: 2 stay, a hundred waits above the hundreds.
    chart_now: [
      { column: "Thousands", row_1: 3, row_2: 2 },
      { column: "Hundreds", row_1: 4, row_2: 7, carried_in: 1 },
      { column: "Tens", below_line: 2 },
      { column: "Ones", below_line: 5 },
    ],
    next: { target: "next_column", finishes: "Hundreds", does: ["Hundreds: put both rows together, with the carried 100.", "Ten 100s make one 1,000. It goes above the thousands."] },
    // Where the demonstration goes: every column, to the answer (owner, 2026-11-27, PT-12; information only).
    to_the_answer: { target: "all_columns", columns_left: 2, answer: 6225 },
    after_class_practice: { first_number: 4658, second_number: 1573 },
  });
  // Every column finished: no next column. Chinese names its columns in Chinese; decimals stay decimals; no practice.
  const sub = { capability: "place_value_trade", parameters: { place_value_trade_question: question("subtract", 8.2, 3.75) } };
  const done = facts({ section: 3, mode: "reuse", established: sub, numbers: [], state: new Map(), language: "zh-CN", card: { step: 3 } }).facts;
  assert.deepEqual([done.question, done.answer, done.columns, done.every_column_finished, "next" in done, "after_class_practice" in done], [question("subtract", 8.2, 3.75), 4.45, ["个位", "十分位", "百分位"], true, false, false]);
  // Nothing played yet: the next column is the hundredths, borrowing from the tenths.
  const fresh = facts({ section: 2, mode: "reuse", established: sub, numbers: [], state: new Map(), language: "en-US", card: { step: 0 } }).facts;
  assert.deepEqual(fresh.chart_now, [{ column: "Ones", row_1: 8, take_away: 3 }, { column: "Tenths", row_1: 2, take_away: 7 }, { column: "Hundredths", row_1: 0, take_away: 5 }]);
  assert.deepEqual([fresh.next.finishes, fresh.to_the_answer.columns_left], ["Hundredths", 3]);
  // A later card being written: the lesson's first card and its practice, so its own example is another.
  const later = facts({ section: 2, mode: "create", numbers: [], state: new Map(), card: { step: 0, first: { established, practice: { first_number: 4658, second_number: 1573 } } } }).facts;
  assert.deepEqual(later, { lesson_first_card: stated, after_class_practice: { first_number: 4658, second_number: 1573 } });
  // A question the card cannot show: no facts.
  assert.deepEqual(facts({ section: 2, mode: "reuse", established: { capability: "place_value_trade", parameters: { place_value_trade_question: question("add", 1234, 4321) } }, numbers: [], state: new Map() }), {});
});

test("a stubbed generation run: no outline numbers, the card played column by column, the practice and its answer; section 2 told where it stands", () => {
  const result = generate(`
    const plan = sp.placeValueTradePlan({ operation: "subtract", numbers: [3000, 1468], practice: [5000, 2367], moves: ["next_column", "next_column"] });
    console.log(JSON.stringify(await run(plan, { request: "3000 − 1468 怎么算？", language: "zh-CN" })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"]);
  assert.deepEqual([result.rejected, result.adjustments, result.changed], [[], [], []]);
  assert.deepEqual(result.moved.map(([, variable, value]) => [short(variable), value]), [["finished", 1], ["finished", 2]]);
  assert.deepEqual([result.cards[0].content.operation, result.cards[0].content.a, result.cards[0].content.b], ["subtract", 3000000, 1468000]);
  assert.deepEqual(result.tasks.map(([kind, , answer]) => [kind, answer]), [["card_fact", null], ["numeric_answer", "2633"]]);
  const told = JSON.parse(result.prompts[1]);
  const card = told.visuals_for_section.find((visual) => visual.capability === "place_value_trade");
  assert.deepEqual([card.columns_finished, card.next.target, card.to_the_answer, card.after_class_practice], [2, "next_column", { target: "all_columns", columns_left: 2, answer: 1532 }, { first_number: 5000, second_number: 2367 }]);
  assert.deepEqual(told.course_and_section.numbers ?? [], []);
  assert.ok(JSON.stringify(told.course_and_section.previous_sections).includes('"card_moves":[{"course_visual":1,"target":"next_column"}]'));
});

test("the fixed sample (used for request hashes with the trial on) compiles through the full OLL validation", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { samplePlan, makeSamplePlanModelCompatible } = await import(${here("./sample-plans.mjs")});
    const compiled = api.compileAndValidateLessonPlan(makeSamplePlanModelCompatible(samplePlan("place_value_trade")), { language: "en-US" });
    console.log(JSON.stringify({ kinds: compiled.lesson.lesson.tasks.map((task) => task.completion.kind), adjustments: compiled.program_adjustments, moves: compiled.card_moves }));
  `);
  assert.deepEqual(result.kinds, ["card_fact", "numeric_answer"]);
  assert.deepEqual(result.adjustments, []);
  assert.deepEqual(result.moves.map((move) => [move.target, move.step]), [["all_columns", 4]]);
});

test("old habits of the positional card: numbers on the create, the practice as a card_activities entry; each left out and recorded, no call more", () => {
  const result = generate(`
    const habits = {
      numbers: (draft) => { draft.moments[0].visual_creates[0].content.numbers = [1, 2, 3, 4, 5]; },
      card_activities: (draft) => { draft.card_activities = [{ course_visual: 1, goal: "After class: add 4658 + 1573 on the card.", hints: ["Start with the ones."] }]; },
    };
    const out = {};
    for (const [name, habit] of Object.entries(habits)) {
      const plan = sp.placeValueTradePlan({ operation: "add", numbers: [3486, 2739], practice: [4658, 1573] });
      out[name] = await run(plan, { bootstrapHabit: habit });
    }
    console.log(JSON.stringify(out));
  `);
  for (const [name, each] of Object.entries(result)) {
    assert.equal(each.error, undefined, `${name}: ${each.error}`);
    assert.deepEqual(each.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"], name);
    assert.deepEqual(each.rejected, [], name);
    assert.equal(each.cards.length, 1, name);
  }
  assert.ok(result.numbers.adjustments.some(([, , , reason]) => reason === "card_numbers_not_read"), JSON.stringify(result.numbers.adjustments));
  // The card's own practice stays; the card_activities entry names a card that takes none there: recorded, never moved.
  assert.deepEqual(result.card_activities.tasks.map(([kind]) => kind), ["card_fact", "numeric_answer"]);
  assert.ok(result.card_activities.adjustments.some(([kind]) => kind === "card_practice_removed"), JSON.stringify(result.card_activities.adjustments));
});

test("the numbers as the model sends them (mantissa and scale, lead 2026-11-28): the question and the practice are read exactly", () => {
  const result = generate(`
    const decimal = (value) => { const scale = (String(value).split(".")[1] ?? "").length; return { mantissa: Math.round(value * 10 ** scale), scale }; };
    const plan = sp.placeValueTradePlan({ operation: "subtract", numbers: [8.2, 3.75], practice: [9.3, 4.68], moves: ["all_columns"] });
    console.log(JSON.stringify(await run(plan, { request: "8.2 − 3.75", bootstrapHabit: (draft) => {
      const stated = draft.moments[0].visual_creates[0].content.parameters.place_value_trade_question;
      stated.first_number = decimal(stated.first_number);
      stated.second_number = decimal(stated.second_number);
      for (const practice of [].concat(draft.place_value_trade_practice)) { practice.first_number = decimal(practice.first_number); practice.second_number = decimal(practice.second_number); }
    } })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual([result.rejected, result.adjustments], [[], []]);
  assert.deepEqual([result.cards[0].content.a, result.cards[0].content.b, result.cards[0].content.places.map((place) => place.place)], [8200, 3750, [0, -1, -2]]);
  assert.deepEqual(result.tasks.map(([kind, start, answer]) => [kind, start && Object.values(start).slice(0, 2), answer]), [["card_fact", [9300, 4680], null], ["numeric_answer", null, "4.62"]]);
});

// Review of #215: with the old example refusal gone, a second card stated exactly as the question was merged into the
// first card by identity (a focus), its targets played the question's own columns, nothing was recorded, and the facts
// disagreed with the board. A card moved by targets that the outline plans as its own course visual is always its own card.
test("a second card stated exactly as the question is drawn as its own card: its targets play it, the facts and the judge see two cards", () => {
  const result = generate(`
    const plan = sp.placeValueTradePlan({ operation: "add", numbers: [3486, 2739], moves: ["next_column"] });
    plan.sections[1] = (${secondCardSectionOf})({ operation: "add", first_number: 3486, second_number: 2739 }, ["all_columns"]);
    plan.sections[2] = { purpose: "Sum up", moments: [{ narration: "Both cards.", actions: [{ action: "create", kind: "note", role: "explanation", content: { title: "3486 + 2739", items: ["6225"] }, placement: { relation: "new_region" } }] }] };
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    const log = await run(plan, { primarySecond: true, keep: true });
    const { judgePlaceValueTrade } = await import(${here("../scripts/place-value-trade-judge.mjs")});
    log.verdict = log.lesson ? judgePlaceValueTrade({ id: "PT-01", expect: { operation: "add", numbers: ["3486", "2739"], result: "6225" } }, log.lesson) : undefined;
    const third = log.prompts[log.requests.indexOf("lesson-plan-section3")];
    log.third = third ? JSON.parse(third).visuals_for_section.filter((visual) => visual.capability === "place_value_trade").map((visual) => [visual.course_visual, visual.columns_finished, visual.every_column_finished ?? false]) : undefined;
    delete log.lesson;
    // Times-ten, the same since #206: a second card stating the question is its own card too.
    const tt = sp.timesTenPlan({ question: { kind: "count", amount: 3, unit: "tenths", asked_unit: "thousandths" }, moves: ["next_unit"] });
    tt.sections[1] = { purpose: "Again", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "place_value_times_ten" }], moments: [
      { narration: "Another card.", actions: [{ action: "create", kind: "visual", role: "main_visual", content: { capability: "place_value_times_ten", parameters: { times_ten_question: { kind: "count", amount: 3, unit: "tenths", asked_unit: "thousandths" } } }, placement: { relation: "new_region" }, reusable_item: 1 }] },
      { narration: "Watch.", actions: [{ action: "card_move", card: { section: 2, item: 1 }, to: "unit_asked", timing: "during_speech" }] },
    ] };
    const compiled = api.compileAndValidateLessonPlan(tt, { language: "en-US" });
    log.timesTen = compiled.lesson.steps.flatMap((step) => step.beats.flatMap((beat) => beat.actions)).filter((action) => action.do === "write" && action.kind === "place_value_times_ten").map((action) => action.as);
    console.log(JSON.stringify(log));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual([result.rejected, result.changed], [[], []]);
  // Two cards on the board; the second binds its own columns finished, which section 2's target plays to the answer.
  assert.equal(result.cards.length, 2);
  assert.deepEqual(result.cards[1].content.bindings.map((binding) => binding.target), ["finished"]);
  assert.deepEqual(result.moved.map(([step, variable, value]) => [step, variable.slice(0, 10), value]), [
    [1, "section_01", 1],
    [2, "section_02", 1], [2, "section_02", 2], [2, "section_02", 3], [2, "section_02", 4],
  ]);
  assert.equal(result.adjustments.some(([, , , reason]) => reason === "card_target_reached"), false, JSON.stringify(result.adjustments));
  // Section 3 is told each card as it stands: the first after one column, the second with every column finished.
  assert.deepEqual(result.third, [[1, 1, false], [2, 4, true]]);
  // The judge sees the second card and counts it: its example is the question's.
  assert.deepEqual(result.verdict.second_cards.map((each) => each.example), ["3486 + 2739"]);
  assert.ok(result.verdict.checks.some((check) => !check.pass && /its example differs from the question and the practice/u.test(check.check)), JSON.stringify(result.verdict.checks.filter((check) => !check.pass)));
  assert.equal(result.timesTen.length, 2);
});
