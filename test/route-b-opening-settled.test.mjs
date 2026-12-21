// Cleanup after Phase 3 whiteboard fidelity fix 6 (owner decision 2026-12-20, option (a) of the fix report): an opening
// step written at create that OLL opens at another value (its own settle record) is recorded as
// `component_opening_settled`, like a set OLL puts back. Diagnostic only: the lesson is as written, nothing is refused,
// a step left out (OLL's default) is not recorded, and a value OLL's check refuses (below 0) is refused as before.
import assert from "node:assert/strict";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS } from "octos-lesson-language";
import { create, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";
import { providerArgs } from "./route-b-signature-table.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const AM = "math/area_model@1", AT = "math/algebra_tiles@1", SS = "math/sample_space@1", VE = "math/venn@1";
// 47 × 23: four cells. 3x + 2 − x − 5 collected. Two coins' faces by a three-sided spinner: six outcomes. Four numbers sorted.
const CARDS = {
  [AM]: { question: "product", first: [{ coefficient: "40" }, { coefficient: "7" }], second: [{ coefficient: "20" }, { coefficient: "3" }], first_whole: "47", second_whole: "23" },
  [AT]: { question: "collect", first: [{ coefficient: 3, x: 1 }, { coefficient: 2 }, { coefficient: -1, x: 1 }, { coefficient: -5 }] },
  [SS]: { question: "count", first: [{ label: "H" }, { label: "T" }], second: [{ label: "1" }, { label: "2" }, { label: "3" }] },
  [VE]: { question: "sort", sets: [{ label: "even", rule: "even" }, { label: "multiple of 3", rule: "multiple_of", number: 3 }], items: [{ label: "2", number: 2 }, { label: "3", number: 3 }, { label: "6", number: 6 }, { label: "7", number: 7 }] },
};
const opened = (component, opening, sets = []) => ({
  offered: [component], keep_lesson: true,
  replies: {
    bootstrap: [{ outline: outline([{ feature: api.ROUTE_B_NAMES[component] }], 1), first_section: { moments: [
      moment("The card.", { visual_creates: [create(1, providerArgs(definitionOf(component), { ...CARDS[component], ...opening }))] }),
      ...(sets.length ? [moment("Step on.", { sets: sets.map(([parameter, value]) => set(1, parameter, value)) })] : []),
    ] } }],
    section_1: [{ answer_activities: [] }],
  },
});
const STEP = (component) => api.ROUTE_B_OPENING_STEP[component];
// Past the card's last step but within OLL's own range for the parameter (settled), and past that range (refused by
// OLL's check by name, as before: the area model's cells at most 17, the tiles' step at most 4).
const PAST_LAST = { [AM]: 9, [AT]: 4, [SS]: 99, [VE]: 99 };
const PAST_RANGE = { [AM]: 99, [AT]: 99 };
const VALUES = { valid_0: () => 0, valid_1: () => 1, excessive: (component) => PAST_LAST[component], negative: () => -1, past_range: (component) => PAST_RANGE[component] };
const ROWS = runScenarios([
  ...Object.keys(CARDS).flatMap((component) => [
    { name: `${component} omitted`, ...opened(component, {}) },
    ...Object.entries(VALUES).filter(([, value]) => value(component) !== undefined).map(([label, value]) => ({ name: `${component} ${label}`, ...opened(component, { [STEP(component)]: value(component) }) })),
  ]),
  { name: "area last", ...opened(AM, { cells: 4 }) },
  { name: "area nine", ...opened(AM, { cells: 9 }) },
  { name: "area nine then set 4", ...opened(AM, { cells: 9 }, [["cells", 4]]) },
  { name: "area zero then set 9", ...opened(AM, { cells: 0 }, [["cells", 9]]) },
]);
const kinds = (row, kind) => row.adjustments.filter((each) => each.kind === kind);
const created = (row, component) => row.lesson?.steps.flatMap((step) => step.beats.flatMap((beat) => beat.actions)).find((action) => action.do === "write" && action.content?.component === component);

test("C22's kind of card: an area model written with cells 9 (it has 4) opens at 4, recorded with OLL's reason; the lesson keeps what was written", () => {
  const row = ROWS["area nine"];
  assert.ok(!row.error, row.error?.message);
  assert.deepEqual(row.rejected, []);
  assert.deepEqual(kinds(row, "component_opening_settled").map((each) => [each.reason, each.detail]), [[
    "opening_settled",
    "$lessonPlan.sections[0].moments[0].actions[0].content.parameters.cells: math/area_model@1 written with cells = 9 opens at 4 (the rectangle has 4 cells)",
  ]]);
  assert.equal(created(row, AM).content.args.cells, 9);
  for (const name of ["area last", `${AM} valid_0`, `${AM} valid_1`, `${AM} omitted`]) assert.deepEqual(kinds(ROWS[name], "component_opening_settled"), [], name);
});

test("every stepped card: a step past its last is recorded with the step it opens at; a step in range or left out is not; below 0 or past OLL's range is refused as before", () => {
  for (const component of Object.keys(CARDS)) {
    for (const label of ["omitted", "valid_0", "valid_1"]) {
      const row = ROWS[`${component} ${label}`];
      assert.ok(!row.error, `${component} ${label}: ${row.error?.message}`);
      assert.deepEqual(row.adjustments, [], `${component} ${label}`);
    }
    const excessive = ROWS[`${component} excessive`];
    assert.ok(!excessive.error, `${component}: ${excessive.error?.message}`);
    assert.deepEqual(excessive.rejected, [], component);
    const records = kinds(excessive, "component_opening_settled");
    assert.equal(records.length, 1, component);
    assert.match(records[0].detail, new RegExp(`\\.${STEP(component)}: ${component} written with ${STEP(component)} = ${PAST_LAST[component]} opens at \\d+ \\(`, "u"), component);
    assert.equal(created(excessive, component).content.args[STEP(component)], PAST_LAST[component], component);
    // Below 0: OLL's own check refuses the create by name, as before this change; nothing is recorded as opened.
    const negative = ROWS[`${component} negative`];
    assert.match(negative.rejected.map((each) => each.message).join(" "), new RegExp(`'${STEP(component)}' is at least 0`, "u"), component);
    assert.deepEqual(kinds(negative, "component_opening_settled"), [], component);
    const pastRange = ROWS[`${component} past_range`];
    if (pastRange) {
      assert.match(pastRange.rejected.map((each) => each.message).join(" "), new RegExp(`'${STEP(component)}' is at most \\d+`, "u"), component);
      assert.deepEqual(kinds(pastRange, "component_opening_settled"), [], component);
    }
  }
});

test("a set's records are unchanged beside an opening record: the set of 4 after cells 9 draws as before; a set of 9 is put back", () => {
  assert.deepEqual(ROWS["area nine then set 4"].adjustments.map((each) => each.kind), ["component_opening_settled", "component_set_no_change"]);
  const putBack = ROWS["area zero then set 9"];
  assert.deepEqual(putBack.adjustments.map((each) => each.kind), ["component_set_settled"]);
  assert.match(putBack.adjustments[0].detail, /cells = 9 on the card of section 1, item 1 is drawn as \{"cells":4\} \(the rectangle has 4 cells\)/u);
});
