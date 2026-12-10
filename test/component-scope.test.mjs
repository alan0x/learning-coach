// The components a host-side selector picked for a lesson (owner, 2026-11-28): Jev scores each component, and every
// request of the lesson offers only those picked. Without scores every request is as before (test/request-hashes).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { modelResponseHelpers } from "./model-responses.mjs";
import { makeSamplePlanModelCompatible, samplePlan } from "./sample-plans.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);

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
  assert.deepEqual(api.noComponents("jev_timeout"), { unavailable: "jev_timeout", picked: [], ignored_not_offered: [], none_first: false, none_certain: false, none_clear: false });
});

test("selection (the Jev probe's rule): none first offers none; else the top COMPONENT_PICK_MAX offered by score above 0", () => {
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
  // A zero score is never picked, never a filler to reach the max (the paid run on d1e16fd: PT-01 was offered
  // function_plot and unit_circle_projection at 0); IDs not scored are never picked.
  assert.deepEqual(pick({ number_line: 1, function_plot: 0, solid_3d: 0 }).picked.map((each) => each.component), ["number_line"]);
  // Every component at 0 and `none` not first: no component is offered.
  const zero = pick({ number_line: 0, function_plot: 0, none: 0 });
  assert.deepEqual([zero.picked, zero.none_first], [[], false]);
  // At most the max, from the whole map.
  const many = Object.fromEntries(offered.map((name, index) => [name, (index + 1) / 100]));
  assert.deepEqual(pick(many).picked.map((each) => each.component), offered.slice(-3).reverse());
  // `none` first and at least COMPONENT_NONE_CERTAIN offers none, and is never "ignored": it is Jev's answer, not a
  // component.
  const none = pick({ none: 0.8, number_line: 0.15, history_timeline: 0.05 });
  assert.deepEqual([none.picked, none.none_first, none.none_certain, none.ignored_not_offered], [[], true, true, ["history_timeline"]]);
  // `none` below a component (or tied with it) offers the components; `none` alone offers none.
  assert.deepEqual(pick({ none: 0.4, number_line: 0.6 }).picked.map((each) => each.component), ["number_line"]);
  assert.deepEqual(pick({ none: 0.5, number_line: 0.5 }).picked.map((each) => each.component), ["number_line"]);
  assert.deepEqual(pick({ none: 1 }).picked, []);
  // `none` below a component Coach does not offer: not none first, and that component is ignored.
  const elsewhere = pick({ history_timeline: 0.7, none: 0.2, number_line: 0.1 });
  assert.deepEqual([elsewhere.none_first, elsewhere.picked.map((each) => each.component), elsewhere.ignored_not_offered], [false, ["number_line"], ["history_timeline"]]);
  // IDs Coach does not offer: an unknown component, a trial that is off, a retired recipe. Ignored and listed, not an error.
  const scope = pick({ history_timeline: 0.5, constant_speed_motion: 0.3, cube_with_section: 0.1, base_ten_trade: 0.1 });
  assert.equal(offered.includes("constant_speed_motion"), false);
  assert.deepEqual(scope.picked, [{ component: "base_ten_trade", score: 0.1 }]);
  assert.deepEqual(scope.ignored_not_offered, ["history_timeline", "constant_speed_motion", "cube_with_section"]);
  assert.deepEqual(scope.scores, { history_timeline: 0.5, constant_speed_motion: 0.3, cube_with_section: 0.1, base_ten_trade: 0.1 });
  // A recorded score for the removed fraction model (cleanup after Phase 2B-4) is an unknown ID: ignored, not an error.
  assert.deepEqual(pick({ fraction_model: 0.9, base_ten_trade: 0.1 }).ignored_not_offered, ["fraction_model"]);
  assert.deepEqual(pick({}), { scores: {}, picked: [], ignored_not_offered: [], none_first: false, none_certain: false, none_clear: false });
});

test("none means board only when Jev is fairly sure (owner, 2026-11-29) or clearly ahead (owner, 2026-12-08)", () => {
  // COMPONENT_NONE_CERTAIN is 0.80: Phase 2B-2's step to 0.70 is reverted (fitted to one question, JC-090, whose re-check
  // scored none 0.69). COMPONENT_NONE_MARGIN: none first with the highest component below half of it is board only too.
  assert.equal(api.COMPONENT_NONE_CERTAIN, 0.8);
  assert.equal(api.COMPONENT_NONE_MARGIN, 0.5);
  const pick = (scores) => api.pickComponents(scores, api.OFFERED_RECIPES);
  const of = (scope) => [scope.picked.map((each) => each.component), scope.none_first, scope.none_certain, scope.none_clear];
  // The photo probe's IM-03 (a system of two linear equations): none won narrowly; the card that would help is offered.
  assert.deepEqual(of(pick({ none: 0.54, function_plot: 0.41 })), [["function_plot"], true, false, false]);
  // At the bar, none; just below it, the components when the top one is at least half of none.
  assert.deepEqual(of(pick({ none: 0.8, function_plot: 0.5 })), [[], true, true, false]);
  assert.deepEqual(of(pick({ none: 0.79, function_plot: 0.4 })), [["function_plot"], true, false, false]);
  assert.deepEqual(of(pick({ none: 0.7, function_plot: 0.35 })), [["function_plot"], true, false, false]);
  // Below half: board only below the bar, both flags at or above it.
  assert.deepEqual(of(pick({ none: 0.79, function_plot: 0.2 })), [[], true, false, true]);
  assert.deepEqual(of(pick({ none: 0.69, function_plot: 0.14, number_line: 0.11 })), [[], true, false, true]);
  assert.deepEqual(of(pick({ none: 0.8, function_plot: 0.2 })), [[], true, true, true]);
  // Exactly half is offered; just below it is not.
  assert.deepEqual(of(pick({ none: 0.6, function_plot: 0.3 })), [["function_plot"], true, false, false]);
  assert.deepEqual(of(pick({ none: 0.6, function_plot: 0.29 })), [[], true, false, true]);
  // None first, every other score 0: nothing is above 0 (and none is clear), so none is offered.
  assert.deepEqual(of(pick({ none: 0.5, function_plot: 0, number_line: 0 })), [[], true, false, true]);
  // The margin compares none with the best line offered (owner, 2026-12-08, second step): a line Coach does not offer, or
  // holds (a trial that is off), does not count; none_first still compares with every scored line.
  assert.deepEqual(of(pick({ none: 0.6, history_timeline: 0.35, function_plot: 0.05 })), [[], true, false, true]);
  assert.deepEqual(of(pick({ none: 0.6, constant_speed_motion: 0.35, function_plot: 0.05 })), [[], true, false, true]);
  assert.deepEqual(of(pick({ none: 0.6, history_timeline: 0.35, function_plot: 0.3 })), [["function_plot"], true, false, false]);
  assert.deepEqual(of(pick({ none: 0.3, history_timeline: 0.35, function_plot: 0.05 })), [["function_plot"], false, false, false]);
  // None not first, at the bar or above it: the components (a tie offers them too).
  assert.deepEqual(of(pick({ none: 0.8, function_plot: 0.8 })), [["function_plot"], false, false, false]);
  assert.deepEqual(of(pick({ none: 0.3, function_plot: 0.3 })), [["function_plot"], false, false, false]);
  // No scores (component_scores_unavailable): still board only.
  assert.deepEqual(of(api.noComponents("jev_failed")), [[], false, false, false]);
});

/**
 * What a request offers outside the picked recipes: a visual parameter no picked recipe declares, an outline feature
 * none provides, a catalog entry or a section's picture of another recipe. Empty when the request holds the set alone.
 */
function outsidePicked(request, picked) {
  const properties = new Set(["title", ...picked.flatMap((name) => Object.keys(api.RECIPE_SCHEMA_PROPERTIES[name] ?? {}))]);
  const features = new Set(picked.flatMap((name) => api.LESSON_PLAN_CAPABILITY_REGISTRY[name].required_features));
  const found = [];
  const visit = (value, key) => {
    if (Array.isArray(value)) { value.forEach((item) => visit(item)); return; }
    if (!value || typeof value !== "object") return;
    if (key === "parameters" && value.properties) for (const name of Object.keys(value.properties)) if (!properties.has(name)) found.push(`parameter ${name}`);
    if (key === "required_features") for (const feature of value.items?.enum ?? []) if (!features.has(feature)) found.push(`feature ${feature}`);
    for (const [child, entry] of Object.entries(value)) visit(entry, child);
  };
  visit(request.response_schema);
  const prompt = JSON.parse(request.prompt);
  for (const [entryFeatures] of prompt.visual_recipes ?? []) if (!entryFeatures.every((feature) => features.has(feature))) found.push(`catalog ${entryFeatures}`);
  for (const visual of prompt.visuals_for_section ?? []) if (!picked.includes(visual.capability)) found.push(`picture ${visual.capability}`);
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
  // No request of the lesson offers anything outside the picked set; the check finds it in the broad lesson's.
  const picked = ["function_plot", "number_line"];
  for (const request of scoped.requests) assert.deepEqual(outsidePicked(request, picked), [], `${request.label} ${request.section ?? ""}`);
  assert.ok(broad.requests.flatMap((request) => outsidePicked(request, picked)).length > 0, "the check fires on a broad request");
  // The visuals of later sections are the picked recipe's.
  assert.ok(scoped.requests.some((request) => (JSON.parse(request.prompt).visuals_for_section ?? []).some((visual) => visual.capability === "number_line")));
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
  assert.deepEqual(outsidePicked(first, []), []);
  // The outline rules say no picture is offered; the rules on choosing one are left out.
  assert.equal(first.system_prompt.includes("course_visuals 选其中 features"), false);
  assert.ok(first.system_prompt.includes("visual_recipes 为空"));
  assert.deepEqual(result.outline.course_visuals, []);
  // The outline asked again after the only picked recipe is taken out: no course_visuals either.
  for (const builder of ["buildLessonPlanOutlineJsonSchema", "buildLessonPlanAdmissionOutlineJsonSchema", "buildCameraLessonPlanAdmissionOutlineJsonSchema"]) {
    const schema = api[builder](1, ["number_line"], ["number_line"]);
    const shape = schema.properties.course?.properties ?? schema.properties;
    assert.equal(shape.course_visuals, undefined, builder);
  }
});

// The review's outline (2026-11-28): no picture, no formula or note declared. Section 1 gets the program's note slot,
// of the kind its own last formula or note is, and the close points at it: no rejection, no request more.
const reviewerOutline = (sections = 1) => ({
  title: "Why a negative times a negative is positive", goals: ["Explain the sign rule"],
  request_coverage: [{ treatment: "teach", sections: [1] }],
  sections: Array.from({ length: sections }, (_unused, index) => ({ purpose: `Explain the sign rule, part ${index + 1}` })),
  close: { summary: "A negative times a negative is positive." },
});
const laterSection = (request) => JSON.stringify({ moments: [{ narration: `Section ${request.section}.`, delivery: "patient",
  math_creates: [{ content: { latex: "2\\times(-3)=-6" } }] }],
  ...(request.response_schema.properties.reusable_board_creates ? { reusable_board_creates: { item_1: { moment: 1, content: { title: "Rule", items: ["(-)(-) = (+)"] } } } } : {}) });

async function boardOnly(firstSection, { sections = 1, bootstrapFails = false, input = {} } = {}) {
  const requests = [];
  const rejections = [];
  const adjustments = [];
  const result = await api.generateLessonPlanWithModel(async (request) => {
    requests.push(`${request.part}${request.section ?? ""}`);
    if (request.part === "practice") return JSON.stringify({ answer_activities: [] });
    if (request.label === "lesson-plan-bootstrap") {
      if (bootstrapFails) throw Object.assign(new Error("truncated"), { code: "LESSON_MODEL_RESPONSE_TRUNCATED", partialResponse: '{"outline":{"title":' });
      // With pictures offered the schema requires course_visuals: the same outline, with none.
      const offersVisuals = request.response_schema.properties.outline.properties.course_visuals !== undefined;
      return JSON.stringify({ outline: { ...reviewerOutline(sections), ...(offersVisuals ? { course_visuals: [] } : {}) }, first_section: firstSection });
    }
    if (request.label === "lesson-plan-outline") return JSON.stringify(reviewerOutline(sections));
    return laterSection(request);
  }, { turn_id: "board-only", learner_request: "Why is a negative times a negative positive?", request_parts: ["Why is a negative times a negative positive?"], language: "en-US", ...input }, {
    on_rejected_part: (event) => rejections.push(`${event.label}:${event.error.code}`),
    on_program_adjustment: (event) => { if (event.kind === "reusable_item_added") adjustments.push([event.section, event.board_kind, event.reason]); },
  });
  return { result, requests, rejections, adjustments };
}

test("board only: the review's outline with no item declared is built with no rejection and no request more", async () => {
  const formula = { moments: [{ narration: "Check it with the distributive law.", delivery: "patient", math_creates: [{ content: { latex: "(-1)\\times(-1)=1" } }] }] };
  const note = { moments: [{ narration: "The rule.", delivery: "patient", note_creates: [{ content: { title: "Sign rule", items: ["(-)(-) = (+)"] } }] }] };
  for (const unscored of [{ offered_recipes: [] }, {}]) {
    for (const [first, kind] of [[formula, "math"], [note, "note"]]) {
      const run = await boardOnly(first, { input: unscored });
      assert.ok(run.result.lesson, "the lesson is generated");
      assert.deepEqual([run.requests, run.rejections], [["bootstrap", "practice1"], []], JSON.stringify(unscored));
      assert.deepEqual(run.adjustments, [[1, kind, "first_section_had_no_item"]]);
      assert.deepEqual(run.result.outline.close.focus, [{ source: "reusable", section: 1, item: 1 }]);
      assert.deepEqual(run.result.outline.sections[0].reusable_items, [{ kind: "board_item", board_kind: kind }]);
    }
  }
  // Two sections: section 1 holds the slot (the first playable part needs it), section 2 is written as it is.
  const two = await boardOnly(formula, { sections: 2, input: { offered_recipes: [] } });
  assert.deepEqual([two.requests, two.rejections], [["bootstrap", "section2"], []]);
  assert.equal(two.result.lesson.steps.length, 2);
  // A first section that writes nothing on the board: the one residual, a fault the model can fix (the section is asked
  // once more with the note it must write); never the close.
  const narration = await boardOnly({ moments: [{ narration: "Just words.", delivery: "patient" }] }, { input: { offered_recipes: [] } });
  assert.ok(narration.result.lesson);
  assert.deepEqual(narration.requests, ["bootstrap", "section1", "practice1"]);
  assert.deepEqual(narration.rejections, ["lesson-plan-section:LESSON_PLAN_REUSABLE"]);
});

test("board only, the fallback outline: section 1 is asked with the note slot it writes, no rejection more", async () => {
  const run = await boardOnly(undefined, { bootstrapFails: true, input: { offered_recipes: [] } });
  assert.ok(run.result.lesson);
  assert.deepEqual(run.requests, ["bootstrap", "outline", "section1", "practice1"]);
  assert.deepEqual(run.rejections.map((rejection) => rejection.split(":")[0]), ["lesson-plan-bootstrap"]);
  assert.deepEqual(run.adjustments, [[1, "note", "first_section_had_no_item"]]);
});

test("with the times-ten trial on, its card-practice rule and card fields go with it: picked, present; not picked, absent", () => {
  const script = `
    const api = await import(${JSON.stringify(new URL("../lesson-plan.js", import.meta.url).href)});
    const out = {};
    for (const [name, offered] of Object.entries({ with: ["place_value_times_ten", "place_value_chart"], without: ["place_value_chart"], broad: undefined })) {
      try {
        await api.generateLessonPlanWithModel(async (request) => {
          out[name] = { rule: request.system_prompt.includes("times_ten_practice"), schema: JSON.stringify(request.response_schema).includes("times_ten_practice"),
            moves: JSON.stringify(request.response_schema).includes("times_ten_moves") };
          throw new Error("stop");
        }, { turn_id: "t", learner_request: "What is 10 times 0.3?", request_parts: ["What is 10 times 0.3?"], ...(offered ? { offered_recipes: offered } : {}) });
      } catch { /* stopped after the first request */ }
    }
    console.log(JSON.stringify(out));
  `;
  const out = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: "place_value_times_ten" }, cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8",
  }));
  assert.deepEqual(out, {
    with: { rule: true, schema: true, moves: true },
    without: { rule: false, schema: false, moves: false },
    broad: { rule: true, schema: true, moves: true },
  });
});

test("a request answered without a call has no first-request schema to trace", () => {
  assert.equal(api.lessonPlanFirstRequestSchema({ learner_request: "Rotate a 4D hypercube in four-dimensional rotation", offered_recipes: [] }), undefined);
  assert.ok(api.lessonPlanFirstRequestSchema({ learner_request: "What is 3 + 5?", offered_recipes: [] }));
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
  assert.throws(() => api.lessonPlanFirstRequestSchema({ learner_request: "x", offered_recipes: ["fraction_model"] }), { code: "LESSON_PLAN_CAPABILITY" });
});
