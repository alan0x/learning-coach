// Held-back answers and practice openings (OLL decision 0044; Track C two pilots, owner 2026-12-14). The free table:
// each request and reply runs through the real generation path from stubbed replies (no model call). A card that holds
// answers back (ten_frame, fraction_parts) gets its own practice branches: a target and an `ask`, each with the question's
// numbers it opens on; OLL reads the answer from the card where the task opens. Every other request is unchanged.
import assert from "node:assert/strict";
import test from "node:test";
import { BAR, barArgs, create, d, moment, outline, runScenarios } from "./route-b-scenarios.mjs";

const TEN = "math/ten_frame@1", PARTS = "math/fraction_parts@1";
/** A two-section lesson: section 1 draws the card, section 2 writes the practice. */
const lesson = (component, feature, args, practice) => ({
  offered: [component],
  keep_requests: true,
  replies: {
    bootstrap: [{ outline: outline([{ feature }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, args)] })] } }],
    section_2: [{ moments: [moment("After class, try it.")], component_activities: practice }],
  },
});
const ten = (practice) => lesson(TEN, "ten_frame", { first: 6, show_count: true }, practice);
const parts = (practice) => lesson(PARTS, "fraction_parts", { numerator: 3, denominator: 4 }, practice);
const ask = (fact, opening, extra = {}) => ({ course_visual: 1, ask: fact, ...(opening ? { opens_with: opening } : {}), goal: "How many?", ...extra });
const crossFour = { course_visual: 1, parameter: "crossed", number: d(4), opens_with: [{ parameter: "first", number: d(9) }], goal: "Cross out 4." };

const TABLE = runScenarios([
  // K2N-08: the frame opens on 9, the learner crosses out 4, then types what is left.
  { name: "k2n08", ...ten([crossFour, ask("left")]) },
  // K2N-20: 10 and 3, cross out 4, what is left.
  { name: "k2n20", ...ten([{ ...crossFour, opens_with: [{ parameter: "first", number: d(10) }, { parameter: "second", number: d(3) }] }, ask("left")]) },
  // FR-05: 12/3 opened, the fraction typed as drawn. FR-06: 1/2, cut into 4, the recut typed.
  { name: "fr05", ...parts([ask("fraction", [{ parameter: "numerator", number: d(12) }, { parameter: "denominator", number: d(3) }])]) },
  { name: "fr06", ...parts([{ course_visual: 1, parameter: "split", number: d(4), opens_with: [{ parameter: "numerator", number: d(1) }, { parameter: "denominator", number: d(2) }], goal: "Cut each part into 4." }, ask("recut")]) },
  // Left out alone, recorded: on the lesson's own last values; a fact with no value there; a fact the card does not hold
  // back; an opening on a parameter fixed at the call; an opening that leaves a value the card cannot show.
  { name: "lesson_values", ...ten([ask("left")]) },
  { name: "no_recut", ...parts([ask("recut", [{ parameter: "numerator", number: d(2) }])]) },
  { name: "not_held_back", ...ten([ask("fraction", [{ parameter: "first", number: d(8) }])]) },
  { name: "fixed_parameter", ...ten([ask("left", [{ parameter: "frame_size", choice: "5" }])]) },
  { name: "past_the_count", ...ten([{ course_visual: 1, parameter: "crossed", number: d(4), goal: "Cross out 4." }, ask("left", [{ parameter: "first", number: d(3) }])]) },
  // A task left out mid-chain on the card: the answer after it would be read where its words did not assume (待定 4).
  // Open item 3 (owner): no "how many more to make ten" where the answer is 0. Left out, recorded; it had an opening,
  // so the next ask on the card goes too.
  { name: "to_ten_whole_ten", ...ten([ask("to_ten", [{ parameter: "first", number: d(10) }]), ask("to_ten", [{ parameter: "first", number: d(13) }])]) },
  // An answer without an opening, left out, leaves the card where it was: the chain after it is kept.
  { name: "unopened_ask_dropped", ...ten([ask("total"), crossFour, ask("left")]) },
  { name: "dropped_mid_chain", ...ten([crossFour, { course_visual: 1, parameter: "crossed", number: d(15), goal: "Cross out 15." }, ask("left")]) },
  // Two targets alike but for their openings are two questions: both kept.
  { name: "same_target_two_openings", ...ten([crossFour, { ...crossFour, opens_with: [{ parameter: "first", number: d(10) }, { parameter: "crossed", number: d(0) }] }]) },
  // A one-section lesson: the practice request after it offers the pilot's branches and the answer line.
  { name: "one_section", offered: [TEN], keep_requests: true, replies: {
    bootstrap: [{ outline: outline([{ feature: "ten_frame" }], 1), first_section: { moments: [moment("Six.", { visual_creates: [create(1, { first: 6, show_count: true })] })] } }],
    section_1: [{ answer_activities: [], component_activities: [crossFour, ask("left")] }] } },
  // A card that holds nothing back: its request is as before.
  { name: "bar_unchanged", offered: [BAR], keep_requests: true, replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [moment("Votes.", { visual_creates: [create(1, barArgs())] })] } }],
    section_2: [{ moments: [moment("After class.")], component_activities: [] }] } },
]);

const kinds = (row) => row.adjustments.map(({ kind, reason }) => `${kind}:${reason}`);

test("K2N-08 and K2N-20: the target opens on the question's numbers, the answer box follows it on the same card", () => {
  for (const [name, opening] of [["k2n08", [{ parameter: "first", value: 9 }]], ["k2n20", [{ parameter: "first", value: 10 }, { parameter: "second", value: 3 }]]]) {
    const row = TABLE[name];
    assert.equal(row.error, undefined, `${name}: ${JSON.stringify(row.error)}`);
    assert.deepEqual(kinds(row), [], `${name}: ${JSON.stringify(row.adjustments)}`);
    const [target, answer] = row.final_tasks;
    assert.equal(target.completion.kind, "component_target");
    assert.deepEqual(target.opens_with, opening, name);
    assert.equal(answer.completion.kind, "component_answer");
    assert.equal(answer.completion.fact, "left");
    assert.equal(answer.anchor, answer.completion.node);
    assert.deepEqual(answer.allowed_operations, [{ kind: "answer_entry" }]);
    assert.equal(answer.hints, undefined, "a held-back answer carries no model hint");
    assert.equal(answer.opens_with, undefined, "it opens where the target left the card");
  }
});

test("FR-05 and FR-06: the fraction card's answers", () => {
  const fr05 = TABLE.fr05;
  assert.deepEqual(kinds(fr05), [], JSON.stringify(fr05.adjustments));
  assert.deepEqual(fr05.final_tasks.map((task) => [task.completion.kind, task.completion.fact]), [["component_answer", "fraction"]]);
  assert.deepEqual(fr05.final_tasks[0].opens_with, [{ parameter: "numerator", value: 12 }, { parameter: "denominator", value: 3 }]);
  const fr06 = TABLE.fr06;
  assert.deepEqual(kinds(fr06), [], JSON.stringify(fr06.adjustments));
  assert.deepEqual(fr06.final_tasks.map((task) => task.completion.kind), ["component_target", "component_answer"]);
});

test("an answer OLL cannot read where the task opens is left out alone, recorded; the lesson stays", () => {
  for (const [name, reason, detail] of [
    ["lesson_values", "component_opening", /lesson's own numbers/],
    ["no_recut", "component_answer_fact", /no value where the task opens/],
    ["not_held_back", "component_answer_fact", /not an answer math\/ten_frame holds back/],
    ["fixed_parameter", "component_opening", /frame_size/],
    ["past_the_count", "component_opening", /leaves 'crossed' at 4/],
  ]) {
    const row = TABLE[name];
    assert.equal(row.error, undefined, `${name}: ${JSON.stringify(row.error)}`);
    assert.equal(row.final_tasks.filter((task) => task.completion.kind === "component_answer").length, 0, name);
    const removed = row.adjustments.filter((adjustment) => adjustment.kind === "activity_removed");
    assert.deepEqual(removed.map((adjustment) => adjustment.reason), [reason], `${name}: ${JSON.stringify(row.adjustments)}`);
    assert.match(removed[0].detail, detail, name);
  }
  // The target before it stays.
  assert.equal(TABLE.past_the_count.final_tasks.filter((task) => task.completion.kind === "component_target").length, 1);
});

test("the request: a pilot card has its own target and ask branches, each with its own opening; the card lists its answers", () => {
  const request = TABLE.k2n08.requests.find((each) => each.label === "lesson-plan-section" && each.section === 2);
  const items = request.schema.properties.component_activities.items;
  assert.equal(items.anyOf.length, 2);
  const [target, answer] = items.anyOf;
  assert.deepEqual(target.properties.course_visual, { enum: [1] });
  assert.deepEqual(answer.properties.ask, { enum: ["left", "to_ten", "total"] });
  assert.deepEqual(answer.required, ["course_visual", "ask", "opens_with", "goal"]);
  // The opening names only this card's own numbers, as sets writes them: one flat branch, no switch, no anyOf inside.
  assert.deepEqual(target.properties.opens_with, answer.properties.opens_with);
  assert.deepEqual(answer.properties.opens_with.items.properties.parameter, { enum: ["first", "second", "crossed"] });
  assert.ok(answer.properties.opens_with.items.properties.number);
  const nested = (node, inside = 0) => (!node || typeof node !== "object" ? inside
    : Math.max(inside, ...Object.entries(node).map(([key, value]) => nested(value, inside + (key === "anyOf" ? 1 : 0)))));
  for (const name of ["k2n08", "fr05", "one_section"]) {
    for (const each of TABLE[name].requests.filter((r) => r.schema)) assert.ok(nested(each.schema) <= 1, `${name} ${each.label}: an anyOf inside an anyOf`);
  }
  // The card's description lists what it can hold back; the prompt says what ask and opens_with are.
  const card = request.prompt.visuals_for_section.find((visual) => visual.course_visual === 1);
  assert.deepEqual(card.answers.map((each) => each.ask), ["left", "to_ten", "total"]);
  assert.match(request.system, /ask（这张卡片 answers 里的一个）/);
  assert.match(request.system, /opens_with 是这道题开始时卡片上的数/);
  const fraction = TABLE.fr05.requests.find((each) => each.label === "lesson-plan-section" && each.section === 2);
  assert.deepEqual(fraction.schema.properties.component_activities.items.anyOf[1].properties.ask, { enum: ["fraction", "recut"] });
});

test("a card that holds nothing back: its request has no ask, no opening and no answer line", () => {
  const request = TABLE.bar_unchanged.requests.find((each) => each.label === "lesson-plan-section" && each.section === 2);
  const items = request.schema.properties.component_activities.items;
  assert.equal(items.anyOf, undefined);
  assert.equal(items.properties.ask, undefined);
  assert.equal(items.properties.opens_with, undefined);
  assert.doesNotMatch(request.system, /answers/);
  assert.equal(request.prompt.visuals_for_section.find((visual) => visual.course_visual === 1).answers, undefined);
});

test("a task left out mid-chain leaves out the answer after it on the same card; two openings make two targets", () => {
  const row = TABLE.dropped_mid_chain;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.final_tasks.map((task) => task.completion.kind), ["component_target"]);
  assert.deepEqual(row.adjustments.filter((each) => each.kind === "activity_removed").map((each) => each.reason), ["component_target_range", "component_answer_after_dropped"]);
  const both = TABLE.same_target_two_openings;
  assert.deepEqual(both.final_tasks.map((task) => task.opens_with), [[{ parameter: "first", value: 9 }], [{ parameter: "first", value: 10 }, { parameter: "crossed", value: 0 }]]);
  assert.deepEqual(both.final_tasks.map((task) => task.completion), [both.final_tasks[0].completion, both.final_tasks[0].completion], "the same completion: before, the second was dropped as a duplicate");
});

test("a one-section lesson: the practice request offers the pilot's branches and the answer line; both tasks compile", () => {
  const row = TABLE.one_section;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "practice_1"]);
  const request = row.requests[1];
  const items = request.schema.properties.component_activities.items;
  assert.deepEqual(items.anyOf[1].properties.ask, { enum: ["left", "to_ten", "total"] });
  assert.match(request.system, /ask（这张卡片 answers 里的一个）/);
  assert.deepEqual(request.prompt.component_cards[0].answers.map((each) => each.ask), ["left", "to_ten", "total"]);
  assert.deepEqual(row.final_tasks.map((task) => task.completion.kind), ["component_target", "component_answer"]);
  assert.deepEqual(kinds(row), []);
});

test("open item 3: a to_ten question whose answer is 0 is left out, and the ask after it on the card with it; an answer left out without an opening keeps the chain after it", () => {
  const whole = TABLE.to_ten_whole_ten;
  assert.equal(whole.error, undefined, JSON.stringify(whole.error));
  const removed = whole.adjustments.filter((each) => each.kind === "activity_removed");
  assert.equal(removed[0].reason, "component_answer_fact");
  assert.match(removed[0].detail, /'to_ten' is 0 where the task opens/u);
  // The second question had an opening of its own, but the first one's opening was dropped with it: left out, recorded.
  assert.deepEqual(removed.map((each) => each.reason), ["component_answer_fact", "component_answer_after_dropped"]);
  const unopened = TABLE.unopened_ask_dropped;
  assert.equal(unopened.error, undefined, JSON.stringify(unopened.error));
  assert.deepEqual(unopened.adjustments.filter((each) => each.kind === "activity_removed").map((each) => each.reason), ["component_opening"]);
  assert.deepEqual(unopened.final_tasks.map((task) => task.completion.kind), ["component_target", "component_answer"]);
});
