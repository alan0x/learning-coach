// Two target fixes symmetric to the answer fixes (owner review of #266, 2026-12-15), each reproduced:
// 1. A target on a card an earlier left-out task would have moved: 1/2, 1/3, 1/2 again (left out; it would have moved the
//    card back), then a target split 3 used to open on 1/3. Now it is left out (component_target_after_dropped).
// 2. A target's identity is the card state it opens on: target split 2 (no opening), an ask that reopens the card on 1/3,
//    then target split 2 (no opening) again used to be read as the first (duplicate_task), and the ask after it was left
//    out too. Now both targets and the ask are kept. Reopened on the first target's own start, it is the same task: one.
//    (Before, that one was kept: its written opening differed from the first's.)
// 3. One rule at the other drop sites (owner 2026-12-15): only on a card that holds answers back, and only if the task's
//    opening and target together would have moved the card's numbers. Target-only cards keep their old behaviour (their
//    own tests, unchanged).
// Free: stubbed replies through the real generation path, on both paths; each answer read back by OLL's normalization.
import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAuthoringLesson } from "octos-lesson-language";
import { BAR, barArgs, create, d, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";

const PARTS = { component: "math/fraction_parts@1", feature: "fraction_parts", args: { numerator: 3, denominator: 4 } };
const later = (list) => ({ offered: [PARTS.component], keep_lesson: true, replies: {
  bootstrap: [{ outline: outline([{ feature: PARTS.feature }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, PARTS.args)] })] } }],
  section_2: [{ moments: [moment("After class, try it.")], component_activities: list, answer_activities: [] }] } });
const practice = (list) => ({ offered: [PARTS.component], keep_lesson: true, replies: {
  bootstrap: [{ outline: outline([{ feature: PARTS.feature }], 1), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, PARTS.args)] })] } }],
  practice_1: [{ component_activities: list, answer_activities: [] }] } });
const n = (parameter, value) => ({ parameter, number: d(value) });
const ask = (fact, opens_with) => ({ course_visual: 1, ask: fact, opens_with, goal: "What is it?" });
const cut = (count, opens_with) => ({ course_visual: 1, parameter: "split", number: d(count), ...(opens_with ? { opens_with } : {}), goal: `Cut each part into ${count}.` });
const half = [n("numerator", 1), n("denominator", 2)], third = [n("numerator", 1), n("denominator", 3)];

// [name, list, task kinds kept, read-back, recorded]
const ROWS = [
  ["target_after_moving_duplicate", [ask("fraction", half), ask("fraction", third), ask("fraction", half), cut(3)],
    ["component_answer", "component_answer"], ["fraction=1/2", "fraction=1/3"],
    ["activity_removed:component_answer_duplicate", "activity_removed:component_target_after_dropped"]],
  ["target_again_on_another_state", [cut(2), ask("fraction", [...third, n("split", 1)]), cut(2), ask("recut", [])],
    ["component_target", "component_answer", "component_target", "component_answer"], ["fraction=1/3", "recut=2/6"], []],
  // Reopened on the first target's own start (1/3, split 1): the same task where it opens, so one, recorded. Left out,
  // it would have moved the card (split 1 to 2), so the ask after it goes too (item 4).
  ["target_again_on_the_same_state", [cut(2, third), ask("fraction", [...third, n("split", 1)]), cut(2), ask("recut", [])],
    ["component_target", "component_answer"], ["fraction=1/3"], ["activity_removed:duplicate_task", "activity_removed:component_answer_after_dropped"]],
  // A target the card already shows only because its own opening put the card there would have moved it: left out, it
  // marks the card, so the ask after it is not read on the state before (the earlier target's 1/2 cut in 2).
  ["already_by_its_opening", [cut(2, half), cut(3, [...third, n("split", 3)]), ask("recut", [])],
    ["component_target"], [], ["activity_removed:component_target_already", "activity_removed:component_answer_after_dropped"]],
  // A target the card already shows where it stands (no opening) would not have moved it: the card stays unmarked.
  ["already_where_it_stands", [cut(2, half), cut(2), ask("recut", [])],
    ["component_target", "component_answer"], ["recut=2/4"], ["activity_removed:component_target_already"]],
  // One rule at every drop site (owner 2026-12-15): a duplicate target whose opening and target leave the card on the
  // same numbers (1/3 cut in 2, then cut in 2 again opening on split 1) leaves it unmarked, so the recut after it is kept.
  ["duplicate_target_net_unchanged", [cut(2, third), cut(2, [n("split", 1)]), ask("recut", [])],
    ["component_target", "component_answer"], ["recut=2/6"], ["activity_removed:duplicate_task"]],
  // A refused answer whose written opening is where the card already stands (1/3) leaves it there: the target after it is kept.
  ["refused_answer_opening_unchanged", [ask("fraction", third), ask("recut", third), cut(2)],
    ["component_answer", "component_target"], ["fraction=1/3"], ["activity_removed:component_answer_fact"]],
  // One whose opening would have moved the card (1/3 to 1/2) still marks it: the target after it goes, recorded.
  ["refused_answer_opening_moves", [ask("fraction", third), ask("recut", half), cut(2)],
    ["component_answer"], ["fraction=1/3"], ["activity_removed:component_answer_fact", "activity_removed:component_target_after_dropped"]],
];
const TABLE = runScenarios(ROWS.flatMap(([name, list]) => [{ name: `${name}@later`, ...later(list) }, { name: `${name}@practice`, ...practice(list) }]));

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

for (const [name, , kinds, read, recorded] of ROWS) for (const path of ["later", "practice"]) {
  test(`target dedup ${name} (${path === "later" ? "a later section" : "the practice request after a one-section lesson"})`, () => {
    const row = TABLE[`${name}@${path}`];
    assert.equal(row.error, undefined, JSON.stringify(row.error));
    assert.deepEqual(row.final_tasks.map((task) => task.completion.kind), kinds);
    assert.deepEqual(readBack(row), read);
    assert.deepEqual(row.adjustments.map(({ kind, reason }) => `${kind}:${reason}`), recorded, JSON.stringify(row.adjustments));
  });
}

// A target-only card keeps its old behaviour (owner 2026-12-15): its targets keep their written key, so A, B, A on a bar
// chart still drops the third as the first's duplicate, and a target it cannot take drops nothing after it.
test("a target-only card: targets keep their written key and a refused one marks nothing", () => {
  const bar = (p, v) => ({ ...set(1, p, v), goal: `Make ${p} show ${v}.`, hints: ["Look."] });
  const lessonOf = (list) => ({ offered: [BAR], replies: { bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [moment("Votes.", { visual_creates: [create(1, barArgs())] })] } }],
    section_2: [{ moments: [moment("After class, try it.")], component_activities: list }] } });
  const rows = runScenarios([
    { name: "aba", ...lessonOf([bar("rows.r2.value", 4), bar("rows.r2.value", 1), bar("rows.r2.value", 4)]) },
    { name: "refused_then", ...lessonOf([bar("rows.r2.value", 99), bar("rows.r2.value", 1)]) },
  ]);
  assert.deepEqual(rows.aba.final_tasks.map((task) => task.completion.value), [4, 1]);
  assert.deepEqual(rows.aba.adjustments.map((each) => each.reason), ["duplicate_task"]);
  assert.deepEqual(rows.refused_then.final_tasks.map((task) => task.completion.value), [1]);
  assert.deepEqual(rows.refused_then.adjustments.map((each) => each.reason), ["component_target_range"]);
});
