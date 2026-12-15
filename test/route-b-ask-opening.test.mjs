// An ask always writes its opening (owner 2026-12-15, 1a, after run 2's FR-05 wrote its numbers in prose and no
// opens_with). Each card question in component_activities states opens_with:
// - [] continues on the card where the target just before it left it: it inherits, and the task carries no opening;
// - numbers open the card on them, the state the target left or another;
// - a lone [] opens on the lesson's own numbers: OLL's check at compile leaves it out, recorded, and an opened ask
//   after it on the card is kept.
// Free: stubbed replies through the real generation path, on both paths (a later section; the practice request after a
// one-section lesson), on both pilots.
import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAuthoringLesson } from "octos-lesson-language";
import { create, d, moment, outline, runScenarios } from "./route-b-scenarios.mjs";

const TEN = "math/ten_frame@1", PARTS = "math/fraction_parts@1";
const CARDS = {
  ten: { component: TEN, feature: "ten_frame", args: { first: 6, show_count: true } },
  parts: { component: PARTS, feature: "fraction_parts", args: { numerator: 3, denominator: 4 } },
};
const later = (card, component_activities) => ({
  offered: [CARDS[card].component], keep_requests: true, keep_lesson: true,
  replies: {
    bootstrap: [{ outline: outline([{ feature: CARDS[card].feature }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, CARDS[card].args)] })] } }],
    section_2: [{ moments: [moment("After class, try it.")], component_activities, answer_activities: [] }],
  },
});
const practice = (card, component_activities) => ({
  offered: [CARDS[card].component], keep_requests: true, keep_lesson: true,
  replies: {
    bootstrap: [{ outline: outline([{ feature: CARDS[card].feature }], 1), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, CARDS[card].args)] })] } }],
    practice_1: [{ component_activities, answer_activities: [] }],
  },
});
const n = (parameter, value) => ({ parameter, number: d(value) });
const ask = (fact, opens_with) => ({ course_visual: 1, ask: fact, opens_with, goal: "How many?" });
const crossFour = { course_visual: 1, parameter: "crossed", number: d(4), opens_with: [n("first", 9)], goal: "Cross out 4." };
const cutTwo = { course_visual: 1, parameter: "split", number: d(2), opens_with: [n("numerator", 1), n("denominator", 2)], goal: "Cut each part in 2." };

// [name, card, practice list, expected task kinds, expected read-back, the answer task's opening, recorded]
const ROWS = [
  ["ten_inherits", "ten", [crossFour, ask("left", [])], ["component_target", "component_answer"], ["left=5"], undefined, []],
  ["ten_same_state", "ten", [crossFour, ask("left", [n("first", 9), n("crossed", 4)])], ["component_target", "component_answer"], ["left=5"], [{ parameter: "first", value: 9 }, { parameter: "crossed", value: 4 }], []],
  ["ten_changed_state", "ten", [crossFour, ask("left", [n("first", 8), n("crossed", 2)])], ["component_target", "component_answer"], ["left=6"], [{ parameter: "first", value: 8 }, { parameter: "crossed", value: 2 }], []],
  ["ten_lone_empty", "ten", [ask("left", []), ask("left", [n("first", 8), n("crossed", 3)])], ["component_answer"], ["left=5"], [{ parameter: "first", value: 8 }, { parameter: "crossed", value: 3 }], ["activity_removed:component_opening"]],
  ["parts_inherits", "parts", [cutTwo, ask("recut", [])], ["component_target", "component_answer"], ["recut=2/4"], undefined, []],
  ["parts_same_state", "parts", [cutTwo, ask("recut", [n("numerator", 1), n("denominator", 2), n("split", 2)])], ["component_target", "component_answer"], ["recut=2/4"], [{ parameter: "numerator", value: 1 }, { parameter: "denominator", value: 2 }, { parameter: "split", value: 2 }], []],
  ["parts_changed_state", "parts", [cutTwo, ask("recut", [n("numerator", 1), n("denominator", 3), n("split", 3)])], ["component_target", "component_answer"], ["recut=3/9"], [{ parameter: "numerator", value: 1 }, { parameter: "denominator", value: 3 }, { parameter: "split", value: 3 }], []],
  ["parts_lone_empty", "parts", [ask("fraction", []), ask("fraction", [n("numerator", 18), n("denominator", 3)])], ["component_answer"], ["fraction=18/3"], [{ parameter: "numerator", value: 18 }, { parameter: "denominator", value: 3 }], ["activity_removed:component_opening"]],
];
const TABLE = runScenarios(ROWS.flatMap(([name, card, list]) => [{ name: `${name}@later`, ...later(card, list) }, { name: `${name}@practice`, ...practice(card, list) }]));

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

for (const [name, , , kinds, read, opening, recorded] of ROWS) for (const path of ["later", "practice"]) {
  test(`1a ${name} (${path === "later" ? "a later section" : "the practice request after a one-section lesson"})`, () => {
    const row = TABLE[`${name}@${path}`];
    assert.equal(row.error, undefined, JSON.stringify(row.error));
    assert.deepEqual(row.final_tasks.map((task) => task.completion.kind), kinds);
    assert.deepEqual(readBack(row), read);
    const answer = row.final_tasks.find((task) => task.completion.kind === "component_answer");
    if (opening === undefined) assert.equal("opens_with" in answer, false, "[] inherits: the task carries no opening");
    else assert.deepEqual(answer.opens_with, opening);
    assert.deepEqual(row.adjustments.map(({ kind, reason }) => `${kind}:${reason}`), recorded);
  });
}

test("1a the request: the ask branch requires opens_with, flat; the target branch as before; the line says an ask always writes it", () => {
  for (const name of ["ten_inherits@later", "parts_inherits@practice"]) {
    const request = TABLE[name].requests.find((each) => each.label === "lesson-plan-section");
    const branches = request.schema.properties.component_activities.items.anyOf;
    const askBranch = branches.find((branch) => branch.properties.ask);
    assert.deepEqual(askBranch.required, ["course_visual", "ask", "opens_with", "goal"], name);
    assert.equal(askBranch.properties.opens_with.minItems, undefined, name);
    assert.equal(JSON.stringify(askBranch).includes("anyOf"), false, name);
    const targetBranch = branches.find((branch) => branch.properties.parameter);
    assert.equal(targetBranch.required.includes("opens_with"), false, name);
    assert.match(request.system, /ask 总是写 opens_with，写 \[\] 是接着同一张卡片上紧挨着的目标/u, name);
  }
});
