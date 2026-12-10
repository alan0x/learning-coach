// What every component before Phase 2B-2 sends, as digests (OLL decision 0035 §2: the components that do not use
// `required_when` keep their signatures, guides and schemas byte for byte). Recorded once from main f28c863 (Coach
// 0.38.0) into eval/route-b-schema-identity.json; test/route-b-identity.test.mjs compares the build with it.
//   - Every first-request schema (three bootstraps, three outlines; 0, 1, 3 and 8 request parts) for every offer of up
//     to three of the six route B components before Phase 2B-2, and for the legacy offers (none, each legacy recipe
//     alone, all of them).
//   - Each capability's own parameters request (`visual_parameters`): every legacy recipe and the six.
//   - The six's guides (`routeBGuidance`) and provider-schema properties.
//   - Every request of a two-section lesson of each of the six (drawn in section 1; a set and a practice target in
//     section 2), and of two pairs offered together: system prompt, prompt and schema, as sent.
import { createHash } from "node:crypto";

export const BEFORE_2B2 = [
  "shared/bar_chart@1", "math/number_line_solution@1",
  "shared/dot_plot@1", "shared/line_graph@1", "shared/scatter_plot@1", "shared/picture_graph@1",
];
const BUILDERS = [
  "buildLessonPlanBootstrapJsonSchema", "buildLessonPlanAdmissionBootstrapJsonSchema", "buildCameraLessonPlanAdmissionBootstrapJsonSchema",
  "buildLessonPlanOutlineJsonSchema", "buildLessonPlanAdmissionOutlineJsonSchema", "buildCameraLessonPlanAdmissionOutlineJsonSchema",
];
const PART_COUNTS = [0, 1, 3, 8];
const sha = (value) => createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex").slice(0, 16);

function offers(api) {
  const list = [];
  for (let a = 0; a < BEFORE_2B2.length; a += 1) {
    list.push([BEFORE_2B2[a]]);
    for (let b = a + 1; b < BEFORE_2B2.length; b += 1) {
      list.push([BEFORE_2B2[a], BEFORE_2B2[b]]);
      for (let c = b + 1; c < BEFORE_2B2.length; c += 1) list.push([BEFORE_2B2[a], BEFORE_2B2[b], BEFORE_2B2[c]]);
    }
  }
  return [...list, [], ...api.OFFERED_RECIPES.map((name) => [name]), [...api.OFFERED_RECIPES]];
}

/** The six's arguments as the provider writes them (decimals as { mantissa, scale }). */
const d = (mantissa, scale = 0) => ({ mantissa, scale });
const ARGS = {
  "shared/bar_chart@1": { rows: [{ label: "A", value: d(3) }, { label: "B", value: d(25, 1) }, { label: "C", value: d(2) }], value_label: "Votes" },
  "math/number_line_solution@1": { relation: "a<x<b", a: d(1), b: d(5) },
  "shared/dot_plot@1": { values: [{ value: d(2) }, { value: d(3) }, { value: d(3) }], value_label: "Hours" },
  "shared/line_graph@1": { points: [{ label: "Mon", value: d(4) }, { label: "Tue", value: d(6) }, { label: "Wed", value: d(5) }], value_label: "Cups" },
  "shared/scatter_plot@1": { pairs: [{ x: d(1), y: d(2) }, { x: d(2), y: d(35, 1) }, { x: d(3), y: d(5) }], x_label: "x", y_label: "y" },
  "shared/picture_graph@1": { rows: [{ label: "A", value: 3 }, { label: "B", value: 5 }], value_label: "Books" },
};
/** A set the lesson's second section plays on each, and a practice target on it. */
const LATER = {
  "shared/bar_chart@1": ["show_mean", { on: true }, "rows.r1.value", { number: d(4) }],
  "math/number_line_solution@1": ["a", { number: d(2) }, "b", { number: d(6) }],
  "shared/dot_plot@1": ["show_median", { on: true }, "values.r1.value", { number: d(4) }],
  "shared/line_graph@1": ["show_values", { on: true }, "points.r1.value", { number: d(5) }],
  "shared/scatter_plot@1": ["show_best_fit", { on: true }, "pairs.r1.y", { number: d(3) }],
  "shared/picture_graph@1": ["show_table", { on: true }, "rows.r1.value", { number: d(4) }],
};
const NAMES = {
  "shared/bar_chart@1": "bar_chart", "math/number_line_solution@1": "number_line_solution", "shared/dot_plot@1": "dot_plot",
  "shared/line_graph@1": "line_graph", "shared/scatter_plot@1": "scatter_plot", "shared/picture_graph@1": "picture_graph",
};

/** The lessons whose every request is digested: one per component, then two pairs offered together. */
export function identityLessons({ outline, moment }) {
  const one = (component) => {
    const [set, setValue, target, targetValue] = LATER[component];
    return {
      name: `one:${NAMES[component]}`, keep_requests: true, offered: [component],
      replies: {
        bootstrap: [{ outline: outline([{ feature: NAMES[component] }]), first_section: { moments: [moment("Here it is.", { visual_creates: [{ course_visual: 1, content: { parameters: ARGS[component] } }] })] } }],
        section_2: [{ moments: [moment("Look again.", { sets: [{ course_visual: 1, parameter: set, ...setValue }] })],
          component_activities: [{ course_visual: 1, parameter: target, ...targetValue, goal: "Change it.", hints: ["Look at it."] }] }],
      },
    };
  };
  const pair = (first, second) => ({
    name: `pair:${NAMES[first]}+${NAMES[second]}`, keep_requests: true, offered: [first, second],
    replies: {
      bootstrap: [{ outline: outline([{ feature: NAMES[first] }, { feature: NAMES[second], relation: "supporting", related: 1 }]), first_section: { moments: [moment("Two pictures.", { visual_creates: [
        { course_visual: 1, content: { [NAMES[first]]: ARGS[first] } }, { course_visual: 2, content: { [NAMES[second]]: ARGS[second] } },
      ] })] } }],
      section_2: [{ moments: [moment("Look again.", { sets: [{ course_visual: 1, parameter: LATER[first][0], ...LATER[first][1] }] })] }],
    },
  });
  return [...BEFORE_2B2.map(one), pair("shared/bar_chart@1", "shared/picture_graph@1"), pair("shared/dot_plot@1", "math/number_line_solution@1")];
}

/**
 * A schema with each lesson set's \`parameter\` written as a plain string, as it was before the sets named only what the
 * lesson can change after the call (owner 2026-12-09, T5 (a)): with it, every digest still equals main's, so that list is
 * the only change to these requests. Only a \`sets\` collection's items are touched.
 */
export function withoutSetAddresses(value, inSets = false) {
  if (Array.isArray(value)) return value.map((item) => withoutSetAddresses(item, inSets));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key,
    inSets && key === "parameter" && Array.isArray(item?.enum) ? { type: "string" } : withoutSetAddresses(item, inSets || key === "sets")]));
}

/** The digests, from one build's API and its scenario runner (test/route-b-scenarios.mjs of the same build). */
export function schemaIdentityDigests(api, scenarios, normalize = (schema) => schema) {
  const firstRequests = {};
  for (const offered of offers(api)) for (const builder of BUILDERS) for (const parts of PART_COUNTS) {
    const schema = builder.includes("Bootstrap") ? api[builder](parts, offered) : api[builder](parts, [], offered);
    firstRequests[`${offered.join("+") || "-"} ${builder}(${parts})`] = sha(normalize(schema));
  }
  const capabilities = [...api.OFFERED_RECIPES, ...BEFORE_2B2];
  const visualParameters = Object.fromEntries(capabilities.map((capability) => [capability, sha(api.buildLessonPlanVisualParametersJsonSchema(capability))]));
  const guides = Object.fromEntries(BEFORE_2B2.map((component) => [component, sha(api.routeBGuidance(component))]));
  const properties = Object.fromEntries(BEFORE_2B2.map((component) => [component, sha(api.routeBSchemaProperties(component))]));
  const ran = scenarios.runScenarios(identityLessons(scenarios));
  const lessons = Object.fromEntries(Object.entries(ran).map(([name, row]) => [name, {
    calls: row.calls.join(","), error: row.error?.message ?? null, rejected: row.rejected.length,
    requests: row.requests.map((request) => sha([request.system, request.prompt, normalize(request.schema)])).join(","),
    lesson: sha(row.final_steps ?? null),
  }]));
  return { first_requests: firstRequests, visual_parameters: visualParameters, guides, schema_properties: properties, lessons };
}
