// The components a host-side selector scored for a lesson's question (owner, 2026-11-28): Jev, in Octos Learn's
// admission gate, answers one choice question over the component lines and a `none` choice, and the lesson's requests
// offer only the few it ranks highest, so a request carries the schema, guidance and catalog entries of those
// components and no others. Gemini refuses a response schema past about 14.3 KB (PROVIDER_SCHEMA_BUDGET_BYTES), and a
// request offering every component had 47 B left with every trial recipe on. Without scores every request offers
// every recipe, as before.
// The offered recipes are a parameter, so the tool entry point does not bundle the recipe registry, which
// lesson-plan.js loads lazily.

/**
 * The most components a lesson is offered. The Jev probe (2026-11-28): with the top 3, every needed component was
 * offered on 256 of 256 answers across three sets, a needed second component often below 0.05 but still in the top 3.
 */
export const COMPONENT_PICK_MAX = 3;

/** Jev's answer that no component fits: a reserved key, not a component. */
export const NO_COMPONENT = "none";

export class ComponentScoresError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

/** A component's score, from 0 to 1, by its ID; `none` is Jev's answer that no component fits. */
export type ComponentScores = Readonly<Record<string, number>>;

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
  /** The scores the host sent, as sent. */
  scores: ComponentScores;
  /** The picked components, highest score first (a tie in the order the catalog offers them). */
  picked: Array<{ component: string; score: number }>;
  /** Scored IDs this Coach does not offer (an unknown recipe, a trial that is off, a retired recipe): not an error. */
  ignored_not_offered: string[];
  /** True when `none` scored highest, so no component is offered. */
  none_first: boolean;
}

/**
 * The components a lesson is offered (the Jev probe's rule, 2026-11-28). When `none` scores above every component,
 * none: the lesson uses the general board tools only (formulas and notes). Otherwise the COMPONENT_PICK_MAX scored
 * recipes Coach offers with the highest scores, however small (rank decides, there is no floor), a tie in catalog
 * order. A scored ID Coach does not offer is left out and listed, never an error: the host may know components this
 * Coach does not offer. A tie between `none` and the top component offers the components.
 */
export function pickComponents(scores: ComponentScores, offered: readonly string[]): ComponentScope {
  const components = Object.entries(scores).filter(([id]) => id !== NO_COMPONENT);
  const noneFirst = Object.hasOwn(scores, NO_COMPONENT) && components.every(([, score]) => scores[NO_COMPONENT]! > score);
  const picked = noneFirst ? [] : offered
    .flatMap((component, order) => (Object.hasOwn(scores, component) ? [{ component, score: scores[component]!, order }] : []))
    .sort((left, right) => right.score - left.score || left.order - right.order)
    .slice(0, COMPONENT_PICK_MAX)
    .map(({ component, score }) => ({ component, score }));
  return {
    scores,
    picked,
    ignored_not_offered: components.map(([id]) => id).filter((id) => !offered.includes(id)),
    none_first: noneFirst,
  };
}
