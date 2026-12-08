// Practice targets on a component card (Phase 2A; owner 2026-12-06, decision 3 (a) + (i); OLL decision 0032 amendment
// 3). The free table: each request and reply combination runs through the real generation path from stubbed replies (no
// model call). A target becomes a `component_target` task when OLL's own check (`checkComponentTarget`, on the card where
// the task opens: the lesson's last values with the earlier targets on it) takes it; one it does not take is left out
// alone and recorded, with no more call. No row loses the lesson.
import assert from "node:assert/strict";
import test from "node:test";
import { BAR, SOLUTION, barArgs, create, d, keyed, moment, outline, runScenarios, set, solutionArgs } from "./route-b-scenarios.mjs";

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

// A two-section lesson whose card is first drawn in section 2, the last: the section reply, then the practice reply.
const lastSectionCard = (practice) => ({
  bootstrap: [{ outline: { ...outline([{ feature: "bar_chart", create: 2 }]), sections: [{ purpose: "S1", reusable_items: [{ kind: "board_item", board_kind: "note" }] }, { purpose: "S2" }] },
    first_section: { moments: [moment("Votes.", { note_creates: [{ reusable_item: 1, content: { title: "Votes", items: ["Apple 3"] } }] })] } }],
  section_2: [{ moments: [moment("Here.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: barArgs() } } } }],
  practice_2: practice,
});
// A five-section lesson: the bar chart drawn in section 1, a solution line first drawn in section 5; sections 2 to 5 write 4 targets each
// on card 1 (rows 3, 5, 2 on an axis to 6), 16 in all, OLL's most; the after-lesson request then targets card 2.
const tasksFull = () => {
  const values = [["rows.r1.value", [0, 1, 2, 4, 5, 6]], ["rows.r2.value", [0, 1, 2, 3, 4, 6]], ["rows.r3.value", [0, 1, 3, 4]]]
    .flatMap(([parameter, list]) => list.map((value) => target(1, parameter, value)));
  const plan = outline([{ feature: "bar_chart" }, { feature: "number_line_solution", create: 5 }], 5);
  return {
    // Both components offered: the bar chart's parameters under its name.
    bootstrap: [{ outline: plan, first_section: { moments: [moment("Here are the votes.", { visual_creates: [keyed(1, "bar_chart", barArgs())] })] } }],
    ...Object.fromEntries([2, 3, 4, 5].map((section) => [`section_${section}`, [{
      moments: [moment(`Part ${section}.`)], component_activities: values.slice((section - 2) * 4, (section - 1) * 4),
      ...(section === 5 ? { course_visual_creates: { visual_2: { moment: 1, content: { parameters: solutionArgs() } } } } : {}),
    }]])),
    practice_5: [{ component_activities: [target(2, "a", 2)] }],
  };
};
const hints = (count) => Array.from({ length: count }, (_unused, index) => `Hint ${index + 1}.`);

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
  { name: "words_missing", ...barPractice([target(1, "rows.r2.value", 4, { goal: "" })]) },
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
      component_activities: [target(1, "a", 2), target(1, "relation", "a<=x<=b")],
    } }], section_1: [PRACTICE] } },
  // A target in a section's reply on the card that reply draws: its request did not state the card (review of #247).
  { name: "same_reply_card", offered: [BAR], replies: {
    bootstrap: [{ outline: { ...outline([{ feature: "bar_chart", create: 2 }]), sections: [{ purpose: "S1", reusable_items: [{ kind: "board_item", board_kind: "note" }] }, { purpose: "S2" }] },
      first_section: { moments: [moment("Votes.", { note_creates: [{ reusable_item: 1, content: { title: "Votes", items: ["Apple 3"] } }] })] } }],
    section_2: [{ moments: [moment("Here.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: barArgs() } } }, component_activities: [target(1, "shown", 2)] },
      { component_activities: [] }],
  } },
  // More than four in a section, a malformed entry, a list that is no list: each lost alone, the section kept.
  { name: "six_targets", ...barPractice([1, 2, 3, 4, 6, 0].map((value) => target(1, "rows.r1.value", value))) },
  { name: "malformed_entry", ...barPractice([null, "shown", target(1, "rows.r2.value", 4)]) },
  { name: "not_a_list", ...barPractice({ course_visual: 1 }) },
  { name: "no_parameter", ...barPractice([{ course_visual: 1, number: d(4), goal: "Make it 4.", hints: ["The bar."] }]) },
  // A target in section 2 that section 3's own set then shows: where the task opens (the lesson's last values) it is
  // already shown, so it is left out at the whole lesson's compile.
  { name: "later_section_sets_it", offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }], 3), first_section: drawn }],
    section_2: [{ moments: [moment("After class, try it.")], component_activities: [target(1, "rows.r2.value", 4)] }],
    section_3: [{ moments: [moment("Watch.", { sets: [set(1, "rows.r2.value", 4)] })] }],
  } },
  { name: "later_section_sets_it_told", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }], 3), first_section: drawn }],
    section_2: [{ moments: [moment("After class, try it.")], component_activities: [target(1, "rows.r2.value", 4)] }],
    section_3: [{ moments: [moment("Watch.")] }],
  } },
  // A card drawn in the lesson's last section (owner, 2026-12-07, A(a)): no section's request offers practice on it, so one
  // practice-only request follows the last section, stating the card as the lesson leaves it.
  { name: "last_section_card", keep_requests: true, offered: [BAR], replies: lastSectionCard([{ component_activities: [target(1, "shown", 2), target(1, "rows.r1.value", 9)] }]) },
  { name: "last_section_card_none", offered: [BAR], replies: lastSectionCard([{ component_activities: [] }]) },
  { name: "last_section_card_fails", offered: [BAR], replies: lastSectionCard([{ raw: "not json" }]) },
  // Nine hints (OLL takes 8): left out at lowering, recorded; the lesson that played stays.
  { name: "last_section_card_hints", offered: [BAR], replies: lastSectionCard([{ component_activities: [target(1, "shown", 2, { hints: hints(9) }), target(1, "shown", 1)] }]) },
  // A target the whole lesson cannot take at compile (past OLL's 16 tasks): left out alone, recorded, the lesson kept.
  // Sections 2 to 5 keep 16 targets on the first card; the card first drawn in section 5 then gets one more.
  { name: "last_section_card_tasks_full", offered: [BAR, SOLUTION], replies: tasksFull() },
  // An invitation that would take the last line past 1200 characters goes alone, recorded; the task stays.
  { name: "invitation_too_long", ...barPractice([target(1, "rows.r2.value", 4, { invitation: "x".repeat(400) }), target(1, "show_mean", true, { invitation: "y".repeat(400) }), target(1, "shown", 2, { invitation: "z".repeat(400) })]) },
  { name: "invitation_cjk", offered: [BAR], replies: { bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: drawn }],
    section_2: [{ moments: [moment("下课后你来试试……")], component_activities: [target(1, "rows.r2.value", 4, { invitation: "把香蕉改成4。" })] }] } },
  // The invitation (owner, 2026-12-07, C(a)): the last section's kept target says it after the section's last narration.
  { name: "invitation_kept", keep_requests: true, ...barPractice([target(1, "rows.r2.value", 4, { invitation: "After class, make bananas 4." }), target(1, "show_mean", true, { invitation: "Then show the mean." })]) },
  { name: "invitation_refused", ...barPractice([target(1, "rows.r1.value", 8, { invitation: "After class, make apples 8." })]) },
  { name: "invitation_none", ...barPractice([]) },
  { name: "invitation_malformed", ...barPractice([target(1, "rows.r2.value", 4, { invitation: "" })]) },
  // An earlier section's request offers no invitation: its targets are settled only with the whole lesson.
  { name: "invitation_earlier_section", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }], 3), first_section: drawn }],
    section_2: [{ moments: [moment("Next.")], component_activities: [target(1, "rows.r2.value", 4, { invitation: "After class, make bananas 4." })] }],
    section_3: [{ moments: [moment("Last.")] }],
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
    // No hints on a card task (owner, 2026-12-08, A: OLL decision 0032 amendment 5); the program marks the control.
    assert.equal(task.hints, undefined);
    assert.equal(task.hint_after_attempts, undefined);
    assert.ok(task.prompt.length > 0);
  }
  assert.deepEqual(leftOut(row), []);
  assert.deepEqual(row.rejected, []);
  // Only the route B section request offers the field; the value fields are the sets' own.
  const [bootstrap, later] = row.requests;
  const item = later.schema.properties.component_activities.items;
  assert.deepEqual(item.properties.course_visual.enum, [1]);
  assert.equal(item.properties.hints, undefined);
  assert.deepEqual(item.required, ["course_visual", "parameter", "goal"]);
  assert.doesNotMatch(later.system, /提示讲数学/u);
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
  assert.deepEqual(leftOut(TABLE.first_request_target).map((each) => each.reason), ["component_practice_left_out", "component_practice_left_out"]);
});

test("a later section is told what the learner can set each of the card's parameters to now", () => {
  const later = TABLE.two_targets.requests[1];
  const visual = later.prompt.visuals_for_section[0];
  assert.deepEqual(visual.learner_range["rows.r2.value"], { from: 0, to: 6, step: 1 });
  assert.deepEqual(visual.learner_range.shown, { from: 0, to: 3, step: 1 });
  assert.equal(visual.learner_range.show_mean, undefined, "a switch is on or off");
});

test("a target on the card its own reply draws, more than four, a malformed entry or list: left out alone, the section kept", () => {
  assert.deepEqual(TABLE.same_reply_card.tasks, []);
  assert.deepEqual(leftOut(TABLE.same_reply_card).map((each) => each.reason), ["component_practice_left_out"]);
  assert.deepEqual(targets(TABLE.six_targets), [["rows.r1.value", 1], ["rows.r1.value", 2], ["rows.r1.value", 3], ["rows.r1.value", 4]]);
  assert.deepEqual(leftOut(TABLE.six_targets).map((each) => each.reason), ["component_practice_left_out", "component_practice_left_out"]);
  assert.deepEqual(targets(TABLE.malformed_entry), [["rows.r2.value", 4]]);
  assert.equal(leftOut(TABLE.malformed_entry).length, 2);
  assert.deepEqual(TABLE.not_a_list.tasks, []);
  for (const name of ["same_reply_card", "six_targets", "malformed_entry", "not_a_list"]) {
    assert.equal(TABLE[name].calls.filter((call) => call === "section_2").length, 1, `${name}: no repair request`);
    assert.equal(TABLE[name].sections, 2, name);
  }
});

test("a playable prefix holds the practice targets back: a task, once delivered, is never taken away (review of #247)", () => {
  for (const [name, row] of Object.entries(TABLE)) {
    if (!row.sections) continue;
    const final = row.tasks.map((task) => task.as);
    for (const prefix of row.prefixes) assert.deepEqual(prefix.tasks.filter((task) => !final.includes(task)), [], `${name}: ${JSON.stringify(row.prefixes.map((each) => each.tasks))}`);
  }
  // Section 2's target is in no prefix before the whole lesson; section 3's set makes it shown, so it is left out once.
  const later = TABLE.later_section_sets_it;
  assert.deepEqual(later.prefixes.map((each) => each.tasks.length), later.prefixes.map(() => 0));
  // Later sections are told the targets left before.
  const told = TABLE.later_section_sets_it_told;
  const record = told.requests.find((request) => request.section === 3).prompt;
  assert.match(JSON.stringify(record), /"parameter":"rows\.r2\.value","target":4/u);
});

test("a target with no parameter, one that a later section's set shows, and the field in a legacy lesson", () => {
  assert.deepEqual(leftOut(TABLE.no_parameter).map((each) => each.reason), ["component_practice_left_out"]);
  const later = TABLE.later_section_sets_it;
  assert.equal(later.sections, 3);
  assert.deepEqual(later.tasks, []);
  assert.ok(leftOut(later).some((each) => each.reason === "component_target_already"), JSON.stringify(leftOut(later)));
  assert.ok(TABLE.legacy_lesson.rejected.some((each) => each.code === "LESSON_PLAN_UNKNOWN_FIELD" && /component_activities/u.test(each.path)), JSON.stringify(TABLE.legacy_lesson.rejected));
});

test("a legacy lesson's outline naming a route B feature is refused as before route B, its repair request byte-identical with =0 (review of #247)", () => {
  const scenario = [{ name: "legacy_names_bar", keep_requests: true, offered: ["function_plot"], attempts: 2,
    replies: { bootstrap: [{ outline: outline([{ feature: "bar_chart" }], 1), first_section: { moments: [moment("x")] } }] } }];
  const on = runScenarios(scenario, {}).legacy_names_bar;
  const off = runScenarios(scenario, { LEARNING_COACH_ROUTE_B: "0" }).legacy_names_bar;
  assert.deepEqual(on.rejected, off.rejected);
  assert.match(on.rejected[0].message, /unsupported visual feature: bar_chart/u);
  assert.equal(JSON.stringify(on.requests), JSON.stringify(off.requests));
});

test("no row of the practice table loses the lesson", () => {
  for (const [name, row] of Object.entries(TABLE)) assert.equal(row.error, undefined, `${name}: ${JSON.stringify(row.error)}`);
});

test("what a learner already has stays: every playable prefix's steps lead the final's, and its tasks are the final's", () => {
  for (const [name, row] of Object.entries(TABLE)) {
    if (!row.final_steps) continue;
    for (const prefix of row.prefixes) {
      assert.deepEqual(prefix.steps, row.final_steps.slice(0, prefix.steps.length), `${name}: prefix of ${prefix.sections} section(s)`);
      for (const task of prefix.task_objects) assert.deepEqual(task, row.final_tasks.find((each) => each.as === task.as), `${name}: task ${task.as}`);
    }
  }
});

test("a card first drawn in the last section gets one practice-only request after it, its targets checked as any (A(a))", () => {
  const row = TABLE.last_section_card;
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_2", "practice_2"]);
  assert.deepEqual(targets(row), [["shown", 2]], JSON.stringify(leftOut(row)));
  assert.deepEqual(leftOut(row).map((each) => each.reason), ["component_target_range"]);
  const practice = row.requests.at(-1);
  assert.equal(practice.section, 2);
  const [card] = practice.prompt.component_cards;
  assert.equal(card.course_visual, 1);
  assert.equal(card.component, "bar_chart");
  assert.ok(card.learner_range["rows.r1.value"]);
  assert.deepEqual(Object.keys(practice.schema.properties), ["component_activities"], "targets only: no typed questions in a longer lesson");
  assert.equal(practice.schema.properties.component_activities.items.properties.invitation, undefined, "no invitation: the section is delivered");
  assert.ok(practice.prompt.lesson.taught.length >= 2, "what every section taught");
  // No target, or a reply that fails: the lesson as it was, the request made once.
  for (const name of ["last_section_card_none", "last_section_card_fails"]) {
    assert.deepEqual(TABLE[name].tasks, [], name);
    assert.equal(TABLE[name].sections, 2, name);
    assert.deepEqual(TABLE[name].calls, ["lesson-plan-bootstrap", "section_2", "practice_2"], name);
    assert.deepEqual(TABLE[name].final_steps, TABLE.last_section_card.final_steps, `${name}: the steps do not change`);
  }
  // A card a later section's request offered gets no extra request.
  assert.deepEqual(TABLE.two_targets.calls, ["lesson-plan-bootstrap", "section_2"]);
  assert.deepEqual(TABLE.later_section_sets_it_told.calls, ["lesson-plan-bootstrap", "section_2", "section_3"]);
});

test("the last section's kept target says its invitation after the section's last narration; a refused one says nothing (C(a))", () => {
  const said = (row) => row.final_steps.at(-1).beats.at(-1).say;
  assert.equal(said(TABLE.invitation_kept), "After class, try it. After class, make bananas 4. Then show the mean.");
  assert.equal(TABLE.invitation_kept.tasks.length, 2);
  // A target OLL refuses leaves the step exactly as the same reply with no practice.
  assert.deepEqual(TABLE.invitation_refused.tasks, []);
  assert.deepEqual(TABLE.invitation_refused.final_steps, TABLE.invitation_none.final_steps);
  // An invitation the plan cannot take goes alone, recorded; the target stays.
  assert.equal(TABLE.invitation_malformed.tasks.length, 1);
  assert.ok(leftOut(TABLE.invitation_malformed).some((each) => each.reason === "invitation_left_out"));
  assert.equal(said(TABLE.invitation_malformed), "After class, try it.");
  // The request: the last section's schema and text name the field; an earlier section's do not.
  const last = TABLE.invitation_kept.requests.find((request) => request.section === 2);
  assert.ok(last.schema.properties.component_activities.items.properties.invitation);
  assert.match(last.system, /invitation/u);
  const earlier = TABLE.invitation_earlier_section.requests.find((request) => request.section === 2);
  assert.equal(earlier.schema.properties.component_activities.items.properties.invitation, undefined);
  assert.doesNotMatch(earlier.system, /invitation/u);
  // An earlier section's target keeps the task and says nothing extra.
  const row = TABLE.invitation_earlier_section;
  assert.equal(row.tasks.length, 1);
  assert.equal(row.final_steps[1].beats.at(-1).say, "Next.");
  assert.match(row.requests.find((request) => request.section === 3).system, /invitation/u);
});

test("a practice fault after the whole lesson loses only the target: no reply, past OLL's 16 tasks (review of #247); nine hints are not read", () => {
  const fails = TABLE.last_section_card_fails;
  assert.deepEqual(fails.tasks, []);
  assert.equal(fails.rejected.length, 1, "the failed reply is recorded");
  // Hints in a reply (written before the owner's A, 2026-12-08) are not read: nine of them lose nothing.
  const nine = TABLE.last_section_card_hints;
  assert.deepEqual(targets(nine), [["shown", 2], ["shown", 1]]);
  assert.ok(nine.tasks.every((task) => task.hints === undefined));
  assert.deepEqual(leftOut(nine).filter((each) => each.reason === "words_malformed"), []);
  const full = TABLE.last_section_card_tasks_full;
  assert.equal(full.error, undefined, JSON.stringify(full.error));
  assert.equal(full.sections, 5);
  assert.equal(full.tasks.length, 16, JSON.stringify(leftOut(full)));
  assert.ok(full.calls.includes("practice_5"));
  assert.ok(leftOut(full).some((each) => each.reason === "component_practice_left_out" && /compile with the whole lesson/u.test(each.detail)), JSON.stringify(leftOut(full)));
  for (const name of ["last_section_card_fails", "last_section_card_hints", "last_section_card_tasks_full"]) {
    assert.equal(TABLE[name].calls.filter((call) => call.startsWith("section_")).length, TABLE[name].sections - 1, `${name}: no repair request`);
  }
});

test("an invitation past the line's 1200 characters goes alone, recorded, the task kept; a CJK line joins with no space", () => {
  const long = TABLE.invitation_too_long;
  assert.equal(long.tasks.length, 3);
  const said = long.final_steps.at(-1).beats.at(-1).say;
  assert.ok(said.length <= 1200, String(said.length));
  assert.equal(long.adjustments.filter((each) => each.kind === "invitation_removed").length, 1);
  assert.equal(TABLE.invitation_cjk.final_steps.at(-1).beats.at(-1).say, "下课后你来试试……把香蕉改成4。");
});
