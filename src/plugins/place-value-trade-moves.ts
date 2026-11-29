// The place-value trade card's question as the model states it (OLL decision 0026, need 35P-07; owner, 2026-11-28: the
// component defines its data, the program never infers the question from where a number stands; the trade card's design
// note, trade-explicit-design.md). The model writes one object, every field required:
// `place_value_trade_question { operation, first_number, second_number }`, the two numbers in the question's order
// (subtracting, first − second) at their actual size (2.75), as every number is sent (mantissa and scale).
// The card takes no lesson numbers. Its one moving value is its own "columns finished, counting from the right", which
// the demonstration moves by a target on the card (`place_value_trade_moves`: the next column, every column to the
// answer, or from the start again); the practice is optional and states only its pair (the operation and the columns
// are the card's). The checks here are OLL's own (`placeValueTradeFault`), in the question's own terms: what is left is
// a question the card cannot show, which takes the card out of the section (`LESSON_PLAN_CARD_LIMIT`), never a request
// to write it again. A subtraction stated smaller first is that question (below zero), never swapped. These rules are
// pure, so the compiler, the section facts and the judge agree on every value.
import {
  placeValueColumnName, placeValueTradeColumns, placeValueTradeColumnsFor, placeValueTradeFault, placeValueTradeFaultText,
  type PlaceValueTradeOperation,
} from "octos-lesson-language/plugin-math";
import { placeValueThousandths } from "./place-value-moves.js";

export const PLACE_VALUE_TRADE_OPERATIONS = ["add", "subtract"] as const satisfies readonly PlaceValueTradeOperation[];

/** A target on the card's moving value, "columns finished": one more column, every column to the answer, or its start again (a replay). */
export const PLACE_VALUE_TRADE_TARGETS = ["next_column", "all_columns", "start_over"] as const;
export type PlaceValueTradeTarget = typeof PLACE_VALUE_TRADE_TARGETS[number];

export interface PlaceValueTradeQuestion { operation: PlaceValueTradeOperation; first_number: number; second_number: number }

/** The card's problem: the operation, the pair in thousandths, and the columns it needs, highest first. */
export interface PlaceValueTradeCard { question: PlaceValueTradeQuestion; operation: PlaceValueTradeOperation; a: number; b: number; columns: number[] }

/** A lesson number as the card holds it, in integer thousandths with at most two decimals, or undefined. */
export function placeValueTradeThousandths(value: number): number | undefined {
  const thousandths = placeValueThousandths(value);
  return thousandths !== undefined && thousandths % 10 === 0 && thousandths <= 999_999_990 ? thousandths : undefined;
}

/** A value in thousandths as the plain decimal a lesson writes: 2750 -> 2.75. */
export const tradeDecimal = (thousandths: number): number => Number((thousandths / 1000).toFixed(3));

/** The columns a pair needs, highest first (OLL's rule: a pair below 1 has no ones column). */
export function placeValueTradeColumnsOf(operation: PlaceValueTradeOperation, a: number, b: number): number[] {
  const { top_place, low_place } = placeValueTradeColumnsFor(operation, a, b);
  return placeValueTradeColumns(top_place, low_place);
}

/** The largest value the card's columns hold, in thousandths (9,999 on thousands to ones): each number's range. */
export const placeValueTradeColumnsMax = (columns: readonly number[]): number => 10 ** (columns[0]! + 4) - 10 ** (columns.at(-1)! + 3);

const span = (columns: readonly number[]) => `${placeValueColumnName(columns[0]!).toLowerCase()} to ${placeValueColumnName(columns.at(-1)!).toLowerCase()}`;

/**
 * A pair in thousandths and why the card cannot take it, in OLL's words (`placeValueTradeFault`): a number outside 0 to
 * 999,999.99 or with more than two decimals, a difference below zero, more than six columns, no column that trades.
 */
function pairFault(operation: PlaceValueTradeOperation, first: unknown, second: unknown): { a: number; b: number } | { fault: string } {
  const [a, b] = [first, second].map((value) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? placeValueThousandths(value) : undefined));
  // A number the card cannot hold at all (below 0, past 999,999.99, a thousandth): OLL's own words for it.
  if (a === undefined || b === undefined || a > 999_999_990 || b > 999_999_990) return { fault: placeValueTradeFaultText("unreadable", operation, a, b) };
  const fault = placeValueTradeFault(operation, a, b);
  return fault ? { fault: placeValueTradeFaultText(fault, operation, a, b) } : { a, b };
}

/** The stated question, or why it is not one (a field missing or not one the card names). */
export function placeValueTradeQuestionOf(value: unknown): PlaceValueTradeQuestion | { fault: string } {
  const question = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  if (!question) return { fault: "the place-value trade card states its question in place_value_trade_question (operation, first_number, second_number), and this create states none" };
  const { operation, first_number: first, second_number: second } = question;
  if (!PLACE_VALUE_TRADE_OPERATIONS.includes(operation as PlaceValueTradeOperation)) return { fault: "place_value_trade_question.operation is add or subtract" };
  if (typeof first !== "number" || typeof second !== "number" || !Number.isFinite(first) || !Number.isFinite(second)) {
    return { fault: "place_value_trade_question.first_number and second_number are the question's two numbers, in its order" };
  }
  return { operation: operation as PlaceValueTradeOperation, first_number: first, second_number: second };
}

/**
 * The card's problem from the stated question, or why this card cannot show it (`fault`: a question beyond the card,
 * which takes the card out of the section; `unstated`, the bootstrap's own gap: a schema cannot require the object there).
 */
export function placeValueTradeProblemOf(value: unknown): PlaceValueTradeCard | { fault: string; unstated?: true } {
  const question = placeValueTradeQuestionOf(value);
  if ("fault" in question) return { fault: question.fault, unstated: true };
  const pair = pairFault(question.operation, question.first_number, question.second_number);
  if ("fault" in pair) return pair;
  return { question, operation: question.operation, a: pair.a, b: pair.b, columns: placeValueTradeColumnsOf(question.operation, pair.a, pair.b) };
}

/**
 * The practice on a card: another pair, the card's own operation and columns (OLL draws every pair on the card's
 * columns and binds no operation on a task). The pair in thousandths, or why the card cannot set it (the task alone
 * goes): a pair the card refuses, other columns, or the question's own pair in its order (OLL's rule).
 */
export function placeValueTradePracticeOf(card: PlaceValueTradeCard, first: unknown, second: unknown): { a: number; b: number } | { fault: string } {
  const pair = pairFault(card.operation, first, second);
  if ("fault" in pair) return pair;
  if (pair.a === card.a && pair.b === card.b) return { fault: "the practice is the card's own question: the learner's is another pair (one number different is enough)" };
  const columns = placeValueTradeColumnsOf(card.operation, pair.a, pair.b);
  if (columns.join() !== card.columns.join()) {
    return { fault: `${tradeDecimal(pair.a)} ${card.operation === "add" ? "+" : "−"} ${tradeDecimal(pair.b)} needs the columns from ${span(columns)}; the card draws ${span(card.columns)} (the same places: as many whole digits and decimal places, and an answer that gains a column only when the question's does)` };
  }
  return pair;
}

/** Where a target takes columns finished from `at` (0 is the start): the step it reaches, never back (a replay is the start again). */
export function placeValueTradeStepOf(columns: readonly number[], at: number, target: PlaceValueTradeTarget): number {
  if (target === "start_over") return 0;
  if (target === "all_columns") return columns.length;
  return Math.min(columns.length, at + 1);
}

/** What the next value of columns finished does after `k` columns, as the section facts say it. */
export function placeValueTradeNext(columns: readonly number[], k: number): string {
  const place = columns[columns.length - 1 - k];
  return place === undefined ? `every column is finished at ${columns.length}` : `the next value, ${k + 1}, finishes the ${placeValueColumnName(place).toLowerCase()}`;
}

const FULL_WIDTH = /[０-９．，＝]/gu;
const halfWidth = (text: string) => text.replace(FULL_WIDTH, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0));
/** Words just before a numeral that state it as the answer: "= 500", "the answer is 500", 「等于 500」「得数是500」. */
const STATES_ANSWER = /(?:=|\b(?:equals?|makes?|answer(?:\s+is)?|total(?:\s+is)?|difference(?:\s+is)?|result(?:\s+is)?|is\s+left)|等于|得数是?|答案是?|结果是?|一共是?|还剩)\s*$/iu;

/**
 * Whether a task's words give away the practice's answer (both in thousandths): a numeral that is the answer,
 * unless it is one of the practice numbers themselves (1,000 − 500 = 500: writing the pair is fine), which gives
 * the answer away only where the words state it as the answer ("= 500", "the answer is 500").
 */
export function placeValueTradeWordsGiveAnswer(words: string, answer: number, practice: readonly number[]): boolean {
  const text = halfWidth(String(words));
  for (const match of text.matchAll(/\d{1,3}(?:[,   ]\d{3})+(?:\.\d+)?|\d*\.\d+|\d+/gu)) {
    if (placeValueThousandths(Number(match[0].replace(/[,   ]/gu, ""))) !== answer) continue;
    if (!practice.includes(answer)) return true;
    if (STATES_ANSWER.test(text.slice(0, match.index))) return true;
  }
  return false;
}
