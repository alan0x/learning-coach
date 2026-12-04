// Section facts of the shared plugin: what a later section is told about a data chart already on the board (owner,
// 2026-12-04, after paid run 4: CH-04's section 2 said the line of best fit was y = 3.79x + 60.46 while the chart drew
// y = 3.77x + 57.89; the model had worked the line out itself). The numbers the program computes for the chart, as the
// chart writes them: a scatter plot's line of best fit; a bar chart's or dot plot's mean and median. Facts, no rule.
import { dataChartCard, dataChartStats, formatDataChartNumber } from "octos-lesson-language/plugin-shared";
import type { SectionFactsHook } from "./section-facts.js";
import { chartCardInput, chartNumbers, readCell, wireChartParameters } from "./data-chart.js";

const dataChart: SectionFactsHook = ({ mode, established, numbers, state, card: moved }) => {
  const raw = established?.parameters;
  if (mode !== "reuse" || !raw || typeof raw !== "object") return {};
  try {
    const { parameters } = wireChartParameters(raw as Record<string, unknown>, numbers);
    // The values as this section starts: a value that follows a slider at the number's value now.
    const card = chartCardInput(parameters, (number) => `n${number}`);
    const valueOf = (value: number | string): number => {
      if (typeof value === "number") return value;
      const cell = readCell(value);
      if ("number" in cell) return cell.number;
      if ("lesson" in cell) return state.get(cell.lesson) ?? numbers?.[cell.lesson - 1]?.initial ?? Number.NaN;
      return Number.NaN;
    };
    const rows = card.rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, key === "label" ? value : valueOf(value as number | string)])));
    if (rows.some((row) => Object.entries(row).some(([key, value]) => key !== "label" && !Number.isFinite(value as number)))) return {};
    const facts: Record<string, unknown> = {};
    let fits = false;
    if (card.chart === "scatter" && !card.tilt && rows.length >= 2) {
      // The equation exactly as the chart writes it beside its line (OLL's plot card, with no name before it).
      const drawn = dataChartCard({ chart: "scatter", rows: rows as never, show: ["best_fit"], line_label: "" }).content as { curves?: Array<{ label?: string }> };
      const equation = drawn.curves?.find((curve) => typeof curve.label === "string" && curve.label.startsWith("y"))?.label;
      if (equation) facts.chart_line_of_best_fit = equation;
      fits = Boolean(equation);
      // The line's height at the first and last x, from the line the chart draws (paid run 7, CH-08b: given the equation
      // alone, the model worked out 2.71 × 50 as the line's height at 50, 135.5, where the line is at 135.2).
      const xs = rows.map((row) => row.x as number), ys = rows.map((row) => row.y as number);
      const meanX = xs.reduce((sum, x) => sum + x, 0) / xs.length, meanY = ys.reduce((sum, y) => sum + y, 0) / ys.length;
      const spread = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
      if (equation && spread > 0) {
        const slope = xs.reduce((sum, x, index) => sum + (x - meanX) * (ys[index]! - meanY), 0) / spread;
        const at = (x: number) => [`x = ${formatDataChartNumber(x)}`, `y = ${formatDataChartNumber(meanY + slope * (x - meanX))}`];
        facts.chart_line_of_best_fit_at = Object.fromEntries([...new Set([Math.min(...xs), Math.max(...xs)])].map(at));
      }
    }
    if (card.chart === "bar" || card.chart === "dot") {
      const stats = dataChartStats(rows.map((row) => row.value as number));
      if (stats) Object.assign(facts, { chart_mean: formatDataChartNumber(stats.mean), chart_median: formatDataChartNumber(stats.median) });
    }
    // What the chart shows as this section starts, in the words chart_start and shown use: chart_start, then the steps
    // the moves played (owner, 2026-12-04: the chart shows exactly what was stated; a later section is told where it is).
    // A chart with a slider never moves from its start. Rank: items shown, one more for every item with the line.
    const count = rows.length;
    const top = fits ? count + 1 : count;
    const start = parameters.chart_start === "empty" ? 0 : parameters.chart_start === "best_fit" ? top : count;
    const sliding = chartNumbers(parameters).length > 0;
    const rank = Math.min(top, start + (sliding ? 0 : moved?.step ?? 0));
    const shownNow = rank === 0 ? "empty" : rank < count ? String(rank) : rank > count ? "best_fit" : "all";
    return { facts: { chart_shown_now: shownNow, ...(Object.keys(facts).length ? { computed_by_program: facts } : {}) } };
  } catch {
    return {};
  }
};

export const SHARED_SECTION_FACTS: Record<string, SectionFactsHook> = { data_chart: dataChart };
