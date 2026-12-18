// The components a host-side selector scored for a lesson's question (owner, 2026-11-28): Jev, in Octos Learn's
// admission gate, answers one choice question over the component lines and a `none` choice, and the lesson's requests
// offer only the few it ranks highest, so a request carries the schema, guidance and catalog entries of those
// components and no others. Gemini refuses a response schema past about 14.3 KB (PROVIDER_SCHEMA_BUDGET_BYTES), and a
// request offering every component had 47 B left with every trial recipe on. Since the four place-value cards were
// adopted (owner, 2026-11-29) a request offering every component is past it (about 16 KB), so a lesson whose host sent
// no scores, for whatever reason, is offered no component: plain board writing, the owner's rule for no Jev answer.
// The offered recipes are a parameter, so the tool entry point does not bundle the recipe registry, which
// lesson-plan.js loads lazily.

/**
 * The most components a lesson is offered. The Jev probe (2026-11-28): with the top 3, every needed component was
 * offered on 256 of 256 answers across three sets, a needed second component often below 0.05 but still in the top 3.
 */
export const COMPONENT_PICK_MAX = 3;

/**
 * How sure Jev must be that no component fits before a lesson is board only (owner, 2026-11-29): `none` must score
 * highest and at least this. The photo probe (PROBE-2026-11-28.md, photos): a system of two linear equations scored
 * none 0.54 and function_plot 0.41, and a graph of the two lines would help; below the bar the components are offered,
 * unless COMPONENT_NONE_MARGIN applies. Phase 2B-2 lowered it to 0.70 for the primes question JC-090, whose `none` score
 * fell as lines were added (0.88-0.90 with 30 lines, 0.81-0.85 with 34, 0.72-0.75 with 38); that step is reverted
 * (owner, 2026-12-08): 0.70 was fitted to one question, the re-check gave JC-090 `none` 0.69 with `share` 0.13-0.14, and
 * Jev's run-to-run spread reaches 0.07. The margin rule settles JC-090 instead.
 */
export const COMPONENT_NONE_CERTAIN = 0.8;

/**
 * How far ahead `none` must be for a lesson to be board only below COMPONENT_NONE_CERTAIN (owner, 2026-12-08): `none`
 * scores above every component and the best line this Coach offers scores less than this times `none`; exactly this
 * times `none` is offered. The best offered line is the highest-scored line of the offered catalog, legacy or route B,
 * after the route B floor (owner, 2026-12-08, second step): a line Coach holds or does not offer, or a route B line
 * below ROUTE_B_SCORE_FLOOR, cannot be offered, so it does not keep the lesson off the board. A ratio, not a bar, so it
 * holds as each added Jev line takes some of `none`'s score: every run of the primes question JC-090 is board only by
 * it (top component / none 0.06-0.20), and the photo probe's IM-03 (none 0.54, function_plot 0.41: 0.76) keeps its
 * offer.
 */
export const COMPONENT_NONE_MARGIN = 0.5;

/**
 * The least Jev score at which a route B line is offered (owner, 2026-12-07, after the confirming run's CB-08: a fraction
 * question offered the picture graph at 0.02 drew an awkward chart). Chosen on every recorded Jev score set (810 sets,
 * 164 route B scores above 0): every route B line a data question needed first scored 0.59 or more, and the noise
 * (a chart for a question about something else, or a second chart beside the right one) scored 0.10 or less; 0.12 sits in
 * the empty gap between 0.10 and 0.14, where both repeats of every recorded question fall on the same side. A route B
 * line below it is not a route B candidate; the solution line, which the legacy family also offers, stays a legacy
 * candidate. Recheck it whenever new route B lines join: the bar chart's scores fell from 0.91-1 to 0.65-0.75 when the
 * four data-chart lines were added.
 */
export const ROUTE_B_SCORE_FLOOR = 0.12;

/** Jev's answer that no component fits: a reserved key, not a component. */
export const NO_COMPONENT = "none";

export class ComponentScoresError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

/** A component's score, from 0 to 1, by its ID; `none` is Jev's answer that no component fits. */
export type ComponentScores = Readonly<Record<string, number>>;

/**
 * Why a host has no scores (`component_scores_unavailable`): the owner's decision (2026-11-28) is that a lesson with no
 * Jev answer is plain board writing, offered no component. Learn sends exactly one of the two fields when its gate asked
 * Jev. A host that sends neither (a gate that did not ask, or a host without Jev) is no Jev answer too, traced as
 * NO_SCORES_SENT: offering every component would be past the provider's schema budget since the four place-value cards
 * were adopted (2026-11-29).
 */
export const COMPONENT_SCORES_UNAVAILABLE_REASONS = ["jev_not_configured", "jev_failed", "jev_timeout", "jev_no_component_answer"] as const;
export type ComponentScoresUnavailable = typeof COMPONENT_SCORES_UNAVAILABLE_REASONS[number];

/** The trace's reason when the host sent neither field: Coach's own, not a value a host may send. */
export const NO_SCORES_SENT = "not_sent";

/** Checks the reason; sending it beside `component_scores` is invalid. Undefined when absent. */
export function parseComponentScoresUnavailable(value: unknown, scores: unknown): ComponentScoresUnavailable | undefined {
  if (value === undefined) return undefined;
  if (scores !== undefined) {
    throw new ComponentScoresError("LESSON_COMPONENT_SCORES_INVALID", "send component_scores or component_scores_unavailable, not both");
  }
  if (!(COMPONENT_SCORES_UNAVAILABLE_REASONS as readonly unknown[]).includes(value)) {
    throw new ComponentScoresError("LESSON_COMPONENT_SCORES_INVALID", `component_scores_unavailable must be one of ${COMPONENT_SCORES_UNAVAILABLE_REASONS.join(", ")}`);
  }
  return value as ComponentScoresUnavailable;
}

/** Checks the field's shape; IDs are checked against the offered recipes by pickComponents. Undefined when absent. */
export function parseComponentScores(value: unknown): ComponentScores | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ComponentScoresError("LESSON_COMPONENT_SCORES_INVALID", "component_scores must be an object mapping component IDs to scores from 0 to 1");
  }
  for (const [id, score] of Object.entries(value)) {
    if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 1) {
      throw new ComponentScoresError("LESSON_COMPONENT_SCORES_INVALID", `component_scores.${id} must be a number from 0 to 1`);
    }
  }
  return Object.fromEntries(Object.entries(value)) as ComponentScores;
}

export interface ComponentScope {
  /** The scores the host sent, as sent (absent when it sent why it has none). */
  scores?: ComponentScores;
  /** Why the host has no scores, or NO_SCORES_SENT when it sent neither field: no component is offered. */
  unavailable?: ComponentScoresUnavailable | typeof NO_SCORES_SENT;
  /** The picked components, highest score first (a tie in the order the catalog offers them). */
  picked: Array<{ component: string; score: number }>;
  /** Scored IDs this Coach does not offer (an unknown recipe, a trial that is off, a retired recipe): not an error. */
  ignored_not_offered: string[];
  /** True when `none` scored highest. */
  none_first: boolean;
  /** True when `none` scored highest and at least COMPONENT_NONE_CERTAIN, so no component is offered. */
  none_certain: boolean;
  /** True when `none` scored highest and the best offered line less than COMPONENT_NONE_MARGIN times it, so no component is offered. */
  none_clear: boolean;
}

/**
 * The components a lesson is offered (the Jev probe's rule, 2026-11-28; owner, 2026-11-29). When `none` scores above
 * every component and at least COMPONENT_NONE_CERTAIN, or above every component with the best offered component below
 * COMPONENT_NONE_MARGIN times it (owner, 2026-12-08), none: the lesson uses the general board tools only (formulas and
 * notes). Otherwise, `none` first below the bar included, the COMPONENT_PICK_MAX recipes
 * Coach offers with the highest scores above 0, however small (rank decides among them), a tie in catalog order. A
 * recipe Jev scored 0 is never picked (the paid run on d1e16fd, 2026-11-28: PT-01 was offered function_plot and
 * unit_circle_projection to fill three), so when none scores above 0 the lesson is offered none. A scored ID Coach does
 * not offer is left out and listed, never an error: the host may know components this Coach does not offer. A tie
 * between `none` and the top component offers the components.
 */
export function pickComponents(scores: ComponentScores, offered: readonly string[]): ComponentScope {
  const components = Object.entries(scores).filter(([id]) => id !== NO_COMPONENT);
  const noneFirst = Object.hasOwn(scores, NO_COMPONENT) && components.every(([, score]) => scores[NO_COMPONENT]! > score);
  const noneCertain = noneFirst && scores[NO_COMPONENT]! >= COMPONENT_NONE_CERTAIN;
  // noneFirst compares `none` with every scored line; the margin with the best line offered here (0 when none is scored).
  const bestOffered = Math.max(0, ...offered.flatMap((component) => (Object.hasOwn(scores, component) ? [scores[component]!] : [])));
  const noneClear = noneFirst && bestOffered < COMPONENT_NONE_MARGIN * scores[NO_COMPONENT]!;
  const picked = noneCertain || noneClear ? [] : offered
    .flatMap((component, order) => (Object.hasOwn(scores, component) && scores[component]! > 0 ? [{ component, score: scores[component]!, order }] : []))
    .sort((left, right) => right.score - left.score || left.order - right.order)
    .slice(0, COMPONENT_PICK_MAX)
    .map(({ component, score }) => ({ component, score }));
  return {
    scores,
    picked,
    ignored_not_offered: components.map(([id]) => id).filter((id) => !offered.includes(id)),
    none_first: noneFirst,
    none_certain: noneCertain,
    none_clear: noneClear,
  };
}

/** No scores, for the reason the host gives or NO_SCORES_SENT: no component is offered, the lesson is plain board writing. */
export function noComponents(unavailable: ComponentScoresUnavailable | typeof NO_SCORES_SENT): ComponentScope {
  return { unavailable, picked: [], ignored_not_offered: [], none_first: false, none_certain: false, none_clear: false };
}

/** A component family: its offered components, each with the Jev line that scores it. */
export interface ComponentFamily {
  name: "legacy" | "route_b";
  /** In catalog order: the component, and its Jev line id (a legacy recipe's line is its own name). */
  components: ReadonlyArray<{ component: string; line: string }>;
}

/** A component of the other family that would have been in Jev's top COMPONENT_PICK_MAX: left out by the lesson's protocol. */
export interface DroppedByProtocol {
  /** Jev's line id. */
  line: string;
  score: number;
  /** Its place among the ranked lines (1 = highest). */
  rank: number;
}

export interface ProtocolScope extends ComponentScope {
  /** The lesson's protocol: the family of Jev's highest-scored line; `none` when no component is offered. */
  protocol: "legacy" | "route_b" | "none";
  /** Each picked component with its place among the ranked lines (every line scored above 0, route B lines from ROUTE_B_SCORE_FLOOR), across both families. */
  picked: Array<{ component: string; score: number; rank?: number }>;
  dropped_by_protocol: DroppedByProtocol[];
  /** Route B lines Jev scored above 0 but below ROUTE_B_SCORE_FLOOR: not offered as route B (owner, 2026-12-07). */
  below_route_b_floor: Array<{ line: string; score: number }>;
  /** Route B cards not offered because the request's fractions are past what they draw (A3; component-offer.ts). */
  beyond_card_range?: Array<{ line: string; denominator: number; limit: number }>;
}

/**
 * One protocol per lesson (Phase 2A, owner 2026-12-06, decision 1(a)): the legacy components and the route B components
 * are never offered in one request, because their outline and section protocols differ. Every line Jev scored above 0
 * that some family offers is ranked, highest first, a tie in catalog order (the legacy catalog, then route B). The
 * family of the first is the lesson's protocol; a line both families offer (the solution number line, decision 2(b)) makes
 * the lesson route B when it is first, and is offered as the legacy component below a legacy first. A route B line scored
 * below ROUTE_B_SCORE_FLOOR (owner, 2026-12-07) is not a route B candidate: it is left out of the ranking and listed in
 * `below_route_b_floor`, and the solution line below it is ranked as the legacy line only. Up to COMPONENT_PICK_MAX
 * lines of that family are offered: legacy lines scored above 0 (today's floor for the legacy catalog, however small),
 * route B lines at the floor or above. A line of the other family that would have been in the top COMPONENT_PICK_MAX
 * is recorded as dropped by protocol, never offered. The `none` rules are pickComponents's: `none_first` and the certain
 * rule over every scored line; the margin over the best ranked line, either family, after the route B floor.
 */
export function pickComponentsByProtocol(scores: ComponentScores, legacy: ComponentFamily, routeB: ComponentFamily): ProtocolScope {
  const base = pickComponents(scores, legacy.components.map(({ component }) => component));
  const families = [legacy, routeB];
  // Each line once, at its first catalog place.
  const lines = new Map<string, { order: number; families: Map<ComponentFamily["name"], string> }>();
  let order = 0;
  for (const family of families) {
    for (const { component, line } of family.components) {
      const entry = lines.get(line) ?? { order: order, families: new Map() };
      entry.families.set(family.name, component);
      lines.set(line, entry);
      order += 1;
    }
  }
  const belowFloor: Array<{ line: string; score: number }> = [];
  const ranked = [...lines.entries()]
    .flatMap(([line, entry]) => {
      if (!Object.hasOwn(scores, line) || !(scores[line]! > 0)) return [];
      const score = scores[line]!;
      if (score >= ROUTE_B_SCORE_FLOOR || !entry.families.has("route_b")) return [{ line, score, ...entry }];
      belowFloor.push({ line, score });
      const families = new Map([...entry.families].filter(([name]) => name !== "route_b"));
      return families.size ? [{ line, score, order: entry.order, families }] : [];
    })
    .sort((left, right) => right.score - left.score || left.order - right.order)
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
  const offeredIds = new Set(lines.keys());
  const ignored = Object.keys(scores).filter((id) => id !== NO_COMPONENT && !offeredIds.has(id));
  // The margin over both families: the best ranked line (route B from the floor), not the legacy catalog's best alone.
  const noneClear = base.none_first && (ranked[0]?.score ?? 0) < COMPONENT_NONE_MARGIN * scores[NO_COMPONENT]!;
  if (base.none_certain || noneClear || ranked.length === 0) {
    return { ...base, picked: [], ignored_not_offered: ignored, protocol: "none", dropped_by_protocol: [], below_route_b_floor: belowFloor, none_clear: noneClear };
  }
  const first = ranked[0]!;
  const protocol: "legacy" | "route_b" = first.families.has("route_b") ? "route_b" : "legacy";
  const picked = ranked.filter((entry) => entry.families.has(protocol)).slice(0, COMPONENT_PICK_MAX)
    .map((entry) => ({ component: entry.families.get(protocol)!, score: entry.score, rank: entry.rank }));
  const dropped = ranked.slice(0, COMPONENT_PICK_MAX).filter((entry) => !entry.families.has(protocol))
    .map(({ line, score, rank }) => ({ line, score, rank }));
  return { ...base, picked, ignored_not_offered: ignored, protocol, dropped_by_protocol: dropped, below_route_b_floor: belowFloor, none_clear: noneClear };
}
