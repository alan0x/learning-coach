// Practice targets on a component card (Phase 2A; owner 2026-12-06, decision 3 (a) + (i); OLL decision 0032 amendment
// 3). The free table: each request and reply combination runs through the real generation path from stubbed replies (no
// model call). A target becomes a `component_target` task when OLL's own check (`checkComponentTarget`, on the card where
// the task opens: the lesson's last values with the earlier targets on it) takes it; one it does not take is left out
// alone and recorded, with no more call. No row loses the lesson.
import assert from "node:assert/strict";
import test from "node:test";
import { BAR, SOLUTION, barArgs, create, d, moment, outline, runScenarios, set, solutionArgs } from "./route-b-scenarios.mjs";

const PRACTICE = { answer_activities: [] };
const drawn = { moments: [moment("Here are the votes.", { visual_creates: [create(1, barArgs())] })] };
const target = (position, parameter, value, extra = {}) => ({
  ...set(position, parameter, value), goal: `Make ${parameter} show ${String(value)}.`, hints: ["Look at the chart."], ...extra,
});
// A two-section bar chart lesson whose section 2 writes the targets (and, optionally, sets).
const barPractice = (targets, sets = [], first = drawn) => ({
  offered: [BAR],
  replies: { bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: first }],
    section_2: [{ moments: [moment("After class, try it.", { sets })], component_activities: targets }] },
});

const TABLE = runScenarios([
  { name: "two_targets", keep_requests: true, ...barPractice([target(1, "rows.r2.value", 4), target(1, "show_mean", true)]) },
  // The chart's axis runs 0 to 6 for these votes: a bar past it is out of the learner's reach.
  { name: "past_the_axis", ...barPractice([target(1, "rows.r1.value", 8)]) },
  { name: "past_any_value", ...barPractice([target(1, "rows.r1.value", 2000000)]) },
  { name: "already_shown", ...barPractice([target(1, "rows.r2.value", 5)]) },
  { name: "off_the_steps", ...barPractice([target(1, "rows.r1.value", 2.5)]) },
  { name: "wrong_field", ...barPractice([{ course_visual: 1, parameter: "show_mean", number: d(1), goal: "Show the mean.", hints: ["The line."] }]) },
  { name: "fixed_parameter", ...barPractice([{ course_visual: 1, parameter: "value_label", choice: "Kg", goal: "Rename it.", hints: ["The axis."] }]) },
  { name: "row_past_last", ...barPractice([target(1, "rows.r9.value", 4)]) },
  // The second opens from the first's target: the same target again is already shown; another one is taken.
  { name: "same_twice", ...barPractice([target(1, "rows.r2.value", 4), target(1, "rows.r2.value", 4), target(1, "rows.r2.value", 1)]) },
  // The lesson's own later set is where the task opens: a target the lesson then shows is already shown.
  { name: "lesson_sets_it", ...barPractice([target(1, "shown", 2)], [set(1, "shown", 2)]) },
  { name: "card_not_drawn", ...barPractice([target(2, "shown", 1)]) },
  { name: "words_missing", ...barPractice([target(1, "rows.r2.value", 4, { hints: [] })]) },
  // A one-section lesson on the solution line: its practice request names the card as the lesson leaves it and what the
  // learner can set; a choice and a number on its steps.
  { name: "one_section_solution", keep_requests: true, offered: [SOLUTION], replies: {
    bootstrap: [{ outline: outline([{ feature: "number_line_solution" }], 1), first_section: {
      moments: [moment("The solution set.", { visual_creates: [create(1, solutionArgs())] })],
    } }], section_1: [{ answer_activities: [], component_activities: [target(1, "relation", "a<=x<=b"), target(1, "a", 2), target(1, "a", 40)] }] } },
  // A target in the first request (written with the card it draws) is not offered there: left out, recorded.
  { name: "first_request_target", offered: [SOLUTION], replies: {
    bootstrap: [{ outline: outline([{ feature: "number_line_solution" }], 1), first_section: {
      moments: [moment("The solution set.", { visual_creates: [create(1, solutionArgs())] })],
      component_activities: [target(1, "a", 2)],
    } }], section_1: [PRACTICE] } },
  { name: "no_parameter", ...barPractice([{ course_visual: 1, number: d(4), goal: "Make it 4.", hints: ["The bar."] }]) },
  // A target in section 2 that section 3's own set then shows: where the task opens (the lesson's last values) it is
  // already shown, so it is left out at the whole lesson's compile.
  { name: "later_section_sets_it", offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }], 3), first_section: drawn }],
    section_2: [{ moments: [moment("After class, try it.")], component_activities: [target(1, "rows.r2.value", 4)] }],
    section_3: [{ moments: [moment("Watch.", { sets: [set(1, "rows.r2.value", 4)] })] }],
  } },
  // A lesson not of the route B protocol: the field is unknown.
  { name: "legacy_lesson", offered: [], replies: {
    bootstrap: [{ outline: { ...outline([], 1), course_visuals: undefined, sections: [{ purpose: "S1", reusable_items: [{ kind: "board_item", board_kind: "note" }] }] },
      first_section: { moments: [moment("A", { note_creates: [{ reusable_item: 1, content: { title: "Note", items: ["x"] } }] })], component_activities: [] } }],
    section_1: [{ moments: [moment("A")], reusable_board_creates: { item_1: { moment: 1, content: { title: "Note", items: ["x"] } } } }, { answer_activities: [] }] } },
]);

const targets = (row) => row.tasks.map(({ completion }) => [completion.parameter, completion.value]);
const leftOut = (row) => row.adjustments.filter((each) => each.kind === "activity_removed" || each.kind === "card_practice_removed");

test("a practice target becomes a component_target task on the card's node, with its one parameter_change", () => {
  const row = TABLE.two_targets;
  assert.deepEqual(targets(row), [["rows.r2.value", 4], ["show_mean", true]]);
  for (const task of row.tasks) {
    assert.equal(task.completion.kind, "component_target");
    assert.deepEqual(task.allowed_operations, [{ kind: "parameter_change", node: task.completion.node, parameter: task.completion.parameter }]);
    assert.ok(task.hints.length > 0 && task.prompt.length > 0);
  }
  assert.deepEqual(leftOut(row), []);
  assert.deepEqual(row.rejected, []);
  // Only the route B section request offers the field; the value fields are the sets' own.
  const [bootstrap, later] = row.requests;
  const item = later.schema.properties.component_activities.items;
  assert.deepEqual(item.properties.course_visual.enum, [1]);
  assert.deepEqual(Object.keys(item.properties).filter((key) => ["parameter", "number", "on", "choice"].includes(key)), ["parameter", "number", "on", "choice"]);
  assert.equal(bootstrap.schema.properties.first_section.properties.component_activities, undefined);
  assert.match(later.system, /component_activities/u);
});

test("a target the card would not take where the task opens is left out alone, recorded by OLL's code, with no more call", () => {
  const expected = {
    already_shown: "component_target_already", past_the_axis: "component_target_range", past_any_value: "component_target_type", off_the_steps: "component_target_step",
    wrong_field: "component_target_value", fixed_parameter: "component_target_parameter", row_past_last: "component_target_parameter",
    lesson_sets_it: "component_target_already",
  };
  for (const [name, reason] of Object.entries(expected)) {
    const row = TABLE[name];
    assert.equal(row.sections, 2, name);
    assert.deepEqual(row.tasks, [], name);
    assert.deepEqual(leftOut(row).map((each) => each.reason), [reason], name);
    assert.equal(row.calls.filter((call) => call === "section_2").length, 1, `${name}: no repair request`);
  }
  assert.deepEqual(targets(TABLE.same_twice), [["rows.r2.value", 4], ["rows.r2.value", 1]]);
  assert.deepEqual(leftOut(TABLE.same_twice).map((each) => each.reason), ["component_target_already"]);
});

test("a target on no component card, or with words the plan cannot take, is left out at lowering, recorded", () => {
  assert.deepEqual(leftOut(TABLE.card_not_drawn).map((each) => each.reason), ["component_practice_left_out"]);
  assert.deepEqual(leftOut(TABLE.words_missing).map((each) => each.reason), ["words_malformed"]);
  for (const name of ["card_not_drawn", "words_missing"]) assert.deepEqual(TABLE[name].tasks, [], name);
});

test("a one-section lesson: the practice request states the card as the lesson leaves it and what the learner can set", () => {
  const row = TABLE.one_section_solution;
  assert.deepEqual(targets(row), [["relation", "a<=x<=b"], ["a", 2]]);
  assert.deepEqual(leftOut(row).map((each) => each.reason), ["component_target_range"]);
  const practice = row.requests.find((request) => request.label === "lesson-plan-section" && request.prompt.component_cards);
  const [card] = practice.prompt.component_cards;
  assert.equal(card.course_visual, 1);
  assert.equal(card.component, "number_line_solution");
  assert.deepEqual(card.now, { relation: "a<x<b", a: 1, b: 5 });
  assert.deepEqual(card.learner_range.a, { from: -1, to: 7, step: 1 });
  assert.ok(card.learner_range.relation.choices.includes("a<=x<=b"));
  assert.deepEqual(practice.schema.properties.component_activities.items.properties.course_visual.enum, [1]);
  // The first request offers no practice target: the card is drawn in the same reply.
  const bootstrap = row.requests[0];
  assert.equal(bootstrap.schema.properties.first_section.properties.component_activities, undefined);
  assert.doesNotMatch(bootstrap.system, /component_activities/u);
  assert.deepEqual(TABLE.first_request_target.tasks, []);
});

test("a later section is told what the learner can set each of the card's parameters to now", () => {
  const later = TABLE.two_targets.requests[1];
  const visual = later.prompt.visuals_for_section[0];
  assert.deepEqual(visual.learner_range["rows.r2.value"], { from: 0, to: 6, step: 1 });
  assert.deepEqual(visual.learner_range.shown, { from: 0, to: 3, step: 1 });
  assert.equal(visual.learner_range.show_mean, undefined, "a switch is on or off");
});

test("a target with no parameter, one that a later section's set shows, and the field in a legacy lesson", () => {
  assert.deepEqual(leftOut(TABLE.no_parameter).map((each) => each.reason), ["component_practice_left_out"]);
  const later = TABLE.later_section_sets_it;
  assert.equal(later.sections, 3);
  assert.deepEqual(later.tasks, []);
  assert.ok(leftOut(later).some((each) => each.reason === "component_target_already"), JSON.stringify(leftOut(later)));
  assert.ok(TABLE.legacy_lesson.rejected.some((each) => each.code === "LESSON_PLAN_UNKNOWN_FIELD" && /component_activities/u.test(each.path)), JSON.stringify(TABLE.legacy_lesson.rejected));
});

test("no row of the practice table loses the lesson", () => {
  for (const [name, row] of Object.entries(TABLE)) assert.equal(row.error, undefined, `${name}: ${JSON.stringify(row.error)}`);
});
