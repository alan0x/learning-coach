// One protocol per lesson (Phase 2A, owner 2026-12-06, decisions 1(a) and 2(b)): the free table of Jev score sets and the
// offer each gets. Every line scored above 0 that some family offers is ranked; the family of the first is the lesson's
// protocol; up to three of that family above 0 are offered (today's floor, however small); the other family's lines in
// the top three are traced as dropped by protocol. The solution line belongs to both families: first, the lesson is
// route B; below a legacy first, it is offered as the legacy solution line and is never dropped. No model call.
import assert from "node:assert/strict";
import test from "node:test";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const BAR = "shared/bar_chart@1";
const SOLUTION = "math/number_line_solution@1";

const offer = (scores) => {
  const scope = api.componentScopeFor(scores);
  return { protocol: scope.protocol, picked: scope.picked.map(({ component, rank }) => [component, rank]), dropped: scope.dropped_by_protocol.map(({ line, rank }) => [line, rank]), ignored: scope.ignored_not_offered };
};

const TABLE = [
  // Mixed top 3, both orders.
  ["route B first, legacy below", { bar_chart: 0.7, function_plot: 0.2, number_line_rounding: 0.1 },
    { protocol: "route_b", picked: [[BAR, 1]], dropped: [["function_plot", 2], ["number_line_rounding", 3]], ignored: [] }],
  ["legacy first, route B below", { function_plot: 0.6, bar_chart: 0.3, number_line_rounding: 0.1 },
    { protocol: "legacy", picked: [["function_plot", 1], ["number_line_rounding", 3]], dropped: [["bar_chart", 2]], ignored: [] }],
  // Both route B components above legacy ones: the family's three, here two.
  ["both route B first", { bar_chart: 0.5, number_line_solution: 0.3, figure: 0.2 },
    { protocol: "route_b", picked: [[BAR, 1], [SOLUTION, 2]], dropped: [["figure", 3]], ignored: [] }],
  // A tie across families goes to catalog order: the legacy catalog, then route B.
  ["tie across families", { bar_chart: 0.5, function_plot: 0.5 },
    { protocol: "legacy", picked: [["function_plot", 1]], dropped: [["bar_chart", 2]], ignored: [] }],
  // The none rules (certain at 0.80, clear at half): the full table, with the trace's flags, is NONE_TABLE below.
  ["none first below 0.8, a component at exactly half: offered", { none: 0.6, bar_chart: 0.3, function_plot: 0.1 },
    { protocol: "route_b", picked: [[BAR, 1]], dropped: [["function_plot", 2]], ignored: [] }],
  ["none first at 0.8", { none: 0.8, bar_chart: 0.15, function_plot: 0.05 },
    { protocol: "none", picked: [], dropped: [], ignored: [] }],
  ["nothing above 0", { function_plot: 0, bar_chart: 0, none: 0.1 },
    { protocol: "none", picked: [], dropped: [], ignored: [] }],
  // The solution line (decision 2(b)).
  ["solution line alone (JC-051 shape)", { number_line_solution: 1 },
    { protocol: "route_b", picked: [[SOLUTION, 1]], dropped: [], ignored: [] }],
  ["solution line first, legacy below", { number_line_solution: 0.6, function_plot: 0.3, number_line_rounding: 0.1 },
    { protocol: "route_b", picked: [[SOLUTION, 1]], dropped: [["function_plot", 2], ["number_line_rounding", 3]], ignored: [] }],
  ["solution line second under a legacy first (JC-080 shape)", { function_plot: 0.68, number_line_solution: 0.31, none: 0.01 },
    { protocol: "legacy", picked: [["function_plot", 1], ["number_line_solution", 2]], dropped: [], ignored: [] }],
  ["solution line third under legacy, bar chart second", { function_plot: 0.5, bar_chart: 0.3, number_line_solution: 0.2 },
    { protocol: "legacy", picked: [["function_plot", 1], ["number_line_solution", 3]], dropped: [["bar_chart", 2]], ignored: [] }],
  // A tie between the solution line and a legacy line: catalog order puts function_plot first.
  ["solution line tied with a legacy first", { number_line_solution: 0.5, function_plot: 0.5 },
    { protocol: "legacy", picked: [["function_plot", 1], ["number_line_solution", 2]], dropped: [], ignored: [] }],
  // A route B line below the floor is never offered as route B (owner, 2026-12-07); the solution line stays a legacy line.
  ["near-zero route B fill (below the floor)", { bar_chart: 0.6, function_plot: 0.25, number_line_rounding: 0.1, coordinate_circle: 0.04, number_line_solution: 0.01 },
    { protocol: "route_b", picked: [[BAR, 1]], dropped: [["function_plot", 2], ["number_line_rounding", 3]], ignored: [] }],
  ["near-zero legacy fill", { function_plot: 0.6, bar_chart: 0.3, number_line_rounding: 0.09, coordinate_circle: 0.01 },
    { protocol: "legacy", picked: [["function_plot", 1], ["number_line_rounding", 3], ["coordinate_circle", 4]], dropped: [["bar_chart", 2]], ignored: [] }],
  // The legacy lines route B retires (Phase 2B-5, OLL decision 0039 §1): Jev is no longer asked about them; a score an old
  // score set gives one is listed with the lines no family offers, never offered.
  ["a retired legacy line (old score set)", { number_line: 0.7, function_plot: 0.2, number_line_compare: 0.1 },
    { protocol: "legacy", picked: [["function_plot", 1]], dropped: [], ignored: ["number_line", "number_line_compare"] }],
  // A line no family offers is listed, never an error.
  ["unknown line", { history_timeline: 0.9, function_plot: 0.1 },
    { protocol: "legacy", picked: [["function_plot", 1]], dropped: [], ignored: ["history_timeline"] }],
];

for (const [name, scores, expected] of TABLE) {
  test(`offer: ${name}`, () => assert.deepEqual(offer(scores), expected));
}

// The none rules (owner, 2026-12-08): board only when `none` scores above every component and either at least
// COMPONENT_NONE_CERTAIN (0.80, `none_certain`) or with the best line this Coach offers below COMPONENT_NONE_MARGIN (0.5)
// times it (`none_clear`); exactly half is offered, and a tie with the top component offers the components. The best
// offered line is ranked over both families after the route B floor: a held or unoffered line, or a route B line below
// the floor, does not count (owner, 2026-12-08, second step); `none_first` still compares with every scored line. The 0.70 bar of
// Phase 2B-2 is reverted: it was fitted to one question (JC-090), and Jev's run-to-run spread reaches 0.07.
const NONE_TABLE = [
  ["IM-03 (photo probe 2026-11-28): none 0.54, function_plot 0.41 (0.76 of none): offered", { none: 0.54, function_plot: 0.41 },
    { protocol: "legacy", picked: [["function_plot", 1]], flags: [true, false, false] }],
  ["JC-090 re-check, repeat 0 (share 0.13 of none 0.69): board only", { rectangle_unit_square_array: 0.02, process_diagram: 0.03, number_line: 0.01, bar_chart: 0.01, equal_groups: 0.11, share: 0.13, none: 0.69 },
    { protocol: "none", picked: [], flags: [true, false, true] }],
  ["JC-090 re-check, repeat 1 (share 0.14 of none 0.69): board only", { rectangle_unit_square_array: 0.02, process_diagram: 0.03, number_line: 0.01, equal_groups: 0.11, share: 0.14, none: 0.69 },
    { protocol: "none", picked: [], flags: [true, false, true] }],
  ["JC-090 shape (counters check: none 0.72-0.75, every line 0.10 or less): board only", { none: 0.75, process_diagram: 0.04, rectangle_unit_square_array: 0.02, number_line: 0.01 },
    { protocol: "none", picked: [], flags: [true, false, true] }],
  ["none 0.6, equal_groups 0.3 (exactly half): offered", { none: 0.6, equal_groups: 0.3, function_plot: 0.1 },
    { protocol: "route_b", picked: [["math/equal_groups@1", 1]], flags: [true, false, false] }],
  ["none 0.6, equal_groups 0.29 (below half): board only", { none: 0.6, equal_groups: 0.29, function_plot: 0.1 },
    { protocol: "none", picked: [], flags: [true, false, true] }],
  ["none 0.79, a component at 0.2: board only by the margin", { none: 0.79, bar_chart: 0.2 },
    { protocol: "none", picked: [], flags: [true, false, true] }],
  ["none 0.79, a legacy component at 0.4 (above half): offered", { none: 0.79, function_plot: 0.4 },
    { protocol: "legacy", picked: [["function_plot", 1]], flags: [true, false, false] }],
  ["none 0.85, a component at 0.5: board only by the bar", { none: 0.85, bar_chart: 0.5 },
    { protocol: "none", picked: [], flags: [true, true, false] }],
  ["none 0.85, a component at 0.2: both rules", { none: 0.85, bar_chart: 0.2 },
    { protocol: "none", picked: [], flags: [true, true, true] }],
  ["none tied with the top component: offered", { none: 0.4, equal_groups: 0.4, share: 0.2 },
    { protocol: "route_b", picked: [["math/equal_groups@1", 1], ["math/share@1", 2]], flags: [false, false, false] }],
  ["none 0.75 below a component: offered", { equal_groups: 0.76, none: 0.75 },
    { protocol: "route_b", picked: [["math/equal_groups@1", 1]], flags: [false, false, false] }],
  ["none 0.6, route B below the floor (under half): board only", { none: 0.6, share: 0.1, function_plot: 0.05 },
    { protocol: "none", picked: [], flags: [true, false, true] }],
  // The best offered line, not the best scored line.
  ["none 0.6, an unoffered line at 0.35, an offered line at 0.05: board only", { none: 0.6, history_timeline: 0.35, function_plot: 0.05 },
    { protocol: "none", picked: [], flags: [true, false, true] }],
  ["none 0.6, a held line (a trial that is off) at 0.35, an offered line at 0.05: board only", { none: 0.6, constant_speed_motion: 0.35, function_plot: 0.05 },
    { protocol: "none", picked: [], flags: [true, false, true] }],
  ["none 0.6, an unoffered line at 0.35, an offered legacy line at 0.3: offered", { none: 0.6, history_timeline: 0.35, function_plot: 0.3 },
    { protocol: "legacy", picked: [["function_plot", 1]], flags: [true, false, false] }],
  ["none 0.6, an offered legacy line at 0.3: offered", { none: 0.6, function_plot: 0.3 },
    { protocol: "legacy", picked: [["function_plot", 1]], flags: [true, false, false] }],
  ["none 0.22, a route B line below the floor at half (0.11), legacy at 0.05: board only (below the floor is not offered)", { none: 0.22, share: 0.11, function_plot: 0.05 },
    { protocol: "none", picked: [], flags: [true, false, true] }],
  ["none 0.22, a route B line at the floor (0.12): offered", { none: 0.22, share: 0.12, function_plot: 0.05 },
    { protocol: "route_b", picked: [["math/share@1", 1]], flags: [true, false, false] }],
  ["none 0.18, the solution line below the floor at 0.1: offered as the legacy line", { none: 0.18, number_line_solution: 0.1 },
    { protocol: "legacy", picked: [["number_line_solution", 1]], flags: [true, false, false] }],
  ["none 0.6, a route B line at 0.35 and a legacy line at 0.05: offered route B (both families count)", { none: 0.6, equal_groups: 0.35, function_plot: 0.05 },
    { protocol: "route_b", picked: [["math/equal_groups@1", 1]], flags: [true, false, false] }],
];
for (const [name, scores, expected] of NONE_TABLE) {
  test(`none: ${name}`, () => {
    const scope = api.componentScopeFor(scores);
    assert.deepEqual({ protocol: scope.protocol, picked: scope.picked.map(({ component, rank }) => [component, rank]), flags: [scope.none_first, scope.none_certain, scope.none_clear] }, expected);
    // none_first and the certain rule are pickComponents's over every scored line (its margin is over the catalog it is given).
    const legacy = api.pickComponents(scores, api.OFFERED_RECIPES);
    assert.deepEqual([legacy.none_first, legacy.none_certain], expected.flags.slice(0, 2));
  });
}

test("the none rules' constants: certain at 0.80 (the 0.70 step reverted), clear at half", () => {
  assert.equal(api.COMPONENT_NONE_CERTAIN, 0.8);
  assert.equal(api.COMPONENT_NONE_MARGIN, 0.5);
});

// The route B score floor (owner, 2026-12-07): first or second, at, just below or well below the floor, with and without a
// legacy line, the solution line (both families), and `none`.
const DOT = "shared/dot_plot@1", PICTURE = "shared/picture_graph@1";
const TEN_FRAME = "math/ten_frame@1", PART_WHOLE = "math/part_whole@1", EQUAL_GROUPS = "math/equal_groups@1", SHARE = "math/share@1";
const FLOOR_TABLE = [
  ["route B first at the floor", { dot_plot: 0.12 }, { protocol: "route_b", picked: [[DOT, 1]], below: [] }],
  ["route B first just below the floor: board only", { dot_plot: 0.1199 }, { protocol: "none", picked: [], below: [["dot_plot", 0.1199]] }],
  ["CB-08 shape: a fraction question, the picture graph at 0.02", { fraction_model: 0.97, picture_graph: 0.02 },
    { protocol: "none", picked: [], below: [["picture_graph", 0.02]] }],
  ["route B first below the floor, a legacy line below it: legacy", { picture_graph: 0.1, function_plot: 0.05 },
    { protocol: "legacy", picked: [["function_plot", 1]], below: [["picture_graph", 0.1]] }],
  ["route B second below the floor: left out", { dot_plot: 0.9, bar_chart: 0.01 }, { protocol: "route_b", picked: [[DOT, 1]], below: [["bar_chart", 0.01]] }],
  ["route B second above the floor: kept", { bar_chart: 0.6, dot_plot: 0.14 }, { protocol: "route_b", picked: [[BAR, 1], [DOT, 2]], below: [] }],
  ["route B third below the floor, second above", { bar_chart: 0.6, picture_graph: 0.3, line_graph: 0.09 },
    { protocol: "route_b", picked: [[BAR, 1], [PICTURE, 2]], below: [["line_graph", 0.09]] }],
  ["solution line first below the floor, legacy below: the legacy solution line", { number_line_solution: 0.1, function_plot: 0.05 },
    { protocol: "legacy", picked: [["number_line_solution", 1], ["function_plot", 2]], below: [["number_line_solution", 0.1]] }],
  ["solution line alone below the floor: the legacy solution line", { number_line_solution: 0.1 },
    { protocol: "legacy", picked: [["number_line_solution", 1]], below: [["number_line_solution", 0.1]] }],
  ["solution line at the floor: route B", { number_line_solution: 0.12, function_plot: 0.05 },
    { protocol: "route_b", picked: [[SOLUTION, 1]], below: [] }],
  ["none first below 0.8, route B below the floor: board only", { none: 0.6, bar_chart: 0.05 }, { protocol: "none", picked: [], below: [["bar_chart", 0.05]] }],
  ["none certain, route B above the floor: board only", { none: 0.85, bar_chart: 0.5 }, { protocol: "none", picked: [], below: [] }],
  // Counters and groups' lines (Phase 2B-2): the same floor.
  ["a counters line first at the floor", { share: 0.12 }, { protocol: "route_b", picked: [[SHARE, 1]], below: [] }],
  ["a counters line first just below the floor, make_ten below it: legacy", { ten_frame: 0.1199, make_ten: 0.05 },
    { protocol: "legacy", picked: [["make_ten", 1]], below: [["ten_frame", 0.1199]] }],
  ["a counters line second below the floor: left out", { part_whole: 0.8, equal_groups: 0.1 }, { protocol: "route_b", picked: [[PART_WHOLE, 1]], below: [["equal_groups", 0.1]] }],
  ["counters lines second and third above the floor, a data chart below it", { equal_groups: 0.5, share: 0.25, ten_frame: 0.14, bar_chart: 0.11 },
    { protocol: "route_b", picked: [[EQUAL_GROUPS, 1], [SHARE, 2], [TEN_FRAME, 3]], below: [["bar_chart", 0.11]] }],
];
for (const [name, scores, expected] of FLOOR_TABLE) {
  test(`floor: ${name}`, () => {
    const scope = api.componentScopeFor(scores);
    assert.deepEqual({ protocol: scope.protocol, picked: scope.picked.map(({ component, rank }) => [component, rank]), below: scope.below_route_b_floor.map(({ line, score }) => [line, score]) }, expected);
  });
}

test("the floor is 0.12 and exported", () => assert.equal(api.ROUTE_B_SCORE_FLOOR, 0.12));

test("the floor leaves the legacy catalog's offer alone: every legacy-protocol row is pickComponents's over the legacy catalog", () => {
  for (const [, scores] of FLOOR_TABLE) {
    const scope = api.componentScopeFor(scores);
    if (scope.protocol !== "legacy") continue;
    assert.deepEqual(scope.picked.map(({ component, score }) => ({ component, score })), api.pickComponents(scores, api.OFFERED_RECIPES).picked);
  }
});

test("a legacy-protocol offer is pickComponents's over the legacy catalog, component for component (request identity)", () => {
  // The legacy catalog beside route B: the offered recipes less those route B retires (Phase 2B-5).
  const legacy = api.OFFERED_RECIPES.filter((component) => !api.ROUTE_B_RETIRES.includes(component));
  assert.deepEqual([...api.ROUTE_B_RETIRES], ["number_line", "number_line_compare"]);
  for (const [, scores] of TABLE) {
    const scope = api.componentScopeFor(scores);
    if (scope.protocol !== "legacy") continue;
    assert.deepEqual(scope.picked.map(({ component, score }) => ({ component, score })), api.pickComponents(scores, legacy).picked);
  }
});

test("an offer of both families is refused: no request carries both protocols", async () => {
  await assert.rejects(api.generateLessonPlanWithModel(async () => { throw new Error("no call"); },
    { turn_id: "mixed", learner_request: "x", request_parts: ["x"], offered_recipes: [BAR, "function_plot"] }, {}),
  (error) => error.code === "LESSON_PLAN_CAPABILITY" && /route B and legacy/u.test(error.message));
});

test("the request follows the offer's family: route B prompt and catalog for route B, legacy for legacy", async () => {
  const first = async (offered) => {
    let request;
    await api.generateLessonPlanWithModel(async (each) => { request = each; throw Object.assign(new Error("stop"), { code: "STOP" }); },
      { turn_id: "family", learner_request: "x", request_parts: ["x"], offered_recipes: offered }, { max_attempts_per_part: 1 }).catch(() => undefined);
    return request;
  };
  const routeB = await first([BAR, SOLUTION]);
  const legacy = await first(["function_plot", "number_line_solution"]);
  assert.match(routeB.system_prompt, /first_drawn_section/u);
  assert.doesNotMatch(legacy.system_prompt, /first_drawn_section/u);
  assert.deepEqual(JSON.parse(routeB.prompt).visual_recipes.map(([features]) => features), [["bar_chart"], ["number_line_solution"]]);
  const legacyFeatures = JSON.parse(legacy.prompt).visual_recipes.map(([features]) => features);
  assert.equal(legacyFeatures.length, 2);
  assert.deepEqual(legacyFeatures[0], [...api.LESSON_PLAN_CAPABILITY_REGISTRY.function_plot.required_features]);
  const sets = (request) => request.response_schema.properties.first_section?.properties.moments.items.properties.sets;
  assert.ok(sets(routeB));
  assert.equal(sets(legacy), undefined);
});
