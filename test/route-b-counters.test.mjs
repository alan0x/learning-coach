// Counters and groups as route B components (Phase 2B-2; OLL decision 0035). Free table, as the data-chart family's
// (test/route-b-family.test.mjs): for each new component, the argument combinations its signature allows (required
// only, every optional parameter written, each switch alone and all off, every choice, each whole number at both ends of
// its range, the longest text) and, for part_whole, each `given` set with two and three parts, are written by a stubbed
// reply and run through the real generation path to a compiled lesson (OLL's own checks at compile), with no model
// call. The combinations are generated from OLL's signatures (the one source). Then: part_whole's request schema (one
// branch per `given`, as the provider check passed it) wherever a request carries it, and Ajv on its wrong-branch fields;
// every adjustable parameter set in a later section, told each card's computed facts as OLL computes them; practice
// targets; mixed offers; Jev's lines as OLL writes them; Jev's top 3 across families.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, callComponent, componentCardFacts, planLessonSet } from "octos-lesson-language";
import { MATH_COMPONENT_LINES } from "octos-lesson-language/plugin-math";
import { BAR, barArgs, create, d, keyed as keyedCreate, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";
import { ROUTE_B_JEV_LINES } from "../scripts/eval-math-expressiveness.mjs";
import Ajv from "ajv";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

const TEN = "math/ten_frame@1", PW = "math/part_whole@1", EG = "math/equal_groups@1", SH = "math/share@1";
const NEW = [TEN, PW, EG, SH];
const DOT = "shared/dot_plot@1";
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const featureOf = (component) => api.ROUTE_B_NAMES[component];
const PRACTICE = { answer_activities: [] };
const keyed = (position, component, parameters) => keyedCreate(position, featureOf(component), parameters);

// --- Arguments from a signature ------------------------------------------------------------------------------------
/** The parameters of each set a component's arguments take: part_whole's two `given` sets; one for the others. */
function parameterSets(definition) {
  const conditional = definition.signature.filter((parameter) => parameter.required_when);
  if (!conditional.length) return [{ name: "", parameters: definition.signature, given: {} }];
  const choice = conditional[0].required_when.parameter;
  const choices = definition.signature.find((parameter) => parameter.name === choice).allowed.choices;
  return choices.map((value) => ({
    name: `${value}:`,
    parameters: definition.signature.filter((parameter) => !parameter.required_when || parameter.required_when.equals === value),
    given: { [choice]: value },
  }));
}
const isRequired = (parameter) => parameter.required || !!parameter.required_when;
/** A required parameter's value: its default where it has one (a list's rows without their names), else a mid value. */
function requiredValue(parameter) {
  if (parameter.type === "rows") return (parameter.default ?? []).map(({ name: _name, ...row }) => row);
  if (parameter.default !== undefined) return parameter.default;
  if (parameter.type === "integer") return { whole: 10, part: 6 }[parameter.name] ?? Math.min(parameter.allowed?.max ?? 2, 2);
  throw new Error(`no value for ${parameter.name}`);
}
function requiredArgs(set) {
  return { ...Object.fromEntries(set.parameters.filter(isRequired).map((parameter) => [parameter.name, requiredValue(parameter)])), ...set.given };
}
/** An optional parameter's value when it is written (a switch on, the first choice, a small whole number). */
function optionalValue(parameter) {
  switch (parameter.type) {
    case "boolean": return true;
    case "choice": return parameter.allowed.choices[0];
    case "integer": return Math.min(parameter.allowed?.max ?? 1, 1);
    case "text": return parameter.name;
  }
  throw new Error(`no value for ${parameter.name}`);
}
/** Every argument combination the table runs for one component, by name. */
function combinations(definition) {
  const out = {};
  for (const set of parameterSets(definition)) {
    const base = requiredArgs(set);
    const optional = set.parameters.filter((parameter) => !isRequired(parameter));
    out[`${set.name}required_only`] = base;
    out[`${set.name}every_optional`] = { ...base, ...Object.fromEntries(optional.map((parameter) => [parameter.name, optionalValue(parameter)])) };
    const switches = optional.filter((parameter) => parameter.type === "boolean");
    for (const parameter of switches) out[`${set.name}${parameter.name}_alone`] = { ...base, [parameter.name]: true };
    out[`${set.name}every_switch_off`] = { ...base, ...Object.fromEntries(switches.map((parameter) => [parameter.name, false])) };
    for (const parameter of set.parameters.filter((each) => each.type === "choice" && !(each.name in set.given))) {
      for (const choice of parameter.allowed.choices) out[`${set.name}${parameter.name}_${choice}`] = { ...base, [parameter.name]: choice };
    }
    for (const parameter of set.parameters.filter((each) => each.type === "integer")) {
      for (const end of ["min", "max"]) out[`${set.name}${parameter.name}_at_${end}`] = { ...base, [parameter.name]: parameter.allowed[end] };
    }
    for (const parameter of set.parameters.filter((each) => each.type === "rows")) {
      for (const rows of [parameter.allowed.min_rows, parameter.allowed.max_rows]) {
        out[`${set.name}${parameter.name}_${rows}_rows`] = { ...base, [parameter.name]: Array.from({ length: rows }, (_unused, index) => ({ value: 3 + index })) };
      }
      for (const field of parameter.rows.fields.filter((each) => each.type === "integer")) {
        for (const end of ["min", "max"]) {
          const rows = structuredClone(base[parameter.name]);
          rows[0][field.name] = field.allowed[end];
          out[`${set.name}${parameter.name}.${field.name}_at_${end}`] = { ...base, [parameter.name]: rows };
        }
      }
    }
    const texts = optional.filter((each) => each.type === "text" && each.allowed?.max_length);
    out[`${set.name}longest_text`] = { ...base, ...Object.fromEntries(texts.map((parameter) => [parameter.name, "W".repeat(parameter.allowed.max_length)])) };
  }
  return out;
}
/** The rows the brief names (Phase 2B-2), beside the generated ones. */
const NAMED = {
  [TEN]: {
    two_colours: { first: 7, second: 5 },
    crossed: { first: 9, crossed: 3, show_count: true },
    five_frames: { first: 3, second: 4, frame_size: "5" },
    five_frames_full: { first: 20, second: 20, crossed: 5, frame_size: "5" },
  },
  [PW]: {
    "parts:two": { given: "parts", parts: [{ value: 40 }, { value: 7 }] },
    "parts:three": { given: "parts", parts: [{ value: 2 }, { value: 3 }, { value: 5 }], show_facts: true, reveal: true },
    "whole_and_part:missing_part": { given: "whole_and_part", whole: 10, part: 6, show_facts: true },
    "whole_and_part:part_larger": { given: "whole_and_part", whole: 4, part: 9 },
  },
  [EG]: {
    turned: { groups: 3, size: 4, turned: true },
    shown: { groups: 5, size: 2, shown: 2, show_total: true },
    array: { groups: 3, size: 4, layout: "array" },
    array_turned: { groups: 3, size: 4, layout: "array", turned: true, show_total: true },
    rings: { groups: 3, size: 4, layout: "rings" },
    zero_groups: { groups: 0, size: 4, show_total: true },
  },
  [SH]: {
    by_groups: { total: 12, by: "groups", count: 3, reveal: true },
    by_group_size: { total: 12, by: "group_size", count: 4, reveal: true },
    remainder: { total: 13, by: "groups", count: 4, reveal: true },
    remainder_group_size: { total: 13, by: "group_size", count: 4, reveal: true },
    marked: { total: 12, by: "groups", count: 4, marked: 1 },
    dealt: { total: 12, by: "groups", count: 3, dealt: 5 },
    total_below_count: { total: 2, by: "groups", count: 5 },
  },
};
const SINGLE = [];
for (const component of NEW) {
  for (const [name, args] of Object.entries(combinations(definitionOf(component)))) SINGLE.push({ name: `${featureOf(component)}:${name}`, component, args });
  for (const [name, args] of Object.entries(NAMED[component])) SINGLE.push({ name: `${featureOf(component)}:named:${name}`, component, args });
}
/** Values outside `allowed` (types only in the schema), each with a create OLL takes for the section's second answer. */
const OUTSIDE = [
  { name: "ten_frame:first_25", component: TEN, args: { first: 25 }, fixed: { first: 7 }, parameter: "first" },
  { name: "part_whole:one_part", component: PW, args: { given: "parts", parts: [{ value: 6 }] }, fixed: { given: "parts", parts: [{ value: 6 }, { value: 4 }] }, parameter: "parts" },
  { name: "part_whole:four_parts", component: PW, args: { given: "parts", parts: [{ value: 1 }, { value: 2 }, { value: 3 }, { value: 4 }] }, fixed: { given: "parts", parts: [{ value: 6 }, { value: 4 }] }, parameter: "parts" },
  { name: "equal_groups:groups_-1", component: EG, args: { groups: -1, size: 4 }, fixed: { groups: 3, size: 4 }, parameter: "groups" },
  { name: "share:total_200", component: SH, args: { total: 200, by: "groups", count: 3 }, fixed: { total: 12, by: "groups", count: 3 }, parameter: "total" },
  { name: "share:count_0", component: SH, args: { total: 12, by: "groups", count: 0 }, fixed: { total: 12, by: "groups", count: 3 }, parameter: "count" },
];
/** A component's create beside the bar chart's, under their names (decision A). */
const keyedReply = (component, args) => ({
  outline: outline([{ feature: "bar_chart" }, { feature: featureOf(component), relation: "supporting", related: 1 }], 1),
  first_section: { moments: [moment("Two pictures.", { visual_creates: [keyedCreate(1, "bar_chart", barArgs()), keyedCreate(2, featureOf(component), args)] })] },
});
const oneSection = (component, args) => ({
  offered: [component],
  replies: { bootstrap: [{ outline: outline([{ feature: featureOf(component) }], 1), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, args)] })] } }], section_1: [PRACTICE] },
});

// --- Later sections: every adjustable parameter of each set ----------------------------------------------------------
/** Section 1 draws the card and plays the first set; section 2 plays the rest. Each set's value is within the card's room. */
const LATER = [
  { name: "ten_frame", component: TEN, args: { first: 7 }, first: [["second", 2]], later: [["first", 9], ["second", 5], ["crossed", 3], ["show_count", true]] },
  { name: "part_whole:parts", component: PW, args: { given: "parts", parts: [{ value: 6 }, { value: 4 }] }, first: [["show_facts", true]], later: [["parts.r2.value", 7], ["parts.r1.value", 5], ["reveal", true], ["show_facts", false]] },
  { name: "part_whole:whole_and_part", component: PW, args: { given: "whole_and_part", whole: 10, part: 6 }, first: [["reveal", true]], later: [["whole", 12], ["part", 5], ["show_facts", true], ["reveal", false]] },
  { name: "equal_groups", component: EG, args: { groups: 3, size: 4, shown: 1 }, first: [["show_total", true]], later: [["shown", 3], ["groups", 4], ["size", 5], ["turned", true], ["show_total", false]] },
  { name: "share", component: SH, args: { total: 12, by: "groups", count: 3, dealt: 0 }, first: [["dealt", 6]], later: [["total", 13], ["count", 4], ["dealt", 13], ["marked", 2], ["reveal", true]] },
];
/** Every adjustable parameter of a set's signature, as a set names it (a list's field: the list's first row). */
const adjustable = (component, given) => parameterSets(definitionOf(component)).find((set) => Object.entries(set.given).every(([name, value]) => given[name] === value)).parameters
  .flatMap((parameter) => parameter.type === "rows"
    ? parameter.rows.fields.filter((field) => field.access === "adjustable").map((field) => `${parameter.name}.${field.name}`)
    : parameter.access === "adjustable" ? [parameter.name] : []);

/** A practice target on each component (and each part_whole set): one adjustable parameter, a value the learner can reach. */
const PRACTICE_TARGETS = [
  { name: "ten_frame", component: TEN, args: { first: 7 }, target: ["second", 3] },
  { name: "part_whole:parts", component: PW, args: { given: "parts", parts: [{ value: 6 }, { value: 4 }] }, target: ["parts.r1.value", 5] },
  { name: "part_whole:whole_and_part", component: PW, args: { given: "whole_and_part", whole: 10, part: 6 }, target: ["whole", 12] },
  { name: "equal_groups", component: EG, args: { groups: 3, size: 4 }, target: ["groups", 4] },
  { name: "share", component: SH, args: { total: 12, by: "groups", count: 3 }, target: ["total", 15] },
];

// --- Mixed offers ----------------------------------------------------------------------------------------------------
const PW_PARTS = { given: "parts", parts: [{ value: 40 }, { value: 7 }] };
const PW_WHOLE = { given: "whole_and_part", whole: 10, part: 6 };
const barAndPartWhole = (pw) => ({
  outline: outline([{ feature: "bar_chart" }, { feature: "part_whole", relation: "supporting", related: 1 }], 1),
  first_section: { moments: [moment("Two pictures.", { visual_creates: [keyed(1, BAR, barArgs()), keyed(2, PW, pw)] })] },
});

const TABLE = runScenarios([
  ...SINGLE.map(({ name, component, args }) => ({ name, keep_requests: true, ...oneSection(component, args) })),
  // Each component beside the bar chart: the keyed request's schema, as sent, for the table's rows under Ajv.
  ...NEW.map((component) => ({ name: `keyed_schema:${featureOf(component)}`, keep_requests: true, offered: [BAR, component], replies: { section_1: [PRACTICE],
    bootstrap: [keyedReply(component, SINGLE.find((row) => row.component === component).args)] } })),
  // Outside `allowed` (0035 §6): the request's schema has types only, so these are inside it; OLL refuses them at
  // compile, by name, and the section is asked once more.
  ...OUTSIDE.map(({ name, component, args, fixed }) => ({ name: `outside:${name}`, keep_requests: true, offered: [component], replies: {
    ...oneSection(component, args).replies,
    section_1: [{ moments: [moment("Again.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: fixed } } } }, PRACTICE],
  } })),
  // The parameters asked once (`visual_parameters`) after a create wrote part_whole's fields without `given`: the reply's
  // set alone is kept, the earlier fields of the other set dropped, the shared ones kept.
  ...[["merge:other_set", { parts: [{ value: 6 }, { value: 4 }] }, PW_WHOLE],
    ["merge:other_set_shared_kept", { parts: [{ value: 6 }, { value: 4 }], label: "Apples", reveal: true }, PW_WHOLE],
    ["merge:same_set", { parts: [{ value: 6 }, { value: 4 }], label: "Apples" }, { given: "parts", parts: [{ value: 6 }, { value: 4 }] }]].map(([name, written, asked]) => ({
    name, keep_requests: true, offered: [PW], replies: { section_1: [PRACTICE], visual_parameters: [{ parameters: asked }],
      bootstrap: [{ outline: outline([{ feature: "part_whole" }], 1), first_section: { moments: [moment("The bond.", { visual_creates: [create(1, written)] })] } }] },
  })),
  ...LATER.map(({ name, component, args, first, later }) => ({
    name: `later:${name}`, keep_requests: true, offered: [component],
    replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [
        moment("The first one.", { visual_creates: [create(1, args)] }),
        moment("A change.", { sets: first.map(([parameter, value]) => set(1, parameter, value)) }),
      ] } }],
      section_2: [{ moments: [moment("Now the rest.", { sets: later.map(([parameter, value]) => set(1, parameter, value)) })] }],
    },
  })),
  ...PRACTICE_TARGETS.map(({ name, component, args, target: [parameter, value] }) => ({
    name: `practice:${name}`, offered: [component], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, args)] })] } }],
      section_2: [{ moments: [moment("Look again.")], component_activities: [{ ...set(1, parameter, value), goal: "Change it.", hints: ["Look at it."] }] }],
    },
  })),
  // part_whole created in a later section, beside the bar chart drawn first: its create's schema there (course_visual_creates).
  { name: "later_create:part_whole", keep_requests: true, offered: [BAR, PW], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }, { feature: "part_whole", create: 2, relation: "supporting", related: 1 }]), first_section: { moments: [moment("The votes.", { visual_creates: [keyed(1, BAR, barArgs())] })] } }],
    section_2: [{ moments: [moment("The bond.")], course_visual_creates: { visual_2: { moment: 1, content: { parameters: PW_WHOLE } } } }],
  } },
  // A set on a field of the other `given` set: refused by name (OLL), left out and recorded, as any set the card does
  // not take (Phase 2A); the lesson keeps the section.
  { name: "later:other_set_field", offered: [PW], replies: {
    bootstrap: [{ outline: outline([{ feature: "part_whole" }]), first_section: { moments: [moment("The bond.", { visual_creates: [create(1, PW_PARTS)] })] } }],
    section_2: [{ moments: [moment("The whole.", { sets: [set(1, "whole", 50), set(1, "reveal", true)] })] }],
  } },
  // A set on a hidden choice (part_whole's `given`, share's `by`, the layouts): fixed once the component is called (OLL),
  // left out and recorded; the section keeps its other set.
  ...[[PW, PW_PARTS, "given", "whole_and_part", "reveal"], [SH, { total: 12, by: "groups", count: 3 }, "by", "group_size", "reveal"],
    [EG, { groups: 3, size: 4 }, "layout", "array", "turned"], [TEN, { first: 7 }, "frame_size", "5", "show_count"]].map(([component, args, parameter, value, other]) => ({
    name: `later:hidden:${parameter}`, offered: [component], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("A", { visual_creates: [create(1, args)] })] } }],
      section_2: [{ moments: [moment("B", { sets: [set(1, parameter, value), set(1, other, true)] })] }],
    },
  })),
  // A create with the other set's field, or without its own: refused by name (OLL), the section asked once more.
  ...[["parts_and_whole", { ...PW_PARTS, whole: 47 }], ["whole_and_part_with_parts", { ...PW_WHOLE, parts: [{ value: 6 }, { value: 4 }] }], ["parts_without_parts", { given: "parts" }]].map(([name, args]) => ({
    name: `wrong_set:${name}`, offered: [PW], replies: {
      bootstrap: [{ outline: outline([{ feature: "part_whole" }], 1), first_section: { moments: [moment("The bond.", { visual_creates: [create(1, args)] })] } }],
      section_1: [{ moments: [moment("The bond.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: PW_PARTS } } } }, PRACTICE],
    },
  })),
  // Mixed offers: with the bar chart (both `given` sets), with the dot plot, the three counters components together.
  ...[["parts", PW_PARTS], ["whole_and_part", PW_WHOLE]].map(([name, pw]) => ({ name: `mixed:bar+part_whole:${name}`, keep_requests: true, offered: [BAR, PW], replies: { section_1: [PRACTICE], bootstrap: [barAndPartWhole(pw)] } })),
  { name: "mixed:part_whole+dot", keep_requests: true, offered: [PW, DOT], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "part_whole" }, { feature: "dot_plot", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Two pictures.", { visual_creates: [keyed(1, PW, PW_WHOLE), keyed(2, DOT, { values: [{ value: d(2) }, { value: d(3) }], value_label: "Hours" })] })] },
  }] } },
  { name: "mixed:ten+groups+share", keep_requests: true, offered: [TEN, EG, SH], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "ten_frame" }, { feature: "equal_groups", relation: "supporting", related: 1 }, { feature: "share", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Three pictures.", { visual_creates: [keyed(1, TEN, { first: 8, second: 5 }), keyed(2, EG, { groups: 3, size: 4 }), keyed(3, SH, { total: 12, by: "groups", count: 3 })] })] },
  }] } },
  // part_whole's create under no name, two offered: its own parameters asked once, with its own schema (both sets).
  { name: "mixed:part_whole_no_name", keep_requests: true, offered: [BAR, PW], replies: { section_1: [PRACTICE], bootstrap: [{
    ...barAndPartWhole(PW_PARTS), first_section: { moments: [moment("Two pictures.", { visual_creates: [keyed(1, BAR, barArgs()), { course_visual: 2, content: {} }] })] },
  }], visual_parameters: [{ parameters: PW_WHOLE }] } },
]);

// --- The probe's shape (handoff …/phase2b2/schema-probe, 2026-12-08): part_whole's parameters as the provider took them.
const probeObject = (properties, required) => ({ type: "object", additionalProperties: false, properties, required });
const COMMON = { reveal: { type: "boolean" }, show_facts: { type: "boolean" }, label: { type: "string" } };
const PROBE = {
  anyOf: [
    probeObject({ given: { enum: ["parts"] }, parts: { type: "array", items: probeObject({ value: { type: "integer" } }, ["value"]) }, ...COMMON }, ["given", "parts"]),
    probeObject({ given: { enum: ["whole_and_part"] }, whole: { type: "integer" }, part: { type: "integer" }, ...COMMON }, ["given", "whole", "part"]),
  ],
};
/** As the probe's, property for property and in its order (a schema's key order is not a property's). */
function assertProbeShape(schema, where) {
  assert.deepEqual(schema, PROBE, where);
  assert.deepEqual(schema.anyOf.map((branch) => Object.keys(branch.properties)), PROBE.anyOf.map((branch) => Object.keys(branch.properties)), where);
  assert.deepEqual(schema.anyOf.map((branch) => branch.required), PROBE.anyOf.map((branch) => branch.required), where);
}
/** Every schema in a schema that has an `anyOf`. */
const anyOfs = (value) => (!value || typeof value !== "object" ? [] : [...(Array.isArray(value.anyOf) ? [value] : []), ...Object.values(value).flatMap(anyOfs)]);
const firstCreateContent = (schema) => schema.properties.first_section.properties.moments.items.properties.visual_creates.items.properties.content;

const plain = (value) => JSON.parse(JSON.stringify(value));

test("counters and groups: four components joined to route B after the six, each read from its Jev line, each with a guide naming no control", () => {
  assert.deepEqual(api.ROUTE_B_COMPONENTS, [BAR, "math/number_line_solution@1", DOT, "shared/line_graph@1", "shared/scatter_plot@1", "shared/picture_graph@1", ...NEW]);
  assert.deepEqual(NEW.map(featureOf), ["ten_frame", "part_whole", "equal_groups", "share"]);
  for (const component of NEW) {
    assert.ok(definitionOf(component), component);
    assert.equal(api.RECIPE_PLUGIN[component], "math");
    const guidance = api.routeBGuidance(component);
    assert.match(guidance, / Parameters: /u);
    for (const parameter of definitionOf(component).signature) assert.ok(guidance.includes(`${parameter.name}: ${parameter.meaning}`), `${component} ${parameter.name}`);
    assert.doesNotMatch(guidance.split(" Parameters: ")[0], /滑块|滑杆|按钮|拖|点击|点按|轻触|勾选|开关|控件|slider|button|drag|click|tap|checkbox|toggle|switch/iu);
  }
  // part_whole: `given` names which numbers the question gives, and the fields that belong to each value (a fact, in the
  // guide and in each field's own line).
  const guide = api.routeBGuidance(PW);
  assert.match(guide.split(" Parameters: ")[0], /given 写的是题目给出哪些数：parts 时题目给出各部分（parts 的各行），程序加出整体；whole_and_part 时题目给出整体和一个部分（whole 和 part）/u);
  assert.match(guide, /parts: [^|]*\[a list, required when given is parts, and belongs to that value only\]/u);
  assert.match(guide, /whole: [^|]*\[a whole number, required when given is whole_and_part, and belongs to that value only, the lesson can change it\]/u);
  // The others' fields have no such words.
  for (const component of [TEN, EG, SH]) assert.doesNotMatch(api.routeBGuidance(component), /required when/u, component);
});

test("Jev's lines of the four are OLL's own, after every earlier line", async () => {
  const trialLines = JSON.parse(await readFile(new URL("../eval/jev-component-lines-trial.json", import.meta.url), "utf8"));
  for (const component of NEW) assert.equal(trialLines[featureOf(component)], MATH_COMPONENT_LINES[featureOf(component)], component);
  assert.deepEqual(Object.keys(trialLines), ["bar_chart", "dot_plot", "line_graph", "scatter_plot", "picture_graph", ...NEW.map(featureOf)]);
  assert.deepEqual([...ROUTE_B_JEV_LINES], Object.keys(trialLines));
  // make_ten's production line is unchanged (0035 §8), and no production line shares a counters line's name.
  const production = JSON.parse(await readFile(new URL("../eval/jev-component-lines.json", import.meta.url), "utf8"));
  for (const component of NEW) assert.equal(featureOf(component) in production, false, component);
  assert.ok(production.make_ten);
});

test("part_whole's parameters: one branch per `given`, the provider check's shape, wherever a request carries them", () => {
  // One offered: the first request's content.parameters; the parameters-only request; a later section's create.
  assertProbeShape(firstCreateContent(api.buildLessonPlanBootstrapJsonSchema(1, [PW])).properties.parameters, "single");
  for (const builder of ["buildLessonPlanAdmissionBootstrapJsonSchema", "buildCameraLessonPlanAdmissionBootstrapJsonSchema"]) {
    const found = anyOfs(api[builder](1, [PW]));
    assert.equal(found.length, 1, builder);
    assertProbeShape(found[0], builder);
  }
  assertProbeShape(api.buildLessonPlanVisualParametersJsonSchema(PW).properties.parameters, "visual_parameters");
  const later = TABLE["later_create:part_whole"];
  assert.deepEqual(later.rejected, []);
  assertProbeShape(later.requests[1].schema.properties.course_visual_creates.properties.visual_2.properties.content.properties.parameters, "later section");
  assert.deepEqual(later.writes.map(({ component }) => component), [BAR, PW]);
  assert.deepEqual(later.writes[1].args, PW_WHOLE);
  // Two or more offered: under its name, the same branches, beside each other component's own (decision A).
  const keyedContent = firstCreateContent(api.buildLessonPlanBootstrapJsonSchema(1, [BAR, PW]));
  assert.deepEqual(Object.keys(keyedContent.properties), ["bar_chart", "part_whole"]);
  assertProbeShape(keyedContent.properties.part_whole, "keyed");
  assert.deepEqual(keyedContent.properties.bar_chart, firstCreateContent(api.buildLessonPlanBootstrapJsonSchema(1, [BAR])).properties.parameters);
  assertProbeShape(TABLE["mixed:part_whole_no_name"].requests[1].schema.properties.parameters, "asked once, keyed");
  // The other three: one object, as every component before them.
  for (const component of [TEN, EG, SH]) {
    const parameters = firstCreateContent(api.buildLessonPlanBootstrapJsonSchema(1, [component])).properties.parameters;
    assert.equal(parameters.type, "object", component);
    assert.equal("anyOf" in parameters, false, component);
    assert.deepEqual(parameters.required, definitionOf(component).signature.filter((parameter) => parameter.required).map((parameter) => parameter.name), component);
  }
});

test("part_whole under Ajv: each `given` with its own fields is valid; the other set's fields, or a missing own field, are not", () => {
  const ajv = new (Ajv.default ?? Ajv)({ strict: false });
  const single = ajv.compile(api.buildLessonPlanBootstrapJsonSchema(1, [PW]));
  const keyedSchema = ajv.compile(api.buildLessonPlanBootstrapJsonSchema(1, [BAR, PW]));
  const asked = ajv.compile(api.buildLessonPlanVisualParametersJsonSchema(PW));
  const reply = (parameters) => ({ outline: outline([{ feature: "part_whole" }], 1), first_section: { moments: [moment("A", { visual_creates: [create(1, parameters)] })] } });
  const keyedReply = (parameters) => barAndPartWhole(parameters);
  const rows = [
    ["parts, two", PW_PARTS, true],
    ["parts, three", { given: "parts", parts: [{ value: 1 }, { value: 2 }, { value: 3 }], reveal: true, label: "L" }, true],
    ["whole_and_part", { ...PW_WHOLE, show_facts: true }, true],
    ["parts with whole", { ...PW_PARTS, whole: 47 }, false],
    ["parts with part", { ...PW_PARTS, part: 7 }, false],
    ["whole_and_part with parts", { ...PW_WHOLE, parts: [{ value: 6 }, { value: 4 }] }, false],
    ["parts without parts", { given: "parts" }, false],
    ["whole_and_part without part", { given: "whole_and_part", whole: 10 }, false],
    ["no given", { parts: [{ value: 6 }, { value: 4 }] }, false],
    ["a given no set has", { given: "whole", whole: 10, part: 6 }, false],
    ["a part of 2.5", { given: "parts", parts: [{ value: 2.5 }, { value: 4 }] }, false],
  ];
  for (const [name, parameters, valid] of rows) {
    assert.equal(single(reply(parameters)), valid, `single: ${name} ${JSON.stringify(single.errors?.slice(0, 2))}`);
    assert.equal(keyedSchema(keyedReply(parameters)), valid, `keyed: ${name}`);
    assert.equal(asked({ parameters }), valid, `asked: ${name}`);
  }
});

test("every argument combination of each signature compiles, passed to OLL as written", () => {
  const failed = SINGLE.filter(({ name }) => TABLE[name].error || TABLE[name].rejected.length || TABLE[name].adjustments.length || TABLE[name].writes.length !== 1);
  assert.deepEqual(failed.map(({ name }) => [name, TABLE[name].error?.message ?? TABLE[name].rejected[0]?.message ?? TABLE[name].adjustments[0]?.detail ?? `${TABLE[name].writes.length} writes`]), []);
  for (const { name, component, args } of SINGLE) {
    assert.deepEqual(TABLE[name].calls, ["lesson-plan-bootstrap", "practice_1"], name);
    assert.deepEqual(TABLE[name].writes, [{ component, args: plain(args) }], name);
  }
  // The table's size, per component: a change to a signature changes it, and this line says so.
  assert.deepEqual(Object.fromEntries(NEW.map((component) => [featureOf(component), SINGLE.filter((row) => row.component === component).length])),
    { ten_frame: 17, part_whole: 24, equal_groups: 20, share: 22 });
});

test("every combination of the table under Ajv, against its own request's schema (single) and the keyed one beside the bar chart", () => {
  const ajv = new (Ajv.default ?? Ajv)({ strict: false });
  const keyedValidate = Object.fromEntries(NEW.map((component) => [component, ajv.compile(TABLE[`keyed_schema:${featureOf(component)}`].requests[0].schema)]));
  const refused = [];
  for (const { name, component, args } of SINGLE) {
    const single = ajv.compile(TABLE[name].requests[0].schema);
    if (!single(oneSection(component, args).replies.bootstrap[0])) refused.push(`single ${name}: ${JSON.stringify(single.errors?.slice(0, 1))}`);
    if (!keyedValidate[component](keyedReply(component, args))) refused.push(`keyed ${name}: ${JSON.stringify(keyedValidate[component].errors?.slice(0, 1))}`);
  }
  assert.deepEqual(refused, []);
  assert.equal(SINGLE.length, 83);
  for (const component of NEW) assert.deepEqual(TABLE[`keyed_schema:${featureOf(component)}`].rejected, [], component);
  // Schema-valid rows the body settles at the call (0035 §6, recorded by OLL on the card): exactly these.
  const settles = SINGLE.filter(({ component, args }) => (callComponent({ component, args }).settled ?? []).length > 0).map(({ name }) => name);
  assert.deepEqual(settles, ["ten_frame:crossed_at_max", "equal_groups:shown_at_max", "share:dealt_at_max", "share:marked_at_max"]);
  // Values outside `allowed`: inside the schema (types only), refused by OLL at compile by name, the section asked once more.
  for (const { name, component, args, fixed, parameter } of OUTSIDE) {
    const row = TABLE[`outside:${name}`];
    const validate = ajv.compile(row.requests[0].schema);
    assert.equal(validate(oneSection(component, args).replies.bootstrap[0]), true, `${name}: ${JSON.stringify(validate.errors?.slice(0, 1))}`);
    assert.equal(row.rejected.length, 1, name);
    assert.match(row.rejected[0].path ?? row.rejected[0].message, new RegExp(`parameters\\.${parameter}|'${parameter}'`, "u"), `${name}: ${JSON.stringify(row.rejected[0])}`);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], name);
    assert.deepEqual(row.writes, [{ component, args: fixed }], name);
  }
});

test("the parameters asked once: the reply's `given` set alone; earlier fields of the other set dropped, shared ones kept", () => {
  const merged = (name) => TABLE[name].writes[0]?.args;
  for (const name of ["merge:other_set", "merge:other_set_shared_kept", "merge:same_set"]) {
    assert.deepEqual(TABLE[name].calls, ["lesson-plan-bootstrap", "visual_parameters", "practice_1"], name);
    assert.deepEqual(TABLE[name].rejected, [], name);
  }
  assert.deepEqual(merged("merge:other_set"), PW_WHOLE);
  assert.deepEqual(merged("merge:other_set_shared_kept"), { label: "Apples", reveal: true, ...PW_WHOLE });
  assert.deepEqual(merged("merge:same_set"), { label: "Apples", given: "parts", parts: [{ value: 6 }, { value: 4 }] });
  // The request states what was written, as before.
  assert.deepEqual(TABLE["merge:other_set"].requests[1].prompt.visual.written.parameters, { parts: [{ value: 6 }, { value: 4 }] });
});

test("a create with the other set's field, or without its own, is refused by name and asked once more; Coach never picks the set", () => {
  const expected = {
    "wrong_set:parts_and_whole": /'whole' is written only when given is whole_and_part/u,
    "wrong_set:whole_and_part_with_parts": /'parts' is written only when given is parts/u,
    "wrong_set:parts_without_parts": /'parts' is required when given is parts/u,
  };
  for (const [name, message] of Object.entries(expected)) {
    const row = TABLE[name];
    assert.equal(row.rejected.length, 1, name);
    assert.match(row.rejected[0].message, message, name);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], name);
    assert.deepEqual(row.writes, [{ component: PW, args: PW_PARTS }], name);
  }
});

test("a later section sets every adjustable parameter, and is told each card's computed facts as OLL computes them", () => {
  for (const { name, component, args, first, later } of LATER) {
    const row = TABLE[`later:${name}`];
    assert.deepEqual(row.rejected, [], name);
    assert.deepEqual(row.adjustments, [], name);
    assert.deepEqual(row.sets.map(({ target }) => target), [...first, ...later].map(([parameter]) => parameter), name);
    // Every adjustable parameter of the card's set is set (a list's field on some row).
    const targets = new Set([...first, ...later].map(([parameter]) => parameter.replace(/\.r\d+\./u, ".")));
    assert.deepEqual(adjustable(component, args).filter((parameter) => !targets.has(parameter)), [], name);
    // Section 2 is told the card's facts as section 1 left it (OLL's componentCardFacts), and what the learner can set
    // each adjustable parameter of its set to (none of the other set's).
    let card = callComponent({ component, args });
    for (const [parameter, value] of first) card = planLessonSet(definitionOf(component), card, parameter, value).card;
    const expected = componentCardFacts(card).map((fact) => (fact.text ? `${fact.meaning}: ${fact.text}` : fact.meaning));
    const visual = row.requests[1].prompt.visuals_for_section[0];
    assert.equal(visual.mode, "reuse", name);
    assert.deepEqual(visual.computed, expected, name);
    assert.ok(expected.length > 0, name);
    const range = Object.keys(visual.learner_range ?? {});
    if (args.given === "parts") assert.ok(!range.includes("whole") && !range.includes("part") && range.includes("parts.r1.value"), JSON.stringify(range));
    if (args.given === "whole_and_part") assert.ok(range.includes("whole") && range.includes("part") && !range.some((path) => path.startsWith("parts.")), JSON.stringify(range));
  }
  // As OLL computes them (0035 §3): the missing part, the left-over, the fraction of the set.
  const computed = (name) => TABLE[`later:${name}`].requests[1].prompt.visuals_for_section[0].computed;
  assert.ok(computed("part_whole:whole_and_part").some((fact) => /^the other part: .*: 4$/u.test(fact)), JSON.stringify(computed("part_whole:whole_and_part")));
  assert.ok(computed("part_whole:parts").some((fact) => /^the whole: .*: 10$/u.test(fact)), JSON.stringify(computed("part_whole:parts")));
  assert.ok(computed("ten_frame").some((fact) => /: 9$/u.test(fact)), JSON.stringify(computed("ten_frame")));
  // A set on the other set's field is refused by name (OLL) and left out, recorded; the section keeps its other sets.
  const other = TABLE["later:other_set_field"];
  assert.deepEqual(other.calls, ["lesson-plan-bootstrap", "section_2"]);
  assert.match(other.rejected[0]?.message ?? "", /'whole' is written only when given is whole_and_part/u);
  assert.deepEqual(other.adjustments.map(({ kind }) => kind), ["component_set_left_out"]);
  assert.deepEqual(other.sets.map(({ target }) => target), ["reveal"]);
});

test("a set on a hidden choice is refused by name (fixed once the component is called), left out and recorded", () => {
  for (const [parameter, other] of [["given", "reveal"], ["by", "reveal"], ["layout", "turned"], ["frame_size", "show_count"]]) {
    const row = TABLE[`later:hidden:${parameter}`];
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_2"], parameter);
    assert.match(row.rejected[0]?.message ?? "", new RegExp(`'${parameter}' is fixed once the component is called`, "u"), parameter);
    assert.deepEqual(row.adjustments.map(({ kind }) => kind), ["component_set_left_out"], parameter);
    assert.deepEqual(row.sets.map(({ target }) => target), [other], parameter);
  }
});

test("values within `allowed` that the body settles (0035 §6) compile as written; OLL records them on the card, Coach traces none", () => {
  const settled = ["ten_frame:crossed_at_max", "equal_groups:shown_at_max", "share:dealt_at_max", "share:marked_at_max"];
  for (const name of settled) {
    const { component, args } = SINGLE.find((row) => row.name === name);
    assert.ok((callComponent({ component, args }).settled ?? []).length > 0, name);
    assert.deepEqual(TABLE[name].rejected, [], name);
    assert.deepEqual(TABLE[name].adjustments, [], name);
    assert.deepEqual(TABLE[name].writes, [{ component, args }], name);
  }
});

test("a practice target on each component, and on each part_whole set, becomes a task on its card", () => {
  for (const { name, target: [parameter] } of PRACTICE_TARGETS) {
    const row = TABLE[`practice:${name}`];
    assert.deepEqual(row.rejected, [], name);
    assert.deepEqual(row.adjustments, [], name);
    assert.equal(row.final_tasks.length, 1, name);
    assert.equal(row.final_tasks[0].completion.kind, "component_target", name);
    assert.ok(JSON.stringify(row.final_tasks[0].completion).includes(parameter), name);
  }
});

test("mixed offers: part_whole beside the bar chart (both sets) and the dot plot, the three counters components together", () => {
  for (const name of ["mixed:bar+part_whole:parts", "mixed:bar+part_whole:whole_and_part", "mixed:part_whole+dot", "mixed:ten+groups+share"]) {
    assert.deepEqual(TABLE[name].rejected, [], name);
    assert.deepEqual(TABLE[name].calls, ["lesson-plan-bootstrap", "practice_1"], name);
  }
  assert.deepEqual(TABLE["mixed:bar+part_whole:parts"].writes.map(({ component, args }) => [component, args.given]), [[BAR, undefined], [PW, "parts"]]);
  assert.deepEqual(TABLE["mixed:bar+part_whole:whole_and_part"].writes[1].args, PW_WHOLE);
  assert.deepEqual(TABLE["mixed:part_whole+dot"].writes.map(({ component }) => component), [PW, DOT]);
  assert.deepEqual(TABLE["mixed:ten+groups+share"].writes.map(({ component }) => component), [TEN, EG, SH]);
  // Under no name: part_whole's own parameters asked once, the reply's set kept as written.
  const noName = TABLE["mixed:part_whole_no_name"];
  assert.deepEqual(noName.calls, ["lesson-plan-bootstrap", "visual_parameters", "practice_1"]);
  assert.deepEqual(noName.writes[1], { component: PW, args: PW_WHOLE });
  // The request's schema as sent, under Ajv: the reply as written is valid; part_whole's other set under its name is not.
  const ajv = new (Ajv.default ?? Ajv)({ strict: false });
  for (const [name, pw, other] of [["mixed:bar+part_whole:parts", PW_PARTS, { ...PW_PARTS, part: 7 }], ["mixed:bar+part_whole:whole_and_part", PW_WHOLE, { ...PW_WHOLE, parts: [{ value: 6 }, { value: 4 }] }]]) {
    const validate = ajv.compile(TABLE[name].requests[0].schema);
    assert.equal(validate(barAndPartWhole(pw)), true, `${name}: ${JSON.stringify(validate.errors?.slice(0, 2))}`);
    assert.equal(validate(barAndPartWhole(other)), false, name);
  }
  assert.deepEqual(Object.keys(firstCreateContent(TABLE["mixed:ten+groups+share"].requests[0].schema).properties), ["ten_frame", "equal_groups", "share"]);
});

test("Jev's top 3 across families: make_ten first stays legacy; a counters line first is route B; one below the floor is left out", () => {
  const scope = (scores) => {
    const each = api.componentScopeFor(scores);
    return { protocol: each.protocol, picked: each.picked.map(({ component }) => component), dropped: each.dropped_by_protocol.map(({ line }) => line), below: each.below_route_b_floor.map(({ line }) => line) };
  };
  assert.deepEqual(scope({ make_ten: 0.6, ten_frame: 0.3, none: 0.1 }), { protocol: "legacy", picked: ["make_ten"], dropped: ["ten_frame"], below: [] });
  assert.deepEqual(scope({ ten_frame: 0.6, make_ten: 0.3, share: 0.1 }), { protocol: "route_b", picked: [TEN], dropped: ["make_ten"], below: ["share"] });
  assert.deepEqual(scope({ equal_groups: 0.5, share: 0.3, part_whole: 0.15, bar_chart: 0.05 }), { protocol: "route_b", picked: [EG, SH, PW], dropped: [], below: ["bar_chart"] });
  // A tie within route B goes to the earlier component (the data charts before the counters); across families, legacy.
  assert.deepEqual(scope({ part_whole: 0.5, bar_chart: 0.5 }).picked, [BAR, PW]);
  assert.deepEqual(scope({ ten_frame: 0.5, make_ten: 0.5 }), { protocol: "legacy", picked: ["make_ten"], dropped: ["ten_frame"], below: [] });
});

test("the provider-schema helpers read an anyOf's branches: decimals rewritten in each; a reply's decimals read in its own `given`'s branch", () => {
  const branch = (given, extra) => ({ type: "object", additionalProperties: false, required: ["given"], properties: { given: { enum: [given] }, ...extra } });
  const schema = { type: "object", properties: { parameters: { anyOf: [
    branch("a", { x: { type: "number" }, list: { type: "array", minItems: 1, items: { type: "number" } } }),
    branch("b", { y: { type: "number" } }),
  ] } } };
  const sent = api.vertexCompatible(schema);
  const [a, b] = sent.properties.parameters.anyOf;
  assert.deepEqual(a.properties.x, { $ref: "#/$defs/modelDecimal" });
  assert.deepEqual(a.properties.list, { type: "array", items: { $ref: "#/$defs/modelDecimal" } });
  assert.deepEqual(b.properties.y, { $ref: "#/$defs/modelDecimal" });
  assert.ok(sent.$defs.modelDecimal);
  // The written `given` picks the branch; none written as a branch's: the value as written (OLL names what is wrong).
  assert.deepEqual(api.coerceModelNumbers({ parameters: { given: "a", x: d(2.5) } }, schema, "$"), { parameters: { given: "a", x: 2.5 } });
  assert.deepEqual(api.coerceModelNumbers({ parameters: { given: "b", y: d(1.25) } }, schema, "$"), { parameters: { given: "b", y: 1.25 } });
  assert.deepEqual(api.coerceModelNumbers({ parameters: { given: "c", y: d(1.25) } }, schema, "$"), { parameters: { given: "c", y: d(1.25) } });
  // part_whole's own (whole numbers only): unchanged by the reading.
  assert.deepEqual(api.coerceLessonPlanVisualParametersModelNumbers({ parameters: PW_WHOLE }, PW), { parameters: PW_WHOLE });
});
