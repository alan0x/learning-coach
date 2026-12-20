// The number line family as route B components (Phase 2B-5; OLL decision 0039): number_line_steps, number_line_skips,
// number_line_points and number_line_names. Free table, as the fraction models' (test/route-b-fraction.test.mjs): for each
// new component, the argument combinations its signature allows (test/route-b-signature-table.mjs, generated from OLL's
// signatures: one set per value of `unknown` for the steps and skips lines) and the design's named rows are written by a
// stubbed reply and run through the real generation path to a compiled lesson, with no model call. Combinations OLL
// refuses (`valid`, decision 0039 §9) are refused by name and asked once more. Then: the request schemas, every adjustable
// parameter set in a later section, told each card's facts as OLL computes them; a set on a hidden choice; practice
// targets; mixed offers; Jev's lines as OLL writes them; Jev's top 3 with the steps line in both families; the two
// retired legacy lines (number_line, number_line_compare) never offered beside route B, and offered again with the kill
// switch.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, adjustableAddresses, callComponent, componentCardFacts, parameterLimits, planLessonSet } from "octos-lesson-language";
import { MATH_COMPONENT_LINES } from "octos-lesson-language/plugin-math";
import { BAR, barArgs, create, d, keyed as keyedCreate, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";
import { combinations, parameterSets, providerArgs } from "./route-b-signature-table.mjs";
import { ROUTE_B_JEV_LINES } from "../scripts/eval-math-expressiveness.mjs";
import Ajv from "ajv";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

const ST = "math/number_line_steps@1", SK = "math/number_line_skips@1", PT = "math/number_line_points@1", NM = "math/number_line_names@1";
const NEW = [ST, SK, PT, NM];
const FS = "math/fraction_strips@1", HG = "math/hundred_grid@1";
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const featureOf = (component) => api.ROUTE_B_NAMES[component];
const PRACTICE = { answer_activities: [] };
const keyed = (position, component, parameters) => keyedCreate(position, featureOf(component), parameters);
/** As the provider writes them ({ mantissa, scale } for every number), and as OLL receives them. */
const written = (component, args) => providerArgs(definitionOf(component), args);
const plain = (value) => JSON.parse(JSON.stringify(value));

// --- The table ---------------------------------------------------------------------------------------------------
// Every number of the four cards is text as the question writes it (OLL decision 0039 §2, owner 2026-12-09 (a)); the
// model writes no unit.
// The required numbers of a set where a mid value would not do: a skips line asked for its count or size needs an end
// it can reach from the start.
const BASE = {
  [ST]: (set) => (set.given.unknown === "move" ? { start: "5", end: "12" } : set.given.unknown === "start" ? { end: "12", moves: [{ by: "3" }] } : { start: "8", moves: [{ by: "5" }] }),
  [SK]: (set) => (set.given.unknown === "end" ? { size: "3", count: 4, direction: "forward" } : set.given.unknown === "count" ? { size: "3", end: "12" } : { count: 4, end: "12" }),
  [PT]: () => ({ values: [{ value: "2" }, { value: "5" }] }),
  [NM]: () => ({ values: [{ value: "3/4" }] }),
};
const VALUES = { [ST]: {}, [SK]: {}, [PT]: {}, [NM]: {} };
/** The design's named rows (decision 0039 §3–§6), beside the generated ones. */
const NAMED = {
  [ST]: {
    make_ten: { unknown: "end", start: "8", moves: [{ by: "2", label: "凑十" }, { by: "3" }] },
    next_ten: { unknown: "end", start: "38", moves: [{ by: "5" }], via: "next_ten" },
    three_moves: { unknown: "end", start: "27", moves: [{ by: "10" }, { by: "10" }, { by: "5" }] },
    take_away: { unknown: "end", start: "13", moves: [{ by: "-5" }], via: "next_ten" },
    unknown_start: { unknown: "start", end: "8", moves: [{ by: "3" }] },
    unknown_move: { unknown: "move", start: "5", end: "12" },
    below_zero: { unknown: "end", start: "3", moves: [{ by: "-5" }] },
    decimals: { unknown: "end", start: "0.8", moves: [{ by: "0.5" }], via: "next_whole" },
    quarters: { unknown: "end", start: "3/4", moves: [{ by: "1/2" }], mixed: true },
    mixed_number: { unknown: "end", start: "1 3/4", moves: [{ by: "-1/2" }], mixed: true },
    eighths: { unknown: "end", start: "6/8", moves: [{ by: "1/8" }] },
    halves_and_thirds: { unknown: "end", start: "1/2", moves: [{ by: "1/3" }] },
    negative_decimal: { unknown: "end", start: "-1.5", moves: [{ by: "0.25" }] },
    hidden: { unknown: "end", start: "8", moves: [{ by: "5" }], reveal: false },
  },
  [SK]: {
    four_threes: { unknown: "end", size: "3", count: 4, direction: "forward" },
    count_of: { unknown: "count", start: "0", size: "3", end: "12" },
    remainder: { unknown: "count", start: "0", size: "3", end: "14" },
    size_of: { unknown: "size", start: "0", count: 4, end: "12" },
    size_not_whole: { unknown: "size", start: "0", count: 3, end: "7" },
    back: { unknown: "end", start: "12", size: "3", count: 4, direction: "back" },
    count_back: { unknown: "count", start: "12", size: "4", end: "0" },
    quarters: { unknown: "end", size: "1/4", count: 6, mixed: true, direction: "forward" },
    thirds: { unknown: "end", size: "2/3", count: 4, direction: "forward" },
    halves_from_below: { unknown: "end", start: "-1", size: "0.5", count: 5, direction: "forward" },
    twenty_ones: { unknown: "end", size: "1", count: 20, direction: "forward" },
    hidden: { unknown: "end", size: "3", count: 4, reveal: false, direction: "forward" },
  },
  [PT]: {
    integers_order: { values: [{ value: "-3" }, { value: "2" }, { value: "5" }], show: "order" },
    mixed_units: { values: [{ value: "-3" }, { value: "1/2" }, { value: "2.5" }], show: "order" },
    gaps: { values: [{ value: "2" }, { value: "5" }, { value: "9" }], show: "gaps" },
    from_zero: { values: [{ value: "-4" }, { value: "3" }], show: "from_zero" },
    zoom: { values: [{ value: "0.37" }, { value: "0.4" }], zoom: true },
    thirds: { values: [{ value: "1/3" }, { value: "1/2" }], show: "order" },
    eighths: { values: [{ value: "6/8" }, { value: "3/4" }], show: "order" },
    far_apart: { values: [{ value: "250" }, { value: "1750" }], show: "gaps" },
    labelled: { values: [{ value: "0", label: "不可能" }, { value: "1/2", label: "一半" }, { value: "1", label: "一定" }] },
    number_labels: { values: [{ value: "0.37", label: "0.37" }, { value: "1 3/4", label: "Ana" }] },
    hidden: { values: [{ value: "2" }, { value: "5" }], show: "gaps", reveal: false },
  },
  [NM]: {
    three_quarters_all: { values: [{ value: "3/4" }], as_lowest: true, as_decimal: true, as_percent: true },
    equivalent_lines: { values: [{ value: "1/2" }], lines: [{ parts: 2 }, { parts: 4 }, { parts: 8 }] },
    six_eighths: { values: [{ value: "6/8" }], as_lowest: true },
    decimal: { values: [{ value: "0.75" }], as_lowest: true },
    off_tick: { values: [{ value: "1/3" }], lines: [{ parts: 3 }, { parts: 8 }] },
    mixed: { values: [{ value: "1 3/4" }], mixed: true },
    two_values: { values: [{ value: "1/4" }, { value: "1/2" }], lines: [{ parts: 4 }] },
    hidden: { values: [{ value: "3/4" }], as_decimal: true, reveal: false },
  },
};
const SINGLE = [];
for (const component of NEW) {
  const definition = definitionOf(component);
  for (const [name, args] of Object.entries(combinations(definition, { values: VALUES[component], base: BASE[component] }))) SINGLE.push({ name: `${featureOf(component)}:${name}`, component, args });
  for (const [name, args] of Object.entries(NAMED[component])) SINGLE.push({ name: `${featureOf(component)}:named:${name}`, component, args });
}
/** Whether OLL takes a combination at the call (the stubbed lesson compiles it, or refuses it by name). */
const takes = ({ component, args }) => { try { callComponent({ component, args }); return true; } catch { return false; } };

/** A create OLL takes, for a section asked once more. */
const FIXED = {
  [ST]: { unknown: "end", start: "8", moves: [{ by: "5" }] },
  [SK]: { unknown: "end", size: "3", count: 4, direction: "forward" },
  [PT]: { values: [{ value: "2" }, { value: "5" }] },
  [NM]: { values: [{ value: "3/4" }] },
};
const oneSection = (component, args) => ({
  offered: [component],
  replies: { bootstrap: [{ outline: outline([{ feature: featureOf(component) }], 1), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(component, args))] })] } }], section_1: [PRACTICE] },
});
const refusedSection = (component, args) => ({
  offered: [component],
  replies: {
    ...oneSection(component, args).replies,
    section_1: [{ moments: [moment("Again.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: written(component, FIXED[component]) } } } }, PRACTICE],
  },
});
const keyedReply = (component, args) => ({
  outline: outline([{ feature: "bar_chart" }, { feature: featureOf(component), relation: "supporting", related: 1 }], 1),
  first_section: { moments: [moment("Two pictures.", { visual_creates: [keyedCreate(1, "bar_chart", barArgs()), keyed(2, component, written(component, args))] })] },
});

// --- Later sections: every adjustable parameter of each component -------------------------------------------------------
/** A number written as text, in a set or a target: the model writes it in `number_text`. */
const T = (text) => ({ text });
const valueOf = (value) => (value && typeof value === "object" && "text" in value ? value.text : value);
const tset = (position, parameter, value) => (value && typeof value === "object" && "text" in value
  ? { course_visual: position, parameter, number_text: value.text } : set(position, parameter, value));
const LATER = [
  { name: "number_line_steps", component: ST, args: { unknown: "end", start: "8", moves: [{ by: "2" }, { by: "3" }] }, first: [["moves.r2.by", T("4")]], later: [["start", T("7")], ["moves.r1.by", T("3")], ["shown", 1], ["reveal", false]] },
  { name: "number_line_skips", component: SK, args: { unknown: "end", size: "3", count: 4, direction: "forward" }, first: [["count", 5]], later: [["start", T("1")], ["size", T("2")], ["reveal", false]] },
  { name: "number_line_points", component: PT, args: { values: [{ value: "2" }, { value: "5" }, { value: "-1" }], show: "gaps" }, first: [["values.r1.value", T("3")]], later: [["values.r2.value", T("6")], ["values.r3.value", T("-2")], ["show", "order"], ["reveal", false]] },
  { name: "number_line_names", component: NM, args: { values: [{ value: "3/4" }], lines: [{ parts: 4 }, { parts: 8 }] }, first: [["lines.r2.parts", 12]], later: [["values.r1.value", T("1/2")], ["lines.r1.parts", 2], ["reveal", false]] },
  // Fractions in a set: a quarter line's move set to a third (the line's unit becomes twelfths).
  { name: "number_line_steps_fractions", component: ST, args: { unknown: "end", start: "1/2", moves: [{ by: "3/4" }] }, first: [["moves.r1.by", T("1/3")]], later: [["start", T("1 1/4")], ["shown", 0], ["reveal", false]] },
];
/** A set of a number written as text in `number` (held on the card's unit), in both fields (the text is taken), or in neither. */
// A number written as text is set in number_text. Since the typed sets (owner 2026-12-12, sets (B)) the request's
// branch for it has no other value field, so the provider cannot write number alone or both
// (test/route-b-set-addresses.test.mjs); if a reply still does, the program reads it as before the branches.
const FIELDS = [
  ["number_text", { course_visual: 1, parameter: "start", number_text: "7" }, "7"],
  ["number_only", { course_visual: 1, parameter: "start", number: d(7) }, 7],
  ["both", { course_visual: 1, parameter: "start", number: d(9), number_text: "7" }, "7"],
];
/** The adjustable parameters of a component's first set (unknown end for the steps and skips lines). */
const adjustable = (component) => parameterSets(definitionOf(component))[0].parameters
  .flatMap((parameter) => parameter.type === "rows"
    ? parameter.rows.fields.filter((field) => field.access === "adjustable").map((field) => `${parameter.name}.${field.name}`)
    : parameter.access === "adjustable" ? [parameter.name] : []);

const PRACTICE_TARGETS = [
  { name: "number_line_steps", component: ST, args: { unknown: "end", start: "8", moves: [{ by: "2" }, { by: "3" }] }, target: ["moves.r2.by", T("5")] },
  { name: "number_line_skips", component: SK, args: { unknown: "end", size: "3", count: 4, direction: "forward" }, target: ["count", 5] },
  { name: "number_line_points", component: PT, args: { values: [{ value: "2" }, { value: "5" }] }, target: ["values.r1.value", T("4")] },
  { name: "number_line_names", component: NM, args: { values: [{ value: "3/4" }], lines: [{ parts: 4 }, { parts: 8 }] }, target: ["lines.r1.parts", 2] },
  // A fraction target, written over another denominator than the card's (2/8 on a quarter line), and a number in `number`.
  { name: "number_line_steps_fraction", component: ST, args: { unknown: "end", start: "1/2", moves: [{ by: "3/4" }] }, target: ["moves.r1.by", T("2/8")] },
  { name: "number_line_points_number", component: PT, args: { values: [{ value: "2" }, { value: "5" }] }, target: ["values.r1.value", 4] },
];
/** A practice target on the points line's `show`: the lesson's alone (decision 0039 §18), no task, left out and recorded. */
const SHOW_TARGET = { name: "number_line_points_show", component: PT, args: { values: [{ value: "2" }, { value: "5" }] }, target: ["show", "order"] };

/** A set on a hidden choice, then a set the card takes: [component, args, hidden parameter, its value, the other set]. */
const HIDDEN = [
  [ST, FIXED[ST], "via", "next_ten", "reveal"],
  [SK, FIXED[SK], "unit", "1/2", "reveal"],
  // The points line's `show` is the lesson's to switch since owner 2026-12-10 (decision 0039 §18); `zoom` stays fixed.
  [PT, FIXED[PT], "zoom", true, "reveal"],
  [NM, FIXED[NM], "as_percent", true, "reveal"],
];

/** [name, component, a create without its set's field, the parameters the reply writes]. */
const MISSING = [
  ["missing:moves", ST, { unknown: "start", end: "8" }, { unknown: "start", end: "8", moves: [{ by: "3" }] }],
  ["missing:direction", SK, { unknown: "end", size: "3", count: 4 }, { unknown: "end", size: "3", count: 4, direction: "back", start: "12" }],
];
/** [name, component, the create's fields (no unknown), the reply's parameters, the parameters OLL is given]. */
const MERGE = [
  ["merge:steps_to_move", ST, { start: "5", moves: [{ by: "3" }] }, { unknown: "move", end: "12" }, { start: "5", unknown: "move", end: "12" }],
  ["merge:skips_to_count", SK, { size: "3", count: 4, direction: "forward" }, { unknown: "count", end: "12" }, { size: "3", unknown: "count", end: "12" }],
  ["merge:skips_same_set", SK, { size: "3", count: 4 }, { unknown: "end", direction: "forward" }, { size: "3", count: 4, unknown: "end", direction: "forward" }],
].map(([name, component, earlier, asked, given]) => [name, component, plain(earlier), asked, given]);
const LATER_CREATES = [
  ...["end", "start", "move"].map((unknown) => [`steps_${unknown}`, ST, unknown === "end" ? { unknown, start: "8", moves: [{ by: "5" }] } : unknown === "start" ? { unknown, end: "12", moves: [{ by: "5" }] } : { unknown, start: "8", end: "13" }]),
  ...["end", "count", "size"].map((unknown) => [`skips_${unknown}`, SK, unknown === "end" ? { unknown, size: "3", count: 4, direction: "forward" } : unknown === "count" ? { unknown, size: "3", end: "12" } : { unknown, count: 4, end: "12" }]),
];

const TABLE = runScenarios([
  ...SINGLE.map(({ name, component, args }) => ({ name, keep_requests: true, ...(takes({ component, args }) ? oneSection(component, args) : refusedSection(component, args)) })),
  ...NEW.map((component) => ({ name: `keyed_schema:${featureOf(component)}`, keep_requests: true, offered: [BAR, component], replies: { section_1: [PRACTICE],
    bootstrap: [keyedReply(component, FIXED[component])] } })),
  // Refused by name (decision 0039 §9), asked once more.
  { name: "refused:size_zero", keep_requests: true, ...refusedSection(SK, { unknown: "end", size: "0", count: 3, direction: "forward" }) },
  { name: "refused:size_past_distance", keep_requests: true, ...refusedSection(SK, { unknown: "count", start: "0", size: "3", end: "2" }) },
  { name: "refused:more_than_24_jumps", keep_requests: true, ...refusedSection(SK, { unknown: "count", start: "0", size: "1", end: "30" }) },
  { name: "refused:start_is_end", keep_requests: true, ...refusedSection(SK, { unknown: "size", start: "5", count: 2, end: "5" }) },
  { name: "refused:not_a_number", keep_requests: true, ...refusedSection(NM, { values: [{ value: "three quarters" }] }) },
  { name: "refused:no_line_holds", keep_requests: true, ...refusedSection(ST, { unknown: "end", start: "1/5", moves: [{ by: "1/7" }] }) },
  { name: "refused:names_below_zero", keep_requests: true, ...refusedSection(NM, { values: [{ value: "-1/2" }] }) },
  ...LATER.map(({ name, component, args, first, later }) => ({
    name: `later:${name}`, keep_requests: true, offered: [component],
    replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [
        moment("The first one.", { visual_creates: [create(1, written(component, args))] }),
        moment("A change.", { sets: first.map(([parameter, value]) => tset(1, parameter, value)) }),
      ] } }],
      section_2: [{ moments: [moment("Now the rest.", { sets: later.map(([parameter, value]) => tset(1, parameter, value)) })] }],
    },
  })),
  // The steps line's start set in \`number\` alone, or in both fields.
  ...FIELDS.map(([name, entry]) => ({
    name: `fields:${name}`, offered: [ST], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(ST) }]), first_section: { moments: [moment("A", { visual_creates: [create(1, written(ST, FIXED[ST]))] })] } }],
      section_2: [{ moments: [moment("B", { sets: [entry] })] }],
    },
  })),
  ...[...PRACTICE_TARGETS, SHOW_TARGET].map(({ name, component, args, target: [parameter, value] }) => ({
    name: `practice:${name}`, offered: [component], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(component, args))] })] } }],
      section_2: [{ moments: [moment("Look again.")], component_activities: [{ ...tset(1, parameter, value), goal: "Change it." }] }],
    },
  })),
  // A set on a hidden choice: fixed once the component is called (OLL), left out and recorded.
  ...HIDDEN.map(([component, args, parameter, value, other]) => ({
    name: `later:hidden:${featureOf(component)}:${parameter}`, offered: [component], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("A", { visual_creates: [create(1, written(component, args))] })] } }],
      section_2: [{ moments: [moment("B", { sets: [set(1, parameter, value), set(1, other, false)] })] }],
    },
  })),
  // A create without its own set's field: its parameters asked once (`visual_parameters`), the reply's set kept.
  ...MISSING.map(([name, component, args, asked]) => ({ name, keep_requests: true, offered: [component], replies: {
    bootstrap: [{ outline: outline([{ feature: featureOf(component) }], 1), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(component, args))] })] } }],
    visual_parameters: [{ parameters: written(component, asked) }], section_1: [PRACTICE],
  } })),
  // The parameters asked once after a create wrote no `unknown`: the reply's set alone is kept; an earlier field that
  // belongs to the reply's set too stays (a field of several values, decision 0039 §3), the others are dropped.
  ...MERGE.map(([name, component, earlier, asked]) => ({ name, keep_requests: true, offered: [component], replies: {
    bootstrap: [{ outline: outline([{ feature: featureOf(component) }], 1), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(component, earlier))] })] } }],
    visual_parameters: [{ parameters: written(component, asked) }], section_1: [PRACTICE],
  } })),
  // First drawn in a later section, in each set of the steps and skips lines.
  ...LATER_CREATES.map(([name, component, args]) => ({ name: `later_create:${name}`, keep_requests: true, offered: [component], replies: {
    // Section 1 writes a note (a section draws something); the line is first drawn in section 2.
    bootstrap: [{ outline: { ...outline([{ feature: featureOf(component), create: 2 }]), sections: [{ purpose: "S1", reusable_items: [{ kind: "board_item", board_kind: "note" }] }, { purpose: "S2" }] },
      first_section: { moments: [moment("First, the question.", { note_creates: [{ reusable_item: 1, content: { title: "Question", items: ["How far?"] } }] })] } }],
    section_2: [{ moments: [moment("Now the line.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: written(component, args) } } } }],
  } })),
  // Mixed offers: three of the family together; the names line beside the fraction strips and the hundred grid.
  { name: "mixed:steps+skips+points", keep_requests: true, offered: [ST, SK, PT], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "number_line_steps" }, { feature: "number_line_skips", relation: "supporting", related: 1 }, { feature: "number_line_points", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Three lines.", { visual_creates: [ST, SK, PT].map((component, index) => keyed(index + 1, component, written(component, FIXED[component]))) })] },
  }] } },
  { name: "mixed:names+strips+grid", keep_requests: true, offered: [NM, FS, HG], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "number_line_names" }, { feature: "fraction_strips", relation: "supporting", related: 1 }, { feature: "hundred_grid", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Three pictures.", { visual_creates: [
      keyed(1, NM, written(NM, FIXED[NM])),
      keyed(2, FS, { strips: [{ numerator: 3, denominator: 4 }, { numerator: 6, denominator: 8 }] }),
      keyed(3, HG, { shaded: 75 }),
    ] })] },
  }] } },
]);

// --- Tests ---------------------------------------------------------------------------------------------------------
test("the number line family: four components joined to route B after the fraction models, each read from its Jev line, each with a guide naming no control", () => {
  assert.deepEqual(api.ROUTE_B_COMPONENTS.slice(16, 20), NEW);
  assert.equal(api.ROUTE_B_COMPONENTS.length, 34);
  assert.deepEqual(NEW.map(featureOf), ["number_line_steps", "number_line_skips", "number_line_points", "number_line_names"]);
  for (const component of NEW) {
    assert.ok(definitionOf(component), component);
    assert.equal(api.RECIPE_PLUGIN[component], "math");
    const guidance = api.routeBGuidance(component);
    for (const parameter of definitionOf(component).signature.filter((each) => !each.program)) assert.ok(guidance.includes(`${parameter.name}: ${parameter.meaning}`), `${component} ${parameter.name}`);
    // The unit is the program's (decision 0039 §2): never asked of the model.
    assert.doesNotMatch(guidance, /\bunit: /u, component);
    assert.match(guidance, /a number written as text, as the question writes it: 3, -2, 0\.75, 3\/4, 1 3\/4/u, component);
    assert.doesNotMatch(guidance.split(" Parameters: ")[0], /滑块|滑杆|按钮|拖|点击|点按|轻触|勾选|开关|控件|slider|button|drag|click|tap|checkbox|toggle|switch/iu, component);
  }
  // What each guide must state: which numbers each `unknown` gives; when another component fits better.
  const guide = (component) => api.routeBGuidance(component).split(" Parameters: ")[0];
  assert.match(guide(ST), /start 属于 end 和 move，end 属于 start 和 move，moves 属于 end 和 start/u);
  assert.match(guide(ST), /用 number_line_skips/u);
  assert.match(guide(SK), /size 属于 end 和 count，count 属于 end 和 size，end 属于 count 和 size，direction 只属于 end/u);
  assert.match(guide(SK), /用 number_line_steps/u);
  assert.match(guide(PT), /用 number_line_names/u);
  assert.match(guide(PT), /用 fraction_strips/u);
  assert.match(guide(NM), /用 number_line_points/u);
  assert.match(guide(NM), /用 hundred_grid/u);
  // The parameter text names the sets each conditional parameter belongs to (required_when `in`).
  assert.match(api.routeBGuidance(ST), /start: [^|]*required when unknown is end or move/u);
  assert.match(api.routeBGuidance(SK), /direction: [^|]*required when unknown is end/u);
});

test("Jev's lines are OLL's own: the three new lines after every earlier line; the steps line widened in its place; the two retired lines gone", async () => {
  const trialLines = JSON.parse(await readFile(new URL("../eval/jev-component-lines-trial.json", import.meta.url), "utf8"));
  const production = JSON.parse(await readFile(new URL("../eval/jev-component-lines.json", import.meta.url), "utf8"));
  for (const component of [SK, PT, NM]) {
    assert.equal(trialLines[featureOf(component)], MATH_COMPONENT_LINES[featureOf(component)], component);
    assert.ok(trialLines[featureOf(component)].length <= 200, component);
    assert.equal(featureOf(component) in production, false, component);
  }
  assert.deepEqual(Object.keys(trialLines).slice(15, 18), [SK, PT, NM].map(featureOf));
  assert.deepEqual([...ROUTE_B_JEV_LINES], Object.keys(trialLines));
  // The steps line serves both families (as the solution line does): one line, in the standing lines, OLL's widened text.
  assert.equal(production.number_line_steps, MATH_COMPONENT_LINES.number_line_steps);
  assert.equal("number_line_steps" in trialLines, false);
  // Decision 0039 §1: Jev is no longer asked about the one-move line or the comparison line.
  for (const line of ["number_line", "number_line_compare"]) {
    assert.equal(line in production, false, line);
    assert.equal(line in MATH_COMPONENT_LINES, false, line);
  }
});

test("the request schemas: one branch per `unknown` for the steps and skips lines, one object for points and names; numbers as the provider writes them", () => {
  const parameters = (component) => api.buildLessonPlanBootstrapJsonSchema(1, [component]).properties.first_section.properties.moments.items.properties.visual_creates.items.properties.content.properties.parameters;
  const steps = parameters(ST);
  assert.deepEqual(steps.anyOf.map((branch) => branch.properties.unknown.enum), [["end"], ["start"], ["move"]]);
  assert.deepEqual(steps.anyOf.map((branch) => branch.required), [["unknown", "start", "moves"], ["unknown", "end", "moves"], ["unknown", "start", "end"]]);
  const skips = parameters(SK);
  assert.deepEqual(skips.anyOf.map((branch) => branch.properties.unknown.enum), [["end"], ["count"], ["size"]]);
  assert.deepEqual(skips.anyOf.map((branch) => branch.required), [["unknown", "size", "count", "direction"], ["unknown", "size", "end"], ["unknown", "count", "end"]]);
  assert.equal("direction" in skips.anyOf[1].properties, false);
  for (const component of [PT, NM]) {
    assert.equal(parameters(component).type, "object", component);
    assert.equal("anyOf" in parameters(component), false, component);
  }
  assert.deepEqual(parameters(PT).required, ["values"]);
  assert.deepEqual(parameters(NM).required, ["values"]);
  // Every number of a number type as the provider writes it; no first section's decimals opened.
  for (const component of NEW) assert.doesNotMatch(JSON.stringify(parameters(component)), /modelDecimalOpen/u, component);
  // A number written as text is a string; the program's unit is in no schema (decision 0039 §2).
  assert.deepEqual(steps.anyOf[0].properties.start, { type: "string" });
  assert.deepEqual(steps.anyOf[0].properties.moves.items.properties.by, { type: "string" });
  assert.deepEqual(parameters(PT).properties.values.items.properties.value, { type: "string" });
  for (const component of NEW) assert.doesNotMatch(JSON.stringify(parameters(component)), /"unit"/u, component);
});

test("sets and practice targets take a number written as text in number_text, and the request says so, only where a number line card is in play", () => {
  // A later section of the steps line: number_text in its sets and its targets; the prompt line about text numbers.
  const later = TABLE["later:number_line_steps"].requests[1];
  const items = (schema, key) => JSON.stringify(schema).includes(`"${key}"`);
  assert.ok(items(later.schema, "number_text"), "sets take number_text");
  assert.match(later.system, /照题目写出的样子写.*number_text/u);
  // Told the card's numbers and the learner's range as text on the card's unit, without the program's unit.
  const visual = TABLE["later:number_line_steps_fractions"].requests[1].prompt.visuals_for_section[0];
  assert.deepEqual(visual.now.moves.map(({ by }) => by), ["4/12"]);
  assert.equal(visual.now.start, "6/12");
  assert.equal("unit" in visual.now, false);
  assert.equal(visual.learner_range.start.step, "1/12");
  // A bar chart lesson's requests are as they were: no number_text, no line about it.
  const bar = runScenarios([{ name: "bar", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [moment("A", { visual_creates: [create(1, barArgs())] })] } }],
    section_2: [{ moments: [moment("B")] }],
  } }]).bar;
  for (const request of bar.requests) assert.doesNotMatch(JSON.stringify(request), /number_text/u);
});

test("every argument combination of each signature compiles as written, or is refused by name and asked once more (decision 0039 §9)", () => {
  const refused = SINGLE.filter((row) => !takes(row)).map(({ name }) => name);
  for (const { name, component, args } of SINGLE) {
    const row = TABLE[name];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    if (refused.includes(name)) {
      assert.equal(row.rejected.length, 1, name);
      assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], name);
      assert.deepEqual(row.writes, [{ component, args: plain(FIXED[component]) }], name);
      continue;
    }
    assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    assert.deepEqual(row.adjustments, [], name);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "practice_1"], name);
    // Passed to OLL as written: nothing filled in, renamed or settled by Coach.
    assert.deepEqual(row.writes, [{ component, args: plain(args) }], name);
  }
  // Every named row of the design compiles.
  assert.deepEqual(refused.filter((name) => name.includes(":named:")), []);
  assert.deepEqual([...refused].sort(), [...REFUSED].sort());
  // The table's size, per component: a change to a signature changes it, and this line says so.
  assert.deepEqual(Object.fromEntries(NEW.map((component) => [featureOf(component), SINGLE.filter((row) => row.component === component).length])), SIZES);
});

test("every combination of the table under Ajv, against its own request's schema and the keyed one beside the bar chart", () => {
  const ajv = new (Ajv.default ?? Ajv)({ strict: false });
  const keyedValidate = Object.fromEntries(NEW.map((component) => [component, ajv.compile(TABLE[`keyed_schema:${featureOf(component)}`].requests[0].schema)]));
  const invalid = [];
  for (const { name, component, args } of SINGLE) {
    const single = ajv.compile(TABLE[name].requests[0].schema);
    if (!single(oneSection(component, args).replies.bootstrap[0])) invalid.push(`single ${name}: ${JSON.stringify(single.errors?.slice(0, 1))}`);
    if (!keyedValidate[component](keyedReply(component, args))) invalid.push(`keyed ${name}: ${JSON.stringify(keyedValidate[component].errors?.slice(0, 1))}`);
  }
  assert.deepEqual(invalid, []);
  for (const component of NEW) assert.deepEqual(TABLE[`keyed_schema:${featureOf(component)}`].rejected, [], component);
});

test("no card the signature table draws gives the learner a control of one value (decision 0039 §8, the room)", () => {
  let cards = 0;
  const single = [];
  for (const row of SINGLE.filter((each) => [ST, SK].includes(each.component) && takes(each))) {
    const card = callComponent({ component: row.component, args: row.args });
    cards += 1;
    for (const address of adjustableAddresses(definitionOf(row.component), card.args)) {
      const limits = parameterLimits(definitionOf(row.component), card, address.path);
      if (limits && (limits.type === "number" || limits.type === "integer") && !(limits.max > limits.min)) single.push(`${row.name} ${address.path} ${limits.min}..${limits.max}`);
    }
  }
  // The one exception is the question's own edge (the OLL battery's "floored", decision 0039 §8): a line from 0 whose end
  // is one unit away (four jumps to 1/4): the start cannot go below 0 or reach the end.
  assert.deepEqual(single, ["number_line_skips:size:end_as_quarter start 0..0"]);
  // The generated combinations and the design's named rows of the steps and skips lines that OLL takes.
  // (250 with the unit as a choice of 27; 160 with numbers written as text, each in six forms: decision 0039 §2; 166 with
  // the steps line's `shown`, decision 0039 §18.)
  assert.equal(cards, 166);
});

test("refused by name and asked once more: a jump of 0, a jump past the distance, more than 24 jumps, start equal to end, text that is not a number, numbers no line holds, a name below 0", () => {
  for (const [name, message] of Object.entries(REFUSED_MESSAGES)) {
    const row = TABLE[name];
    assert.equal(row.rejected.length, 1, name);
    assert.match(row.rejected[0].message, message, `${name}: ${row.rejected[0].message}`);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], name);
  }
});

test("a later section sets every adjustable parameter, and is told each card's computed facts as OLL computes them", () => {
  for (const { name, component, args, first, later } of LATER) {
    const row = TABLE[`later:${name}`];
    assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    assert.deepEqual(row.adjustments, [], name);
    assert.deepEqual(row.sets.map(({ target }) => target), [...first, ...later].map(([parameter]) => parameter), name);
    const targets = new Set([...first, ...later].map(([parameter]) => parameter.replace(/\.r\d+\./u, ".")));
    assert.deepEqual(adjustable(component).filter((parameter) => !targets.has(parameter)), [], name);
    let card = callComponent({ component, args });
    for (const [parameter, value] of first) card = planLessonSet(definitionOf(component), card, parameter, valueOf(value)).card;
    const expected = componentCardFacts(card).map((fact) => (fact.text ? `${fact.meaning}: ${fact.text}` : fact.meaning));
    const visual = row.requests[1].prompt.visuals_for_section[0];
    assert.equal(visual.mode, "reuse", name);
    assert.deepEqual(visual.computed, expected, name);
    assert.ok(expected.length > 0, name);
  }
  const computed = (name) => TABLE[`later:${name}`].requests[1].prompt.visuals_for_section[0].computed;
  // 8 + 2 + 4 after the first section's set: the end and the sentence.
  assert.ok(computed("number_line_steps").some((fact) => /: 14$/u.test(fact)), JSON.stringify(computed("number_line_steps")));
  assert.ok(computed("number_line_steps").some((fact) => /8 \+ 2 \+ 4 = 14/u.test(fact)), JSON.stringify(computed("number_line_steps")));
  // Five jumps of 3: 15.
  assert.ok(computed("number_line_skips").some((fact) => /5 × 3 = 15/u.test(fact)), JSON.stringify(computed("number_line_skips")));
  // 3, 5, −1: in order −1 < 3 < 5.
  assert.ok(computed("number_line_points").some((fact) => /−1 < 3 < 5/u.test(fact)), JSON.stringify(computed("number_line_points")));
  // 3/4 on twelfths: 9/12.
  assert.ok(computed("number_line_names").some((fact) => /9\/12/u.test(fact)), JSON.stringify(computed("number_line_names")));
});

test("the learner's range: each adjustable number of the card, within the frame the lesson drew (decision 0039 §8)", () => {
  for (const { name } of LATER) {
    const range = TABLE[`later:${name}`].requests[1].prompt.visuals_for_section[0].learner_range;
    assert.ok(range && Object.keys(range).length > 0, `${name}: ${JSON.stringify(range)}`);
    for (const [parameter, each] of Object.entries(range)) {
      // A number written as text is told as text on its unit (decision 0039 §2); a count as a number.
      const read = (value) => (typeof value === "number" ? value : value.includes("/") ? Number(value.split("/")[0]) / Number(value.split("/")[1]) : Number(value));
      assert.ok(read(each.from) < read(each.to) && read(each.step) > 0, `${name} ${parameter}: ${JSON.stringify(each)}`);
    }
  }
  assert.deepEqual(Object.keys(TABLE["later:number_line_skips"].requests[1].prompt.visuals_for_section[0].learner_range).sort(), ["count", "size", "start"]);
  assert.deepEqual(TABLE["later:number_line_skips"].requests[1].prompt.visuals_for_section[0].learner_range.count, LEARNER_COUNT);
});

test("a set on a hidden choice is refused by name (fixed once the component is called), left out and recorded", () => {
  for (const [component, , parameter, , other] of HIDDEN) {
    const feature = featureOf(component);
    const row = TABLE[`later:hidden:${feature}:${parameter}`];
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_2"], feature);
    assert.ok(row.rejected.some((each) => new RegExp(`'${parameter}' is fixed once the component is called`, "u").test(each.message)), `${feature}: ${JSON.stringify(row.rejected)}`);
    // The other set (off) on a card it does not change draws as before: recorded (Phase 3 fidelity fix 3), as OLL says.
    const card = callComponent({ component, args: row.writes[0].args });
    const after = planLessonSet(definitionOf(component), card, other, false).card;
    const already = JSON.stringify(after.derived) === JSON.stringify(card.derived) && JSON.stringify(after.frame) === JSON.stringify(card.frame);
    assert.deepEqual(row.adjustments.map(({ kind }) => kind), ["component_set_left_out", ...(already ? ["component_set_no_change"] : [])], feature);
    assert.deepEqual(row.sets.map(({ target }) => target), [other], feature);
  }
});

test("a set of a number written as text: number_text taken as written; number alone held on the card's unit; with both fields the text is taken", () => {
  for (const [name, , value] of FIELDS) {
    const row = TABLE[`fields:${name}`];
    assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    assert.deepEqual(row.adjustments, [], name);
    assert.deepEqual(row.sets.map(({ target, value: each }) => [target, each]), [["start", value]], name);
  }
});

test("a practice target on each component becomes a task on its card", () => {
  for (const { name, target: [parameter] } of PRACTICE_TARGETS) {
    const row = TABLE[`practice:${name}`];
    assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    assert.deepEqual(row.adjustments, [], name);
    assert.equal(row.final_tasks.length, 1, name);
    assert.equal(row.final_tasks[0].completion.kind, "component_target", name);
    assert.ok(JSON.stringify(row.final_tasks[0].completion).includes(parameter), name);
  }
});

test("mixed offers: three of the family together; the names line beside the fraction strips and the hundred grid", () => {
  for (const name of ["mixed:steps+skips+points", "mixed:names+strips+grid"]) {
    assert.deepEqual(TABLE[name].rejected, [], `${name}: ${JSON.stringify(TABLE[name].rejected[0])}`);
    assert.deepEqual(TABLE[name].calls, ["lesson-plan-bootstrap", "practice_1"], name);
  }
  assert.deepEqual(TABLE["mixed:steps+skips+points"].writes.map(({ component }) => component), [ST, SK, PT]);
  assert.deepEqual(TABLE["mixed:names+strips+grid"].writes.map(({ component }) => component), [NM, FS, HG]);
});

test("Jev's top 3: a number line first is route B; the steps line under a legacy first is the legacy recipe; the retired lines are never offered", () => {
  const scope = (scores) => {
    const each = api.componentScopeFor(scores);
    return { protocol: each.protocol, picked: each.picked.map(({ component }) => component), dropped: each.dropped_by_protocol.map(({ line }) => line), ignored: each.ignored_not_offered };
  };
  assert.deepEqual(scope({ number_line_skips: 0.6, number_line_points: 0.3, function_plot: 0.1 }),
    { protocol: "route_b", picked: [SK, PT], dropped: ["function_plot"], ignored: [] });
  // The steps line belongs to both families (as the solution line does): first, it is route B; below a legacy first, the
  // legacy recipe, never dropped.
  assert.deepEqual(scope({ number_line_steps: 0.6, number_line_names: 0.3, function_plot: 0.1 }),
    { protocol: "route_b", picked: [ST, NM], dropped: ["function_plot"], ignored: [] });
  assert.deepEqual(scope({ function_plot: 0.5, number_line_steps: 0.3, number_line_points: 0.2 }),
    { protocol: "legacy", picked: ["function_plot", "number_line_steps"], dropped: ["number_line_points"], ignored: [] });
  // A route B line below the floor (ROUTE_B_SCORE_FLOOR, 0.12) is neither offered nor dropped.
  assert.deepEqual(api.componentScopeFor({ number_line_skips: 0.6, number_line_names: 0.1 }).below_route_b_floor.map(({ line }) => line), ["number_line_names"]);
  // An old score set's retired lines are listed with the lines no family offers.
  assert.deepEqual(scope({ number_line: 0.6, number_line_compare: 0.2, number_line_points: 0.2 }),
    { protocol: "route_b", picked: [PT], dropped: [], ignored: ["number_line", "number_line_compare"] });
  // A tie within route B goes to the earlier component (the fraction models before the number line family).
  assert.deepEqual(scope({ number_line_names: 0.5, fraction_strips: 0.5 }).picked, [FS, NM]);
});

test("the two retired recipes stay in the registry and compile; offered again with the kill switch", () => {
  for (const name of ["number_line", "number_line_compare"]) {
    assert.ok(api.LESSON_PLAN_CAPABILITY_REGISTRY[name], name);
    assert.ok(api.OFFERED_RECIPES.includes(name), name);
    assert.ok(api.ROUTE_B_RETIRES.includes(name), name);
  }
  const off = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
    const api = await import(${JSON.stringify(new URL("../lesson-plan.js", import.meta.url).href)});
    console.log(JSON.stringify({ on: api.ROUTE_B_ON, scope: api.componentScopeFor({ number_line: 0.6, number_line_compare: 0.3, function_plot: 0.1 }) }));`],
  { env: { ...process.env, LEARNING_COACH_ROUTE_B: "0" }, encoding: "utf8" }));
  assert.equal(off.on, false);
  assert.deepEqual(off.scope.picked.map(({ component }) => component), ["number_line", "number_line_compare", "function_plot"]);
});

test("a create without its own set's field is asked for its parameters once; the parameters asked once keep only the reply's set", () => {
  for (const [name, component, , asked] of MISSING) {
    const row = TABLE[name];
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "visual_parameters", "practice_1"], `${name}: ${JSON.stringify(row.rejected)}`);
    assert.deepEqual(row.writes, [{ component, args: asked }], name);
  }
  assert.deepEqual(api.routeBRequiredParameters(ST, { unknown: "start" }), ["unknown", "end", "moves"]);
  assert.deepEqual(api.routeBRequiredParameters(SK, { unknown: "end" }), ["unknown", "size", "count", "direction"]);
  // No `unknown` written: the signature's required fields, the unknown itself.
  assert.deepEqual(api.routeBRequiredParameters(ST, {}), ["unknown"]);
  for (const [name, component, , , given] of MERGE) {
    const row = TABLE[name];
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "visual_parameters", "practice_1"], `${name}: ${JSON.stringify(row.rejected)}`);
    assert.deepEqual(row.rejected, [], name);
    assert.deepEqual(row.writes, [{ component, args: given }], name);
  }
});

test("first drawn in a later section, in each set of the steps and skips lines", () => {
  for (const [name, component, args] of LATER_CREATES) {
    const row = TABLE[`later_create:${name}`];
    assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    assert.deepEqual(row.writes, [{ component, args: plain(args) }], name);
  }
});

// --- Pinned outcomes (filled from the table's first run, each checked against decision 0039) ---------------------------
// The generated combinations OLL refuses: a number past ±100,000 or a landing past it (steps, skips), a jump of 0 or
// longer than the way, more than 24 jumps, points more than 1,000,000 apart. Every named row of the design compiles.
const REFUSED = [
  "number_line_steps:end:start_at_max", "number_line_steps:end:moves.by_at_max", "number_line_steps:start:end_at_min", "number_line_steps:start:moves.by_at_min",
  "number_line_skips:end:start_at_max", "number_line_skips:end:size_at_min", "number_line_skips:end:size_at_max",
  "number_line_skips:count:start_at_min", "number_line_skips:count:start_at_max", "number_line_skips:count:size_at_min", "number_line_skips:count:size_at_max",
  "number_line_skips:count:end_at_min", "number_line_skips:count:end_at_max",
  "number_line_points:values.value_at_min", "number_line_points:values.value_at_max",
  // Numbers written as text (decision 0039 §2): a jump less than 0; 1/4 or 0.37 a jump to 12 (more than 24 jumps); an
  // end nearer than one jump of 3 (1/4, 6/8, 1 3/4, −2, 0.37, −1.5); a name below 0.
  "number_line_skips:end:size_as_negative", "number_line_skips:end:size_as_negative_decimal",
  "number_line_skips:count:size_as_quarter", "number_line_skips:count:size_as_negative", "number_line_skips:count:size_as_decimal", "number_line_skips:count:size_as_negative_decimal",
  "number_line_skips:count:end_as_quarter", "number_line_skips:count:end_as_eighths", "number_line_skips:count:end_as_mixed", "number_line_skips:count:end_as_negative",
  "number_line_skips:count:end_as_decimal", "number_line_skips:count:end_as_negative_decimal",
  "number_line_names:values.value_as_negative", "number_line_names:values.value_as_negative_decimal",
];
// One set per value of `unknown` for the steps and skips lines; every number written as text in six forms (decision 0039 §2).
// The steps line's `shown` (decision 0039 §18) adds 6 combinations.
const SIZES = { number_line_steps: 99, number_line_skips: 92, number_line_points: 32, number_line_names: 31 };
// 4 jumps of 3 (line 0..16), the count set to 5 by the lesson: 15 leaves too little room, so the line widens (recorded
// by OLL, decision 0039 §8) and the learner can still add a jump.
const LEARNER_COUNT = { from: 1, to: 6, step: 1 };
const REFUSED_MESSAGES = {
  "refused:size_zero": /'size' is more than 0: a jump moves/u,
  "refused:size_past_distance": /a jump of 3 is longer than the way from the start to the end: no whole jump fits/u,
  "refused:more_than_24_jumps": /that is more than 24 jumps: a card draws at most 24/u,
  "refused:start_is_end": /the start and the end are the same number: there are no jumps between them/u,
  "refused:not_a_number": /"three quarters" is not a number as written: write the number as the question writes it/u,
  "refused:no_line_holds": /need a line cut into more than 24 parts/u,
  "refused:names_below_zero": /'value' is at least 0/u,
};

test("a practice target on the points line's show is left out and recorded: the lesson switches it, the learner cannot", () => {
  const row = TABLE[`practice:${SHOW_TARGET.name}`];
  assert.ok(!row.error, row.error?.message);
  assert.equal(row.final_tasks.length, 0, JSON.stringify(row.final_tasks));
  assert.deepEqual(row.adjustments.map(({ kind, reason }) => [kind, reason]), [["activity_removed", "component_target_range"]]);
  assert.match(row.adjustments[0].detail, /The learner cannot change 'show' on this card/u);
});

test("a later section switches the points line's show and reveals the steps line move by move: the card draws it", () => {
  const steps = TABLE["later:number_line_steps"], points = TABLE["later:number_line_points"];
  assert.ok(steps.sets.some(({ target }) => target === "shown"));
  assert.ok(points.sets.some(({ target }) => target === "show"));
});
