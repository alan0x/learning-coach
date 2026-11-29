// The place-value compare card's question as the model states it (OLL decision 0029, need 35P-06; owner, 2026-11-28:
// the component defines its data, the program never infers the question from where a number stands). The model writes
// one object, both fields required: `place_value_compare_question { first, second }`, each number as the question
// writes it, as text ("0.70" keeps its zero: 0.7 and 0.70 are a pair), read with OLL's own parser. Nothing else is
// stated: the columns, the deciding place, the true sign and where the demonstration ends are the card's.
// The card takes no lesson numbers. Its one moving value is its own "compared" (the places judged from the left, then
// the sign), which the demonstration moves by a target on the card (`place_value_compare_moves`: the next place, on to
// the sign, or from the start again); no target carries a value, so no demonstration stops on a value the model wrote
// (review 3). The practice is optional and states its own pair (`place_value_compare_practice`).
// The checks here are the card's limits, in the question's own terms: what is left is a question the card cannot show,
// which takes the card out of the section (`LESSON_PLAN_CARD_LIMIT`), never a request to write it again. These rules
// are pure, so the compiler, the section facts and the judge agree on every value; the card's own rules are OLL's.
import {
  placeValueCompareDemoEnd, placeValueCompareFault, placeValueCompareFaultText, placeValueCompareParse, placeValueComparePairOf,
  placeValueComparePracticeFault,
  type PlaceValueCompareNumber, type PlaceValueComparePair, type PlaceValueCompareSign,
} from "octos-lesson-language/plugin-math";

/**
 * A target on the card's moving value, "compared": the next place from the left (once the deciding place is judged,
 * the next step chooses the sign), every place left and then the sign, or the card fresh again (a replay).
 */
export const COMPARE_TARGETS = ["next_place", "to_sign", "start_over"] as const;
export type CompareTarget = typeof COMPARE_TARGETS[number];

/** The longest numeral the card takes, written with commas, is 13 characters (9,999,999.999): the schema's cap. */
export const COMPARE_NUMERAL_LENGTH = 16;

export interface CompareQuestion { first: string; second: string }
export interface CompareProblem { question: CompareQuestion; numbers: [PlaceValueCompareNumber, PlaceValueCompareNumber]; pair: PlaceValueComparePair }

const FULL_WIDTH = /[０-９．，＜＞＝]/gu;
const halfWidth = (text: string) => text.replace(FULL_WIDTH, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0));

/** A number as written ("0.70", "7,284", "０.７"), as the card holds it, or why the card cannot hold it. */
export function compareNumeralOf(text: unknown): PlaceValueCompareNumber | { fault: string } {
  if (typeof text !== "string" || !text.trim()) return { fault: "a number is written as text, as the question writes it (\"0.70\", \"7284\")" };
  const written = halfWidth(text).replace(/。/gu, ".").trim();
  // A comma groups thousands before the point, and nothing else: OLL's parser drops every comma, so "0,7" would be 7.
  if (written.includes(",") && !/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/u.test(written)) {
    return { fault: `"${text}" is not a number the card writes: a comma only groups thousands before the point (7,284; 0.7, never 0,7)` };
  }
  const read = placeValueCompareParse(written);
  if (!read) return { fault: `"${text}" is not a number the card writes: digits, at most seven before the point (0 to 9,999,999.999)` };
  if (read.value === undefined) return { fault: `"${text}" has ${read.dec} decimals: the card writes at most three (thousandths)` };
  return { value: read.value, dec: read.dec };
}

/** The stated question, or why it is not one (a field missing or not text). */
export function compareQuestionOf(value: unknown): CompareQuestion | { fault: string } {
  const question = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  if (!question) return { fault: "the compare card states its question in place_value_compare_question (first, second), and this create states none" };
  if (typeof question.first !== "string" || typeof question.second !== "string") {
    return { fault: "place_value_compare_question.first and second are the two numbers as written, as text" };
  }
  return { first: question.first, second: question.second };
}

/** A pair the card takes, in the question's own words, or why it is not one (OLL's faults). */
function pairOf(first: unknown, second: unknown): { numbers: [PlaceValueCompareNumber, PlaceValueCompareNumber]; pair: PlaceValueComparePair } | { fault: string } {
  const a = compareNumeralOf(first);
  if ("fault" in a) return a;
  const b = compareNumeralOf(second);
  if ("fault" in b) return b;
  const fault = placeValueCompareFault(a, b);
  if (fault) return { fault: placeValueCompareFaultText(fault, a, b) };
  return { numbers: [a, b], pair: placeValueComparePairOf(a, b) };
}

/**
 * The card's pair from the stated question, or why this card cannot show it (`limit`: a question beyond the card, which
 * takes the card out of the section) or why it is not stated (`unstated`, the bootstrap's own gap: a schema cannot
 * require the object there).
 */
export function compareProblemOf(value: unknown): CompareProblem | { fault: string; unstated?: true } {
  const question = compareQuestionOf(value);
  if ("fault" in question) return { fault: question.fault, unstated: true };
  const found = pairOf(question.first, question.second);
  return "fault" in found ? found : { question, ...found };
}

/**
 * The practice on a card: its own pair as written. The pair, or why the card cannot set it (the task alone goes): a pair
 * the card does not take, the question's pair in either order, or the question's values written another way.
 */
export function comparePracticeOf(card: CompareProblem, first: unknown, second: unknown): PlaceValueComparePair | { fault: string } {
  const found = pairOf(first, second);
  if ("fault" in found) return found;
  const [pa, pb] = found.numbers;
  const [a, b] = card.numbers;
  if (placeValueComparePracticeFault(card.pair, pa, pb) === "same_pair") {
    return { fault: "the practice is the card's own question (the same two numbers, in either order): the learner's is another pair" };
  }
  // OLL compares the values a practice starts on: the question's values written another way (0.5 and 0.500 after 0.5
  // and 0.50) would be the lesson's own pair there.
  if ([[pa, pb], [pb, pa]].some(([x, y]) => x!.value === a.value && y!.value === b.value)) {
    return { fault: "the practice is the card's own question written another way: the learner's is another pair" };
  }
  return found.pair;
}

/** The demonstration's last value on a pair: every place to the deciding one judged, then the sign. */
export const compareEnd = (pair: PlaceValueComparePair): number => placeValueCompareDemoEnd(pair);

/** Where a target takes compared from step `at` (0 is the start): the step it reaches, never back (a replay is the start again). */
export function compareStepOf(pair: PlaceValueComparePair, at: number, target: CompareTarget): number {
  const end = compareEnd(pair);
  if (target === "start_over") return 0;
  if (target === "to_sign") return end;
  return Math.min(end, at + 1);
}

/** A number as written: 0.70, 4530 (plain digits). */
export const compareNumeral = (n: PlaceValueCompareNumber): string =>
  `${Math.floor(n.value / 1000)}${n.dec ? `.${String(n.value % 1000).padStart(3, "0").slice(0, n.dec)}` : ""}`;

/**
 * Whether a task's words give away the practice's answer: the practice's two numbers with the true sign between
 * them ("5602 < 5620", or the other way round "5620 > 5602"), or the words for it ("5602 is less than 5620", 「5620
 * 大于 5602」, 「5620 比 5602 大」). The two numbers alone are fine to write (the card shows them).
 */
export function compareWordsGiveAnswer(words: string, practice: PlaceValueComparePair): boolean {
  const text = halfWidth(String(words)).replace(/(\d),(?=\d{3})/gu, "$1");
  const flip = { ">": "<", "<": ">", "=": "=" } as const;
  // The sign, or the words for it between the two numbers (English and Chinese), or 「x 比 y (更) 大」, 「x 和 y 相等」.
  const between: Record<PlaceValueCompareSign, string[]> = {
    ">": [">", "is (?:greater|bigger|larger|more) than", "greater than", "bigger than", "larger than", "大于", "比\\s*Q\\s*(?:更|还|要)?\\s*(?:大|多)"],
    "<": ["<", "is (?:less|smaller|fewer) than", "less than", "smaller than", "小于", "比\\s*Q\\s*(?:更|还|要)?\\s*(?:小|少)"],
    "=": ["=", "equals", "is equal to", "is the same as", "等于", "(?:和|与|跟|同)\\s*Q\\s*(?:是)?\\s*(?:一样大|一样|相等|相同)", "and\\s*Q\\s*are\\s*(?:equal|the same)"],
  };
  // A number as the words may write it: the practice's value with any trailing zeros after the point (0.3, 0.30 and
  // 0.300 are the same value: words that write the sign between 0.30 and 0.29 give away 0.3 < 0.29's answer too).
  const valueOf = (value: number) => {
    const whole = Math.floor(value / 1000), frac = String(value % 1000).padStart(3, "0").replace(/0+$/u, "");
    return `${whole}${frac ? `\\.${frac}0*` : "(?:\\.0+)?"}`;
  };
  const x = practice.a, y = practice.b;
  const num = (value: number) => `(?<!\\d)(?<!\\d\\.)${valueOf(value)}(?!\\d)(?!\\.\\d)`;
  const said = (p: number, sign: PlaceValueCompareSign, q: number) => between[sign].some((part) => (part.includes("Q")
    ? new RegExp(`${num(p)}\\s*${part.replace("Q", num(q))}`, "iu")
    : new RegExp(`${num(p)}\\s*(?:${part})\\s*${num(q)}`, "iu")).test(text));
  return said(x, practice.relation, y) || said(y, flip[practice.relation], x);
}
