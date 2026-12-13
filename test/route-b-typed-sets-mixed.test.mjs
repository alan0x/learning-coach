// An address two offered components type differently (owner 2026-12-12, sets (B): second, size, values.r1.value),
// through the generation path. Each card's own set, in its own field, compiles and changes that card; the same
// address in the other component's field is valid against the request's schema (both branches name it) but not for
// that card, so OLL's check at compile leaves it out with a record and the lesson is kept.
import assert from "node:assert/strict";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, callComponent, planLessonSet } from "octos-lesson-language";
import { moment, outline, runScenarios } from "./route-b-scenarios.mjs";
import { providerArgs } from "./route-b-signature-table.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const featureOf = (component) => api.ROUTE_B_NAMES[component];
const d = (value) => ({ mantissa: Math.round(value * 10), scale: 1 });
const PRACTICE = { answer_activities: [] };
// [address, the number-typed card and its args, the text-typed card and its args, a number, a text]
const PAIRS = [
  ["second", ["math/ten_frame@1", { first: 7, second: 1 }], ["math/scale_reading@1", { question: "change", scale: "thermometer_c", reading: "-5", second: "12" }], 2, "15"],
  ["size", ["math/equal_groups@1", { groups: 3, size: 4 }], ["math/number_line_skips@1", { unknown: "end", size: "3", count: 4, direction: "forward" }], 5, "2"],
  ["values.r1.value", ["shared/dot_plot@1", { values: [{ value: 2 }, { value: 3 }, { value: 3 }], value_label: "Hours" }], ["math/number_line_points@1", { values: [{ value: "2" }, { value: "5" }] }], 4, "3"],
];
const scenario = (name, [numbered, numberedArgs], [texted, textedArgs], sets) => ({
  name, offered: [numbered, texted], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: featureOf(numbered) }, { feature: featureOf(texted), relation: "supporting", related: 1 }], 1),
    first_section: { moments: [
      moment("Two pictures.", { visual_creates: [
        { course_visual: 1, content: { [featureOf(numbered)]: providerArgs(definitionOf(numbered), numberedArgs) } },
        { course_visual: 2, content: { [featureOf(texted)]: providerArgs(definitionOf(texted), textedArgs) } },
      ] }),
      ...sets.map((each, index) => moment(`Change ${index + 1}.`, { sets: [each] })),
    ] },
  }] },
});
const scenarios = PAIRS.flatMap(([path, numbered, texted, number, text]) => [
  scenario(`${path}:own`, numbered, texted, [{ course_visual: 1, parameter: path, number: d(number) }, { course_visual: 2, parameter: path, number_text: text }]),
  scenario(`${path}:crossed`, numbered, texted, [{ course_visual: 1, parameter: path, number_text: text }, { course_visual: 2, parameter: path, number: d(number) }]),
]);
const ROWS = runScenarios(scenarios);

test("each card's own set of a two-type address compiles and changes that card", () => {
  for (const [path, [numbered], [texted]] of PAIRS) {
    const row = ROWS[`${path}:own`];
    assert.ok(!row.error, `${path}: ${row.error?.message}`);
    assert.deepEqual(row.rejected, [], path);
    assert.deepEqual(row.adjustments, [], path);
    assert.deepEqual(row.sets.map(({ target }) => target), [path, path], path);
    for (const [index, component] of [[0, numbered], [1, texted]]) {
      const card = callComponent({ component, args: row.writes[index].args });
      const after = planLessonSet(definitionOf(component), card, path, row.sets[index].value).card;
      assert.notDeepEqual(after.derived, card.derived, `${component} ${path}: the card changes`);
    }
  }
});

// The other card's field: valid against the schema (both branches name the address), read as the program read sets
// before the branches (route-b.ts, routeBWrittenAt): a whole number written as text is read and recorded (owner
// 2026-12-10, (a)); a number for a number written as text is held on the card's unit; anything else is left out with a
// record. OLL checks every value on its card; the lesson is kept.
test("the same address in the other card's field: read as before the typed sets, or left out with a record; the lesson is kept", () => {
  for (const [path] of PAIRS) {
    const row = ROWS[`${path}:crossed`];
    assert.ok(!row.error, `${path}: ${row.error?.message}`);
    assert.equal(row.writes.length, 2, `${path}: both cards kept`);
  }
  for (const path of ["second", "size"]) {
    const row = ROWS[`${path}:crossed`];
    assert.equal(row.sets.length, 2, path);
    assert.deepEqual(row.adjustments.map((each) => each.reason), ["whole_number_as_text"], path);
    assert.deepEqual(row.rejected, [], path);
  }
  const values = ROWS["values.r1.value:crossed"];
  assert.deepEqual(values.sets.map(({ target, value }) => [target, value]), [["values.r1.value", 4]], "the points line's number, held on its unit");
  assert.deepEqual(values.adjustments.map((each) => each.kind), ["component_set_left_out"], "the dot plot's text value left out");
  assert.equal(values.rejected.length, 1);
});
