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
    key === "sets" && item?.type === "array" ? { ...item, items: untypedSet(item.items) }
      : inSets && key === "parameter" && Array.isArray(item?.enum) ? { type: "string" } : withoutSetAddresses(item, inSets || key === "sets")]));
}

/**
 * A set's item as main wrote it (owner 2026-12-12, sets (B), undone for the comparison): one object with every value
 * field optional, its parameter a plain string. The typed branches (one per value field, each requiring its field) are
 * checked by their own tests; here only what else changed is compared.
 */
function untypedSet(items) {
  const branches = Array.isArray(items?.anyOf) ? items.anyOf : [items];
  const first = branches[0];
  const fields = ["number", "on", "choice"].map((field) => [field, { number: { type: "number" }, on: { type: "boolean" }, choice: { type: "string" } }[field]]);
  const numberText = branches.some((branch) => branch.properties?.number_text) ? [["number_text", { type: "string" }]] : [];
  // The number's provider form (a decimal's $ref) as the branch wrote it.
  const numberForm = branches.find((branch) => branch.properties?.number)?.properties.number;
  return {
    type: "object", additionalProperties: false, required: ["course_visual", "parameter"],
    properties: Object.fromEntries([
      ...(first.properties.timing ? [["timing", first.properties.timing]] : []),
      ["course_visual", first.properties.course_visual],
      ["parameter", { type: "string" }],
      ...fields.map(([field, schema]) => [field, field === "number" && numberForm ? numberForm : schema]),
      ...numberText,
    ]),
  };
}

/** A guide or a request's prompt without the line of what a lesson's sets can change (owner 2026-12-12, sets (A)). */
export const withoutSetsLine = (text) => typeof text !== "string" ? JSON.parse(withoutSetsLine(JSON.stringify(text))) : text.replace(/ What a lesson's sets can change: (?:[^"\\]|\\.)*/gu, "");

/**
 * An outline schema with the Director's facts (North Star M4: approaches, lead, insight, all required) written back as
 * main's \`teaching_strategies\` (a list of strings, not required), in the same place: with it every digest still equals
 * main's, so those facts are the only change M4 makes to these requests.
 */
export function withoutDirectorFacts(value) {
  if (Array.isArray(value)) return value.map(withoutDirectorFacts);
  if (!value || typeof value !== "object") return value;
  const next = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutDirectorFacts(item)]));
  // C1 (owner 2026-12-18): the close's result, written back as main had it (a close of its summary alone).
  if (next.properties?.summary && next.properties?.result && Array.isArray(next.required)) {
    const { result: _result, result_kind: _kind, ...rest } = next.properties;
    next.properties = rest;
    next.required = next.required.filter((key) => key !== "result" && key !== "result_kind");
  }
  // C2 (OLL 0046): a math create's `continues` and a moment's marks and links, none of which main has.
  if (next.properties?.continues?.type === "boolean" || next.properties?.math_marks || next.properties?.math_links) {
    const { continues: _continues, math_marks: _marks, math_links: _links, ...rest } = next.properties;
    next.properties = rest;
  }
  // Thinking questions (OLL 0047): a later section's question is prompt-only where main also asked a
  // reference answer; a first request may offer section 1's question and the practice fact. Written back as main had them.
  if (next.properties?.thinking_question || next.properties?.practice_requested) {
    const { thinking_question: _question, practice_requested: _practice, ...rest } = next.properties;
    next.properties = rest;
  }
  if (next.properties?.reflection_activities?.items?.properties?.prompt && !next.properties.reflection_activities.items.properties.answer) {
    const items = next.properties.reflection_activities.items;
    next.properties.reflection_activities = { ...next.properties.reflection_activities,
      items: { ...items, properties: { ...items.properties, answer: items.properties.prompt }, required: ["prompt", "answer"] } };
  }
  if (!next.properties?.goals || !next.properties?.approaches) return next;
  next.properties = Object.fromEntries(Object.entries(next.properties).flatMap(([key, item]) => (
    key === "approaches" ? [["teaching_strategies", { type: "array", items: { type: "string" } }]] : key === "lead" || key === "insight" ? [] : [[key, item]])));
  next.required = next.required.filter((key) => !["approaches", "lead", "insight"].includes(key));
  return next;
}

/** A request's system prompt and prompt without M4's two lines and its forwarded facts (\`directorContext\`). */
// Thinking questions: the section's two after-class lines, as main wrote them.
const MAIN_AFTER_CLASS_LINES = [
  ["- 思考题课中只问不答，写入 reflection_activities，只写题目；", "- 思考题课中只问不答；题与参考答案写入 reflection_activities，课后以收起的答案卡片出现。"],
  ["- answer_activities 是课后填数题：", "- 本节讲了能算出确定数值的内容（计算、换算、读数、代入求值）时，写 1 道 answer_activities 让学生课后填数：用课中没算过的新数，课中不说答案。", "也不和思考题问同一件事。"],
];
const asMainAfterClassLine = (line) => {
  for (const [start, main, end] of MAIN_AFTER_CLASS_LINES) {
    if (!line.startsWith(start)) continue;
    return end ? main + line.slice(line.indexOf(end) + end.length) : main;
  }
  return line;
};
// Phase 3 fidelity fixes (2026-12-20): the plot's fixed-and-dragged line and the sets line's sets_change, as main wrote them.
const FIDELITY_PHRASES = ["一个固定点和一个拖的点可以同写，割线和 Δx、Δy 从固定点量到拖的点；", "；有 sets_change 时，sets 此刻只能改变这张卡片的这几项"];
const asMainFidelity = (line) => FIDELITY_PHRASES.reduce((text, phrase) => text.replace(phrase, ""), line);
const withoutDirectorLines = (text) => text.split("\n").map(asMainAfterClassLine).map(asMainFidelity).filter((line) => !line.startsWith("- first_section.thinking_question ")
  && !line.startsWith("- outline.practice_requested：")
  && !line.startsWith("- approaches 当存在多种合理解法或讲解思路时，")
  && !line.startsWith("- close.result 是本课最后得出的结果或结论，")
  && !line.startsWith("- math_creates 的 continues 为 true ") && !line.startsWith("- math_marks 在黑板上的一行公式里") && !line.startsWith("- math_links 用一条弧线连起")
  && !line.startsWith("- course_and_section.approach 是本课先讲的思路，")).join("\n");
const withoutDirectorContext = (prompt) => {
  const parsed = typeof prompt === "string" ? JSON.parse(prompt) : structuredClone(prompt);
  if (parsed?.course_and_section) for (const key of ["approach", "insight", "other_approaches"]) delete parsed.course_and_section[key];
  if (parsed && typeof parsed === "object") { delete parsed.earlier_math_lines; delete parsed.next_handle; }
  return typeof prompt === "string" ? JSON.stringify(parsed) : parsed;
};

/** Steps without C1's result card (`lesson-result`). */
const withoutResultCard = (steps) => (Array.isArray(steps) ? steps.map((step) => ({
  ...step, beats: step.beats.map((beat) => ({ ...beat, actions: beat.actions.filter((action) => action.as !== "lesson-result") })),
})) : steps);

/** The digests, from one build's API and its scenario runner (test/route-b-scenarios.mjs of the same build). */
const identity = (schema) => schema;
export function schemaIdentityDigests(api, scenarios, normalize = identity) {
  const firstRequests = {};
  for (const offered of offers(api)) for (const builder of BUILDERS) for (const parts of PART_COUNTS) {
    const schema = builder.includes("Bootstrap") ? api[builder](parts, offered) : api[builder](parts, [], offered);
    firstRequests[`${offered.join("+") || "-"} ${builder}(${parts})`] = sha(normalize(schema));
  }
  const capabilities = [...api.OFFERED_RECIPES, ...BEFORE_2B2];
  const visualParameters = Object.fromEntries(capabilities.map((capability) => [capability, sha(api.buildLessonPlanVisualParametersJsonSchema(capability))]));
  const guides = Object.fromEntries(BEFORE_2B2.map((component) => [component, sha(normalize === identity ? api.routeBGuidance(component) : withoutSetsLine(api.routeBGuidance(component)))]));
  const properties = Object.fromEntries(BEFORE_2B2.map((component) => [component, sha(api.routeBSchemaProperties(component))]));
  const ran = scenarios.runScenarios(identityLessons(scenarios));
  const lessons = Object.fromEntries(Object.entries(ran).map(([name, row]) => [name, {
    calls: row.calls.join(","), error: row.error?.message ?? null, rejected: row.rejected.length,
    requests: row.requests.map((request) => sha(normalize === identity ? [request.system, request.prompt, request.schema]
      : [withoutDirectorLines(request.system), withoutSetsLine(withoutDirectorContext(request.prompt)), normalize(request.schema)])).join(","),
    // C1: the result card the program writes from the close's result, taken out as main had no such card.
    lesson: sha(normalize === identity ? row.final_steps ?? null : withoutResultCard(row.final_steps ?? null)),
  }]));
  return { first_requests: firstRequests, visual_parameters: visualParameters, guides, schema_properties: properties, lessons };
}
