// The Fourier drawing recipe (OLL decision 0032; owner, 2026-12-04: a sealed card of the third track). A trial: offered
// only when LEARNING_COACH_TRIAL_RECIPES names it, so requests and recorded lessons are unchanged without it. The model
// only chooses the card: it has no lesson numbers, no parameters and no control the lesson knows of. A stubbed
// generation run carries the card from the provider's reply to the lesson (test through the real path), and the
// compiled lesson passes OLL's own check and puts the card on OLL's board. (The card in a browser: OLL's own checks.)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);

/** Runs a script with the trial switched on (the switch is read once, when the module loads). */
function withTrial(script) {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: "fourier_drawing" },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  }));
}

test("fourier_drawing is a trial recipe of the math plugin: not offered by default", () => {
  assert.ok(api.TRIAL_RECIPES.includes("fourier_drawing"));
  assert.equal(api.OFFERED_RECIPES.includes("fourier_drawing"), false);
  assert.equal(api.LESSON_PLAN_CAPABILITY_NAMES.includes("fourier_drawing"), false);
  assert.equal(api.RECIPE_PLUGIN.fourier_drawing, "math");
});

test("the model gives the card nothing: no lesson numbers, no parameters, no control", () => {
  const recipe = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify(api.LESSON_PLAN_CAPABILITY_REGISTRY.fourier_drawing));
  `);
  assert.deepEqual(
    [recipe.number_inputs, recipe.parameter_names, recipe.model_parameter_names, recipe.required_model_schema_parameters, recipe.semantic_parameters, recipe.student_controls],
    [[], [], [], [], [], []],
  );
  assert.deepEqual(recipe.output_kinds, ["fourier_drawing"]);
  assert.deepEqual(recipe.required_features, ["fourier_drawing"]);
  assert.deepEqual(api.RECIPE_SCHEMA_PROPERTIES.fourier_drawing, {});
  // The guidance names no number the drawing or the slider decides (review of #245: "30 circles" invites narration to
  // say it) and no control (owner, 2026-11-24: the model never names one).
  assert.match(recipe.model_guidance, /^傅里叶画画：/u);
  assert.doesNotMatch(recipe.model_guidance, /\d+ ?个(转动的)?圆/u);
  assert.doesNotMatch(recipe.model_guidance, /slider|滑杆|拖动|“[^”]*”按钮/u);
});

test("the trial's Jev line is kept apart and joins only the runs that switch the trial on", async () => {
  const trialLines = JSON.parse(await readFile(new URL("../eval/jev-component-lines-trial.json", import.meta.url), "utf8"));
  const lines = JSON.parse(await readFile(new URL("../eval/jev-component-lines.json", import.meta.url), "utf8"));
  assert.match(trialLines.fourier_drawing, /^The learner draws any picture and a chain of turning circles draws it again/u);
  assert.equal("fourier_drawing" in lines, false);
});

test("a stubbed generation run: the card reaches the lesson with empty content, passes OLL's check and is on OLL's board", () => {
  const result = withTrial(`
    const api = await import(${here("../lesson-plan.js")});
    const oll = await import("octos-lesson-language");
    const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    // A known course with its visual swapped for the Fourier drawing: no outline numbers, no animations, no tasks on it.
    const plan = structuredClone(retiredCubeCourse);
    delete plan.numbers;
    for (const section of plan.sections) {
      for (const moment of section.moments) moment.actions = moment.actions.filter((action) => action.action !== "animate");
      if (section.student_activities) section.student_activities = section.student_activities.filter((activity) => activity.kind !== "number_target" && activity.kind !== "scene3d_view");
      if (!section.student_activities?.length) delete section.student_activities;
      for (const item of section.reusable_items ?? []) if (item.capability === "cube_with_section") item.capability = "fourier_drawing";
      for (const moment of section.moments) for (const action of moment.actions) {
        if (action.content?.capability === "cube_with_section") action.content = { capability: "fourier_drawing", parameters: {} };
      }
    }
    const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }));
    const outline = stagedOutline(plan, drafts);
    const run = async (parameters) => {
      drafts[0].course_visual_creates.visual_1.content = { parameters };
      let calls = 0;
      const generated = await api.generateLessonPlanWithModel(async (request) => {
        calls += 1;
        if (calls > 6) throw new Error("unexpected extra model request");
        if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
        return JSON.stringify(drafts[request.section - 1]);
      }, { turn_id: "fourier", learner_request: "How can circles draw any picture?", language: "en-US" }, { max_attempts_per_part: 1 });
      const writes = generated.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.kind === "fourier_drawing");
      oll.validateAuthoringLesson(generated.lesson);
      const events = oll.normalizeAuthoringLesson(generated.lesson, { lessonId: "fourier", boardId: "fourier", baseRevision: 0, regionIntent: "new_topic" });
      const requirements = oll.deriveExecutionRequirements(events);
      const onBoard = Object.values(oll.reduceCanonicalEvents(events).nodes).filter((node) => node.kind === "fourier_drawing").map((node) => node.content);
      return { calls, writes, onBoard, plugins: generated.plugins, variables: generated.lesson.lesson.variables ?? [], requirements: requirements.requiredPlugins, features: requirements.requiredCapabilities };
    };
    // As the schema has it, and with a parameter the model wrote anyway: the card's content is empty both times.
    console.log(JSON.stringify({ plain: await run({}), extra: await run({ title: "Circles", circles: 30 }) }));
  `);
  for (const [name, run] of Object.entries(result)) {
    assert.equal(run.writes.length, 1, `${name}: one card`);
    assert.deepEqual(run.writes[0].content, {}, `${name}: empty content`);
    assert.deepEqual(run.onBoard, [{}], `${name}: one card on the board, empty`);
    assert.deepEqual(run.variables, [], `${name}: no lesson numbers`);
    assert.deepEqual(run.requirements, { math: "0.17.0" }, `${name}: needs the math plugin with the card`);
    assert.ok(run.features.includes("plugin:math/fourier-drawing@1"), name);
    assert.deepEqual(run.plugins, { math: "0.17.0", shared: "0.2.0" });
    assert.ok(run.calls <= 3, `${name}: no extra model request (${run.calls})`);
  }
});
