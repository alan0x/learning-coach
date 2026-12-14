// Tape diagrams, bar models and ratio tables as route B components (Phase 2B-3; OLL decision 0036). Free table, as
// counters and groups' (test/route-b-counters.test.mjs): for each new component, the argument combinations its
// signature allows (test/route-b-signature-table.mjs, generated from OLL's signatures: each `given` set, every optional
// parameter, each switch, every choice, each number at both ends, a list at its fewest and most rows, the longest names)
// and the design's named rows are written by a stubbed reply and run through the real generation path to a compiled
// lesson, with no model call. Combinations OLL refuses (`valid`: decision 0036 §7) are refused by name and asked once
// more. Then: the request schemas (one branch per `given`, decimals as the provider writes them), every adjustable
// parameter set in a later section, told each card's facts as OLL computes them; practice targets; mixed offers; Jev's
// lines as OLL writes them; Jev's top 3.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, callComponent, componentCardFacts, planLessonSet } from "octos-lesson-language";
import { MATH_COMPONENT_LINES } from "octos-lesson-language/plugin-math";
import { BAR, barArgs, create, keyed as keyedCreate, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";
import { combinations, parameterSets, providerArgs } from "./route-b-signature-table.mjs";
import { ROUTE_B_JEV_LINES } from "../scripts/eval-math-expressiveness.mjs";
import Ajv from "ajv";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

const CB = "math/compare_bars@1", UB = "math/unit_bars@1", RT = "math/ratio_table@1", PW = "math/part_whole@1";
const NEW = [CB, UB, RT];
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const featureOf = (component) => api.ROUTE_B_NAMES[component];
const PRACTICE = { answer_activities: [] };
const keyed = (position, component, parameters) => keyedCreate(position, featureOf(component), parameters);
/** As the provider writes them (decimals), and as OLL receives them. */
const written = (component, args) => providerArgs(definitionOf(component), args);
const plain = (value) => JSON.parse(JSON.stringify(value));

// --- The table ---------------------------------------------------------------------------------------------------
/** What a set's required arguments need beyond their defaults: unit_bars' difference needs two bars of different lengths. */
const BASE = {
  [CB]: () => ({}),
  [UB]: (set) => (set.given.given === "difference" ? { bars: [{ units: 5 }, { units: 3 }] } : set.given.given === "bar" ? { known_bar: 1 } : {}),
  [RT]: () => ({}),
};
const VALUES = { [CB]: { second: 7, difference: 5 }, [UB]: {}, [RT]: {} };
/** The design's named rows (D2), beside the generated ones. */
const NAMED = {
  [CB]: {
    amounts_more: { given: "amounts", first: 7, second: 12, reveal: true, show_sentence: true, first_label: "Ann", second_label: "Tom", unit: "cm" },
    amounts_equal: { given: "amounts", first: 9, second: 9, show_sentence: true },
    difference_fewer: { given: "difference", first: 12, difference: 5, direction: "fewer", reveal: true },
    difference_fewer_to_zero: { given: "difference", first: 12, difference: 12, direction: "fewer", reveal: true },
    decimals: { given: "amounts", first: 4.5, second: 2.25, reveal: true, unit: "kg" },
  },
  [UB]: {
    total_three_bars: { bars: [{ units: 2, label: "Ali" }, { units: 5, label: "Bo" }, { units: 1, label: "Cy" }], given: "total", value: 48, reveal: true },
    one_bar_known: { bars: [{ units: 3 }, { units: 5 }], given: "bar", known_bar: 2, value: 40, reveal: true },
    difference: { bars: [{ units: 2 }, { units: 5 }], given: "difference", value: 18, reveal: true },
    unit: { bars: [{ units: 4 }], given: "unit", value: 2.5, reveal: true },
    fraction_shaded: { bars: [{ units: 5 }], given: "total", value: 40, shaded: 3, reveal: true },
    percents: { bars: [{ units: 4 }], given: "total", value: 80, shaded: 3, unit_labels: "percents", reveal: true },
    third_inexact: { bars: [{ units: 3 }], given: "total", value: 10, reveal: true },
  },
  [RT]: {
    recipe: { quantities: [{ base: 3, label: "Cups of flour" }, { base: 5, label: "Cookies" }], rows: [{ value: 6, of: 1 }, { value: 15, of: 2 }, { value: 1.5, of: 1 }], show_factors: true },
    three_quantities: { quantities: [{ base: 1 }, { base: 2 }, { base: 3 }], rows: [{ value: 2, of: 1 }, { value: 4, of: 1 }] },
    line: { quantities: [{ base: 1, label: "km" }, { base: 1000, label: "m" }], rows: [{ value: 2, of: 1 }, { value: 3500, of: 2 }, { value: 5, of: 1 }], layout: "double_number_line", show_factors: true },
    line_close: { quantities: [{ base: 1, label: "Hours" }, { base: 60, label: "Miles" }], rows: [{ value: 1.25, of: 1 }, { value: 1.5, of: 1 }, { value: 10, of: 1 }, { value: 0.5, of: 1 }], layout: "double_number_line" },
    zero_and_shown: { quantities: [{ base: 2 }, { base: 3 }], rows: [{ value: 0, of: 1 }, { value: 4, of: 1 }, { value: 8, of: 1 }], shown: 1, reveal: false },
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
  [CB]: { given: "amounts", first: 12, second: 7 },
  [UB]: { bars: [{ units: 5 }], given: "total", value: 40 },
  [RT]: { quantities: [{ base: 3 }, { base: 5 }], rows: [{ value: 6, of: 1 }] },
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

// --- Later sections: every adjustable parameter of each set -------------------------------------------------------------
const LATER = [
  { name: "compare_bars:amounts", component: CB, args: { given: "amounts", first: 12, second: 7 }, first: [["show_sentence", true]], later: [["first", 14], ["second", 9], ["reveal", true]] },
  { name: "compare_bars:difference", component: CB, args: { given: "difference", first: 12, difference: 5, direction: "more" }, first: [["reveal", true]], later: [["first", 10], ["difference", 3], ["show_sentence", true]] },
  { name: "unit_bars", component: UB, args: { bars: [{ units: 2 }, { units: 3 }], given: "total", value: 40 }, first: [["shaded", 1]], later: [["bars.r1.units", 3], ["bars.r2.units", 4], ["value", 70], ["reveal", true]] },
  { name: "ratio_table", component: RT, args: { quantities: [{ base: 3 }, { base: 5 }], rows: [{ value: 6, of: 1 }, { value: 9, of: 1 }], shown: 1 }, first: [["shown", 2]], later: [["quantities.r1.base", 2], ["quantities.r2.base", 7], ["rows.r1.value", 4], ["reveal", false], ["show_factors", true]] },
];
const adjustable = (component, given) => parameterSets(definitionOf(component)).find((each) => Object.entries(each.given).every(([name, value]) => given[name] === value)).parameters
  .flatMap((parameter) => parameter.type === "rows"
    ? parameter.rows.fields.filter((field) => field.access === "adjustable").map((field) => `${parameter.name}.${field.name}`)
    : parameter.access === "adjustable" ? [parameter.name] : []);

const PRACTICE_TARGETS = [
  { name: "compare_bars", component: CB, args: { given: "amounts", first: 12, second: 7 }, target: ["second", 9] },
  { name: "unit_bars", component: UB, args: { bars: [{ units: 5 }], given: "total", value: 40 }, target: ["shaded", 3] },
  { name: "ratio_table", component: RT, args: { quantities: [{ base: 3 }, { base: 5 }], rows: [{ value: 6, of: 1 }] }, target: ["rows.r1.value", 9] },
];

const TABLE = runScenarios([
  ...SINGLE.map(({ name, component, args }) => ({ name, keep_requests: true, ...(takes({ component, args }) ? oneSection(component, args) : refusedSection(component, args)) })),
  ...NEW.map((component) => ({ name: `keyed_schema:${featureOf(component)}`, keep_requests: true, offered: [BAR, component], replies: { section_1: [PRACTICE],
    bootstrap: [keyedReply(component, FIXED[component])] } })),
  // A double number line of three quantities (the owner's note, decision 0036 §4): refused by name, asked once more.
  { name: "refused:line_three", keep_requests: true, ...refusedSection(RT, { quantities: [{ base: 1 }, { base: 2 }, { base: 3 }], rows: [{ value: 2, of: 1 }], layout: "double_number_line" }) },
  // More than two decimal places: inside the schema (a decimal), refused by OLL by name.
  { name: "refused:three_decimals", keep_requests: true, ...refusedSection(CB, { given: "amounts", first: 1.125, second: 2 }) },
  // Fewer by more than the first amount.
  { name: "refused:fewer_below_zero", keep_requests: true, ...refusedSection(CB, { given: "difference", first: 4, difference: 9, direction: "fewer" }) },
  ...LATER.map(({ name, component, args, first, later }) => ({
    name: `later:${name}`, keep_requests: true, offered: [component],
    replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [
        moment("The first one.", { visual_creates: [create(1, written(component, args))] }),
        moment("A change.", { sets: first.map(([parameter, value]) => set(1, parameter, value)) }),
      ] } }],
      section_2: [{ moments: [moment("Now the rest.", { sets: later.map(([parameter, value]) => set(1, parameter, value)) })] }],
    },
  })),
  ...PRACTICE_TARGETS.map(({ name, component, args, target: [parameter, value] }) => ({
    name: `practice:${name}`, offered: [component], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(component, args))] })] } }],
      section_2: [{ moments: [moment("Look again.")], component_activities: [{ ...set(1, parameter, value), goal: "Change it." }] }],
    },
  })),
  // A set on a hidden choice: fixed once the component is called (OLL), left out and recorded.
  ...[[CB, FIXED[CB], "direction", "fewer", "reveal"], [UB, FIXED[UB], "unit_labels", "percents", "reveal"], [RT, FIXED[RT], "layout", "double_number_line", "show_factors"], [PW, { given: "parts", parts: [{ value: 6 }, { value: 4 }] }, "layout", "bar", "reveal"]]
    .map(([component, args, parameter, value, other]) => ({
      name: `later:hidden:${featureOf(component)}:${parameter}`, offered: [component], replies: {
        bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("A", { visual_creates: [create(1, written(component, args))] })] } }],
        section_2: [{ moments: [moment("B", { sets: [set(1, parameter, value), set(1, other, true)] })] }],
      },
    })),
  // A create without its own set's field (compare_bars' `direction` with `difference`; unit_bars' `known_bar` with `bar`):
  // its parameters asked once (`visual_parameters`), as for a missing required field; the reply's set kept.
  ...[["missing:direction", CB, { given: "difference", first: 12, difference: 5 }, { given: "difference", first: 12, difference: 5, direction: "fewer" }],
    ["missing:known_bar", UB, { bars: [{ units: 2 }, { units: 3 }], given: "bar", value: 12 }, { bars: [{ units: 2 }, { units: 3 }], given: "bar", known_bar: 2, value: 12 }]]
    .map(([name, component, args, asked]) => ({ name, keep_requests: true, offered: [component], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }], 1), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(component, args))] })] } }],
      visual_parameters: [{ parameters: written(component, asked) }], section_1: [PRACTICE],
    } })),
  // Mixed offers: the three together; part_whole as a bar beside compare_bars; the ratio table beside the bar chart.
  { name: "mixed:three_tape", keep_requests: true, offered: NEW, replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "compare_bars" }, { feature: "unit_bars", relation: "supporting", related: 1 }, { feature: "ratio_table", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Three pictures.", { visual_creates: NEW.map((component, index) => keyed(index + 1, component, written(component, FIXED[component]))) })] },
  }] } },
  { name: "mixed:part_whole_bar+compare", keep_requests: true, offered: [PW, CB], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "part_whole" }, { feature: "compare_bars", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Two pictures.", { visual_creates: [keyed(1, PW, { given: "whole_and_part", whole: 47, part: 40, layout: "bar" }), keyed(2, CB, written(CB, { given: "amounts", first: 47, second: 40 }))] })] },
  }] } },
]);

// --- Tests ---------------------------------------------------------------------------------------------------------
test("tape diagrams, bar models and ratio tables: three components joined to route B after the ten, each read from its Jev line, each with a guide naming no control", () => {
  assert.deepEqual(api.ROUTE_B_COMPONENTS.slice(10, 13), NEW);
  // The fraction models follow them (Phase 2B-4; test/route-b-fraction.test.mjs), then the number line family (Phase 2B-5).
  assert.equal(api.ROUTE_B_COMPONENTS.length, 34);
  assert.deepEqual(NEW.map(featureOf), ["compare_bars", "unit_bars", "ratio_table"]);
  for (const component of [...NEW, PW]) {
    assert.ok(definitionOf(component), component);
    assert.equal(api.RECIPE_PLUGIN[component], "math");
    const guidance = api.routeBGuidance(component);
    for (const parameter of definitionOf(component).signature) assert.ok(guidance.includes(`${parameter.name}: ${parameter.meaning}`), `${component} ${parameter.name}`);
    assert.doesNotMatch(guidance.split(" Parameters: ")[0], /滑块|滑杆|按钮|拖|点击|点按|轻触|勾选|开关|控件|slider|button|drag|click|tap|checkbox|toggle|switch/iu, component);
  }
  // What each guide must state: which numbers the question gives and the fields of each; the two-quantity line; when to draw the bar.
  const guide = (component) => api.routeBGuidance(component).split(" Parameters: ")[0];
  assert.match(guide(CB), /second 只属于 amounts，difference 和 direction 只属于 difference/u);
  assert.match(guide(UB), /known_bar 只属于 bar/u);
  assert.match(guide(RT), /双数轴只能有两个量，三个量用表/u);
  assert.match(guide(PW), /20 以内的分与合用 bond，应用题、比 20 大的数或长度、钱这类量用 bar/u);
  for (const component of NEW) assert.match(guide(component), /数最多两位小数/u, component);
  assert.match(api.routeBGuidance(CB), /second: [^|]*\[number, required when given is amounts, and belongs to that value only, the lesson can change it\]/u);
  assert.match(api.routeBGuidance(UB), /known_bar: [^|]*\[a whole number, required when given is bar, and belongs to that value only\]/u);
  assert.doesNotMatch(api.routeBGuidance(RT), /required when/u);
});

test("Jev's lines of the three are OLL's own, after every earlier line; part_whole's reworded in its place", async () => {
  const trialLines = JSON.parse(await readFile(new URL("../eval/jev-component-lines-trial.json", import.meta.url), "utf8"));
  for (const component of [...NEW, PW]) assert.equal(trialLines[featureOf(component)], MATH_COMPONENT_LINES[featureOf(component)], component);
  assert.deepEqual(Object.keys(trialLines).slice(9, 12), NEW.map(featureOf));
  // The fraction models' three follow them (Phase 2B-4).
  assert.deepEqual(Object.keys(trialLines).slice(12), ["fraction_parts", "fraction_strips", "hundred_grid", "number_line_skips", "number_line_points", "number_line_names", "clock", "clock_duration", "coins", "ruler", "scale_reading", "protractor", "area_model", "fraction_product", "algebra_tiles", "balance", "chance", "sample_space", "venn", "two_way"]);
  assert.deepEqual([...ROUTE_B_JEV_LINES], Object.keys(trialLines));
  assert.match(trialLines.part_whole, /as a number bond or a bar/u);
  const production = JSON.parse(await readFile(new URL("../eval/jev-component-lines.json", import.meta.url), "utf8"));
  for (const component of NEW) assert.equal(featureOf(component) in production, false, component);
});

test("the request schemas: one branch per `given` (compare_bars two, unit_bars four), ratio_table one object; decimals as the provider writes them", () => {
  const parameters = (component) => api.buildLessonPlanBootstrapJsonSchema(1, [component]).properties.first_section.properties.moments.items.properties.visual_creates.items.properties.content.properties.parameters;
  const compare = parameters(CB);
  assert.deepEqual(compare.anyOf.map((branch) => branch.properties.given), [{ enum: ["amounts"] }, { enum: ["difference"] }]);
  assert.deepEqual(compare.anyOf.map((branch) => branch.required), [["given", "first", "second"], ["given", "first", "difference", "direction"]]);
  assert.deepEqual(compare.anyOf.map((branch) => Object.keys(branch.properties)), [
    ["given", "first", "second", "reveal", "show_sentence", "first_label", "second_label", "unit"],
    ["given", "first", "difference", "direction", "reveal", "show_sentence", "first_label", "second_label", "unit"],
  ]);
  const units = parameters(UB);
  assert.deepEqual(units.anyOf.map((branch) => branch.properties.given.enum[0]), ["total", "bar", "difference", "unit"]);
  assert.deepEqual(units.anyOf.map((branch) => branch.required), [["bars", "given", "value"], ["bars", "given", "known_bar", "value"], ["bars", "given", "value"], ["bars", "given", "value"]]);
  const ratio = parameters(RT);
  assert.equal(ratio.type, "object");
  assert.equal("anyOf" in ratio, false);
  // Every amount is a decimal ({ mantissa, scale }) in the request as sent; whole numbers stay integers.
  const sent = JSON.stringify(api.vertexCompatible(api.buildLessonPlanBootstrapJsonSchema(1, NEW)));
  assert.match(sent, /modelDecimal/u);
});

test("every argument combination of each signature compiles as written, or is refused by name and asked once more (decision 0036 §7)", () => {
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
    // Passed to OLL as written, its decimals read as numbers: nothing filled in, renamed or settled by Coach.
    assert.deepEqual(row.writes, [{ component, args: plain(args) }], name);
  }
  // Exactly the generated combinations decision 0036 §7 refuses: a known bar past the bars (the third of one bar), and
  // the difference of one bar.
  assert.deepEqual(refused, ["unit_bars:bar:known_bar_at_max", "unit_bars:difference:bars_1_rows", "ratio_table:rows.of_at_max"]);
  // A column's number named in a third quantity of a two-quantity table (OLL 0036 amendment 1).
  assert.match(TABLE["ratio_table:rows.of_at_max"].rejected[0].message, /'rows 1 of' is 3, but there are 2 quantities/u);
  assert.match(TABLE["unit_bars:bar:known_bar_at_max"].rejected[0].message, /'known_bar' is 3, but there is 1 bar/u);
  assert.match(TABLE["unit_bars:difference:bars_1_rows"].rejected[0].message, /two bars/u);
  // The table's size, per component: a change to a signature changes it, and this line says so.
  assert.deepEqual(Object.fromEntries(NEW.map((component) => [featureOf(component), SINGLE.filter((row) => row.component === component).length])),
    { compare_bars: 27, unit_bars: 69, ratio_table: 25 });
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
  // compare_bars' other set's field under Ajv: outside its own branch.
  const validate = ajv.compile(TABLE["compare_bars:amounts:required_only"].requests[0].schema);
  assert.equal(validate(oneSection(CB, { given: "amounts", first: 12, second: 7, difference: 5 }).replies.bootstrap[0]), false);
});

test("refused by name and asked once more: a double number line of three quantities, three decimal places, fewer below 0", () => {
  const expected = {
    "refused:line_three": /a double number line draws two quantities; three quantities are drawn as a table/u,
    "refused:three_decimals": /'first' is 1.125: amounts have at most two decimal places/u,
    "refused:fewer_below_zero": /'fewer' by more than the first amount would make the second amount below 0/u,
  };
  for (const [name, message] of Object.entries(expected)) {
    const row = TABLE[name];
    assert.equal(row.rejected.length, 1, name);
    assert.match(row.rejected[0].message, message, `${name}: ${row.rejected[0].message}`);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], name);
  }
});

test("a create without its own set's field is asked for its parameters once, as one without a required field", () => {
  for (const [name, component, asked] of [["missing:direction", CB, { given: "difference", first: 12, difference: 5, direction: "fewer" }], ["missing:known_bar", UB, { bars: [{ units: 2 }, { units: 3 }], given: "bar", known_bar: 2, value: 12 }]]) {
    const row = TABLE[name];
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "visual_parameters", "practice_1"], `${name}: ${JSON.stringify(row.rejected)}`);
    assert.deepEqual(row.writes, [{ component, args: asked }], name);
    assert.deepEqual(api.routeBRequiredParameters(component, asked), component === CB ? ["given", "first", "difference", "direction"] : ["bars", "given", "known_bar", "value"]);
  }
  // No `given` written, or one of no set: the signature's required fields.
  assert.deepEqual(api.routeBRequiredParameters(CB, {}), ["given", "first"]);
  assert.deepEqual(api.routeBRequiredParameters(RT, { layout: "table" }), ["quantities", "rows"]);
});

test("a later section sets every adjustable parameter, and is told each card's computed facts as OLL computes them", () => {
  for (const { name, component, args, first, later } of LATER) {
    const row = TABLE[`later:${name}`];
    assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    assert.deepEqual(row.adjustments, [], name);
    assert.deepEqual(row.sets.map(({ target }) => target), [...first, ...later].map(([parameter]) => parameter), name);
    const targets = new Set([...first, ...later].map(([parameter]) => parameter.replace(/\.r\d+\./u, ".")));
    assert.deepEqual(adjustable(component, args).filter((parameter) => !targets.has(parameter)), [], name);
    let card = callComponent({ component, args });
    for (const [parameter, value] of first) card = planLessonSet(definitionOf(component), card, parameter, value).card;
    const expected = componentCardFacts(card).map((fact) => (fact.text ? `${fact.meaning}: ${fact.text}` : fact.meaning));
    const visual = row.requests[1].prompt.visuals_for_section[0];
    assert.equal(visual.mode, "reuse", name);
    assert.deepEqual(visual.computed, expected, name);
    assert.ok(expected.length > 0, name);
  }
  const computed = (name) => TABLE[`later:${name}`].requests[1].prompt.visuals_for_section[0].computed;
  assert.ok(computed("compare_bars:amounts").some((fact) => /: 5$/u.test(fact)), JSON.stringify(computed("compare_bars:amounts")));
  assert.ok(computed("compare_bars:difference").some((fact) => /: 17$/u.test(fact)), JSON.stringify(computed("compare_bars:difference")));
  assert.ok(computed("unit_bars").some((fact) => /: 8$/u.test(fact)), JSON.stringify(computed("unit_bars")));
  assert.ok(computed("ratio_table").some((fact) => /3 : 5 = 6 : 10 = 9 : 15/u.test(fact)), JSON.stringify(computed("ratio_table")));
  // compare_bars' learner range names only its own set's fields.
  const range = Object.keys(TABLE["later:compare_bars:amounts"].requests[1].prompt.visuals_for_section[0].learner_range ?? {});
  assert.ok(range.includes("second") && !range.includes("difference"), JSON.stringify(range));
});

test("a set on a hidden choice is refused by name (fixed once the component is called), left out and recorded", () => {
  for (const [feature, parameter, other] of [["compare_bars", "direction", "reveal"], ["unit_bars", "unit_labels", "reveal"], ["ratio_table", "layout", "show_factors"], ["part_whole", "layout", "reveal"]]) {
    const row = TABLE[`later:hidden:${feature}:${parameter}`];
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_2"], feature);
    assert.ok(row.rejected.some((each) => new RegExp(`'${parameter}' is fixed once the component is called|'${parameter}' is written only when`, "u").test(each.message)), `${feature}: ${JSON.stringify(row.rejected)}`);
    assert.deepEqual(row.adjustments.map(({ kind }) => kind), ["component_set_left_out"], feature);
    assert.deepEqual(row.sets.map(({ target }) => target), [other], feature);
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

test("mixed offers: the three together; part_whole as a bar beside compare_bars", () => {
  for (const name of ["mixed:three_tape", "mixed:part_whole_bar+compare"]) {
    assert.deepEqual(TABLE[name].rejected, [], `${name}: ${JSON.stringify(TABLE[name].rejected[0])}`);
    assert.deepEqual(TABLE[name].calls, ["lesson-plan-bootstrap", "practice_1"], name);
  }
  assert.deepEqual(TABLE["mixed:three_tape"].writes.map(({ component }) => component), NEW);
  assert.deepEqual(TABLE["mixed:part_whole_bar+compare"].writes.map(({ component, args }) => [component, args.layout ?? args.given]), [[PW, "bar"], [CB, "amounts"]]);
});

test("Jev's top 3, by score: a tape line first is route B, part_whole beside it; one below the floor is left out", () => {
  const scope = (scores) => {
    const each = api.componentScopeFor(scores);
    return { protocol: each.protocol, picked: each.picked.map(({ component }) => component), below: each.below_route_b_floor.map(({ line }) => line) };
  };
  assert.deepEqual(scope({ compare_bars: 0.6, part_whole: 0.3, ratio_table: 0.1 }), { protocol: "route_b", picked: [CB, PW], below: ["ratio_table"] });
  assert.deepEqual(scope({ ratio_table: 0.5, unit_bars: 0.3, function_plot: 0.2 }).picked, [RT, UB]);
  // A tie within route B goes to the earlier component (counters and groups before the tape family).
  assert.deepEqual(scope({ unit_bars: 0.5, share: 0.5 }).picked, ["math/share@1", UB]);
});
