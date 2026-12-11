// The make-ten recipe (OLL decision 0027, need K2N-19): making ten to add on two ten frames. A trial, off by default.
// Owner, 2026-11-28: the component defines its data; the program never infers the question from where a number stands.
// The model states the question in the card's parameters (`make_ten_question`: first_addend, second_addend, as the
// question writes them), moves the card's own count in the bigger frame by targets on the card (`make_ten_moves`:
// next_counter, ten_made, start_over) and, when it wants one, writes the after-class practice on the card
// (`make_ten_practice`: another pair). The card takes no lesson numbers, so no animation can reach what it keeps as
// written, and a lesson without practice keeps the card. A question the card cannot show (a sum of ten or less) takes
// the card out of its section at once (`LESSON_PLAN_CARD_LIMIT`), never a request to write the question again; a
// practice it cannot set drops that task alone. Every development case's ideal lesson compiles and passes the judge in
// both languages.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const CASES = JSON.parse(readFileSync(new URL("../testsuite/make-ten-dev-cases.json", import.meta.url), "utf8")).cases;
const short = (name) => name.replace(/^section_0\d_moment_0\d_item_0\d_/u, "");

/** Runs a script in its own process with the trial on. */
function withTrial(script, trial = "") {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: trial },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
  }));
}

// One lesson per entry: [id, makeTenPlan options, language, judge case or null]. Each compiles through the full OLL
// validation; the result keeps the lesson, the program's adjustments and the judge's verdict.
const compileScript = (entries) => `
  const api = await import(${here("../lesson-plan.js")});
  const { makeTenPlan } = await import(${here("./sample-plans.mjs")});
  const { judgeMakeTen } = await import(${here("../scripts/make-ten-judge.mjs")});
  const out = {};
  for (const [id, options, language, item] of ${JSON.stringify(entries)}) {
    try {
      const compiled = api.compileAndValidateLessonPlan(makeTenPlan(options), { language });
      out[id] = { lesson: compiled.lesson, adjustments: compiled.program_adjustments, view: compiled.view_adjustments, verdict: item ? judgeMakeTen(item, compiled.lesson) : undefined };
    } catch (error) {
      out[id] = { error: error.code, path: error.path, message: error.message, capability: error.capability };
    }
  }
  console.log(JSON.stringify(out));
`;

/**
 * A stubbed generation run of a make-ten plan (the model's replies are fixed lesson plans, in the model's format):
 * `reply(request, draft)` may change a section's reply, `bootstrapHabit(first)` the bootstrap's first section. Each
 * published part's variables are kept (normalized by OLL) for the part-extension check, with the requests, prompts and
 * adjustments.
 */
const generate = (body, trials = "make_ten") => withTrial(`
  const api = await import(${here("../lesson-plan.js")});
  const sp = await import(${here("./sample-plans.mjs")});
  const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
  const { judgeMakeTen } = await import(${here("../scripts/make-ten-judge.mjs")});
  const { normalizeAuthoringLesson } = await import("octos-lesson-language");
  const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
  const run = async (plan, { reply, request = "8 + 6 by making a ten", language = "en-US", bootstrapHabit, primarySecond, outlineHabit, item } = {}) => {
    const compatible = sp.makeSamplePlanModelCompatible(plan);
    const drafts = compatible.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: compatible.version, moments, student_activities }, compatible));
    const outline = H.stagedOutline(compatible, drafts);
    // A later card planned on its own (not supporting the first), as an outline may plan a second example.
    if (primarySecond) for (const visual of outline.course_visuals.slice(1)) { visual.relation = "primary"; delete visual.related_visual; }
    // The outline as a model may write it otherwise (fewer numbers than the plan declares).
    outlineHabit?.(outline);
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
      }, { turn_id: "make-ten", learner_request: request, language }, {
        max_attempts_per_part: 3,
        on_rejected_part: (part) => log.rejected.push([part.label + (part.section ?? ""), part.error.code, part.error.message.slice(0, 300)]),
        on_program_adjustment: (adjustment) => log.adjustments.push([adjustment.kind, adjustment.section, adjustment.capability ?? null, adjustment.reason]),
        on_playable_prefix: ({ compiled }) => log.published.push(normalizeAuthoringLesson(compiled.lesson, { lessonId: "p", boardId: "b", baseRevision: 0, regionIntent: "new_topic" })[0].lesson.variables ?? []),
      });
      log.lesson = generated.lesson;
      log.plugins = generated.plugins;
    } catch (caught) { log.error = caught.message.slice(0, 400); }
    // Every variable a published part declared is declared the same in the next part.
    log.changed = log.published.slice(1).flatMap((now, k) => log.published[k].filter((before) => JSON.stringify(now.find((each) => each.as === before.as)) !== JSON.stringify(before)).map((before) => before.as));
    const actions = log.lesson ? log.lesson.steps.flatMap((step, at) => step.beats.flatMap((beat) => beat.actions.map((action) => ({ ...action, step: at + 1 })))) : [];
    log.cards = actions.filter((action) => action.do === "write" && action.kind === "make_ten").map((action) => ({ step: action.step, as: action.as, content: action.content }));
    log.lines = actions.filter((action) => action.do === "write" && action.kind === "number_line").length;
    log.moved = actions.filter((action) => action.do === "animate").map((action) => [action.step, action.variable, action.value]);
    log.tasks = (log.lesson?.lesson.tasks ?? []).map((task) => [task.completion.kind, task.start?.values ?? null]);
    log.parts = log.published.map((variables) => variables.map((variable) => variable.as));
    if (item && log.lesson) log.verdict = judgeMakeTen(item, log.lesson);
    delete log.published;
    delete log.lesson;
    return log;
  };
  ${body}
`, trials);

/** A section 2 that draws a second card on `pair`, moved by `moves`. */
const secondCardSection = (pair, moves = ["ten_made"]) => `{ purpose: "Another example", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "make_ten" }], moments: [
  { narration: "Another example.", actions: [{ action: "create", kind: "visual", role: "main_visual", content: { capability: "make_ten", parameters: { make_ten_question: { first_addend: ${pair[0]}, second_addend: ${pair[1]} } } }, placement: { relation: "new_region" }, reusable_item: 1 }] },
  ${moves.map((to) => `{ narration: "Watch.", actions: [{ action: "card_move", card: { section: 2, item: 1 }, to: "${to}", timing: "during_speech" }] }`).join(", ")}
] }`;

// ---------------------------------------------------------------------------------------------------------------------
// 1. Trial-off identity, and what the trial adds.

test("make_ten is offered by default since 2026-11-29 (owner); the card takes no lesson numbers and its guidance says so", () => {
  assert.equal(api.TRIAL_RECIPES.includes("make_ten"), false);
  assert.equal(api.RECIPE_CATALOG_ORDER.at(-6), "make_ten"); // the figure follows since 2026-12-03, the two components built on it since 2026-12-04
  assert.ok(api.OFFERED_RECIPES.includes("make_ten"));
  assert.ok(api.LESSON_PLAN_CAPABILITY_NAMES.includes("make_ten"));
  assert.equal(api.RECIPE_PLUGIN.make_ten, "math");
  const offered = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const entry = api.LESSON_PLAN_CAPABILITY_REGISTRY.make_ten;
    console.log(JSON.stringify({ offered: api.OFFERED_RECIPES, names: api.LESSON_PLAN_CAPABILITY_NAMES, entry, hooks: Object.keys(api.RECIPE_HOOKS.make_ten), schema: api.RECIPE_SCHEMA_PROPERTIES.make_ten, order: api.SCHEMA_PROPERTY_ORDER.filter((name) => name === "make_ten_question") }));
  `);
  const { entry } = offered;
  assert.equal(offered.offered.at(-6), "make_ten");
  assert.ok(offered.names.includes("make_ten"));
  // No lesson numbers, no program number, no minimum: a lesson without practice keeps the card (owner, 2026-11-28).
  assert.deepEqual([entry.number_inputs, entry.numbers_in_parameters, entry.program_number_inputs, entry.min_lesson_numbers, entry.wrong_number_moves, entry.number_roles], [[], true, undefined, undefined, undefined, undefined]);
  assert.deepEqual(offered.hooks, ["planned_variables"]);
  assert.deepEqual([entry.second_card, entry.second_card_label, entry.second_card_parameters], [true, undefined, undefined]);
  assert.deepEqual(entry.card_moves, { collection: "make_ten_moves", target: "bigger_frame", targets: ["next_counter", "ten_made", "start_over"], restart: "start_over" });
  const addends = { enum: [1, 2, 3, 4, 5, 6, 7, 8, 9] };
  assert.deepEqual(entry.card_practice, { collection: "make_ten_practice", properties: { first_addend: addends, second_addend: addends } });
  assert.deepEqual(offered.schema, { make_ten_question: { type: "object", properties: { first_addend: addends, second_addend: addends }, required: ["first_addend", "second_addend"] } });
  assert.deepEqual(offered.order, ["make_ten_question"]);
  assert.deepEqual([entry.binds_many_variables, entry.student_controls], [true, []]);
  const guidance = entry.model_guidance;
  for (const said of ["这张卡片不用 outline 的 numbers", "make_ten_question", "first_addend、second_addend，照题目写的顺序写", "卡片总是拆小数补大数",
    "make_ten_moves", "bigger_frame", "next_counter", "ten_made", "start_over", "练习：要留练习时写一道 make_ten_practice", "goal 只请孩子课后在卡片上做练习的数"]) {
    assert.ok(guidance.includes(said), said);
  }
  // The card is the sum's picture; a later section may walk the same sum on a number line, never instead of the card.
  assert.ok(guidance.includes("这道加法的画面是这张卡片；后面的节可以再用数轴把同一道加法走一遍，数轴不代替这张卡片"));
  // It answers "which number should I split" with the quick way only (owner, 2026-11-27).
  assert.ok(guidance.includes("应该拆哪个数") && guidance.includes("慢的拆法只用话说，不画"));
  // Nothing of the old positional form is left (four numbers, a fifth number to animate, the example parameters).
  for (const gone of ["依次写四个数", "第五个数", "动画到10", "example_first_addend", "card_activities", "只到9"]) assert.equal(guidance.includes(gone), false, gone);
  assert.ok(!/滑块|slider|拖|按钮/u.test(guidance), "the guidance names no control");
  // Tracked, not capped (owner, 2026-11-24).
  assert.equal(Buffer.byteLength(guidance), 2370);
});

test("the schemas: a request not offering the card has nothing of it; one offering it, the question, the card's moves and its practice", () => {
  const capture = `
    const api = await import(${here("../lesson-plan.js")});
    const outline = { version: "0.1", title: "t", goals: ["g"], numbers: [],
      course_visuals: [
        { capability: "make_ten", create_section: 1, use_sections: [1, 2], relation: "primary", reusable_item: 1 },
        { capability: "make_ten", create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 },
      ],
      sections: [1, 2].map(() => ({ purpose: "p", allowed_capabilities: ["make_ten"], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "make_ten" }] })),
      close: { summary: "s", focus: [{ source: "reusable", section: 1, item: 1 }] } };
    const offered = OFFERED;
    const bootstrap = JSON.stringify(offered ? api.buildLessonPlanBootstrapJsonSchema(1, offered) : api.buildLessonPlanBootstrapJsonSchema(1));
    let section2;
    try { section2 = api.buildLessonPlanSectionDraftJsonSchema(outline, 2, []); } catch (error) { section2 = { error: error.message }; }
    console.log(JSON.stringify({ bootstrap, section2 }));
  `;
  const without = JSON.stringify(api.LESSON_PLAN_CAPABILITY_NAMES.filter((name) => name !== "make_ten"));
  const off = withTrial(capture.replace("OFFERED", without).replace(/const outline[\s\S]*?close: \{[^}]*\} \};/u, "const outline = undefined;").replace(/let section2;[\s\S]*?\}\n/u, "const section2 = null;\n"));
  for (const name of ["make_ten", "bigger_frame", "first_addend"]) assert.equal(off.bootstrap.includes(name), false, name);
  const on = withTrial(capture.replace("OFFERED", "undefined"));
  for (const name of ['"make_ten_question"', '"make_ten_moves"', '"make_ten_practice"', '"next_counter"', '"start_over"', '"first_addend":{"enum":[1,2,3,4,5,6,7,8,9]}']) assert.ok(on.bootstrap.includes(name), name);
  // A later section names only the cards of the kind planned up to it; the practice only the lesson's first card.
  const moment = on.section2.properties.moments.items.properties;
  assert.deepEqual(moment.make_ten_moves.items.properties.course_visual, { enum: [1, 2] });
  assert.deepEqual(on.section2.properties.make_ten_practice.properties.course_visual, { enum: [1] });
  assert.deepEqual(on.section2.properties.course_visual_creates.properties.visual_2.properties.content.properties.parameters.required, ["make_ten_question"]);
});

test("a request offering the card describes it; one not offering it has nothing of it", () => {
  const capture = `
    const api = await import(${here("../lesson-plan.js")});
    let request;
    await api.generateLessonPlanWithModel(async (next) => { request = next; throw new Error("capture"); },
      { turn_id: "make-ten", learner_request: "How do I explain 8 + 6 by making a ten?", language: "en-US", ...(OFFERED ? { offered_recipes: OFFERED } : {}) }, { max_attempts_per_part: 1 }).catch(() => {});
    console.log(JSON.stringify({ text: JSON.stringify(request), bytes: Buffer.byteLength(request.prompt) }));
  `;
  const without = JSON.stringify(api.LESSON_PLAN_CAPABILITY_NAMES.filter((name) => name !== "make_ten"));
  const on = withTrial(capture.replace("OFFERED ?", "undefined ?").replace("offered_recipes: OFFERED", "offered_recipes: undefined")),
    off = withTrial(capture.replace("OFFERED ?", `${without} ?`).replace("offered_recipes: OFFERED", `offered_recipes: ${without}`));
  assert.ok(on.text.includes("make_ten_to_add"));
  assert.ok(on.text.includes("凑十（两个十格框）"));
  assert.ok(on.text.includes("make_ten_practice"), "the card-practice rule names the card's own field");
  assert.equal(off.text.includes("make_ten"), false);
  // Beside the card, the number line in steps no longer claims making ten with two one-digit numbers (MT-07); in a
  // request not offering the card its text is exactly its own guidance.
  const steps = (text) => JSON.parse(JSON.parse(text).prompt).visual_recipes.find((row) => row[0].includes("number_steps"))[2];
  assert.ok(steps(on.text).includes("题目的画面是凑十卡片，数轴分步只在卡片之后的节里作第二种看法") && !steps(on.text).includes("如凑十"));
  assert.equal(steps(off.text), api.LESSON_PLAN_CAPABILITY_REGISTRY.number_line_steps.model_guidance);
  console.log(`first request offering the card: +${on.bytes - off.bytes} B (${off.bytes} -> ${on.bytes})`);
});

// ---------------------------------------------------------------------------------------------------------------------
// 2. The stated question: every served case, drawn as stated; a question beyond the card names its limit.

// A practice pair per development case: another pair the card takes, never the question's (in either order).
const PRACTICE = {
  "MT-01": [7, 5], "MT-02": [8, 6], "MT-03": [9, 6], "MT-04": [9, 7], "MT-05": [9, 6], "MT-06": [4, 9], "MT-07": [3, 8],
  "MT-08": [5, 7], "MT-09": [8, 8], "MT-10": [7, 6], "MT-11": [5, 8], "MT-12": [7, 5], "MT-13": [9, 4], "MT-14": [9, 8], "MT-15": [6, 9],
};

test("every development case, stated as the question writes it, compiles and passes the judge, in English and in Chinese", () => {
  const served = CASES.filter((item) => !item.expect.forbid);
  assert.equal(served.length, 15);
  const entries = served.flatMap((item) => ["en-US", "zh-CN"].map((language) => [`${item.id} ${language}`, { numbers: item.expect.numbers.map(Number), practice: PRACTICE[item.id] }, language, item]));
  const result = withTrial(compileScript(entries));
  for (const [id, , language, item] of entries) {
    assert.ok(!result[id].error, `${id}: ${result[id].message}`);
    assert.deepEqual(result[id].verdict.checks.filter((check) => !check.pass), [], id);
    // The ideal lesson fills the frame, leaves the learner a task on the card and asks the row after it.
    assert.deepEqual(result[id].verdict.notes.filter((note) => !note.pass), [], id);
    assert.equal(result[id].verdict.demonstration_played, true, id);
    if (item.expect.numbers[0] !== item.expect.numbers[1]) assert.equal(result[id].verdict.pair_order, "as asked", id);
    assert.deepEqual(result[id].adjustments, [], id);
    const variables = result[id].lesson.lesson.variables;
    // The card takes no lesson numbers: only its own four variables are declared, none with a control.
    assert.deepEqual(variables.filter((variable) => /^number_\d+$/u.test(variable.as) || variable.control), [], id);
    assert.deepEqual(variables.map((variable) => short(variable.as)), ["a", "b", "filled", "moved"], id);
    const write = result[id].lesson.steps[0].beats[0].actions[0];
    assert.equal(write.kind, "make_ten", id);
    // Drawn as stated: the question's first number in the first frame (MT-06, 3 + 8, fills the second frame).
    assert.deepEqual([write.content.a, write.content.b], item.expect.numbers.map(Number), id);
    assert.equal(write.content.language, language === "zh-CN" ? "zh-CN" : undefined, id);
  }
});

test("a question the card cannot show names its limit and the card; none reaches OLL", () => {
  const result = withTrial(compileScript([
    ["under", { numbers: [6, 3], practice: [7, 5] }, "en-US"],
    ["exactly", { numbers: [7, 3], practice: [7, 5] }, "en-US"],
    // The schema's enum leaves no other number to write; a plan written by hand is checked all the same.
    ["not one digit", { numbers: [12, 3] }, "en-US"],
    ["unstated", { numbers: undefined }, "en-US"],
  ]));
  const expected = {
    under: /6 \+ 3 is less than ten: there is no ten to make \(under_ten\)/u,
    exactly: /7 \+ 3 is exactly ten.*\(exactly_ten\)/u,
    "not one digit": /12 \+ 3: each number is from 1 to 9 \(not_one_digit\)/u,
    unstated: /the make-ten card states its question in make_ten_question/u,
  };
  for (const [id, pattern] of Object.entries(expected)) {
    assert.deepEqual([result[id].error, result[id].capability], ["LESSON_PLAN_CARD_LIMIT", "make_ten"], id);
    assert.match(result[id].message, /the make-ten card cannot show this question: /u, id);
    assert.match(result[id].message, pattern, id);
  }
});

test("a question beyond the card in section 1: the card goes in place, the outline kept, and section 1 is written once more", () => {
  const result = generate(`
    const out = {};
    for (const [name, pair] of [["under", [6, 3]], ["unstated", undefined]]) {
      const plan = sp.makeTenPlan({ numbers: pair, practice: [7, 5] });
      // Written again without the card, section 1 fills the note slot it is given.
      out[name] = await run(plan, { reply: (request, draft) => (request.label === "lesson-plan-section" && request.section === 1 && JSON.parse(request.prompt).removed_picture
        ? { moments: [{ narration: "Six and three.", delivery: "neutral" }], reusable_board_creates: { item_1: { moment: 1, content: { title: "6 + 3", items: ["9"] } } } }
        : draft) });
    }
    console.log(JSON.stringify(out));
  `);
  for (const name of ["under", "unstated"]) {
    const each = result[name];
    assert.equal(each.error, undefined, `${name}: ${each.error}`);
    // One call more, never a request to write the question again, never an outline rewrite.
    assert.deepEqual(each.requests, ["lesson-plan-bootstrap", "lesson-plan-section1", "lesson-plan-section2"], name);
    assert.deepEqual(each.adjustments.filter(([kind]) => kind === "visual_removed"), [["visual_removed", 1, "make_ten", "card_cannot_show_question"]], name);
    assert.deepEqual(each.rejected.map(([label, code]) => [label, code]), [["lesson-plan-section1", "LESSON_PLAN_CARD_LIMIT"]], name);
    assert.deepEqual(each.cards, [], name);
    const rewritten = JSON.parse(each.prompts[each.requests.indexOf("lesson-plan-section1")]);
    assert.match(rewritten.removed_picture, /make_ten_to_add/u, name);
    assert.equal(rewritten.previous_validation_error, undefined, name);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 3. The demonstration: targets on the card.

test("the demonstration is targets on the card: one more counter, the ten made, the start again; a target reached plays nothing", () => {
  const result = withTrial(compileScript([
    ["straight", { numbers: [8, 6] }, "en-US"],
    ["one by one", { numbers: [6, 5], moves: ["next_counter", "next_counter", "next_counter", "next_counter"] }, "zh-CN"],
    ["partway", { numbers: [8, 6], moves: ["next_counter"] }, "en-US"],
    ["reached", { numbers: [8, 6], moves: ["ten_made", "next_counter"] }, "en-US"],
    ["again", { numbers: [8, 6], moves: ["ten_made", "start_over", "ten_made"] }, "en-US"],
    ["second bigger", { numbers: [3, 8], moves: ["next_counter", "ten_made"] }, "en-US"],
    ["still", { numbers: [8, 6], moves: [] }, "en-US"],
  ]));
  const played = (id) => result[id].lesson.steps[0].beats.map((beat) => [beat.start?.variables?.map(short) ?? null, beat.actions.map((action) => (action.do === "animate" ? [short(action.variable), action.value] : action.do))]);
  for (const id of Object.keys(result)) assert.ok(!result[id].error, `${id}: ${result[id].message}`);
  assert.deepEqual(played("straight").slice(1), [[null, [["filled", 10]]]]);
  assert.deepEqual(played("one by one").slice(1), [[null, [["filled", 7]]], [null, [["filled", 8]]], [null, [["filled", 9]]], [null, [["filled", 10]]]]);
  assert.deepEqual(played("partway").slice(1), [[null, [["filled", 9]]]]);
  assert.deepEqual(played("reached").slice(1), [[null, [["filled", 10]]], [null, ["focus"]]]);
  assert.ok(result.reached.view.some((each) => each.reason === "card_target_reached"), JSON.stringify(result.reached.view));
  // Start over: the replay lays the card fresh (its own variables only), then it plays to the ten once more.
  assert.deepEqual(played("again").slice(1), [[null, [["filled", 10]]], [["filled", "moved"], ["focus"]], [null, [["filled", 10]]]]);
  assert.deepEqual(played("second bigger").slice(1), [[null, [["filled", 9]]], [null, [["filled", 10]]]]);
  assert.deepEqual(played("still").length, 1);
  // The card is the program's: the pair as stated, the count fresh at the bigger number, every binding its own variable.
  const write = result["second bigger"].lesson.steps[0].beats[0].actions[0];
  assert.deepEqual([write.content.a, write.content.b, write.content.filled, write.content.moved], [3, 8, 8, 0]);
  assert.deepEqual(write.content.bindings.map((binding) => binding.target), ["a", "b", "filled", "moved"]);
  const ranges = Object.fromEntries(result["second bigger"].lesson.lesson.variables.map((variable) => [short(variable.as), [variable.initial, variable.min, variable.max]]));
  assert.deepEqual(ranges, { a: [3, 1, 9], b: [8, 1, 9], filled: [8, 0, 10], moved: [0, 0, 4] });
});

test("a target in the card's own moment plays no earlier than the card is written; a target before its card is left out", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { makeTenPlan } = await import(${here("./sample-plans.mjs")});
    const same = makeTenPlan({ numbers: [8, 6], moves: [] });
    same.sections[0].moments[0].actions[0].timing = "after_speech";
    same.sections[0].moments[0].actions.push({ action: "card_move", card: { section: 1, item: 1 }, to: "ten_made", timing: "before_speech" });
    // The card drawn in moment 2; moment 1 names it first.
    const before = makeTenPlan({ numbers: [8, 6], moves: [] });
    const create = before.sections[0].moments[0].actions[0];
    before.sections[0].moments = [{ narration: "First.", actions: [{ action: "card_move", card: { section: 1, item: 1 }, to: "ten_made" }] }, { narration: "The card.", actions: [create] }];
    // A target the card does not have (another card's) is refused at the plan, with the card's own targets.
    const other = makeTenPlan({ numbers: [8, 6], moves: ["unit_asked"] });
    const out = {};
    for (const [name, plan] of [["same", same], ["before", before], ["other", other]]) {
      try {
        const compiled = api.compileAndValidateLessonPlan(plan, { language: "en-US" });
        out[name] = { beats: compiled.lesson.steps[0].beats.map((beat) => beat.actions.map((action) => [action.do, action.when ?? null])), view: compiled.view_adjustments.map((each) => each.reason) };
      } catch (error) { out[name] = { error: error.message }; }
    }
    console.log(JSON.stringify(out));
  `);
  assert.equal(result.same.error, undefined, result.same.error);
  assert.deepEqual(result.same.beats[0].filter(([kind]) => kind === "animate").map(([, when]) => when), ["after_speech"]);
  assert.equal(result.before.error, undefined, result.before.error);
  assert.ok(result.before.view.includes("card_move_left_out"));
  assert.match(result.other.error, /a card's target is next_counter, ten_made or start_over/u);
});

// ---------------------------------------------------------------------------------------------------------------------
// 4. The practice: optional; another pair the card takes; one the card cannot set goes alone.

test("practice is optional: a lesson with none keeps the card, with no task", () => {
  const result = withTrial(compileScript([["none", { numbers: [8, 6] }, "en-US", { id: "MT-01", expect: { need: "K2N-19", numbers: ["8", "6"] } }]]));
  assert.ok(!result.none.error, result.none.message);
  assert.deepEqual(result.none.lesson.lesson.tasks ?? [], []);
  assert.equal(result.none.lesson.steps[0].beats[0].actions[0].kind, "make_ten");
  // Still the same four variables: a practice written later changes none.
  assert.deepEqual(result.none.lesson.lesson.variables.map((variable) => short(variable.as)), ["a", "b", "filled", "moved"]);
  assert.deepEqual(result.none.verdict.checks.filter((check) => !check.pass), []);
});

test("the practice is the learner's own pair, made ten by taps; then the row of four blanks the card's pair gives", () => {
  const result = withTrial(compileScript([
    ["en", { numbers: [8, 6], practice: [7, 5] }, "en-US"],
    ["zh", { numbers: [4, 9], practice: [3, 8] }, "zh-CN"],
    // Words that write the practice's sum give it away: the task is dropped and recorded, the lesson kept.
    ["leak", { numbers: [8, 6], practice: [7, 5], prompt: "Make a ten: 7 + 5 = 12." }, "en-US"],
    ["leak-hint", { numbers: [4, 9], practice: [3, 8], hints: ["和是１１。"] }, "zh-CN"],
    // The praise is not: it shows on the row that ends the practice, where the sum is right (the paid run on d1e16fd).
    ["leak-praise", { numbers: [8, 6], practice: [7, 5], praise: "Yes: 7 + 5 = 12!" }, "en-US"],
    // Praise whose sum is false goes alone, recorded; the practice stays.
    ["false-praise", { numbers: [8, 6], practice: [7, 5], praise: "Yes: 7 + 5 = 13!" }, "en-US"],
    ["praise", { numbers: [8, 6], practice: [7, 5], praise: "You filled the frame!" }, "en-US"],
    // Writing the pair, or ten, is fine.
    ["pair-words", { numbers: [8, 6], practice: [7, 5], prompt: "Now make a ten with 7 + 5: fill the 7's frame to 10." }, "en-US"],
    // A model's typed question by the card stays as written.
    ["typed", { numbers: [8, 6], practice: [7, 5], typed: true }, "en-US"],
  ]));
  const [task, row] = result.en.lesson.lesson.tasks;
  const card = task.completion.node;
  assert.deepEqual(task.allowed_operations, [{ kind: "card_tap", node: card }]);
  assert.deepEqual(task.completion, { kind: "card_fact", node: card, fact: "complete" });
  // The practice starts fresh on its own pair: the count at its bigger number, nothing moved.
  const values = Object.entries(task.start.values).map(([name, value]) => [short(name), value]);
  assert.deepEqual([task.start.kind, values], ["practice", [["a", 7], ["b", 5], ["filled", 7], ["moved", 0]]]);
  // Then the row, anchored on the card, written by OLL's makeTenRow: the part beside the 7 makes ten.
  assert.equal(row.as, `${task.as}-2`);
  assert.deepEqual([row.prompt, row.anchor, row.allowed_operations, row.success_message], ["Write it as a number sentence.", card, [{ kind: "row_entry" }], "7 + 5 = 7 + 3 + 2 = 10 + 2 = 12"]);
  assert.deepEqual(row.completion.parts, [
    { text: "7 + 5 = 7 +" }, { blank: { as: "to-ten", answer: "3", label: "to make ten" } }, { text: "+" }, { blank: { as: "rest", answer: "2" } },
    { text: "= 10 +" }, { blank: { as: "ones", answer: "2" } }, { text: "=" }, { blank: { as: "total", answer: "12" } },
  ]);
  assert.deepEqual(row.hints, ["Read the full frame first, then the other one."]);
  const [, zhRow] = result.zh.lesson.lesson.tasks;
  assert.deepEqual([zhRow.prompt, zhRow.completion.parts.filter((part) => part.blank).map((part) => part.blank.answer), zhRow.completion.parts[3].blank.label], ["写成算式。", ["1", "2", "1", "11"], "凑成十"]);
  // The hint follows the row's order: with the bigger number second (3 + 8 = 1 + 2 + 8), the ones left come first.
  assert.deepEqual(zhRow.hints, ["先读另一框剩下的，再读满十的那一框。"]);
  for (const id of ["leak", "leak-hint"]) {
    assert.deepEqual(result[id].lesson.lesson.tasks, undefined, id);
    assert.deepEqual(result[id].adjustments.map((adjustment) => [adjustment.kind, adjustment.reason]), [["activity_removed", "practice_answer_in_words"]], id);
  }
  assert.deepEqual(result["pair-words"].lesson.lesson.tasks.map((each) => each.completion.kind), ["card_fact", "numeric_row"]);
  // The model's praise ends the practice: on the row (in place of the card's own line), never on the tap before it.
  const ends = (id) => result[id].lesson.lesson.tasks.map((each) => each.success_message ?? null);
  assert.deepEqual([ends("praise"), result.praise.adjustments], [[null, "You filled the frame!"], []]);
  assert.deepEqual([ends("leak-praise"), result["leak-praise"].adjustments], [[null, "Yes: 7 + 5 = 12!"], []]);
  assert.deepEqual(ends("false-praise"), [null, "7 + 5 = 7 + 3 + 2 = 10 + 2 = 12"]);
  assert.deepEqual(result["false-praise"].adjustments.map((each) => [each.kind, each.reason]), [["success_message_removed", "praise_false_arithmetic"]]);
  assert.deepEqual(result.typed.lesson.lesson.tasks.map((each) => [each.completion.kind, each.completion.answer]), [["card_fact", undefined], ["numeric_row", undefined], ["numeric_answer", "14"]]);
});

test("a practice the card cannot set drops that task alone, recorded; the card stays", () => {
  const result = withTrial(compileScript([
    ["under", { numbers: [8, 6], practice: [5, 4] }, "en-US"],
    ["exactly", { numbers: [8, 6], practice: [7, 3] }, "en-US"],
    ["same", { numbers: [8, 6], practice: [8, 6] }, "en-US"],
    ["swapped", { numbers: [8, 6], practice: [6, 8] }, "en-US"],
    ["not one digit", { numbers: [8, 6], practice: [12, 5] }, "en-US"],
  ]));
  for (const [id, pattern] of [
    ["under", /5 \+ 4 is less than ten/u],
    ["exactly", /7 \+ 3 is exactly ten/u],
    ["same", /the practice 8 \+ 6 is the card's own question \(the same two numbers in either order\)/u],
    ["swapped", /the practice 6 \+ 8 is the card's own question/u],
    ["not one digit", /12 \+ 5: each number is from 1 to 9/u],
  ]) {
    assert.ok(!result[id].error, `${id}: ${result[id].message}`);
    assert.deepEqual(result[id].lesson.lesson.tasks ?? [], [], id);
    assert.deepEqual(result[id].adjustments.map((each) => [each.kind, each.reason]), [["activity_removed", "practice_not_drawable"]], id);
    assert.match(result[id].adjustments[0].detail, pattern, id);
    assert.equal(result[id].lesson.steps[0].beats[0].actions[0].kind, "make_ten", `${id}: the card stays`);
  }
});

test("an addend the plan cannot take (as text, not whole, or missing) leaves that practice out, recorded; never a repair (review of #216)", () => {
  const result = generate(`
    const out = {};
    for (const [name, change] of [["text", (entry) => { entry.first_addend = "7"; }], ["fraction", (entry) => { entry.first_addend = 7.5; }], ["missing", (entry) => { delete entry.second_addend; }]]) {
      const plan = sp.makeTenPlan({ numbers: [8, 6], practice: [7, 5] });
      out[name] = await run(plan, { reply: (request, draft) => { for (const entry of [].concat(draft.make_ten_practice ?? [])) change(entry); return draft; } });
    }
    console.log(JSON.stringify(out));
  `);
  for (const name of ["text", "fraction", "missing"]) {
    const each = result[name];
    assert.equal(each.error, undefined, `${name}: ${each.error}`);
    assert.deepEqual([each.requests, each.rejected, each.tasks], [["lesson-plan-bootstrap", "lesson-plan-section2"], [], []], name);
    assert.deepEqual(each.adjustments.filter(([kind]) => kind === "card_practice_removed"), [["card_practice_removed", 1, null, "field_malformed"]], name);
    assert.equal(each.cards.length, 1, `${name}: the card stays`);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 5. The second card: its own question, a demonstration only.

test("a second card states its own question: it binds its count alone, changes no published variable, and is told the first card", () => {
  const result = generate(`
    const plan = sp.makeTenPlan({ numbers: [8, 6], practice: [7, 5] });
    plan.sections[1] = ${secondCardSection([9, 4])};
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    console.log(JSON.stringify(await run(plan, { item: { id: "MT-01", expect: { need: "K2N-19", numbers: ["8", "6"] } } })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual([result.rejected, result.changed], [[], []]);
  assert.deepEqual(result.parts.map((part) => part.length), [4, 5]);
  assert.deepEqual(result.parts[1].slice(4), ["section_02_moment_01_item_01_filled"]);
  // The second card is its own question, drawn as stated, and binds its count alone; it plays to its ten.
  const second = result.cards[1];
  assert.deepEqual([second.content.a, second.content.b, second.content.moved, second.content.bindings.map((binding) => binding.target)], [9, 4, 0, ["filled"]]);
  assert.deepEqual(result.moved.filter(([step]) => step === 2).map(([, variable, value]) => [variable, value]), [["section_02_moment_01_item_01_filled", 10]]);
  assert.deepEqual(result.verdict.checks.filter((check) => !check.pass), []);
  assert.deepEqual(result.verdict.second_cards, [{ as: second.as, example: "9 + 4" }]);
  // Section 2 was told the lesson's first card and its practice, so its own example is another.
  const told = JSON.parse(result.prompts[result.requests.indexOf("lesson-plan-section2")]).visuals_for_section.find((visual) => visual.course_visual === 2);
  assert.deepEqual([told.lesson_first_card, told.after_class_practice], [{ first_addend: 8, second_addend: 6 }, { first_addend: 7, second_addend: 5 }]);
});

test("a second card on the first card's question or its practice is drawn, not refused; the judge counts it", () => {
  const result = generate(`
    const out = {};
    for (const [name, pair] of [["question", [6, 8]], ["question as stated", [8, 6]], ["practice", [7, 5]]]) {
      const plan = sp.makeTenPlan({ numbers: [8, 6], practice: [7, 5] });
      plan.sections[1] = ${secondCardSection(["pair[0]", "pair[1]"])};
      plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
      out[name] = await run(plan, { item: { id: "MT-01", expect: { need: "K2N-19", numbers: ["8", "6"] } } });
    }
    console.log(JSON.stringify(out));
  `);
  for (const name of ["question", "question as stated", "practice"]) {
    const each = result[name];
    assert.equal(each.error, undefined, `${name}: ${each.error}`);
    assert.deepEqual([each.rejected, each.requests], [[], ["lesson-plan-bootstrap", "lesson-plan-section2"]], name);
    assert.equal(each.cards.length, 2, name);
    assert.deepEqual(each.verdict.checks.filter((check) => !check.pass).map((check) => check.check), [`${each.cards[1].as} (a second card): its example differs from the question and the practice`], name);
  }
});

test("a second card beyond the card in a later section: that section is written once more without it", () => {
  const result = generate(`
    const plan = sp.makeTenPlan({ numbers: [8, 6] });
    plan.sections[1] = ${secondCardSection([7, 3], [])};
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    console.log(JSON.stringify(await run(plan, { reply: (request, draft) => {
      if (request.section === 2 && JSON.parse(request.prompt).removed_picture) return { moments: [{ narration: "Back to the first card.", delivery: "neutral", make_ten_moves: [{ course_visual: 1, bigger_frame: "start_over" }] }] };
      return draft;
    } })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section2", "lesson-plan-section2"]);
  assert.deepEqual(result.adjustments.filter(([kind]) => kind === "visual_removed"), [["visual_removed", 2, "make_ten", "card_cannot_show_question"]]);
  assert.deepEqual(result.cards.length, 1);
  assert.deepEqual(result.changed, []);
});

test("the budget: the first card plans four variables, a second card one", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const outline = { numbers: [], course_visuals: [
      { capability: "make_ten", create_section: 1, use_sections: [1], relation: "primary", reusable_item: 1 },
      { capability: "make_ten", create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 },
    ] };
    console.log(JSON.stringify({ fifteen: api.plannedSecondCardOverflow(outline, 15), sixteen: api.plannedSecondCardOverflow(outline, 16), planned: api.RECIPE_HOOKS.make_ten.planned_variables([]) }));
  `);
  assert.deepEqual([result.fifteen, result.sixteen.map(({ capability, section }) => [capability, section]), result.planned], [[], [["make_ten", 2]], 4]);
});

// ---------------------------------------------------------------------------------------------------------------------
// 6. What a later section is told, the stubbed run end to end, and the walk on a number line after the card.

test("section facts: the card in its own terms, at the step the earlier sections compiled to", () => {
  const facts = api.SECTION_FACTS.make_ten;
  assert.deepEqual(facts({ section: 1, mode: "create", numbers: [], state: new Map() }), {});
  const established = { capability: "make_ten", parameters: { make_ten_question: { first_addend: 8, second_addend: 6 } } };
  const nine = facts({ section: 2, mode: "reuse", established, numbers: [], state: new Map(), language: "en-US", card: { step: 1, practice: { first_addend: 7, second_addend: 5 } } }).facts;
  assert.deepEqual(nine, {
    question: { first_addend: 8, second_addend: 6 }, sum: 14, fills: { number: 8, frame: "first" }, gives: 6, to_make_ten: 2, ones_left: 4,
    in_bigger_frame_now: 9, frames_now: [9, 5],
    // The card moves only by targets on it; where the demonstration goes is the target that makes the ten.
    next: { target: "next_counter", in_bigger_frame: 10, does: "the next value, 10, moves one of the 6 into the 8's frame", says: ["Move one of the 6 across.", "A full frame is ten, and 4 are left: 10 + 4."] },
    ten: { target: "ten_made", in_bigger_frame: 10 },
    after_class_practice: { first_addend: 7, second_addend: 5 },
  });
  const zh = facts({ section: 3, mode: "reuse", established: { capability: "make_ten", parameters: { make_ten_question: { first_addend: 4, second_addend: 9 } } }, numbers: [], state: new Map(), language: "zh-CN", card: { step: 1 } }).facts;
  assert.deepEqual([zh.fills, zh.gives, zh.frames_now, zh.ten_made, "next" in zh, "after_class_practice" in zh], [{ number: 9, frame: "second" }, 4, [3, 10], true, false, false]);
  // A step past the path is read as its end; a question the card cannot show gives no facts.
  assert.equal(facts({ section: 2, mode: "reuse", established, numbers: [], state: new Map(), card: { step: 7 } }).facts.in_bigger_frame_now, 10);
  assert.deepEqual(facts({ section: 2, mode: "reuse", established: { capability: "make_ten", parameters: { make_ten_question: { first_addend: 6, second_addend: 3 } } }, numbers: [], state: new Map() }), {});
  // A later card being written: the lesson's first card and its practice.
  assert.deepEqual(facts({ section: 2, mode: "create", numbers: [], state: new Map(), card: { step: 0, first: { established, practice: { first_addend: 7, second_addend: 5 } } } }),
    { facts: { lesson_first_card: { first_addend: 8, second_addend: 6 }, after_class_practice: { first_addend: 7, second_addend: 5 } } });
});

test("a stubbed generation run: no outline numbers, the card filled to ten by a target, the practice and its row; section 2 told where it stands", () => {
  const result = generate(`
    const plan = sp.makeTenPlan({ numbers: [3, 8], practice: [4, 9] });
    console.log(JSON.stringify(await run(plan, { request: "When the bigger number is second, like 3 + 8, which number do you turn into the ten?", item: { id: "MT-06", expect: { need: "K2N-19", numbers: ["3", "8"] } } })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"]);
  assert.deepEqual([result.rejected, result.adjustments, result.changed], [[], [], []]);
  assert.deepEqual(result.moved.map(([, variable, value]) => [short(variable), value]), [["filled", 10]]);
  assert.deepEqual([result.cards[0].content.a, result.cards[0].content.b, result.cards[0].content.filled, result.cards[0].content.moved], [3, 8, 8, 0]);
  assert.deepEqual(result.tasks.map(([kind]) => kind), ["card_fact", "numeric_row"]);
  assert.deepEqual(result.plugins, { math: "0.23.0", shared: "0.4.0" });
  assert.deepEqual([result.verdict.checks.filter((check) => !check.pass), result.verdict.notes.filter((note) => !note.pass), result.verdict.pair_order], [[], [], "as asked"]);
  const told = JSON.parse(result.prompts[1]);
  const card = told.visuals_for_section.find((visual) => visual.capability === "make_ten");
  assert.deepEqual([card.in_bigger_frame_now, card.ten_made, card.to_make_ten, card.after_class_practice], [10, true, 2, { first_addend: 4, second_addend: 9 }]);
  assert.deepEqual(told.course_and_section.numbers ?? [], []);
  // Section 1's record says what the target did, by course visual.
  assert.ok(JSON.stringify(told.course_and_section.previous_sections).includes('"card_moves":[{"course_visual":1,"target":"ten_made"}]'));
});

test("a number line in steps after the card is given the walk's three numbers from the stated pair (8 + 5: 8, +2, +3), new to the lesson in section 2", () => {
  const result = generate(`
    const out = {};
    const line = sp.samplePlan("number_line_steps").sections[0].moments[0].actions.find((action) => action.action === "create");
    const withLine = (pair) => {
      const plan = sp.makeTenPlan({ numbers: pair, practice: [7, 6] });
      const at = plan.sections[1];
      at.reusable_items = [...(at.reusable_items ?? []), { kind: "board_item", board_kind: "visual", capability: "number_line_steps" }];
      at.moments[0].actions.push({ ...structuredClone(line), content: { ...structuredClone(line.content), numbers: [1, 2, 3] }, placement: { relation: "new_region" }, reusable_item: at.reusable_items.length });
      // The line's three numbers as the program gives them; the outline the model writes declares none (below).
      plan.numbers = [[8, "数轴的起点（大数）"], [2, "补成十的一步"], [3, "剩下的一步"]].map(([initial, label]) => ({ initial, min: 0, max: 20, label }));
      return plan;
    };
    for (const [name, pair] of [["8 + 5", [8, 5]], ["5 + 8", [5, 8]]]) {
      const plan = withLine(pair);
      out[name] = await run(plan, { request: name + " by making a ten", language: "zh-CN", outlineHabit: (outline) => { outline.numbers = []; } });
      const told = out[name].prompts[1] ? JSON.parse(out[name].prompts[1]) : {};
      out[name].numbers = told.course_and_section?.numbers;
    }
    console.log(JSON.stringify(out));
  `, "make_ten,number_line_steps");
  for (const name of ["8 + 5", "5 + 8"]) {
    const each = result[name];
    assert.equal(each.error, undefined, `${name}: ${each.error} ${JSON.stringify([each.requests, each.rejected])}`);
    assert.deepEqual(each.rejected, [], name);
    // The walk's numbers are appended before section 2 is written, from the card's stated pair: the bigger addend,
    // the step to ten and the step left, whichever order the question wrote.
    assert.deepEqual(each.numbers.map((number) => [number.initial, number.label]), [[8, "数轴的起点（大数）"], [2, "补成十的一步"], [3, "剩下的一步"]], name);
    assert.equal(each.lines, 1, name);
    assert.equal(each.cards.length, 1, name);
  }
});

test("the walk is the lesson's first card's, and only after it: a second card's pair is not walked; a line before the card is the outline's fault", () => {
  const result = generate(`
    const line = sp.samplePlan("number_line_steps").sections[0].moments[0].actions.find((action) => action.action === "create");
    const walkLine = (slot) => ({ ...structuredClone(line), content: { ...structuredClone(line.content), numbers: [1, 2, 3] }, placement: { relation: "new_region" }, reusable_item: slot });
    const walk = [[8, "数轴的起点（大数）"], [2, "补成十的一步"], [3, "剩下的一步"]].map(([initial, label]) => ({ initial, min: 0, max: 20, label }));
    const out = {};
    // The first card 8 + 5 in section 1, a second card 9 + 4 in section 2, the line in section 3: the walk is 8 + 5's.
    const two = sp.makeTenPlan({ numbers: [8, 5] });
    two.sections[1] = ${secondCardSection([9, 4])};
    two.sections[2] = { purpose: "Walk it", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "number_line_steps" }], moments: [{ narration: "数轴上走一遍。", actions: [walkLine(1)] }] };
    two.numbers = walk;
    two.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    out.two = await run(two, { request: "8 + 5", language: "zh-CN", primarySecond: true, outlineHabit: (outline) => { outline.numbers = []; } });
    const third = out.two.prompts[out.two.requests.indexOf("lesson-plan-section3")];
    out.two.numbers = third ? JSON.parse(third).course_and_section.numbers.map((number) => [number.initial, number.label]) : null;
    // The line in section 1, the card in section 2: nothing gives the line numbers, so the outline is at fault.
    const before = sp.makeTenPlan({ numbers: [8, 5] });
    const card = before.sections[0].moments[0].actions[0];
    before.sections[0].reusable_items = [{ kind: "board_item", board_kind: "visual", capability: "number_line_steps" }];
    before.sections[0].moments[0].actions = [walkLine(1)];
    before.sections[0].moments = [before.sections[0].moments[0]];
    delete before.sections[0].student_activities;
    before.sections[1].reusable_items = [{ kind: "board_item", board_kind: "visual", capability: "make_ten" }];
    before.sections[1].moments = [{ narration: "凑十。", actions: [{ ...card, reusable_item: 1 }] }, { narration: "看。", actions: [{ action: "card_move", card: { section: 2, item: 1 }, to: "ten_made" }] }];
    before.numbers = walk;
    before.close = { summary: "Review.", focus: [{ source: "reusable", section: 2, item: 1 }] };
    out.before = await run(before, { request: "8 + 5", language: "zh-CN", outlineHabit: (outline) => { outline.numbers = []; } });
    console.log(JSON.stringify(out));
  `, "make_ten,number_line_steps");
  const { two, before } = result;
  assert.equal(two.error, undefined, `${two.error} ${JSON.stringify(two.rejected)}`);
  assert.deepEqual(two.rejected, []);
  assert.deepEqual(two.numbers, [[8, "数轴的起点（大数）"], [2, "补成十的一步"], [3, "剩下的一步"]]);
  assert.deepEqual([two.cards.length, two.lines], [2, 1]);
  assert.ok(before.rejected.some(([label, code, message]) => label === "lesson-plan-bootstrap" && code === "LESSON_PLAN_OUTLINE_VISUAL" && /a number line needs lesson numbers/u.test(message)), JSON.stringify(before.rejected));
});

// Review of #217: a second card stated exactly as the question ({8, 6} twice) was folded into the first card by identity;
// a card moved by targets is always its own card since #215's review, so the second card is drawn, its section's targets
// play on it, the facts say what the board shows, and the judge's check fails it (lead, 2026-11-28: a teaching fault).
test("review of #217: a second card on exactly the question is its own card: its targets play on it, the facts match the board, the judge fails it", () => {
  const result = generate(`
    const plan = sp.makeTenPlan({ numbers: [8, 6] });
    plan.sections[1] = ${secondCardSection([8, 6], ["start_over", "next_counter"])};
    plan.sections[2] = { purpose: "Sum up", moments: [{ narration: "Done.", actions: [{ action: "create", kind: "note", role: "explanation", content: { title: "8 + 6", items: ["14"] }, placement: { relation: "new_region" } }] }] };
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    const log = await run(plan, { primarySecond: true, item: { id: "MT-01", expect: { need: "K2N-19", numbers: ["8", "6"] } } });
    const third = log.prompts[log.requests.indexOf("lesson-plan-section3")];
    log.told = third ? JSON.parse(third).visuals_for_section.filter((visual) => visual.capability === "make_ten").map((visual) => [visual.course_visual, visual.in_bigger_frame_now]) : null;
    console.log(JSON.stringify(log));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.rejected, []);
  assert.equal(result.cards.length, 2);
  // The first card filled to ten in section 1; the second card's replay and one counter play on the second card only.
  const [first, second] = result.cards.map((card) => card.as);
  assert.notEqual(first, second);
  assert.deepEqual(result.moved.map(([step, variable, value]) => [step, short(variable), variable.startsWith("section_02_"), value]), [[1, "filled", false, 10], [2, "filled", true, 9]]);
  // Section 3 is told each card where the board shows it: the first at ten, the second at nine.
  assert.deepEqual(result.told, [[1, 10], [2, 9]]);
  // (It also stops at nine, as the reviewer's lesson did: counted too.)
  assert.deepEqual(result.verdict.checks.filter((check) => !check.pass).map((check) => check.check),
    [`${second} (a second card): its example differs from the question and the practice`, `${second} (a second card): its demonstration plays to its end`]);
});

test("a walk line whose card went (its question beyond it) goes at once, never a section's repairs; a line no card gives numbers to is the outline's fault", () => {
  const result = generate(`
    const line = sp.samplePlan("number_line_steps").sections[0].moments[0].actions.find((action) => action.action === "create");
    const plan = sp.makeTenPlan({ numbers: [6, 3], practice: [7, 6] });
    const at = plan.sections[1];
    at.reusable_items = [...(at.reusable_items ?? []), { kind: "board_item", board_kind: "visual", capability: "number_line_steps" }];
    at.moments[0].actions.push({ ...structuredClone(line), content: { ...structuredClone(line.content), numbers: [1, 2, 3] }, placement: { relation: "new_region" }, reusable_item: at.reusable_items.length });
    plan.numbers = [[6, "a"], [4, "b"], [-1, "c"]].map(([initial, label]) => ({ initial, min: -5, max: 20, label }));
    const out = {};
    // The line planned on its own (primary), the outline declaring no number: the card goes in section 1, so the walk's
    // numbers never come, and the line goes before section 2 is written.
    out.went = await run(plan, { request: "6 + 3", primarySecond: true, outlineHabit: (outline) => { outline.numbers = []; }, reply: (request, draft) => {
      if (request.label !== "lesson-plan-section") return draft;
      const removed = JSON.parse(request.prompt).removed_picture ?? "";
      if (request.section === 1 && removed) return { moments: [{ narration: "Six and three.", delivery: "neutral" }], reusable_board_creates: { item_1: { moment: 1, content: { title: "6 + 3", items: ["9"] } } } };
      if (request.section === 2 && /number_steps/u.test(removed)) { delete draft.course_visual_creates; for (const moment of draft.moments) delete moment.visual_creates; }
      return draft;
    } });
    // No make-ten card before the line: an outline that declares no number for it is at fault, as before.
    const alone = sp.samplePlan("number_line_steps");
    out.alone = await run(alone, { request: "8 + 5", outlineHabit: (outline) => { outline.numbers = []; } });
    console.log(JSON.stringify(out));
  `);
  const { went, alone } = result;
  assert.equal(went.error, undefined, went.error);
  assert.deepEqual(went.requests, ["lesson-plan-bootstrap", "lesson-plan-section1", "lesson-plan-section2"]);
  assert.deepEqual(went.rejected.map(([label, code]) => [label, code]), [["lesson-plan-section1", "LESSON_PLAN_CARD_LIMIT"]]);
  assert.deepEqual(went.adjustments.filter(([kind]) => kind === "visual_removed"), [
    ["visual_removed", 1, "make_ten", "card_cannot_show_question"],
    ["visual_removed", 2, "number_line_steps", "outline_numbers_missing"],
  ]);
  assert.deepEqual([went.cards, went.lines], [[], 0]);
  assert.ok(alone.rejected.some(([label, code, message]) => label === "lesson-plan-bootstrap" && code === "LESSON_PLAN_OUTLINE_VISUAL" && /a number line needs lesson numbers/u.test(message)), JSON.stringify(alone.rejected));
});

test("the fixed sample (used for request hashes with the trial on) compiles through the full OLL validation", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const { samplePlan, makeSamplePlanModelCompatible } = await import(${here("./sample-plans.mjs")});
    const compiled = api.compileAndValidateLessonPlan(makeSamplePlanModelCompatible(samplePlan("make_ten")), { language: "en-US" });
    console.log(JSON.stringify({ kinds: compiled.lesson.lesson.tasks.map((task) => task.completion.kind), adjustments: compiled.program_adjustments }));
  `);
  assert.deepEqual(result, { kinds: ["card_fact", "numeric_row"], adjustments: [] });
});

// ---------------------------------------------------------------------------------------------------------------------
// 7. The positional card's old habits in a bootstrap that states the question: each left out and recorded.

test("old habits: numbers on the create, an animation, a number task, a card_activities practice; each left out and recorded, no call more", () => {
  const result = generate(`
    const habits = {
      numbers: (draft) => { draft.moments[0].visual_creates[0].content.numbers = [1, 2, 3, 4, 5, 6]; },
      animations: (draft) => { draft.moments[1].animations = [{ number: 5, end_value: 10, timing: "during_speech" }]; },
      number_activities: (draft) => { draft.number_activities = [{ prompt: "Try 7 + 5.", hints: ["h"], number: 5, value_mantissa: 1, value_scale: 1 }]; },
      // #205's card practice on this card, which carries its own (make_ten_practice).
      card_activities: (draft) => { draft.card_activities = [{ course_visual: 1, goal: "After class: make a ten with 7 + 5 on the card.", hints: ["Fill the frame."] }]; },
    };
    const out = {};
    for (const [name, habit] of Object.entries(habits)) {
      const plan = sp.makeTenPlan({ numbers: [8, 6], practice: [7, 5] });
      out[name] = await run(plan, { bootstrapHabit: habit });
    }
    console.log(JSON.stringify(out));
  `);
  for (const [name, log] of Object.entries(result)) {
    assert.equal(log.error, undefined, `${name}: ${log.error}`);
    assert.deepEqual(log.rejected, [], name);
    assert.deepEqual(log.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"], name);
    assert.equal(log.cards.length, 1, name);
    assert.deepEqual(log.moved.map(([, variable, value]) => [short(variable), value]), [["filled", 10]], name);
    assert.deepEqual(log.tasks.map(([kind]) => kind), ["card_fact", "numeric_row"], name);
  }
  const reasons = (name) => result[name].adjustments.map(([, , , reason]) => reason);
  assert.deepEqual(reasons("numbers"), ["card_numbers_not_read"]);
  assert.deepEqual(reasons("animations"), ["number_not_bound_to_any_executable_visual"]);
  assert.deepEqual(reasons("number_activities"), ["activity_number_not_declared"]);
  assert.deepEqual(reasons("card_activities"), ["not_a_practice_card"]);
});
