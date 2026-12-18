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


// A plan whose task asks for the value its number already starts at.
const metTargetPlan = () => {
  const plan = sp.samplePlan("coordinate_circle");
  plan.sections[0].student_activities[0].value = plan.numbers[0].initial;
  return sp.makeSamplePlanModelCompatible(plan);
};

// A3 (owner, 2026-12-18): a target the number already starts at is no longer moved, so the program writes no words for
// it: the task keeps the model's words and target (Q1: "move m to the vertex" had become "m is -5"), and its practice
// starts away from the target (OLL practice start values). The program's own goal words remain for a target beyond the
// range a visual draws (lesson-plan-compiler, normalizeProgramOwnedNumberRanges).
for (const language of ["zh-CN", "en-US"]) {
  test(`${language}: a met target keeps the model's words and target, in generation and in compile; practice starts elsewhere`, async () => {
    const plan = metTargetPlan();
    const written = plan.sections[0].student_activities[0];
    const drafts = plan.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
    const outline = H.stagedOutline(plan, drafts);
    const generated = await api.generateLessonPlanWithModel(async (request) => (request.label === "lesson-plan-bootstrap"
      ? H.bootstrapModelResponse(request, outline, H.bootstrapSectionFromExact(outline, drafts[0]))
      : JSON.stringify(drafts[request.section - 1])), { turn_id: "program-words", learner_request: "Teach it.", language }, { max_attempts_per_part: 2 });
    const compiled = api.compileAndValidateLessonPlan(metTargetPlan(), { language });
    for (const lesson of [generated.lesson, compiled.lesson]) {
      const task = lesson.lesson.tasks[0];
      const variable = lesson.lesson.variables.find((entry) => entry.as === task.completion.expression);
      assert.equal(task.prompt, written.prompt);
      assert.ok(Math.abs(task.completion.value - variable.initial) <= task.completion.tolerance, "the target is the starting value, as written");
      const start = task.start.values[variable.as];
      assert.ok(Math.abs(start - task.completion.value) > task.completion.tolerance && start >= variable.min && start <= variable.max, `practice starts away: ${start}`);
      assert.equal(task.success_message, written.success_message);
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
