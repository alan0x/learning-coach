// The balance's model-facing interface (OLL decision 0042 §20, owner 2026-12-12, BYOK): the teaching model sets only
// step and reveal; value is a practice target only; the takes and the division are the learner's alone. Every request
// kind with the balance offered (the first request, a later section with the card's values now and what the learner can
// set, practice, the parameters request, the section asked once more) is built from stubbed replies through the real
// generation path, and none names taken_boxes, taken_units or divided; value is in no set's branch. No model call.
import assert from "node:assert/strict";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS } from "octos-lesson-language";
import { create, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";
import { providerArgs } from "./route-b-signature-table.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const BA = "math/balance@1";
const definition = FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === BA);
const written = (args) => providerArgs(definition, args);
const K2 = { question: "solve", left_boxes: 1, left_units: 2, left_groups: 3, right_boxes: 0, right_units: 21, right_groups: 1, letter: "x" };
const ZERO = { question: "solve", left_boxes: 0, left_units: 0, left_groups: 1, right_boxes: 0, right_units: 0, right_groups: 1 };
const PRACTICE = { answer_activities: [] };
const LEARNER = ["taken_boxes", "taken_units", "divided"];
const first = (args, extra = []) => ({ outline: outline([{ feature: api.ROUTE_B_NAMES[BA] }]), first_section: { moments: [
  moment("Here is the balance.", { visual_creates: [create(1, written(args))] }), ...extra] } });

const TABLE = runScenarios([
  // A lesson: step 1 in the first section; the second section is told the card now, steps to 2 and leaves two targets:
  // the box's weight (a target the model may name) and a take (the learner's alone: left out, recorded).
  { name: "lesson", keep_requests: true, offered: [BA], replies: {
    bootstrap: [first(K2, [moment("Divide both pans by 3.", { sets: [set(1, "step", 1)] })])],
    section_2: [{ moments: [moment("Take 2 off both pans.", { sets: [set(1, "step", 2)] })], component_activities: [
      { ...set(1, "value", 5), goal: "Find the weight of one box." },
      { ...set(1, "taken_units", 2), goal: "Take two off." },
    ] }],
  } },
  // S10 as written (no counts): the parameters request.
  { name: "parameters", keep_requests: true, offered: [BA], replies: {
    bootstrap: [{ ...first({ question: "solve", left_groups: 3, heavier: "level" }) }],
    visual_parameters: [{ parameters: written(K2) }],
    section_2: [{ moments: [moment("Again.")] }],
  } },
  // One section: the practice request after it.
  { name: "practice", keep_requests: true, offered: [BA], replies: {
    bootstrap: [{ outline: outline([{ feature: api.ROUTE_B_NAMES[BA] }], 1), first_section: { moments: [
      moment("Here is the balance.", { visual_creates: [create(1, written(K2))] }), moment("Step 1.", { sets: [set(1, "step", 1)] })] } }],
    section_1: [PRACTICE],
  } },
  // No box on a solve: refused, the section asked once more.
  { name: "repair", keep_requests: true, offered: [BA], replies: {
    bootstrap: [first(ZERO)],
    section_1: [{ moments: [moment("Again.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: written(K2) } } } }, PRACTICE],
    section_2: [{ moments: [moment("Done.")] }],
  } },
]);

test("every request with the balance offered: the takes and the division nowhere; value in no set; step offered", () => {
  const kinds = new Set();
  for (const name of ["lesson", "parameters", "practice", "repair"]) {
    const row = TABLE[name];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    for (const request of row.requests) {
      kinds.add(row.calls[row.requests.indexOf(request)].replace(/_\d+$/u, ""));
      const text = JSON.stringify(request);
      for (const word of LEARNER) assert.equal(new RegExp(`\\b${word}\\b`, "u").test(text), false, `${name} ${request.label} ${request.section ?? ""}: ${word}`);
      // A set's address list never names value; step and reveal are offered wherever sets are.
      const visit = (node) => {
        if (!node || typeof node !== "object") return;
        if (node.properties?.parameter?.enum && node.properties.course_visual) {
          assert.equal(node.properties.parameter.enum.includes("value"), false, `${name}: value in a set`);
          assert.deepEqual([...node.properties.parameter.enum].filter((path) => ["step", "reveal"].includes(path)).length > 0, true, `${name}: step or reveal offered`);
        }
        for (const child of Object.values(node)) visit(child);
      };
      visit(request.schema);
    }
  }
  console.log(JSON.stringify({ request_labels: [...kinds] }));
  assert.deepEqual([...kinds].sort(), ["lesson-plan-bootstrap", "practice", "section", "visual_parameters"]);
  assert.ok(TABLE.parameters.calls.includes("visual_parameters"));
  assert.ok(TABLE.repair.calls.filter((call) => call === "section_1").length === 1 && TABLE.repair.rejected.length === 1);
});

test("a later section is told the card now and what the learner can set: value and step, never a take or the division", () => {
  const row = TABLE.lesson;
  const section = row.requests.find((request) => request.label === "lesson-plan-section" && request.section === 2);
  const card = section.prompt.visuals_for_section[0];
  // The program's parameters are not in `now` (as algebra tiles' step before); the step drawn is in the facts.
  assert.equal("step" in card.now, false);
  assert.deepEqual(card.learner_range, { value: { from: 0, to: 12, step: 1 }, step: { from: 0, to: 2, step: 1 } });
  for (const name of LEARNER) assert.equal(name in (card.now ?? {}), false, name);
  const facts = JSON.stringify(card.computed);
  assert.match(facts, /step 0: 3\(x \+ 2\) = 21; step 1: divide both pans by 3: x \+ 2 = 7; step 2: take 2 off both pans: x = 5/u);
  assert.match(facts, /step 1 of 2/u);
});

test("practice: a target on the box's weight is kept; one on a take is left out as the learner's alone", () => {
  const row = TABLE.lesson;
  assert.deepEqual(row.sets.map(({ target, value }) => [target, value]), [["step", 1], ["step", 2]]);
  const removed = row.adjustments.filter((each) => each.kind === "activity_removed");
  assert.equal(removed.length, 1);
  assert.match(removed[0].detail, /'taken_units' of balance is the learner's alone, not a practice target/u);
  const tasks = row.prefixes?.at(-1)?.task_objects ?? [];
  assert.ok(tasks.some((task) => task.completion?.parameter === "value" && task.completion.value === 5), "the value target is a task");
});

test("Coach's own balance line says compare_named is for named things with no weight given, as OLL's meaning does (owner 2026-12-13, N3 (a))", () => {
  const text = api.routeBGuidance(BA);
  assert.match(text, /compare_named 时题目比较两样有名字、题目没有给重量的东西（一个苹果和一个梨；给了重量的用 compare）/u);
  const meaning = definition.signature.find((each) => each.name === "question").meaning;
  assert.match(meaning, /compare_named \(two named things whose weights the question does not give, one on each pan, and which the question says is heavier; when a weight is given, compare\)/u);
});
