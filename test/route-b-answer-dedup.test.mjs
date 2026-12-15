// Two compiler bugs in held-back answers (owner review of #266, 2026-12-15), each reproduced as written:
// 1. A duplicate answer whose opening would have moved the card, left out without marking the card: 1/2, 1/3, 1/2 again
//    (left out), then recut with split 3 compiled as 3/9 (the card still on 1/3), not 3/6. Now the card is marked, so the
//    recut is left out. A duplicate opening where the card already is leaves it unmarked: the recut after it is kept.
// 2. Two target → ask([]) pairs on one card: both asks had no opening, so the generic duplicate check read them as one
//    task and left out the second (left 5 after left 6). Now an answer's identity is the card state it opens on.
// Free: stubbed replies through the real generation path, on both paths; each answer read back by OLL's normalization.
import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAuthoringLesson } from "octos-lesson-language";
import { create, d, moment, outline, runScenarios } from "./route-b-scenarios.mjs";

const CARDS = {
  parts: { component: "math/fraction_parts@1", feature: "fraction_parts", args: { numerator: 3, denominator: 4 } },
  ten: { component: "math/ten_frame@1", feature: "ten_frame", args: { first: 6, show_count: true } },
};
const later = (card, list) => ({ offered: [CARDS[card].component], keep_lesson: true, replies: {
  bootstrap: [{ outline: outline([{ feature: CARDS[card].feature }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, CARDS[card].args)] })] } }],
  section_2: [{ moments: [moment("After class, try it.")], component_activities: list, answer_activities: [] }] } });
const practice = (card, list) => ({ offered: [CARDS[card].component], keep_lesson: true, replies: {
  bootstrap: [{ outline: outline([{ feature: CARDS[card].feature }], 1), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, CARDS[card].args)] })] } }],
  practice_1: [{ component_activities: list, answer_activities: [] }] } });
const n = (parameter, value) => ({ parameter, number: d(value) });
const ask = (fact, opens_with, goal = "What is it?") => ({ course_visual: 1, ask: fact, opens_with, goal });
const half = [n("numerator", 1), n("denominator", 2)], third = [n("numerator", 1), n("denominator", 3)];
const cross = (count) => ({ course_visual: 1, parameter: "crossed", number: d(count), opens_with: [n("first", 8)], goal: `8 counters: cross out ${count}.` });

// [name, card, list, read-back, recorded]
const ROWS = [
  // Bug 1, as written: the duplicate 1/2 would have moved the card from 1/3, so the recut after it is left out.
  ["moving_duplicate", "parts", [ask("fraction", half), ask("fraction", third), ask("fraction", half), ask("recut", [n("split", 3)])],
    ["fraction=1/2", "fraction=1/3"], ["activity_removed:component_answer_duplicate", "activity_removed:component_answer_after_dropped"]],
  // Its contrast: a duplicate opening where the card already is leaves it unmarked; the recut reads 1/2 cut in 3.
  ["standing_duplicate", "parts", [ask("fraction", half), ask("fraction", half), ask("recut", [n("split", 3)])],
    ["fraction=1/2", "recut=3/6"], ["activity_removed:component_answer_duplicate"]],
  // Bug 2, as written: two targets, each followed by an ask with []: two questions on two states, both kept.
  ["two_pairs", "ten", [cross(2), ask("left", [], "How many are left?"), cross(3), ask("left", [], "How many are left?")],
    ["left=6", "left=5"], []],
];
const TABLE = runScenarios(ROWS.flatMap(([name, card, list]) => [{ name: `${name}@later`, ...later(card, list) }, { name: `${name}@practice`, ...practice(card, list) }]));

function readBack(row) {
  const events = normalizeAuthoringLesson(structuredClone(row.lesson), { lessonId: "t", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
  const read = [];
  const walk = (value) => {
    if (!value || typeof value !== "object") return;
    if (value.completion?.kind === "component_answer" && typeof value.completion.answer === "string") read.push(`${value.as}|${value.completion.fact}=${value.completion.answer}`);
    for (const child of Array.isArray(value) ? value : Object.values(value)) walk(child);
  };
  walk(events);
  return [...new Set(read)].map((each) => each.split("|")[1]);
}

for (const [name, , , read, recorded] of ROWS) for (const path of ["later", "practice"]) {
  test(`answer dedup ${name} (${path === "later" ? "a later section" : "the practice request after a one-section lesson"})`, () => {
    const row = TABLE[`${name}@${path}`];
    assert.equal(row.error, undefined, JSON.stringify(row.error));
    assert.deepEqual(readBack(row), read);
    assert.deepEqual(row.adjustments.map(({ kind, reason }) => `${kind}:${reason}`), recorded, JSON.stringify(row.adjustments));
    assert.equal(readBack(row).includes("recut=3/9"), false, "no recut read on a card its words did not assume");
  });
}
