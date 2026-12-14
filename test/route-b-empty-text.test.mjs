// An optional text written empty, or as spaces only, through the real generation path (owner 2026-12-12, after the
// 2B-7a schema probe; OLL decision 0042 §18): for every route B component with an optional text, top-level or in a row,
// a reply that writes it empty compiles with no rejection, no call more than its twin that leaves it out, and the same
// card and facts. Each component's call is the first argument combination of its signature OLL draws (the one source).
import assert from "node:assert/strict";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, callComponent, componentCardFacts } from "octos-lesson-language";
import { create, keyed, moment, outline, runScenarios, BAR, SOLUTION, barArgs, solutionArgs } from "./route-b-scenarios.mjs";
import { combinations, providerArgs } from "./route-b-signature-table.mjs";

const api = await import("../lesson-plan.js");
const PRACTICE = { answer_activities: [] };
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const featureOf = (component) => api.ROUTE_B_NAMES[component];
// A text its set requires (the balance's compare_named things, OLL decision 0042 §20) is required there and refused
// elsewhere: not an optional text.
const optionalText = (parameter) => parameter.type === "text" && !parameter.required && !parameter.required_when && !parameter.program;
const draws = (component, args) => { try { callComponent({ component, args }); return true; } catch { return false; } };

/** A call that writes the field (top-level `name`, or `list.field` in the first row), and its twin without it. */
function pair(definition, component, path) {
  const [list, field] = path.split(".");
  let generated = [];
  try { generated = Object.values(combinations(definition, { base: (set) => BASE[component]?.(set) ?? {} })); } catch { generated = []; }
  for (const args of [...(EXTRA[component] ?? []), ...generated]) {
    if (!draws(component, args)) continue;
    if (!field) {
      const parameter = definition.signature.find((each) => each.name === list);
      const { [list]: _given, ...without } = args;
      if (parameter.required_when && !(parameter.required_when.parameter in without && draws(component, { ...without, [list]: "x" }))) continue;
      return { without, empty: (blank) => ({ ...without, [list]: blank }) };
    }
    if (!Array.isArray(args[list]) || !args[list].length) continue;
    const rows = args[list].map((row, index) => { if (index) return row; const { [field]: _dropped, ...rest } = row; return rest; });
    const without = { ...args, [list]: rows };
    if (!draws(component, without)) continue;
    return { without, empty: (blank) => ({ ...args, [list]: rows.map((row, index) => (index ? row : { ...row, [field]: blank })) }) };
  }
  return undefined;
}

/** Bases where a mid value would not draw (the family tables' own, written small). */
const BASE = {};
/** Whole calls tried first, for a component whose generated combinations cannot be built from mid values. */
const EXTRA = {
  "math/number_line_steps@1": [{ unknown: "end", start: "8", moves: [{ by: "5", label: "five" }] }],
  "math/number_line_points@1": [{ values: [{ value: "2", label: "Ana" }, { value: "5" }] }],
  "math/number_line_names@1": [{ values: [{ value: "3/4", label: "c" }] }],
  "math/time_line@1": [{ unknown: "end", start: "2:45", duration: "35 min" }],
  "math/coins@1": [{ question: "total", currency: "USD", coins: [{ value: 25, count: 3 }] }],
  "math/area_model@1": [{ question: "product", first: [{ coefficient: "40" }, { coefficient: "7" }], second: [{ coefficient: "20" }, { coefficient: "3" }] }],
  "math/algebra_tiles@1": [{ question: "collect", first: [{ coefficient: 3, x: 1 }, { coefficient: 2 }] }],
  // Probability and sets (OLL decision 0043): a device, two stages, two sets, a table.
  "math/chance@1": [{ question: "probability", device: "coin", outcomes: [{ label: "H", event: true }, { label: "T", event: false }], title: "A coin" }],
  "math/sample_space@1": [{ question: "count", first: [{ label: "H" }, { label: "T" }], second: [{ label: "H" }, { label: "T" }], title: "Two coins" }],
  "math/venn@1": [{ question: "sort", sets: [{ label: "Even", rule: "even" }], items: [{ label: "2", number: 2 }, { label: "3", number: 3 }], title: "Even numbers" }],
  "math/two_way@1": [{ question: "missing", rows: [{ label: "A", first: 1, second: 2 }, { label: "B", first: 3, second: 4 }], columns: [{ label: "x" }, { label: "y" }], title: "A table" }],
};

const CASES = [];
for (const component of api.ROUTE_B_COMPONENTS) {
  const definition = definitionOf(component);
  const paths = [
    ...definition.signature.filter(optionalText).map((parameter) => parameter.name),
    ...definition.signature.filter((parameter) => parameter.type === "rows" && !parameter.program)
      .flatMap((parameter) => parameter.rows.fields.filter(optionalText).map((field) => `${parameter.name}.${field.name}`)),
  ];
  for (const path of paths) {
    const found = pair(definition, component, path);
    CASES.push({ component, path, found });
  }
}

const single = (component, args) => ({
  offered: [component],
  replies: { bootstrap: [{ outline: outline([{ feature: featureOf(component) }], 1), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, providerArgs(definitionOf(component), args))] })] } }], section_1: [PRACTICE] },
});
// Beside the bar chart (the bar chart itself beside the number line solution): the keyed create of a first section
// that offers two components.
const besideBar = (component, args) => {
  const [partner, partnerArgs] = component === BAR ? [SOLUTION, solutionArgs()] : [BAR, barArgs()];
  return {
    offered: [partner, component],
    replies: { bootstrap: [{ outline: outline([{ feature: featureOf(partner) }, { feature: featureOf(component), relation: "supporting", related: 1 }], 1),
      first_section: { moments: [moment("Two pictures.", { visual_creates: [keyed(1, featureOf(partner), partnerArgs), keyed(2, featureOf(component), providerArgs(definitionOf(component), args))] })] } }], section_1: [PRACTICE] },
  };
};

// Created in a later section, beside a card drawn first (course_visual_creates: the section request's own schema).
const later = (component, args) => {
  const [partner, partnerArgs] = component === BAR ? [SOLUTION, solutionArgs()] : [BAR, barArgs()];
  return {
    offered: [partner, component],
    replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(partner) }, { feature: featureOf(component), create: 2, relation: "supporting", related: 1 }]),
        first_section: { moments: [moment("The first picture.", { visual_creates: [keyed(1, featureOf(partner), partnerArgs)] })] } }],
      section_2: [{ moments: [moment("The second.")], course_visual_creates: { visual_2: { moment: 1, content: { parameters: providerArgs(definitionOf(component), args) } } } }],
    },
  };
};

// Spaces past the text's declared length (owner 2026-12-12): refused by name, and the section asked once more draws
// the card without the text.
const limitOf = (component, path) => {
  const [list, field] = path.split(".");
  const parameter = definitionOf(component).signature.find((each) => each.name === list);
  return (field ? parameter.rows.fields.find((each) => each.name === field) : parameter).allowed?.max_length;
};
const tooLong = (component, found, blank) => ({
  offered: [component],
  replies: {
    ...single(component, found.empty(blank)).replies,
    section_1: [{ moments: [moment("Again.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: providerArgs(definitionOf(component), found.without) } } } }, PRACTICE],
  },
});

const TABLE = runScenarios(CASES.filter((each) => each.found).flatMap(({ component, path, found }) => [
  { name: `${component} ${path} too long`, ...tooLong(component, found, " ".repeat(limitOf(component, path) + 1)) },
  { name: `${component} ${path} without`, ...single(component, found.without) },
  { name: `${component} ${path} empty`, ...single(component, found.empty("")) },
  { name: `${component} ${path} spaces`, ...single(component, found.empty("  ")) },
  { name: `${component} ${path} keyed without`, ...besideBar(component, found.without) },
  { name: `${component} ${path} keyed empty`, ...besideBar(component, found.empty("")) },
  { name: `${component} ${path} later without`, ...later(component, found.without) },
  { name: `${component} ${path} later empty`, ...later(component, found.empty("")) },
]));

test("an empty optional text through the generation path: no rejection, no extra call, the card and facts of its twin", () => {
  const missing = CASES.filter((each) => !each.found).map(({ component, path }) => `${component} ${path}`);
  console.log(JSON.stringify({ inputs: CASES.length, components: new Set(CASES.map((each) => each.component)).size, without_a_drawable_call: missing }));
  assert.deepEqual(missing, []);
  const card = (row) => { const { settled: _records, ...rest } = callComponent(row.writes.at(-1)); return rest; };
  const facts = (row) => componentCardFacts(callComponent(row.writes.at(-1)));
  for (const { component, path } of CASES) {
    for (const [empty, twin] of [["empty", "without"], ["spaces", "without"], ["keyed empty", "keyed without"], ["later empty", "later without"]]) {
      const a = TABLE[`${component} ${path} ${empty}`], b = TABLE[`${component} ${path} ${twin}`];
      const at = `${component} ${path} (${empty})`;
      assert.ok(!a.error && !b.error, `${at}: ${a.error?.message ?? b.error?.message}`);
      assert.deepEqual(a.rejected, [], at);
      assert.deepEqual(b.rejected, [], `${at}: its twin`);
      assert.deepEqual(a.calls, b.calls, `${at}: the same calls`);
      assert.equal(a.writes.length, b.writes.length, `${at}: the component kept`);
      assert.deepEqual(card(a), card(b), `${at}: the same card`);
      assert.deepEqual(facts(a), facts(b), `${at}: the same facts`);
      assert.ok((callComponent(a.writes.at(-1)).settled ?? []).some((record) => record.reason === "an empty optional text is read as left out"), `${at}: recorded`);
    }
  }
});

test("spaces past a text's declared length through the generation path: refused by name, asked once more, the card without it", () => {
  for (const { component, path } of CASES) {
    const row = TABLE[`${component} ${path} too long`], twin = TABLE[`${component} ${path} without`];
    const at = `${component} ${path}`;
    assert.ok(!row.error, `${at}: ${row.error?.message}`);
    assert.equal(row.rejected.length, 1, at);
    assert.match(row.rejected[0].message, new RegExp(`at most ${limitOf(component, path)} characters`, "u"), at);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], at);
    assert.deepEqual(row.writes.at(-1), twin.writes.at(-1), at);
  }
});

