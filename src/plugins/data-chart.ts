// The data chart (OLL decision 0031 and the shared plugin's chart builder; Learn docs/instrument-plan/data-charts-scope.md,
// approved by the owner on 2026-12-03). One component: the model names the chart type and passes the data, the axis
// names, what to show, which values follow lesson numbers and whether the data appears one item per step. The program
// chooses the scale and computes every number the chart shows (the mean, the median, the line of best fit). A trial until
// its paid run and the owner's review.
import { DATA_CHART_ICON_VALUES, DATA_CHART_LIMITS, DATA_CHART_TYPES, PLOT_CHART_LIMITS } from "octos-lesson-language/plugin-shared";
import type { LessonPlan } from "../lesson-plan.js";

type Json = unknown;
type Numbers = LessonPlan["numbers"];

export type ChartType = (typeof DATA_CHART_TYPES)[number];
export const CHART_TYPES: readonly ChartType[] = DATA_CHART_TYPES;

/** What the model may ask the chart to show, and what each chart type shows of it (anything else is left out, recorded). */
export const CHART_SHOWS = ["values", "mean", "median", "best_fit", "slope"] as const;
export type ChartShow = (typeof CHART_SHOWS)[number];
export const CHART_SHOWS_BY_TYPE: Readonly<Record<ChartType, readonly ChartShow[]>> = {
  bar: ["values", "mean", "median"],
  picture: [],
  dot: ["mean", "median"],
  scatter: ["values", "best_fit", "slope"],
  line: ["values"],
};

/** The parameters the component takes. */
export const CHART_PARAMETERS = [
  "title", "chart_type", "chart_rows", "x_label", "y_label", "chart_unit", "icon_value", "chart_show", "chart_line", "chart_line_label", "chart_build_up",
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

/** The targets a later moment writes on a chart whose data appears one item per step. */
export const CHART_MOVE_TARGETS = ["next_item", "all_items"] as const;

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

/** A row's value in one field; a scatter plot's or line graph's y may be written as value. */
export function rowValue(row: Record<string, unknown>, field: "value" | "x" | "y"): unknown {
  return field === "y" ? row.y ?? row.value : row[field];
}

function rowsOf(parameters: Record<string, unknown> | undefined): Record<string, unknown>[] {
  const rows = parameters?.chart_rows;
  return Array.isArray(rows) ? rows.filter(isRecord) : [];
}

/** Every lesson number the parameters name, in the order they are named (rows first, then the line), each once. */
export function chartNumbers(parameters: Record<string, unknown> | undefined): number[] {
  const found: number[] = [];
  const add = (raw: Json) => {
    const cell = readCell(raw);
    if ("lesson" in cell && !found.includes(cell.lesson)) found.push(cell.lesson);
  };
  for (const row of rowsOf(parameters)) for (const field of ["value", "x", "y"] as const) add(row[field]);
  const line = parameters?.chart_line;
  if (isRecord(line)) { add(line.slope); add(line.height); }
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
  if (parameters.chart_line !== undefined && chart !== "scatter") {
    delete wired.chart_line;
    delete wired.chart_line_label;
    records.push({ reason: "chart_line_left_out", detail: `chart_line: only a scatter plot has a line the learner tilts; left out of the ${chart} chart` });
  }
  if (parameters.icon_value !== undefined && chart !== "picture") {
    delete wired.icon_value;
    records.push({ reason: "chart_icon_value_left_out", detail: `icon_value: only a picture graph has icons; left out of the ${chart} chart` });
  } else if (parameters.icon_value !== undefined && !DATA_CHART_ICON_VALUES.includes(parameters.icon_value as never)) {
    // The program then chooses what one icon stands for, as it does when none is written.
    delete wired.icon_value;
    records.push({ reason: "chart_icon_value_left_out", detail: `icon_value: an icon stands for 1, 2, 5 or 10, not ${JSON.stringify(parameters.icon_value)}; the program chooses` });
  }
  // Lesson numbers: the first two the lesson declares follow their sliders; any other is written as its starting value.
  const kept: number[] = [];
  const settle = (raw: Json, at: string): Json => {
    const cell = readCell(raw);
    if (!("lesson" in cell)) return raw;
    const definition = numbers?.[cell.lesson - 1];
    if (definition && (kept.includes(cell.lesson) || kept.length < CHART_NUMBER_LIMIT)) {
      if (!kept.includes(cell.lesson)) kept.push(cell.lesson);
      return raw;
    }
    if (definition) {
      records.push({ number: cell.lesson, reason: "chart_number_written_as_value", detail: `${at}: a chart follows at most ${CHART_NUMBER_LIMIT} lesson numbers; n${cell.lesson} is drawn at its starting value ${definition.initial}` });
      return String(definition.initial);
    }
    records.push({ reason: "chart_number_unknown", detail: `${at}: n${cell.lesson} is not one of the lesson's numbers` });
    return undefined;
  };
  if (Array.isArray(parameters.chart_rows)) {
    const rows: unknown[] = [];
    parameters.chart_rows.forEach((row, index) => {
      if (!isRecord(row)) { rows.push(row); return; }
      const next: Record<string, unknown> = { ...row };
      let lost = false;
      for (const field of ["value", "x", "y"] as const) {
        if (row[field] === undefined) continue;
        const value = settle(row[field], `chart_rows[${index}].${field}`);
        if (value === undefined) lost = true; else next[field] = value;
      }
      if (lost) records.push({ reason: "chart_row_left_out", detail: `chart_rows[${index}]: a value names no lesson number; the row is left out` });
      else rows.push(next);
    });
    wired.chart_rows = rows;
  }
  if (isRecord(wired.chart_line)) {
    const line: Record<string, unknown> = { ...wired.chart_line };
    for (const field of ["slope", "height"] as const) {
      if (line[field] === undefined) continue;
      const value = settle(line[field], `chart_line.${field}`);
      if (value === undefined) delete line[field]; else line[field] = value;
    }
    wired.chart_line = line;
  }
  if (wired.chart_build_up === true && kept.length) {
    wired.chart_build_up = false;
    records.push({ reason: "chart_build_up_left_out", detail: `chart_build_up: a chart with a slider (n${kept.join(", n")}) is drawn whole; its data cannot appear one item per step` });
  }
  return { parameters: wired, records };
}

/** Why the chart cannot be drawn from these parameters (the visual is removed, the lesson kept), or undefined. */
export function chartRemovalReason(parameters: Record<string, unknown> | undefined): string | undefined {
  const chart = parameters?.chart_type;
  if (!CHART_TYPES.includes(chart as ChartType)) return "chart_type_missing";
  const rows = parameters?.chart_rows;
  if (!Array.isArray(rows) || !rows.length) return "chart_rows_missing";
  if (rows.length > CHART_ROW_LIMITS[chart as ChartType]) return "chart_rows_out_of_range";
  for (const row of rows) {
    if (!isRecord(row)) return "chart_row_not_drawable";
    for (const field of valueFields(chart as ChartType)) if ("fault" in readCell(rowValue(row, field))) return "chart_row_not_drawable";
  }
  return undefined;
}
