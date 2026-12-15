// A typed question that names a card's held-back answer (owner 2026-12-15, A and B, after the Track C paid run: FR-05
// and FR-06 wrote their typed fraction in answer_activities, off the card). Where a request states a card that holds
// answers back, each answer_activities item says which of them it asks, or none; one naming a card answer is that
// card's ask, after its practice, read before any typed-question check. Each card also states what an opening can write
// (B). Free: stubbed replies through the real generation path, on both paths (a later section; the practice request
// after a one-section lesson).
import assert from "node:assert/strict";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, callComponent, normalizeAuthoringLesson, withPracticeOpening } from "octos-lesson-language";
import { BAR, barArgs, create, d, moment, outline, runScenarios } from "./route-b-scenarios.mjs";

const TEN = "math/ten_frame@1", PARTS = "math/fraction_parts@1";
/** A two-section lesson: section 1 draws the card, section 2 writes the practice and the typed questions. */
const lesson = (component, feature, args, reply) => ({
  offered: [component], keep_requests: true, keep_lesson: true,
  replies: {
    bootstrap: [{ outline: outline([{ feature }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, args)] })] } }],
    section_2: [{ moments: [moment("After class, try it.")], ...reply }],
  },
});
const ten = (reply) => lesson(TEN, "ten_frame", { first: 6, show_count: true }, reply);
const parts = (reply) => lesson(PARTS, "fraction_parts", { numerator: 3, denominator: 4 }, reply);
/** A one-section lesson: its practice request writes them. */
const oneSection = (reply) => ({
  offered: [TEN], keep_requests: true, keep_lesson: true,
  replies: {
    bootstrap: [{ outline: outline([{ feature: "ten_frame" }], 1), first_section: { moments: [moment("Six.", { visual_creates: [create(1, { first: 6, show_count: true })] })] } }],
    practice_1: [reply],
  },
});
const typed = (selector, opening, extra = {}) => ({
  ...(selector === undefined ? {} : { card_answer: selector }),
  prompt: "How many?", answer: "0", check: "0", hints: ["Count them."],
  ...(opening ? { opens_with: opening } : {}), ...extra,
});
const n = (parameter, value) => ({ parameter, number: d(value) });
const ask = (fact, opening) => ({ course_visual: 1, ask: fact, ...(opening ? { opens_with: opening } : {}), goal: "How many?" });
const crossFour = { course_visual: 1, parameter: "crossed", number: d(4), opens_with: [n("first", 9)], goal: "Cross out 4." };

const TABLE = runScenarios([
  // The paid run's own questions, as the model wrote them, naming the card's answer.
  { name: "fr05_20_4", ...parts({ answer_activities: [typed("1:fraction", [n("numerator", 20), n("denominator", 4)], { answer: "20/4", check: "5*4/4" })] }) },
  { name: "fr06_2_6_simplest", ...parts({ answer_activities: [typed("1:recut", [n("numerator", 1), n("denominator", 3), n("split", 2)], { answer: "2/6", check: "2/6", simplest_fraction: true })] }) },
  { name: "k2n08_twice", ...ten({ component_activities: [ask("left", [n("first", 8), n("crossed", 3)])], answer_activities: [typed("1:left", [n("first", 8), n("crossed", 3)], { answer: "5", check: "8-3" })] }) },
  { name: "k2n20_two", ...ten({ component_activities: [ask("left", [n("first", 12), n("crossed", 5)])], answer_activities: [typed("1:left", [n("first", 15), n("crossed", 6)], { answer: "9", check: "15-6" })] }) },
  // After a target, no opening: the card state the target left. With an opening: the card reopens on it.
  { name: "after_target_inherits", ...ten({ component_activities: [crossFour], answer_activities: [typed("1:left")] }) },
  { name: "after_target_reopens", ...ten({ component_activities: [crossFour], answer_activities: [typed("1:left", [n("first", 8), n("crossed", 2)])] }) },
  // The same question written other ways is still one: its numbers in another order; with a default written out; an
  // unopened ask after a target, and a typed question opening on the state that target left.
  { name: "dup_order", ...ten({ component_activities: [ask("left", [n("first", 8), n("crossed", 3)])], answer_activities: [typed("1:left", [n("crossed", 3), n("first", 8)])] }) },
  { name: "dup_default", ...ten({ component_activities: [ask("left", [n("first", 8), n("crossed", 3)])], answer_activities: [typed("1:left", [n("first", 8), n("second", 0), n("crossed", 3)])] }) },
  { name: "dup_inherited", ...ten({ component_activities: [crossFour, ask("left")], answer_activities: [typed("1:left", [n("first", 9), n("crossed", 4)])] }) },
  // none: a typed question as before. No selector: read as none, recorded. none with an opening: the opening not read.
  { name: "none", ...ten({ answer_activities: [typed("none", undefined, { answer: "7", check: "3+4" })] }) },
  { name: "no_selector", ...ten({ answer_activities: [typed(undefined, undefined, { answer: "7", check: "3+4" })] }) },
  { name: "none_with_opening", ...ten({ answer_activities: [typed("none", [n("first", 8)], { answer: "7", check: "3+4" })] }) },
  // Left out, recorded, never judged by the model's own answer: a number of another card; a value not offered; a card
  // answer OLL refuses (the lesson's own numbers; to_ten 0).
  { name: "foreign_opening", ...ten({ answer_activities: [typed("1:left", [n("numerator", 3)])] }) },
  { name: "unknown_selector", ...ten({ answer_activities: [typed("2:left")] }) },
  { name: "lesson_values", ...ten({ answer_activities: [typed("1:left")] }) },
  { name: "to_ten_zero", ...ten({ answer_activities: [typed("1:to_ten", [n("first", 10)], { answer: "0", check: "10-10" })] }) },
  // The practice request after a one-section lesson: the same reading, its numbers in the provider's decimal form.
  { name: "practice_card", ...oneSection({ answer_activities: [typed("1:left", [n("first", 8), n("crossed", 3)], { answer: "5", check: "8-3" })], component_activities: [] }) },
  { name: "practice_none", ...oneSection({ answer_activities: [typed("none", undefined, { answer: "7", check: "3+4" })], component_activities: [] }) },
  { name: "practice_twice", ...oneSection({ answer_activities: [typed("1:left", [n("first", 8), n("crossed", 3)])], component_activities: [ask("left", [n("first", 8), n("crossed", 3)])] }) },
  // A card that holds nothing back: its typed questions as before.
  { name: "bar", offered: [BAR], keep_requests: true, replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [moment("Votes.", { visual_creates: [create(1, barArgs())] })] } }],
    section_2: [{ moments: [moment("After class.")], answer_activities: [typed(undefined, undefined, { answer: "7", check: "3+4" })] }] } },
]);

const kinds = (row) => row.adjustments.map(({ kind, reason }) => `${kind}:${reason}`);
const taskKinds = (row) => row.final_tasks.map((task) => task.completion.kind);
/** Each held-back answer's expected value as OLL's normalization writes it from the card. */
function readBack(row) {
  const events = normalizeAuthoringLesson(structuredClone(row.lesson), { lessonId: "t", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
  const read = [];
  const walk = (value) => {
    if (!value || typeof value !== "object") return;
    if (value.completion?.kind === "component_answer" && typeof value.completion.answer === "string") read.push(`${value.completion.fact}=${value.completion.answer}`);
    for (const child of Array.isArray(value) ? value : Object.values(value)) walk(child);
  };
  walk(events);
  return [...new Set(read)];
}
const ok = (name) => { const row = TABLE[name]; assert.equal(row.error, undefined, `${name}: ${JSON.stringify(row.error)}`); return row; };

test("the paid run's questions, naming the card's answer, are the card's: FR-05 20/4, FR-06 2/6 (simplest_fraction never read)", () => {
  const fr05 = ok("fr05_20_4");
  assert.deepEqual(taskKinds(fr05), ["component_answer"]);
  assert.deepEqual(readBack(fr05), ["fraction=20/4"]);
  assert.deepEqual(kinds(fr05), []);
  const fr06 = ok("fr06_2_6_simplest");
  assert.deepEqual(taskKinds(fr06), ["component_answer"]);
  assert.deepEqual(readBack(fr06), ["recut=2/6"]);
  assert.deepEqual(kinds(fr06), [], "no simplest-fraction removal: the card's answer is read before any typed-question check");
});

test("the same question twice on a card is kept once; two questions on different numbers stay two", () => {
  const twice = ok("k2n08_twice");
  assert.deepEqual(taskKinds(twice), ["component_answer"]);
  assert.deepEqual(readBack(twice), ["left=5"]);
  assert.deepEqual(kinds(twice), ["activity_removed:component_answer_duplicate"]);
  const two = ok("k2n20_two");
  assert.deepEqual(taskKinds(two), ["component_answer", "component_answer"]);
  assert.deepEqual(readBack(two), ["left=7", "left=9"]);
  assert.deepEqual(kinds(two), []);
});

test("after a target: no opening reads the state the target left; an opening reopens the card", () => {
  const inherits = ok("after_target_inherits");
  assert.deepEqual(taskKinds(inherits), ["component_target", "component_answer"]);
  assert.deepEqual(readBack(inherits), ["left=5"]);
  assert.equal(inherits.final_tasks[1].opens_with, undefined);
  const reopens = ok("after_target_reopens");
  assert.deepEqual(taskKinds(reopens), ["component_target", "component_answer"]);
  assert.deepEqual(readBack(reopens), ["left=6"]);
  assert.deepEqual(reopens.final_tasks[1].opens_with, [{ parameter: "first", value: 8 }, { parameter: "crossed", value: 2 }]);
});

test("the same question written other ways is kept once: another order, a default written out, an inherited state reached by an opening", () => {
  for (const name of ["dup_order", "dup_default", "dup_inherited"]) {
    const row = ok(name);
    assert.deepEqual(kinds(row), ["activity_removed:component_answer_duplicate"], `${name}: ${JSON.stringify(row.adjustments)}`);
    assert.equal(taskKinds(row).filter((kind) => kind === "component_answer").length, 1, name);
  }
});

test("none, no selector and none with an opening stay typed questions judged by their own answer; the last two recorded", () => {
  for (const name of ["none", "no_selector", "none_with_opening"]) assert.deepEqual(taskKinds(ok(name)), ["numeric_answer"], name);
  assert.deepEqual(kinds(TABLE.none), []);
  assert.deepEqual(kinds(TABLE.no_selector), ["card_answer_noted:card_answer_missing"]);
  assert.deepEqual(kinds(TABLE.none_with_opening), ["card_answer_noted:card_answer_opening_ignored"]);
});

test("a card question the card cannot take is left out, recorded, and never becomes a typed question with the model's answer", () => {
  const expected = {
    foreign_opening: "card_practice_removed:card_answer_opening_not_on_card",
    unknown_selector: "card_practice_removed:card_answer_unknown",
    lesson_values: "activity_removed:component_opening",
    to_ten_zero: "activity_removed:component_answer_fact",
  };
  for (const [name, reason] of Object.entries(expected)) {
    const row = ok(name);
    assert.deepEqual(taskKinds(row), [], name);
    assert.deepEqual(kinds(row), [reason], `${name}: ${JSON.stringify(row.adjustments)}`);
  }
});

test("the practice request after a one-section lesson reads them the same way, its numbers in the provider's form", () => {
  const card = ok("practice_card");
  assert.deepEqual(taskKinds(card), ["component_answer"]);
  assert.deepEqual(readBack(card), ["left=5"]);
  assert.deepEqual(taskKinds(ok("practice_none")), ["numeric_answer"]);
  const twice = ok("practice_twice");
  assert.deepEqual(taskKinds(twice), ["component_answer"]);
  assert.deepEqual(kinds(twice), ["activity_removed:component_answer_duplicate"]);
});

/** Every anyOf in a schema, by path: a typed question's item stays one flat object. */
function anyOfPaths(schema, path = "$") {
  if (!schema || typeof schema !== "object") return [];
  return [...(schema.anyOf ? [path] : []), ...Object.entries(schema).flatMap(([key, value]) => anyOfPaths(value, `${path}.${key}`))];
}
const answerItems = (request) => request.schema.properties.answer_activities.items;

test("the requests: one flat selector of this request's own card answers and none, required; one flat opening; the card states its answers' values and its opening range", () => {
  for (const [name, label] of [["fr05_20_4", "section"], ["practice_card", "practice"]]) {
    const request = TABLE[name].requests.find((each) => each.label === "lesson-plan-section");
    const items = answerItems(request);
    const facts = name === "fr05_20_4" ? ["1:fraction", "1:recut", "none"] : ["1:left", "1:to_ten", "1:total", "none"];
    assert.deepEqual(items.properties.card_answer.enum, facts, label);
    assert.ok(items.required.includes("card_answer"), label);
    assert.deepEqual(items.properties.opens_with.items.properties.parameter.enum, name === "fr05_20_4" ? ["numerator", "denominator", "split"] : ["first", "second", "crossed"], label);
    assert.deepEqual(anyOfPaths(items), [], `${label}: no anyOf in a typed question`);
    assert.match(request.system, /answer_activities 的每一道写 card_answer/u, label);
    assert.match(request.system, /opening_range 是 opens_with 能写的数/u, label);
  }
  const fr05 = TABLE.fr05_20_4.requests.find((each) => each.label === "lesson-plan-section");
  const card = fr05.prompt.visuals_for_section.find((each) => each.course_visual === 1);
  assert.deepEqual(card.answers.map((each) => each.card_answer), ["1:fraction", "1:recut"]);
  assert.deepEqual(card.opening_range, { numerator: { from: 0, to: 72, step: 1 }, denominator: { from: 1, to: 12, step: 1 }, split: { from: 1, to: 4, step: 1 } });
  assert.deepEqual(card.opening_limits, ["numerator is at most 6 × denominator (the card draws at most 6 wholes)", "denominator × split is at most 24"]);
  const practice = TABLE.practice_card.requests.find((each) => each.label === "lesson-plan-section");
  const listed = practice.prompt.component_cards[0];
  assert.deepEqual(listed.answers.map((each) => each.card_answer), ["1:left", "1:to_ten", "1:total"]);
  assert.deepEqual(listed.opening_range, { first: { from: 0, to: 20, step: 1 }, second: { from: 0, to: 20, step: 1 }, crossed: { from: 0, to: 40, step: 1 } });
});

test("a card that holds nothing back: its typed questions have no selector, no opening and no card-answer line", () => {
  const bar = ok("bar");
  const request = bar.requests.find((each) => each.label === "lesson-plan-section");
  const items = answerItems(request);
  assert.equal(items.properties.card_answer, undefined);
  assert.equal(items.properties.opens_with, undefined);
  assert.deepEqual(items.required, ["prompt", "answer", "check", "hints"]);
  assert.doesNotMatch(request.system, /card_answer|opening_range/u);
  assert.deepEqual(taskKinds(bar), ["numeric_answer"]);
});

test("B: each opening limit the request states is where OLL's own check refuses (probed at each limit, so a change in OLL fails here)", () => {
  const definition = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
  const opens = (component, base, opening) => {
    try { withPracticeOpening(definition(component), callComponent({ component, args: base }), opening.map(([parameter, value]) => ({ parameter, value }))); return true; }
    catch { return false; }
  };
  const fraction = (opening) => opens(PARTS, { numerator: 1, denominator: 2 }, opening);
  for (let denominator = 1; denominator <= 12; denominator += 1) {
    assert.equal(fraction([["numerator", 6 * denominator], ["denominator", denominator]]), true, `numerator ${6 * denominator}/${denominator}`);
    assert.equal(fraction([["numerator", 6 * denominator + 1], ["denominator", denominator]]), false, `numerator ${6 * denominator + 1}/${denominator}`);
  }
  for (const [denominator, split] of [[6, 4], [8, 3], [12, 2], [7, 3]]) assert.equal(fraction([["numerator", 1], ["denominator", denominator], ["split", split]]), denominator * split <= 24, `${denominator} × ${split}`);
  assert.equal(fraction([["numerator", 1], ["denominator", 12], ["split", 3]]), false);
  const frame = (opening) => opens(TEN, { first: 6 }, opening);
  for (const [first, second] of [[13, 0], [10, 10], [20, 0], [15, 6]]) {
    assert.equal(frame([["first", first], ["second", second], ["crossed", first + second]]), true, `crossed ${first + second} of ${first}+${second}`);
    assert.equal(frame([["first", first], ["second", second], ["crossed", first + second + 1]]), false, `crossed ${first + second + 1} of ${first}+${second}`);
  }
  // Each stated span's ends open (with what the limits need beside them).
  assert.equal(frame([["first", 20], ["second", 0]]), true);
  assert.equal(frame([["first", 0], ["second", 20]]), true);
  assert.equal(frame([["first", 20], ["second", 20], ["crossed", 40]]), true);
  assert.equal(fraction([["numerator", 72], ["denominator", 12]]), true);
  assert.equal(fraction([["numerator", 0], ["denominator", 1]]), true);
  assert.equal(fraction([["numerator", 1], ["denominator", 2], ["split", 4]]), true);
});
