// A section that turns on a computed mark on a card it draws (owner, 2026-12-07, after the 2B-1 confirming run): the
// section's reply wrote the card and its narration together, before the card's values existed (CB-01 said a mean of 30
// where the chart shows 30.67; CB-04 wrote y = 2x + 7 where the chart shows 1.98x + 6.79). The cards stay as written;
// their draws and sets are stated with what the card computes after each, and the section's narration and board writing
// are asked with them. Every row runs the real generation path from stubbed replies, with no model call.
import assert from "node:assert/strict";
import test from "node:test";
import Ajv from "ajv";
import { FIRST_PARTY_COMPONENTS, callComponent, componentCardFacts, planLessonSet } from "octos-lesson-language";
import { BAR, barArgs, create, d, echo, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

const DOT = "shared/dot_plot@1", SCATTER = "shared/scatter_plot@1";
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const factsOf = (card) => componentCardFacts(card).map((fact) => (fact.text ? `${fact.meaning}: ${fact.text}` : fact.meaning));
const PRACTICE = { answer_activities: [] };

// CB-01's data: twelve breath-holding times (sum 368, mean 30.67, median 30).
const TIMES = [18, 22, 25, 25, 27, 30, 30, 30, 33, 35, 41, 52];
const dotArgs = { values: TIMES.map((value) => ({ value: d(value) })), value_label: "Time", unit: "seconds" };
const dotFirst = { moments: [
  moment("Let's plot the twelve times.", { visual_creates: [create(1, dotArgs)], note_creates: [{ timing: "after_speech", reusable_item: 1, content: { title: "Dataset", items: [TIMES.join(", ")] } }] }),
  moment("The mean is 30 seconds.", { math_creates: [{ content: { latex: "\\frac{360}{12} = 30" } }], sets: [set(1, "show_mean", true)] }),
  moment("The median is 28.5 seconds.", { sets: [set(1, "show_median", true)] }),
] };
const dotOutline = () => ({ ...outline([{ feature: "dot_plot" }]), sections: [{ purpose: "Mean and median", reusable_items: [{ kind: "board_item", board_kind: "note" }] }, { purpose: "The outlier" }] });
const dotNarration = { moments: {
  moment_1: { narration: "Let's plot the twelve times.", delivery: "neutral" },
  moment_2: { narration: "The mean is 30.67 seconds.", delivery: "patient", math_creates: [{ content: { latex: "\\frac{368}{12} \\approx 30.67" } }] },
  moment_3: { narration: "The median is 30 seconds.", delivery: "careful" },
}, reusable_board_creates: { item_1: { moment: 1, timing: "after_speech", content: { title: "Dataset", items: [TIMES.join(", ")] } } } };

// CB-04's data: fertiliser and plant height, the line of best fit turned on in moment 2 (y = 1.98x + 6.79).
const PAIRS = [[2, 11], [4, 15], [5, 16], [7, 21], [8, 22], [10, 27]];
const scatterArgs = { pairs: PAIRS.map(([x, y]) => ({ x: d(x), y: d(y) })), x_label: "Fertiliser (g)", y_label: "Height (cm)" };
const scatterFirst = { moments: [
  moment("Let's plot the data.", { visual_creates: [create(1, scatterArgs)] }),
  moment("The line of best fit.", { sets: [set(1, "show_best_fit", true)] }),
  moment("It is y = 2x + 7.", { math_creates: [{ reusable_item: 1, content: { latex: "y = 2x + 7" } }] }),
] };
const scatterOutline = () => ({ ...outline([{ feature: "scatter_plot" }]), sections: [{ purpose: "The fit", reusable_items: [{ kind: "board_item", board_kind: "math" }] }, { purpose: "Predict" }] });

const TABLE = runScenarios([
  { name: "dot_marks_in_section_1", keep_requests: true, offered: [DOT], replies: {
    bootstrap: [{ outline: dotOutline(), first_section: dotFirst }],
    narration_1: [dotNarration],
    section_2: [{ moments: [moment("The outlier pulls the mean.")] }],
  } },
  { name: "scatter_best_fit_in_section_1", keep_requests: true, offered: [SCATTER], replies: {
    bootstrap: [{ outline: scatterOutline(), first_section: scatterFirst }],
    narration_1: [{ moments: {
      moment_1: { narration: "Let's plot the data.", delivery: "neutral" },
      moment_2: { narration: "The line of best fit.", delivery: "neutral" },
      moment_3: { narration: "Its legend reads y = 1.98x + 6.79.", delivery: "emphatic" },
    }, reusable_board_creates: { item_1: { moment: 3, content: { latex: "y = 1.98x + 6.79" } } } }],
    section_2: [{ moments: [moment("Predict at 6 g.")] }],
  } },
  // No computed mark in the section that draws the card: no narration request, the section as written.
  { name: "no_mark", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [moment("The votes.", { visual_creates: [create(1, barArgs())] })] } }],
    section_2: [{ moments: [moment("The mean.", { sets: [set(1, "show_mean", true)] })] }],
  } },
  // A card drawn in section 2 with its mean on in its arguments: section 2's narration is asked.
  { name: "drawn_in_section_2", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart", create: 2 }]),
      first_section: { moments: [moment("First, the question.", { note_creates: [{ reusable_item: 1, content: { title: "Question", items: ["Which fruit?"] } }] })] } }],
    section_2: [{ moments: [moment("The votes and their mean, 3."), moment("Compare.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: barArgs({ show_mean: true }) } } } }],
    narration_2: [{ moments: { moment_1: { narration: "The votes and their mean, 3.33.", delivery: "neutral" }, moment_2: { narration: "Compare.", delivery: "neutral" } } }],
    practice_2: [{ component_activities: [] }],
  } },
  // The same, with a narration reply never usable: section 2 kept as its first reply compiled.
  { name: "drawn_in_section_2_unusable_always", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart", create: 2 }]),
      first_section: { moments: [moment("First, the question.", { note_creates: [{ reusable_item: 1, content: { title: "Question", items: ["Which fruit?"] } }] })] } }],
    section_2: [{ moments: [moment("The votes and their mean, 3."), moment("Compare.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: barArgs({ show_mean: true }) } } } }],
    narration_2: Array.from({ length: 4 }, () => ({ moments: { moment_1: { narration: "The votes and their mean, 3.33.", delivery: "neutral" } } })),
    practice_2: [{ component_activities: [] }],
  } },
  // A set the card refuses in the drawing section is left out once, never stated, never back after the narration.
  { name: "refused_set", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [
      moment("The votes.", { visual_creates: [create(1, barArgs())] }),
      moment("The mean.", { sets: [set(1, "show_mean", true), set(1, "rows.r9.value", 4)] }),
    ] } }],
    narration_1: [echo({ moments: [moment("The votes."), moment("The mean, 3.33.")] })],
    section_2: [{ moments: [moment("Next.")] }],
  } },
  // A drawing section of more moments than the narration request's schema budget holds keeps its narration, recorded.
  { name: "too_many_moments", offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [
      moment("The votes.", { visual_creates: [create(1, barArgs({ show_mean: true }))] }),
      ...Array.from({ length: 11 }, (_unused, index) => moment(`Step ${index + 1}.`)),
    ] } }],
    section_2: [{ moments: [moment("Next.")] }],
  } },
  // A value set before the mark and one after it, in the drawing section: each action is stated with the card as it then stands.
  { name: "facts_per_step", keep_requests: true, offered: [DOT], replies: {
    bootstrap: [{ outline: { ...outline([{ feature: "dot_plot" }]), sections: [{ purpose: "Mean" }, { purpose: "Next" }] }, first_section: { moments: [
      moment("The times.", { visual_creates: [create(1, dotArgs)] }),
      moment("One time changes.", { sets: [set(1, "values.r12.value", 36)] }),
      moment("The mean.", { sets: [set(1, "show_mean", true)] }),
      moment("Another changes.", { sets: [set(1, "values.r1.value", 30)] }),
    ] } }],
    narration_1: [echo({ moments: [moment("The times."), moment("One time changes."), moment("The mean."), moment("Another changes.")] })],
    section_2: [{ moments: [moment("Next.")] }],
  } },
  // A narration reply the plan never takes: asked once more with its error, then the section as its first reply compiled.
  { name: "narration_unusable_always", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [moment("The votes.", { visual_creates: [create(1, barArgs({ show_median: true }))] }), moment("More.")] } }],
    narration_1: Array.from({ length: 4 }, () => ({ moments: { moment_1: { narration: "The median is 3.", delivery: "neutral" } } })),
    section_2: [{ moments: [moment("Next.")] }],
  } },
  // An unusable narration reply (a moment missing) is asked again with its error; the next one is used.
  { name: "narration_unusable_once", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [moment("The votes.", { visual_creates: [create(1, barArgs({ show_median: true }))] }), moment("More.")] } }],
    narration_1: [{ moments: { moment_1: { narration: "The median is 3.", delivery: "neutral" } } }, echo({ moments: [moment("The median is 3."), moment("More.")] })],
    section_2: [{ moments: [moment("Next.")] }],
  } },
]);

const narrationRequest = (row, section = 1) => row.requests.find((request) => request.part === "narration" && request.section === section);
const says = (row) => row.final_steps.flatMap((step) => step.beats).map((beat) => beat.say);
const boardText = (row) => JSON.stringify(row.final_steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.do === "write" && action.kind !== "component"));

test("a section drawing a card that turns on its mean and median is asked for its narration with the chart's values", () => {
  const row = TABLE.dot_marks_in_section_1;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.rejected, []);
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "narration_1", "section_2"]);
  // The cards' actions as the compiled section plays them, each with what the card computes after it (OLL's facts).
  let card = callComponent({ component: DOT, args: JSON.parse(JSON.stringify(dotArgs, (_key, value) => (value && typeof value === "object" && "mantissa" in value ? value.mantissa / 10 ** value.scale : value))) });
  const drawnFacts = factsOf(card);
  card = planLessonSet(definitionOf(DOT), card, "show_mean", true).card;
  const meanFacts = factsOf(card);
  card = planLessonSet(definitionOf(DOT), card, "show_median", true).card;
  const request = narrationRequest(row);
  assert.deepEqual(request.prompt.section_cards, [
    { moment: 1, course_visual: 1, component: "dot_plot", draw: callComponent({ component: DOT, args: { values: TIMES.map((value) => ({ value })), value_label: "Time", unit: "seconds" } }).lesson_args, timing: "during_speech", computed: drawnFacts },
    { moment: 2, course_visual: 1, component: "dot_plot", set: { parameter: "show_mean", on: true }, timing: "during_speech", computed: meanFacts },
    { moment: 3, course_visual: 1, component: "dot_plot", set: { parameter: "show_median", on: true }, timing: "during_speech", computed: factsOf(card) },
  ]);
  assert.match(JSON.stringify(request.prompt.section_cards), /the mean of the 12 values drawn[^"]*: 30\.67/u);
  assert.match(JSON.stringify(request.prompt.section_cards), /the median of the 12 values drawn[^"]*: 30"/u);
  // No first-draft narration or board writing in the request.
  assert.doesNotMatch(JSON.stringify(request), /28\.5|360|The mean is 30 seconds/u);
  // The schema: one moment per moment written, each required, no sets; the outline's board item.
  const schema = request.schema;
  assert.deepEqual(schema.properties.moments.required, ["moment_1", "moment_2", "moment_3"]);
  assert.equal("sets" in schema.properties.moments.properties.moment_1.properties, false);
  assert.deepEqual(schema.properties.reusable_board_creates.required, ["item_1"]);
  assert.ok(api.inlinedSchemaBytes(schema) <= api.PROVIDER_SCHEMA_BUDGET_BYTES);
  // The reply validates against the schema the request sent (Ajv).
  assert.equal(new (Ajv.default ?? Ajv)({ strict: false }).validate(schema, dotNarration), true);
  // The lesson: the narration and board writing as the narration reply wrote them; the card and its sets as section 1 wrote them.
  assert.deepEqual(says(row).slice(0, 3), ["Let's plot the twelve times.", "The mean is 30.67 seconds.", "The median is 30 seconds."]);
  assert.match(boardText(row), /30\.67/u);
  assert.doesNotMatch(boardText(row), /360/u);
  assert.deepEqual(row.writes, [{ component: DOT, args: { values: TIMES.map((value) => ({ value })), value_label: "Time", unit: "seconds" } }]);
  assert.deepEqual(row.sets, [{ target: "show_mean", value: true }, { target: "show_median", value: true }]);
  // Section 2 is told the section as it now is: the narration's values, not the first draft's.
  const section2 = row.requests.find((each) => each.part === "section" && each.section === 2);
  assert.doesNotMatch(JSON.stringify(section2.prompt.course_and_section), /28\.5|The mean is 30 seconds/u);
  assert.match(JSON.stringify(section2.prompt.course_and_section), /30\.67/u);
});

test("CB-04's shape: the line of best fit turned on in section 1; the board writes the legend's equation", () => {
  const row = TABLE.scatter_best_fit_in_section_1;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "narration_1", "section_2"]);
  const cards = narrationRequest(row).prompt.section_cards;
  assert.deepEqual(cards.map(({ moment: at, draw, set: change }) => [at, draw ? "draw" : change.parameter]), [[1, "draw"], [2, "show_best_fit"]]);
  assert.ok(cards[1].computed.some((fact) => /: y = 1\.98x \+ 6\.79$/u.test(fact)), JSON.stringify(cards[1].computed));
  assert.match(boardText(row), /1\.98x \+ 6\.79/u);
  assert.doesNotMatch(boardText(row), /2x \+ 7/u);
  assert.equal(says(row)[2], "Its legend reads y = 1.98x + 6.79.");
});

test("a section that turns on no computed mark on a card it draws is unchanged: no narration request", () => {
  const row = TABLE.no_mark;
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_2"]);
  assert.equal(row.requests.some((request) => request.part === "narration"), false);
  // Section 2 turns the mean on a card section 1 drew: it is told the card's facts (decision 4 (a)), and asks nothing more.
  assert.ok(row.requests[1].prompt.visuals_for_section[0].computed.length > 0);
});

test("a card drawn in a later section with a mark on in its arguments: that section's narration is asked", () => {
  const row = TABLE.drawn_in_section_2;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  // The card first drawn in the last section then has its practice-only request (Phase 2A), as before.
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_2", "narration_2", "practice_2"]);
  const request = narrationRequest(row, 2);
  assert.deepEqual(request.prompt.section_cards.map(({ moment: at, course_visual: visual, draw }) => [at, visual, draw.show_mean]), [[1, 1, true]]);
  assert.match(JSON.stringify(request.prompt.section_cards[0].computed), /: 3\.33/u);
  // As a later section's request: the earlier sections' record and the same system lines after the narration's.
  assert.ok(request.prompt.course_and_section.previous_sections);
  assert.match(request.system, /section_cards/u);
  assert.equal(says(row).at(-2), "The votes and their mean, 3.33.");
});

test("a set the drawing section's card refuses is left out once, never stated to the narration, never back after it", () => {
  const row = TABLE.refused_set;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "narration_1", "section_2"]);
  assert.deepEqual(narrationRequest(row).prompt.section_cards.map(({ set: change }) => change?.parameter ?? "draw"), ["draw", "show_mean"]);
  assert.deepEqual(row.sets, [{ target: "show_mean", value: true }]);
  assert.equal(row.adjustments.filter((each) => each.kind === "component_set_left_out").length, 1, JSON.stringify(row.adjustments));
});

test("each card action is stated with the card as it stands after it: a value set before the mark and after it", () => {
  const row = TABLE.facts_per_step;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  const cards = narrationRequest(row).prompt.section_cards;
  assert.deepEqual(cards.map(({ moment: at, set: change }) => [at, change?.parameter ?? "draw"]), [[1, "draw"], [2, "values.r12.value"], [3, "show_mean"], [4, "values.r1.value"]]);
  const mean = (step) => step.computed.find((fact) => fact.startsWith("the mean")).split(": ").at(-1);
  // 368/12; 352/12 once the last time is 36 (the mark then shows it); 364/12 once the first time is 30.
  assert.deepEqual(cards.map(mean), ["30.67", "29.33", "29.33", "30.33"]);
  // The moments lowered as written: a moment whose only action is a set gets no program focus.
  assert.equal(row.final_steps[0].beats.flatMap((beat) => beat.actions).some((action) => action.do === "focus"), false);
  assert.deepEqual(row.sets.map((each) => each.target), ["values.r12.value", "show_mean", "values.r1.value"]);
});

test("a narration reply the plan never takes: asked twice, then section 1 is kept as its first reply compiled, recorded", () => {
  const row = TABLE.narration_unusable_always;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "narration_1", "narration_1", "section_2"]);
  assert.equal(row.rejected.length, 2);
  assert.ok(row.requests.filter((request) => request.part === "narration")[1].prompt.previous_validation_error);
  // The first reply's words and card, as before this change.
  assert.deepEqual(says(row).slice(0, 2), ["The votes.", "More."]);
  assert.deepEqual(row.writes.map((each) => each.args.show_median), [true]);
  const record = row.adjustments.filter((each) => each.kind === "narration_not_asked");
  assert.deepEqual(record.map((each) => each.reason), ["narration_not_usable"]);
  assert.match(record[0].detail, /moments\[1\]/u);
});

test("a later section's narration reply never usable: asked twice, then the section is kept as its first reply compiled, recorded", () => {
  const row = TABLE.drawn_in_section_2_unusable_always;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_2", "narration_2", "narration_2", "practice_2"]);
  assert.equal(row.rejected.length, 2);
  assert.equal(says(row).at(-2), "The votes and their mean, 3.");
  const record = row.adjustments.filter((each) => each.kind === "narration_not_asked");
  assert.deepEqual(record.map((each) => each.reason), ["narration_not_usable"]);
  assert.match(record[0].detail, /moments\[1\]/u);
});

test("an unusable narration reply is asked again with its error, and the next one is used", () => {
  const row = TABLE.narration_unusable_once;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "narration_1", "narration_1", "section_2"]);
  assert.equal(row.rejected.length, 1);
  const again = row.requests.filter((request) => request.part === "narration")[1];
  assert.ok(again.prompt.previous_validation_error);
  assert.equal(says(row)[0], "The median is 3.");
});

test("a drawing section past the narration schema's budget keeps its narration as written, recorded", () => {
  const row = TABLE.too_many_moments;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_2"]);
  assert.deepEqual(row.adjustments.filter((each) => each.kind === "narration_not_asked").map((each) => each.reason), ["narration_schema_over_budget"]);
});

test("the computed marks are the switches that show what OLL's facts compute", () => {
  // Every mark is a switch of some component, and every component whose facts compute a mean, median or best fit has its mark.
  const mark = { mean: "show_mean", median: "show_median", best_fit: "show_best_fit" };
  const switches = new Set(api.ROUTE_B_COMPONENTS.flatMap((component) => definitionOf(component).signature.filter((parameter) => parameter.type === "boolean").map((parameter) => parameter.name)));
  for (const name of api.ROUTE_B_COMPUTED_MARKS) assert.ok(switches.has(name), name);
  assert.deepEqual([...api.ROUTE_B_COMPUTED_MARKS].sort(), Object.values(mark).sort());
  for (const component of api.ROUTE_B_COMPONENTS) {
    const definition = definitionOf(component);
    if (!definition.facts) continue;
    const args = { ...Object.fromEntries(definition.signature.filter((parameter) => parameter.required && parameter.type === "text").map((parameter) => [parameter.name, "x"])) };
    const list = definition.signature.find((parameter) => parameter.type === "rows");
    if (!list) continue;
    args[list.name] = Array.from({ length: Math.max(2, list.allowed?.min_rows ?? 2) }, (_unused, index) => Object.fromEntries(list.rows.fields.filter((field) => field.required)
      .map((field) => [field.name, field.type === "text" ? `r${index}` : field.name === "x" ? index + 1 : index + 2])));
    const names = componentCardFacts(callComponent({ component, args })).map((fact) => fact.name).filter((name) => name in mark);
    for (const name of names) assert.ok(definition.signature.some((parameter) => parameter.name === mark[name]), `${component} ${name}`);
  }
});

test("the narration request's schema stays within the provider's budget for a long section", () => {
  // The request as sent for CB-01's three moments, and each further moment as one more copy of a moment's schema.
  const schema = narrationRequest(TABLE.dot_marks_in_section_1).schema;
  const base = api.inlinedSchemaBytes(schema);
  const perMoment = api.inlinedSchemaBytes({ ...schema, properties: { ...schema.properties, moments: { ...schema.properties.moments, properties: { ...schema.properties.moments.properties, moment_4: schema.properties.moments.properties.moment_1 } } } }) - base;
  const most = 3 + Math.floor((api.PROVIDER_SCHEMA_BUDGET_BYTES - base) / perMoment);
  assert.ok(most >= 10, `${base} B for 3 moments, ${perMoment} B a moment: at most ${most} moments`);
});
