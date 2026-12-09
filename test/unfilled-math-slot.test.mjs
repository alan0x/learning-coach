// A math line the outline planned in section 1 that the section did not write (owner 2026-12-09, after the 2B-4 speed
// gate): the slot goes from the outline, recorded (`board_item_unfilled`), with no request more, while the section keeps
// an item of its own (a card it draws, or a board item it writes); note slots are checked as before. Before, the section
// was refused (LESSON_PLAN_REUSABLE, "required reusable board item is missing") and asked again: 21 of 2,467 recorded
// lessons, every one on section 1 with a card already drawn.
import assert from "node:assert/strict";
import test from "node:test";
import { BAR, barArgs, create, moment, runScenarios } from "./route-b-scenarios.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const MATH = { kind: "board_item", board_kind: "math" }, NOTE = { kind: "board_item", board_kind: "note" };

// Board only: an outline with no picture and the items given; the first section as given.
const boardOutline = (items, sections = 1) => ({
  title: "Why a negative times a negative is positive", goals: ["Explain the sign rule"],
  request_coverage: [{ treatment: "teach", sections: Array.from({ length: sections }, (_unused, index) => index + 1) }],
  sections: Array.from({ length: sections }, (_unused, index) => ({ purpose: `Part ${index + 1}`, ...(index === 0 ? { reusable_items: items } : { reusable_items: [MATH] }) })),
  close: { summary: "A negative times a negative is positive." },
});
const later = (request) => JSON.stringify({ moments: [{ narration: `Section ${request.section}.`, delivery: "patient" }],
  ...(request.response_schema.properties.reusable_board_creates ? { reusable_board_creates: Object.fromEntries(Object.keys(request.response_schema.properties.reusable_board_creates.properties).map((key) => [key, { moment: 1, content: { latex: "2\\times(-3)=-6" } }])) } : {}) });
const noteCreate = { content: { title: "Sign rule", items: ["(-)(-) = (+)"] } };
const mathCreate = { content: { latex: "(-1)\\times(-1)=1" } };

async function boardOnly(items, firstSection, sections = 1) {
  const requests = [], rejections = [], unfilled = [], slotsAsked = [];
  const result = await api.generateLessonPlanWithModel(async (request) => {
    requests.push(`${request.part}${request.section ?? ""}`);
    if (request.part === "practice") return JSON.stringify({ answer_activities: [] });
    if (request.label === "lesson-plan-bootstrap") {
      const offersVisuals = request.response_schema.properties.outline.properties.course_visuals !== undefined;
      return JSON.stringify({ outline: { ...boardOutline(items, sections), ...(offersVisuals ? { course_visuals: [] } : {}) }, first_section: firstSection });
    }
    // The repair of section 1 (a refusal as before): it writes every planned item in the root object.
    if (request.label === "lesson-plan-section" && request.section === 1) {
      slotsAsked.push(Object.values(request.response_schema.properties.reusable_board_creates?.properties ?? {}).map((schema) => (JSON.stringify(schema).includes('"latex"') ? "math" : "note")));
      // Each slot by the kind its schema asks for (a slot put back comes after the section's items).
      const slots = request.response_schema.properties.reusable_board_creates?.properties ?? {};
      return JSON.stringify({ moments: [{ narration: "Again.", delivery: "patient" }], reusable_board_creates: Object.fromEntries(Object.entries(slots).map(([key, schema]) => (
        [key, { moment: 1, content: JSON.stringify(schema).includes('"latex"') ? { latex: `${key.split("_")[1]}+1=${Number(key.split("_")[1]) + 1}` } : { title: `Rule ${key}`, items: ["(-)(-) = (+)"] } }]))) });
    }
    return later(request);
  }, { turn_id: "unfilled", learner_request: "Why is a negative times a negative positive?", request_parts: ["Why is a negative times a negative positive?"], language: "en-US", offered_recipes: [] }, {
    on_rejected_part: (event) => rejections.push(`${event.label}:${event.error.code}`),
    on_program_adjustment: (event) => { if (event.kind === "board_item_unfilled") unfilled.push([event.section, event.board_kind, event.reason, event.detail]); },
  });
  return { result, requests, rejections, unfilled, slotsAsked };
}

test("a math slot section 1 did not write goes from the outline while the section keeps its note: no rejection, no request more", async () => {
  const run = await boardOnly([MATH, NOTE], { moments: [{ narration: "The rule.", delivery: "patient", note_creates: [noteCreate] }] });
  assert.ok(run.result.lesson);
  assert.deepEqual([run.requests, run.rejections], [["bootstrap", "practice1"], []]);
  assert.deepEqual(run.unfilled.map(([section, kind, reason]) => [section, kind, reason]), [[1, "math", "math_slot_unfilled"]]);
  assert.match(run.unfilled[0][3], /outline section 1 item 1: a math line the section did not write/u);
  assert.deepEqual(run.result.outline.sections[0].reusable_items, [NOTE]);
  assert.deepEqual(run.result.outline.close.focus, [{ source: "reusable", section: 1, item: 1 }]);
});

test("the second of two math slots, one line written: the second goes; the close focus on it falls back to the kept item", async () => {
  const run = await boardOnly([MATH, MATH], { moments: [{ narration: "Check it.", delivery: "patient", math_creates: [mathCreate] }] }, 2);
  assert.ok(run.result.lesson);
  assert.deepEqual([run.requests, run.rejections], [["bootstrap", "section2"], []]);
  assert.deepEqual(run.unfilled.map(([, , , detail]) => detail.match(/item (\d+)/u)[1]), ["2"]);
  assert.deepEqual(run.result.outline.sections[0].reusable_items, [MATH]);
  assert.equal(run.result.lesson.steps.length, 2);
  // Every close focus is on an item that exists.
  for (const reference of run.result.outline.close.focus) assert.ok(reference.item <= (run.result.outline.sections[reference.section - 1].reusable_items ?? []).length, JSON.stringify(reference));
});

test("guards: a section that would keep nothing, or a missing note, is refused and asked again as before", async () => {
  // The only item is the math slot, and the section wrote nothing on the board.
  const nothing = await boardOnly([MATH], { moments: [{ narration: "Just words.", delivery: "patient" }] });
  assert.ok(nothing.result.lesson);
  assert.deepEqual(nothing.unfilled, []);
  assert.deepEqual(nothing.requests, ["bootstrap", "section1", "practice1"]);
  assert.deepEqual(nothing.rejections, ["lesson-plan-section:LESSON_PLAN_REUSABLE"]);
  // A note slot unfilled: note checks stay (owner 2026-12-09: math lines only).
  const noNote = await boardOnly([MATH, NOTE], { moments: [{ narration: "Check it.", delivery: "patient", math_creates: [mathCreate] }] });
  assert.deepEqual(noNote.unfilled, []);
  assert.deepEqual(noNote.requests, ["bootstrap", "section1", "practice1"]);
  assert.deepEqual(noNote.rejections, ["lesson-plan-section:LESSON_PLAN_REUSABLE"]);
  // Both slots filled: nothing changes.
  const both = await boardOnly([MATH, NOTE], { moments: [{ narration: "Both.", delivery: "patient", math_creates: [mathCreate], note_creates: [noteCreate] }] });
  assert.deepEqual([both.requests, both.rejections, both.unfilled], [["bootstrap", "practice1"], [], []]);
  assert.deepEqual(both.result.outline.sections[0].reusable_items, [MATH, NOTE]);
});

test("with a card: the math slot goes while the card stays, renumbered, and the lesson draws the card from the first reply", () => {
  const plan = (items) => ({
    title: "Votes", goals: ["Read the chart"], request_coverage: [{ treatment: "teach", sections: [1] }],
    course_visuals: [{ required_features: ["bar_chart"], use_sections: [1], first_drawn_section: 1, relation: "primary" }],
    sections: [{ purpose: "Read it", reusable_items: items }], close: { summary: "Done." },
  });
  const card = moment("Here are the votes.", { visual_creates: [create(1, barArgs())] });
  const outcome = runScenarios([
    { name: "card_and_note", offered: [BAR], replies: { bootstrap: [{ outline: plan([MATH, NOTE]), first_section: { moments: [card, moment("Pear wins.", { note_creates: [noteCreate] })] } }], section_1: [{ moments: [] }] } },
    { name: "card_only", offered: [BAR], replies: { bootstrap: [{ outline: plan([MATH]), first_section: { moments: [card] } }], section_1: [{ moments: [] }] } },
    // The card planned but not drawn, and no math line: the section keeps nothing of its own, so the slot stays.
    { name: "card_not_drawn", offered: [BAR], replies: { bootstrap: [{ outline: plan([MATH]), first_section: { moments: [moment("Votes.")] } }], section_1: [{ moments: [card, moment("Sum.", { math_creates: [mathCreate] })] }] } },
  ]);
  assert.ok(!outcome.card_not_drawn.adjustments.some(({ kind }) => kind === "board_item_unfilled"), JSON.stringify(outcome.card_not_drawn.adjustments));
  assert.ok(outcome.card_not_drawn.calls.includes("section_1"), JSON.stringify(outcome.card_not_drawn.calls));
  for (const name of ["card_and_note", "card_only"]) {
    const row = outcome[name];
    assert.equal(row.error, undefined, `${name}: ${JSON.stringify(row.error)}`);
    assert.deepEqual(row.rejected, [], name);
    assert.ok(!row.calls.includes("section_1"), `${name}: ${JSON.stringify(row.calls)}`);
    assert.ok(row.adjustments.some(({ kind }) => kind === "board_item_unfilled"), name);
    assert.ok(row.writes.some((write) => /component/u.test(JSON.stringify(write))), `${name}: ${JSON.stringify(row.writes)}`);
  }
});

test("section 1 asked again for another reason: the dropped math slot is put back after its items, and nothing is recorded", async () => {
  // Two math slots and a note: one line written, no note. Math slot 2 goes at first; the missing note asks section 1 again,
  // so slot 2 comes back (after the note) and the section writes it.
  const run = await boardOnly([MATH, MATH, NOTE], { moments: [{ narration: "Check it.", delivery: "patient", math_creates: [mathCreate] }] });
  assert.ok(run.result.lesson);
  assert.deepEqual(run.requests, ["bootstrap", "section1", "practice1"]);
  assert.deepEqual(run.rejections, ["lesson-plan-section:LESSON_PLAN_REUSABLE"]);
  assert.deepEqual(run.unfilled, []);
  assert.deepEqual(run.slotsAsked, [["math", "note", "math"]]);
  assert.deepEqual(run.result.outline.sections[0].reusable_items, [MATH, NOTE, MATH]);
});

test("tagged lines: a line tagged with a later slot fills the first; a note keeps its place after its tag goes stale", async () => {
  // Two math slots, one line tagged 2: it fills slot 1 (as section 1's lines are matched), so slot 2 goes.
  const tagged = await boardOnly([MATH, MATH], { moments: [{ narration: "Check it.", delivery: "patient", math_creates: [{ ...mathCreate, reusable_item: 2 }] }] });
  assert.deepEqual([tagged.requests, tagged.rejections], [["bootstrap", "practice1"], []]);
  assert.deepEqual(tagged.unfilled.map(([, , , detail]) => detail.match(/item (\d+)/u)[1]), ["2"]);
  // A math slot then a note tagged 2, no math line: slot 1 goes, the note is item 1 now, and its tag 2 still finds it.
  const stale = await boardOnly([MATH, NOTE], { moments: [{ narration: "The rule.", delivery: "patient", note_creates: [{ ...noteCreate, reusable_item: 2 }] }] });
  assert.deepEqual([stale.requests, stale.rejections], [["bootstrap", "practice1"], []]);
  assert.deepEqual(stale.unfilled.map(([, , , detail]) => detail.match(/item (\d+)/u)[1]), ["1"]);
  assert.deepEqual(stale.result.outline.sections[0].reusable_items, [NOTE]);
});

test("a moment with no narration (optional in a moment) is lowered, not refused with a TypeError", async () => {
  const run = await boardOnly([MATH], { moments: [{ narration: "Check it.", delivery: "patient", math_creates: [mathCreate] }, { delivery: "patient" }] });
  assert.ok(!run.rejections.some((rejection) => rejection.endsWith("LESSON_PLAN_GENERATION")), JSON.stringify(run.rejections));
});

test("the card refused after the math slot went: the slot is back before the card goes, so no empty note slot is added", async () => {
  const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
  // Section 1 planned as [card, math]; the reply draws the compare card on a question it cannot show (0.7 and 0.7) and
  // writes no math line. The math slot goes; the card is refused and withdrawn; section 1 is asked once more.
  const log = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
    const api = await import(${here("../lesson-plan.js")});
    const sp = await import(${here("./sample-plans.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const plan = sp.comparePlan({ numbers: ["0.7", "0.7"], practice: ["0.40", "0.4"] });
    plan.sections = [plan.sections[0]];
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    const compatible = sp.makeSamplePlanModelCompatible(plan);
    const drafts = compatible.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: compatible.version, moments, student_activities }, compatible));
    const outline = H.stagedOutline(compatible, drafts);
    outline.sections[0].reusable_items = [{ kind: "board_item", board_kind: "math" }];
    const log = { requests: [], slots: [], adjustments: [], rejected: [] };
    try {
      await api.generateLessonPlanWithModel(async (request) => {
        log.requests.push(request.label + (request.section ?? "") + (request.part === "practice" ? "-practice" : ""));
        if (request.part === "practice") return JSON.stringify({ answer_activities: [] });
        if (request.label === "lesson-plan-bootstrap") return H.bootstrapModelResponse(request, outline, H.bootstrapSectionFromExact(outline, drafts[0]));
        const slots = request.response_schema.properties.reusable_board_creates?.properties ?? {};
        log.slots.push(Object.values(slots).map((schema) => (JSON.stringify(schema).includes('"latex"') ? "math" : "note")));
        return JSON.stringify({ moments: [{ narration: "Seven tenths and seven tenths are equal.", delivery: "patient" }],
          reusable_board_creates: Object.fromEntries(Object.entries(slots).map(([key, schema]) => [key, { moment: 1, content: JSON.stringify(schema).includes('"latex"') ? { latex: "0.7=0.7" } : { title: "Equal", items: ["0.7 = 0.7"] } }])) });
      }, { turn_id: "card-refused", learner_request: "Compare 0.7 and 0.7", language: "en-US" }, {
        on_rejected_part: (part) => log.rejected.push(part.error.code),
        on_program_adjustment: (adjustment) => log.adjustments.push([adjustment.kind, adjustment.reason]),
      });
    } catch (caught) { log.error = caught.message; }
    console.log(JSON.stringify(log));
  `], { env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: "place_value_compare" }, cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8" }));
  assert.equal(log.error, undefined, JSON.stringify(log));
  assert.ok(log.adjustments.some(([kind, reason]) => kind === "visual_removed" && reason === "card_cannot_show_question"), JSON.stringify(log.adjustments));
  // Section 1 asked again with its math slot, and no program note slot.
  assert.deepEqual(log.slots, [["math"]], JSON.stringify(log));
  assert.ok(!log.adjustments.some(([kind]) => kind === "reusable_item_added" || kind === "board_item_unfilled"), JSON.stringify(log.adjustments));
});
