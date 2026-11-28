// Owner, 2026-11-28 (review set 2: 13 of 77 lessons named a control): the model never names a control.
// - A tap card that builds its own practice (the place-value chart, the trade card, making ten, times ten, the compare
//   card) takes a card practice, `card_activities`: the invitation, hints and praise only, no number and no value. The
//   program builds the task, its start and its target from the practice numbers, as it did from a number task, so the
//   lesson is the same apart from the words. A number task a reply still writes on such a card is its practice too.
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
    draft.number_activities = draft.card_activities.map(({ goal, ...rest }) => ({ prompt: goal, ...rest, number, value_mantissa: value, value_scale: 0 }));
    delete draft.card_activities;
  };
  const cards = {
    place_value_chart: sp.placeValuePlan({ number: 60408, practice: 30705, given: "name", typed: false }),
    place_value_trade: sp.placeValueTradePlan({ operation: "add", numbers: [2658, 1573], practice: [4658, 1573] }),
    make_ten: sp.makeTenPlan({ numbers: [8, 6], practice: [7, 5] }),
    place_value_times_ten: sp.timesTenPlan({ amount: 0.3, target: 0.001, practice: [0.5, 0.001] }),
    place_value_compare: sp.comparePlan({ numbers: ["4530", "4503"], practice: ["6281", "6218"] }),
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

test("a card practice in a later section is the practice of the card an earlier section drew; with no such card it is recorded, not the lesson", () => {
  const result = run(`
    const plan = cards.make_ten;
    const inOne = await generate(plan);
    // The same practice, written in section 2 instead (the card is drawn in section 1).
    const moved = await generate(plan, (draft, section) => {
      if (section === 1) { globalThis.practice = draft.card_activities; delete draft.card_activities; }
      if (section === 2) draft.card_activities = globalThis.practice;
    });
    // A lesson with no tap card that builds a practice: the line takes no card practice.
    const line = await generate(sp.samplePlan("number_line"), (draft, section) => {
      if (section === 1) draft.card_activities = [{ goal: "After class, find 3 + 4.", hints: ["Start at 3."] }];
    });
    const strip = (task) => { const { as: _as, ...rest } = task ?? {}; return rest; };
    console.log(JSON.stringify({
      errors: [inOne.error, moved.error, line.error].filter(Boolean),
      sameTask: JSON.stringify(strip(inOne.lesson.lesson.tasks[0])) === JSON.stringify(strip(moved.lesson.lesson.tasks[0])),
      movedAs: moved.lesson.lesson.tasks.map((task) => task.as),
      secondSchema: Object.keys(moved.schemas["lesson-plan-section2"]?.properties ?? {}),
      line: { tasks: line.lesson.lesson.tasks.map((task) => task.prompt), adjustments: line.adjustments.filter(([kind]) => kind === "answer_activity_removed") },
    }));
  `);
  assert.deepEqual(result.errors, []);
  assert.ok(result.sameTask, "the task is the card's, whichever section invites it");
  assert.equal(result.movedAs[0], "section-02-task-01");
  assert.ok(result.secondSchema.includes("card_activities"), JSON.stringify(result.secondSchema));
  assert.deepEqual(result.line.adjustments, [["answer_activity_removed", 1, null, "no_card_for_practice"]]);
  assert.ok(!result.line.tasks.includes("After class, find 3 + 4."));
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
  assert.deepEqual(Object.keys(result.card.properties), ["goal", "hints", "success_message"]);
  assert.deepEqual(result.card.required, ["goal", "hints"]);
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
