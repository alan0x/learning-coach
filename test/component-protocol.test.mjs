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
  ["route B first, legacy below", { bar_chart: 0.7, function_plot: 0.2, number_line: 0.1 },
    { protocol: "route_b", picked: [[BAR, 1]], dropped: [["function_plot", 2], ["number_line", 3]], ignored: [] }],
  ["legacy first, route B below", { function_plot: 0.6, bar_chart: 0.3, number_line: 0.1 },
    { protocol: "legacy", picked: [["function_plot", 1], ["number_line", 3]], dropped: [["bar_chart", 2]], ignored: [] }],
  // Both route B components above legacy ones: the family's three, here two.
  ["both route B first", { bar_chart: 0.5, number_line_solution: 0.3, figure: 0.2 },
    { protocol: "route_b", picked: [[BAR, 1], [SOLUTION, 2]], dropped: [["figure", 3]], ignored: [] }],
  // A tie across families goes to catalog order: the legacy catalog, then route B.
  ["tie across families", { bar_chart: 0.5, function_plot: 0.5 },
    { protocol: "legacy", picked: [["function_plot", 1]], dropped: [["bar_chart", 2]], ignored: [] }],
  // The none rule is unchanged.
  ["none first below 0.8", { none: 0.6, bar_chart: 0.3, function_plot: 0.1 },
    { protocol: "route_b", picked: [[BAR, 1]], dropped: [["function_plot", 2]], ignored: [] }],
  ["none first at 0.8", { none: 0.8, bar_chart: 0.15, function_plot: 0.05 },
    { protocol: "none", picked: [], dropped: [], ignored: [] }],
  ["nothing above 0", { function_plot: 0, bar_chart: 0, none: 0.1 },
    { protocol: "none", picked: [], dropped: [], ignored: [] }],
  // The solution line (decision 2(b)).
  ["solution line alone (JC-051 shape)", { number_line_solution: 1 },
    { protocol: "route_b", picked: [[SOLUTION, 1]], dropped: [], ignored: [] }],
  ["solution line first, legacy below", { number_line_solution: 0.6, function_plot: 0.3, number_line: 0.1 },
    { protocol: "route_b", picked: [[SOLUTION, 1]], dropped: [["function_plot", 2], ["number_line", 3]], ignored: [] }],
  ["solution line second under a legacy first (JC-080 shape)", { function_plot: 0.68, number_line_solution: 0.31, none: 0.01 },
    { protocol: "legacy", picked: [["function_plot", 1], ["number_line_solution", 2]], dropped: [], ignored: [] }],
  ["solution line third under legacy, bar chart second", { function_plot: 0.5, bar_chart: 0.3, number_line_solution: 0.2 },
    { protocol: "legacy", picked: [["function_plot", 1], ["number_line_solution", 3]], dropped: [["bar_chart", 2]], ignored: [] }],
  // A tie between the solution line and a legacy line: catalog order puts function_plot first.
  ["solution line tied with a legacy first", { number_line_solution: 0.5, function_plot: 0.5 },
    { protocol: "legacy", picked: [["function_plot", 1], ["number_line_solution", 2]], dropped: [], ignored: [] }],
  // Today's floor: a same-family line at 0.01 is offered, beyond the overall top three.
  ["near-zero same-family fill", { bar_chart: 0.6, function_plot: 0.25, number_line: 0.1, coordinate_circle: 0.04, number_line_solution: 0.01 },
    { protocol: "route_b", picked: [[BAR, 1], [SOLUTION, 5]], dropped: [["function_plot", 2], ["number_line", 3]], ignored: [] }],
  ["near-zero legacy fill", { function_plot: 0.6, bar_chart: 0.3, number_line: 0.09, coordinate_circle: 0.01 },
    { protocol: "legacy", picked: [["function_plot", 1], ["number_line", 3], ["coordinate_circle", 4]], dropped: [["bar_chart", 2]], ignored: [] }],
  // A line no family offers is listed, never an error.
  ["unknown line", { history_timeline: 0.9, function_plot: 0.1 },
    { protocol: "legacy", picked: [["function_plot", 1]], dropped: [], ignored: ["history_timeline"] }],
];

for (const [name, scores, expected] of TABLE) {
  test(`offer: ${name}`, () => assert.deepEqual(offer(scores), expected));
}

test("a legacy-protocol offer is pickComponents's over the legacy catalog, component for component (request identity)", () => {
  for (const [, scores] of TABLE) {
    const scope = api.componentScopeFor(scores);
    if (scope.protocol !== "legacy") continue;
    assert.deepEqual(scope.picked.map(({ component, score }) => ({ component, score })), api.pickComponents(scores, api.OFFERED_RECIPES).picked);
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
