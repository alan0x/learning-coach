import type { LessonPlanOutline, LessonPlanVisualContent } from "../lesson-plan.js";
import { MATH_SECTION_FACTS } from "./math-facts.js";

/** What Coach knows about a course visual when it writes a later section. */
export interface SectionFactsInput {
  section: number;
  mode: "create" | "reuse";
  /** The visual as created in an earlier section, when it is reused. */
  established?: LessonPlanVisualContent;
  numbers: LessonPlanOutline["numbers"];
  /** Each shared number's value when this section starts. */
  state: ReadonlyMap<number, number>;
  /** The lesson's language, when the request names one (a card whose own words differ by language). */
  language?: string;
  /**
   * A card moved by targets on it (the times-ten card): the targets earlier sections played on this card, in order;
   * the practice written on it; and, for a later card of the kind, the lesson's first card as created, with its practice.
   */
  card?: {
    moves: readonly string[];
    practice?: { amount: number; unit: string };
    first?: { established: LessonPlanVisualContent; practice?: { amount: number; unit: string } };
  };
}

/**
 * Program-computed facts a recipe adds to the section's visuals_for_section
 * entry: `lead` before the entry's own fields, `facts` after them.
 */
export interface SectionFacts {
  lead?: Record<string, unknown>;
  facts?: Record<string, unknown>;
}

export type SectionFactsHook = (input: SectionFactsInput) => SectionFacts;

/** Section-fact hooks of the installed plugins, keyed by recipe. */
// Null prototype, like RECIPE_HOOKS: unknown names find nothing.
export const SECTION_FACTS: Readonly<Record<string, SectionFactsHook | undefined>> = Object.assign(Object.create(null), MATH_SECTION_FACTS);
