// The place-value compare recipe (OLL decision 0029, need 35P-06): comparing two numbers by place, from the largest
// place down. A trial, off by default. Since 2026-11-28 (owner: components define explicit inputs) the card takes no
// lesson numbers: the model states the question (`place_value_compare_question`: the two numbers as written, as text,
// 0.70 keeping its zero), moves the card's own "compared" by targets on it (`place_value_compare_moves`: next_place,
// to_sign, start_over; no target carries a value, so no demonstration stops on a value the model wrote) and, when it
// gives one, writes the practice pair on the card (`place_value_compare_practice`). A question the card cannot show
// takes the card out of its section, recorded, never asked again; a practice the card cannot set drops that task
// alone; a lesson has one compare card (a later one planned goes at the outline, recorded). Every development case,
// stated, compiles and passes the judge in both languages.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const CASES = JSON.parse(readFileSync(new URL("../testsuite/place-value-compare-dev-cases.json", import.meta.url), "utf8")).cases;
const short = (name) => name.replace(/^section_0\d_moment_0\d_item_0\d_/u, "");
const CARD_VARIABLES = ["a", "b", "a_decimals", "b_decimals", "compared", "marked", "signed"];

/** Runs a script in its own process with the trial on. */
function withTrial(script, trial = "") {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: trial },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
  }));
}

// One lesson per entry: [id, comparePlan options, language, judge case or null], compiled through the full OLL
// validation; the result keeps the lesson, the program's adjustments and the judge's verdict.
const compileScript = (entries, mutate = "") => `
  const api = await import(${here("../lesson-plan.js")});
  const { comparePlan } = await import(${here("./sample-plans.mjs")});
  const { judgePlaceValueCompare } = await import(${here("../scripts/place-value-compare-judge.mjs")});
  const out = {};
  for (const [id, options, language, item] of ${JSON.stringify(entries)}) {
    try {
      const plan = comparePlan(options);
      ${mutate}
      const compiled = api.compileAndValidateLessonPlan(plan, { language });
      out[id] = { lesson: compiled.lesson, adjustments: compiled.program_adjustments, view: compiled.view_adjustments, verdict: item ? judgePlaceValueCompare(item, compiled.lesson) : undefined };
    } catch (error) {
      out[id] = { error: error.code, path: error.path, message: error.message, capability: error.capability };
    }
  }
  console.log(JSON.stringify(out));
`;
const animated = (lesson) => lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.do === "animate").map((action) => action.value);

/**
 * A stubbed generation run of a compare plan (the model's replies are fixed lesson plans, in the model's format):
 * `reply(request, draft)` may change a reply, `outlineHabit(outline, drafts)` the outline as a model may plan it.
 */
const generate = (body, trials = "place_value_compare") => withTrial(`
  const api = await import(${here("../lesson-plan.js")});
  const sp = await import(${here("./sample-plans.mjs")});
  const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
  const { judgePlaceValueCompare } = await import(${here("../scripts/place-value-compare-judge.mjs")});
  const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
  const run = async (plan, { reply, request = "Is 0.7 the same as 0.70?", language = "en-US", outlineHabit, item } = {}) => {
    const compatible = sp.makeSamplePlanModelCompatible(plan);
    const drafts = compatible.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: compatible.version, moments, student_activities }, compatible));
    const outline = H.stagedOutline(compatible, drafts);
    outlineHabit?.(outline, drafts);
    const log = { requests: [], prompts: [], rejected: [], adjustments: [] };
    try {
      const generated = await api.generateLessonPlanWithModel(async (next) => {
        log.requests.push(next.label + (next.section ?? "") + (next.part === "practice" ? "-practice" : ""));
        log.prompts.push(next.prompt);
        if (log.requests.length > 12) throw new Error("too many requests");
        if (next.part === "practice") return JSON.stringify({ answer_activities: [] });
        if (next.label === "lesson-plan-bootstrap") return H.bootstrapModelResponse(next, outline, H.bootstrapSectionFromExact(outline, structuredClone(reply?.(next, drafts[0]) ?? drafts[0])));
        const draft = structuredClone(drafts[next.section - 1]);
        return JSON.stringify(reply?.(next, draft) ?? draft);
      }, { turn_id: "compare", learner_request: request, language }, {
        max_attempts_per_part: 3,
        on_rejected_part: (part) => log.rejected.push([part.label + (part.section ?? ""), part.error.code, part.error.message.slice(0, 300)]),
        on_program_adjustment: (adjustment) => { log.adjustments.push([adjustment.kind, adjustment.section, adjustment.capability ?? null, adjustment.reason]); (log.details ??= []).push(adjustment.detail ?? ""); },
      });
      log.lesson = generated.lesson;
    } catch (caught) { log.error = caught.message.slice(0, 400); }
    const actions = log.lesson ? log.lesson.steps.flatMap((step, at) => step.beats.flatMap((beat) => beat.actions.map((action) => ({ ...action, step: at + 1 })))) : [];
    log.cards = actions.filter((action) => action.do === "write" && action.kind === "place_value_compare").map((action) => ({ step: action.step, content: action.content }));
    log.moved = actions.filter((action) => action.do === "animate").map((action) => action.value);
    log.replays = log.lesson ? log.lesson.steps.flatMap((step, at) => step.beats.flatMap((beat) => (beat.start?.kind === "replay" ? [at + 1] : []))) : [];
    log.variables = (log.lesson?.lesson.variables ?? []).map((variable) => variable.as);
    log.tasks = (log.lesson?.lesson.tasks ?? []).map((task) => [task.completion.kind, task.start?.values ?? null]);
    if (item && log.lesson) log.verdict = judgePlaceValueCompare(item, log.lesson);
    delete log.lesson;
    return log;
  };
  ${body}
`, trials);

// A practice pair per development case: another pair the card takes, never the question's (in either order).
const PRACTICE = {
  "PC-01": ["5602", "5620"], "PC-02": ["52734", "52743"], "PC-03": ["7284", "7248"], "PC-04": ["100050", "99999"], "PC-05": ["100200", "99800"],
  "PC-06": ["345612", "345216"], "PC-07": ["607198", "607912"], "PC-08": ["0.6", "0.58"], "PC-09": ["0.36", "0.306"], "PC-10": ["0.48", "0.5"],
  "PC-11": ["4.07", "4.7"], "PC-12": ["10.5", "8.96"], "PC-13": ["7.08", "7.8"], "PC-14": ["0.40", "0.4"], "PC-15": ["2.50", "2.5"],
};

test("place_value_compare is offered by default since 2026-11-29 (owner); the card takes no lesson numbers and its guidance says so", () => {
  assert.equal(api.TRIAL_RECIPES.includes("place_value_compare"), false);
  assert.equal(api.RECIPE_CATALOG_ORDER.at(-4), "place_value_compare"); // the figure follows since 2026-12-03, the two components built on it since 2026-12-04
  assert.ok(api.OFFERED_RECIPES.includes("place_value_compare"));
  assert.ok(api.LESSON_PLAN_CAPABILITY_NAMES.includes("place_value_compare"));
  assert.equal(api.RECIPE_PLUGIN.place_value_compare, "math");
  const offered = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const entry = api.LESSON_PLAN_CAPABILITY_REGISTRY.place_value_compare;
    console.log(JSON.stringify({ offered: api.OFFERED_RECIPES, entry, hooks: Object.keys(api.RECIPE_HOOKS.place_value_compare), schema: api.RECIPE_SCHEMA_PROPERTIES.place_value_compare,
      order: api.SCHEMA_PROPERTY_ORDER.slice(-21, -20) /* the figure's property, its implementations' eleven and the data chart's eight follow it */, line: api.recipeGuidance("number_line_compare", api.LESSON_PLAN_CAPABILITY_NAMES) }));
  `);
  const { entry } = offered;
  assert.equal(offered.offered.at(-4), "place_value_compare");
  // No lesson numbers, no program number, no minimum, no written decimals read from the outline (owner, 2026-11-28).
  assert.deepEqual([entry.number_inputs, entry.numbers_in_parameters, entry.program_number_inputs, entry.min_lesson_numbers, entry.wrong_number_moves, entry.number_roles, entry.keeps_written_decimals],
    [[], true, undefined, undefined, undefined, undefined, undefined]);
  assert.deepEqual([entry.one_card_per_lesson, entry.second_card, entry.binds_many_variables, entry.student_controls], [true, undefined, true, []]);
  assert.deepEqual(offered.hooks, ["planned_variables"]);
  assert.deepEqual(entry.card_moves, { collection: "place_value_compare_moves", target: "compared", targets: ["next_place", "to_sign", "start_over"], restart: "start_over" });
  assert.deepEqual(entry.card_practice, { collection: "place_value_compare_practice", properties: { first: { type: "string", maxLength: 16 }, second: { type: "string", maxLength: 16 } } });
  assert.deepEqual(offered.schema.place_value_compare_question, { type: "object", properties: { first: { type: "string", maxLength: 16 }, second: { type: "string", maxLength: 16 } }, required: ["first", "second"] });
  assert.deepEqual(offered.order, ["place_value_compare_question"]);
  const guidance = entry.model_guidance;
  for (const said of ["这张卡片不用 outline 的 numbers", "一课只用一张这种卡片", "place_value_compare_question", "照题目的写法写成文字", "0.50 写 \"0.50\"，0.5 写 \"0.5\"",
    "place_value_compare_moves", "next_place", "to_sign", "start_over", "决定大小的那一位比完后，还要再走一步才选好符号", "讲到结论时写 to_sign",
    "练习：要留练习时写一道 place_value_compare_practice", "不写 >、<、="]) {
    assert.ok(guidance.includes(said), said);
  }
  assert.match(guidance, /练习的数是孩子课后自己做的：课上可以说“课后试试……”，但不讲它怎么做、不写出它的算式、不说它的答案，outline 也不为它安排一节。/u);
  // Nothing of the old positional form is left (five roles, compared written as a value, a mantissa to write).
  for (const gone of ["五个角色", "compared 写0", "动画的最后一个值写8", "mantissa", "card_activities", "practice_first"]) assert.equal(guidance.includes(gone), false, gone);
  assert.ok(!/滑块|slider|拖|按钮|一样」|不一样」|Same|Different/u.test(guidance), "the guidance names no control");
  // Tracked, not capped (owner, 2026-11-24).
  console.log(`compare guidance: ${Buffer.byteLength(guidance)} B`);
  // Beside the card the number line does not take comparing by place; in a request not offering the card its text is unchanged.
  assert.ok(offered.line.includes("按数位比大小") && offered.line.includes("不用数轴"));
  assert.equal(api.recipeGuidance("number_line_compare", api.LESSON_PLAN_CAPABILITY_NAMES.filter((name) => name !== "place_value_compare")), "数轴比较两个数：两个数值各画一点（2/3 和 3/5 也能画）");
});

test("the schemas: a request not offering the card has nothing of it; one offering it, the question, the card's moves and its practice", () => {
  const capture = `
    const api = await import(${here("../lesson-plan.js")});
    const offered = OFFERED;
    const bootstrap = offered ? api.buildLessonPlanBootstrapJsonSchema(1, offered) : api.buildLessonPlanBootstrapJsonSchema(1);
    // The fragments as the first request carries them: each key with its value (the provider's budget counts these).
    const found = {};
    const walk = (value) => { if (Array.isArray(value)) return value.forEach(walk); if (!value || typeof value !== "object") return;
      for (const [key, child] of Object.entries(value)) { if (key.startsWith("place_value_compare_")) found[key] = Buffer.byteLength(JSON.stringify({ [key]: child })) - 1; walk(child); } };
    walk(bootstrap);
    console.log(JSON.stringify({ text: JSON.stringify(bootstrap), found }));
  `;
  const without = JSON.stringify(api.LESSON_PLAN_CAPABILITY_NAMES.filter((name) => name !== "place_value_compare"));
  const off = withTrial(capture.replace("OFFERED", without));
  for (const name of ["place_value_compare", "next_place", "to_sign"]) assert.equal(off.text.includes(name), false, name);
  const on = withTrial(capture.replace("OFFERED", "undefined"));
  for (const name of ['"place_value_compare_question"', '"place_value_compare_moves"', '"place_value_compare_practice"', '"next_place"', '"start_over"']) assert.ok(on.text.includes(name), name);
  // Measured as inlinedSchemaBytes counts (minified, in place: key and value): the question 177, the moves 346, the practice
  // 415 (one object since the paid run on d1e16fd; 440 as a list).
  assert.deepEqual(on.found, { place_value_compare_question: 177, place_value_compare_moves: 346, place_value_compare_practice: 415 });
});

test("every development case, stated, compiles as stated and passes the judge, in English and in Chinese", () => {
  const served = CASES.filter((item) => !item.expect.forbid);
  assert.equal(served.length, 15);
  const entries = served.flatMap((item) => ["en-US", "zh-CN"].map((language) => [`${item.id} ${language}`, { numbers: item.expect.numbers, practice: PRACTICE[item.id] }, language, item]));
  const result = withTrial(compileScript(entries));
  for (const [id, , language] of entries) {
    assert.ok(!result[id].error, `${id}: ${result[id].message}`);
    assert.deepEqual(result[id].verdict.checks.filter((check) => !check.pass), [], id);
    // The ideal lesson compares to the sign and leaves the learner a task on the card.
    assert.deepEqual(result[id].verdict.notes.filter((note) => !note.pass), [], id);
    assert.deepEqual([result[id].verdict.moved, result[id].verdict.before_sign], [true, undefined], id);
    assert.deepEqual(result[id].adjustments, [], id);
    // Only the card's own seven variables, in every lesson, none with a control.
    const variables = result[id].lesson.lesson.variables;
    assert.deepEqual(variables.map((variable) => short(variable.as)), CARD_VARIABLES, id);
    assert.deepEqual(variables.filter((variable) => variable.control), [], id);
    const write = result[id].lesson.steps[0].beats[0].actions[0];
    assert.equal(write.kind, "place_value_compare", id);
    assert.equal(write.content.language, language === "zh-CN" ? "zh-CN" : undefined, id);
  }
  // 0.7 and 0.70: the written zero reaches the card, and the practice 0.40 and 0.4 sets its own.
  const equal = result["PC-14 en-US"].lesson;
  const card = equal.steps[0].beats[0].actions[0].content;
  assert.deepEqual([card.a, card.b, card.a_decimals, card.b_decimals], [700, 700, 1, 2]);
  const start = equal.lesson.tasks[0].start.values;
  assert.deepEqual(Object.fromEntries(Object.entries(start).map(([key, value]) => [short(key), value])), { a: 400, b: 400, a_decimals: 2, b_decimals: 1, compared: 0, marked: 0, signed: 0 });
  // Each variable spans the card's whole range, so a practice written in any section starts it without a change.
  assert.deepEqual(equal.lesson.variables.map((variable) => [short(variable.as), variable.min, variable.max]),
    [["a", 0, 9_999_999_999], ["b", 0, 9_999_999_999], ["a_decimals", 0, 3], ["b_decimals", 0, 3], ["compared", 0, 8], ["marked", 0, 7], ["signed", 0, 1]]);
});

test("a number as written: commas, full-width digits and spaces are read; the stated order and spelling are drawn", () => {
  const result = withTrial(compileScript([
    ["commas", { numbers: ["7,284", " 7,248 "] }, "en-US", null],
    ["full-width", { numbers: ["０.７０", "０.７"] }, "zh-CN", null],
    ["order", { numbers: ["4.3", "4.300"] }, "en-US", null],
  ]));
  const card = (id) => { const content = result[id].lesson.steps[0].beats[0].actions[0].content; return [content.a, content.b, content.a_decimals, content.b_decimals]; };
  for (const id of Object.keys(result)) assert.ok(!result[id].error, `${id}: ${result[id].message}`);
  assert.deepEqual(card("commas"), [7_284_000, 7_248_000, 0, 0]);
  assert.deepEqual(card("full-width"), [700, 700, 2, 1]);
  assert.deepEqual(card("order"), [4300, 4300, 1, 3]);
});

test("the demonstration is targets on the card: one place at a time, on to the sign, from the start again; a target reached plays nothing", () => {
  const result = withTrial(compileScript([
    // 4,530 and 4,503: thousands, hundreds, tens (decides), then the sign at 4.
    ["places", { numbers: ["4530", "4503"], moves: ["next_place", "next_place", "next_place", "to_sign"] }, "en-US", null],
    ["sign", { numbers: ["4530", "4503"], moves: ["to_sign"] }, "en-US", null],
    // next_place on the deciding place does not choose the sign (lead, 2026-11-28): the card rests decided, unsigned.
    ["rests", { numbers: ["4530", "4503"], moves: ["next_place", "next_place", "next_place"] }, "en-US", null],
    ["reached", { numbers: ["4530", "4503"], moves: ["to_sign", "next_place", "to_sign"] }, "en-US", null],
    ["again", { numbers: ["0.7", "0.70"], moves: ["to_sign", "start_over", "to_sign"] }, "zh-CN", null],
    ["none", { numbers: ["4530", "4503"], moves: [] }, "en-US", null],
  ]));
  for (const id of Object.keys(result)) assert.ok(!result[id].error, `${id}: ${result[id].message}`);
  assert.deepEqual(animated(result.places.lesson), [1, 2, 3, 4]);
  assert.deepEqual(animated(result.sign.lesson), [4], "one animation to the sign: the player sets each place a step apart");
  assert.deepEqual(animated(result.rests.lesson), [1, 2, 3]);
  assert.deepEqual(animated(result.reached.lesson), [4]);
  assert.deepEqual(result.reached.view.map((each) => each.reason), ["card_target_reached", "card_target_reached"]);
  // A replay lays the card fresh again: the card's demonstration fields back to their start; then to the sign once more.
  const beats = result.again.lesson.steps[0].beats;
  const replay = beats.find((beat) => beat.start?.kind === "replay");
  assert.deepEqual(replay.start.variables.map(short), ["compared", "marked", "signed"]);
  assert.deepEqual(animated(result.again.lesson), [4, 4]);
  assert.deepEqual(animated(result.none.lesson), []);
  // A target names no value: the plan refuses a target the card does not have (a model cannot write an end value).
  const wrong = withTrial(compileScript([["value", { numbers: ["4530", "4503"], moves: ["8"] }, "en-US", null]]));
  assert.equal(wrong.value.error, "LESSON_PLAN_ANIMATION");
  assert.match(wrong.value.message, /a card's target is next_place, to_sign or start_over/u);
});

test("practice is optional: a lesson with none keeps the card, with no task", () => {
  const result = withTrial(compileScript([["none", { numbers: ["4530", "4503"] }, "en-US", null]]));
  assert.ok(!result.none.error, result.none.message);
  assert.deepEqual(result.none.lesson.lesson.tasks ?? [], []);
  assert.deepEqual(result.none.adjustments, []);
  assert.equal(result.none.lesson.steps[0].beats[0].actions[0].kind, "place_value_compare");
});

test("the practice is the learner's own pair, compared by taps to the true sign; one the card cannot set, or whose words give the sign, drops that task alone", () => {
  const result = withTrial(compileScript([
    ["plain", { numbers: ["4530", "4503"], practice: ["6281", "6218"] }, "en-US", null],
    ["numbers-only", { numbers: ["4530", "4503"], practice: ["6281", "6218"], prompt: "Compare 6,281 and 6,218." }, "en-US", null],
    ["same-pair", { numbers: ["4530", "4503"], practice: ["4530", "4503"] }, "en-US", null],
    ["reversed", { numbers: ["4530", "4503"], practice: ["4503", "4530"] }, "en-US", null],
    ["rewritten", { numbers: ["0.7", "0.70"], practice: ["0.7", "0.700"] }, "en-US", null],
    ["same-numeral", { numbers: ["4530", "4503"], practice: ["6281", "6281"] }, "en-US", null],
    ["too-wide", { numbers: ["4530", "4503"], practice: ["1234567", "0.5"] }, "en-US", null],
    ["unreadable", { numbers: ["4530", "4503"], practice: ["3/4", "0.5"] }, "en-US", null],
    ["gives", { numbers: ["4530", "4503"], practice: ["6281", "6218"], prompt: "Show that 6281 > 6218." }, "en-US", null],
    ["gives-back", { numbers: ["4530", "4503"], practice: ["6281", "6218"], hints: ["6218 < 6281 because of the tens."] }, "en-US", null],
  ]));
  for (const id of Object.keys(result)) assert.ok(!result[id].error, `${id}: ${result[id].message}`);
  const task = result.plain.lesson.lesson.tasks[0];
  assert.deepEqual(task.allowed_operations, [{ kind: "card_tap", node: "section-01-moment-01-item-01" }]);
  assert.deepEqual(task.completion, { kind: "card_fact", node: "section-01-moment-01-item-01", fact: "complete" });
  assert.deepEqual(Object.fromEntries(Object.entries(task.start.values).map(([key, value]) => [short(key), value])), { a: 6281000, b: 6218000, a_decimals: 0, b_decimals: 0, compared: 0, marked: 0, signed: 0 });
  assert.equal(task.success_message, "✓ 6,281 > 6,218: the tens decide; the places after them don't matter.");
  assert.equal(result.plain.lesson.lesson.tasks.length, 1, "no typed question after the card's task: the sign is the check");
  assert.equal(result["numbers-only"].lesson.lesson.tasks.length, 1, "the practice's numbers alone are fine to write");
  for (const [id, reason, pattern] of [
    ["same-pair", "practice_not_drawable", /the practice is the card's own question/u],
    ["reversed", "practice_not_drawable", /the same two numbers, in either order/u],
    ["rewritten", "practice_not_drawable", /written another way/u],
    ["same-numeral", "practice_not_drawable", /same_numeral/u],
    ["too-wide", "practice_not_drawable", /too_wide/u],
    ["unreadable", "practice_not_drawable", /"3\/4" is not a number the card writes/u],
    ["gives", "practice_answer_in_words", /write the sign/u],
    ["gives-back", "practice_answer_in_words", /write the sign/u],
  ]) {
    assert.deepEqual(result[id].lesson.lesson.tasks ?? [], [], id);
    assert.deepEqual(result[id].adjustments.map((each) => [each.kind, each.reason]), [["activity_removed", reason]], id);
    assert.match(result[id].adjustments[0].detail, pattern, id);
    assert.equal(result[id].lesson.steps[0].beats[0].actions[0].kind, "place_value_compare", `${id}: the card stays`);
  }
});

test("a practice field the plan cannot take (empty, missing, too long, not text) leaves that task out, recorded; never a repair", () => {
  const result = generate(`
    const out = {};
    for (const [name, change] of [["empty", (entry) => { entry.first = ""; }], ["missing", (entry) => { delete entry.second; }], ["long", (entry) => { entry.first = "1".repeat(41); }], ["number", (entry) => { entry.first = 6281; }]]) {
      const plan = sp.comparePlan({ numbers: ["4530", "4503"], practice: ["6281", "6218"] });
      out[name] = await run(plan, { reply: (request, draft) => { for (const entry of [].concat(draft.place_value_compare_practice ?? [])) change(entry); return draft; } });
    }
    console.log(JSON.stringify(out));
  `);
  for (const [name, field] of [["empty", "first"], ["missing", "second"], ["long", "first"], ["number", "first"]]) {
    const each = result[name];
    assert.equal(each.error, undefined, `${name}: ${each.error}`);
    assert.deepEqual([each.requests, each.rejected, each.tasks], [["lesson-plan-bootstrap", "lesson-plan-section2"], [], []], name);
    assert.deepEqual(each.adjustments, [["card_practice_removed", 1, null, "field_malformed"]], name);
    assert.equal(each.cards.length, 1, `${name}: the card stays`);
    assert.ok(field, name);
  }
});

test("review of #198: the words for the sign give the practice's answer too", () => {
  const words = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { comparePlan } = await import(${here("./sample-plans.mjs")});
    const out = {};
    for (const prompt of ["6281 is greater than 6218.", "6,218 is less than 6,281", "6281 大于 6218", "6218 小于 6281。", "6281 比 6218 大", "Is 6281 greater than 6218?", "Compare 6281 and 6218."]) {
      const compiled = api.compileAndValidateLessonPlan(comparePlan({ numbers: ["4530", "4503"], practice: ["6281", "6218"], prompt }), { language: "en-US" });
      out[prompt] = (compiled.lesson.lesson.tasks ?? []).length;
    }
    console.log(JSON.stringify(out));
  `);
  assert.deepEqual(Object.values(words), [0, 0, 0, 0, 0, 0, 1]);
});

test("review of #216: the sign is given away with 更/还, with \"are equal\", and between the practice's numbers written with more zeros", () => {
  const words = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { comparePlan } = await import(${here("./sample-plans.mjs")});
    const out = {};
    for (const [practice, prompt] of [
      [["0.3", "0.29"], "0.3 比 0.29 更大"], [["0.3", "0.29"], "0.29 比 0.3 还小。"], [["0.3", "0.29"], "0.30 > 0.29"], [["0.3", "0.29"], "0.29 is smaller than 0.300."],
      [["0.4", "0.40"], "0.4 and 0.40 are equal."], [["0.4", "0.40"], "0.4 和 0.40 相等"], [["0.4", "0.40"], "0.40 与 0.4 一样大"],
      // The numbers alone, or asked about, give nothing away.
      [["0.3", "0.29"], "Compare 0.3 and 0.29."], [["0.3", "0.29"], "比一比 0.3 和 0.29 哪个大"], [["0.4", "0.40"], "Are 0.4 and 0.40 equal?"], [["0.3", "0.29"], "0.305 > 0.29 is another pair."],
    ]) {
      const compiled = api.compileAndValidateLessonPlan(comparePlan({ numbers: ["4530", "4503"], practice, prompt }), { language: "zh-CN" });
      out[prompt] = (compiled.lesson.lesson.tasks ?? []).length;
    }
    console.log(JSON.stringify(out));
  `);
  assert.deepEqual(Object.values(words), [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1], JSON.stringify(words));
  // The praise is not read for the answer: it shows when the learner has chosen the true sign, the practice's last step,
  // where saying it is right (the paid run on d1e16fd, 2026-11-28). It goes alone, recorded, when it writes the other sign.
  const praise = withTrial(compileScript([
    ["right", { numbers: ["4530", "4503"], practice: ["0.3", "0.29"], praise: "对！0.3 比 0.29 更大!" }, "zh-CN", null],
    ["plain", { numbers: ["4530", "4503"], practice: ["0.3", "0.29"], praise: "Well done, you went place by place." }, "en-US", null],
    ["wrong", { numbers: ["4530", "4503"], practice: ["0.3", "0.29"], praise: "Yes: 0.3 < 0.29." }, "en-US", null],
  ]));
  const ended = (id) => [(praise[id].lesson.lesson.tasks ?? []).map((task) => task.success_message), praise[id].adjustments.map((each) => [each.kind, each.reason])];
  assert.deepEqual(ended("right"), [["对！0.3 比 0.29 更大!"], []]);
  assert.deepEqual(ended("plain"), [["Well done, you went place by place."], []]);
  // The card's own line stays when the praise goes.
  assert.deepEqual(ended("wrong"), [["✓ 0.3 > 0.29: the tenths decide; the places after them don't matter."], [["success_message_removed", "praise_states_false"]]]);
});

test("a question the card cannot show names its limit and the card, in the question's own words; none reaches OLL", () => {
  const result = withTrial(compileScript([
    ["same-numeral", { numbers: ["0.7", "0.7"] }, "en-US", null],
    ["too-wide", { numbers: ["1234567", "0.5"] }, "en-US", null],
    ["decimals", { numbers: ["0.1234", "0.5"] }, "en-US", null],
    ["unreadable", { numbers: ["-3", "2"] }, "en-US", null],
    ["eight-digits", { numbers: ["12345678", "2"] }, "en-US", null],
    // A comma groups thousands before the point and nothing else (OLL's parser drops every comma: 0,7 would be 7).
    ["decimal-comma", { numbers: ["0,7", "0,65"] }, "en-US", null],
    ["commas", { numbers: ["1,2,3", "4"] }, "en-US", null],
    ["unstated", { numbers: ["4530", "4503"], question: null }, "en-US", null],
    ["not-text", { numbers: ["4530", "4503"], question: { first: 4530, second: 4503 } }, "en-US", null],
  ]));
  for (const [id, pattern] of [
    ["same-numeral", /0\.7 and 0\.7: the same numeral twice; there is nothing to compare \(0\.7 and 0\.70 are a pair\)/u],
    ["too-wide", /more than seven columns/u],
    ["decimals", /"0\.1234" has 4 decimals: the card writes at most three/u],
    ["unreadable", /"-3" is not a number the card writes/u],
    ["eight-digits", /"12345678" is not a number the card writes: digits, at most seven before the point/u],
    ["decimal-comma", /"0,7" is not a number the card writes: a comma only groups thousands before the point/u],
    ["commas", /"1,2,3" is not a number the card writes: a comma only groups thousands/u],
    ["unstated", /states its question in place_value_compare_question \(first, second\), and this create states none/u],
    ["not-text", /first and second are the two numbers as written, as text/u],
  ]) {
    assert.deepEqual([result[id].error, result[id].capability], ["LESSON_PLAN_CARD_LIMIT", "place_value_compare"], id);
    assert.match(result[id].message, /the compare card cannot show this question: /u, id);
    assert.match(result[id].message, pattern, id);
    assert.match(result[id].path, /\.place_value_compare_question$/u, id);
  }
});

test("section facts: the card in its own terms, at the step the earlier sections compiled to; never the practice's answer", () => {
  const facts = api.SECTION_FACTS.place_value_compare;
  assert.deepEqual(facts({ section: 1, mode: "create", numbers: [], state: new Map() }), {});
  const established = { capability: "place_value_compare", parameters: { place_value_compare_question: { first: "0.7", second: "0.70" } } };
  const two = facts({ section: 2, mode: "reuse", established, numbers: [], state: new Map(), language: "en-US", card: { step: 2, practice: { first: "0.40", second: "0.4" } } }).facts;
  assert.deepEqual(two, {
    question: { first: "0.7", second: "0.70" }, pair: ["0.7", "0.70"], columns: ["Ones", "Tenths", "Hundredths"], deciding_place: null, relation: "=",
    chart_now: [
      { column: "Ones", first: 0, second: 0, marked: "=" },
      { column: "Tenths", first: 7, second: 7, marked: "=" },
      { column: "Hundredths", first: 0, second: 0 },
    ],
    next_place_does: "Hundredths: 0 and 0, the same. Every place is the same.",
    to_sign_plays: ["Hundredths: 0 and 0, the same. Every place is the same.", "So 0.7 = 0.70."],
    // Where the demonstration goes: to the sign (owner, 2026-11-27; information only).
    demonstration_to: "to_sign",
    after_class_practice: { first: "0.40", second: "0.4" },
  });
  const whole = facts({ section: 2, mode: "reuse", established: { capability: "place_value_compare", parameters: { place_value_compare_question: { first: "4530", second: "4503" } } }, numbers: [], state: new Map(), language: "zh-CN", card: { step: 9 } }).facts;
  assert.deepEqual([whole.sign_chosen, whole.deciding_place, whole.chart_now.map((column) => column.marked), "next_place_does" in whole, "after_class_practice" in whole], [">", "十位", ["=", "=", "≠", "doesn't matter"], false, false]);
  const fresh = facts({ section: 2, mode: "reuse", established: { capability: "place_value_compare", parameters: { place_value_compare_question: { first: "4530", second: "4503" } } }, numbers: [], state: new Map(), language: "en-US" }).facts;
  assert.equal(fresh.to_sign_plays.length, 4);
  assert.deepEqual(facts({ section: 2, mode: "reuse", established: { capability: "place_value_compare", parameters: { place_value_compare_question: { first: "4530", second: "4530" } } }, numbers: [], state: new Map() }), {}, "a question the card cannot show: no facts");
});

test("a stubbed generation run: no outline numbers, the card to the sign by targets, the practice; section 2 told where it stands", () => {
  const result = generate(`
    const plan = sp.comparePlan({ numbers: ["0.7", "0.70"], practice: ["0.40", "0.4"], moves: ["next_place", "to_sign"] });
    console.log(JSON.stringify(await run(plan, { item: { id: "PC-14", expect: { need: "35P-06", numbers: ["0.7", "0.70"], relation: "=", deciding_place: null } } })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"]);
  assert.deepEqual([result.rejected, result.adjustments], [[], []]);
  assert.deepEqual(result.moved, [1, 4]);
  assert.deepEqual([result.cards[0].content.a, result.cards[0].content.b, result.cards[0].content.a_decimals, result.cards[0].content.b_decimals], [700, 700, 1, 2]);
  assert.deepEqual(result.tasks.map(([kind]) => kind), ["card_fact"]);
  assert.deepEqual(result.verdict.checks.filter((check) => !check.pass), []);
  const told = JSON.parse(result.prompts[1]);
  const card = told.visuals_for_section.find((visual) => visual.capability === "place_value_compare");
  assert.deepEqual([card.sign_chosen, card.pair, card.after_class_practice], ["=", ["0.7", "0.70"], { first: "0.40", second: "0.4" }]);
  assert.deepEqual(told.course_and_section.numbers ?? [], []);
  // Section 1's record says what each target did, by course visual, in its own moment.
  const record = JSON.stringify(told.course_and_section.previous_sections);
  for (const target of ["next_place", "to_sign"]) assert.ok(record.includes(`"card_moves":[{"course_visual":1,"target":"${target}"}]`), target);
});

test("a question beyond the card in section 1: the card goes in place, the outline kept, and section 1 is written once more", () => {
  const result = generate(`
    const out = {};
    for (const [name, numbers, question] of [["same", ["0.7", "0.7"]], ["unstated", ["4530", "4503"], null]]) {
      const plan = sp.comparePlan({ numbers, question, practice: ["0.40", "0.4"] });
      out[name] = await run(plan, { reply: (request, draft) => (request.label === "lesson-plan-section" && request.section === 1 && JSON.parse(request.prompt).removed_picture
        ? { moments: [{ narration: "Line the places up.", delivery: "neutral" }], reusable_board_creates: { item_1: { moment: 1, content: { title: "By place", items: ["0.7 = 0.70"] } } } }
        : draft) });
    }
    console.log(JSON.stringify(out));
  `);
  for (const name of ["same", "unstated"]) {
    const each = result[name];
    assert.equal(each.error, undefined, `${name}: ${each.error}`);
    // One call more, never a request to write the question again, never an outline rewrite.
    assert.deepEqual(each.requests, ["lesson-plan-bootstrap", "lesson-plan-section1", "lesson-plan-section2"], name);
    assert.deepEqual(each.adjustments.filter(([kind]) => kind === "visual_removed"), [["visual_removed", 1, "place_value_compare", "card_cannot_show_question"]], name);
    assert.deepEqual(each.rejected.map(([label, code]) => [label, code]), [["lesson-plan-section1", "LESSON_PLAN_CARD_LIMIT"]], name);
    assert.deepEqual(each.cards, [], name);
    const rewritten = JSON.parse(each.prompts[each.requests.indexOf("lesson-plan-section1")]);
    assert.match(rewritten.removed_picture, /compare_by_place/u, name);
    assert.equal(rewritten.previous_validation_error, undefined, name);
  }
});

test("a lesson has one compare card: a later one planned in the outline goes there, recorded; the first stays (lead, 2026-11-28)", () => {
  const result = generate(`
    const second = (section, item) => ({ action: "create", kind: "visual", role: "main_visual", content: { capability: "place_value_compare", parameters: { place_value_compare_question: { first: "6281", second: "6218" } } }, placement: { relation: "new_region" }, reusable_item: item });
    const comparison = (outline) => { const later = outline.course_visuals[1]; later.relation = "comparison"; later.related_visual = 1; };
    const out = {};
    // In a later section: that section is written without it; no call more.
    const later = sp.comparePlan({ numbers: ["4530", "4503"], practice: ["0.40", "0.4"] });
    later.sections[1] = { purpose: "Another pair", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "place_value_compare" }], moments: [
      { narration: "Another pair.", actions: [second(2, 1)] },
      { narration: "Watch.", actions: [{ action: "card_move", card: { section: 2, item: 1 }, to: "to_sign", timing: "during_speech" }] },
    ] };
    out.later = await run(later, { outlineHabit: comparison, reply: (request, draft) => (request.section === 2
      ? { moments: [{ narration: "Back to our card.", delivery: "neutral", place_value_compare_moves: [{ course_visual: 1, compared: "start_over" }] }] }
      : draft) });
    // In section 1 beside the first: section 1 is written once more without it.
    const same = sp.comparePlan({ numbers: ["4530", "4503"] });
    same.sections[0].reusable_items.push({ kind: "board_item", board_kind: "visual", capability: "place_value_compare" });
    same.sections[0].moments.push({ narration: "Another pair.", actions: [second(1, 2)] });
    out.same = await run(same, { outlineHabit: comparison, reply: (request, draft) => {
      if (request.label !== "lesson-plan-section" || request.section !== 1) return draft;
      delete draft.course_visual_creates.visual_2;
      draft.moments = draft.moments.filter((moment) => moment.narration !== "Another pair.");
      return draft;
    } });
    // The outline lists the later card first (section 1's is the comparison): the card drawn first stays, whatever the
    // order; section 1, already lowered to its slots, is kept as written (no call more).
    const listed = sp.comparePlan({ numbers: ["4530", "4503"] });
    listed.sections[1] = { purpose: "Another pair", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "place_value_compare" }], moments: [{ narration: "Another pair.", actions: [second(2, 1)] }] };
    const renamed = (draft) => {
      draft.course_visual_creates = { visual_2: draft.course_visual_creates.visual_1 };
      for (const moment of draft.moments) for (const move of moment.place_value_compare_moves ?? []) move.course_visual = 2;
      return draft;
    };
    out.listed = await run(listed, {
      outlineHabit: (outline) => {
        outline.course_visuals.reverse();
        outline.course_visuals[0].relation = "primary"; delete outline.course_visuals[0].related_visual;
        outline.course_visuals[1].relation = "comparison"; outline.course_visuals[1].related_visual = 1;
      },
      reply: (request, draft) => (request.label === "lesson-plan-bootstrap" ? renamed(structuredClone(draft))
        : request.section === 2 ? { moments: [{ narration: "Back to our card.", delivery: "neutral" }] } : draft),
    });
    console.log(JSON.stringify(out));
  `);
  assert.equal(result.listed.error, undefined, result.listed.error);
  assert.deepEqual(result.listed.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"]);
  assert.deepEqual(result.listed.rejected, []);
  assert.deepEqual(result.listed.adjustments.filter(([kind]) => kind === "visual_removed"), [["visual_removed", 2, "place_value_compare", "one_card_per_lesson"]]);
  // The record names the card that stays by its position now: listed second, it is course visual 1.
  assert.match(result.listed.details.find((detail) => /second place_value_compare card/u.test(detail)), /course visual 1 is a second .*which stays \(now course visual 1\)/u);
  assert.deepEqual(result.listed.cards.map((card) => [card.step, card.content.a]), [[1, 4_530_000]]);
  assert.equal(result.later.error, undefined, result.later.error);
  assert.deepEqual(result.later.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"]);
  assert.deepEqual(result.later.adjustments.filter(([kind]) => kind === "visual_removed"), [["visual_removed", 2, "place_value_compare", "one_card_per_lesson"]]);
  assert.deepEqual(result.later.rejected, []);
  assert.deepEqual(result.later.cards.map((card) => [card.step, card.content.a]), [[1, 4_530_000]]);
  // The kept card is told nothing was taken from it: its section 2 replays it.
  assert.ok(JSON.parse(result.later.prompts[1]).removed_picture === undefined);
  assert.deepEqual([result.later.moved, result.later.replays], [[4], [2]]);
  assert.equal(result.same.error, undefined, result.same.error);
  assert.deepEqual(result.same.requests, ["lesson-plan-bootstrap", "lesson-plan-section1", "lesson-plan-section2"]);
  assert.deepEqual(result.same.adjustments.filter(([kind]) => kind === "visual_removed"), [["visual_removed", 1, "place_value_compare", "one_card_per_lesson"]]);
  assert.deepEqual(result.same.rejected, []);
  assert.equal(result.same.cards.length, 1);
});

test("the compile's own net: a second compare create the outline kept is withdrawn as a card limit, at its own path", () => {
  const result = withTrial(compileScript([["second", { numbers: ["4530", "4503"] }, "en-US", null]], `
    plan.sections[1].reusable_items = [{ kind: "board_item", board_kind: "visual", capability: "place_value_compare" }];
    plan.sections[1].moments.push({ narration: "Another pair.", actions: [{ action: "create", kind: "visual", role: "main_visual", content: { capability: "place_value_compare", parameters: { place_value_compare_question: { first: "6281", second: "6218" } } }, placement: { relation: "new_region" }, reusable_item: 1 }] });
  `));
  assert.deepEqual([result.second.error, result.second.capability], ["LESSON_PLAN_CARD_LIMIT", "place_value_compare"]);
  assert.match(result.second.path, /sections\[1\].*place_value_compare_question$/u);
  assert.match(result.second.message, /a lesson has one compare card, drawn earlier/u);
});

test("the budget: the card plans its seven variables, in every lesson", () => {
  const planned = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(api.RECIPE_HOOKS.place_value_compare.planned_variables([])));
  `);
  assert.equal(planned, 7);
});

test("the fixed sample (used for request hashes with the trial on) compiles through the full OLL validation", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { samplePlan, makeSamplePlanModelCompatible } = await import(${here("./sample-plans.mjs")});
    const compiled = api.compileAndValidateLessonPlan(makeSamplePlanModelCompatible(samplePlan("place_value_compare")), { language: "en-US" });
    console.log(JSON.stringify({ kinds: compiled.lesson.lesson.tasks.map((task) => task.completion.kind), adjustments: compiled.program_adjustments }));
  `);
  assert.deepEqual(result, { kinds: ["card_fact"], adjustments: [] });
});

test("a request offering the card describes it; one not offering it has nothing of it", () => {
  const capture = `
    const api = await import(${here("../lesson-plan.js")});
    let request;
    await api.generateLessonPlanWithModel(async (next) => { request = next; throw new Error("capture"); },
      { turn_id: "compare", learner_request: "Which is bigger, 0.625 or 0.7?", language: "en-US", ...(OFFERED ? { offered_recipes: OFFERED } : {}) }, { max_attempts_per_part: 1 }).catch(() => {});
    console.log(JSON.stringify({ text: JSON.stringify(request), bytes: Buffer.byteLength(request.prompt) }));
  `;
  const without = JSON.stringify(api.LESSON_PLAN_CAPABILITY_NAMES.filter((name) => name !== "place_value_compare"));
  const on = withTrial(capture.replaceAll("OFFERED", "undefined")), off = withTrial(capture.replaceAll("OFFERED", without));
  assert.ok(on.text.includes("compare_by_place"));
  assert.ok(on.text.includes("按数位比大小"));
  assert.equal(off.text.includes("place_value_compare"), false);
  console.log(`compare card: first request prompt (UTF-8 bytes) +${on.bytes - off.bytes} B (${off.bytes} -> ${on.bytes})`);
});

test("pilot 2: no card's guidance gives the model a target value or a number to repeat; the practice is a plain invitation", () => {
  const all = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(Object.fromEntries(["place_value_trade", "make_ten", "place_value_times_ten", "place_value_compare"].map((name) => [name, api.LESSON_PLAN_CAPABILITY_REGISTRY[name].model_guidance]))));
  `, "place_value_trade,make_ten,place_value_times_ten,place_value_compare");
  for (const [name, guidance] of Object.entries(all)) {
    // PC-14, pilot 2: "after class ... by setting the comparison progress to 8" echoed "the practice target is 8".
    assert.equal(/数值写(?:8|10|列数)/u.test(guidance), false, `${name}: no practice target value`);
    // Owner, 2026-11-28: the practice is a card practice, the invitation only, and only when the lesson gives one. Every
    // card here carries its own (they take no lesson numbers).
    const own = { place_value_times_ten: "times_ten_practice", place_value_trade: "place_value_trade_practice", make_ten: "make_ten_practice", place_value_compare: "place_value_compare_practice" }[name];
    assert.ok(guidance.includes(`练习：要留练习时写一道 ${own}`), `${name}: its own practice, the words invite`);
    // Its praise ends the practice and may say the answer (the paid run on d1e16fd, 2026-11-28).
    assert.match(guidance, /success_message 是孩子(?:写完最后一行|选好符号)[^。]*以后看到的话，可以说出/u, `${name}: the praise ends the practice`);
    assert.equal(/数值目标题|第五个数写|做完了几列写/u.test(guidance), false, `${name}: no number task on the card`);
  }
  assert.ok(all.place_value_compare.includes("“课后在卡片上比一比 0.3 和 0.30”"));
  assert.ok(all.place_value_compare.includes("目标只给程序用，话里不说"));
});
