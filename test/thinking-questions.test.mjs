// After-class thinking questions (OLL decision 0047): a thinking question is asked, not graded, so the
// model writes the question only; the lesson carries no reference answer for it. A one-section lesson may state its
// question and whether the learner asked for practice in the first request; with no practice asked for and no
// component card, no practice request is made, with or without a question. Every test is offline.
import assert from "node:assert/strict";
import test from "node:test";
import { checkNumericAnswer, deriveExecutionRequirements, normalizeAuthoringLesson } from "octos-lesson-language";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const { generateLessonPlanWithModel } = api;
const { modelResponseHelpers } = await import(new URL("./model-responses.mjs", import.meta.url));
const { completeLessonPlanFixtures } = await import(new URL("./lesson-plan-course-fixtures.mjs", import.meta.url));
const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);

// The lesson's picture, as the host picks it (production offers picked components only, at most three).
const PICKED = ["function_plot"];
const QUESTION = "为什么 $a$ 不变、只改变括号里减去的数时，抛物线的形状不变？用你自己的话说说。";

/** A one-section lesson (quadratic_translation's first section), its first request answered with `extras`. */
async function oneSection(extras, { request = "二次函数的顶点", practice, context, offered = PICKED } = {}) {
  const plan = structuredClone(completeLessonPlanFixtures.quadratic_translation);
  plan.sections = [plan.sections[0]];
  delete plan.sections[0].student_activities;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
  const outline = H.stagedOutline(plan, drafts);
  const requests = []; const adjustments = [];
  const generated = await generateLessonPlanWithModel(async (sent) => {
    requests.push(sent);
    if (sent.label === "lesson-plan-bootstrap") {
      const offers = JSON.stringify(sent.response_schema);
      const first = H.bootstrapSectionFromExact(outline, drafts[0]);
      const stated = { ...outline };
      if (extras.practice_requested !== undefined && offers.includes('"practice_requested":')) stated.practice_requested = extras.practice_requested;
      if (extras.thinking_question !== undefined && offers.includes('"thinking_question":')) first.thinking_question = extras.thinking_question;
      return H.bootstrapModelResponse(sent, stated, first);
    }
    if (sent.part === "practice") return JSON.stringify({ answer_activities: practice ?? [
      { prompt: "抛物线 y = (x - 3)² + 1 的顶点横坐标是多少？", answer: "3", check: "3", hints: ["看括号里减去的数。"] },
    ] });
    return JSON.stringify(drafts[sent.section - 1]);
  }, { turn_id: "thinking", learner_request: request, language: "zh-CN", ...(offered ? { offered_recipes: offered } : {}), ...(context ? { current_lesson: context } : {}) },
  { on_program_adjustment: (event) => adjustments.push(event) });
  return { generated, requests, adjustments, bootstrap: requests.find((sent) => sent.label === "lesson-plan-bootstrap") };
}
const practiceRequests = (requests) => requests.filter((sent) => sent.part === "practice");

test("a one-section lesson with a thinking question, practice not asked for: no practice request, and the question has no answer", async () => {
  const { generated, requests, adjustments, bootstrap } = await oneSection({ thinking_question: QUESTION, practice_requested: false });
  const offers = JSON.stringify(bootstrap.response_schema);
  assert.ok(offers.includes('"thinking_question":') && offers.includes('"practice_requested":'), "this first request has room for both");
  assert.match(bootstrap.system_prompt, /first_section\.thinking_question 是一道课后思考题/u);
  assert.match(bootstrap.system_prompt, /outline\.practice_requested：/u);
  assert.equal(practiceRequests(requests).length, 0, "no practice-only request");
  assert.deepEqual(requests.map((sent) => sent.label), ["lesson-plan-bootstrap"]);
  const [reflection] = generated.lesson.lesson.reflections;
  assert.equal(reflection.prompt, QUESTION);
  assert.equal("answer" in reflection, false, "no answer is invented");
  assert.equal(generated.lesson.lesson.tasks?.some((task) => task.completion.kind === "numeric_answer") ?? false, false);
  assert.ok(adjustments.some((event) => event.kind === "practice_not_requested" && event.reason === "practice_not_asked"));
  // OLL takes it, and the lesson needs the player that shows a question with nothing to reveal.
  const events = normalizeAuthoringLesson(generated.lesson, { lessonId: "thinking", boardId: "board", baseRevision: 0, regionIntent: "new_topic" });
  assert.ok(deriveExecutionRequirements(events).requiredCapabilities.includes("reflections:no_answer"));
});

test("a one-section lesson asks for practice when the learner asked for it or the fact is not stated; told the kept question", async () => {
  for (const [name, extras] of [
    ["practice asked for", { thinking_question: QUESTION, practice_requested: true }],
    ["fact not stated", { thinking_question: QUESTION }],
    ["practice asked for, no question", { practice_requested: true }],
  ]) {
    const { generated, requests } = await oneSection(extras, { request: name.startsWith("practice asked for") ? "二次函数的顶点，再出一道练习题" : "二次函数的顶点" });
    assert.equal(practiceRequests(requests).length, 1, name);
    // The question the lesson keeps is in the request, so its typed questions do not ask the same; none, nothing added.
    const [asked] = practiceRequests(requests);
    const kept = name.endsWith("no question") ? undefined : [QUESTION];
    assert.deepEqual(JSON.parse(asked.prompt).lesson.thinking_questions, kept, name);
    assert.equal(/lesson\.thinking_questions 是这节课已留的思考题/u.test(asked.system_prompt), Boolean(kept), name);
    const answers = generated.lesson.lesson.tasks.filter((task) => task.completion.kind === "numeric_answer");
    assert.equal(answers.length, 1, name);
    // Requested practice is graded as before.
    assert.equal(checkNumericAnswer(answers[0].completion, "3").succeeded, true, name);
    assert.equal(checkNumericAnswer(answers[0].completion, "2").succeeded, false, name);
    const questions = generated.lesson.lesson.reflections ?? [];
    assert.equal(questions.length, kept ? 1 : 0, name);
    for (const question of questions) assert.equal("answer" in question, false, name);
  }
});

test("the fact not offered (every recipe offered, the first request already full): unstated, so the practice request is made", async () => {
  const { requests, bootstrap } = await oneSection({ thinking_question: QUESTION, practice_requested: false }, { offered: null });
  const offers = JSON.stringify(bootstrap.response_schema);
  assert.equal(offers.includes('"practice_requested":'), false);
  assert.equal(offers.includes('"thinking_question":'), false);
  assert.equal(practiceRequests(requests).length, 1);
});

test("practice not asked for and no card: no practice request, with no question or a blank one; the lesson ends as written", async () => {
  for (const [name, extras] of [["no question", { practice_requested: false }], ["a blank question", { thinking_question: "   ", practice_requested: false }]]) {
    const { generated, requests, adjustments } = await oneSection(extras);
    assert.deepEqual(requests.map((sent) => sent.label), ["lesson-plan-bootstrap"], name);
    assert.equal(generated.lesson.lesson.tasks?.length ?? 0, 0, name);
    assert.equal(generated.lesson.lesson.reflections?.length ?? 0, 0, name);
    assert.ok(adjustments.some((event) => event.kind === "practice_not_requested" && event.reason === "practice_not_asked"), name);
  }
});

test("asking the teacher about a thinking question: the request reaches generation with the current lesson, and adds no practice request", async () => {
  const context = "本白板刚讲过的内容（学生看得到）：\n最近一节课：二次函数的平移\n课后思考题：为什么只改变括号里减去的数时，抛物线的形状不变？（没有参考答案）";
  const { requests, bootstrap, generated } = await oneSection({ thinking_question: "如果把 $a$ 换成负数，平移的规律还成立吗？", practice_requested: false },
    { request: "请老师讲讲这道思考题：为什么只改变括号里减去的数时，抛物线的形状不变？", context });
  assert.ok(bootstrap.prompt.includes("（没有参考答案）"), "the teacher gets the question as listed, with no answer");
  assert.match(bootstrap.system_prompt, /写着没有参考答案的，按题意自己讲清楚/u);
  assert.match(bootstrap.system_prompt, /学生要的可能只是提示或一起讨论/u);
  assert.equal(practiceRequests(requests).length, 0);
  assert.equal(requests.length, 1);
  assert.equal(generated.lesson.lesson.reflections.length, 1);
  // The teacher's reply writes no new question: still no practice request, as the learner did not ask for one.
  const plain = await oneSection({ practice_requested: false }, { request: "请老师讲讲这道思考题：为什么只改变括号里减去的数时，抛物线的形状不变？", context });
  assert.deepEqual(plain.requests.map((sent) => sent.label), ["lesson-plan-bootstrap"]);
  assert.equal(plain.generated.lesson.lesson.reflections?.length ?? 0, 0);
  // A question of several sentences is split into request parts as any typed request is (。？ end a part).
  const long = "请老师讲讲这道思考题：为什么换底以后，分子和分母里的 $\\lg 3$ 正好能约掉？如果题目改成 $2^m = 5$，$5^n = 4$，$mn$ 还是 2 吗？说说你的理由。";
  const split = await oneSection({ thinking_question: "三个数首尾相接时，结果还只看两头吗？", practice_requested: false }, { request: long, context });
  assert.deepEqual(JSON.parse(split.bootstrap.prompt).request_parts.length, 3);
  assert.equal(practiceRequests(split.requests).length, 0);
});

test("a one-section lesson on the board alone, and one with a component card: the question is kept; the card keeps its own practice request, with typed questions only when practice was asked for", async () => {
  const { runScenarios, outline, moment, create } = await import(new URL("./route-b-scenarios.mjs", import.meta.url));
  const FS = "math/fraction_strips@1";
  const asked = "Why is 3/7 smaller than 1/2? Explain it in your own words.";
  const one = (visuals) => ({ ...outline(visuals, 1), practice_requested: false });
  const out = runScenarios([
    { name: "card", offered: [FS], keep_lesson: true, keep_requests: true, replies: {
      bootstrap: [{ outline: one([{ feature: "fraction_strips" }]),
        first_section: { moments: [moment("Two strips.", { visual_creates: [create(1, { strips: [{ numerator: 3, denominator: 7 }, { numerator: 1, denominator: 2 }] })] })], thinking_question: asked } }],
      practice_1: [{ answer_activities: [], component_activities: [] }],
    } },
    { name: "board", offered: [], keep_lesson: true, replies: {
      bootstrap: [{ outline: one([]), first_section: { moments: [moment("Compare 3/7 with 1/2.", { note_creates: [{ reusable_item: 1, content: { title: "Compare", items: ["3/7 < 1/2 because 6/14 < 7/14"] } }] })], thinking_question: asked } }],
      practice_1: [{ answer_activities: [] }],
    } },
  ]);
  for (const name of ["card", "board"]) {
    const run = out[name];
    assert.equal(run.error, undefined, `${name}: ${JSON.stringify(run.error)}`);
    assert.deepEqual(run.lesson.lesson.reflections.map(({ prompt, answer }) => ({ prompt, answer })), [{ prompt: asked, answer: undefined }], name);
  }
  assert.deepEqual(out.board.calls, ["lesson-plan-bootstrap"], "board only: no practice request");
  assert.deepEqual(out.card.calls, ["lesson-plan-bootstrap", "practice_1"], "a component card keeps its practice request");
  // Practice not asked for: the card's own practice only (the request a longer lesson's cards get), no typed questions.
  const cardOnly = out.card.requests.find((sent) => sent.label === "lesson-plan-section");
  assert.equal("answer_activities" in cardOnly.schema.properties, false);
  assert.ok("component_activities" in cardOnly.schema.properties);
  assert.doesNotMatch(cardOnly.system, /answer_activities/u);
  assert.equal(cardOnly.prompt.lesson.thinking_questions, undefined);
  // Practice asked for: typed questions are offered beside the card's, told the question the lesson keeps.
  const asked_question = asked;
  const [askedRun] = Object.values(runScenarios([{ name: "card-asked", offered: [FS], keep_requests: true, request: "Compare 3/7 and 1/2, and give me a practice question", replies: {
    bootstrap: [{ outline: { ...outline([{ feature: "fraction_strips" }], 1), practice_requested: true },
      first_section: { moments: [moment("Two strips.", { visual_creates: [create(1, { strips: [{ numerator: 3, denominator: 7 }, { numerator: 1, denominator: 2 }] })] })], thinking_question: asked } }],
    practice_1: [{ answer_activities: [], component_activities: [] }],
  } }]));
  const typed = askedRun.requests.find((sent) => sent.label === "lesson-plan-section");
  assert.ok("answer_activities" in typed.schema.properties);
  assert.deepEqual(typed.prompt.lesson.thinking_questions, [asked_question]);
  assert.match(typed.system, /lesson\.thinking_questions 是这节课已留的思考题；填数题不问同一件事。/u);
  assert.doesNotMatch(cardOnly.system, /lesson\.thinking_questions/u);
});

test("a first section's thinking question is not read in a lesson of more sections; later questions are prompt-only", async () => {
  const plan = structuredClone(completeLessonPlanFixtures.quadratic_translation);
  for (const section of plan.sections) delete section.student_activities;
  const drafts = plan.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
  const outline = H.stagedOutline(plan, drafts);
  const requests = [];
  const generated = await generateLessonPlanWithModel(async (sent) => {
    requests.push(sent);
    if (sent.label === "lesson-plan-bootstrap") {
      const first = H.bootstrapSectionFromExact(outline, drafts[0]);
      first.thinking_question = QUESTION;
      return H.bootstrapModelResponse(sent, { ...outline, practice_requested: false }, first);
    }
    const draft = structuredClone(drafts[sent.section - 1]);
    if (sent.section === plan.sections.length) draft.reflection_activities = [{ prompt: "换成 $y = -(x - 1)^2$，开口和顶点怎样变化？说说理由。" }];
    return JSON.stringify(draft);
  }, { turn_id: "thinking-long", learner_request: "二次函数的平移", language: "zh-CN", offered_recipes: PICKED });
  const later = requests.find((sent) => sent.section === plan.sections.length && sent.label === "lesson-plan-section");
  const items = later.response_schema.properties.reflection_activities.items;
  assert.deepEqual(Object.keys(items.properties), ["prompt"], "the model writes the question only");
  assert.match(later.system_prompt, /思考题课中只问不答，写入 reflection_activities，只写题目/u);
  assert.match(later.system_prompt, /学习者要求练习时写 1 道；没有要求时可以不写，也不和思考题问同一件事/u);
  const reflections = generated.lesson.lesson.reflections;
  assert.deepEqual(reflections.map((each) => each.prompt), ["换成 $y = -(x - 1)^2$，开口和顶点怎样变化？说说理由。"]);
  assert.equal("answer" in reflections[0], false);
  assert.equal(requests.some((sent) => sent.part === "practice"), false, "a longer lesson has no practice-only request, as before");
});

test("a legacy plan's thinking question keeps its reference answer; a blank or missing answer is none, never empty", () => {
  const plan = structuredClone(completeLessonPlanFixtures.quadratic_translation);
  const reference = { source: "local_board_item", moment: 1, item: 1 };
  plan.sections[1].student_activities = [
    { kind: "reflection", prompt: "顶点在哪里？", answer: "在 $(2, 1)$。", reference },
    { kind: "reflection", prompt: "为什么形状不变？", reference },
  ];
  const compiled = api.compileAndValidateLessonPlan(plan);
  assert.deepEqual(compiled.lesson.lesson.reflections.map(({ prompt, answer }) => ({ prompt, answer })), [
    { prompt: "顶点在哪里？", answer: "在 $(2, 1)$。" }, { prompt: "为什么形状不变？", answer: undefined },
  ]);
  assert.equal("answer" in compiled.lesson.lesson.reflections[1], false);
  const blank = structuredClone(plan);
  blank.sections[1].student_activities[0].answer = " ";
  assert.throws(() => api.compileAndValidateLessonPlan(blank), /answer/u);
});

test("the first request offers the thinking question and the practice fact only where they fit: no new relaxation, `continues` unchanged", () => {
  const text = (schema) => JSON.stringify(schema);
  const builders = ["buildLessonPlanBootstrapJsonSchema", "buildLessonPlanAdmissionBootstrapJsonSchema", "buildCameraLessonPlanAdmissionBootstrapJsonSchema"];
  // The fullest offers: the recipes whose first requests are largest alone, up to three at once.
  const alone = Object.fromEntries(api.OFFERED_RECIPES.map((name) => [name, api.inlinedSchemaBytes(api.buildCameraLessonPlanAdmissionBootstrapJsonSchema(8, [name]))]));
  const largest = Object.keys(alone).sort((left, right) => alone[right] - alone[left]).slice(0, 8);
  const offers = [[], ...largest.map((name) => [name]), ...largest.flatMap((a, i) => largest.slice(i + 1).map((b) => [a, b])),
    ...largest.flatMap((a, i) => largest.slice(i + 1).flatMap((b, j) => largest.slice(i + j + 2).map((c) => [a, b, c])))];
  const counts = { both: 0, question: 0, neither: 0 };
  for (const offered of offers) for (const builder of builders) for (const parts of [0, 1, 3, 8]) {
    const schema = api[builder](parts, offered);
    assert.ok(api.inlinedSchemaBytes(schema) <= api.PROVIDER_SCHEMA_BUDGET_BYTES, `${builder}(${parts}) ${offered}`);
    const question = text(schema).includes('"thinking_question":'), practice = text(schema).includes('"practice_requested":');
    assert.ok(question || !practice, "the practice fact comes only with the question");
    counts[question && practice ? "both" : question ? "question" : "neither"] += 1;
  }
  // That a withheld or offered request adds no relaxation and keeps `continues` is held against main's build by the
  // identity test (test/route-b-identity.test.mjs) and measured over the fullest 742 first requests.
  assert.ok(counts.both > counts.neither, JSON.stringify(counts));
});
