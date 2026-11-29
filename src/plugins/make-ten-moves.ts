// The make-ten card's question as the model states it (OLL decision 0027, need K2N-19; owner, 2026-11-28: the component
// defines its data, the program never infers the question from where a number stands). The model writes one object,
// both fields required: `make_ten_question { first_addend, second_addend }`, the two addends in the order the question
// writes them (3 + 8 is { 3, 8 }). The frame that fills is the bigger addend's (the first when they are equal), and the
// smaller addend gives: OLL's rule, from the two addends as stated, so "which number to split" is never written again.
// The card takes no lesson numbers. Its one moving value is its own count in the bigger frame, which the demonstration
// moves by a target on the card (`make_ten_moves`: one more counter, the ten made, or from the start again); the practice
// is optional and states its own two addends (`make_ten_practice`).
// The checks here are the card's limits, in the question's own terms: what is left is a question the card cannot show,
// which takes the card out of the section (`LESSON_PLAN_CARD_LIMIT`), never a request to write it again. These rules
// are pure, so the compiler, the section facts and the judge agree on every value; the card's own rules are OLL's.
import { MAKE_TEN_PLACES, makeTenFault, makeTenFaultText, makeTenFreshCount, makeTenPracticeFault, makeTenProblemOf, type MakeTenProblem } from "octos-lesson-language/plugin-math";

/** The addends the card takes, as the model names them (OLL: 1 to 9). */
export const MAKE_TEN_ADDENDS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/** A target on the card's moving value, the count in the bigger frame: one more counter, the ten made, or its start again (a replay). */
export const MAKE_TEN_TARGETS = ["next_counter", "ten_made", "start_over"] as const;
export type MakeTenTarget = typeof MAKE_TEN_TARGETS[number];

export interface MakeTenQuestion { first_addend: number; second_addend: number }

/** The pair's sum, as the row's last blank and the practice's answer hold it. */
export const makeTenSum = (a: number, b: number): number => a + b;

/**
 * The card's problem from the stated question, or why this card cannot show it (`unstated`: no object, the bootstrap's
 * own gap, since a schema cannot require it there). A sum of ten or less is a question beyond the card.
 */
export function makeTenCardOf(value: unknown): { question: MakeTenQuestion; problem: MakeTenProblem } | { fault: string; unstated?: true } {
  const question = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  if (!question) return { fault: "the make-ten card states its question in make_ten_question (first_addend, second_addend), and this create states none", unstated: true };
  const { first_addend: a, second_addend: b } = question;
  const fault = makeTenFault(a, b);
  if (fault) return { fault: makeTenFaultText(fault, a, b) };
  return { question: { first_addend: a as number, second_addend: b as number }, problem: makeTenProblemOf(a as number, b as number) };
}

/**
 * The practice on the lesson's first card: its own two addends, another pair the card takes (not the question's, in
 * either order: OLL's rule). The problem, or why the card cannot set it (the task alone goes).
 */
export function makeTenPracticeOf(problem: MakeTenProblem, a: unknown, b: unknown): MakeTenProblem | { fault: string } {
  const fault = makeTenPracticeFault(problem, a, b);
  if (fault === "same_pair") return { fault: `the practice ${a} + ${b} is the card's own question (the same two numbers in either order): the learner's is another pair` };
  if (fault) return { fault: makeTenFaultText(fault, a, b) };
  return makeTenProblemOf(a as number, b as number);
}

/** The demonstration's steps: the count in the bigger frame at each value, from the bigger addend to ten (start first). */
export function makeTenPath(problem: MakeTenProblem): number[] {
  const start = makeTenFreshCount(problem.a, problem.b);
  return Array.from({ length: MAKE_TEN_PLACES - start + 1 }, (_unused, index) => start + index);
}

/** Where a target takes the count from step `at` (0 is the start): the step it reaches, never back (a replay is the start again). */
export function makeTenStepOf(problem: MakeTenProblem, at: number, target: MakeTenTarget): number {
  const last = makeTenPath(problem).length - 1;
  if (target === "start_over") return 0;
  if (target === "ten_made") return last;
  return Math.min(last, at + 1);
}

/** What the next value of the count in the bigger frame does, as the facts say it. */
export function makeTenNext(a: number, b: number, filled: number): string {
  const big = Math.max(a, b), small = a >= b ? b : a;
  return filled >= MAKE_TEN_PLACES ? `the ${big}'s frame holds ten at ${MAKE_TEN_PLACES}` : `the next value, ${filled + 1}, moves one of the ${small} into the ${big}'s frame`;
}

const FULL_WIDTH = /[０-９＝]/gu;
const halfWidth = (text: string) => text.replace(FULL_WIDTH, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0));

/**
 * Whether a task's words give away the practice's sum: a numeral that is the sum. The pair's own numbers are fine
 * to write (the card shows them); 10 is too (a ten frame holds ten, the point of the card).
 */
export function makeTenWordsGiveAnswer(words: string, sum: number): boolean {
  for (const match of halfWidth(String(words)).matchAll(/\d+/gu)) if (Number(match[0]) === sum) return true;
  return false;
}
