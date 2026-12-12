// The balance's lesson sets through the generation path (owner 2026-12-12, after the step-1 probe's K2 and B8): the
// typed sets let a lesson write divided as a switch and a take as a whole number; the compiled lesson keeps them in
// order, and what they do to the card is OLL's (the card as the board holds it after each set, checked here). A set
// that does nothing is caught by the card, not by its being accepted.
import assert from "node:assert/strict";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, callComponent, planLessonSet } from "octos-lesson-language";
import { create, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";
import { providerArgs } from "./route-b-signature-table.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const BA = "math/balance@1";
const definition = FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === BA);
const written = (args) => providerArgs(definition, args);
const K2 = { question: "solve", left_boxes: 1, left_units: 2, left_groups: 3, right_boxes: 0, right_units: 21, right_groups: 1, letter: "x" };
const B8 = { question: "solve", left_boxes: 1, left_units: -3, left_groups: 1, right_boxes: 0, right_units: 5, right_groups: 1, letter: "x" };
const PRACTICE = { answer_activities: [] };
const lesson = (args, sets) => ({
  offered: [BA],
  replies: {
    bootstrap: [{ outline: outline([{ feature: api.ROUTE_B_NAMES[BA] }], 1), first_section: { moments: [
      moment("Here is the balance.", { visual_creates: [create(1, written(args))] }),
      ...sets.map(([parameter, value], index) => moment(`Step ${index + 1}.`, { sets: [set(1, parameter, value)] })),
    ] } }],
    section_1: [PRACTICE],
  },
});
const ROWS = runScenarios([
  { name: "k2", ...lesson(K2, [["divided", true], ["taken_units", 2]]) },
  { name: "early_take", ...lesson(K2, [["taken_units", 2]]) },
  { name: "b8_value", ...lesson(B8, [["value", 8]]) },
]);
/** Boxes and unit weights on each pan, as the card draws them. */
const present = (card) => card.derived.pans.map((pan) => [pan.boxes.filter((each) => each.present).length, pan.cubes.filter((each) => each.present).length]);
/** The card after each of the lesson's sets, in order (OLL's own lesson set, as the board applies it). */
function cardsOf(row) {
  let card = callComponent({ component: BA, args: row.writes[0].args });
  const cards = [card];
  for (const { target, value } of row.sets) { card = planLessonSet(definition, card, target, value).card; cards.push(card); }
  return cards;
}

test("K2 with the sets written as switch and number: compiled in order, no rejection; the card shows x + 2 = 7, then x = 5", () => {
  const row = ROWS.k2;
  assert.ok(!row.error, row.error?.message);
  assert.deepEqual(row.rejected, []);
  assert.deepEqual(row.adjustments, []);
  assert.deepEqual(row.sets.map(({ target, value }) => [target, value]), [["divided", true], ["taken_units", 2]]);
  assert.deepEqual(cardsOf(row).map(present), [[[3, 6], [0, 21]], [[1, 2], [0, 7]], [[1, 0], [0, 5]]]);
});

test("a take before the groups' division compiles, but the card does not change: the demonstrated step does not happen", () => {
  const row = ROWS.early_take;
  assert.ok(!row.error, row.error?.message);
  const [before, after] = cardsOf(row).map(present);
  assert.deepEqual(after, before);
});

test("B8's value set: the box's trial weight, the pans as they were (x − 3 = 5 is drawn as x = 5 + 3 from the start)", () => {
  const row = ROWS.b8_value;
  assert.ok(!row.error, row.error?.message);
  assert.deepEqual(row.rejected, []);
  const [before, after] = cardsOf(row);
  assert.deepEqual(present(before), [[1, 0], [0, 8]]);
  assert.deepEqual(present(after), present(before));
});
