// Marks a recipe's provider schema may carry for the section schema to fill in. A mark is Coach's own: it is replaced
// where the section is built and removed before any request is sent (lesson-plan-schema.ts). This module imports
// nothing, so a recipe's schema can use it without an import cycle.

/**
 * A field that names one of the lesson's numbers as the lesson's formulas do (n1, n2…). Each section's schema offers
 * exactly the numbers that section may use, so the provider cannot write another: paid run 2 of the figure
 * (2026-12-01) lost a call when FIG-01 wrote "1" for n1 in a part's `appears`.
 */
export const LESSON_NUMBER_NAME_MARK = "coach_lesson_number_name";

/** The schema of a field that names a lesson number: text until the section schema offers the section's numbers. */
export const LESSON_NUMBER_NAME = { type: "string", [LESSON_NUMBER_NAME_MARK]: true } as const;
