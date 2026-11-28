// The place-value times-ten card's question as the model states it (OLL decision 0028, need 35P-04; owner,
// 2026-11-28: the component defines its data, the program never infers the question from where a number stands).
// The model writes one object, every field required: `times_ten_question { kind, amount, unit, asked_unit }`.
// - a count, "amount of unit = ? asked_unit": 3 tenths = ? thousandths is { count, 3, tenths, thousandths }; 30 tens
//   = ? hundreds is { count, 30, tens, hundreds }; breaking or putting together, and how many places apart, follow
//   from the two named units (stated once);
// - a times question, "amount of unit is ? times amount of asked_unit": 700 and 70 is { times, 7, hundreds, tens }; a
//   times question compares neighbouring places, stated either way round ("0.3 is a tenth of 3" is { times, 3, tenths,
//   ones }): the same pair, which the card always shows larger first ("3 is ? times 0.3"). The places are both stated,
//   so nothing is guessed: the larger of two named places is the larger number.
// The card takes no lesson numbers. Its one moving value is its own "counted in", which the demonstration moves by a
// target on the card (`times_ten_moves`: the next unit, the unit asked, or from the start again); the practice is
// optional and states only its amount and unit (its question, direction and places apart are the card's).
// The checks here are the card's limits, in the question's own terms (never through OLL's reading of two numbers,
// which swaps a pair whose target is ten times its amount): what is left is a question the card cannot show, which
// takes the card out of the section (`LESSON_PLAN_CARD_LIMIT`), never a request to write it again. These rules are
// pure, so the compiler, the section facts and the judge agree on every value; the card's own rules are OLL's.
import {
  placeValueTimesTenFaultText, placeValueTimesTenOneDigit, placeValueTimesTenPath, placeValueTimesTenPracticeProblem,
  placeValueTimesTenProblemOfShape, type PlaceValueTimesTenProblem,
} from "octos-lesson-language/plugin-math";

/** The card's places, by name, highest first, as the model names a unit (OLL's chart: millions to thousandths). */
export const TIMES_TEN_PLACES = ["millions", "hundred_thousands", "ten_thousands", "thousands", "hundreds", "tens", "ones", "tenths", "hundredths", "thousandths"] as const;
export type TimesTenPlace = typeof TIMES_TEN_PLACES[number];
const PLACE_OF: Record<TimesTenPlace, number> = Object.fromEntries(TIMES_TEN_PLACES.map((name, index) => [name, 6 - index])) as Record<TimesTenPlace, number>;
const nameOf = (place: number): string => TIMES_TEN_PLACES[6 - place]?.replace("_", " ") ?? `place ${place}`;
/** One disk of a place, in thousandths (the card's unit). */
const unit = (place: number) => 10 ** (place + 3);

/** A target on the card's moving value, "counted in": the next unit on its path, the unit asked, or its start again (a replay). */
export const TIMES_TEN_TARGETS = ["next_unit", "unit_asked", "start_unit"] as const;
export type TimesTenTarget = typeof TIMES_TEN_TARGETS[number];

export interface TimesTenQuestion { kind: "count" | "times"; amount: number; unit: TimesTenPlace; asked_unit: TimesTenPlace }
export interface TimesTenShape { question: "count" | "times"; toward: "right" | "left"; apart: 1 | 2 }

/** A value in thousandths as the plain decimal a lesson writes: 300 -> 0.3. */
export const timesTenDecimal = (thousandths: number): number => Number((thousandths / 1000).toFixed(3));

/** The stated question, or why it is not one (a field missing or not one the card names). */
export function timesTenQuestionOf(value: unknown): TimesTenQuestion | { fault: string } {
  const question = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  if (!question) return { fault: "the times-ten card states its question in times_ten_question (kind, amount, unit, asked_unit), and this create states none" };
  const { kind, amount, unit: said, asked_unit: asked } = question;
  if (kind !== "count" && kind !== "times") return { fault: "times_ten_question.kind is count or times" };
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 1) return { fault: "times_ten_question.amount is a whole number, 1 or more" };
  if (!TIMES_TEN_PLACES.includes(said as TimesTenPlace) || !TIMES_TEN_PLACES.includes(asked as TimesTenPlace)) {
    return { fault: `times_ten_question.unit and asked_unit are places, one of ${TIMES_TEN_PLACES.join(", ")}` };
  }
  return { kind, amount, unit: said as TimesTenPlace, asked_unit: asked as TimesTenPlace };
}

/** The shape the question's two units make (stated once: never written again). */
export function timesTenShapeOf(question: TimesTenQuestion): TimesTenShape {
  const from = PLACE_OF[question.unit], to = PLACE_OF[question.asked_unit];
  if (question.kind === "times") return { question: "times", toward: "right", apart: 1 };
  return { question: "count", toward: to < from ? "right" : "left", apart: Math.min(2, Math.max(1, Math.abs(from - to))) as 1 | 2 };
}

/**
 * Why `amount` of `from` asked in `to` is not a problem this card shows, in the question's own words, or undefined.
 * `kind` is the card's question. The order is the card's: the units, then the amount, then what the card holds.
 */
function limitOf(kind: "count" | "times", amount: number, from: number, to: number): string | undefined {
  const said = `${amount} ${nameOf(from)}`;
  if (kind === "times") {
    if (Math.abs(to - from) !== 1) return `a times question compares neighbouring places: ${nameOf(from)} and the place next to it (not ${nameOf(to)})`;
    const larger = placeValueTimesTenOneDigit(amount * unit(Math.max(from, to)));
    if (!larger || larger.place > 6) return `${amount} ${nameOf(Math.max(from, to))} is not one digit in one place of the card's chart (millions to thousandths)`;
    if (!placeValueTimesTenOneDigit(amount * unit(Math.min(from, to)))) return `${amount} ${nameOf(Math.min(from, to))} is not one digit in one place of the card's chart (millions to thousandths)`;
    return undefined;
  }
  if (from === to) return `${said} asked in ${nameOf(to)} is the same unit: the card counts an amount in another unit`;
  const apart = Math.abs(from - to);
  if (apart > 2) return `${nameOf(from)} and ${nameOf(to)} are ${apart} places apart: the card counts in a unit at most two places away`;
  const value = placeValueTimesTenOneDigit(amount * unit(from));
  if (!value || value.place > 6) return `${said} is not one digit in one place of the card's chart (millions to thousandths): the card moves one digit's disks`;
  if (to < from) {
    // Breaking: each of the amount's disks breaks; the card holds 1 to 9 of them.
    if (amount > 9) return `${said} broken into ${nameOf(to)}: the card breaks 1 to 9 disks of the unit the question names`;
    return undefined;
  }
  // Putting together: the amount is a whole number of the unit asked, 1 to 9 of them.
  if (amount % 10 ** apart !== 0) return `${said} is not a whole number of ${nameOf(to)}`;
  if (amount / 10 ** apart > 9) return `${said} make ${amount / 10 ** apart} ${nameOf(to)}: the card puts together 1 to 9 of the unit asked`;
  return undefined;
}

/**
 * The card's problem from the stated question, or why this card cannot show it (`limit`: a question beyond the card,
 * which takes the card out of the section) or why it is not stated (`unstated`, the bootstrap's own gap: a schema
 * cannot require the object there). OLL then reads the problem with the stated shape: a difference would be a fault.
 */
export function timesTenProblemOf(value: unknown): { question: TimesTenQuestion; shape: TimesTenShape; problem: PlaceValueTimesTenProblem; offset: number } | { fault: string; unstated?: true } {
  const question = timesTenQuestionOf(value);
  if ("fault" in question) return { fault: question.fault, unstated: true };
  const from = PLACE_OF[question.unit], to = PLACE_OF[question.asked_unit];
  const limit = limitOf(question.kind, question.amount, from, to);
  if (limit) return { fault: limit };
  const shape = timesTenShapeOf(question);
  // A times pair is the larger number "? times" the smaller, whichever of the two places the question names first.
  const amount = question.amount * unit(question.kind === "times" ? Math.max(from, to) : from);
  const target = question.kind === "times" ? question.amount * unit(Math.min(from, to)) : unit(to);
  const problem = placeValueTimesTenProblemOfShape(shape, amount, target) as PlaceValueTimesTenProblem | { fault: string };
  if ("fault" in problem) {
    // The one OLL reading left: a times pair whose digit is 1 (100 and 10) is read as a count (an OLL follow-up).
    return { fault: question.kind === "times" && placeValueTimesTenOneDigit(amount)?.digit === 1
      ? `the card does not yet show a times pair whose digit is 1 (${timesTenDecimal(amount)} and ${timesTenDecimal(target)})`
      : placeValueTimesTenFaultText(problem.fault as Parameters<typeof placeValueTimesTenFaultText>[0], amount, target) };
  }
  // How far, and which way, the unit asked stands from the unit stated: a practice of the card's kind stands the same.
  return { question, shape, problem, offset: to - from };
}

/**
 * The practice on a card: `amount` of `unit`, the card's own question, direction and places apart (the unit asked is
 * the program's). The problem, or why the card cannot set it (the task alone goes).
 */
export function timesTenPracticeOf(card: { shape: TimesTenShape; problem: PlaceValueTimesTenProblem; offset: number }, amount: unknown, said: unknown): PlaceValueTimesTenProblem | { fault: string } {
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 1) return { fault: "the practice's amount is a whole number, 1 or more" };
  if (!TIMES_TEN_PLACES.includes(said as TimesTenPlace)) return { fault: `the practice's unit is a place, one of ${TIMES_TEN_PLACES.join(", ")}` };
  const from = PLACE_OF[said as TimesTenPlace];
  // The practice's other place stands where the card's does from its stated unit (the same direction and distance).
  const to = from + card.offset;
  if (to < -3 || to > 6) return { fault: `${amount} ${nameOf(from)} has no unit ${Math.abs(card.offset) === 2 ? "two places" : "one place"} ${card.offset < 0 ? "right" : "left"} on the card's chart` };
  const limit = limitOf(card.shape.question, amount, from, to);
  if (limit) return { fault: limit };
  const value = amount * unit(card.shape.question === "times" ? Math.max(from, to) : from);
  const target = card.shape.question === "times" ? amount * unit(Math.min(from, to)) : unit(to);
  const practice = placeValueTimesTenPracticeProblem(card.problem, value, target) as PlaceValueTimesTenProblem | { fault: string };
  if ("fault" in practice) {
    return { fault: practice.fault === "same_as_example" ? "the practice is the card's own question: the learner's is another amount or unit"
      : placeValueTimesTenFaultText(practice.fault as Parameters<typeof placeValueTimesTenFaultText>[0], value, target) };
  }
  return practice;
}

/** The demonstration's steps along the card's path: counted in at each value, in thousandths (start first). */
export const timesTenPath = (problem: PlaceValueTimesTenProblem): number[] => placeValueTimesTenPath(problem);

/** Where a target takes counted in from step `at` (0 is the start): the step it reaches, never back (a replay is the start again). */
export function timesTenStepOf(problem: PlaceValueTimesTenProblem, at: number, target: TimesTenTarget): number {
  const last = timesTenPath(problem).length - 1;
  if (target === "start_unit") return 0;
  if (target === "unit_asked") return last;
  return Math.min(last, at + 1);
}

const FULL_WIDTH = /[０-９．，＝]/gu;
const halfWidth = (text: string) => text.replace(FULL_WIDTH, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0));

/**
 * Whether a task's words give away the practice's count (a numeral that is it: 500 hundredths, or a times pair's
 * renamed count). The amount and target themselves are fine to write (the card shows them), and so is 10, the
 * rule's own number ("10 of one place make 1 of the next"): a practice whose count is 10 (1 one = 10 tenths) is
 * never dropped for it, since words cannot say the rule without it.
 */
export function placeValueTimesTenWordsGiveAnswer(words: string, practice: PlaceValueTimesTenProblem): boolean {
  const count = practice.question === "times" ? practice.renamed! : practice.result;
  if (count === 10) return false;
  const shown = new Set([practice.amount, practice.target].map(timesTenDecimal));
  for (const match of halfWidth(String(words)).matchAll(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d*\.\d+|\d+/gu)) {
    const value = Number(match[0].replace(/,/gu, ""));
    if (value === count && !shown.has(value)) return true;
  }
  return false;
}
