// The balance's lesson sets through the generation path (OLL decision 0042 §20, owner 2026-12-12: the model sets only
// step and reveal). A set of step draws the program's steps; the compiled lesson keeps the sets in order, and what they
// do to the card is OLL's (the card as the board holds it after each set, checked here). The value, the takes and the
// division are never offered a set: one written anyway (a provider that does not hold to the schema) is named as such.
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
  { name: "k2", ...lesson(K2, [["step", 1], ["step", 2]]) },
  { name: "b8", ...lesson(B8, [["step", 1]]) },
  { name: "take", ...lesson(K2, [["taken_units", 2]]) },
  { name: "value", ...lesson(B8, [["value", 8]]) },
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

test("K2 by step: compiled in order, no rejection; the card shows 3(x + 2) = 21, then x + 2 = 7, then x = 5", () => {
  const row = ROWS.k2;
  assert.ok(!row.error, row.error?.message);
  assert.deepEqual(row.rejected, []);
  assert.deepEqual(row.adjustments, []);
  assert.deepEqual(row.sets.map(({ target, value }) => [target, value]), [["step", 1], ["step", 2]]);
  assert.deepEqual(cardsOf(row).map(present), [[[3, 6], [0, 21]], [[1, 2], [0, 7]], [[1, 0], [0, 5]]]);
  assert.deepEqual(cardsOf(row).map((card) => card.derived.step.equation), ["3(x + 2) = 21", "x + 2 = 7", "x = 5"]);
});

test("B8 by step: x − 3 = 5 drawn as written, then step 1 adds 3 to both pans: x = 5 + 3", () => {
  const row = ROWS.b8;
  assert.ok(!row.error, row.error?.message);
  assert.deepEqual(row.rejected, []);
  const [before, after] = cardsOf(row);
  assert.deepEqual(present(before), [[1, 0], [0, 5]]);
  assert.deepEqual(before.derived.pans[0].lifts.map((lift) => [lift.text, lift.present]), [["3", true]]);
  assert.deepEqual(present(after), [[1, 0], [0, 8]]);
});

test("a set of a take or the trial weight is never offered; written anyway, it is named as the learner's or a target's", () => {
  const sets = api.buildLessonPlanBootstrapJsonSchema(1, [BA]);
  const text = JSON.stringify(sets);
  for (const name of ["taken_boxes", "taken_units", "divided"]) assert.equal(text.includes(`"${name}"`), false, name);
  for (const [name, said] of [["take", "the learner's alone"], ["value", "a practice target only"]]) {
    const row = ROWS[name];
    const messages = [row.error?.message ?? "", ...row.rejected.map((each) => each.message)].join(" ");
    assert.match(messages, new RegExp(said.replace("'", "."), "u"), name);
  }
});
