// Chance, sample spaces, Venn diagrams and two-way tables as route B components (Phase 2B-7b; OLL decision 0043).
// Free table, as algebra and area's (test/route-b-algebra-area.test.mjs): for each new component, the argument
// combinations its signature allows (test/route-b-signature-table.mjs) and the decision's named rows (the free table,
// handoff phase2b7/2b7b-checks/FREE-TABLE.md) are written by a stubbed reply and run through the real generation path to
// a compiled lesson, with no model call. Then: the learner's controls (`model: "none"`, the owner's "teacher: false",
// 2026-12-13) in no request of any kind; the request schemas (no branch: references are per-row marks, numbers whole
// numbers); Jev's lines as OLL writes them.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, callComponent, componentCardFacts, normalizeAuthoringLesson, reduceCanonicalEvents } from "octos-lesson-language";
import { MATH_COMPONENT_LINES, chanceInEvent } from "octos-lesson-language/plugin-math";
import { BAR, barArgs, create, keyed as keyedCreate, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";
import { combinations, providerArgs } from "./route-b-signature-table.mjs";
import { ROUTE_B_JEV_LINES } from "../scripts/eval-math-expressiveness.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

const CH = "math/chance@1", SS = "math/sample_space@1", VN = "math/venn@1", TW = "math/two_way@1";
const NEW = [CH, SS, VN, TW];
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const featureOf = (component) => api.ROUTE_B_NAMES[component];
const PRACTICE = { answer_activities: [] };
const keyed = (position, component, parameters) => keyedCreate(position, featureOf(component), parameters);
// Every chance outcome states event (OLL 0043 §19, owner 2026-12-14). The table's rows written before leave it out where it
// is false (marked) or where the rule decides; this writes it as the model now must.
const stated = (args) => {
  if (!Array.isArray(args?.outcomes)) return args;
  const marked = args.condition === undefined || args.condition === "marked";
  return { ...args, outcomes: args.outcomes.map((row) => ("event" in row ? row : { ...row, event: marked ? false : chanceInEvent(args, { number: row.number }) })) };
};
const written = (component, args) => providerArgs(definitionOf(component), component === CH ? stated(args) : args);
const die = (marked = []) => [1, 2, 3, 4, 5, 6].map((number) => ({ label: String(number), number, ...(marked.includes(number) ? { event: true } : {}) }));
const coin = (marked) => [{ label: "H", ...(marked === "H" ? { event: true } : {}) }, { label: "T", ...(marked === "T" ? { event: true } : {}) }];

/** The learner's controls (OLL decision 0043 §8): the program's, never a lesson's, never in a request. */
const LEARNER = {
  [CH]: { top: ["take"], fields: [] },
  [SS]: { top: ["whole"], fields: [] },
  [VN]: { top: ["labels"], fields: [] },
  [TW]: { top: ["whole"], fields: [] },
};
// A lesson's set only (OLL decision 0043 §8, owner 2026-12-13: a demonstration), never a practice target.
const LESSON_SETS = { [CH]: ["trials"], [SS]: ["steps"], [VN]: ["placed"], [TW]: [] };

// --- The table ---------------------------------------------------------------------------------------------------
// The required arguments where a mid value would not do: a device's outcomes, stages, sets and items, a table.
const BASE = {
  [CH]: () => ({ device: "die", outcomes: die([5, 6]) }),
  [SS]: () => ({ first: coin("H"), second: die([6]) }),
  [VN]: () => ({ sets: [{ label: "Even", rule: "even" }, { label: "Multiples of 3", rule: "multiple_of", number: 3 }], items: die().map(({ label, number }) => ({ label, number })) }),
  [TW]: () => ({ rows: [{ label: "Boys", first: 8, total: 15 }, { label: "Girls", second: 6 }], columns: [{ label: "Cats" }, { label: "Dogs" }], total: 30 }),
};
/** The free table's named rows (FREE-TABLE.md), beside the generated ones. */
const NAMED = {
  [CH]: {
    die_even: { question: "probability", device: "die", outcomes: die(), condition: "even" },
    nothing_marked: { question: "probability", device: "die", outcomes: die() },
    every_marked: { question: "probability", device: "coin", outcomes: [{ label: "H", event: true }, { label: "T", event: true }] },
    rule_without_number: { question: "probability", device: "die", outcomes: die(), condition: "at_least" },
    rows_without_numbers: { question: "probability", device: "spinner", outcomes: [{ label: "A", number: 1 }, { label: "B" }, { label: "C", number: 3 }], condition: "odd" },
    bag: { question: "probability", device: "bag", outcomes: [{ label: "red", colour: "red", count: 3, event: true }, { label: "blue", colour: "blue", count: 2 }] },
    spinner_sized: { question: "probability", device: "spinner", outcomes: [{ label: "A", count: 3, event: true }, { label: "B", count: 4 }] },
    compare: { question: "compare", device: "bag", outcomes: [{ label: "red", count: 3, event: true }, { label: "blue", count: 2 }, { label: "red", count: 4, event: true, device: 2 }, { label: "blue", count: 4, device: 2 }] },
    compare_spinner_bag: { question: "compare", device: "bag", second_device: "spinner", outcomes: [{ label: "red", count: 1, event: true }, { label: "blue", count: 1 }, { label: "red", event: true, device: 2 }, { label: "blue", count: 2, device: 2 }] },
    draw: { question: "draw", device: "bag", outcomes: [{ label: "red", count: 3, drawn: 1 }, { label: "blue", count: 2, event: true }] },
    draw_nothing_drawn: { question: "draw", device: "bag", outcomes: [{ label: "red", count: 3 }, { label: "blue", count: 2, event: true }] },
    draw_on_die: { question: "draw", device: "die", outcomes: die([6]) },
    trials: { question: "trials", device: "coin", outcomes: coin("H") },
    trials_hidden: { question: "trials", device: "die", outcomes: die([6]), reveal: false },
    second_device_rows_not_compare: { question: "probability", device: "bag", outcomes: [{ label: "red", event: true }, { label: "blue" }, { label: "green", device: 2 }] },
    coin_three_rows: { question: "probability", device: "coin", outcomes: [{ label: "H", event: true }, { label: "T" }, { label: "edge" }] },
  },
  [SS]: {
    count: { question: "count", first: coin(), second: die() },
    and: { question: "probability", first: coin("H"), second: die([6]), join: "and" },
    or: { question: "probability", first: coin("H"), second: die([6]), join: "or" },
    not: { question: "probability", first: coin("H"), second: die([6]), join: "and", not: true },
    sum: { question: "probability", first: die(), second: die(), combine: "sum", condition: "equal", number: 7 },
    sum_without_number: { question: "probability", first: die(), second: die(), combine: "sum", condition: "at_least" },
    nothing_marked: { question: "probability", first: coin(), second: die() },
    given: { question: "given", first: die().map((row) => ({ ...row, ...(row.number % 2 === 0 ? { given: true } : {}) })), second: coin("H") },
    given_unmarked: { question: "given", first: coin("H"), second: die() },
    without_replacement: { question: "probability", join: "and", replace: false, first: [{ label: "red", count: 3, event: true }, { label: "blue", count: 2 }], second: [{ label: "red", count: 3, event: true }, { label: "blue", count: 2 }] },
    three_stages: { question: "count", first: coin(), second: coin(), third: coin("H"), view: "grid" },
    three_dice: { question: "count", first: die(), second: die(), third: die(), view: "tree" },
  },
  [VN]: {
    sort_numbers: { question: "sort", sets: [{ label: "Even", rule: "even" }, { label: "Multiples of 3", rule: "multiple_of", number: 3 }], items: Array.from({ length: 12 }, (_unused, index) => ({ label: String(index + 1), number: index + 1 })) },
    nested: { question: "sort", sets: [{ label: "Even", rule: "even" }, { label: "Multiples of 4", rule: "multiple_of", number: 4 }], items: Array.from({ length: 10 }, (_unused, index) => ({ label: String(index + 1), number: index + 1 })) },
    shapes: { question: "sort", sets: [{ label: "Four sides", rule: "four_sides" }, { label: "A right angle", rule: "right_angle" }], items: ["square", "rectangle", "kite", "right_triangle", "pentagon"].map((shape) => ({ label: shape, shape })) },
    stated: { question: "sort", sets: [{ label: "Likes tea", rule: "stated" }, { label: "Likes milk", rule: "stated" }], items: [{ label: "Ann", in_first: true }, { label: "Bo", in_first: true, in_second: true }, { label: "Cy" }] },
    three_sets: { question: "sort", sets: [{ label: "Even", rule: "even" }, { label: "Prime", rule: "prime" }, { label: "Square", rule: "square" }], items: Array.from({ length: 20 }, (_unused, index) => ({ label: String(index + 1), number: index + 1 })) },
    place: { question: "place", sets: [{ label: "Even", rule: "even" }], items: [{ label: "4", number: 4, asked: true }, { label: "7", number: 7 }] },
    place_nothing_asked: { question: "place", sets: [{ label: "Even", rule: "even" }], items: [{ label: "4", number: 4 }, { label: "7", number: 7 }] },
    rule: { question: "rule", sets: [{ label: "Odd", rule: "odd" }], items: [{ label: "3", number: 3 }, { label: "8", number: 8 }] },
    carroll: { question: "sort", view: "carroll", sets: [{ label: "Even", rule: "even" }, { label: "Prime", rule: "prime" }], items: [2, 3, 4, 9].map((number) => ({ label: String(number), number })) },
    item_without_number: { question: "sort", sets: [{ label: "Even", rule: "even" }], items: [{ label: "4", number: 4 }, { label: "six" }] },
    factor_without_number: { question: "sort", sets: [{ label: "Factors", rule: "factor_of" }], items: [{ label: "4", number: 4 }] },
  },
  [TW]: {
    missing: { question: "missing", rows: [{ label: "Boys", first: 8, total: 15 }, { label: "Girls", second: 6 }], columns: [{ label: "Cats" }, { label: "Dogs" }], total: 30 },
    not_enough: { question: "missing", rows: [{ label: "Boys", first: 8 }, { label: "Girls" }], columns: [{ label: "Cats" }, { label: "Dogs" }] },
    disagree: { question: "missing", rows: [{ label: "Boys", first: 8, second: 7, total: 20 }, { label: "Girls", first: 5, second: 10 }], columns: [{ label: "Cats" }, { label: "Dogs" }] },
    probability_and: { question: "probability", join: "and", rows: [{ label: "Boys", first: 8, second: 7, event: true }, { label: "Girls", first: 5, second: 10 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] },
    probability_or: { question: "probability", join: "or", rows: [{ label: "Boys", first: 8, second: 7, event: true }, { label: "Girls", first: 5, second: 10 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] },
    probability_not: { question: "probability", not: true, rows: [{ label: "Boys", first: 8, second: 7, event: true }, { label: "Girls", first: 5, second: 10 }], columns: [{ label: "Cats" }, { label: "Dogs" }] },
    nothing_marked: { question: "probability", rows: [{ label: "Boys", first: 8, second: 7 }, { label: "Girls", first: 5, second: 10 }], columns: [{ label: "Cats" }, { label: "Dogs" }] },
    given: { question: "given", rows: [{ label: "Boys", first: 8, second: 7, given: true }, { label: "Girls", first: 5, second: 10 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] },
    given_zero: { question: "given", rows: [{ label: "Boys", first: 0, second: 0, given: true }, { label: "Girls", first: 5, second: 10 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] },
    three_by_three: { question: "missing", rows: [{ label: "A", first: 1, second: 2, third: 3 }, { label: "B", first: 4, second: 5, third: 6 }, { label: "C", first: 7, second: 8 }], columns: [{ label: "x" }, { label: "y" }, { label: "z", total: 18 }] },
    venn: { question: "probability", join: "and", view: "venn", rows: [{ label: "Plays", first: 6, second: 9, event: true }, { label: "Does not", first: 4, second: 11 }], columns: [{ label: "Sings", event: true }, { label: "Does not" }] },
    venn_not_two_by_two: { question: "missing", view: "venn", rows: [{ label: "A", first: 1, second: 2, third: 3 }, { label: "B", first: 4, second: 5, third: 6 }], columns: [{ label: "x" }, { label: "y" }, { label: "z" }] },
  },
};
const SINGLE = [];
for (const component of NEW) {
  for (const [name, args] of Object.entries(combinations(definitionOf(component), { base: BASE[component] }))) SINGLE.push({ name: `${featureOf(component)}:${name}`, component, args });
  for (const [name, args] of Object.entries(NAMED[component])) SINGLE.push({ name: `${featureOf(component)}:named:${name}`, component, args });
}
const refusal = ({ component, args }) => { try { callComponent({ component, args: component === CH ? stated(args) : args }); return undefined; } catch (error) { return error.message; } };

/** SS03's "at least one head" and TW04's "piano or violin", written without join (OLL 0043 §20). */
const JOIN_OMITTED = {
  [SS]: { question: "probability", first: coin("H"), second: coin("H") },
  [TW]: { question: "probability", rows: [{ label: "Piano", first: 8, second: 12, event: true }, { label: "No piano", first: 13, second: 12 }], columns: [{ label: "Violin", event: true }, { label: "No violin" }] },
};
const FIXED = {
  [CH]: NAMED[CH].die_even,
  [SS]: NAMED[SS].and,
  [VN]: NAMED[VN].sort_numbers,
  [TW]: NAMED[TW].missing,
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

const TABLE = runScenarios([
  ...SINGLE.map(({ name, component, args }) => ({ name, keep_requests: true, ...(refusal({ component, args }) === undefined ? oneSection(component, args) : refusedSection(component, args)) })),
  ...NEW.map((component) => ({ name: `keyed_schema:${featureOf(component)}`, keep_requests: true, offered: [BAR, component], replies: { section_1: [PRACTICE],
    bootstrap: [keyedReply(component, FIXED[component])] } })),
  // A later section: reveal, the lesson's one control on every card, set in section 1 and again in section 2.
  ...NEW.map((component) => ({
    name: `later:${featureOf(component)}`, keep_requests: true, offered: [component],
    replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [
        moment("The first one.", { visual_creates: [create(1, written(component, { ...FIXED[component], reveal: false }))] }),
        moment("A change.", { sets: [set(1, "reveal", true)] }),
      ] } }],
      section_2: [{ moments: [moment("Now hide it.", { sets: [set(1, "reveal", false)] })] }],
    },
  })),
  // join left out where it decides the event (OLL 0043 §20): section 1 asks for join alone, once; a later section's create
  // is refused by name and the section asked once more.
  // The parameters request's reply also rewrites question (to given): only join is taken (owner 2026-12-14, 1(B)).
  ...[[SS, JOIN_OMITTED[SS]], [TW, JOIN_OMITTED[TW]]].flatMap(([component, args]) => {
    const laterOutline = outline([{ feature: "bar_chart" }, { feature: featureOf(component), create: 2, relation: "supporting", related: 1 }]);
    const laterBootstrap = [{ outline: laterOutline, first_section: { moments: [moment("The votes.", { visual_creates: [keyedCreate(1, "bar_chart", barArgs())] })] } }];
    const laterSection = (each) => ({ moments: [moment("Here it is.")], course_visual_creates: { visual_2: { moment: 1, content: { parameters: written(component, each) } } } });
    return [
      { name: `join_omitted:${featureOf(component)}`, keep_requests: true, offered: [component],
        replies: { ...oneSection(component, args).replies, visual_parameters: [{ parameters: written(component, { ...args, join: "or", question: "given" }) }] } },
      // A later section's create without join: join alone is asked for, once, and the section kept as written with it.
      { name: `join_omitted_later:${featureOf(component)}`, keep_requests: true, offered: [BAR, component],
        replies: { bootstrap: laterBootstrap, section_2: [laterSection(args)], visual_parameters: [{ parameters: written(component, { ...args, join: "or", question: "given" }) }] } },
      // The parameters request answered without join: the section is asked once more, as before.
      { name: `join_omitted_later_unanswered:${featureOf(component)}`, keep_requests: true, offered: [BAR, component],
        replies: { bootstrap: laterBootstrap, section_2: [laterSection(args), laterSection({ ...args, join: "or" })], visual_parameters: [{ parameters: written(component, args) }] } },
      // A schema field left out (columns, with join written): not asked for alone; the section is asked once more, as before.
      ...(component === TW ? [{ name: "schema_field_omitted_later:two_way", keep_requests: true, offered: [BAR, component],
        replies: { bootstrap: laterBootstrap, section_2: [laterSection((({ columns: _c, ...rest }) => ({ ...rest, join: "or" }))(args)), laterSection({ ...args, join: "or" })], visual_parameters: [{ parameters: written(component, { ...args, join: "or" }) }] } }] : []),
      // Never answered: one parameters request per create, every section reply a repair attempt; the card goes after them.
      { name: `join_omitted_later_never:${featureOf(component)}`, keep_requests: true, offered: [BAR, component], attempts: 3,
        replies: { bootstrap: laterBootstrap, section_2: [laterSection(args), laterSection(args), laterSection(args), { moments: [moment("Without the picture.")] }], visual_parameters: [{ parameters: written(component, args) }] } },
    ];
  }),
  // TW04's shape: section 1 refused for one row per side (no join either), so join is not asked then; section 1 asked again
  // fixes the rows and still leaves join out: join alone is asked for, once, and the card is as written with it.
  { name: "join_omitted_after_rows:two_way", keep_requests: true, offered: [TW],
    replies: {
      bootstrap: [{ outline: outline([{ feature: "two_way" }], 1), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(TW, { ...JOIN_OMITTED[TW], rows: [JOIN_OMITTED[TW].rows[0]] }))] })] } }],
      section_1: [{ moments: [moment("Again.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: written(TW, JOIN_OMITTED[TW]) } } } }, PRACTICE],
      visual_parameters: [{ parameters: written(TW, { ...JOIN_OMITTED[TW], join: "or" }) }],
    } },
  // The parameters request answered without join again: refused by name, the section asked once more.
  { name: "join_omitted_twice:sample_space", keep_requests: true, offered: [SS],
    replies: { ...oneSection(SS, JOIN_OMITTED[SS]).replies, visual_parameters: [{ parameters: {} }],
      section_1: [{ moments: [moment("Again.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: written(SS, { ...JOIN_OMITTED[SS], join: "or" }) } } } }, PRACTICE] } },
  // The parameters request's reply is no JSON (owner 2026-12-14): the create counts as asked; section 1 is asked again,
  // never a second parameters request for the same create.
  { name: "join_omitted_malformed:sample_space", keep_requests: true, offered: [SS],
    replies: { ...oneSection(SS, JOIN_OMITTED[SS]).replies, visual_parameters: [{ raw: "{\"parameters\": " }],
      section_1: [{ moments: [moment("Again.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: written(SS, { ...JOIN_OMITTED[SS], join: "or" }) } } } }, PRACTICE] } },
  // Mixed offers: three of the four together (Coach offers at most three), and the fourth with two of them.
  { name: "mixed:chance+sample_space+two_way", keep_requests: true, offered: [CH, SS, TW], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "chance" }, { feature: "sample_space", relation: "supporting", related: 1 }, { feature: "two_way", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Three pictures.", { visual_creates: [CH, SS, TW].map((component, index) => keyed(index + 1, component, written(component, FIXED[component]))) })] },
  }] } },
  { name: "mixed:venn+two_way+chance", keep_requests: true, offered: [VN, TW, CH], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "venn" }, { feature: "two_way", relation: "supporting", related: 1 }, { feature: "chance", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Three pictures.", { visual_creates: [VN, TW, CH].map((component, index) => keyed(index + 1, component, written(component, FIXED[component]))) })] },
  }] } },
]);

// Refused by name and asked once more: only empty required content (FREE-TABLE.md), e.g. a compare with no second
// device's rows. Every other combination draws.
const REFUSED = new Map(SINGLE.map((row) => [row.name, refusal(row)]).filter(([, message]) => message !== undefined));

/** Every property name anywhere in a schema. */
function propertyNames(schema, out = new Set()) {
  if (Array.isArray(schema)) for (const each of schema) propertyNames(each, out);
  else if (schema && typeof schema === "object") {
    if (schema.properties) for (const name of Object.keys(schema.properties)) out.add(name);
    for (const value of Object.values(schema)) propertyNames(value, out);
  }
  return out;
}
/** Every address a set may name anywhere in a schema (the `parameter` enum of an object with `course_visual`). */
function setAddresses(schema, out = []) {
  if (Array.isArray(schema)) for (const each of schema) setAddresses(each, out);
  else if (schema && typeof schema === "object") {
    if (schema.properties?.course_visual && Array.isArray(schema.properties.parameter?.enum)) out.push(...schema.properties.parameter.enum);
    for (const value of Object.values(schema)) setAddresses(value, out);
  }
  return out;
}
/** The visual create's parameters of a first request (one component offered). */
const createParameters = (schema) => schema.properties.first_section.properties.moments.items.properties.visual_creates.items.properties.content.properties.parameters;

// --- Tests ---------------------------------------------------------------------------------------------------------
test("probability and sets: four components joined to route B after algebra and area, each with a guide naming no control", () => {
  assert.deepEqual(api.ROUTE_B_COMPONENTS.slice(30, 34), NEW);
  assert.equal(api.ROUTE_B_COMPONENTS.length, 34);
  assert.deepEqual(NEW.map(featureOf), ["chance", "sample_space", "venn", "two_way"]);
  for (const component of NEW) {
    assert.ok(definitionOf(component), component);
    assert.equal(api.RECIPE_PLUGIN[component], "math");
    const guidance = api.routeBGuidance(component);
    for (const parameter of definitionOf(component).signature.filter((each) => !each.program)) assert.ok(guidance.includes(`${parameter.name}: ${parameter.meaning}`), `${component} ${parameter.name}`);
    assert.doesNotMatch(guidance.split(" Parameters: ")[0], /滑块|滑杆|按钮|拖|点击|点按|轻触|勾选|开关|控件|slider|button|drag|click|tap|checkbox|toggle|switch/iu, component);
  }
});

test("the learner's controls are in no request: no schema, no Parameters, no sets line, no set address, alone or offered with others", () => {
  for (const component of NEW) {
    const definition = definitionOf(component);
    const { top, fields } = LEARNER[component];
    // OLL marks each so: the program's, never a lesson's.
    for (const name of top) assert.deepEqual(pick(definition.signature.find((each) => each.name === name)), { access: "adjustable", program: true, model: "none" }, `${component} ${name}`);
    for (const name of fields) {
      const field = definition.signature.flatMap((each) => each.rows?.fields ?? []).find((each) => each.name === name);
      assert.deepEqual(pick(field), { access: "adjustable", program: true, model: "none" }, `${component} ${name}`);
    }
    // A lesson's set only: the program's, model sets.
    for (const name of LESSON_SETS[component]) assert.deepEqual(pick(definition.signature.find((each) => each.name === name)), { access: "adjustable", program: true, model: "sets" }, `${component} ${name}`);
    // Every adjustable address the signature has but reveal is the learner's or a lesson's set only.
    const adjustable = [...definition.signature.filter((each) => each.access === "adjustable").map((each) => each.name),
      ...definition.signature.flatMap((each) => each.rows?.fields.filter((field) => field.access === "adjustable").map((field) => field.name) ?? [])];
    assert.deepEqual(adjustable.filter((name) => name !== "reveal").sort(), [...top, ...fields, ...LESSON_SETS[component]].sort(), component);
    const guidance = api.routeBGuidance(component);
    for (const name of [...top, ...fields]) assert.doesNotMatch(guidance, new RegExp(`(^|[^_a-z])${name}: `, "u"), `${component} ${name} never told`);
    assert.match(guidance, /What a lesson's sets can change: /u, component);
    for (const name of ["reveal", ...LESSON_SETS[component]]) assert.match(guidance.split("What a lesson's sets can change: ")[1], new RegExp(`(^|\\| )${name}: `, "u"), `${component}: ${name} is a lesson's set`);
    // Never told as a parameter the call writes, nor as a practice target.
    // But a card's opening step (fix 6, 2026-12-20), which a create may write.
    for (const name of LESSON_SETS[component].filter((each) => api.ROUTE_B_OPENING_STEP[component] !== each)) assert.doesNotMatch(guidance.split(" What a lesson's sets can change: ")[0], new RegExp(`(^|[^_a-z])${name}: `, "u"), `${component} ${name} not a call parameter`);
    assert.doesNotMatch(guidance, /Practice targets only/u, component);
    const offers = [[component], [component, BAR], [component, ...NEW.filter((each) => each !== component).slice(0, 2)]];
    for (const offered of offers) {
      for (const builder of ["buildLessonPlanBootstrapJsonSchema", "buildCameraLessonPlanAdmissionBootstrapJsonSchema", "buildLessonPlanOutlineJsonSchema"].filter((each) => typeof api[each] === "function")) {
        const schema = api[builder](1, offered);
        const names = propertyNames(schema);
        // A learner's name the other offered cards also use as their own written input is not this card's leak.
        const others = new Set(offered.filter((each) => each !== component && each !== BAR && api.ROUTE_B_COMPONENTS.includes(each))
          .flatMap((each) => definitionOf(each).signature.filter((parameter) => !parameter.program).map((parameter) => parameter.name)));
        for (const name of [...top, ...fields].filter((each) => !others.has(each))) assert.equal(names.has(name), false, `${builder} ${offered.join("+")}: ${name}`);
        // A set names an address in `parameter` (with `course_visual`): none of the learner's.
        const learner = (address) => top.includes(address) || fields.some((name) => new RegExp(`^[a-z_]+\\.r\\d+\\.${name}$`, "u").test(address));
        assert.deepEqual(setAddresses(schema).filter((address) => learner(address) && !others.has(address)), [], `${builder} ${offered.join("+")}: set addresses`);
      }
    }
    assert.deepEqual(setAddresses(api.buildLessonPlanBootstrapJsonSchema(1, [component])).filter((each, index, all) => all.indexOf(each) === index).sort(), [...LESSON_SETS[component], "reveal"].sort(), component);
  }
});
const pick = (parameter) => ({ access: parameter?.access, program: parameter?.program, model: parameter?.model });

test("the request schemas: one object each (no branch), references as per-row marks, numbers as whole numbers, names with their length", () => {
  for (const component of NEW) {
    const parameters = createParameters(api.buildLessonPlanBootstrapJsonSchema(1, [component]));
    assert.equal(parameters.anyOf, undefined, `${component}: no branch`);
    assert.equal(parameters.properties.question.enum.length > 1, true, component);
    assert.ok(parameters.required.includes("question"), component);
  }
  const chance = createParameters(api.buildLessonPlanBootstrapJsonSchema(1, [CH]));
  assert.deepEqual(chance.required, ["question", "device", "outcomes"]);
  const outcome = chance.properties.outcomes.items;
  assert.deepEqual(Object.keys(outcome.properties), ["label", "colour", "number", "count", "event", "device", "drawn"]);
  // Every outcome states event (OLL 0043 §19, owner 2026-12-14): the schema requires it beside the label.
  assert.deepEqual(outcome.required, ["label", "event"]);
  assert.deepEqual(outcome.properties.label, { type: "string", maxLength: 24 });
  assert.deepEqual([outcome.properties.number, outcome.properties.event, outcome.properties.device], [{ type: "integer" }, { type: "boolean" }, { enum: [1, 2] }]);
  assert.deepEqual(chance.properties.condition.enum, ["marked", "even", "odd", "prime", "at_least", "at_most", "more_than", "less_than", "equal", "multiple_of"]);
  const sample = createParameters(api.buildLessonPlanBootstrapJsonSchema(1, [SS]));
  // join required on every create (owner 2026-12-14, 1(A)): the model-facing schema only; OLL asks for it only where it decides.
  assert.deepEqual(sample.required, ["question", "first", "second", "join"]);
  assert.deepEqual(sample.properties.join, { enum: ["and", "or"] });
  assert.deepEqual(Object.keys(sample.properties.first.items.properties), ["label", "number", "count", "event", "given"]);
  assert.equal(sample.properties.condition.enum.includes("marked"), false);
  const venn = createParameters(api.buildLessonPlanBootstrapJsonSchema(1, [VN]));
  assert.deepEqual(venn.required, ["question", "sets", "items"]);
  assert.deepEqual(venn.properties.sets.items.properties.label, { type: "string", maxLength: 40 });
  assert.deepEqual(Object.keys(venn.properties.items.items.properties), ["label", "number", "shape", "in_first", "in_second", "in_third", "asked"]);
  const table = createParameters(api.buildLessonPlanBootstrapJsonSchema(1, [TW]));
  assert.deepEqual(table.required, ["question", "rows", "columns", "join"]);
  assert.deepEqual(table.properties.join, { enum: ["and", "or"] });
  assert.deepEqual(Object.keys(table.properties.rows.items.properties), ["label", "first", "second", "third", "total", "event", "given"]);
  assert.deepEqual(Object.keys(table.properties.columns.items.properties), ["label", "total", "event", "given"]);
});

test("Jev's lines are OLL's own, after every earlier line, no longer than 200 characters and with no digit", async () => {
  const trialLines = JSON.parse(await readFile(new URL("../eval/jev-component-lines-trial.json", import.meta.url), "utf8"));
  const production = JSON.parse(await readFile(new URL("../eval/jev-component-lines.json", import.meta.url), "utf8"));
  for (const component of NEW) {
    assert.equal(trialLines[featureOf(component)], MATH_COMPONENT_LINES[featureOf(component)], component);
    assert.ok(trialLines[featureOf(component)].length <= 200, component);
    assert.doesNotMatch(trialLines[featureOf(component)], /\d/u, component);
    assert.equal(featureOf(component) in production, false, component);
  }
  assert.deepEqual(Object.keys(trialLines).slice(-4), NEW.map(featureOf));
  assert.deepEqual([...ROUTE_B_JEV_LINES], Object.keys(trialLines));
});

test("every free-table row and generated combination reaches a compiled lesson; only empty required content is refused, by name, and asked once more", () => {
  const refused = [...REFUSED.keys()];
  console.log(JSON.stringify({ rows: SINGLE.length, refused: REFUSED.size, names: refused }));
  // The refusals: empty required content, chance's compare with no rows of device 2 (decision 0043 §6), and a new
  // probability or given card with no event marked (§20, owner 2026-12-14), each by name.
  assert.deepEqual(refused, ["chance:question_compare", "sample_space:named:nothing_marked", "two_way:question_probability", "two_way:question_given", "two_way:named:nothing_marked"]);
  for (const name of refused.slice(1)) assert.match(REFUSED.get(name), /carries event: true.*when the card is created.*reveal: false/u, name);
  for (const { name, component } of SINGLE) {
    const row = TABLE[name];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    if (REFUSED.has(name)) {
      assert.equal(row.rejected.length, 1, name);
      assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], name);
      continue;
    }
    assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    assert.equal(row.writes.length > 0, true, name);
    const card = callComponent(row.writes.at(-1));
    assert.equal(card.component, `${definitionOf(component).id}@1`, name);
    assert.ok(componentCardFacts(card).length > 0, `${name}: facts`);
  }
  // The free table's named rows draw, but compare with no second device (the BA05 class) and nothing marked (§20).
  for (const component of NEW) for (const name of Object.keys(NAMED[component])) if (name !== "nothing_marked") assert.equal(REFUSED.has(`${featureOf(component)}:named:${name}`), false, `${featureOf(component)}:named:${name}: ${REFUSED.get(`${featureOf(component)}:named:${name}`)}`);
  // join left out where it decides nothing (count, missing, one marked stage or side, a number rule): no extra call.
  for (const { name, component, args } of SINGLE) {
    if ((component !== SS && component !== TW) || REFUSED.has(name) || args.join !== undefined) continue;
    assert.equal(TABLE[name].calls.includes("visual_parameters"), false, `${name}: no parameters request`);
  }
});

test("beside a bar chart, in a later section, and three together: no rejection, the cards as written", () => {
  for (const component of NEW) {
    for (const name of [`keyed_schema:${featureOf(component)}`, `later:${featureOf(component)}`]) {
      const row = TABLE[name];
      assert.ok(!row.error, `${name}: ${row.error?.message}`);
      assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    }
  }
  for (const name of ["mixed:chance+sample_space+two_way", "mixed:venn+two_way+chance"]) {
    const row = TABLE[name];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    assert.deepEqual(row.rejected, [], name);
    assert.ok(api.inlinedSchemaBytes(row.requests[0].schema) <= api.PROVIDER_SCHEMA_BUDGET_BYTES, name);
  }
});

// Owner 2026-12-13 (OLL decision 0043 §8, §17.2): trials, steps and placed are a lesson's sets only. A set of each
// compiles (past the card's count, OLL draws all and records it); a practice target on one is left out, recorded.
test("a lesson's set of trials, steps and placed compiles, past the card's count too; a practice target on one is left out", () => {
  const lesson = (component, args, sets, targets) => ({
    offered: [component],
    replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(component, args))] })] } }],
      section_2: [{ moments: [moment("Watch.", { sets })], component_activities: targets }],
    },
  });
  const target = (parameter, value) => ({ ...set(1, parameter, value), goal: `Move ${parameter}.`, hints: ["Look."] });
  const rows = runScenarios([
    { name: "trials", ...lesson(CH, { question: "trials", device: "coin", outcomes: coin("H") }, [set(1, "trials", 60), set(1, "trials", 500)], [target("trials", 100)]) },
    { name: "steps", ...lesson(SS, { question: "count", first: coin(), second: die() }, [set(1, "steps", 5), set(1, "steps", 5000)], [target("steps", 3)]) },
    { name: "placed", ...lesson(VN, { question: "sort", sets: [{ label: "even", rule: "even" }], items: [1, 2, 3, 4].map((number) => ({ label: String(number), number })) }, [set(1, "placed", 2), set(1, "placed", 50)], [target("placed", 1)]) },
  ]);
  for (const [name, row] of Object.entries(rows)) {
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    assert.deepEqual(row.rejected, [], name);
    assert.equal(row.sets.length, 2, `${name}: both sets kept`);
    const removed = row.adjustments.filter((each) => each.kind === "activity_removed");
    assert.equal(removed.length, 1, name);
    assert.equal(removed[0].reason, "component_target_parameter", name);
    assert.match(removed[0].detail, new RegExp(`'${name}' of .* is a lesson's set only, not a practice target`, "u"), name);
  }
});

test("join left out where it decides the event: section 1 asks for join alone, once; a later section is asked once more; each card then as written", () => {
  for (const component of [SS, TW]) {
    const factsOf = (args) => Object.fromEntries(componentCardFacts(callComponent({ component, args })).map((fact) => [fact.name, fact.text]));
    assert.match(refusal({ component, args: JOIN_OMITTED[component] }), /'join' is required here/u, component);
    const first = TABLE[`join_omitted:${featureOf(component)}`];
    assert.ok(!first.error, `${component}: ${first.error?.message}`);
    assert.deepEqual(first.rejected, [], component);
    assert.deepEqual(first.calls, ["lesson-plan-bootstrap", "visual_parameters", "practice_1"], component);
    { const asked = first.requests[1].prompt; assert.deepEqual((typeof asked === "string" ? JSON.parse(asked) : asked).visual.missing, ["join"], `${component}: asked for join alone`); }
    assert.equal(first.writes.at(-1).args.join, "or", component);
    // The parameters request requires what it asks for: join (its own schema leaves join optional).
    assert.ok(first.requests[1].schema.properties.parameters.required.includes("join"), `${component}: join required in the parameters request`);
    // Only join is taken from the reply: the question it rewrote stays as the create wrote it.
    assert.equal(first.writes.at(-1).args.question, "probability", `${component}: only join taken`);
    // A later section (owner 2026-12-14, 1(B)): join alone, once, in that section's request; the section is not asked again.
    const later = TABLE[`join_omitted_later:${featureOf(component)}`];
    assert.ok(!later.error, `${component}: ${later.error?.message}`);
    assert.deepEqual(later.rejected, [], component);
    assert.deepEqual(later.calls.filter((call) => call !== "practice_2"), ["lesson-plan-bootstrap", "section_2", "visual_parameters"], component);
    const asked = later.requests[2];
    assert.equal(asked.section, 2, component);
    assert.deepEqual(asked.prompt.visual.missing, ["join"], `${component}: asked for join alone`);
    assert.equal(asked.prompt.section.purpose, "Section 2", component);
    assert.ok(asked.schema.properties.parameters.required.includes("join"), component);
    assert.equal(later.writes.at(-1).args.join, "or", component);
    assert.equal(later.writes.at(-1).args.question, "probability", `${component}: only join taken`);
    assert.ok(later.adjustments.some((each) => each.kind === "visual_parameters_requested" && /^section 2, course visual 2 /u.test(each.detail)), component);
    assert.equal(factsOf(later.writes.at(-1).args).event_in_words, component === SS ? "first: H or second: H" : "Piano or Violin", component);
    // Answered without join: one parameters request, then the section asked once more (a repair attempt), as before.
    const unanswered = TABLE[`join_omitted_later_unanswered:${featureOf(component)}`];
    assert.ok(!unanswered.error, `${component}: ${unanswered.error?.message}`);
    assert.deepEqual(unanswered.calls.filter((call) => call !== "practice_2"), ["lesson-plan-bootstrap", "section_2", "visual_parameters", "section_2"], component);
    assert.match(unanswered.rejected.at(-1).message, /join: 'join' is required here/u, component);
    assert.equal(unanswered.writes.at(-1).args.join, "or", component);
    // Never answered: one parameters request per section reply, never more; the attempts are spent and the card goes.
    const never = TABLE[`join_omitted_later_never:${featureOf(component)}`];
    assert.ok(!never.error, `${component}: ${never.error?.message}`);
    // Three attempts with the card, each one parameters request, then section 2 once more without the card (as before).
    assert.deepEqual(never.calls.filter((call) => call !== "practice_2"), ["lesson-plan-bootstrap", "section_2", "visual_parameters", "section_2", "visual_parameters", "section_2", "visual_parameters", "section_2"], component);
    assert.ok(never.adjustments.some((each) => each.kind === "visual_removed" && each.reason === "visual_limits_after_retries"), component);
  }
  assert.equal(TABLE["join_omitted:sample_space"].writes.at(-1).args.join, "or");
  // Only fields OLL requires beyond the schema are asked for alone: a schema field left out costs a section re-ask.
  const schemaField = TABLE["schema_field_omitted_later:two_way"];
  assert.ok(!schemaField.error, schemaField.error?.message);
  assert.deepEqual(schemaField.calls.filter((call) => call !== "practice_2"), ["lesson-plan-bootstrap", "section_2", "section_2"]);
  assert.equal(schemaField.writes.at(-1).args.join, "or");
  // A parameters reply that fails: one request for that create, never two; section 1 asked again.
  const malformed = TABLE["join_omitted_malformed:sample_space"];
  assert.ok(!malformed.error, malformed.error?.message);
  assert.deepEqual(malformed.calls, ["lesson-plan-bootstrap", "visual_parameters", "section_1", "practice_1"]);
  assert.equal(malformed.writes.at(-1).args.join, "or");
  // TW04's shape: rows refused first (join not asked then), section 1 asked again without join: join alone, once.
  const rows = TABLE["join_omitted_after_rows:two_way"];
  assert.ok(!rows.error, rows.error?.message);
  assert.deepEqual(rows.calls, ["lesson-plan-bootstrap", "section_1", "visual_parameters", "practice_1"]);
  assert.match(rows.rejected[0].message, /'rows' has 2 to 3 rows/u);
  assert.equal(rows.writes.at(-1).args.join, "or");
  assert.equal(rows.writes.at(-1).args.rows.length, 2);
});

test("every schema-required parameter of every route B component is told as required in its guide, never as optional", () => {
  for (const capability of api.ROUTE_B_COMPONENTS) {
    const name = api.ROUTE_B_NAMES[capability];
    const schema = createParameters(api.buildLessonPlanBootstrapJsonSchema(1, [capability]));
    // Required in every branch (a field required with one value of a choice says so in its guide, as balance's heavier).
    const required = schema.anyOf ? schema.anyOf[0].required.filter((name) => schema.anyOf.every((branch) => branch.required.includes(name))) : schema.required;
    const guide = api.routeBGuidance(capability);
    const told = Object.fromEntries(guide.replace(/^.*? Parameters: /su, "").split(" | ").map((entry) => [entry.split(":")[0], entry]));
    for (const parameter of new Set(required)) {
      if (!told[parameter]) continue;
      assert.doesNotMatch(told[parameter].replace(/; each: .*$/su, ""), /\[[^\]]*\boptional\b[^\]]*\]$|\[optional[,\]]/u, `${name}: ${parameter}`);
    }
  }
  for (const capability of [SS, TW]) assert.match(api.routeBGuidance(capability), /join: [^|]*\[one of and, or, required\]/u, capability);
});

test("join stays required for every new card: Coach's compile of a saved reply refuses it; only OLL's playback of recorded events reads it as and", () => {
  for (const component of [SS, TW]) {
    // A saved first reply run again (the join_omitted row): its compile is refused, so the parameters request is asked.
    const first = TABLE[`join_omitted:${featureOf(component)}`];
    assert.ok(first.calls.includes("visual_parameters"), `${component}: the saved reply is refused at compile`);
    // The same plan compiled without the repair: refused by name (validate and normalize, before any playback).
    const lesson = { dsl: "octos.lesson", version: "0.1", profile: "authoring", lesson: { mode: "explain", language: "en-US", title: "J", goals: ["L"] },
      steps: [{ key: "s", purpose: "L", beats: [{ key: "b", say: "x", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content: { component, args: JOIN_OMITTED[component] }, place: { relation: "new_region" } }] }] }],
      close: { summary: "d", focus: ["card"] } };
    const host = { lessonId: "recorded", boardId: "b", baseRevision: 0, regionIntent: "new_topic" };
    assert.throws(() => normalizeAuthoringLesson(lesson, host), /'join' is required here/u, `${component}: a new lesson`);
    // Recorded events of the same card drawn with and, join taken out (a lesson recorded before it was required): played back as and.
    const withJoin = structuredClone(lesson);
    withJoin.steps[0].beats[0].actions[0].content.args = { ...JOIN_OMITTED[component], join: "and" };
    const events = JSON.parse(JSON.stringify(normalizeAuthoringLesson(withJoin, host)), (key, value) => (key === "args" && value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([name]) => name !== "join")) : value));
    assert.ok(!JSON.stringify(events).includes('"join":'), component);
    const card = Object.values(reduceCanonicalEvents(events).nodes).find((node) => node.kind === "component");
    assert.equal(card.content.args.join, "and", `${component}: played back as and`);
  }
});

test("the parameters request answered without join again: refused by name, the section asked once more, then the card as written", () => {
  const row = TABLE["join_omitted_twice:sample_space"];
  assert.ok(!row.error, row.error?.message);
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "visual_parameters", "section_1", "practice_1"]);
  assert.equal(row.rejected.length, 1);
  assert.match(row.rejected[0].message, /join: 'join' is required here/u);
  assert.equal(row.writes.at(-1).args.join, "or");
});

test("what OLL requires is read from the model's raw values without throwing; values it cannot read add nothing", () => {
  for (const [component, args] of [
    [SS, { question: "probability", first: "x", second: 5 }],
    [SS, { question: "probability", first: [1, 2], second: [null] }],
    [SS, { question: "probability", replace: "no", first: [{ label: "r", event: true, count: "3" }], second: [null, { event: true }] }],
    [TW, { question: "probability", rows: 5, columns: "x" }],
    [TW, { question: "probability", rows: [null, 3], columns: [{ event: true }] }],
  ]) assert.doesNotThrow(() => api.routeBRequiredParameters(component, args), `${component} ${JSON.stringify(args)}`);
  assert.deepEqual(api.routeBRequiredParameters(SS, JOIN_OMITTED[SS]), ["question", "first", "second", "join"]);
  assert.deepEqual(api.routeBRequiredParameters(TW, JOIN_OMITTED[TW]), ["question", "rows", "columns", "join"]);
  assert.deepEqual(api.routeBRequiredParameters(SS, { ...JOIN_OMITTED[SS], question: "count" }), ["question", "first", "second"]);
});

