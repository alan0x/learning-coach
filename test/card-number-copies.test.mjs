// Copies of a tap card's problem numbers (design note "second example and copies"; owner direction, 2026-11-27). A
// card only reads its problem numbers (the compare card's pair, the column card's pair), so another picture that names
// one gets a copy of its own instead of being refused; a practice number, the number a demonstration moves and a count
// only the learner's taps change are never copied. Since 2026-11-28 every tap card states its question (it takes no
// lesson numbers), so what is left here is PT-15 (a chart in section 1 on 8.2, the column card on 8.2 − 3.75 in section
// 2, which lost the column card): the chart and the card no longer share a number.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const run = (body) => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
  const api = await import(${here("../lesson-plan.js")});
  const sp = await import(${here("./sample-plans.mjs")});
  const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
  const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
  // A section moved to another place in the plan: the targets and practice on its card name the card in its new section.
  const asSection = (section, at) => JSON.parse(JSON.stringify(section).replaceAll('"card":{"section":1,', '"card":{"section":' + at + ','));
  const compile = (plan, language = "zh-CN") => {
    try { return api.compileAndValidateLessonPlan(plan, { language }); }
    catch (error) { return { error: { code: error.code, capability: error.capability, message: error.message, withdrawAtOnce: error.withdrawAtOnce ?? false, tapCard: error.tapCard } }; }
  };
  const actions = (lesson) => lesson.steps.flatMap((step) => step.beats.flatMap((beat) => beat.actions));
  ${body}
`], {
  env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: "place_value_compare,place_value_trade,place_value_times_ten" }, cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8",
}));

// (Retired 2026-11-28 with the slot machinery, once the compare card took explicit inputs: the MT-02 shapes on a card
// still on lesson numbers. "MT-02: a number line in section 2 on the card's pair draws on copies of its own", "MT-02,
// attempt 2", "a line on the practice pair is refused", "one copy per problem number", "before the line is drawn, a move
// of the pair is the card's", "the record of earlier sections names the model's number with the line's values", "a move
// of a card's problem number with no picture holding a copy is left out" and "a move of the pair before the line is drawn
// is left out". No tap card takes lesson numbers any more, so no picture names one of a card's numbers to copy.)

// The column card states its own question since 2026-11-28 (no lesson numbers): the chart keeps 8.2 and nothing is copied.
test("PT-15 with a built chart (7 variables): the chart in section 1 keeps 8.2 and the column card in section 2 states its own pair; section 1 compiles exactly as it did alone", () => {
  const result = run(`
    const trade = sp.placeValueTradePlan({ operation: "subtract", numbers: [8.2, 3.75], practice: [6.4, 2.85] });
    const chart = sp.placeValuePlan({ number: 8.2, given: "place_counts", typed: false });
    const chartSection = chart.sections[0];
    chartSection.student_activities = [];
    const plan = (withCard) => ({ ...structuredClone(trade), numbers: structuredClone(chart.numbers), sections: [structuredClone(chartSection), ...(withCard ? [asSection(trade.sections[0], 2)] : [])],
      close: { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] } });
    const alone = compile(plan(false), "zh-CN"), both = compile(plan(true), "zh-CN");
    if (alone.error || both.error) { console.log(JSON.stringify({ error: alone.error ?? both.error })); } else {
      console.log(JSON.stringify({
        sectionOneAlone: JSON.stringify(alone.lesson.steps[0]), sectionOneBoth: JSON.stringify(both.lesson.steps[0]),
        variablesAlone: (alone.lesson.lesson.variables ?? []).map((variable) => variable.as),
        variablesBoth: both.lesson.lesson.variables.map((variable) => variable.as),
        written: actions(both.lesson).filter((action) => action.do === "write").map((action) => action.kind),
        copied: both.view_adjustments.filter((each) => each.reason === "number_copied").map((each) => each.section),
      }));
    }
  `);
  assert.equal(result.error, undefined, JSON.stringify(result.error));
  assert.equal(result.sectionOneBoth, result.sectionOneAlone, "a published section never changes");
  assert.ok(result.variablesAlone.every((alias) => result.variablesBoth.includes(alias)), "the later part only adds variables");
  assert.ok(result.written.includes("place_value_chart") && result.written.includes("place_value_trade"), JSON.stringify(result.written));
  assert.deepEqual(result.copied, []);
});

// Review of #194, B1: a later section is told only the moves the lesson plays, each on the picture that plays it.

// Review of #194, B3: a card that holds a copy (a chart drawn after the column card, on its first number) builds it.
test("a chart drawn after the column card on 8.2 (the card's first number, stated on the card): its moves play on the chart", () => {
  const result = run(`
    const trade = sp.placeValueTradePlan({ operation: "subtract", numbers: [8.2, 3.75], practice: [6.4, 2.85] });
    const chart = sp.placeValuePlan({ number: 8.2, given: "place_counts", typed: false });
    const chartSection = structuredClone(chart.sections[0]);
    chartSection.student_activities = [];
    const compiled = compile({ ...structuredClone(trade), numbers: structuredClone(chart.numbers), sections: [structuredClone(trade.sections[0]), chartSection], close: { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] } });
    if (compiled.error) { console.log(JSON.stringify(compiled)); } else {
      console.log(JSON.stringify({ left: compiled.view_adjustments.filter((each) => each.reason === "animation_left_out").map((each) => each.detail),
        sectionTwo: compiled.lesson.steps[1].beats.flatMap((beat) => beat.actions).filter((action) => action.do === "animate").map((action) => [action.variable, action.value]) }));
    }
  `);
  assert.equal(result.error, undefined, JSON.stringify(result.error));
  assert.deepEqual(result.left, []);
  assert.deepEqual(result.sectionTwo, [["section_02_moment_01_item_01_ones_count", 8], ["section_02_moment_01_item_01_tenths_count", 2]]);
});

// Review of #194, B2: PT-15 as the model wrote it, a pulled-apart chart (14 variables) in section 1 and the column card
// (up to 9 since 2026-11-28: its pair is the section's own, unknown at section 1) in section 2. The card the outline's numbers were written for stays; the chart goes before section 1
// publishes, and section 1 is written again without it, as on main.
test("PT-15 with a pulled-apart chart: the chart and the planned column card cannot fit, so the chart goes before section 1 publishes", () => {
  const result = run(`
    const trade = sp.placeValueTradePlan({ operation: "subtract", numbers: [8.2, 3.75], practice: [6.4, 2.85] });
    const chart = sp.placeValuePlan({ number: 8.2, given: "numeral", typed: false });
    trade.numbers = structuredClone(chart.numbers);
    const chartSection = structuredClone(chart.sections[0]);
    chartSection.student_activities = [];
    const summary = { purpose: "Sum up", moments: [{ narration: "小结。", actions: [{ action: "create", kind: "text", role: "follow_up_explanation", content: { text: "8.2 − 3.75 = 4.45" }, placement: { relation: "new_region" } }] }] };
    const staged = (first) => {
      const compatible = sp.makeSamplePlanModelCompatible({ ...structuredClone(trade), sections: [first, asSection(trade.sections[0], 2), structuredClone(summary)], close: { summary: "Review.", focus: [{ source: "reusable", section: 2, item: 1 }] } });
      const drafts = compatible.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: compatible.version, moments, student_activities }, compatible));
      return { outline: H.stagedOutline(compatible, drafts), drafts };
    };
    const withChart = staged(chartSection);
    const withNote = staged({ purpose: "Zero", reusable_items: [{ kind: "board_item", board_kind: "note" }], moments: [{ narration: "8.2 = 8.20。", actions: [{ action: "create", kind: "note", role: "main_explanation", content: { title: "8.20", items: ["末尾补 0"] }, placement: { relation: "new_region" }, reusable_item: 1 }] }] });
    const requests = [], adjustments = [];
    let error, lesson;
    try {
      lesson = (await api.generateLessonPlanWithModel(async (request) => {
        requests.push(request.label + (request.section ?? ""));
        if (requests.length > 12) throw new Error("too many requests");
        if (request.label === "lesson-plan-bootstrap") return H.bootstrapModelResponse(request, withChart.outline, H.bootstrapSectionFromExact(withChart.outline, withChart.drafts[0]));
        if (request.section === 2) {
          // The section after the chart went: the column card is the outline's first course visual now.
          const draft = structuredClone(withNote.drafts[1]);
          draft.course_visual_creates = { visual_1: draft.course_visual_creates[Object.keys(draft.course_visual_creates)[0]] };
          return JSON.stringify(draft);
        }
        return JSON.stringify(withNote.drafts[request.section - 1]);
      }, { turn_id: "pt15", learner_request: "8.2 − 3.75 怎么算？", language: "zh-CN" }, {
        max_attempts_per_part: 3, on_program_adjustment: (adjustment) => adjustments.push([adjustment.kind, adjustment.section, adjustment.capability ?? null, adjustment.reason, adjustment.detail ?? ""]),
      })).lesson;
    } catch (caught) { error = caught.message.slice(0, 300); }
    console.log(JSON.stringify({ error, requests, removed: adjustments.filter(([kind]) => kind === "visual_removed"),
      written: lesson ? actions(lesson).filter((action) => action.do === "write").map((action) => action.kind) : [] }));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section1", "lesson-plan-section2", "lesson-plan-section3"]);
  assert.equal(result.removed.length, 1);
  assert.deepEqual(result.removed[0].slice(0, 4), ["visual_removed", 1, "place_value_chart", "planned_card_budget"]);
  assert.match(result.removed[0][4], /the lesson holds at most 16 numbers \(OLL\): section 1 uses 14 and the place_value_trade card planned for section 2 needs up to 9/u);
  assert.ok(result.written.includes("place_value_trade") && !result.written.includes("place_value_chart"), JSON.stringify(result.written));
});
