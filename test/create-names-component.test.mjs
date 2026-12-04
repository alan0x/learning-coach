// Decision 1A (owner, 2026-12-04): with several components offered, a first-request create names its component, so the
// reply's schema requires that component's own fields. Before, one parameters object held every offered component's
// fields and none could be required: the data chart left out its rows in 5 of 5 paid-run lessons with two offered, and
// paid run 4's FIG-07 created a figure without its own field; Coach then asked for the missing fields in a second call.
// - the create's `parameters` is one branch per offered component (its name first, its own fields, its required fields
//   required), only where more than one is offered; with one or none every request is as before, byte for byte;
// - the program takes `component` out before anything reads the parameters, so every component compiles as before, and
//   a reply without it (recorded before) reads as it did;
// - a create that names another component than its course visual's features match is drawn as the named component, in
//   every section, recorded (`create_component_differs`); no refusal, no retry.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { modelResponseHelpers } from "./model-responses.mjs";
import { makeSamplePlanModelCompatible, samplePlan } from "./sample-plans.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
const BOOTSTRAPS = ["buildLessonPlanBootstrapJsonSchema", "buildLessonPlanAdmissionBootstrapJsonSchema", "buildCameraLessonPlanAdmissionBootstrapJsonSchema"];

const firstSection = (schema) => (schema.properties.course?.properties ?? schema.properties).first_section;
const createContent = (schema) => firstSection(schema).properties.moments.items.properties.visual_creates.items.properties.content;
const ownFields = (capability) => Object.keys(api.buildLessonPlanVisualParametersJsonSchema(capability).properties.parameters.properties);

test("two or three offered: one branch per component, in the offered order, its name first and its own fields required", () => {
  for (const offered of [["figure", "solid_3d"], ["solid_3d", "figure"], ["function_plot", "number_line"], ["figure", "solid_3d", "place_value_trade"], ["coordinate_circle", "circle_and_arc", "number_line"]]) {
    for (const builder of BOOTSTRAPS) for (const parts of [0, 2]) {
      const schema = api[builder](parts, offered);
      const content = createContent(schema);
      const branches = content.properties.parameters.anyOf;
      const where = `${builder}(${parts}, ${offered.join("+")})`;
      assert.deepEqual(Object.keys(content.properties.parameters), ["anyOf"], where);
      assert.ok(content.required.includes("parameters"), `${where}: the create's content requires its parameters`);
      assert.deepEqual(branches.map((branch) => branch.properties.component), offered.map((name) => ({ enum: [name] })), where);
      branches.forEach((branch, index) => {
        const capability = offered[index];
        assert.equal(branch.type, "object");
        assert.equal(branch.additionalProperties, false);
        assert.equal(Object.keys(branch.properties)[0], "component", `${where}: the name comes first`);
        assert.deepEqual(Object.keys(branch.properties).slice(1).sort(), ownFields(capability).sort(), `${where}: ${capability}'s own fields`);
        assert.deepEqual(branch.required, ["component", ...api.LESSON_PLAN_CAPABILITY_REGISTRY[capability].required_model_schema_parameters], `${where}: ${capability}'s required fields`);
      });
      assert.ok(api.inlinedSchemaBytes(schema) <= api.PROVIDER_SCHEMA_BUDGET_BYTES, `${where}: ${api.inlinedSchemaBytes(schema)} B`);
    }
  }
  // A branch's fields are the request's own (cut from the merged object): number names offered as n1…n16, decimals as
  // the request writes them.
  const branches = createContent(api.buildLessonPlanBootstrapJsonSchema(0, ["figure", "solid_3d"])).properties.parameters.anyOf;
  assert.match(JSON.stringify(branches[0]), /"n16"/u);
  assert.match(JSON.stringify(branches[1]), /#\/\$defs\/modelDecimal/u);
  // The figure's FIG-07 field and the solid's are required where the create names them.
  assert.deepEqual(branches.map((branch) => branch.required), [["component", "figure"], ["component", "solids", "show"]]);
});

// The digest of every first request (three builders, request parts 0 to 3) offering no component or one, as main
// 370c997 (0.32.0) built them: unchanged by decision 1A, byte for byte.
const MAIN_SINGLE_AND_NONE_DIGEST = "e0438388742faf77";
test("one component offered, or none: every first request is byte-identical to main's", () => {
  const hash = createHash("sha256");
  for (const offered of [[], ...api.LESSON_PLAN_CAPABILITY_NAMES.map((name) => [name])]) {
    for (const builder of BOOTSTRAPS) for (const parts of [0, 1, 2, 3]) {
      const schema = api[builder](parts, offered);
      assert.equal(JSON.stringify(schema).includes("anyOf"), false, `${builder}(${parts}, ${offered.join("") || "none"})`);
      hash.update(JSON.stringify(schema));
      hash.update("\n");
    }
  }
  assert.equal(api.LESSON_PLAN_CAPABILITY_NAMES.length, 27, "the digest covers main's 27 components");
  assert.equal(hash.digest("hex").slice(0, 16), MAIN_SINGLE_AND_NONE_DIGEST);
});

test("later sections, outlines and the parameters-only request keep one component's schema: no branches", () => {
  for (const builder of ["buildLessonPlanOutlineJsonSchema", "buildLessonPlanAdmissionOutlineJsonSchema", "buildCameraLessonPlanAdmissionOutlineJsonSchema"]) {
    assert.equal(JSON.stringify(api[builder](2, [], ["figure", "solid_3d"])).includes("anyOf"), false, builder);
  }
  assert.equal(JSON.stringify(api.buildLessonPlanVisualParametersJsonSchema("figure")).includes("anyOf"), false);
});

/** A sample lesson generated from fixed replies; `habit` changes the first reply's section 1. */
async function generate(capability, offered, habit, outlineHabit) {
  const plan = makeSamplePlanModelCompatible(samplePlan(capability));
  const drafts = plan.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }, plan));
  const outline = H.stagedOutline(plan, drafts);
  const calls = [];
  const adjustments = [];
  const prompts = [];
  let error;
  let generated;
  try {
    generated = await api.generateLessonPlanWithModel(async (request) => {
      calls.push(request.part);
      if (calls.length > 8) throw new Error("unexpected extra model request");
      prompts.push(request.prompt);
      if (request.part === "practice") return JSON.stringify({ answer_activities: [] });
      if (request.label === "lesson-plan-bootstrap") {
        const first = H.bootstrapSectionFromExact(outline, structuredClone(drafts[0]));
        habit?.(first.moments.flatMap((moment) => moment.visual_creates ?? []));
        const written = structuredClone(outline);
        outlineHabit?.(written);
        return H.bootstrapModelResponse(request, written, first);
      }
      if (request.part === "visual_parameters") return JSON.stringify({ parameters: structuredClone(drafts[0].course_visual_creates.visual_1.content.parameters) });
      return JSON.stringify(drafts[request.section - 1]);
    }, { turn_id: "names", learner_request: plan.title, language: "en-US", input_modality: "text", offered_recipes: offered },
    { max_attempts_per_part: 1, on_program_adjustment: (adjustment) => adjustments.push(adjustment) });
  } catch (caught) { error = caught.message; }
  return { calls, adjustments, prompts, error, lesson: generated && JSON.stringify(generated.lesson), outline: generated?.outline };
}

/** A reply's numbers as the provider schema writes them, { mantissa, scale }. */
const decimals = (value) => typeof value === "number" ? { mantissa: Math.round(value * 1e6), scale: 6 }
  : Array.isArray(value) ? value.map(decimals) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, decimals(each)])) : value;
const named = (component, extra = (parameters) => parameters) => (creates) => {
  for (const create of creates) create.content.parameters = { component, ...extra(create.content.parameters) };
};

test("a create naming its component compiles exactly as the same create did before, with the name taken out (decimals too)", async () => {
  // One component offered, plain numbers: the lesson as before.
  const before = await generate("solid_3d", ["solid_3d"]);
  assert.equal(before.error, undefined, before.error);
  // Two offered, the reply's numbers as { mantissa, scale }, without a name (a reply recorded before) and with one.
  const old = await generate("solid_3d", ["figure", "solid_3d"], (creates) => { for (const create of creates) create.content.parameters = decimals(create.content.parameters); });
  const withName = await generate("solid_3d", ["figure", "solid_3d"], named("solid_3d", decimals));
  for (const [name, run] of [["without a name", old], ["named", withName]]) {
    assert.equal(run.error, undefined, `${name}: ${run.error}`);
    assert.equal(run.lesson, before.lesson, `${name}: the same lesson`);
    assert.deepEqual(run.calls, before.calls, `${name}: the same calls, no parameters-only request`);
    assert.equal(run.lesson.includes("component"), false, `${name}: no component name reaches the lesson`);
    assert.deepEqual(run.adjustments.filter((each) => each.reason === "create_component_differs"), [], name);
  }
  assert.ok(!before.calls.includes("visual_parameters"));
});

test("the program reads the name and takes it out; a reply without names is returned as it is", () => {
  const section = { moments: [{ narration: "n", visual_creates: [
    { course_visual: 2, content: { parameters: { component: "figure", figure: { frame: "plain" } } } },
    { course_visual: 1, content: { parameters: { component: "solid_3d", solids: [], show: [] } } },
    { course_visual: 1, content: { parameters: { component: "figure", figure: {} } } },
    { course_visual: 3, content: { parameters: { component: "number_line" } } },
  ] }] };
  const { section: read, components } = api.takeCreateComponents(section, ["figure", "solid_3d"]);
  // The first create of a course visual decides it; a component not offered names nothing.
  assert.deepEqual([...components], [[2, "figure"], [1, "solid_3d"]]);
  assert.equal(JSON.stringify(read).includes("component"), false);
  assert.equal(JSON.stringify(section).includes("component"), true, "the reply itself is not changed");
  const old = { moments: [{ narration: "n", visual_creates: [{ course_visual: 1, content: { parameters: { figure: {} } } }] }] };
  const unchanged = api.takeCreateComponents(old, ["figure", "solid_3d"]);
  assert.equal(unchanged.section, old);
  assert.equal(unchanged.components.size, 0);
});

test("a create naming another component than its course visual's features: drawn as the named one in every section, recorded", async () => {
  const offered = ["figure", "solid_3d"];
  const before = await generate("solid_3d", offered);
  // The outline asks for the figure's features; the create names the solid and writes the solid's fields.
  const differs = await generate("solid_3d", offered, named("solid_3d"), (outline) => { outline.course_visuals[0].required_features = ["figure"]; });
  assert.equal(differs.error, undefined, differs.error);
  assert.equal(differs.lesson, before.lesson, "the lesson the solid's own outline makes");
  assert.deepEqual(differs.calls, before.calls, "no retry, no parameters-only request");
  assert.equal(differs.outline.course_visuals[0].capability, "solid_3d");
  assert.deepEqual(differs.outline.sections[0].allowed_capabilities, ["solid_3d"]);
  assert.deepEqual(differs.adjustments.filter((each) => each.reason === "create_component_differs").map(({ kind, section, capability, detail }) => ({ kind, section, capability, detail })), [{
    kind: "course_visual_component_set", section: 1, capability: "solid_3d",
    detail: "course visual 1: its features (figure) match figure; its create names solid_3d, so it is drawn as solid_3d in every section",
  }]);
  // A later section is told the visual is the solid.
  const later = differs.prompts.slice(1).map((prompt) => JSON.parse(prompt)).filter((prompt) => prompt.visuals_for_section);
  assert.ok(later.length > 0, "a later section request");
  for (const prompt of later) {
    assert.deepEqual(prompt.visuals_for_section.map((visual) => visual.capability), ["solid_3d"]);
  }
  // Named as its features match: nothing recorded.
  const same = await generate("solid_3d", offered, named("solid_3d"));
  assert.equal(same.lesson, before.lesson);
  assert.deepEqual(same.adjustments.filter((each) => each.reason === "create_component_differs"), []);
});

test("a named figure with its field needs no parameters-only request; one written without it (a reply from before) still gets it", async () => {
  const offered = ["figure", "coordinate_circle"];
  const withField = await generate("figure", offered, named("figure"));
  assert.equal(withField.error, undefined, withField.error);
  assert.equal(withField.calls.includes("visual_parameters"), false, JSON.stringify(withField.calls));
  // FIG-07's reply, recorded before: no name and no figure. The second call is kept as it was.
  const without = await generate("figure", offered, (creates) => { for (const create of creates) create.content.parameters = {}; });
  assert.equal(without.error, undefined, without.error);
  assert.deepEqual(without.calls.slice(0, 2), ["bootstrap", "visual_parameters"]);
  assert.equal(without.lesson, withField.lesson);
});
