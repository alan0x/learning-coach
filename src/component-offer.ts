// The components a lesson is offered from Jev's scores (Phase 2A, owner 2026-12-06): one protocol per lesson, chosen by
// Jev's highest-scored line (pickComponentsByProtocol). The legacy catalog and the route B components are the two
// families; with the kill switch (LEARNING_COACH_ROUTE_B=0) there is no route B family and the offer is pickComponents's
// over the legacy catalog, as before Phase 2A.
import { pickComponents, pickComponentsByProtocol, type ComponentScope, type ComponentScores, type ProtocolScope } from "./component-scope.js";
import { OFFERED_RECIPES, ROUTE_B_OFFERED, ROUTE_B_RETIRES } from "./plugins/index.js";
import { ROUTE_B_NAMES, routeBDefinition, type RouteBComponent } from "./plugins/route-b.js";
import { numberNotation, writtenFractions } from "./lesson-plan.js";

/** A route B card the request's own numbers are past: the card draws only up to `limit` (its signature, OLL). */
export interface BeyondCardRange {
  line: string;
  /** The largest denominator the request writes. */
  denominator: number;
  /** The largest denominator the card draws. */
  limit: number;
}

/**
 * The largest denominator a route B card draws, read from its signature (OLL): a parameter or row field named
 * `denominator` and its allowed max (fraction_parts and fraction_strips: 12, FRACTION_MAX_DENOMINATOR). None: undefined.
 */
function denominatorLimit(component: RouteBComponent): number | undefined {
  let limit: number | undefined;
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (!node || typeof node !== "object") return;
    const record = node as Record<string, unknown>;
    const max = (record.allowed as Record<string, unknown> | undefined)?.max;
    if (record.name === "denominator" && typeof max === "number") limit = Math.min(limit ?? max, max);
    Object.values(record).forEach(visit);
  };
  visit(routeBDefinition(component).signature);
  return limit;
}

/**
 * The denominators a request writes as fractions: a/b (with / ／ or ⁄, a mixed number's 2 3/15 too; one ending a sentence,
 * "11/111.", too; a date's 2026/12/18 is none, writtenFractions) and \frac{a}{b} (\dfrac, \tfrac). Fractions in words
 * (十一分之一, one eleventh) and in pictures are not read.
 */
export function requestDenominators(text: string): number[] {
  const found = writtenFractions(text).map((fraction) => fraction.denominator);
  for (const match of numberNotation(text).matchAll(/\\[dt]?frac\s*\{\s*-?\d+\s*\}\s*\{\s*(\d+)\s*\}/gu)) found.push(Number(match[1]));
  return found.filter((denominator) => Number.isFinite(denominator) && denominator > 0);
}

/**
 * `request`: the learner's request. A card that cannot draw the request's own fractions (A3, owner 2026-12-18: Q4's
 * 11/111 on strips of at most twelfths, shown as "1/11 < 1/10" under "近似对比 11/111") is not offered, so the board never
 * shows a stand-in comparison as the question's; it is listed in `beyond_card_range`, and Jev's other lines are picked
 * as before.
 */
export function componentScopeFor(scores: ComponentScores, request?: string): ComponentScope | ProtocolScope {
  if (!ROUTE_B_OFFERED.length) return pickComponents(scores, OFFERED_RECIPES);
  // A loop, not Math.max(...list): a request with very many fractions must not exceed the call's argument limit.
  let largest = 0;
  for (const denominator of requestDenominators(request ?? "")) if (denominator > largest) largest = denominator;
  const beyond: BeyondCardRange[] = ROUTE_B_OFFERED.flatMap((component) => {
    const limit = denominatorLimit(component);
    return limit !== undefined && largest > limit ? [{ line: ROUTE_B_NAMES[component], denominator: largest, limit }] : [];
  });
  const beyondLines = new Set(beyond.map(({ line }) => line));
  // Ranked with every card present, as without the request: a card past its range only leaves the pick, so nothing
  // else is offered that would not be (A3 review: ranking without it let a 0.01 legacy line win Q4's offer). With no
  // card left, the lesson is written on the board, as the picker's "none" is.
  const scope = pickComponentsByProtocol(
    scores,
    // The recipes route B retires (Phase 2B-5) are not offered beside it, even for a score an old score set gives them.
    { name: "legacy", components: OFFERED_RECIPES.filter((component) => !(ROUTE_B_RETIRES as readonly string[]).includes(component)).map((component) => ({ component, line: component })) },
    { name: "route_b", components: ROUTE_B_OFFERED.map((component) => ({ component, line: ROUTE_B_NAMES[component] })) },
  );
  if (!beyond.length) return scope;
  const picked = scope.picked.filter(({ component }) => !beyondLines.has(ROUTE_B_NAMES[component as RouteBComponent] ?? component));
  return { ...scope, picked, ...(picked.length ? {} : { protocol: "none" as const }), beyond_card_range: beyond };
}
