// "Chart first, then words" (owner, 2026-12-07, after the 2B-1 rerun): a section that draws or uses a card whose component
// computes a value (the bar chart's and the dot plot's mean and median, the scatter plot's line of best fit) is written in
// two parts. Its card actions first (the first request writes the outline and section 1's actions only); then the program
// steps each card through them, as the compiler does, and the section's words are asked with what each card computes after
// each action (`section_cards`), whether or not its mark is on. Rows follow the findings' table: 1. a mark on in the
// drawing section; 2. the mark off, the value stated; 3. a later section told the facts; 4. a later section that sets a
// value, told the facts after the set; 5. practice. Every row runs the real generation path from stubbed replies.
import assert from "node:assert/strict";
import test from "node:test";
import Ajv from "ajv";
import { FIRST_PARTY_COMPONENTS, callComponent, componentCardFacts } from "octos-lesson-language";
import { BAR, actionsOf, barArgs, create, d, echo, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

const DOT = "shared/dot_plot@1", SCATTER = "shared/scatter_plot@1", LINE = "shared/line_graph@1", SOLUTION = "math/number_line_solution@1";
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const PRACTICE = { answer_activities: [] };
const ajv = new (Ajv.default ?? Ajv)({ strict: false });

// CB-01's data: twelve breath-holding times (sum 368, mean 30.67, median 30).
const TIMES = [18, 22, 25, 25, 27, 30, 30, 30, 33, 35, 41, 52];
const dotArgs = { values: TIMES.map((value) => ({ value: d(value) })), value_label: "Time", unit: "seconds" };
const dotOutline = () => ({ ...outline([{ feature: "dot_plot" }]), sections: [{ purpose: "Mean and median", reusable_items: [{ kind: "board_item", board_kind: "note" }] }, { purpose: "The outlier" }] });
const dotActions = { moments: [
  { visual_creates: [create(1, dotArgs)] },
  { sets: [set(1, "show_mean", true)] },
  { sets: [set(1, "show_median", true)] },
] };
const dotWords = { moments: [
  { narration: "Let's plot the twelve times.", delivery: "neutral" },
  { narration: "The mean is 30.67 seconds.", delivery: "patient", math_creates: [{ content: { latex: "\\frac{368}{12} \\approx 30.67" } }] },
  { narration: "The median is 30 seconds.", delivery: "careful" },
], reusable_board_creates: { item_1: { moment: 1, timing: "after_speech", content: { title: "Dataset", items: [TIMES.join(", ")] } } } };

// CB-04's data: fertiliser and plant height (y = 1.98x + 6.79). The rerun's section 1 kept the line off and said y = 2x + 6.
const PAIRS = [[2, 11], [4, 15], [5, 16], [7, 21], [8, 22], [10, 27]];
const scatterArgs = { pairs: PAIRS.map(([x, y]) => ({ x: d(x), y: d(y) })), x_label: "Fertiliser (g)", y_label: "Height (cm)" };
const scatterOutline = () => ({ ...outline([{ feature: "scatter_plot" }]), sections: [{ purpose: "The trend", reusable_items: [{ kind: "board_item", board_kind: "math" }] }, { purpose: "Predict" }] });

const TABLE = runScenarios([
  // Row 1: the mark turned on in the section that draws the card.
  { name: "row1_mark_on", keep_requests: true, offered: [DOT], replies: {
    bootstrap: [{ outline: dotOutline(), first_section: dotActions }],
    words_1: [dotWords],
    section_2: [{ moments: [{}] }],
    words_2: [{ moments: [moment("The outlier pulls the mean.")] }],
  } },
  // Row 2: the mark off in the drawing section; the line of best fit is stated all the same, and the board item is required.
  { name: "row2_mark_off", keep_requests: true, offered: [SCATTER], replies: {
    bootstrap: [{ outline: scatterOutline(), first_section: { moments: [{ visual_creates: [create(1, scatterArgs)] }, {}] } }],
    words_1: [{ moments: [moment("Let's plot the data."), moment("The trend.")], reusable_board_creates: { item_1: { moment: 2, content: { latex: "y = 1.98x + 6.79" } } } }],
    section_2: [{ moments: [{}] }],
    words_2: [{ moments: [moment("At 6 g the line gives 18.67 cm.")] }],
  } },
  // Rows 3 and 4: a later section that uses the card is told its facts as it begins (`visuals_for_section`), and one that
  // sets a value is told the facts after the set (`section_cards`).
  { name: "row4_later_set", keep_requests: true, offered: [DOT], replies: {
    bootstrap: [{ outline: dotOutline(), first_section: { moments: [{ visual_creates: [create(1, dotArgs)] }, { sets: [set(1, "show_mean", true)] }] } }],
    words_1: [{ moments: [moment("The times."), moment("The mean.")], reusable_board_creates: { item_1: { moment: 1, content: { title: "Data", items: ["12 times"] } } } }],
    section_2: [{ moments: [{ sets: [set(1, "values.r12.value", 30)] }, {}] }],
    words_2: [{ moments: [moment("Without the outlier."), moment("The mean is now 28.83.")] }],
  } },
  // Row 5: the last section's words request carries its practice, with the card's facts after its actions.
  { name: "row5_practice", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [{ visual_creates: [create(1, barArgs())] }] } }],
    words_1: [{ moments: [moment("The votes.")] }],
    section_2: [{ moments: [{ sets: [set(1, "show_mean", true)] }] }],
    words_2: [{ moments: [moment("The mean is 3.33.")], component_activities: [{ ...set(1, "rows.r1.value", 6), goal: "Make Apple 6.", hints: ["Raise the first bar."] }] }],
  } },
  // No component that computes a value: the first request writes section 1 whole, as before; no words request.
  { name: "no_computing", keep_requests: true, offered: [SOLUTION], replies: {
    bootstrap: [{ outline: outline([{ feature: "number_line_solution" }]), first_section: { moments: [moment("x > 2.", { visual_creates: [create(1, { relation: "x>a", a: d(2) })] })] } }],
    section_2: [{ moments: [moment("Move a.", { sets: [set(1, "a", 3)] })] }],
  } },
  // A computing component offered, section 1 drawing none: section 1's words are asked all the same (the first request
  // wrote none), with no card action stated. (A section 1 with no card gets a board note, as before.)
  { name: "drawn_in_section_2", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart", create: 2 }]), first_section: { moments: [{}] } }],
    words_1: [{ moments: [moment("First, the question.")], reusable_board_creates: { item_1: { moment: 1, content: { title: "Votes", items: ["Apple 4, Pear 2, Plum 4"] } } } }],
    section_2: [{ moments: [{}, {}], course_visual_creates: { visual_1: { moment: 1, content: { parameters: barArgs({ show_mean: true }) } } } }],
    words_2: [{ moments: [moment("The votes and their mean, 3.33."), moment("Compare.")] }],
    practice_2: [{ component_activities: [] }],
  } },
  // The first request's section refused (no moment): section 1 is asked again, still in two parts, with the facts.
  { name: "bootstrap_refused", keep_requests: true, offered: [SCATTER], replies: {
    bootstrap: [{ outline: scatterOutline(), first_section: { moments: [] } }],
    section_1: [{ moments: [{}, { sets: [set(1, "show_best_fit", true)] }], course_visual_creates: { visual_1: { moment: 1, content: { parameters: scatterArgs } } } }],
    words_1: [{ moments: [moment("The data."), moment("Its line.")], reusable_board_creates: { item_1: { moment: 2, content: { latex: "y = 1.98x + 6.79" } } } }],
    section_2: [{ moments: [{}] }],
    words_2: [{ moments: [moment("Predict.")] }],
  } },
  // A words reply the plan cannot take (a moment missing), then a usable one.
  { name: "words_unusable_once", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [{ visual_creates: [create(1, barArgs({ show_median: true }))] }, {}] } }],
    words_1: [{ moments: [moment("The median is 3.")] }, { moments: [moment("The median is 3."), moment("More.")] }],
    section_2: [{ moments: [{}] }],
    words_2: [{ moments: [moment("Next.")] }],
  } },
  // Words never usable in section 1: section 1 is written as one reply, as before chart first, recorded.
  { name: "words_never_usable_1", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [{ visual_creates: [create(1, barArgs())] }, {}] } }],
    words_1: [{ moments: [moment("Only one.")] }],
    section_1: [{ moments: [moment("The votes.", { sets: [set(1, "show_mean", true)] })], course_visual_creates: { visual_1: { moment: 1, content: { parameters: barArgs() } } } }],
    section_2: [{ moments: [{}] }],
    words_2: [{ moments: [moment("Next.")] }],
  } },
  // Words never usable in a later section: that section is written as one reply, recorded; section 1 stays published.
  { name: "words_never_usable_2", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [{ visual_creates: [create(1, barArgs())] }] } }],
    words_1: [{ moments: [moment("The votes.")] }],
    section_2: [{ moments: [{ sets: [set(1, "show_mean", true)] }, {}] }, { moments: [moment("The mean, 3.33.", { sets: [set(1, "show_mean", true)] })] }],
    words_2: [{ moments: [moment("One of two.")] }],
  } },
  // Words whose board writing the plan cannot take (an empty formula), twice: section 1 is written as one reply.
  { name: "words_board_fault", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [{ visual_creates: [create(1, barArgs())] }] } }],
    words_1: [{ moments: [moment("The votes.", { math_creates: [{ content: { latex: "" } }] })] }],
    section_1: [{ moments: [moment("The votes.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: barArgs() } } } }],
    section_2: [{ moments: [{}] }],
    words_2: [{ moments: [moment("Next.")] }],
  } },
  // A set the card refuses in the actions: left out once, never stated, the section kept.
  { name: "refused_set", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [{ visual_creates: [create(1, barArgs())] }, { sets: [set(1, "show_mean", true), set(1, "rows.r9.value", 4)] }] } }],
    words_1: [{ moments: [moment("The votes."), moment("The mean, 3.33.")] }],
    section_2: [{ moments: [{}] }],
    words_2: [{ moments: [moment("Next.")] }],
  } },
  // The line graph computes nothing beyond how many points it draws: its lesson is as before.
  { name: "line_only", keep_requests: true, offered: [LINE], replies: {
    bootstrap: [{ outline: outline([{ feature: "line_graph" }], 1), first_section: { moments: [moment("The points.", { visual_creates: [create(1, { points: [{ label: "A", value: d(1) }, { label: "B", value: d(2) }], value_label: "V" })] })] } }],
    section_1: [PRACTICE],
  } },
]);

const wordsRequest = (row, section) => row.requests.find((request) => request.part === "words" && request.section === section);
const says = (row) => row.final_steps.flatMap((step) => step.beats).map((beat) => beat.say);
const boardText = (row) => JSON.stringify(row.final_steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.do === "write" && action.kind !== "component"));
const factsOf = (card) => componentCardFacts(card).map((fact) => (fact.text ? `${fact.meaning}: ${fact.text}` : fact.meaning));
const plain = (value) => JSON.parse(JSON.stringify(value, (_key, each) => (each && typeof each === "object" && "mantissa" in each ? each.mantissa / 10 ** each.scale : each)));
// The words request's card actions are the compiled lesson's own steps (one source: `routeBDraw`, `routeBSet`).
const asCompiled = (row, section) => row.prefixes.at(-1).component_steps.filter((step) => step.section === section)
  .map(({ moment: at, draw, set: change, timing, facts }) => ({ moment: at, ...(draw ? { draw } : { set: change }), timing: timing ?? "during_speech", computed: facts }));
const asStated = (request) => request.prompt.section_cards.map(({ moment: at, draw, set: change, timing, computed }) => ({ moment: at, ...(draw ? { draw } : { set: change }), timing, computed }));

test("row 1: a mark turned on in the drawing section; the words are written with the chart's mean and median", () => {
  const row = TABLE.row1_mark_on;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.rejected, []);
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "words_1", "section_2", "words_2"]);
  // The first request writes the outline and section 1's card actions only.
  const bootstrap = row.requests[0];
  const moment1 = bootstrap.schema.properties.first_section.properties.moments.items;
  assert.deepEqual(Object.keys(moment1.properties).sort(), ["sets", "visual_creates"]);
  assert.equal(moment1.required, undefined, "a moment with no card action is an empty object");
  assert.equal(ajv.validate(bootstrap.schema, { outline: dotOutline(), first_section: dotActions }), true, JSON.stringify(ajv.errors));
  assert.match(bootstrap.system, /旁白、板书、聚焦和指示在下一次请求中/u);
  assert.doesNotMatch(bootstrap.system, /旁白与对应板书/u);
  // The words request: each card action with what the card computes after it (OLL's facts), as the compiled lesson plays it.
  const request = wordsRequest(row, 1);
  assert.equal(request.prompt.moment_count, 3);
  let card = callComponent({ component: DOT, args: plain(dotArgs) });
  assert.deepEqual(request.prompt.section_cards[0].computed, factsOf(card));
  assert.match(JSON.stringify(request.prompt.section_cards), /the mean of the 12 values drawn[^"]*: 30\.67/u);
  assert.match(JSON.stringify(request.prompt.section_cards), /the median of the 12 values drawn[^"]*: 30"/u);
  assert.deepEqual(request.prompt.section_cards.map(({ moment: at, course_visual: visual, set: change }) => [at, visual, change?.parameter ?? "draw"]), [[1, 1, "draw"], [2, 1, "show_mean"], [3, 1, "show_median"]]);
  assert.deepEqual(asStated(request), asCompiled(row, 1));
  // Its schema: the moments as a list without card actions; the outline's board item required; no practice in section 1.
  const schema = request.schema;
  assert.deepEqual(Object.keys(schema.properties).sort(), ["moments", "reusable_board_creates"]);
  const words = schema.properties.moments.items.properties;
  for (const gone of ["sets", "visual_creates"]) assert.equal(gone in words, false, gone);
  assert.deepEqual(schema.required, ["moments", "reusable_board_creates"]);
  assert.equal(ajv.validate(schema, dotWords), true, JSON.stringify(ajv.errors));
  assert.match(request.system, /section_cards/u);
  // The lesson: the words as written, the card and its sets as the actions wrote them.
  assert.deepEqual(says(row).slice(0, 3), ["Let's plot the twelve times.", "The mean is 30.67 seconds.", "The median is 30 seconds."]);
  assert.match(boardText(row), /30\.67/u);
  assert.deepEqual(row.writes, [{ component: DOT, args: plain(dotArgs) }]);
  assert.deepEqual(row.sets, [{ target: "show_mean", value: true }, { target: "show_median", value: true }]);
  // Section 2 is told the card's facts as it begins, and the words section 1 wrote.
  const section2 = row.requests.find((each) => each.part === "section" && each.section === 2);
  assert.match(JSON.stringify(section2.prompt.visuals_for_section[0].computed), /30\.67/u);
  assert.match(JSON.stringify(section2.prompt.course_and_section), /30\.67/u);
});

test("row 2: the mark off in the drawing section; the line of best fit is stated all the same, the board item required", () => {
  const row = TABLE.row2_mark_off;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "words_1", "section_2", "words_2"]);
  const request = wordsRequest(row, 1);
  assert.equal(request.prompt.section_cards.length, 1);
  assert.equal(request.prompt.section_cards[0].draw.show_best_fit, undefined, "the mark is off");
  assert.ok(request.prompt.section_cards[0].computed.some((fact) => /: y = 1\.98x \+ 6\.79$/u.test(fact)), JSON.stringify(request.prompt.section_cards[0].computed));
  // CB-04's rerun: the first reply was refused for a missing board item; the words schema requires it.
  assert.deepEqual(request.schema.required, ["moments", "reusable_board_creates"]);
  assert.deepEqual(request.schema.properties.reusable_board_creates.required, ["item_1"]);
  assert.match(boardText(row), /1\.98x \+ 6\.79/u);
  assert.deepEqual(asStated(request), asCompiled(row, 1));
});

test("row 3: a later section that uses the card is told its facts as it begins, and asked in two parts", () => {
  const row = TABLE.row1_mark_on;
  const actions = row.requests.find((each) => each.part === "section" && each.section === 2);
  // The actions request: each moment's sets only, no words, no practice.
  assert.deepEqual(Object.keys(actions.schema.properties), ["moments"]);
  assert.deepEqual(Object.keys(actions.schema.properties.moments.items.properties), ["sets"]);
  assert.match(actions.system, /只编写课程目录指定的一节中组件卡片的动作/u);
  const words = wordsRequest(row, 2);
  assert.match(JSON.stringify(words.prompt.visuals_for_section[0].computed), /30\.67/u);
  assert.deepEqual(words.prompt.section_cards, [], "no card action in the section");
  assert.equal(says(row).at(-1), "The outlier pulls the mean.");
});

test("row 4: a later section that sets a value is told the facts after the set", () => {
  const row = TABLE.row4_later_set;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  const request = wordsRequest(row, 2);
  assert.deepEqual(request.prompt.section_cards.map(({ moment: at, set: change }) => [at, change.parameter, change.number]), [[1, "values.r12.value", 30]]);
  // 368/12 as the section begins; 346/12 once the last time is 30.
  assert.match(JSON.stringify(request.prompt.visuals_for_section[0].computed), /when show_mean is on: 30\.67/u);
  assert.ok(request.prompt.section_cards[0].computed.some((fact) => /when show_mean is on: 28\.83$/u.test(fact)), JSON.stringify(request.prompt.section_cards[0].computed));
  assert.deepEqual(asStated(request), asCompiled(row, 2));
  assert.equal(says(row).at(-1), "The mean is now 28.83.");
});

test("row 5: the last section's words request carries its practice, with the card's facts after its actions", () => {
  const row = TABLE.row5_practice;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  const request = wordsRequest(row, 2);
  // What the learner can set, and the card's parameters, as the section begins; what it computes after each action.
  const visual = request.prompt.visuals_for_section[0];
  assert.ok(visual.learner_range["rows.r1.value"]);
  assert.equal(visual.now.show_mean, undefined);
  assert.ok(request.prompt.section_cards[0].computed.some((fact) => /when show_mean is on: 3\.33$/u.test(fact)));
  assert.ok(request.schema.properties.component_activities.items.properties.invitation, "the last section's invitation");
  assert.match(request.system, /component_activities/u);
  assert.deepEqual(row.final_tasks.map((task) => task.completion.kind), ["component_target"]);
  // The section 1 words request after the first request has no practice, as the first request's section had none.
  assert.equal("component_activities" in wordsRequest(row, 1).schema.properties, false);
});

test("a lesson offered no component that computes a value is as before: one reply per section", () => {
  const row = TABLE.no_computing;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_2"]);
  assert.ok("narration" in row.requests[0].schema.properties.first_section.properties.moments.items.properties);
  const line = TABLE.line_only;
  assert.deepEqual(line.calls, ["lesson-plan-bootstrap", "practice_1"]);
  // The list matches OLL: the components whose facts compute more than how many they draw.
  const computing = api.ROUTE_B_COMPONENTS.filter((component) => {
    const definition = definitionOf(component);
    if (!definition.facts) return false;
    const list = definition.signature.find((parameter) => parameter.type === "rows");
    const args = Object.fromEntries(definition.signature.filter((parameter) => parameter.required && parameter.type === "text").map((parameter) => [parameter.name, "x"]));
    args[list.name] = Array.from({ length: 3 }, (_unused, index) => Object.fromEntries(list.rows.fields.filter((field) => field.required)
      .map((field) => [field.name, field.type === "text" ? `r${index}` : field.name === "x" ? index + 1 : index + 2])));
    return componentCardFacts(callComponent({ component, args })).some((fact) => fact.name !== "drawn");
  });
  assert.deepEqual([...api.ROUTE_B_COMPUTING].sort(), computing.sort());
});

test("a computing component offered, section 1 drawing none: section 1's words are asked, with no card action", () => {
  const row = TABLE.drawn_in_section_2;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "words_1", "section_2", "words_2", "practice_2"]);
  assert.deepEqual(wordsRequest(row, 1).prompt.section_cards, []);
  assert.deepEqual(wordsRequest(row, 1).schema.required, ["moments", "reusable_board_creates"]);
  const later = wordsRequest(row, 2);
  assert.deepEqual(later.prompt.section_cards.map(({ moment: at, course_visual: visual, draw }) => [at, visual, draw.show_mean]), [[1, 1, true]]);
  assert.match(JSON.stringify(later.prompt.section_cards[0].computed), /: 3\.33/u);
  assert.equal(says(row).at(-2), "The votes and their mean, 3.33.");
});

test("the first request's section refused: section 1 is asked again in two parts, with the facts", () => {
  const row = TABLE.bootstrap_refused;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "words_1", "section_2", "words_2"]);
  const actions = row.requests.find((each) => each.part === "section" && each.section === 1);
  assert.deepEqual(Object.keys(actions.schema.properties).sort(), ["course_visual_creates", "moments"]);
  const request = wordsRequest(row, 1);
  assert.ok(request.prompt.section_cards[1].computed.some((fact) => /: y = 1\.98x \+ 6\.79$/u.test(fact)));
  // Section 1 asked again has its practice, as its section request has.
  assert.ok("answer_activities" in request.schema.properties);
  assert.deepEqual(asStated(request), asCompiled(row, 1));
});

test("a words reply the plan cannot take is asked once more with its error, and the next one is used", () => {
  const row = TABLE.words_unusable_once;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "words_1", "words_1", "section_2", "words_2"]);
  assert.equal(row.rejected.length, 1);
  assert.match(row.rejected[0].message, /expected 2 moments \(moment_count\)/u);
  assert.ok(row.requests.filter((request) => request.part === "words")[1].prompt.previous_validation_error);
  assert.equal(says(row)[0], "The median is 3.");
});

test("words never usable: the section is written as one reply, as before chart first, recorded; the lesson is kept", () => {
  const first = TABLE.words_never_usable_1;
  assert.equal(first.error, undefined, JSON.stringify(first.error));
  assert.deepEqual(first.calls, ["lesson-plan-bootstrap", "words_1", "words_1", "section_1", "section_2", "words_2"]);
  const oneReply = first.requests.find((each) => each.part === "section" && each.section === 1);
  assert.ok("narration" in oneReply.schema.properties.moments.items.properties, "the section request as before");
  assert.equal(oneReply.prompt.previous_validation_error, undefined);
  assert.deepEqual(first.adjustments.filter((each) => each.kind === "narration_not_asked").map((each) => each.reason), ["narration_not_usable"]);
  assert.equal(says(first)[0], "The votes.");
  const later = TABLE.words_never_usable_2;
  assert.equal(later.error, undefined, JSON.stringify(later.error));
  assert.deepEqual(later.calls, ["lesson-plan-bootstrap", "words_1", "section_2", "words_2", "words_2", "section_2"]);
  assert.equal(later.prefixes[0].sections, 1, "section 1 published");
  assert.deepEqual(later.adjustments.filter((each) => each.kind === "narration_not_asked").map((each) => each.reason), ["narration_not_usable"]);
  assert.equal(says(later).at(-1), "The mean, 3.33.");
});

test("a fault in the words' board writing is the words': asked once more, then the section as one reply", () => {
  const row = TABLE.words_board_fault;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "words_1", "words_1", "section_1", "section_2", "words_2"]);
  assert.match(row.rejected[0].path, /content\.latex$/u);
  assert.deepEqual(row.adjustments.filter((each) => each.kind === "narration_not_asked").map((each) => each.reason), ["narration_not_usable"]);
  assert.equal(says(row)[0], "The votes.");
});

test("a set the card refuses is left out once, never stated to the words request", () => {
  const row = TABLE.refused_set;
  assert.equal(row.error, undefined, JSON.stringify(row.error));
  assert.deepEqual(wordsRequest(row, 1).prompt.section_cards.map(({ set: change }) => change?.parameter ?? "draw"), ["draw", "show_mean"]);
  assert.deepEqual(row.sets, [{ target: "show_mean", value: true }]);
  assert.equal(row.adjustments.filter((each) => each.kind === "component_set_left_out").length, 1, JSON.stringify(row.adjustments));
});

test("both new request shapes stay within the provider's budget", () => {
  for (const name of ["row1_mark_on", "row5_practice", "bootstrap_refused"]) {
    for (const request of TABLE[name].requests) assert.ok(api.inlinedSchemaBytes(request.schema) <= api.PROVIDER_SCHEMA_BUDGET_BYTES, `${name} ${request.part} ${request.section}`);
  }
});

test("echo: a section's words and actions put back together are the section as one reply wrote it", () => {
  const section = { moments: [moment("A.", { visual_creates: [create(1, barArgs())], note_creates: [{ reusable_item: 1, content: { title: "T", items: ["x"] } }] }), moment("B.", { sets: [set(1, "show_mean", true)] })] };
  assert.deepEqual(actionsOf(section), { moments: [{ visual_creates: section.moments[0].visual_creates }, { sets: section.moments[1].sets }] });
  assert.deepEqual(echo(section), { moments: [{ narration: "A.", delivery: "neutral" }, { narration: "B.", delivery: "neutral" }], reusable_board_creates: { item_1: { moment: 1, content: { title: "T", items: ["x"] } } } });
});
