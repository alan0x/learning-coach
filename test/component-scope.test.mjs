// The components a host-side selector picked for a lesson (owner, 2026-11-28): Jev scores each component, and every
// request of the lesson offers only those picked. Without scores every request is as before (test/request-hashes).
import assert from "node:assert/strict";
import test from "node:test";

import { modelResponseHelpers } from "./model-responses.mjs";
import { makeSamplePlanModelCompatible, samplePlan } from "./sample-plans.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
const names = new Set(api.LESSON_PLAN_CAPABILITY_NAMES);

test("component scores: an object of IDs to numbers from 0 to 1, or a clear error", () => {
  assert.equal(api.parseComponentScores(undefined), undefined);
  assert.deepEqual(api.parseComponentScores({}), {});
  assert.deepEqual(api.parseComponentScores({ number_line: 0, place_value_chart: 1, history_timeline: 0.5, none: 0.25 }),
    { number_line: 0, place_value_chart: 1, history_timeline: 0.5, none: 0.25 });
  for (const value of [null, [], ["number_line"], "number_line", 0.9, { number_line: 1.2 }, { number_line: -0.1 },
    { number_line: "0.9" }, { number_line: null }, { number_line: Number.NaN }, { number_line: Infinity }]) {
    assert.throws(() => api.parseComponentScores(value),
      (error) => error instanceof api.ComponentScoresError && error.code === "LESSON_COMPONENT_SCORES_INVALID", JSON.stringify(value));
  }
});

test("no scores, with the reason: one of four, never beside component_scores; the lesson is offered no component", () => {
  assert.deepEqual(api.COMPONENT_SCORES_UNAVAILABLE_REASONS, ["jev_not_configured", "jev_failed", "jev_timeout", "jev_no_component_answer"]);
  assert.equal(api.parseComponentScoresUnavailable(undefined, undefined), undefined);
  for (const reason of api.COMPONENT_SCORES_UNAVAILABLE_REASONS) assert.equal(api.parseComponentScoresUnavailable(reason, undefined), reason);
  const invalid = (value, scores) => assert.throws(() => api.parseComponentScoresUnavailable(value, scores),
    (error) => error instanceof api.ComponentScoresError && error.code === "LESSON_COMPONENT_SCORES_INVALID", JSON.stringify([value, scores]));
  invalid("jev_down", undefined);
  invalid(null, undefined);
  invalid(["jev_failed"], undefined);
  invalid("jev_failed", { number_line: 0.9 });
  invalid("jev_failed", {});
  assert.deepEqual(api.noComponents("jev_timeout"), { unavailable: "jev_timeout", picked: [], ignored_not_offered: [], none_first: false });
});

test("selection (the Jev probe's rule): none first offers none; else the top COMPONENT_PICK_MAX offered by score, no floor", () => {
  assert.equal(api.COMPONENT_PICK_MAX, 3);
  assert.equal(api.COMPONENT_SCORE_FLOOR, undefined, "no probability floor");
  const offered = api.OFFERED_RECIPES;
  const pick = (scores) => api.pickComponents(scores, offered);
  // Highest first, however small: a needed second component below 0.05 is still offered by rank.
  assert.deepEqual(pick({ place_value_chart: 0.93, number_line: 0.03, function_plot: 0.012, solid_3d: 0.004, none: 0.021 }).picked, [
    { component: "place_value_chart", score: 0.93 }, { component: "number_line", score: 0.03 }, { component: "function_plot", score: 0.012 },
  ]);
  // A tie in catalog order (function_plot comes before number_line, which comes before solid_3d).
  assert.deepEqual(pick({ solid_3d: 0.3, number_line: 0.3, function_plot: 0.3, base_ten_trade: 0.1 }).picked.map((each) => each.component),
    ["function_plot", "number_line", "solid_3d"]);
  // Zero scores still rank; IDs not scored are never picked.
  assert.deepEqual(pick({ number_line: 1, function_plot: 0 }).picked.map((each) => each.component), ["number_line", "function_plot"]);
  // At most the max, from the whole map.
  const many = Object.fromEntries(offered.map((name, index) => [name, (index + 1) / 100]));
  assert.deepEqual(pick(many).picked.map((each) => each.component), offered.slice(-3).reverse());
  // `none` first offers none, and is never "ignored": it is Jev's answer, not a component.
  const none = pick({ none: 0.8, number_line: 0.15, history_timeline: 0.05 });
  assert.deepEqual([none.picked, none.none_first, none.ignored_not_offered], [[], true, ["history_timeline"]]);
  // `none` below a component (or tied with it) offers the components; `none` alone offers none.
  assert.deepEqual(pick({ none: 0.4, number_line: 0.6 }).picked.map((each) => each.component), ["number_line"]);
  assert.deepEqual(pick({ none: 0.5, number_line: 0.5 }).picked.map((each) => each.component), ["number_line"]);
  assert.deepEqual(pick({ none: 1 }).picked, []);
  // `none` below a component Coach does not offer: not none first, and that component is ignored.
  const elsewhere = pick({ history_timeline: 0.7, none: 0.2, number_line: 0.1 });
  assert.deepEqual([elsewhere.none_first, elsewhere.picked.map((each) => each.component), elsewhere.ignored_not_offered], [false, ["number_line"], ["history_timeline"]]);
  // IDs Coach does not offer: an unknown component, a trial that is off, a retired recipe. Ignored and listed, not an error.
  const scope = pick({ history_timeline: 0.5, make_ten: 0.3, cube_with_section: 0.1, base_ten_trade: 0.1 });
  assert.equal(offered.includes("make_ten"), false);
  assert.deepEqual(scope.picked, [{ component: "base_ten_trade", score: 0.1 }]);
  assert.deepEqual(scope.ignored_not_offered, ["history_timeline", "make_ten", "cube_with_section"]);
  assert.deepEqual(scope.scores, { history_timeline: 0.5, make_ten: 0.3, cube_with_section: 0.1, base_ten_trade: 0.1 });
  assert.deepEqual(pick({}), { scores: {}, picked: [], ignored_not_offered: [], none_first: false });
});

/** Every enum in a schema whose values are all recipe names. */
function recipeEnums(schema) {
  const found = [];
  const visit = (value) => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value.enum) && value.enum.length && value.enum.every((item) => names.has(item))) found.push(value.enum);
    Object.values(value).forEach(visit);
  };
  visit(schema);
  return found;
}

async function generate(plan, input) {
  const source = makeSamplePlanModelCompatible(plan);
  const drafts = source.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: source.version, moments, student_activities }, source));
  const outline = H.stagedOutline(source, drafts);
  const requests = [];
  const result = await api.generateLessonPlanWithModel(async (request) => {
    requests.push(request);
    if (request.part === "practice") return JSON.stringify({ answer_activities: [] });
    if (request.label === "lesson-plan-bootstrap") return H.bootstrapModelResponse(request, outline, H.bootstrapSectionFromExact(outline, drafts[0]));
    return H.sectionModelResponse(request, drafts);
  }, { turn_id: "scope", learner_request: plan.title, request_parts: [plan.title], language: "en-US", ...input }, { max_attempts_per_part: 2 });
  return { requests, result };
}

test("a picked set changes every request: schema enums, recipe properties, catalog and guidance hold only the picked recipes", async () => {
  const plan = samplePlan("number_line");
  const broad = await generate(plan, { input_modality: "text" });
  // In any order; the request lists them in catalog order.
  const scoped = await generate(plan, { input_modality: "text", offered_recipes: ["number_line", "function_plot"] });
  assert.ok(scoped.result.lesson, "the lesson is generated");
  assert.equal(JSON.stringify(scoped.result.lesson), JSON.stringify(broad.result.lesson), "the same replies give the same lesson");
  assert.deepEqual(scoped.requests.map((request) => request.label), broad.requests.map((request) => request.label));
  const [first] = scoped.requests;
  const prompt = JSON.parse(first.prompt);
  assert.equal(prompt.visual_recipes.length, 2);
  assert.ok(JSON.parse(broad.requests[0].prompt).visual_recipes.length > 2);
  const section = first.response_schema.properties.course.properties.first_section;
  // Recipe-specific parameters: the function plot's and the number line's only (the program names the recipe).
  const parameters = Object.keys(section.properties.moments.items.properties.visual_creates.items.properties.content.properties.parameters.properties);
  assert.ok(parameters.includes("formulas"));
  assert.equal(parameters.includes("solids"), false);
  assert.equal(parameters.includes("leg_a"), false);
  // The outline's feature enum: features of the picked recipes only.
  const features = first.response_schema.properties.course.properties.outline.properties.course_visuals.items.properties.required_features.items.enum;
  const pickedFeatures = new Set(["function_plot", "number_line"].flatMap((name) => api.LESSON_PLAN_CAPABILITY_REGISTRY[name].required_features));
  assert.ok(features.every((feature) => pickedFeatures.has(feature)), features.join(","));
  assert.ok(api.inlinedSchemaBytes(first.response_schema) < api.inlinedSchemaBytes(broad.requests[0].response_schema) - 4000);
  // No request of the lesson names an unpicked recipe in a recipe enum.
  for (const request of scoped.requests) {
    for (const values of recipeEnums(request.response_schema)) {
      assert.ok(values.every((value) => value === "function_plot" || value === "number_line"), `${request.label} ${request.section ?? ""}: ${values}`);
    }
  }
  // What the host traces is what the first request sent.
  assert.deepEqual(api.lessonPlanFirstRequestSchema({ learner_request: plan.title, request_parts: [plan.title], input_modality: "text", offered_recipes: ["number_line", "function_plot"] }),
    first.response_schema);
});

test("every offered recipe picked, in any order, sends the requests sent without the field", async () => {
  const plan = samplePlan("number_line");
  for (const route of [{}, { input_modality: "voice" }, { input_modality: "text", camera_input: true }]) {
    const broad = await generate(plan, route);
    const all = await generate(plan, { ...route, offered_recipes: [...api.OFFERED_RECIPES].reverse() });
    const text = (run) => JSON.stringify(run.requests);
    assert.equal(text(all), text(broad), JSON.stringify(route));
  }
});

test("a reply that asks for an unpicked recipe's features never puts that recipe in the outline", async () => {
  const lineFeatures = [...api.LESSON_PLAN_CAPABILITY_REGISTRY.number_line.required_features];
  assert.equal(api.matchLessonPlanCapability(lineFeatures), "number_line");
  assert.throws(() => api.matchLessonPlanCapability(lineFeatures, ["function_plot"]), { code: "LESSON_PLAN_UNSUPPORTED_REQUIREMENT" });
  const plan = samplePlan("number_line");
  const rejections = [];
  const requests = [];
  const source = makeSamplePlanModelCompatible(plan);
  const drafts = source.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: source.version, moments, student_activities }, source));
  const outline = H.stagedOutline(source, drafts);
  await assert.rejects(api.generateLessonPlanWithModel(async (request) => {
    requests.push(request.label);
    if (request.label === "lesson-plan-bootstrap") return H.bootstrapModelResponse(request, outline, H.bootstrapSectionFromExact(outline, drafts[0]));
    return JSON.stringify(outline);
  }, { turn_id: "scope", learner_request: plan.title, request_parts: [plan.title], offered_recipes: ["function_plot"] }, {
    max_attempts_per_part: 2,
    on_rejected_part: (event) => rejections.push(event.error.code),
  }));
  assert.deepEqual(requests, ["lesson-plan-bootstrap", "lesson-plan-outline", "lesson-plan-outline"]);
  assert.deepEqual(rejections, ["LESSON_PLAN_UNSUPPORTED_REQUIREMENT", "LESSON_PLAN_UNSUPPORTED_REQUIREMENT", "LESSON_PLAN_UNSUPPORTED_REQUIREMENT"]);
});

test("none picked: no visual is offered anywhere, and the lesson is built from formulas and notes", async () => {
  const requests = [];
  const result = await api.generateLessonPlanWithModel(async (request) => {
    requests.push(request);
    if (request.part === "practice") return JSON.stringify({ answer_activities: [] });
    return JSON.stringify({
      outline: {
        title: "Why a negative times a negative is positive", goals: ["Explain the sign rule"],
        request_coverage: [{ treatment: "teach", sections: [1] }],
        // The close's focus needs a reusable item when there is no picture (as on main).
        sections: [{ purpose: "Explain the sign rule", reusable_items: [{ kind: "board_item", board_kind: "math" }] }],
        close: { summary: "A negative times a negative is positive." },
      },
      first_section: { moments: [{ narration: "Let us check the rule with the distributive law.", delivery: "patient",
        math_creates: [{ reusable_item: 1, content: { latex: "(-1)\\times(-1)=1" } }] }] },
    });
  }, { turn_id: "scope-none", learner_request: "Why is a negative times a negative positive?", request_parts: ["Why is a negative times a negative positive?"], language: "en-US", offered_recipes: [] });
  assert.ok(result.lesson, "the lesson is generated");
  assert.deepEqual(requests.map((request) => request.part), ["bootstrap", "practice"]);
  const first = requests[0];
  assert.deepEqual(JSON.parse(first.prompt).visual_recipes, []);
  const outline = first.response_schema.properties.outline;
  assert.equal(outline.properties.course_visuals, undefined, "no course_visuals, never an empty choice");
  assert.equal(outline.required.includes("course_visuals"), false);
  const moment = first.response_schema.properties.first_section.properties.moments.items.properties;
  assert.equal(moment.visual_creates, undefined);
  assert.ok(moment.math_creates);
  assert.deepEqual(recipeEnums(first.response_schema), []);
  assert.deepEqual(result.outline.course_visuals, []);
  // The outline asked again after the only picked recipe is taken out: no course_visuals either.
  for (const builder of ["buildLessonPlanOutlineJsonSchema", "buildLessonPlanAdmissionOutlineJsonSchema", "buildCameraLessonPlanAdmissionOutlineJsonSchema"]) {
    const schema = api[builder](1, ["number_line"], ["number_line"]);
    const shape = schema.properties.course?.properties ?? schema.properties;
    assert.equal(shape.course_visuals, undefined, builder);
  }
});

test("the only picked recipe taken out: the outline is asked again with no visual, and the lesson is built without one", async () => {
  const requests = [];
  const rejections = [];
  const lineFeatures = [...api.LESSON_PLAN_CAPABILITY_REGISTRY.number_line.required_features];
  const textOnly = {
    title: "Adding on a number line", goals: ["Add by counting on"], request_coverage: [{ treatment: "teach", sections: [1] }],
    sections: [{ purpose: "Add by counting on", reusable_items: [{ kind: "board_item", board_kind: "math" }] }],
    close: { summary: "Count on from the first number." },
  };
  const result = await api.generateLessonPlanWithModel(async (request) => {
    requests.push(request);
    if (request.part === "practice") return JSON.stringify({ answer_activities: [] });
    if (request.label === "lesson-plan-bootstrap") {
      // A number line in an outline that declares no numbers: a fault only the outline can fix, so the line goes.
      return JSON.stringify({
        outline: { ...textOnly, course_visuals: [{ required_features: lineFeatures, use_sections: [1], relation: "primary" }] },
        first_section: { moments: [{ narration: "Count on from 3.", delivery: "patient" }] },
      });
    }
    if (request.label === "lesson-plan-outline") return JSON.stringify(textOnly);
    return JSON.stringify({ moments: [{ narration: "Count on from 3: 4, 5, 6.", delivery: "patient" }],
      reusable_board_creates: { item_1: { moment: 1, content: { latex: "3+3=6" } } } });
  }, { turn_id: "scope-out", learner_request: "3 + 3 on a number line", request_parts: ["3 + 3 on a number line"], language: "en-US", offered_recipes: ["number_line"] }, {
    on_rejected_part: (event) => rejections.push(event.error.code),
  });
  assert.ok(result.lesson, "the lesson is generated");
  assert.deepEqual(requests.map((request) => request.label), ["lesson-plan-bootstrap", "lesson-plan-outline", "lesson-plan-section", "lesson-plan-section"]);
  assert.deepEqual(rejections, ["LESSON_PLAN_OUTLINE_VISUAL"]);
  assert.ok(requests[0].response_schema.properties.outline.properties.course_visuals, "the first request offered the line");
  const fallback = requests[1];
  assert.equal(fallback.response_schema.properties.course_visuals, undefined);
  assert.deepEqual(JSON.parse(fallback.prompt).visual_recipes, []);
  assert.deepEqual(result.outline.course_visuals, []);
});

test("a picked recipe that is not offered is a programming error, never a silent change", () => {
  assert.throws(() => api.lessonPlanFirstRequestSchema({ learner_request: "x", offered_recipes: ["make_ten"] }), { code: "LESSON_PLAN_CAPABILITY" });
});
