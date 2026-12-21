// The area model, the fraction product, algebra tiles and the balance as route B components (Phase 2B-7a; OLL decision
// 0042). Free table, as the measuring tools' (test/route-b-measuring.test.mjs): for each new component, the argument
// combinations its signature allows (test/route-b-signature-table.mjs) and the decision's named rows (0042 §9) are
// written by a stubbed reply and run through the real generation path to a compiled lesson, with no model call.
// Combinations OLL refuses (a term no algebra tile draws) are refused by name and asked once more. Then: the request
// schemas (one branch per question where a field belongs to one; terms as rows; coefficients as text on the area model;
// names with their length); the "number written as text" line where they are offered; Jev's lines as OLL writes them;
// Ajv; the program's fields (cells, step, the balance's value and takes) never asked of the model.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, callComponent, componentCardFacts } from "octos-lesson-language";
import { MATH_COMPONENT_LINES } from "octos-lesson-language/plugin-math";
import { BAR, barArgs, create, keyed as keyedCreate, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";
import { combinations, providerArgs } from "./route-b-signature-table.mjs";
import { ROUTE_B_JEV_LINES } from "../scripts/eval-math-expressiveness.mjs";
import Ajv from "ajv";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

const AM = "math/area_model@1", FP = "math/fraction_product@1", AT = "math/algebra_tiles@1", BA = "math/balance@1";
const NEW = [AM, FP, AT, BA];
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const featureOf = (component) => api.ROUTE_B_NAMES[component];
const PRACTICE = { answer_activities: [] };
const keyed = (position, component, parameters) => keyedCreate(position, featureOf(component), parameters);
const written = (component, args) => providerArgs(definitionOf(component), args);
const plain = (value) => JSON.parse(JSON.stringify(value));
const rowFieldNames = (component) => new Set(definitionOf(component).signature.flatMap((each) => each.rows?.fields.filter((field) => !field.program).map((field) => field.name) ?? []));
const n = (coefficient, x, y) => ({ coefficient: String(coefficient), ...(x ? { x } : {}), ...(y ? { y } : {}) });
const t = (coefficient, x, y) => ({ coefficient, ...(x ? { x } : {}), ...(y ? { y } : {}) });

// --- The table ---------------------------------------------------------------------------------------------------
// The required arguments of a set where a mid value would not do: factors, a sum, fractions, expressions, two pans.
const BASE = {
  [AM]: (set) => ({
    product: { first: [n(40), n(7)], second: [n(20), n(3)], first_whole: "47", second_whole: "23" },
    side: { area: [n(1717)], first: [n(13)] },
    factor: { area: [n(6, 2), n(9, 1)] },
  })[set.given.question],
  [FP]: (set) => (set.given.question === "share" ? { first_numerator: 1, first_denominator: 3, parts: 4 } : { first_numerator: 2, first_denominator: 3, second_numerator: 3, second_denominator: 4 }),
  [AT]: (set) => ({ first: [t(3, 1), t(2)], ...(set.given.question === "collect" ? {} : { second: [t(1, 1), t(-5)] }) }),
  // A box on each pan (2x + 3 = x + 11), so taking either pan's boxes to 0 keeps a box (owner 2026-12-12: missing and
  // solve have a box on a pan; the six counts are required).
  // compare_named (OLL decision 0042 §20) has its own three fields and none of the counts.
  [BA]: (set) => (set.given.question === "compare_named" ? {} : { left_boxes: 2, left_units: 3, left_groups: 1, right_boxes: 1, right_units: 11, right_groups: 1 }),
};
/** The balance's six counts, required (owner 2026-12-12): a row that writes one keeps its own. */
const COUNTS = { left_boxes: 0, left_units: 0, left_groups: 1, right_boxes: 0, right_units: 0, right_groups: 1 };
const counted = (rows) => Object.fromEntries(Object.entries(rows).map(([name, args]) => [name, { ...COUNTS, ...args }]));
/** The decision's named rows (0042 §3–§6, §9), beside the generated ones. */
const NAMED = {
  [AM]: {
    place_value: { question: "product", split: "place_value", first: [n(47)], second: [n(23)], first_whole: "47", second_whole: "23" },
    decimal_place_value: { question: "product", split: "place_value", first: [n("2.65")], second: [n(4)], first_whole: "2.65", second_whole: "4" },
    mixed: { question: "product", first: [n(1), n("1/2")], second: [n(4)], first_whole: "1 1/2", second_whole: "4" },
    binomials_tiles: { question: "product", view: "tiles", first: [n(1, 1), n(2)], second: [n(1, 1), n(3)], first_whole: "x + 2", second_whole: "x + 3" },
    negative_part: { question: "product", first: [n(2, 1), n(-1)], second: [n(1, 1), n(4)], first_whole: "2x − 1", second_whole: "x + 4", reveal: false },
    common_factor: { question: "factor", area: [n(6, 2), n(9, 1)] },
    trinomial: { question: "factor", area: [n(1, 2), n(5, 1), n(6)] },
    no_factor: { question: "factor", area: [n(1, 2), n(1, 1), n(1)] },
    two_letters: { question: "factor", area: [n(1, 2), n(3, 1, 1), n(2, 0, 2)] },
    number_gcf: { question: "factor", area: [n(24), n(36)] },
    division_remainder: { question: "side", area: [n("1,717")], first: [n(13)] },
    polynomial_division: { question: "side", area: [n(1, 2), n(5, 1), n(6)], first: [n(1, 1), n(2)] },
    five_places: { question: "product", split: "place_value", first: [n(12345)], second: [n(6)], first_whole: "12,345", second_whole: "6" },
    divide_by_zero: { question: "side", area: [n(12)], first: [n(0)] },
    split_slider: { question: "product", first: [n(5), n(2)], second: [n(6)], first_whole: "7", second_whole: "6", title: "7 × 6 split two ways" },
    // U2-m4 (owner 2026-12-17): 9 and 4 are a factor split of 36, not its parts; drawn as 36 × 25 = 900, recorded (OLL 0045 §2).
    factor_split_settled: { question: "product", first: [n(9), n(4)], second: [n(25)], first_whole: "36", second_whole: "25" },
  },
  [FP]: {
    product: { question: "product", first_numerator: 2, first_denominator: 3, second_numerator: 3, second_denominator: 4 },
    mixed: { question: "product", first_whole: 1, first_numerator: 1, first_denominator: 2, second_whole: 2, second_numerator: 1, second_denominator: 3 },
    whole_number: { question: "product", first_numerator: 3, first_denominator: 1, second_numerator: 2, second_denominator: 5 },
    zero: { question: "product", first_numerator: 0, first_denominator: 3, second_numerator: 3, second_denominator: 4, reveal: false },
    improper: { question: "product", first_numerator: 7, first_denominator: 2, second_numerator: 1, second_denominator: 2 },
    share_unit: { question: "share", first_numerator: 1, first_denominator: 3, parts: 4 },
    share_other: { question: "share", first_numerator: 2, first_denominator: 3, parts: 2, view: "bar" },
    bar_product: { question: "product", view: "bar", first_numerator: 3, first_denominator: 4, second_numerator: 2, second_denominator: 3 },
    bar_past_one: { question: "product", view: "bar", first_numerator: 3, first_denominator: 4, second_whole: 1, second_numerator: 1, second_denominator: 2 },
  },
  [AT]: {
    collect: { question: "collect", first: [t(3, 1), t(2), t(-1, 1), t(-5)] },
    add: { question: "add", first: [t(1, 2), t(3, 1), t(-2)], second: [t(2, 2), t(-1, 1), t(4)] },
    subtract_pairs: { question: "subtract", first: [t(2, 1), t(1)], second: [t(3, 1), t(4)], reveal: false },
    result_zero: { question: "subtract", first: [t(2, 1), t(3)], second: [t(2, 1), t(3)] },
    zero_term: { question: "collect", first: [t(0, 1), t(4)] },
    two_letters: { question: "collect", first: [t(1, 1, 1), t(2, 0, 1), t(-1, 1, 1), t(1, 0, 2)] },
    largest: { question: "add", first: [t(20, 2), t(20, 1), t(20)], second: [t(-20, 2), t(-20, 1), t(-20)] },
  },
  [BA]: counted({
    equals_true: { question: "compare", left_blocks: [{ value: "3" }, { value: "4" }], right_blocks: [{ value: "5" }, { value: "2" }] },
    equals_false: { question: "compare", left_units: 7, right_units: 8, reveal: false },
    missing: { question: "missing", left_blocks: [{ value: "3" }, { value: "4" }], right_boxes: 1, right_blocks: [{ value: "2" }] },
    solve: { question: "solve", left_boxes: 2, left_units: 3, right_units: 11 },
    groups: { question: "solve", left_groups: 3, left_boxes: 1, left_units: 2, right_units: 21 },
    no_solution: { question: "solve", left_boxes: 2, left_units: 3, right_boxes: 2, right_units: 5 },
    every_value: { question: "solve", left_boxes: 2, left_units: 3, right_boxes: 2, right_units: 3 },
    below_zero: { question: "solve", left_boxes: 1, left_units: 7, right_units: 3 },
    fraction: { question: "solve", left_boxes: 2, left_units: 3, right_units: 8 },
    minus_units: { question: "solve", left_boxes: 1, left_units: -3, right_units: 5 },
    heavier_only: { question: "compare", left_blocks: [{ label: "apple" }], right_blocks: [{ label: "plum" }], heavier: "left" },
    heavier_contradicted: { question: "compare", left_blocks: [{ value: "150", label: "apple" }], right_blocks: [{ value: "200", label: "pear" }], heavier: "left", unit: "g" },
    masses: { question: "missing", left_boxes: 1, box_label: "pineapple", right_blocks: [{ value: "500 g" }, { value: "200 g" }], unit: "g", letter: "?" },
    letter_y: { question: "solve", letter: "y", left_boxes: 3, right_boxes: 1, right_units: 10 },
    // Owner 2026-12-12: every legal equation stays drawable under the box rule.
    right_only: { question: "solve", left_units: 11, right_boxes: 2, right_units: 3 },
    zero_solution: { question: "solve", left_boxes: 1, left_units: 3, right_units: 3 },
    both_sides_groups: { question: "solve", left_groups: 2, left_boxes: 1, left_units: 3, right_boxes: 4, right_units: 2 },
    every_value_groups: { question: "solve", left_groups: 2, left_boxes: 1, left_units: 1, right_boxes: 2, right_units: 2 },
    missing_left: { question: "missing", left_boxes: 1, left_units: 2, right_units: 9 },
    compare_boxes: { question: "compare", left_boxes: 2, left_units: 1, right_units: 7 },
  }),
};
const SINGLE = [];
/**
 * A product's stated factors (OLL decision 0045 §2), which Coach's schema requires, as the base states them (47 and 23):
 * the shared table writes an optional text as its own name, or its longest, which no factor is. A row whose parts
 * differ from them (a list at its fewest or most rows) is settled to the stated factor with a record, never refused.
 */
const statedAsBase = (component, args) => (component === AM && args.question === "product" ? { ...args, first_whole: "47", second_whole: "23" } : args);
for (const component of NEW) {
  for (const [name, args] of Object.entries(combinations(definitionOf(component), { base: BASE[component] }))) SINGLE.push({ name: `${featureOf(component)}:${name}`, component, args: statedAsBase(component, args) });
  for (const [name, args] of Object.entries(NAMED[component])) SINGLE.push({ name: `${featureOf(component)}:named:${name}`, component, args });
}
const refusal = ({ component, args }) => { try { callComponent({ component, args }); return undefined; } catch (error) { return error.message; } };

const FIXED = {
  [AM]: { question: "product", first: [n(40), n(7)], second: [n(20), n(3)], first_whole: "47", second_whole: "23" },
  [FP]: { question: "product", first_numerator: 2, first_denominator: 3, second_numerator: 3, second_denominator: 4 },
  [AT]: { question: "collect", first: [t(3, 1), t(2)] },
  [BA]: { question: "solve", left_boxes: 2, left_units: 3, left_groups: 1, right_boxes: 0, right_units: 11, right_groups: 1 },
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

// The lesson writes reveal on every card and the numerators on the fraction product; the rest is the program's.
const LATER = [
  { name: "area_model", component: AM, args: { ...FIXED[AM], reveal: false }, first: [["reveal", true]], later: [["reveal", false]] },
  { name: "fraction_product", component: FP, args: FIXED[FP], first: [["first_numerator", 1]], later: [["second_numerator", 2], ["reveal", false]] },
  { name: "algebra_tiles", component: AT, args: { ...FIXED[AT], reveal: false }, first: [["reveal", true]], later: [["reveal", false]] },
  { name: "balance", component: BA, args: { ...FIXED[BA], reveal: false }, first: [["reveal", true]], later: [["reveal", false]] },
];
// Regressions (owner 2026-12-12, after the 2B-7a schema probe's S10, 用天平解方程 3(x + 2) = 21), through the real
// generation path. Expected outcomes, proposed: a reply that leaves the counts out (S10 as written) is asked for its
// parameters once, as any create without a required field is (nothing invented), and draws what the answer writes; one
// that writes every count but no box for missing or solve is refused by name and its section asked once more. The
// schema rejects both.
const S10_ORIGINAL = { question: "solve", left_groups: 3, box_label: "", unit: "", heavier: "level", reveal: true };
const S10_GROUPS = { question: "solve", left_groups: 3, left_boxes: 1, left_units: 2, right_groups: 1, right_boxes: 0, right_units: 21, heavier: "level", reveal: true };
const REGRESSIONS = {
  s10_original: S10_ORIGINAL,
  s10_texts_removed: { question: "solve", left_groups: 3, heavier: "level", reveal: true },
  s10_complete_empty_texts: { ...S10_GROUPS, box_label: "", unit: "" },
  s10_complete: S10_GROUPS,
  zero_counts_solve: { ...COUNTS, question: "solve" },
  zero_counts_missing: { ...COUNTS, question: "missing", left_units: 5, right_units: 5 },
  zero_counts_compare: { ...COUNTS, question: "compare" },
  // A compare with two empty pans (owner 2026-12-12, (a)): refused however the blocks are written empty.
  compare_empty_lists: { ...COUNTS, question: "compare", left_blocks: [], right_blocks: [] },
  compare_empty_blocks: { ...COUNTS, question: "compare", left_blocks: [{}], right_blocks: [{}] },
  compare_empty_labels: { ...COUNTS, question: "compare", left_blocks: [{ label: "" }], right_blocks: [{ label: "   " }] },
  // Legitimate comparisons still draw as written: things with no numbers, a block of 0, one pan only.
  compare_things: { ...COUNTS, question: "compare", left_blocks: [{ label: "rice" }], right_blocks: [{ label: "flour" }], heavier: "right" },
  compare_zero_block: { ...COUNTS, question: "compare", left_blocks: [{ value: "0" }] },
  compare_one_pan: { ...COUNTS, question: "compare", left_units: 5 },
};

const PRACTICE_TARGETS = [
  { name: "fraction_product", component: FP, args: FIXED[FP], target: ["first_numerator", 1] },
];

const TABLE = runScenarios([
  ...SINGLE.map(({ name, component, args }) => ({ name, keep_requests: true, ...(refusal({ component, args }) === undefined ? oneSection(component, args) : refusedSection(component, args)) })),
  ...NEW.map((component) => ({ name: `keyed_schema:${featureOf(component)}`, keep_requests: true, offered: [BAR, component], replies: { section_1: [PRACTICE],
    bootstrap: [keyedReply(component, FIXED[component])] } })),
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
    name: `practice:${name}`, keep_requests: true, offered: [component], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(component, args))] })] } }],
      section_2: [{ moments: [moment("Look again.")], component_activities: [{ ...set(1, parameter, value), goal: "Change it." }] }],
    },
  })),
  ...Object.entries(REGRESSIONS).map(([name, args]) => {
    // S10 as written: the parameters request answered with the counts as the question writes them.
    if (name.startsWith("s10_original") || name.startsWith("s10_texts_removed")) {
      const { box_label: _b, unit: _u, ...counts } = S10_GROUPS;
      return { name: `regression:${name}`, keep_requests: true, offered: [BA], replies: { ...oneSection(BA, args).replies, visual_parameters: [{ parameters: written(BA, counts) }] } };
    }
    return { name: `regression:${name}`, keep_requests: true, ...(refusal({ component: BA, args }) === undefined ? oneSection(BA, args) : refusedSection(BA, args)) };
  }),
  // Mixed offers: three of the four together (Coach offers at most three).
  { name: "mixed:area_model+algebra_tiles+balance", keep_requests: true, offered: [AM, AT, BA], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "area_model" }, { feature: "algebra_tiles", relation: "supporting", related: 1 }, { feature: "balance", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Three pictures.", { visual_creates: [AM, AT, BA].map((component, index) => keyed(index + 1, component, written(component, FIXED[component]))) })] },
  }] } },
]);

// Combinations OLL refuses by name, asked once more: a term no algebra tile draws (x²y, x²y², xy²: more than two
// letters' powers together, 0042 §9), the one refusal of the table.
const REFUSED = new Map(SINGLE.map((row) => [row.name, refusal(row)]).filter(([, message]) => message !== undefined));

// --- Tests ---------------------------------------------------------------------------------------------------------
test("algebra and area: four components joined to route B after the measuring tools, each with a guide naming no control", () => {
  assert.deepEqual(api.ROUTE_B_COMPONENTS.slice(26, 30), NEW);
  assert.equal(api.ROUTE_B_COMPONENTS.length, 34);
  assert.deepEqual(NEW.map(featureOf), ["area_model", "fraction_product", "algebra_tiles", "balance"]);
  for (const component of NEW) {
    assert.ok(definitionOf(component), component);
    assert.equal(api.RECIPE_PLUGIN[component], "math");
    const guidance = api.routeBGuidance(component);
    for (const parameter of definitionOf(component).signature.filter((each) => !each.program)) assert.ok(guidance.includes(`${parameter.name}: ${parameter.meaning}`), `${component} ${parameter.name}`);
    // The program's fields (cells, first_split, step, x, value, the takes, divided) are never asked of the model. Algebra
    // tiles' x (the tile's length) shares its name with a term's x (its power), which the model writes, so it is checked
    // in the schema below, by place.
    // Owner 2026-12-12, sets (A): a program's field is never in Parameters (the call never writes it); one the lesson
    // can change is in the sets line with its meaning, kind and field, and nothing else of the program's is.
    const [inParameters, setsLine = ""] = guidance.split(" What a lesson's sets can change: ");
    for (const parameter of definitionOf(component).signature.filter((each) => each.program && !rowFieldNames(component).has(each.name))) {
      // But a card's opening step (fix 6, 2026-12-20): a create may write it, so Parameters says what it opens on.
      if (api.ROUTE_B_OPENING_STEP[component] === parameter.name) assert.match(inParameters, new RegExp(`(^|[^_a-z])${parameter.name}: [^|]*left out, the new card shows every step \\(its last\\); 0, it opens at the start`, "u"), `${component} ${parameter.name} opening`);
      else assert.doesNotMatch(inParameters, new RegExp(`(^|[^_a-z])${parameter.name}: `, "u"), `${component} ${parameter.name}`);
      // The learner's alone (OLL decision 0042 §20: the balance's takes and division) is in no line of the request.
      if (parameter.access === "adjustable" && parameter.model === "none") assert.doesNotMatch(guidance, new RegExp(`(^|[^_a-z.])${parameter.name}: `, "u"), `${component} ${parameter.name} never told`);
      else if (parameter.access === "adjustable") assert.ok(setsLine.includes(`${parameter.name}: ${parameter.meaning.replace(/^the program's: /u, "")} [`), `${component} ${parameter.name} in the sets line`);
      else assert.doesNotMatch(setsLine, new RegExp(`(^|[^_a-z.])${parameter.name}: `, "u"), `${component} ${parameter.name} not settable`);
    }
    assert.doesNotMatch(guidance.split(" Parameters: ")[0], /滑块|滑杆|按钮|拖|点击|点按|轻触|勾选|开关|控件|slider|button|drag|click|tap|checkbox|toggle|switch/iu, component);
  }
  const guide = (component) => api.routeBGuidance(component).split(" Parameters: ")[0];
  assert.match(guide(AM), /first 属于 product 和 side，second 只属于 product，area 属于 side 和 factor/u);
  assert.match(guide(FP), /parts 只属于 share/u);
  assert.match(guide(AT), /second 只属于 add 和 subtract/u);
  assert.match(guide(BA), /每一组里/u);
  // The area model's coefficients and the balance's block values are numbers written as text.
  assert.match(api.routeBGuidance(AM), /coefficient \([^|]*a number written as text/u);
  assert.match(api.routeBGuidance(BA), /value \([^|]*a number written as text/u);
});

test("Jev's lines are OLL's own, after every earlier line, and no longer than 200 characters", async () => {
  const trialLines = JSON.parse(await readFile(new URL("../eval/jev-component-lines-trial.json", import.meta.url), "utf8"));
  const production = JSON.parse(await readFile(new URL("../eval/jev-component-lines.json", import.meta.url), "utf8"));
  for (const component of NEW) {
    assert.equal(trialLines[featureOf(component)], MATH_COMPONENT_LINES[featureOf(component)], component);
    assert.ok(trialLines[featureOf(component)].length <= 200, component);
    assert.doesNotMatch(trialLines[featureOf(component)], /\d/u, component);
    assert.equal(featureOf(component) in production, false, component);
  }
  assert.deepEqual(Object.keys(trialLines).slice(24, 28), NEW.map(featureOf));
  assert.deepEqual([...ROUTE_B_JEV_LINES], Object.keys(trialLines));
});

test("the request schemas: a branch per question where a field belongs to one; terms as rows; names with their length; the program's fields in none", () => {
  const parameters = (component) => api.buildLessonPlanBootstrapJsonSchema(1, [component]).properties.first_section.properties.moments.items.properties.visual_creates.items.properties.content.properties.parameters;
  const area = parameters(AM);
  assert.deepEqual(area.anyOf.map((branch) => branch.properties.question.enum), [["product"], ["side"], ["factor"]]);
  // A product's stated factors are required by Coach (OLL decision 0045 §2: optional to OLL, as a stored lesson has none), and only with product.
  assert.deepEqual(area.anyOf.map((branch) => branch.required), [["question", "first", "second", "first_whole", "second_whole"], ["question", "first", "area"], ["question", "area"]]);
  assert.deepEqual([area.anyOf[0].properties.first_whole, area.anyOf[0].properties.second_whole], [{ type: "string", maxLength: 40, minLength: 1 }, { type: "string", maxLength: 40, minLength: 1 }]);
  assert.equal(area.anyOf.slice(1).some((branch) => "first_whole" in branch.properties || "second_whole" in branch.properties), false);
  const term = area.anyOf[0].properties.first.items;
  assert.deepEqual(term.properties.coefficient, { type: "string" });
  assert.deepEqual([term.properties.x, term.properties.y], [{ enum: [0, 1, 2] }, { enum: [0, 1, 2] }]);
  assert.deepEqual(term.required, ["coefficient"]);
  const fraction = parameters(FP);
  assert.deepEqual(fraction.anyOf.map((branch) => branch.properties.question.enum), [["product"], ["share"]]);
  assert.deepEqual(fraction.anyOf[0].properties.first_denominator, { enum: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] });
  assert.equal("parts" in fraction.anyOf[0].properties, false);
  const tiles = parameters(AT);
  assert.deepEqual(tiles.anyOf.map((branch) => branch.properties.question.enum), [["collect"], ["add"], ["subtract"]]);
  assert.deepEqual(tiles.anyOf[0].properties.first.items.properties.coefficient, { type: "integer" });
  // The balance (0042 §18, §20, owner 2026-12-12): four branches from the signature, never overlapping: compare;
  // compare_named (its two things and heavier, no count); missing/solve with a box on the left; missing/solve with none
  // on the left and a box on the right. The six counts are required in each but compare_named's, the pans' parameters in each.
  const balance = parameters(BA);
  const ten = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  assert.deepEqual(balance.anyOf.map((branch) => [branch.properties.question.enum, branch.properties.left_boxes?.enum, branch.properties.right_boxes?.enum]),
    [[["compare"], ten, ten], [["compare_named"], undefined, undefined], [["missing", "solve"], ten.slice(1), ten], [["missing", "solve"], [0], ten.slice(1)]]);
  const named = balance.anyOf[1];
  assert.deepEqual(Object.keys(named.properties), ["title", "question", "left_thing", "right_thing", "heavier", "reveal"]);
  assert.deepEqual(named.required, ["question", "left_thing", "right_thing", "heavier"]);
  assert.deepEqual([named.properties.left_thing, named.properties.right_thing], [{ type: "string", maxLength: 24 }, { type: "string", maxLength: 24 }]);
  for (const branch of balance.anyOf.filter((each) => each !== named)) {
    assert.deepEqual(branch.required, ["question", "left_boxes", "left_units", "left_groups", "right_boxes", "right_units", "right_groups"]);
    assert.deepEqual(Object.keys(branch.properties), Object.keys(balance.anyOf[0].properties));
    assert.deepEqual([branch.properties.box_label, branch.properties.unit], [{ type: "string", maxLength: 24 }, { type: "string", maxLength: 12 }]);
    assert.deepEqual(branch.properties.left_blocks.items.properties.label, { type: "string", maxLength: 24 });
  }
  // Every question and both box counts (363): only missing and solve with no box match no branch; none matches two.
  const ajv = new (Ajv.default ?? Ajv)({ strict: false });
  const checks = balance.anyOf.map((branch) => ajv.compile(branch));
  const unmatched = [], overlapping = [];
  for (const question of ["compare", "missing", "solve"]) for (const left of ten) for (const right of ten) {
    const hits = checks.filter((check) => check({ ...COUNTS, question, left_boxes: left, right_boxes: right })).length;
    if (!hits) unmatched.push(`${question} ${left} ${right}`);
    if (hits > 1) overlapping.push(`${question} ${left} ${right}`);
  }
  assert.deepEqual(unmatched, ["missing 0 0", "solve 0 0"]);
  assert.deepEqual(overlapping, []);
  // No program field is a property of any branch (by place: a term's x is a row field, not the tiles' length).
  // A card's opening step (fix 6) is, as an optional integer in every branch; never required.
  for (const component of NEW) for (const parameter of definitionOf(component).signature.filter((each) => each.program)) {
    const schema = parameters(component);
    const opening = api.ROUTE_B_OPENING_STEP[component] === parameter.name;
    for (const branch of schema.anyOf ?? [schema]) {
      assert.equal(parameter.name in branch.properties, opening, `${component} ${parameter.name}`);
      if (opening) { assert.deepEqual(branch.properties[parameter.name], { type: "integer" }, `${component} ${parameter.name}`); assert.equal((branch.required ?? []).includes(parameter.name), false); }
    }
  }
});

test("a number written as text: the number line's line is said where the area model or the balance is offered", () => {
  const NUMBER = /（a number written as text）/u;
  const systems = (name) => TABLE[name].requests.map((request) => request.system ?? "").join("\n");
  for (const name of ["later:area_model", "later:balance"]) assert.match(systems(name), NUMBER, name);
});

test("a product's parts that are not its stated factor's parts reach the lesson as written and draw the stated product, recorded (U2-m4)", () => {
  const row = TABLE["area_model:named:factor_split_settled"];
  assert.deepEqual(row.rejected, []);
  const card = callComponent(row.writes[0]);
  assert.equal(card.derived.total.lhs, "36 × 25");
  assert.equal(card.derived.total.rhs, "900");
  assert.deepEqual(card.settled.map((record) => record.field), ["first"]);
});

test("every argument combination of each signature compiles as written, or is refused by name and asked once more", () => {
  for (const { name, component, args } of SINGLE) {
    const row = TABLE[name];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    if (REFUSED.has(name)) {
      assert.equal(row.rejected.length, 1, name);
      assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], name);
      assert.deepEqual(row.writes, [{ component, args: plain(FIXED[component]) }], name);
      continue;
    }
    assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "practice_1"], name);
    assert.deepEqual(row.writes, [{ component, args: plain(args) }], name);
  }
  // Every named row of the decision compiles: settled with a record, never refused (0042 §9).
  assert.deepEqual([...REFUSED.keys()].filter((name) => name.includes(":named:")), []);
  // The only refusals: algebra tiles' terms that no tile draws, refused with words naming the six tiles.
  for (const [name, message] of REFUSED) {
    assert.match(name, /^algebra_tiles:/u, name);
    assert.match(message, /x²/u, `${name}: ${message}`);
  }
  assert.equal(SINGLE.length, SINGLE_COUNT);
  assert.equal(REFUSED.size, REFUSED_COUNT);
});
// The balance's four sets (compare, compare_named, missing, solve; OLL decision 0042 §20) since 288; the area model's
// settled factor split (OLL 0045 §2) since 385.
const SINGLE_COUNT = 386;
const REFUSED_COUNT = 5;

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

test("later sections set every adjustable parameter the lesson writes; practice targets a numerator", () => {
  for (const { name, component } of LATER) {
    const row = TABLE[`later:${name}`];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    assert.deepEqual(row.rejected, [], name);
    assert.equal(row.writes[0].component, component, name);
  }
  const fraction = TABLE["later:fraction_product"].requests[1].prompt.visuals_for_section[0];
  assert.equal(fraction.now.first_numerator, 1);
  // The program's fields are never told to a later section.
  const balance = TABLE["later:balance"].requests[1].prompt.visuals_for_section[0];
  for (const name of ["value", "taken_boxes", "taken_units", "divided"]) assert.equal(name in (balance.now ?? {}), false, name);
  for (const { name } of PRACTICE_TARGETS) {
    const row = TABLE[`practice:${name}`];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    assert.deepEqual(row.rejected, [], name);
  }
});

test("mixed offers compile: three of the four together", () => {
  const row = TABLE["mixed:area_model+algebra_tiles+balance"];
  assert.ok(!row.error, row.error?.message);
  assert.deepEqual(row.rejected, []);
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "practice_1"]);
  assert.deepEqual(row.writes.map(({ component }) => component), [AM, AT, BA]);
});

test("the balance's regressions through the generation path: S10 as written asked for its counts once; no box refused and asked once; S10 complete draws 3(x + 2) = 21", () => {
  const factsOf = (args) => Object.fromEntries(componentCardFacts(callComponent({ component: BA, args })).map((fact) => [fact.name, fact.text]));
  const ajv = new (Ajv.default ?? Ajv)({ strict: false });
  const validate = ajv.compile(TABLE["regression:s10_complete"].requests[0].schema);
  // S10 as written (and without its empty texts): the counts asked for once, then the card of 3(x + 2) = 21; never 0 = 0.
  for (const name of ["s10_original", "s10_texts_removed"]) {
    const row = TABLE[`regression:${name}`];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    assert.deepEqual(row.rejected, [], name);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "visual_parameters", "practice_1"], name);
    // The parameters request asks with the balance's own three branches: the counts required, a box on a pan.
    assert.deepEqual(row.requests[1].schema.properties.parameters.anyOf.map((branch) => [branch.properties.question.enum, branch.properties.left_boxes?.enum.length, branch.properties.right_boxes?.enum.length]),
      [[["compare"], 11, 11], [["compare_named"], undefined, undefined], [["missing", "solve"], 10, 11], [["missing", "solve"], 1, 10]], name);
    const facts = factsOf(row.writes[0].args);
    assert.deepEqual([facts.left, facts.right, facts.expanded, facts.solution], ["3(x + 2)", "21", "3(x + 2) = 3x + 6", "x = 5"], name);
    assert.equal(validate(oneSection(BA, REGRESSIONS[name]).replies.bootstrap[0]), false, `${name}: its schema rejects it`);
  }
  for (const [name, message] of [["zero_counts_solve", /'question' is solve: left_boxes or right_boxes is 1 or more/u], ["zero_counts_missing", /'question' is missing: left_boxes or right_boxes is 1 or more/u]]) {
    const row = TABLE[`regression:${name}`];
    assert.equal(row.rejected.length, 1, name);
    assert.match(row.rejected[0].message, message, name);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], name);
    assert.deepEqual(row.writes, [{ component: BA, args: plain(FIXED[BA]) }], `${name}: the section asked once more draws its own card, never 0 = 0`);
    assert.equal(validate(oneSection(BA, REGRESSIONS[name]).replies.bootstrap[0]), false, `${name}: its schema rejects it`);
  }
  // S10 complete, its optional texts empty: no rejection, no call more than its twin without them, the same card and facts.
  const empty = TABLE["regression:s10_complete_empty_texts"], twin = TABLE["regression:s10_complete"];
  assert.deepEqual([empty.rejected, empty.adjustments], [[], twin.adjustments]);
  assert.deepEqual(empty.calls, twin.calls);
  assert.deepEqual(empty.calls, ["lesson-plan-bootstrap", "practice_1"]);
  const card = (row) => callComponent(row.writes[0]);
  const { settled: emptySettled, ...emptyCard } = card(empty), { settled: twinSettled, ...twinCard } = card(twin);
  assert.deepEqual(emptyCard, twinCard);
  assert.deepEqual(emptySettled.slice(0, 2).map((record) => record.field), ["box_label", "unit"]);
  assert.deepEqual(emptySettled.slice(2), twinSettled ?? []);
  assert.deepEqual(factsOf(empty.writes[0].args), factsOf(twin.writes[0].args));
  const facts = factsOf(empty.writes[0].args);
  assert.deepEqual([facts.left, facts.right, facts.expanded, facts.solution], ["3(x + 2)", "21", "3(x + 2) = 3x + 6", "x = 5"]);
  assert.equal(validate(oneSection(BA, REGRESSIONS.s10_complete_empty_texts).replies.bootstrap[0]), true);
  // Compare with nothing on either pan (owner 2026-12-12, (a)): refused by name, the section asked once more, which
  // draws its own card; never 0 = 0. Legitimate comparisons draw as written with no extra call.
  for (const name of ["zero_counts_compare", "compare_empty_lists", "compare_empty_blocks", "compare_empty_labels"]) {
    const row = TABLE[`regression:${name}`];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    assert.equal(row.rejected.length, 1, name);
    assert.match(row.rejected[0].message, /'question' is compare: the left or right pan holds a box, a unit weight, or a block with its number or name/u, name);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], name);
    assert.deepEqual(row.writes, [{ component: BA, args: plain(FIXED[BA]) }], name);
  }
  for (const name of ["compare_things", "compare_zero_block", "compare_one_pan"]) {
    const row = TABLE[`regression:${name}`];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    assert.deepEqual([row.rejected, row.calls], [[], ["lesson-plan-bootstrap", "practice_1"]], name);
    assert.deepEqual(row.writes, [{ component: BA, args: plain(REGRESSIONS[name]) }], name);
  }
  assert.equal(factsOf(TABLE["regression:compare_things"].writes[0].args).relation, "the right pan is heavier");
});

