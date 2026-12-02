// Section facts of the math plugin: what a later section is told about a
// math visual already planned or on the board.
import { REARRANGEMENT_FACTS, REARRANGEMENT_MODEL_GUIDANCE, type RearrangementConstruction } from "../rearrangement.js";
import { fixedLineSamples } from "./math-teaching-contracts.js";
import type { SectionFactsHook } from "./section-facts.js";
import { baseTenFacts, baseTenStartFault } from "./base-ten-moves.js";
import { placeValueDecimal, placeValueNextValues, placeValueStartFault } from "./place-value-moves.js";
import {
  placeValueColumnName, placeValueColumns, placeValueColumnsFor, placeValueParts,
  placeValueTradeDemoState, placeValueTradeFacts, placeValueTradeProblemOn, placeValueTradeStepSentences,
} from "octos-lesson-language/plugin-math";
import { placeValueTradeProblemOf, tradeDecimal } from "./place-value-trade-moves.js";
import { MAKE_TEN_PLACES, makeTenFrame, makeTenStepSentences, makeTenToTen } from "octos-lesson-language/plugin-math";
import { makeTenCardOf, makeTenNext, makeTenPath } from "./make-ten-moves.js";
import { placeValueTimesTenDemoState, placeValueTimesTenFacts, placeValueTimesTenStepSentences } from "octos-lesson-language/plugin-math";
import { timesTenDecimal, timesTenPath, timesTenProblemOf } from "./place-value-times-ten-moves.js";
import type { LessonPlanVisualContent } from "../lesson-plan.js";
import { placeValueCompareColumn, placeValueCompareDemoState, placeValueCompareStepSentences } from "octos-lesson-language/plugin-math";
import { compareEnd, compareNumeral, compareProblemOf } from "./place-value-compare-moves.js";

// A card's practice is told as `after_class_practice`: the learner's, after class (guidance: a lesson may name it, never
// works it, writes it out or says its answer; pilot 1, 2026-11-27). The facts state the practice problem only.
export const MATH_SECTION_FACTS: Record<string, SectionFactsHook> = {
  // The figure as it stands when a later section reuses it (decision 0030 amendment 1): its parts as created and as
  // earlier sections added them, so this section adds only what is new and names the points already there.
  figure: ({ mode, established, added = [] }) => {
    const figure = established?.parameters?.figure;
    if (mode !== "reuse" || !figure || typeof figure !== "object" || Array.isArray(figure)) return {};
    const now: Record<string, unknown> = structuredClone(figure as Record<string, unknown>);
    for (const parts of added) for (const [field, items] of Object.entries(parts)) {
      if (Array.isArray(items)) now[field] = [...(Array.isArray(now[field]) ? now[field] as unknown[] : []), ...items];
    }
    return { facts: { figure_on_board: now } };
  },
  // The trading mat in its own terms (owner, 2026-11-24): where practice starts, the amount no trade changes,
  // the counts each place passes as it is traded, and the pile with every trade made.
  // Only for a mat already drawn: before that, which lesson numbers it shows is the section's own choice, and a
  // guess states a wrong pile (review of #169). The guidance's rules hold either way.
  base_ten_trade: ({ established, numbers, state }) => {
    if (!numbers) return {};
    const lessonNumbers = established?.numbers ?? [];
    const start = lessonNumbers.map((number) => Number(numbers[number - 1]?.initial ?? 0));
    if (!lessonNumbers.length || baseTenStartFault(start)) return {};
    const now = lessonNumbers.map((number, place) => state.get(number) ?? start[place]!);
    return { facts: { numbers: lessonNumbers, ...baseTenFacts(start, now) } };
  },
  // The place-value chart in its own terms (OLL 0025), once it is drawn: the number, what the card gives, its
  // columns and the parts it pulls apart into, where the demonstration stands in the guidance's own terms (building:
  // the value on the chart now and what is still to place; pulling apart: what is still on the chart, what is
  // out, the places still on and the values the number can go to next), and the learner's practice number.
  place_value_chart: ({ established, numbers, state, language }) => {
    if (!numbers || !established?.numbers?.length) return {};
    const lessonNumbers = established.numbers;
    const values = lessonNumbers.map((number) => Number(numbers[number - 1]?.initial ?? 0));
    const given = String(established.parameters?.given ?? "");
    if (placeValueStartFault(values, given)) return {};
    const chartLanguage = /^en(?:-|$)/iu.test(language ?? "") ? "en-US" : "zh-CN";
    const number = Math.round(values[0]! * 1000);
    const { top_place, decimals } = placeValueColumnsFor(values.map((value) => Math.round(value * 1000)), chartLanguage);
    const build = given !== "numeral";
    // The chart reads its number as the value on it: 0 when a chart to build is drawn, the number when one to pull apart
    // is, or one to build that its own section never builds (the state the section is written from, `state`, says which).
    const now = Math.round((state.get(lessonNumbers[0]!) ?? (build ? 0 : values[0]!)) * 1000);
    return { facts: {
      numbers: lessonNumbers,
      number: values[0],
      task: given === "numeral" ? "pull_apart" : "build",
      given,
      columns: placeValueColumns(top_place, decimals).map((place) => placeValueColumnName(place, chartLanguage)),
      parts: placeValueParts(number).map((part) => ({ place: placeValueColumnName(part.place, chartLanguage), digit: part.digit, value: placeValueDecimal(part.value) })),
      ...(build
        ? { on_chart_now: placeValueDecimal(now), still_to_place: placeValueDecimal(number - now) }
        : {
          still_on_chart: placeValueDecimal(now), taken_out: placeValueDecimal(number - now),
          // Where the demonstration can go next, as facts (objective check 1: PV-07 and PV-09 wrote the value
          // still on the chart again in a later section, which changes nothing, and two more never moved it again).
          // Not an instruction: a lesson may rightly stop with places still on the chart.
          places_still_on_chart: placeValueParts(now).map((part) => placeValueColumnName(part.place, chartLanguage)),
          ...(now > 0 ? { next_values: placeValueNextValues(number, now, false).map(placeValueDecimal) } : {}),
        }),
      ...(values[1] !== undefined ? { after_class_practice: values[1] } : {}),
    } };
  },
  // The place-value trade card in its own terms (OLL 0026), once it is drawn: the question as stated (owner, 2026-11-28:
  // the model states it; the program says what it shows), its answer and columns, where the demonstration stands (the
  // columns the earlier sections played, never what was written; the chart as it stands: each finished column's digit
  // below the line, each other column's disks in its rows and a carried disk waiting above it), what the next column
  // does in the card's own sentences and the target that plays it, the target that plays every column to the answer
  // (owner, 2026-11-27: the demonstration reaches the answer; information only, no check enforces it), and the practice
  // when one was built. A later card of the kind, being written, is told the lesson's first card and its practice, so
  // its own example is another (information, never a refusal; lead, 2026-11-28). Everything in the lesson's units.
  place_value_trade: ({ established, card, language }) => {
    const cardLanguage = /^en(?:-|$)/iu.test(language ?? "") ? "en-US" : "zh-CN";
    const name = (place: number) => placeValueColumnName(place, cardLanguage);
    const said = (content: LessonPlanVisualContent | undefined) => {
      const question = (content?.parameters as Record<string, unknown> | undefined)?.place_value_trade_question as Record<string, unknown> | undefined;
      return question ? { operation: question.operation, first_number: question.first_number, second_number: question.second_number } : undefined;
    };
    if (!established) {
      const first = card?.first;
      return first ? { facts: {
        lesson_first_card: said(first.established),
        ...(first.practice ? { after_class_practice: first.practice } : {}),
      } } : {};
    }
    const found = placeValueTradeProblemOf((established.parameters as Record<string, unknown> | undefined)?.place_value_trade_question);
    if ("fault" in found) return {};
    const { operation: op, a, b, columns } = found;
    const problem = placeValueTradeProblemOn(op, a, b, columns);
    // Where the demonstration stands: the columns the card shows as the earlier sections compiled (what played).
    const k = Math.min(columns.length, Math.max(0, Math.round(card?.step ?? 0)));
    const chart = placeValueTradeFacts(placeValueTradeDemoState(problem, k));
    const answer = tradeDecimal(op === "add" ? a + b : a - b);
    return { facts: {
      question: said(established),
      answer,
      columns: columns.map(name),
      columns_finished: k,
      chart_now: chart.cells.map((cell) => (cell.down
        ? { column: name(cell.place), below_line: cell.answer }
        : op === "add"
          ? { column: name(cell.place), row_1: cell.top, row_2: cell.second, ...(cell.carry ? { carried_in: cell.carry } : {}) }
          : { column: name(cell.place), row_1: cell.top, take_away: cell.second })),
      // The card moves only by a target on it (place_value_trade_moves), never by a lesson number: it has none.
      ...(chart.next
        ? {
          next: { target: "next_column", finishes: name(chart.next.place), does: placeValueTradeStepSentences(problem, chart.next.finished, cardLanguage) },
          to_the_answer: { target: "all_columns", columns_left: columns.length - k, answer },
        }
        : { every_column_finished: true }),
      ...(card?.practice ? { after_class_practice: card.practice } : {}),
    } };
  },
  // The make-ten card in its own terms (OLL 0027), once it is drawn: the question as stated and its sum, which frame fills
  // (the bigger number's) and which gives, how many cross to make ten and the ones left then, where the demonstration
  // stands (the count in the bigger frame at the step the earlier sections compiled to, each frame's count), the next
  // target with what it does in the card's own sentences and the target that makes the ten (owner, 2026-11-27: the
  // demonstration reaches ten; information only, no check enforces it, OLL 0027 §9), and the practice when one was
  // built. A later card of the kind being written is told the lesson's first card and its practice.
  make_ten: ({ established, card, language }) => {
    const cardLanguage = /^en(?:-|$)/iu.test(language ?? "") ? "en-US" : "zh-CN";
    // The question as stated, in the card's own terms (the model wrote it; the program says what it shows).
    const said = (content: LessonPlanVisualContent | undefined) => {
      const question = (content?.parameters as Record<string, unknown> | undefined)?.make_ten_question as Record<string, unknown> | undefined;
      return question ? { first_addend: question.first_addend, second_addend: question.second_addend } : undefined;
    };
    // A later card of the kind, being written: the lesson's first card and its practice, so its own example is another.
    if (!established) {
      const first = card?.first;
      return first ? { facts: {
        lesson_first_card: said(first.established),
        ...(first.practice ? { after_class_practice: first.practice } : {}),
      } } : {};
    }
    const found = makeTenCardOf((established.parameters as Record<string, unknown> | undefined)?.make_ten_question);
    if ("fault" in found) return {};
    const { problem } = found;
    const { a, b } = problem;
    const path = makeTenPath(problem);
    // Where the demonstration stands: the step the card shows as the earlier sections compiled (what played).
    const at = Math.min(path.length - 1, Math.max(0, Math.round(card?.step ?? 0)));
    const filled = path[at]!;
    const state = { problem, moved: filled - path[0]! };
    return { facts: {
      question: said(established),
      sum: a + b,
      fills: { number: Math.max(a, b), frame: problem.big === 0 ? "first" : "second" },
      gives: Math.min(a, b) === Math.max(a, b) ? b : Math.min(a, b),
      to_make_ten: makeTenToTen(problem),
      ones_left: problem.left,
      in_bigger_frame_now: filled,
      frames_now: [makeTenFrame(state, 0).count, makeTenFrame(state, 1).count],
      // The card moves only by a target on it (make_ten_moves), never by a lesson number: it has none.
      ...(filled < MAKE_TEN_PLACES
        ? {
          next: { target: "next_counter", in_bigger_frame: filled + 1, does: makeTenNext(a, b, filled), says: makeTenStepSentences(problem, filled, filled + 1, cardLanguage) },
          ten: { target: "ten_made", in_bigger_frame: MAKE_TEN_PLACES },
        }
        : { ten_made: true }),
      ...(card?.practice ? { after_class_practice: card.practice } : {}),
    } };
  },
  // The times-ten card in its own terms (OLL 0028), once it is drawn: the question (a count or a times pair), the
  // amount and the unit asked (named by role, as the outline's numbers are), the answer, the path "counted in" takes,
  // where the demonstration stands (counted in now, and each column's disks, rows of ten and squares), each later
  // value of counted in with what it does in the card's own sentences, where the demonstration goes (counted in to
  // the unit asked: owner, 2026-11-27; information only, no check enforces it), and the practice. Everything as the
  // lesson writes it (0.01, never thousandths).
  place_value_times_ten: ({ established, card, language }) => {
    const cardLanguage = /^en(?:-|$)/iu.test(language ?? "") ? "en-US" : "zh-CN";
    const name = (place: number) => placeValueColumnName(place, cardLanguage);
    // The question as stated, in the card's own terms (the model wrote it; the program says what it shows).
    const said = (content: LessonPlanVisualContent | undefined) => {
      const question = (content?.parameters as Record<string, unknown> | undefined)?.times_ten_question as Record<string, unknown> | undefined;
      return question ? { kind: question.kind, amount: question.amount, unit: question.unit, asked_unit: question.asked_unit } : undefined;
    };
    // A later card of the kind, being written: the lesson's first card and its practice, so its own example is another.
    if (!established) {
      const first = card?.first;
      return first ? { facts: {
        lesson_first_card: said(first.established),
        ...(first.practice ? { after_class_practice: first.practice } : {}),
      } } : {};
    }
    const found = timesTenProblemOf((established.parameters as Record<string, unknown> | undefined)?.times_ten_question);
    if ("fault" in found) return {};
    const { problem } = found;
    const path = timesTenPath(problem);
    // Where the demonstration stands: the step the card shows as the earlier sections compiled (what played).
    const at = Math.min(path.length - 1, Math.max(0, Math.round(card?.step ?? 0)));
    const chart = placeValueTimesTenFacts(placeValueTimesTenDemoState(problem, at));
    const does = placeValueTimesTenStepSentences(problem, cardLanguage);
    return { facts: {
      question: said(established),
      answer: problem.question === "times" ? { renamed: problem.renamed, times: problem.result } : { count: problem.result },
      counted_in_path: path.map(timesTenDecimal),
      counted_in_now: timesTenDecimal(path[at]!),
      chart_now: chart.columns.map((column) => ({ column: name(column.place), disks: column.disks, rows_of_ten: column.rows, squares: column.squares })),
      // The card moves only by a target on it (times_ten_moves), never by a lesson number: it has none.
      ...(at < path.length - 1
        ? { next: path.slice(at + 1).map((value, i) => ({ target: i === 0 ? "next_unit" : "unit_asked", counted_in: timesTenDecimal(value), does: does[at + i]! })) }
        : { reached_target: true }),
      ...(card?.practice ? { after_class_practice: card.practice } : {}),
    } };
  },
  // The compare card in its own terms (OLL 0029), once it is drawn: the question as stated (0.70 keeps its zero), its
  // columns, the deciding place and the true sign (the lesson's own pair: the demonstration shows it), the chart as the
  // demonstration has left it (the step the card shows as the earlier sections compiled: what played), what the next
  // `next_place` does and what `to_sign` plays from here in the card's own sentences, where the demonstration goes (to
  // the sign: owner, 2026-11-27; information only, no check enforces it), and the after-class practice as written when
  // one was built (never its answer: the learner finds it on the card).
  place_value_compare: ({ established, card, language }) => {
    if (!established) return {};
    const found = compareProblemOf((established.parameters as Record<string, unknown> | undefined)?.place_value_compare_question);
    if ("fault" in found) return {};
    const { question, pair, numbers: [a, b] } = found;
    const cardLanguage = /^en(?:-|$)/iu.test(language ?? "") ? "en-US" : "zh-CN";
    const end = compareEnd(pair);
    const at = Math.min(end, Math.max(0, Math.round(card?.step ?? 0)));
    const shown = placeValueCompareDemoState(pair, at);
    const name = (place: number) => placeValueColumnName(place, cardLanguage);
    const says = placeValueCompareStepSentences(pair, at, end, cardLanguage);
    return { facts: {
      question: { first: question.first, second: question.second },
      pair: [compareNumeral(a), compareNumeral(b)],
      columns: pair.columns.map(name),
      deciding_place: pair.equal ? null : name(pair.place),
      relation: pair.relation,
      chart_now: pair.columns.map((place, index) => {
        const column = placeValueCompareColumn(shown, index);
        return { column: name(place), first: column.a, second: column.b, ...(column.status === "open" ? {} : { marked: column.status === "same" ? "=" : column.status === "decides" ? "≠" : "doesn't matter" }) };
      }),
      // The card moves only by a target on it (place_value_compare_moves), never by a lesson number: it has none.
      ...(at < end
        ? { next_place_does: says[0]!, to_sign_plays: says }
        : { sign_chosen: pair.relation }),
      demonstration_to: "to_sign",
      ...(card?.practice ? { after_class_practice: card.practice } : {}),
    } };
  },
  function_plot: ({ established }) => (established && fixedLineSamples(established) ? { lead: { sample_slope: "constant" } } : {}),
  geometric_rearrangement: ({ mode, established, numbers, state }) => {
    let facts: Record<string, unknown> = {};
    if (established) {
      const construction = (established.parameters?.construction ?? "right_triangle_square") as RearrangementConstruction;
      const definition = REARRANGEMENT_FACTS[construction];
      const number = established.numbers?.[0];
      const range = number ? numbers?.[number - 1] : undefined;
      facts = definition ? {
        construction, pieces: definition.pieces, shows: definition.shows,
        container: definition.container, at_start: definition.initial, at_end: definition.final,
        fixed_legs: { a: established.parameters?.leg_a ?? 3, b: established.parameters?.leg_b ?? 2 },
        ...(range && number ? { progress: { number, current_value: state.get(number),
          normalized: ((state.get(number) ?? range.initial) - range.min) / (range.max - range.min) } } : {}),
      } : {};
    }
    return { facts: { ...facts, ...(mode === "create" ? { construction_choices: REARRANGEMENT_MODEL_GUIDANCE } : {}) } };
  },
  circle_polygon_bounds: ({ established }) => ({
    facts: { circle_fixed: true, radius: established?.parameters?.radius ?? 2,
      side_count: { min: 3, max: 384, integer: true },
      pi_lower: "n*sin(pi/n)", pi_upper: "n*tan(pi/n)",
      n96: { lower: 3.1410319508905093, upper: 3.142714599645368 },
      caution: "Use the actual regular polygons, not circle_and_arc; displayed bounds are approximations, not exact historical rational bounds." },
  }),
};
