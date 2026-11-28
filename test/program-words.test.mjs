// Owner, 2026-11-28: the model never names a control, and the program does not either. Where the program writes a
// task's words itself (a target the number already starts at, moved to the far end of its range), they say the goal and
// the mathematics; the picture's own fixed text says how its control is used. Before: "请把{{v0}}调到 …" / "Set … to …"
// and "拖动左下角的滑杆" / "Drag the slider at the bottom left".
import assert from "node:assert/strict";
import test from "node:test";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const sp = await import(new URL("./sample-plans.mjs", import.meta.url));
const { modelResponseHelpers } = await import(new URL("./model-responses.mjs", import.meta.url));
const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);

const CONTROL_WORDS = /调到|调成|滑杆|滑块|拖动|拖拽|\bslider\b|\bdrag\b|\bset\s+\S+(?:\s+\S+){0,3}\s+to\b/iu;

// A plan whose task asks for the value its number already starts at: the program moves the target and writes the words.
const metTargetPlan = () => {
  const plan = sp.samplePlan("coordinate_circle");
  plan.sections[0].student_activities[0].value = plan.numbers[0].initial;
  return sp.makeSamplePlanModelCompatible(plan);
};

for (const [language, prompt, success] of [
  ["zh-CN", /^目标：.+是 [-\d.]+。$/u, /^完成，.+现在是 [-\d.]+。$/u],
  ["en-US", /^Goal: .+ is [-\d.]+\.$/u, /^Done: .+ is now [-\d.]+\.$/u],
]) {
  test(`${language}: a moved target's words are the goal, in generation and in compile; no control is named`, async () => {
    const plan = metTargetPlan();
    const drafts = plan.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
    const outline = H.stagedOutline(plan, drafts);
    const generated = await api.generateLessonPlanWithModel(async (request) => (request.label === "lesson-plan-bootstrap"
      ? H.bootstrapModelResponse(request, outline, H.bootstrapSectionFromExact(outline, drafts[0]))
      : JSON.stringify(drafts[request.section - 1])), { turn_id: "program-words", learner_request: "Teach it.", language }, { max_attempts_per_part: 2 });
    const compiled = api.compileAndValidateLessonPlan(metTargetPlan(), { language });
    for (const task of [generated.lesson.lesson.tasks[0], compiled.lesson.lesson.tasks[0]]) {
      assert.match(task.prompt, prompt);
      assert.match(task.success_message, success);
      for (const text of [task.prompt, ...task.hints, task.success_message]) assert.doesNotMatch(text, CONTROL_WORDS, text);
    }
  });
}

test("the two-point plot's narration says which coordinate changes, in English too, never the control", async () => {
  const { completeLessonPlanFixtures } = await import(new URL("./lesson-plan-course-fixtures.mjs", import.meta.url));
  const say = (narration) => {
    const plan = structuredClone(completeLessonPlanFixtures.quadratic_translation);
    Object.assign(plan.sections[0].moments[0].actions[0].content.parameters, { expression_tokens: [{ kind: "input" }], sample_x_numbers: [1, 2] });
    plan.sections[0].moments[0].narration = narration;
    return api.compileAndValidateLessonPlan(plan, { language: "en-US" }).lesson.steps[0].beats[0].say;
  };
  assert.equal(say("Drag point A and watch the slope."), "Change the x-coordinate of point A and watch the slope.");
  assert.equal(say("Try dragging the point B to see the slope stay the same."), "Try changing the x-coordinate of point B to see the slope stay the same.");
  assert.equal(say("You can directly drag point B."), "You can change the x-coordinate of point B.");
});
