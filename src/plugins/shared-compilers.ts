// Recipe compilers of the shared plugin: validated recipe parameters to OLL authoring actions.
import { buildDataChart, dataChartCard, type DataChartInput } from "octos-lesson-language/plugin-shared";
import { buildProcessDiagram } from "octos-lesson-language/plugin-shared";
import { normalizeAuthoringLesson, validateAuthoringLesson, validateAuthoringSchema, type AuthoringAction, type AuthoringLesson } from "octos-lesson-language";
import { compileText } from "../lesson-text.js";
import { type CompiledVisual } from "../compiled-visual-reuse.js";
import { LESSON_PLAN_CARD_LIMIT, type LessonPlan, type LessonPlanVisualContent } from "../lesson-plan.js";
import { parameters, allowParameterKeys, fail, variableAlias, optionalText, optionalStringArray, place, type VisualCompiler } from "../recipe-kit.js";
import { CHART_PARAMETERS, CHART_STARTS, chartCardInput, chartFault, chartNumbers, type ChartStart, type ChartType } from "./data-chart.js";

function compileProcessDiagram(
  base: string,
  content: LessonPlanVisualContent,
  role: string,
  placement: ReturnType<typeof place>,
  plan: LessonPlan,
  path: string,
): CompiledVisual {
  const input = parameters(content);
  allowParameterKeys(input, ["title", "steps"], path);
  const steps = optionalStringArray(input.steps, [compileText(plan, "开始"), compileText(plan, "观察变化"), compileText(plan, "得到结论")], `${path}.steps`);
  // Built by the shared plugin's shared layer, which Studio also uses.
  const built = buildProcessDiagram({
    as: base, role, place: placement,
    title: optionalText(input.title, compileText(plan, "过程图"), `${path}.title`),
    steps: steps.map((label) => ({ label })),
    link_label: compileText(plan, "下一步"),
  });
  return { actions: built.actions, whole: built.whole, parts: new Map(Object.entries(built.parts)) };
}

/**
 * OLL's own checks of the chart, before it is written: its schema and its rules (a value past ±1,000,000, a word past
 * the card's limit), on a lesson of the chart alone, drawn whole when it is built up. Throws OLL's reason.
 */
function checkChartWithOll(actions: AuthoringAction[], whole: string, numbers: Array<{ name: string; initial: number; min: number; max: number }>, full?: Record<string, unknown>): void {
  const lesson = {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "zh-CN", title: "chart", goals: ["chart"], ...(numbers.length ? { variables: numbers.map(({ name, initial, min, max }) => ({ as: name, initial, min, max })) } : {}) },
    steps: [{ key: "s", purpose: "chart", beats: [
      { key: "b", say: "chart", actions },
      ...(full ? [{ key: "all", say: "chart", actions: [{ do: "revise", target: whole, content: full, reason: "chart" }] }] : []),
    ] }],
    close: { summary: "chart", focus: [whole] },
  } as unknown as AuthoringLesson;
  const schema = validateAuthoringSchema(lesson);
  if (!schema.valid) throw new Error(`${schema.errors[0]?.instancePath ?? ""} ${schema.errors[0]?.message ?? "does not match OLL's schema"}`.trim());
  validateAuthoringLesson(lesson, { assets: [] });
  normalizeAuthoringLesson(lesson, { lessonId: "chart-check", boardId: "chart-check", baseRevision: 0, resourceContext: { assets: [] } });
}

// The data chart (OLL decision 0031; data-chart.ts): the model's chart type and data, read as the shared builder takes
// them; the builder chooses the scale and computes what the chart shows. A value written as a lesson number follows it.
function compileDataChart(
  base: string,
  content: LessonPlanVisualContent,
  role: string,
  placement: ReturnType<typeof place>,
  plan: LessonPlan,
  path: string,
): CompiledVisual {
  const input = parameters(content);
  allowParameterKeys(input, CHART_PARAMETERS, path);
  const chart = input.chart_type as ChartType;
  // The reply's slips are settled as it is read (wire_parameters). A chart that still cannot be drawn names itself, so
  // it is withdrawn and the lesson kept (chartFault); a missing chart type or rows are asked for.
  const fault = chartFault(input);
  if (fault) fail(fault.refusal === "card" ? LESSON_PLAN_CARD_LIMIT : "LESSON_PLAN_CAPABILITY_PARAMETER", `${path}.${fault.at}`, `the data chart cannot be drawn: ${fault.detail}`, "data_chart");
  const used = chartNumbers(input);
  const lessonNumbers = used.map((number) => {
    const definition = plan.numbers?.[number - 1];
    if (!definition) fail("LESSON_PLAN_NUMBER_REFERENCE", path, `n${number} is not one of the lesson's numbers`, "data_chart");
    return { name: variableAlias(number), initial: definition.initial, min: definition.min, max: definition.max };
  });
  // A lesson number by the lesson variable it is (number_01), so the builder's bindings name it as the lesson does.
  const card = chartCardInput(input, variableAlias);
  const text = (raw: unknown) => (typeof raw === "string" && raw.trim() ? raw.trim() : undefined);
  // The line's name: the model's, else the program's in the lesson's language (OLL's own is English).
  const lineLabel = card.tilt ? text(input.chart_line_label) ?? compileText(plan, "直线")
    : card.show.includes("best_fit") ? compileText(plan, "最佳拟合线") : undefined;
  const common: Omit<DataChartInput, "as" | "role" | "place"> = {
    ...card,
    ...(text(input.title) ? { title: text(input.title)! } : {}),
    ...(text(input.x_label) ? { x_label: text(input.x_label)! } : {}),
    ...(text(input.y_label) ? { y_label: text(input.y_label)! } : {}),
    ...(text(input.chart_unit) ? { unit: text(input.chart_unit)! } : {}),
    ...(lessonNumbers.length ? { lesson_numbers: lessonNumbers } : {}),
    ...(lineLabel ? { line_label: lineLabel } : {}),
  };
  const rows = card.rows;
  const count = rows.length;
  // The chart shows exactly what was stated (owner, 2026-12-04, after paid runs 6 to 8): chart_start when it is drawn,
  // then each move's `shown`, never back. A state is a rank: how many items show (0 to all), and one more for every item
  // with a scatter plot's line of best fit. chart_line_kind says which line the chart has, never when: the line of best
  // fit appears only where chart_start or a move says best_fit. On another chart, or one whose line the learner tilts,
  // best_fit is every item.
  const adjustments: Array<{ reason: string; detail: string }> = [];
  const withoutLine = { ...common, show: common.show.filter((name) => name !== "best_fit") };
  const withFit = { ...common, show: [...new Set([...common.show, "best_fit"])] as typeof common.show, shown: count, line_label: compileText(plan, "最佳拟合线") };
  const fitDrawable = chart === "scatter" && !card.tilt && (() => {
    try { dataChartCard(withFit); return true; } catch { return false; }
  })();
  const top = fitDrawable ? count + 1 : count;
  const rankOf = (target: string): number => (target === "best_fit" ? top : target === "all" ? count : target === "empty" ? 0 : Math.min(count, Number(target)));
  const contentAt = (rank: number) => (rank > count ? withFit : { ...withoutLine, shown: rank });
  // chart_start is required; a reply without it (one recorded before it existed) is drawn with every item, recorded.
  const start = CHART_STARTS.includes(input.chart_start as ChartStart) ? input.chart_start as ChartStart : "all";
  if (start !== input.chart_start) adjustments.push({ reason: "chart_start_missing", detail: `${path}.chart_start: not written; drawn with every item` });
  const startRank = rankOf(start);
  // A chart with a slider is drawn once and never rewritten (a rewritten card keeps no binding; wire_parameters settled
  // an empty start): a move finds it as drawn, recorded as reached.
  const fixed = lessonNumbers.length > 0;
  let built;
  try {
    built = buildDataChart({ as: base, role, place: placement, ...(startRank === count ? withoutLine : contentAt(startRank)) });
    checkChartWithOll(built.actions, built.whole, lessonNumbers, !fixed && startRank < top ? dataChartCard(contentAt(top)).content : undefined);
  } catch (error) {
    // OLL cannot draw this data (its builder, or its checks of the card, with these lesson numbers' ranges): the chart
    // goes at once and the section is written without it, never asked to write the chart again (LESSON_PLAN_CARD_LIMIT,
    // as the times-ten card's). One section call more; the lesson is kept.
    fail(LESSON_PLAN_CARD_LIMIT, path, `the data chart cannot draw this data: ${(error as Error).message}`, "data_chart");
  }
  return {
    actions: built.actions, whole: built.whole, parts: new Map([["whole", built.whole]]),
    ...(adjustments.length ? { adjustments } : {}),
    // Moved by targets: a step is a rank past the start. A target at or below what is shown, or any target on a chart with
    // a slider, is recorded as reached.
    card: {
      steps: fixed ? 0 : top - startRank,
      stepOf: (_at, target) => (fixed ? 0 : Math.max(0, rankOf(target) - startRank)),
      play: (from, to) => (to > from ? [{
        do: "revise", target: built.whole, content: dataChartCard(contentAt(startRank + to)).content,
        reason: compileText(plan, startRank + to > count ? "画出最佳拟合线" : "再出现一些数据"),
      } as AuthoringAction] : []),
      replay: [],
    },
  };
}

export const SHARED_COMPILERS = {
  process_diagram: compileProcessDiagram,
  data_chart: compileDataChart,
} satisfies Record<string, VisualCompiler>;
