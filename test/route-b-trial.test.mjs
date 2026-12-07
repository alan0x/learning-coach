// The route B trial (OLL decision 0032, Phase 1 step 5; owner, 2026-12-06). Off by default: with LEARNING_COACH_ROUTE_B
// unset every request is as before (test/request-hashes passes unchanged). On, the lesson is offered route B components
// only; the model writes component calls and sets; Coach checks them with OLL's own checks and passes them to OLL as
// written. The free table below runs each request and reply combination through the real generation path from stubbed
// replies (no model call) and records its outcome: passed unchanged, one more call, the picture withdrawn with the
// lesson kept, or a set left out (recorded). No row ends with the lesson lost.
// Every well-formed reply validates against the provider schema of the request it answers (checked with Ajv,
// 2026-12-06); the fault rows (a missing or unknown argument, text for a number, a set on an undrawn card, `sets` with
// the trial off) do not, by design: they test Coach's own checks behind the schema.
import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { BAR, SOLUTION, barArgs, create, d, echo, keyed, moment, outline, runScenarios, set, solutionArgs } from "./route-b-scenarios.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

test("on by default (Phase 2A); a `sets` field is unknown in a lesson not of the route B protocol; =0 is the kill switch", () => {
  assert.equal(api.ROUTE_B_ON, true);
  assert.deepEqual(api.ROUTE_B_OFFERED, [...api.ROUTE_B_COMPONENTS]);
  for (const component of api.ROUTE_B_COMPONENTS) {
    // Both families in one registry; the legacy offer and the legacy names stay legacy.
    assert.ok(component in api.LESSON_PLAN_CAPABILITY_REGISTRY);
    assert.ok(api.RECIPE_SCHEMA_PROPERTIES[component]);
    assert.equal(api.OFFERED_RECIPES.includes(component), false);
    assert.equal(api.LESSON_PLAN_CAPABILITY_NAMES.includes(component), false);
  }
  // A lesson offered no route B component (here none at all): `sets` is not a field of its sections.
  const legacy = runScenarios([{
    name: "sets_in_a_legacy_lesson", offered: [],
    replies: { bootstrap: [{ outline: { ...outline([], 1), course_visuals: undefined }, first_section: { moments: [moment("A", { sets: [], note_creates: [{ reusable_item: 1, content: { title: "Note", items: ["x"] } }] })] } }], section_1: [{ moments: [moment("A")], reusable_board_creates: { item_1: { moment: 1, content: { title: "Note", items: ["x"] } } } }, { answer_activities: [] }] },
  }], {}).sets_in_a_legacy_lesson;
  assert.ok(legacy.rejected.some((each) => each.code === "LESSON_PLAN_UNKNOWN_FIELD" && /sets/u.test(each.path)), JSON.stringify(legacy.rejected));
  // The kill switch: no route B component anywhere, and the offer is the legacy catalog's (pickComponents).
  const off = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
    const api = await import(${JSON.stringify(new URL("../lesson-plan.js", import.meta.url).href)});
    console.log(JSON.stringify({ on: api.ROUTE_B_ON, offered: api.ROUTE_B_OFFERED, registry: Object.keys(api.LESSON_PLAN_CAPABILITY_REGISTRY),
      scope: api.componentScopeFor({ bar_chart: 0.9, number_line_solution: 0.6, function_plot: 0.3 }) }));`], { env: { ...process.env, LEARNING_COACH_ROUTE_B: "0" }, encoding: "utf8" }));
  assert.equal(off.on, false);
  assert.deepEqual(off.offered, []);
  assert.deepEqual(off.registry, [...api.OFFERED_RECIPES]);
  assert.deepEqual(off.scope, api.pickComponents({ bar_chart: 0.9, number_line_solution: 0.6, function_plot: 0.3 }, api.OFFERED_RECIPES));
  assert.deepEqual(off.scope.picked.map(({ component }) => component), ["number_line_solution", "function_plot"]);
});

test("Jev's offer rule: a route B component's line is read as its score; a legacy line picks nothing", () => {
  const scores = api.routeBScores({ bar_chart: 0.3, number_line_solution: 0.1, function_plot: 0.9, none: 0.2 });
  assert.deepEqual(scores, { [BAR]: 0.3, [SOLUTION]: 0.1, function_plot: 0.9, none: 0.2 });
  // With only route B components offered, the bar chart is picked though a legacy component scored higher.
  const scope = api.pickComponents ? api.pickComponents(scores, [...api.ROUTE_B_COMPONENTS]) : undefined;
  if (scope) {
    assert.deepEqual(scope.picked.map(({ component }) => component), [BAR, SOLUTION]);
    assert.deepEqual(scope.ignored_not_offered, ["function_plot"]);
  }
});

// A two-section bar chart lesson: section 1 draws it and sets it; section 2 sets it again.
const barLesson = (first, second) => ({
  offered: [BAR],
  // A section 1 that turns the mean or median on is asked for its narration with the chart's values: written again as it was.
  replies: { bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: first }], narration_1: [echo(first)], section_2: Array.isArray(second) ? second : [second] },
});
const drawn = { moments: [moment("Here are the votes.", { visual_creates: [create(1, barArgs())] })] };
const laterSet = (...sets) => ({ moments: [moment("Watch the bar.", { sets })] });
// A one-section lesson; its one practice-only request is answered with no question.
const PRACTICE = { answer_activities: [] };
const oneSection = (component, feature, first) => ({
  offered: [component], replies: { bootstrap: [{ outline: outline([{ feature }], 1), first_section: first }], narration_1: [echo(first)], section_1: [PRACTICE] },
});

const TABLE = runScenarios([
  { name: "bar", keep_requests: true, ...barLesson({ moments: [
    moment("One bar first.", { visual_creates: [create(1, barArgs({ shown: 1 }))] }),
    moment("Now all of them, with the mean.", { sets: [set(1, "shown", 3), set(1, "show_mean", true)] }),
  ] }, laterSet(set(1, "rows.r2.value", 7))) },
  { name: "both", keep_requests: true, offered: [BAR, SOLUTION], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "bar_chart" }, { feature: "number_line_solution", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Two pictures.", { visual_creates: [keyed(1, "bar_chart", barArgs()), keyed(2, "number_line_solution", solutionArgs())] })] },
  }] } },
  // The call's own faults (section 1): a missing required argument is asked for once; one that stays wrong takes the
  // picture out of a new outline; an unknown argument or a wrong type is refused by name.
  { name: "missing_then_given", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [moment("A", { visual_creates: [create(1, { value_label: "Votes" })] })] } }],
    visual_parameters: [{ parameters: barArgs() }], section_2: [laterSet()],
  } },
  { name: "unknown_argument", ...barLesson({ moments: [moment("A", { visual_creates: [create(1, barArgs({ colour: "red" }))] })] }, laterSet()),
    replies: { ...barLesson({ moments: [moment("A", { visual_creates: [create(1, barArgs({ colour: "red" }))] })] }, laterSet()).replies,
      section_1: [{ moments: [moment("A")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: barArgs() } } } }] } },
  { name: "text_for_a_number", ...barLesson({ moments: [moment("A", { visual_creates: [create(1, { rows: [{ label: "A", value: "three" }], value_label: "V" })] })] }, laterSet()),
    replies: { ...barLesson({ moments: [moment("A", { visual_creates: [create(1, { rows: [{ label: "A", value: "three" }], value_label: "V" })] })] }, laterSet()).replies,
      section_1: [{ moments: [moment("A")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: barArgs() } } } }] } },
  { name: "later_create_stays_wrong", offered: [BAR], replies: {
    bootstrap: [{ outline: { ...outline([{ feature: "bar_chart", create: 2 }]), sections: [{ purpose: "S1", reusable_items: [{ kind: "board_item", board_kind: "note" }] }, { purpose: "S2" }] },
      first_section: { moments: [moment("A", { note_creates: [{ reusable_item: 1, content: { title: "Note", items: ["Votes"] } }] })] } }],
    section_2: [
      { moments: [moment("C")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: { value_label: "V" } } } } },
      { moments: [moment("C")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: { value_label: "V" } } } } },
      { moments: [moment("C, told the chart is gone.")] },
    ],
  } },
  // The solution line's own rule: b only with a two-bound form; a > b is a valid interval (decision 2).
  { name: "one_bound_with_b", ...oneSection(SOLUTION, "number_line_solution", { moments: [moment("A", { visual_creates: [create(1, { relation: "x>a", a: d(2), b: d(4) })] })] }) },
  { name: "two_bounds_without_b", ...oneSection(SOLUTION, "number_line_solution", { moments: [moment("A", { visual_creates: [create(1, { relation: "a<x<b", a: d(2) })] })] }),
    replies: { ...oneSection(SOLUTION, "number_line_solution", { moments: [moment("A", { visual_creates: [create(1, { relation: "a<x<b", a: d(2) })] })] }).replies,
      section_1: [{ moments: [moment("A")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: solutionArgs() } } } }, PRACTICE] } },
  { name: "a_above_b", ...oneSection(SOLUTION, "number_line_solution", { moments: [moment("A", { visual_creates: [create(1, solutionArgs({ a: d(6), b: d(2) }))] })] }) },
  { name: "solution_sets", ...oneSection(SOLUTION, "number_line_solution", { moments: [
    moment("A", { visual_creates: [create(1, solutionArgs())] }),
    moment("B", { sets: [set(1, "relation", "a<=x<=b"), set(1, "a", -1.5)] }),
  ] }) },
  // Sets: in the creating section and later; to a card not drawn; to a hidden parameter, a row past the last, a value
  // past the allowed range, a value in the wrong field. A set the card refuses is left out at once, with no more call
  // (review of #246); every set the cards refuse goes, and each they take stays.
  { name: "set_hidden", ...barLesson(drawn, [laterSet({ course_visual: 1, parameter: "value_label", choice: "Kg" })]) },
  { name: "set_row_past_last", ...barLesson(drawn, [laterSet(set(1, "rows.r9.value", 4))]) },
  { name: "set_out_of_range", ...barLesson(drawn, [laterSet(set(1, "rows.r1.value", 2000000))]) },
  { name: "set_wrong_field", ...barLesson(drawn, [laterSet({ course_visual: 1, parameter: "show_mean", number: d(1) })]) },
  { name: "set_card_not_drawn", ...barLesson(drawn, laterSet(set(2, "shown", 1))) },
  { name: "two_sets_refused", ...barLesson(drawn, laterSet(set(1, "rows.r9.value", 4), set(1, "rows.r3.value", 4), set(1, "shown", 99))) },
  // A card used in section 1 only: section 2's request does not list it, so a set on it is left out (review of #246).
  { name: "set_card_not_used", offered: [BAR], replies: {
    bootstrap: [{ outline: { ...outline([{ feature: "bar_chart" }]), course_visuals: [{ required_features: ["bar_chart"], use_sections: [1], first_drawn_section: 1, relation: "primary" }],
      sections: [{ purpose: "S1" }, { purpose: "S2", reusable_items: [{ kind: "board_item", board_kind: "note" }] }] }, first_section: drawn }],
    section_2: [{ moments: [moment("B", { sets: [set(1, "shown", 1)] })], reusable_board_creates: { item_1: { moment: 1, content: { title: "Note", items: ["x"] } } } }],
  } },
  // A second card that writes the first card's arguments after the first was changed: its own card, its sets its own
  // (review of #246: it was a focus on the changed first card, and its sets were left out).
  { name: "same_args_new_card", offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }, { feature: "bar_chart", create: 2, relation: "comparison", related: 1 }]), first_section: { moments: [
      moment("One bar.", { visual_creates: [create(1, barArgs({ shown: 1 }))] }), moment("All three.", { sets: [set(1, "shown", 3)] })] } }],
    section_2: [{ moments: [moment("Again, one bar.", { sets: [set(2, "shown", 2)] })], course_visual_creates: { visual_2: { moment: 1, content: { parameters: barArgs({ shown: 1 }) } } } }],
  } },
  { name: "own_set_stays_wrong", offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [moment("A", { visual_creates: [create(1, barArgs())] }), moment("B", { sets: [set(1, "rows.r9.value", 1)] })] } }],
    section_1: [{ moments: [moment("A"), moment("B", { sets: [set(1, "rows.r9.value", 1)] })], course_visual_creates: { visual_1: { moment: 1, content: { parameters: barArgs() } } } }],
    section_2: [laterSet()],
  } },
  // A comparison that would show what the first card shows now is refused (round 2); the section's next reply draws one
  // that differs, and the lesson keeps both.
  { name: "same_state_comparison", offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }, { feature: "bar_chart", create: 2, relation: "comparison", related: 1 }]), first_section: { moments: [
      moment("All three.", { visual_creates: [create(1, barArgs())] })] } }],
    section_2: [
      { moments: [moment("The same.")], course_visual_creates: { visual_2: { moment: 1, content: { parameters: barArgs() } } } },
      { moments: [moment("One bar.")], course_visual_creates: { visual_2: { moment: 1, content: { parameters: barArgs({ shown: 1 }) } } } },
    ],
  } },
  // The outline states the section that first draws a picture (owner, 2026-12-06; Step 6's RB-06 and RB-07): "solve,
  // then draw" lists the line in sections 1 and 2 and draws it in 2. Section 1 is not asked again to draw it.
  { name: "solve_then_draw", offered: [SOLUTION], replies: {
    bootstrap: [{ outline: { ...outline([{ feature: "number_line_solution" }]), course_visuals: [{ required_features: ["number_line_solution"], use_sections: [1, 2], first_drawn_section: 2, relation: "primary" }],
      sections: [{ purpose: "Solve", reusable_items: [{ kind: "board_item", board_kind: "note" }] }, { purpose: "Draw" }] },
      first_section: { moments: [moment("Solve it.", { note_creates: [{ reusable_item: 1, content: { title: "Steps", items: ["x > 4"] } }] })] } }],
    section_2: [{ moments: [moment("Now draw it.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: solutionArgs({ relation: "x>a", a: d(4), b: undefined }) } } } }],
  } },
  // A draw section the model did not list among the uses: it is a use; nothing earlier can use the picture.
  { name: "drawn_section_not_listed", offered: [BAR], replies: {
    bootstrap: [{ outline: { ...outline([{ feature: "bar_chart" }]), course_visuals: [{ required_features: ["bar_chart"], use_sections: [1], first_drawn_section: 2, relation: "primary" }],
      sections: [{ purpose: "Read", reusable_items: [{ kind: "board_item", board_kind: "note" }] }, { purpose: "Draw" }] },
      first_section: { moments: [moment("The votes.", { note_creates: [{ reusable_item: 1, content: { title: "Votes", items: ["Apple 3"] } }] })] } }],
    section_2: [{ moments: [moment("The chart.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: barArgs() } } } }],
  } },
  // A later set beyond the axis widens the card's frame in the player; the published section 1 is never recompiled.
  { name: "set_beyond_axis", ...barLesson(drawn, laterSet(set(1, "rows.r2.value", 40))) },
]);

const written = (args) => JSON.parse(JSON.stringify(args, (key, value) => (value && typeof value === "object" && "mantissa" in value ? value.mantissa / 10 ** value.scale : value)));

test("the call passes to OLL as the model wrote it, and sets go through as written", () => {
  const bar = TABLE.bar;
  // Chart first: each section's words follow its card actions, with what the chart computes (route-b-chart-first.test.mjs).
  assert.deepEqual(bar.calls, ["lesson-plan-bootstrap", "words_1", "section_2", "words_2"]);
  assert.equal(bar.sections, 2);
  assert.equal(bar.variables, 0, "no lesson numbers");
  assert.deepEqual(bar.writes, [{ component: BAR, args: written(barArgs({ shown: 1 })) }]);
  assert.deepEqual(bar.sets, [{ target: "shown", value: 3 }, { target: "show_mean", value: true }, { target: "rows.r2.value", value: 7 }]);
  assert.deepEqual(bar.rejected, []);
});

test("the requests: no outline numbers, each component named with its parameters, sets in place of animations", () => {
  const bootstrap = TABLE.bar.requests[0];
  const later = TABLE.bar.requests.find((request) => request.section === 2 && request.part === "section");
  const outlineProperties = Object.keys(bootstrap.schema.properties.outline.properties);
  assert.equal(outlineProperties.includes("numbers"), false);
  assert.deepEqual(bootstrap.schema.properties.outline.properties.course_visuals.items.properties.required_features.items.enum, ["bar_chart"]);
  const firstMoment = Object.keys(bootstrap.schema.properties.first_section.properties.moments.items.properties);
  assert.ok(firstMoment.includes("sets"));
  for (const gone of ["animations", "restart_numbers"]) assert.equal(firstMoment.includes(gone), false, gone);
  for (const request of TABLE.bar.requests) assert.doesNotMatch(request.system, /numbers|animations|number_activities|restart_numbers/u);
  const [, , guidance] = bootstrap.prompt.visual_recipes?.[0] ?? bootstrap.prompt.lesson_request?.visual_recipes?.[0] ?? [];
  const text = JSON.stringify(bootstrap.prompt);
  assert.match(text, /Parameters: rows: the categories in order/u);
  assert.ok(guidance === undefined || /show_median/u.test(guidance));
  // A later section is told the card's parameters now, after the sets that played (one source: OLL's planLessonSet).
  const visual = later.prompt.visuals_for_section[0];
  assert.equal(visual.mode, "reuse");
  assert.equal(visual.now.shown, 3);
  assert.equal(visual.now.show_mean, true);
  assert.deepEqual(visual.now.rows.map((row) => row.name), ["r1", "r2", "r3"]);
});

test("both components offered: the first request carries both signatures within the provider's budget", () => {
  const both = TABLE.both;
  assert.equal(both.writes.length, 2);
  assert.deepEqual(both.writes.map((write) => write.component), [BAR, SOLUTION]);
  const bytes = JSON.stringify(both.requests[0].schema).length;
  assert.ok(bytes < 14_000, `${bytes} bytes`);
  assert.deepEqual(both.requests[0].schema.properties.outline.properties.course_visuals.items.properties.required_features.items.enum, ["bar_chart", "number_line_solution"]);
});

test("the call's faults: asked for once, refused by name, or the picture withdrawn with the lesson kept", () => {
  // Chart first: the missing parameters are asked for before section 1's words, so its words request states the card.
  assert.deepEqual(TABLE.missing_then_given.calls, ["lesson-plan-bootstrap", "visual_parameters", "words_1", "section_2", "words_2"]);
  assert.equal(TABLE.missing_then_given.writes.length, 1);
  const words = TABLE.missing_then_given.requests.find((request) => request.part === "words" && request.section === 1);
  assert.deepEqual(words.prompt.section_cards.map(({ draw }) => draw.rows.length), [barArgs().rows.length]);
  assert.ok(words.prompt.section_cards[0].computed.some((fact) => /mean/u.test(fact)));
  assert.match(TABLE.unknown_argument.rejected[0].message, /has no parameter 'colour'/u);
  assert.equal(TABLE.unknown_argument.rejected[0].capability, BAR);
  // Chart first: the words are asked before the card is compiled, so a refused call costs its words request too.
  assert.deepEqual(TABLE.unknown_argument.calls, ["lesson-plan-bootstrap", "words_1", "section_1", "words_1", "section_2", "words_2"]);
  assert.equal(TABLE.text_for_a_number.rejected[0].code, "LESSON_PLAN_MODEL_NUMBER");
  assert.equal(TABLE.text_for_a_number.sections, 2);
  const later = TABLE.later_create_stays_wrong;
  assert.equal(later.sections, 2, "the lesson is kept");
  assert.equal(later.writes.length, 0, "the chart is withdrawn");
  assert.ok(later.adjustments.some((each) => each.kind === "visual_removed"));
});

test("the solution line: b required with two bounds, unused with one (OLL's rule), and a > b drawn as a valid interval", () => {
  assert.deepEqual(TABLE.one_bound_with_b.rejected, []);
  assert.deepEqual(TABLE.one_bound_with_b.writes[0].args, { relation: "x>a", a: 2, b: 4 });
  assert.match(TABLE.two_bounds_without_b.rejected[0].message, /two bounds: give b/u);
  assert.equal(TABLE.two_bounds_without_b.writes.length, 1);
  assert.deepEqual(TABLE.a_above_b.rejected, []);
  assert.deepEqual(TABLE.a_above_b.writes[0].args, written(solutionArgs({ a: d(6), b: d(2) })));
  assert.deepEqual(TABLE.solution_sets.sets, [{ target: "relation", value: "a<=x<=b" }, { target: "a", value: -1.5 }]);
});

test("a set's faults: the set alone is left out at once and recorded, with no more call; the card and the section stay", () => {
  for (const name of ["set_hidden", "set_row_past_last", "set_out_of_range", "set_wrong_field"]) {
    const row = TABLE[name];
    assert.equal(row.sections, 2, name);
    assert.equal(row.writes.length, 1, name);
    assert.deepEqual(row.sets, [], name);
    assert.equal(row.rejected.length, 1, name);
    assert.equal(row.calls.filter((call) => call === "section_2").length, 1, `${name}: no repair request`);
    assert.ok(row.rejected.every((each) => each.code === "LESSON_PLAN_COMPONENT_SET" && each.capability === BAR), name);
    assert.ok(row.adjustments.some((each) => each.kind === "component_set_left_out" && each.reason === "set_left_out"), name);
  }
  assert.match(TABLE.set_hidden.rejected[0].message, /'value_label' is no parameter of bar_chart the lesson can set/u);
  assert.match(TABLE.set_row_past_last.rejected[0].message, /No row 'r9'/u);
  assert.match(TABLE.set_wrong_field.rejected[0].message, /'show_mean' is a boolean: its value is written in on/u);
  assert.deepEqual(TABLE.set_card_not_drawn.rejected, []);
  assert.ok(TABLE.set_card_not_drawn.adjustments.some((each) => each.reason === "set_left_out"));
  // Two sets refused in one section: both left out, the one the card takes kept.
  const two = TABLE.two_sets_refused;
  assert.deepEqual([two.sections, two.writes.length, two.sets], [2, 1, [{ target: "rows.r3.value", value: 4 }]]);
  assert.equal(two.adjustments.filter((each) => each.kind === "component_set_left_out").length, 2);
  assert.equal(two.calls.filter((call) => call === "section_2").length, 1);
  const unused = TABLE.set_card_not_used;
  assert.deepEqual([unused.sections, unused.sets, unused.rejected], [2, [], []]);
  assert.ok(unused.adjustments.some((each) => each.kind === "component_set_left_out" && /no component card this section uses/u.test(each.detail ?? "")));
  const again = TABLE.same_args_new_card;
  assert.equal(again.writes.length, 2, "two cards");
  assert.deepEqual(again.sets.map(({ value }) => value), [3, 2]);
  const same = TABLE.same_state_comparison;
  assert.equal(same.rejected[0]?.code, "LESSON_PLAN_COURSE_VISUAL");
  assert.equal(same.writes.length, 2);
  assert.deepEqual(same.writes[1].args, written(barArgs({ shown: 1 })));
  const own = TABLE.own_set_stays_wrong;
  assert.equal(own.sections, 2);
  assert.deepEqual(own.calls.filter((call) => call === "section_1"), [], "section 1's refused set costs no request");
  assert.equal(own.writes.length, 1, "a set never withdraws its card");
  assert.ok(own.adjustments.some((each) => each.reason === "set_left_out"));
});

test("the outline's first_drawn_section places the picture: no section is asked again to draw it", () => {
  for (const name of ["solve_then_draw", "drawn_section_not_listed"]) {
    const row = TABLE[name];
    // The card is first drawn in the last section, so the practice-only request follows it (owner, 2026-12-07, A(a)).
    // The bar chart computes its mean and median, so its lesson is written chart first; the solution line's is not.
    const chartFirst = name === "drawn_section_not_listed";
    assert.deepEqual(row.calls, chartFirst ? ["lesson-plan-bootstrap", "words_1", "section_2", "words_2", "practice_2"] : ["lesson-plan-bootstrap", "section_2", "practice_2"], name);
    assert.deepEqual(row.rejected, [], name);
    assert.equal(row.sections, 2, name);
    assert.equal(row.writes.length, 1, name);
    // Published section 1 has no picture; the whole lesson draws it in section 2.
    assert.deepEqual(row.prefixes[0].writes, [], name);
  }
  assert.deepEqual(TABLE.solve_then_draw.writes[0].args, { relation: "x>a", a: 4 });
});

test("a later set beyond the axis leaves every published section unchanged", () => {
  const row = TABLE.set_beyond_axis;
  assert.deepEqual(row.sets, [{ target: "rows.r2.value", value: 40 }]);
  assert.ok(row.prefixes.length >= 2);
  for (const prefix of row.prefixes) assert.deepEqual(prefix.writes, row.prefixes[0].writes);
  assert.deepEqual(row.prefixes[0].writes, row.writes);
});

test("no row of the table loses the lesson", () => {
  for (const [name, row] of Object.entries(TABLE)) assert.equal(row.error, undefined, `${name}: ${JSON.stringify(row.error)}`);
});
