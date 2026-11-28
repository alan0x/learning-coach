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
function withTrial(script, trial = "place_value_times_ten") {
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
  const run = async (plan, { reply, request = "3 tenths = ? thousandths", language = "en-US", bootstrapHabit, primarySecond } = {}) => {
    const compatible = sp.makeSamplePlanModelCompatible(plan);
    const drafts = compatible.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: compatible.version, moments, student_activities }, compatible));
    const outline = H.stagedOutline(compatible, drafts);
    // A later card planned on its own (not supporting the first), as an outline may plan a second example.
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

// ---------------------------------------------------------------------------------------------------------------------
// 2. Trial-off identity, and what the trial adds.

test("place_value_times_ten is a trial, off by default; with it on, the card takes no lesson numbers and its guidance says so", () => {
  assert.ok(api.TRIAL_RECIPES.includes("place_value_times_ten"));
  assert.equal(api.OFFERED_RECIPES.includes("place_value_times_ten"), false);
  assert.equal(api.LESSON_PLAN_CAPABILITY_NAMES.includes("place_value_times_ten"), false);
  assert.equal(api.RECIPE_PLUGIN.place_value_times_ten, "math");
  const offered = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const entry = api.LESSON_PLAN_CAPABILITY_REGISTRY.place_value_times_ten;
    console.log(JSON.stringify({ names: api.LESSON_PLAN_CAPABILITY_NAMES, entry, hooks: Object.keys(api.RECIPE_HOOKS.place_value_times_ten), schema: api.RECIPE_SCHEMA_PROPERTIES.place_value_times_ten, order: api.SCHEMA_PROPERTY_ORDER.slice(-1) }));
  `);
  const { entry } = offered;
  assert.ok(offered.names.includes("place_value_times_ten"));
  // No lesson numbers, no program number, no minimum: a lesson without practice keeps the card (owner, 2026-11-28).
  assert.deepEqual([entry.number_inputs, entry.numbers_in_parameters, entry.program_number_inputs, entry.min_lesson_numbers, entry.wrong_number_moves, entry.number_roles], [[], true, undefined, undefined, undefined, undefined]);
  assert.deepEqual(offered.hooks, ["planned_variables"]);
  assert.deepEqual([entry.second_card, entry.second_card_label], [true, undefined]);
  assert.deepEqual(entry.card_moves, { collection: "times_ten_moves", target: "counted_in", targets: ["next_unit", "unit_asked", "start_unit"] });
  assert.equal(entry.card_practice.collection, "times_ten_practice");
  assert.deepEqual(offered.schema.times_ten_question.required, ["kind", "amount", "unit", "asked_unit"]);
  assert.deepEqual(offered.order, ["times_ten_question"]);
  const guidance = entry.model_guidance;
  for (const said of ["这张卡片不用 outline 的 numbers", "times_ten_question", "times_ten_moves", "next_unit", "unit_asked", "start_unit", "times_ten_practice", "倍数题比的是相邻的两位", "课后练习可以不写"]) {
    assert.ok(guidance.includes(said), said);
  }
  // Nothing of the old positional form is left (the five numbers, a fifth number, a start unit to write).
  for (const gone of ["五个", "第五个数", "start_unit（", "unit_asked 问的单位", "practice_amount", "数值目标题"]) assert.equal(guidance.includes(gone), false, gone);
  assert.ok(!/滑块|slider|拖|按钮/u.test(guidance), "the guidance names no control");
  // Tracked, not capped (owner, 2026-11-24).
  assert.equal(Buffer.byteLength(guidance), 2853);
});

test("the schemas: with the trial off nothing of the card appears; with it on, the question, the card's moves and its practice", () => {
  const capture = `
    const api = await import(${here("../lesson-plan.js")});
    const outline = { version: "0.1", title: "t", goals: ["g"], numbers: [],
      course_visuals: [
        { capability: "place_value_times_ten", create_section: 1, use_sections: [1, 2], relation: "primary", reusable_item: 1 },
        { capability: "place_value_times_ten", create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 },
      ],
      sections: [1, 2].map(() => ({ purpose: "p", allowed_capabilities: ["place_value_times_ten"], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "place_value_times_ten" }] })),
      close: { summary: "s", focus: [{ source: "reusable", section: 1, item: 1 }] } };
    const bootstrap = JSON.stringify(api.buildLessonPlanBootstrapJsonSchema(1));
    let section2;
    try { section2 = api.buildLessonPlanSectionDraftJsonSchema(outline, 2, []); } catch (error) { section2 = { error: error.message }; }
    console.log(JSON.stringify({ bootstrap, section2 }));
  `;
  const off = withTrial(capture.replace(/const outline[\s\S]*?close: \{[^}]*\} \};/u, "const outline = undefined;").replace(/let section2;[\s\S]*?\}\n/u, "const section2 = null;\n"), "");
  for (const name of ["times_ten", "card_practice", "counted_in"]) assert.equal(off.bootstrap.includes(name), false, name);
  const on = withTrial(capture);
  for (const name of ['"times_ten_question"', '"times_ten_moves"', '"times_ten_practice"', '"next_unit"', '"thousandths"']) assert.ok(on.bootstrap.includes(name), name);
  // A later section names only the cards of the kind planned up to it; the practice only the lesson's first card.
  const moment = on.section2.properties.moments.items.properties;
  assert.deepEqual(moment.times_ten_moves.items.properties.course_visual, { enum: [1, 2] });
  assert.deepEqual(on.section2.properties.times_ten_practice.items.properties.course_visual, { enum: [1] });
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
        const amountValue = amount * 10 ** (place(unit) + 3);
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
    "times not neighbours": /a times question compares neighbouring places: hundreds and the place right of it, tens \(not ones\)/u,
    "times digit 1": /the card does not yet show a times pair whose digit is 1 \(100 and 10\)/u,
    unstated: /the times-ten card states its question in times_ten_question/u,
  };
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

test("section facts: the card in its own terms, where the targets played so far left it", () => {
  const facts = api.SECTION_FACTS.place_value_times_ten;
  assert.deepEqual(facts({ section: 1, mode: "create", numbers: [], state: new Map() }), {});
  const established = { capability: "place_value_times_ten", parameters: { times_ten_question: TENTHS } };
  const half = facts({ section: 2, mode: "reuse", established, numbers: [], state: new Map(), language: "en-US", card: { moves: ["next_unit"], practice: { amount: 5, unit: "ones" } } }).facts;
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
  const start = facts({ section: 2, mode: "reuse", established, numbers: [], state: new Map(), language: "zh-CN", card: { moves: ["unit_asked", "start_unit"] } }).facts;
  assert.deepEqual([start.counted_in_now, start.next.map((each) => each.target), start.next[0].does], [0.1, ["next_unit", "unit_asked"], "把每个十分之一拆成十个百分之一。"]);
  const times = facts({ section: 3, mode: "reuse", established: { capability: "place_value_times_ten", parameters: { times_ten_question: question("times", 7, "hundreds", "tens") } }, numbers: [], state: new Map(), language: "en-US", card: { moves: ["unit_asked"] } }).facts;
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
  const reasons = (name) => result[name].adjustments.map(([, , , reason]) => reason);
  assert.deepEqual([reasons("numbers@0"), reasons("numbers@5")], [["card_numbers_not_read"], ["card_numbers_not_read"]]);
  assert.deepEqual([reasons("animations@0"), reasons("animations@5")], [["number_not_bound_to_any_executable_visual"], ["number_not_bound_to_any_executable_visual"]]);
  assert.deepEqual([reasons("number_activities@0"), reasons("number_activities@5")], [["activity_number_not_declared"], ["activity_depends_on_number_without_an_executable_visual"]]);
  // A replay of a declared number that no picture binds replays nothing (as before); one the outline does not declare is recorded.
  assert.deepEqual([reasons("restart_numbers@0"), reasons("restart_numbers@5")], [["restart_number_not_declared"], []]);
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
