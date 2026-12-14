// A lesson's set names only what the card lets the lesson change after the call (owner 2026-12-09, T5 (a)): the sets'
// `parameter` is a list of addresses, OLL's own controls of each card in play on rows r1 to each list's limit. And a
// number written as text that lands in `choice` is read as that number, recorded (owner 2026-12-09).
import assert from "node:assert/strict";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, adjustableAddresses } from "octos-lesson-language";
import Ajv from "ajv";
import { create, moment, outline, runScenarios } from "./route-b-scenarios.mjs";
import { providerArgs } from "./route-b-signature-table.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const ST = "math/number_line_steps@1", PT = "math/number_line_points@1", HG = "math/hundred_grid@1";
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const featureOf = (component) => api.ROUTE_B_NAMES[component];
const written = (component, args) => providerArgs(definitionOf(component), args);

/** The sets' item schema in a request's schema: one branch per value field (owner 2026-12-12, sets (B)). */
function setSchema(schema) {
  let found;
  const visit = (node) => {
    if (!node || typeof node !== "object" || found) return;
    if (node.sets?.type === "array" && (node.sets.items?.anyOf || node.sets.items?.properties?.parameter)) { found = node.sets.items; return; }
    for (const value of Object.values(node)) visit(value);
  };
  visit(schema);
  return found;
}
const FIELDS = ["number", "on", "choice", "number_text"];
/** Ajv over the sets' item, with the request's $defs (a number is a decimal: mantissa and scale). */
const compileSets = (schema) => new Ajv({ strict: false }).compile({ $defs: schema.$defs, ...setSchema(schema) });
const D = (n) => ({ mantissa: n, scale: 0 });
const branchesOf = (items) => (items ? (items.anyOf ?? [items]) : undefined);
const fieldOf = (branch) => FIELDS.find((field) => branch.properties[field]);
/** The sets' item as before: the union of the branches' addresses, so the address tests read as they did. */
function setItem(schema) {
  const branches = branchesOf(setSchema(schema));
  if (!branches) return undefined;
  return { properties: { course_visual: branches[0].properties.course_visual, parameter: { enum: [...new Set(branches.flatMap((branch) => branch.properties.parameter.enum))] } } };
}
/** The field each address of a card is written in, from OLL's own signature (the parameter's type). */
const KIND = { number: "number", integer: "number", exact: "number_text", boolean: "on", choice: "choice" };
function fieldsOf(component) {
  const definition = definitionOf(component);
  return Object.fromEntries(controls(component).map((path) => {
    const [name, , field] = path.split(".");
    const parameter = definition.signature.find((each) => each.name === name);
    const target = parameter.type === "rows" ? parameter.rows.fields.find((each) => each.name === field) : parameter;
    return [path, KIND[target.type]];
  }));
}

/**
 * OLL's controls of a card a lesson's set may name, on rows r1 to each list's limit: every adjustable address but those
 * OLL keeps from the model (`model`, decision 0042 §20: the balance's value, takes and division).
 */
function controls(component) {
  const definition = definitionOf(component);
  const rows = Object.fromEntries(definition.signature.filter((parameter) => parameter.type === "rows")
    .map((parameter) => [parameter.name, Array.from({ length: parameter.allowed.max_rows }, (_unused, index) => ({ name: `r${index + 1}` }))]));
  // A row's field the learner alone changes (`model` on the field, decision 0043 §8: chance's outcomes.rN.taken) too.
  return adjustableAddresses(definition, rows).map(({ path }) => path).filter((path) => {
    const [name, , field] = path.split(".");
    const parameter = definition.signature.find((each) => each.name === name);
    // `sets` (decision 0043 §8, owner 2026-12-13: chance's trials, sample_space's steps, venn's placed) is a lesson's set.
    const sets = (model) => !model || model === "sets";
    return sets(parameter?.model) && !(field && !sets(parameter?.rows?.fields.find((each) => each.name === field)?.model));
  });
}

test("each route B card alone: the first request's sets name exactly its controls, never a parameter fixed at the call", () => {
  for (const component of api.ROUTE_B_COMPONENTS) {
    const item = setItem(api.buildLessonPlanBootstrapJsonSchema(1, [component]));
    assert.ok(item, component);
    assert.deepEqual([...item.properties.parameter.enum].sort(), controls(component).sort(), component);
    for (const parameter of definitionOf(component).signature) {
      if (parameter.type !== "rows" && parameter.access !== "adjustable") assert.equal(item.properties.parameter.enum.includes(parameter.name), false, `${component} ${parameter.name}`);
    }
  }
  // The points line: its values, reveal and show (the lesson's to switch since owner 2026-12-10, decision 0039 §18),
  // never unit or zoom. The steps line: its moves and `shown`.
  const points = setItem(api.buildLessonPlanBootstrapJsonSchema(1, [PT])).properties.parameter.enum;
  assert.ok(points.includes("values.r1.value") && points.includes("reveal") && points.includes("show"));
  for (const fixed of ["unit", "zoom", "mixed", "title", "values.r1.label"]) assert.equal(points.includes(fixed), false, fixed);
  assert.ok(setItem(api.buildLessonPlanBootstrapJsonSchema(1, [ST])).properties.parameter.enum.includes("shown"));
});

test("several cards offered: the list is their union (a set names a card by its position, which the same reply places)", () => {
  const item = setItem(api.buildLessonPlanBootstrapJsonSchema(1, [ST, PT, HG]));
  assert.deepEqual([...item.properties.parameter.enum].sort(), [...new Set([...controls(ST), ...controls(PT), ...controls(HG)])].sort());
  // T5's reply: its set of show and its set of reveal are both inside (show became the lesson's to switch, 2026-12-10).
  const valid = compileSets(api.buildLessonPlanBootstrapJsonSchema(1, [ST, PT, HG]));
  assert.equal(valid({ course_visual: 1, parameter: "show", choice: "order" }), true);
  assert.equal(valid({ course_visual: 1, parameter: "zoom", on: true }), false);
  assert.equal(valid({ course_visual: 1, parameter: "reveal", on: true }), true);
});

// Owner 2026-12-12, sets (B): each branch names the addresses whose type writes one field and requires that field; no
// other value field can be written beside it. Each card alone: every address is in the branch of its own type.
test("typed sets: each card alone, every address in the branch of its own field, which is required; no other field", () => {
  for (const component of api.ROUTE_B_COMPONENTS) {
    const branches = branchesOf(setSchema(api.buildLessonPlanBootstrapJsonSchema(1, [component])));
    const expected = fieldsOf(component);
    for (const branch of branches) {
      const field = fieldOf(branch);
      assert.deepEqual(branch.required, ["course_visual", "parameter", field], component);
      assert.deepEqual(FIELDS.filter((each) => branch.properties[each]), [field], `${component}: one value field a branch`);
      assert.equal(branch.additionalProperties, false, component);
      for (const path of branch.properties.parameter.enum) assert.equal(expected[path], field, `${component} ${path}`);
    }
    const valid = compileSets(api.buildLessonPlanBootstrapJsonSchema(1, [component]));
    for (const [path, field] of Object.entries(expected)) {
      const value = { number: D(1), on: true, choice: "x", number_text: "1" };
      assert.equal(valid({ course_visual: 1, parameter: path, [field]: value[field] }), true, `${component} ${path} in ${field}`);
      assert.equal(valid({ course_visual: 1, parameter: path }), false, `${component} ${path}: no value`);
      for (const other of FIELDS.filter((each) => each !== field)) {
        assert.equal(valid({ course_visual: 1, parameter: path, [other]: value[other] }), false, `${component} ${path}: not in ${other}`);
        assert.equal(valid({ course_visual: 1, parameter: path, [field]: value[field], [other]: value[other] }), false, `${component} ${path}: not with ${other}`);
      }
    }
  }
  // The balance (OLL decision 0042 §20): a set names step or reveal only; the value, the takes and the division none.
  const balance = compileSets(api.buildLessonPlanBootstrapJsonSchema(1, ["math/balance@1"]));
  assert.equal(balance({ course_visual: 1, parameter: "step", number: { mantissa: 2, scale: 0 } }), true);
  assert.equal(balance({ course_visual: 1, parameter: "reveal", on: false }), true);
  for (const [parameter, field] of [["value", "number"], ["taken_units", "number"], ["taken_boxes", "number"], ["divided", "on"]]) {
    assert.equal(balance({ course_visual: 1, parameter, [field]: field === "on" ? true : { mantissa: 3, scale: 0 } }), false, parameter);
  }
});

// An address two components give different types: in each type's branch when both are offered, so each card's own
// set stays writable (the owner's three: second, size, values.rN.value). Which card takes which stays OLL's check.
test("typed sets: an address of two types across offered cards is in both branches; each card's legitimate set is valid", () => {
  const PAIRS = [
    ["second", ["math/ten_frame@1", "math/compare_bars@1"], "math/scale_reading@1", 2, "1.5"],
    ["size", ["math/equal_groups@1"], "math/number_line_skips@1", 3, "3/4"],
    ["values.r1.value", ["shared/dot_plot@1"], "math/number_line_points@1", 4, "2.5"],
  ];
  for (const [path, numbered, texted, number, text] of PAIRS) {
    for (const first of numbered) {
      const offered = [first, texted];
      const schema = api.buildLessonPlanBootstrapJsonSchema(1, offered);
      const branches = branchesOf(setSchema(schema));
      assert.ok(branches.find((branch) => fieldOf(branch) === "number").properties.parameter.enum.includes(path), `${path} number`);
      assert.ok(branches.find((branch) => fieldOf(branch) === "number_text").properties.parameter.enum.includes(path), `${path} number_text`);
      const valid = compileSets(schema);
      assert.equal(valid({ course_visual: 1, parameter: path, number: D(number) }), true, `${first} ${path}`);
      assert.equal(valid({ course_visual: 2, parameter: path, number_text: text }), true, `${texted} ${path}`);
      assert.equal(valid({ course_visual: 1, parameter: path, number: D(number), number_text: text }), false, `${path}: never both`);
    }
  }
});

test("a later section's sets name the controls of the cards it uses", () => {
  const row = runScenarios([{ name: "later", keep_requests: true, offered: [PT], replies: {
    bootstrap: [{ outline: outline([{ feature: featureOf(PT) }]), first_section: { moments: [moment("A", { visual_creates: [create(1, written(PT, { values: [{ value: "2" }, { value: "5" }] }))] })] } }],
    section_2: [{ moments: [moment("B", { sets: [{ course_visual: 1, parameter: "reveal", on: false }] })] }],
  } }]).later;
  assert.ok(!row.error, row.error?.message);
  const item = setItem(row.requests[1].schema);
  assert.deepEqual([...item.properties.parameter.enum].sort(), controls(PT).sort());
});

test("a number written as text in choice is read as that number and recorded; a choice in choice is not recorded", () => {
  const out = runScenarios([
    { name: "set", offered: [ST], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(ST) }]), first_section: { moments: [moment("A", { visual_creates: [create(1, written(ST, { unknown: "end", start: "8", moves: [{ by: "5" }] }))] })] } }],
      section_2: [{ moments: [moment("B", { sets: [{ course_visual: 1, parameter: "start", choice: "7" }] })] }],
    } },
    { name: "target", offered: [ST], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(ST) }]), first_section: { moments: [moment("A", { visual_creates: [create(1, written(ST, { unknown: "end", start: "8", moves: [{ by: "5" }] }))] })] } }],
      section_2: [{ moments: [moment("B")], component_activities: [{ course_visual: 1, parameter: "start", choice: "6", goal: "Start at 6." }] }],
    } },
  ]);
  assert.ok(!out.set.error, out.set.error?.message);
  assert.deepEqual(out.set.rejected, []);
  assert.deepEqual(out.set.adjustments.filter((each) => each.reason === "number_text_in_choice").length, 1);
  assert.deepEqual(out.set.sets, [{ target: "start", value: "7" }]);
  assert.ok(!out.target.error, out.target.error?.message);
  assert.deepEqual(out.target.adjustments.filter((each) => each.reason === "number_text_in_choice").map((each) => each.kind), ["component_target_converted"]);
  assert.equal(out.target.tasks.length, 1);
  // The hundred grid's unit is a choice: read from choice as always, never recorded (route-b-fraction's lessons check it).
});

test("a whole number written as text (\"2\") for a whole-number parameter is read as that number and recorded; other text is refused as before", () => {
  const steps = written(ST, { unknown: "end", start: "8", moves: [{ by: "5" }, { by: "-2" }], shown: 1 });
  const grid = written(HG, { shaded: 30 });
  const lesson = (name, component, args, later, target) => ({ name, offered: [component], replies: {
    bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("A", { visual_creates: [create(1, args)] })] } }],
    section_2: [{ moments: [moment("B", later ? { sets: [later] } : {})], ...(target ? { component_activities: [{ ...target, goal: "Change it." }] } : {}) }],
  } });
  const out = runScenarios([
    lesson("number", ST, steps, { course_visual: 1, parameter: "shown", number: 2 }),
    lesson("number_text", ST, steps, { course_visual: 1, parameter: "shown", number_text: "2" }),
    lesson("choice", ST, steps, { course_visual: 1, parameter: "shown", choice: " 2 " }),
    lesson("grid_choice", HG, grid, { course_visual: 1, parameter: "shaded", choice: "40" }),
    lesson("not_whole", ST, steps, { course_visual: 1, parameter: "shown", number_text: "2.5" }),
    lesson("target_text", ST, steps, undefined, { course_visual: 1, parameter: "shown", number_text: "2" }),
  ]);
  const record = (row) => row.adjustments.filter((each) => each.reason === "whole_number_as_text");
  assert.deepEqual(out.number.sets, [{ target: "shown", value: 2 }]);
  assert.deepEqual(record(out.number), []);
  for (const name of ["number_text", "choice"]) {
    assert.deepEqual(out[name].rejected, [], name);
    assert.deepEqual(out[name].sets, [{ target: "shown", value: 2 }], name);
    assert.equal(record(out[name]).length, 1, name);
    assert.match(record(out[name])[0].detail, new RegExp(`written as text in ${name}`, "u"), name);
    assert.deepEqual(out[name].adjustments.filter((each) => each.reason === "number_text_in_choice"), [], name);
  }
  assert.deepEqual(out.grid_choice.sets.map(({ target, value }) => [target, value]), [["shaded", 40]]);
  assert.equal(record(out.grid_choice).length, 1);
  // Not a whole number: refused, left out and recorded, as before.
  assert.ok(out.not_whole.rejected.some((each) => /'shown' is a integer: its value is written in number/u.test(each.message)), JSON.stringify(out.not_whole.rejected));
  assert.deepEqual(out.not_whole.sets, []);
  // A practice target: a task, the reading recorded.
  assert.equal(out.target_text.final_tasks.length, 1, JSON.stringify(out.target_text.adjustments));
  assert.deepEqual(out.target_text.adjustments.filter((each) => each.reason === "whole_number_as_text").map((each) => each.kind), ["component_target_converted"]);
});
