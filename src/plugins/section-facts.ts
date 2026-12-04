import type { LessonPlanOutline, LessonPlanVisualContent } from "../lesson-plan.js";
import { MATH_SECTION_FACTS } from "./math-facts.js";
import { SHARED_SECTION_FACTS } from "./shared-facts.js";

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
  /** Parts earlier sections added to the visual (`card_add`; the figure, decision 0030 amendment 1), in order. */
  added?: ReadonlyArray<Record<string, unknown>>;
  /**
   * A card moved by targets on it (the times-ten card), as the sections before this one compiled: the step it shows
   * (0 is its start; what played, never what was written and left out), the practice it built into a task; and, for a
   * later card of the kind, the lesson's first card as created, with its practice.
   */
  card?: {
    step: number;
    practice?: Record<string, unknown>;
    first?: { established: LessonPlanVisualContent; practice?: Record<string, unknown> };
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
export const SECTION_FACTS: Readonly<Record<string, SectionFactsHook | undefined>> = Object.assign(Object.create(null), MATH_SECTION_FACTS, SHARED_SECTION_FACTS);
