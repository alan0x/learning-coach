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

/** The sets' item schema in a request's schema. */
function setItem(schema) {
  let found;
  const visit = (node) => {
    if (!node || typeof node !== "object" || found) return;
    if (node.sets?.items?.properties?.parameter) { found = node.sets.items; return; }
    for (const value of Object.values(node)) visit(value);
  };
  visit(schema);
  return found;
}

/** OLL's controls of a card on rows r1 to each list's limit. */
function controls(component) {
  const definition = definitionOf(component);
  const rows = Object.fromEntries(definition.signature.filter((parameter) => parameter.type === "rows")
    .map((parameter) => [parameter.name, Array.from({ length: parameter.allowed.max_rows }, (_unused, index) => ({ name: `r${index + 1}` }))]));
  return adjustableAddresses(definition, rows).map(({ path }) => path);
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
  const ajv = new Ajv({ strict: false });
  const valid = ajv.compile({ type: "object", properties: { course_visual: item.properties.course_visual, parameter: item.properties.parameter, on: { type: "boolean" }, choice: { type: "string" } }, required: item.required });
  assert.equal(valid({ course_visual: 1, parameter: "show", choice: "order" }), true);
  assert.equal(valid({ course_visual: 1, parameter: "zoom", on: true }), false);
  assert.equal(valid({ course_visual: 1, parameter: "reveal", on: true }), true);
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
