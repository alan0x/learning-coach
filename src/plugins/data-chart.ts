// The data chart (OLL decision 0031 and the shared plugin's chart builder; Learn docs/instrument-plan/data-charts-scope.md,
// approved by the owner on 2026-12-03). One component: the model names the chart type and passes the data, the axis
// names, what to show, which values follow lesson numbers and whether the data appears one item per step. The program
// chooses the scale and computes every number the chart shows (the mean, the median, the line of best fit). A trial until
// its paid run and the owner's review.
import { DATA_CHART_ICON_VALUES, DATA_CHART_LIMITS, DATA_CHART_TYPES, PLOT_CHART_LIMITS, type DataChartRow } from "octos-lesson-language/plugin-shared";
import type { LessonPlan } from "../lesson-plan.js";

type Json = unknown;
type Numbers = LessonPlan["numbers"];

export type ChartType = (typeof DATA_CHART_TYPES)[number];
export const CHART_TYPES: readonly ChartType[] = DATA_CHART_TYPES;

/** What the model may ask the chart to show, and what each chart type shows of it (anything else is left out, recorded). */
// No slope triangle (review of OLL #147): a still line's legend gives its equation.
export const CHART_SHOWS = ["values", "mean", "median", "best_fit"] as const;
export type ChartShow = (typeof CHART_SHOWS)[number];
export const CHART_SHOWS_BY_TYPE: Readonly<Record<ChartType, readonly ChartShow[]>> = {
  bar: ["values", "mean", "median"],
  picture: [],
  dot: ["mean", "median"],
  scatter: ["values", "best_fit"],
  line: ["values"],
};

/**
 * What the model writes in chart_show: the line of best fit is not among them. Whether the chart has a line is its own
 * required input, chart_line_kind (owner, 2026-12-04, after paid runs 1 and 2: lessons talked about a trend line the
 * chart never drew, because no input said whether the chart has one).
 */
export const MODEL_CHART_SHOWS = ["values", "mean", "median"] as const;

/**
 * A line the learner moves across a scatter plot (tilt: chart_line's slope and height), or none. The line of best fit is
 * not a kind: it appears where chart_start or a move says best_fit (owner, 2026-12-04: a best_fit kind changed nothing
 * once the chart shows exactly what was stated, so it was removed).
 */
export const CHART_LINE_KINDS = ["tilt", "none"] as const;
export type ChartLineKind = (typeof CHART_LINE_KINDS)[number];

/** The parameters the component takes. */
export const CHART_PARAMETERS = [
  "title", "chart_type", "chart_rows", "x_label", "y_label", "chart_unit", "icon_value", "chart_show", "chart_line_kind", "chart_line", "chart_line_label", "chart_start", "chart_slider",
] as const;

/** Rows each chart type holds: at least one, at most OLL's limit. */
export const CHART_ROW_LIMITS: Readonly<Record<ChartType, number>> = {
  bar: DATA_CHART_LIMITS.categories,
  picture: DATA_CHART_LIMITS.categories,
  dot: DATA_CHART_LIMITS.values,
  scatter: PLOT_CHART_LIMITS.pairs,
  line: PLOT_CHART_LIMITS.pairs,
};

/** Lesson numbers one chart follows: one data value, or a line's tilt and height. */
export const CHART_NUMBER_LIMIT = 2;

/**
 * What the chart shows when it is drawn (owner, 2026-12-04, after paid runs 6 to 8: the chart shows exactly what was
 * stated): empty, every item, or every item and a scatter plot's line of best fit. With data_chart_moves it is the only
 * input that says when anything appears; chart_line_kind says which line the chart has, never when.
 */
export const CHART_STARTS = ["empty", "all", "best_fit"] as const;
export type ChartStart = (typeof CHART_STARTS)[number];

/** The names chart_slider takes: a lesson number's, n1 to n16 (the outline plans at most 16). */
export const CHART_SLIDER_NAMES: string[] = Array.from({ length: 16 }, (_unused, index) => `n${index + 1}`);

/**
 * The targets a later moment writes on a chart whose data appears step by step: how many rows (in the order written)
 * the chart shows after the move, all of them, or all of them with the line of best fit (`best_fit`). A count, never "one more": the model states what its speech shows
 * (paid run 1, 2026-12-04: with "next_item" the speech named three heights while one dot appeared).
 */
export const CHART_MOVE_TARGETS: readonly string[] = [
  ...Array.from({ length: Math.max(...Object.values(CHART_ROW_LIMITS)) }, (_unused, index) => String(index + 1)), "all",
  // Every row and the line of best fit across a scatter plot's points, from this moment on (paid run 3, 2026-12-04: the
  // line came after the points, often in the second part, while chart_line_kind is stated when the chart is drawn).
  "best_fit",
];

const NUMBER_NAME = /^n([1-9]\d?)$/u;
const DECIMAL = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/u;
const FRACTION = /^([+-]?)(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/u;

const isRecord = (value: Json): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** A row's value as the model writes it: a number (a decimal, a fraction such as 9/4 or a mixed number such as 2 1/4) or a lesson number (n1). */
export type ChartCell = { number: number } | { lesson: number } | { fault: string };

export function readCell(raw: Json): ChartCell {
  if (typeof raw === "number") return Number.isFinite(raw) ? { number: raw } : { fault: "is not a number" };
  if (typeof raw !== "string" || !raw.trim()) return { fault: "is missing" };
  const text = raw.trim().replace(/,(?=\d{3}\b)/gu, "").replace(/[−–]/gu, "-");
  const name = NUMBER_NAME.exec(text);
  if (name) return { lesson: Number(name[1]) };
  if (DECIMAL.test(text)) return { number: Number(text) };
  const fraction = FRACTION.exec(text);
  if (fraction && Number(fraction[4]) > 0) {
    const value = Number(fraction[2] ?? 0) + Number(fraction[3]) / Number(fraction[4]);
    return { number: fraction[1] === "-" ? -value : value };
  }
  return { fault: `'${raw}' is not a number, a fraction or a lesson number (n1)` };
}

/** The fields of a row that hold values, for a chart type. */
export function valueFields(chart: ChartType): readonly ("value" | "x" | "y")[] {
  return chart === "scatter" || chart === "line" ? ["x", "y"] : ["value"];
}

/**
 * The key a row's value is written under, for one field the chart draws: a scatter plot's or line graph's y may be
 * written as value; a bar's, an icon column's or a dot's value as y or x (as OLL's builder reads it).
 */
export function rowKey(row: Record<string, unknown>, field: "value" | "x" | "y"): "value" | "x" | "y" {
  if (field === "y") return row.y !== undefined ? "y" : "value";
  if (field === "value") return row.value !== undefined ? "value" : row.y !== undefined ? "y" : "x";
  return field;
}

/** A row's value in one field the chart draws (rowKey). */
export function rowValue(row: Record<string, unknown>, field: "value" | "x" | "y"): unknown {
  return row[rowKey(row, field)];
}

/**
 * Whether a chart's x values must be plain numbers: a line graph's, and a scatter plot's that may draw the line of best
 * fit (OLL) — any scatter plot without a line the learner moves, since a move to best_fit can draw it.
 */
function plainX(chart: ChartType, line: unknown): boolean {
  return chart === "line" || (chart === "scatter" && !isWholeLine(line));
}

/** A line the learner tilts has both its inputs, each a number or a lesson number. */
function isWholeLine(line: unknown): line is Record<string, unknown> {
  return isRecord(line) && !("fault" in readCell(line.slope)) && !("fault" in readCell(line.height));
}

/** The longest words a bar chart, picture graph or dot plot takes (OLL's data_chart kind; the plot kind sets none). */
export const CHART_WORD_LIMITS = { title: 120, x_label: 64, y_label: 64, chart_unit: 24 } as const;

function rowsOf(parameters: Record<string, unknown> | undefined): Record<string, unknown>[] {
  const rows = parameters?.chart_rows;
  return Array.isArray(rows) ? rows.filter(isRecord) : [];
}

/**
 * The lesson numbers chart_slider names: the values the learner changes with a slider (owner, 2026-12-04, after paid run
 * 4: the program gave sliders to values the model only wrote as lesson numbers, CH-01 and CH-09). Empty when it names
 * none, or is not written.
 */
export function chartSliderNumbers(parameters: Record<string, unknown> | undefined): number[] {
  const named = Array.isArray(parameters?.chart_slider) ? parameters!.chart_slider as unknown[] : [];
  const found: number[] = [];
  for (const raw of named) {
    const cell = readCell(raw);
    if ("lesson" in cell && !found.includes(cell.lesson)) found.push(cell.lesson);
  }
  return found;
}

/**
 * Every lesson number the chart follows, in the order they are named (rows first, then the line), each once: a row's
 * value only when chart_slider names it, in the fields its chart type draws (a bar's x is not drawn); the line's two on a
 * scatter plot with both its inputs (chart_line_kind tilt is the learner's line). Any other lesson number in a row is
 * drawn as its value (wireChartParameters).
 */
export function chartNumbers(parameters: Record<string, unknown> | undefined): number[] {
  const found: number[] = [];
  const sliders = chartSliderNumbers(parameters);
  const add = (raw: Json, row = true) => {
    const cell = readCell(raw);
    if ("lesson" in cell && (!row || sliders.includes(cell.lesson)) && !found.includes(cell.lesson)) found.push(cell.lesson);
  };
  const chart = CHART_TYPES.includes(parameters?.chart_type as ChartType) ? parameters!.chart_type as ChartType : undefined;
  for (const row of rowsOf(parameters)) {
    for (const field of chart ? valueFields(chart) : (["value", "x", "y"] as const)) add(chart ? rowValue(row, field) : row[field]);
  }
  const line = parameters?.chart_line;
  if ((!chart || chart === "scatter") && isWholeLine(line)) { add(line.slope, false); add(line.height, false); }
  return found;
}

/**
 * The model's parameters made what the chart takes, as the reply is read (records name each change): what to show that
 * its chart type does not show is left out; a line on a chart other than a scatter plot, and an icon value on a chart
 * other than a picture graph, are left out; a lesson number past the chart's two, or one the lesson does not declare,
 * is written as its starting value (or the row is left out when there is none); and a chart whose data would appear one
 * item per step while a value follows a slider is drawn whole (OLL rewrites a card for each step, and a rewritten card
 * keeps no slider: Learn data-charts-scope.md, "What the plot kind cannot do", item 2).
 */
export function wireChartParameters(parameters: Record<string, unknown>, numbers: Numbers): {
  parameters: Record<string, unknown>;
  records: Array<{ number?: number; reason: string; detail: string }>;
} {
  const records: Array<{ number?: number; reason: string; detail: string }> = [];
  const chart = CHART_TYPES.includes(parameters.chart_type as ChartType) ? parameters.chart_type as ChartType : undefined;
  if (!chart) return { parameters, records };
  const wired: Record<string, unknown> = { ...parameters };
  if (Array.isArray(parameters.chart_show)) {
    const allowed = CHART_SHOWS_BY_TYPE[chart];
    const kept = parameters.chart_show.filter((name) => allowed.includes(name as ChartShow));
    for (const name of parameters.chart_show) {
      if (!kept.includes(name)) records.push({ reason: "chart_show_left_out", detail: `chart_show: a ${chart} chart does not show ${JSON.stringify(name)}; left out` });
    }
    wired.chart_show = [...new Set(kept)];
  }
  // The line the learner moves, as chart_line_kind says (required). A reply without it (one read before the input
  // existed) is read as a moved line when chart_line has both inputs; one with the old best_fit kind, as none (the line
  // of best fit comes where chart_start or a move says best_fit).
  const shows: unknown[] = Array.isArray(wired.chart_show) ? wired.chart_show as unknown[] : [];
  let kind: ChartLineKind = CHART_LINE_KINDS.includes(parameters.chart_line_kind as ChartLineKind) ? parameters.chart_line_kind as ChartLineKind
    : parameters.chart_line_kind === undefined && isWholeLine(parameters.chart_line) ? "tilt" : "none";
  if (parameters.chart_line_kind === undefined && kind !== "none") records.push({ reason: "chart_line_kind_read_from_show", detail: `chart_line_kind: not written; read as ${kind} from chart_line` });
  if (kind !== "none" && chart !== "scatter") {
    // Only a scatter plot has a line across its points: on any other chart the program draws none.
    records.push({ reason: "chart_line_left_out", detail: `chart_line_kind: only a scatter plot has a line across its points; ${kind} left out of the ${chart} chart` });
    kind = "none";
  } else if (kind === "tilt" && !isWholeLine(parameters.chart_line)) {
    // A line the learner moves needs its slope and height; without them there is no such line.
    records.push({ reason: "chart_line_left_out", detail: "chart_line_kind: a line the learner moves needs chart_line's slope and height; left out" });
    kind = "none";
  }
  if (kind !== "tilt" && parameters.chart_line !== undefined && chart === "scatter") {
    delete wired.chart_line;
    delete wired.chart_line_label;
    records.push({ reason: "chart_line_left_out", detail: `chart_line: chart_line_kind is ${kind}, so the learner moves no line; left out` });
  }
  wired.chart_line_kind = kind;
  if (chart === "scatter") wired.chart_show = shows.filter((name) => name !== "best_fit");
  if (parameters.chart_line !== undefined && chart !== "scatter") {
    delete wired.chart_line;
    delete wired.chart_line_label;
    records.push({ reason: "chart_line_left_out", detail: `chart_line: only a scatter plot has a line the learner tilts; left out of the ${chart} chart` });
  } else if (parameters.chart_line !== undefined && !isWholeLine(parameters.chart_line)) {
    // A line drawn from half its inputs would be a guess: it is left out, and the chart drawn without it.
    delete wired.chart_line;
    delete wired.chart_line_label;
    records.push({ reason: "chart_line_left_out", detail: "chart_line: a line the learner tilts needs both slope and height; left out" });
  }
  if (parameters.icon_value !== undefined && chart !== "picture") {
    delete wired.icon_value;
    records.push({ reason: "chart_icon_value_left_out", detail: `icon_value: only a picture graph has icons; left out of the ${chart} chart` });
  } else if (parameters.icon_value !== undefined && !DATA_CHART_ICON_VALUES.includes(parameters.icon_value as never)) {
    // The program then chooses what one icon stands for, as it does when none is written.
    delete wired.icon_value;
    records.push({ reason: "chart_icon_value_left_out", detail: `icon_value: an icon stands for 1, 2, 5 or 10, not ${JSON.stringify(parameters.icon_value)}; the program chooses` });
  }
  // Words longer than the card takes are left out, the chart kept; a category's name is not (chartFault).
  if (chart !== "scatter" && chart !== "line") {
    for (const [name, limit] of Object.entries(CHART_WORD_LIMITS)) {
      const words = parameters[name];
      if (typeof words === "string" && words.trim().length > limit) {
        delete wired[name];
        records.push({ reason: "chart_words_left_out", detail: `${name}: a ${chart} chart's ${name} is at most ${limit} characters, not ${words.trim().length}; left out` });
      }
    }
  }
  const fields = valueFields(chart);
  const fixedX = plainX(chart, wired.chart_line);
  // Lesson numbers: the first two the lesson declares follow their sliders; any other is written as its starting value.
  // A line graph's x values, and a scatter plot's with the line of best fit, are plain numbers (OLL): a lesson number
  // there is written as its starting value first, so it takes none of the two.
  const kept: number[] = [];
  const sliders = chartSliderNumbers(parameters);
  const settle = (raw: Json, at: string, plain = false, row = true): Json => {
    const cell = readCell(raw);
    if (!("lesson" in cell)) return raw;
    const definition = numbers?.[cell.lesson - 1];
    if (definition && row && !sliders.includes(cell.lesson)) {
      // No slider is asked for this value: it is drawn as the number it stands for.
      records.push({ number: cell.lesson, reason: "chart_number_drawn_as_value", detail: `${at}: chart_slider does not name n${cell.lesson}, so the learner does not change it; drawn as its value ${definition.initial}` });
      return String(definition.initial);
    }
    if (definition && !plain && (kept.includes(cell.lesson) || kept.length < CHART_NUMBER_LIMIT)) {
      if (!kept.includes(cell.lesson)) kept.push(cell.lesson);
      return raw;
    }
    if (definition && plain) {
      records.push({ number: cell.lesson, reason: "chart_x_written_as_value", detail: `${at}: a ${chart === "line" ? "line graph's" : "scatter plot's (with the line of best fit)"} x values are plain numbers; n${cell.lesson} is drawn at its starting value ${definition.initial}` });
      return String(definition.initial);
    }
    if (definition) {
      records.push({ number: cell.lesson, reason: "chart_number_written_as_value", detail: `${at}: a chart follows at most ${CHART_NUMBER_LIMIT} lesson numbers; n${cell.lesson} is drawn at its starting value ${definition.initial}` });
      return String(definition.initial);
    }
    records.push({ reason: "chart_number_unknown", detail: `${at}: n${cell.lesson} is not one of the lesson's numbers` });
    return undefined;
  };
  if (Array.isArray(parameters.chart_rows)) {
    const settled = parameters.chart_rows.map((row, index) => {
      if (!isRecord(row)) return { row: row as unknown, lost: false };
      const next: Record<string, unknown> = { ...row };
      let lost = false;
      for (const field of fixedX ? ["x" as const] : []) {
        const key = rowKey(row, field);
        if (row[key] === undefined) continue;
        const value = settle(row[key], `chart_rows[${index}].${key}`, true);
        if (value === undefined) lost = true; else next[key] = value;
      }
      return { row: next as unknown, lost };
    });
    for (const [index, entry] of settled.entries()) {
      if (!isRecord(entry.row) || entry.lost) continue;
      for (const field of fields) {
        if (fixedX && field === "x") continue;
        const key = rowKey(entry.row, field);
        if (entry.row[key] === undefined) continue;
        const value = settle(entry.row[key], `chart_rows[${index}].${key}`);
        if (value === undefined) entry.lost = true; else entry.row[key] = value;
      }
    }
    const rows: unknown[] = [];
    settled.forEach((entry, index) => {
      if (entry.lost) records.push({ reason: "chart_row_left_out", detail: `chart_rows[${index}]: a value names no lesson number; the row is left out` });
      else rows.push(entry.row);
    });
    // A line graph joins its points left to right: rows written out of order are drawn in order of x.
    if (chart === "line") {
      const xs = rows.map((row) => (isRecord(row) ? readCell(row.x) : { fault: "" }));
      if (xs.every((cell) => "number" in cell)) {
        const order = rows.map((_, index) => index).sort((a, b) => (xs[a] as { number: number }).number - (xs[b] as { number: number }).number);
        if (order.some((at, index) => at !== index)) {
          records.push({ reason: "chart_rows_sorted", detail: "chart_rows: a line graph's points are joined left to right; the rows are drawn in order of x" });
          wired.chart_rows = order.map((at) => rows[at]);
        } else wired.chart_rows = rows;
      } else wired.chart_rows = rows;
    } else wired.chart_rows = rows;
  }
  if (isRecord(wired.chart_line)) {
    const line: Record<string, unknown> = { ...wired.chart_line };
    for (const field of ["slope", "height"] as const) {
      const value = settle(line[field], `chart_line.${field}`, false, false);
      if (value === undefined) delete line[field]; else line[field] = value;
    }
    if (isWholeLine(line)) wired.chart_line = line;
    else {
      delete wired.chart_line;
      delete wired.chart_line_label;
      records.push({ reason: "chart_line_left_out", detail: "chart_line: a line the learner tilts needs both slope and height; left out" });
    }
  }
  // A picture graph's column holds at most DATA_CHART_LIMITS.icons icons: an icon value that would need more is the
  // model's slip, and the program chooses one instead (as it does when none is written).
  if (chart === "picture" && typeof wired.icon_value === "number" && Array.isArray(wired.chart_rows)) {
    const highest = Math.max(0, ...wired.chart_rows.filter(isRecord).map((row) => {
      const cell = readCell(rowValue(row, "value"));
      return "number" in cell ? cell.number : "lesson" in cell ? numbers?.[cell.lesson - 1]?.max ?? 0 : 0;
    }));
    const needed = Math.ceil(highest / wired.icon_value - 1e-9);
    if (needed > DATA_CHART_LIMITS.icons) {
      records.push({ reason: "chart_icon_value_left_out", detail: `icon_value: with icons of ${wired.icon_value} the column of ${highest} needs ${needed} icons, more than the ${DATA_CHART_LIMITS.icons} a column holds; the program chooses` });
      delete wired.icon_value;
    }
  }
  for (const number of sliders) {
    if (!kept.includes(number)) records.push({ number, reason: "chart_slider_left_out", detail: `chart_slider: n${number} is not a value the chart follows (no row's value is n${number}, or the chart follows two already); no slider for it` });
  }
  // What the chart's lesson numbers are read from once wired (chartNumbers): the named values the chart follows.
  wired.chart_slider = sliders.filter((number) => kept.includes(number)).map((number) => `n${number}`);
  // A chart with a slider is drawn once and never rewritten (a rewritten card keeps no binding): it starts with every item.
  if (wired.chart_start === "empty" && kept.length) {
    wired.chart_start = "all";
    records.push({ reason: "chart_start_drawn_whole", detail: `chart_start: a chart with a slider (n${kept.join(", n")}) is drawn with every item; it is never rewritten` });
  }
  return { parameters: wired, records };
}

/**
 * Why the chart cannot be drawn from these (wired) parameters, or undefined; read when it is compiled. A chart type or
 * rows missing are parameters the program asks for (`parameters`); anything else is data the chart cannot show
 * (`card`): the chart is withdrawn and the lesson kept (LESSON_PLAN_CARD_LIMIT), never cut down or asked for again.
 * Removing it as the reply is read would lose a lesson whose only picture it is (its close looks at it; review of #242).
 */
export function chartFault(parameters: Record<string, unknown> | undefined): { reason: string; at: string; detail: string; refusal: "parameters" | "card" } | undefined {
  const chart = parameters?.chart_type;
  if (!CHART_TYPES.includes(chart as ChartType)) return { reason: "chart_type_missing", at: "chart_type", detail: `write chart_type as ${CHART_TYPES.join(", ")}`, refusal: "parameters" };
  const rows = parameters?.chart_rows;
  if (!Array.isArray(rows) || !rows.length) return { reason: "chart_rows_missing", at: "chart_rows", detail: "write the chart's rows", refusal: "parameters" };
  const type = chart as ChartType;
  if (rows.length > CHART_ROW_LIMITS[type]) return { reason: "chart_rows_out_of_range", at: "chart_rows", detail: `a ${type} chart holds at most ${CHART_ROW_LIMITS[type]} rows, not ${rows.length}`, refusal: "card" };
  for (const [index, row] of rows.entries()) {
    if (!isRecord(row)) return { reason: "chart_row_not_drawable", at: `chart_rows[${index}]`, detail: "a row is an object", refusal: "card" };
    for (const field of valueFields(type)) {
      const cell = readCell(rowValue(row, field));
      if ("fault" in cell) return { reason: "chart_row_not_drawable", at: `chart_rows[${index}].${field}`, detail: `a value ${cell.fault}`, refusal: "card" };
    }
    // A bar's or icon column's name must fit under it (OLL); one drawn with a number for a name would mislead.
    if ((type === "bar" || type === "picture") && typeof row.label === "string" && row.label.trim().length > DATA_CHART_LIMITS.label) {
      return { reason: "chart_label_too_long", at: `chart_rows[${index}].label`, detail: `a category's name is at most ${DATA_CHART_LIMITS.label} characters, not ${row.label.trim().length}`, refusal: "card" };
    }
  }
  return undefined;
}

/**
 * What OLL's chart builder takes from the (wired) parameters, but for the words: the chart type, its rows, what it shows,
 * the icon value and the line. `lesson(n)` gives the name a lesson number has in the lesson (number_01).
 */
export function chartCardInput(parameters: Record<string, unknown>, lesson: (number: number) => string): {
  chart: ChartType; rows: DataChartRow[]; show: Array<ChartShow | "tilt_line">; icon_value?: 1 | 2 | 5 | 10; tilt?: { slope: number | string; height: number | string };
} {
  const chart = parameters.chart_type as ChartType;
  const value = (raw: unknown): number | string => {
    const cell = readCell(raw);
    if ("fault" in cell) throw new Error(`a value ${cell.fault}`);
    return "lesson" in cell ? lesson(cell.lesson) : cell.number;
  };
  const rows: DataChartRow[] = rowsOf(parameters).map((row) => ({
    ...(typeof row.label === "string" && row.label.trim() ? { label: row.label.trim() } : {}),
    ...Object.fromEntries(valueFields(chart).map((field) => [field, value(rowValue(row, field))])),
  }));
  const show = (Array.isArray(parameters.chart_show) ? parameters.chart_show : []).filter((name): name is ChartShow => CHART_SHOWS_BY_TYPE[chart].includes(name as ChartShow));
  const line = chart === "scatter" && isWholeLine(parameters.chart_line) ? parameters.chart_line : undefined;
  return {
    chart, rows,
    show: [...new Set(show), ...(line ? ["tilt_line" as const] : [])],
    ...(chart === "picture" && DATA_CHART_ICON_VALUES.includes(parameters.icon_value as never) ? { icon_value: parameters.icon_value as 1 | 2 | 5 | 10 } : {}),
    ...(line ? { tilt: { slope: value(line.slope), height: value(line.height) } } : {}),
  };
}
