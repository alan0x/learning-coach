// Recipe compilers of the shared plugin: validated recipe parameters to OLL authoring actions.
import { buildDataChart, dataChartCard, type DataChartInput } from "octos-lesson-language/plugin-shared";
import { buildProcessDiagram } from "octos-lesson-language/plugin-shared";
import type { AuthoringAction } from "octos-lesson-language";
import { compileText } from "../lesson-text.js";
import { type CompiledVisual } from "../compiled-visual-reuse.js";
import { LESSON_PLAN_CARD_LIMIT, type LessonPlan, type LessonPlanVisualContent } from "../lesson-plan.js";
import { parameters, allowParameterKeys, fail, variableAlias, optionalText, optionalStringArray, place, type VisualCompiler } from "../recipe-kit.js";
import { CHART_PARAMETERS, CHART_ROW_LIMITS, CHART_TYPES, chartCardInput, chartNumbers, readCell, rowValue, valueFields, type ChartType } from "./data-chart.js";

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
 * Whether the section that draws the card (the create at `path`) moves it, from the create's moment on. Only that
 * section decides, as the place-value chart's `drawnWith` does: a section is published before later ones are written,
 * so a later section's move cannot change how the card was drawn (review of #242). A later section that moves a chart
 * drawn whole finds no step left, recorded as reached.
 */
function chartIsMoved(plan: LessonPlan, path: string): boolean {
  const at = /^\$lessonPlan\.sections\[(\d+)\]\.moments\[(\d+)\]\.actions\[(\d+)\]/u.exec(path);
  if (!at) return false;
  const section = plan.sections[Number(at[1])];
  const create = section?.moments[Number(at[2])]?.actions[Number(at[3])] as { reusable_item?: unknown } | undefined;
  const item = create?.reusable_item;
  if (!section || !Number.isInteger(item)) return false;
  return section.moments.slice(Number(at[2])).some((moment) => moment.actions.some((action) => (
    action.action === "card_move" && action.card.section === Number(at[1]) + 1 && action.card.item === item
  )));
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
  // The reply's slips are settled as it is read (wire_parameters) and a chart that cannot be drawn is removed there
  // (removal_reason); these faults name the chart, so it is withdrawn and the lesson kept if one is ever reached.
  if (!CHART_TYPES.includes(chart)) fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${path}.chart_type`, `write chart_type as ${CHART_TYPES.join(", ")}`, "data_chart");
  const rawRows = Array.isArray(input.chart_rows) ? input.chart_rows : [];
  if (rawRows.length < 1 || rawRows.length > CHART_ROW_LIMITS[chart]) {
    fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${path}.chart_rows`, `a ${chart} chart has 1 to ${CHART_ROW_LIMITS[chart]} rows`, "data_chart");
  }
  rawRows.forEach((raw, index) => {
    const row = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
    for (const field of valueFields(chart)) {
      const cell = readCell(rowValue(row, field));
      if ("fault" in cell) fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${path}.chart_rows[${index}].${field}`, `a value ${cell.fault}`, "data_chart");
    }
  });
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
  // The data appears one item per step only when the model asks for it, no value follows a slider (read as the reply is
  // read: wire_parameters), and a later moment moves the card; asked for with no move, the chart is drawn whole, recorded.
  const adjustments: Array<{ reason: string; detail: string }> = [];
  let buildUp = input.chart_build_up === true && !lessonNumbers.length;
  if (buildUp && !chartIsMoved(plan, path)) {
    buildUp = false;
    adjustments.push({ reason: "chart_build_up_without_moves", detail: `${path}.chart_build_up: no moment moves the chart, so it is drawn whole` });
  }
  let built;
  try {
    built = buildDataChart({ as: base, role, place: placement, ...common, ...(buildUp ? { shown: 0 } : {}) });
  } catch (error) {
    // OLL's builder cannot draw this data with these lesson numbers' ranges: the chart goes at once and the section is
    // written without it, never asked to write the chart again (LESSON_PLAN_CARD_LIMIT, as the times-ten card's).
    fail(LESSON_PLAN_CARD_LIMIT, path, `the data chart cannot draw this data: ${(error as Error).message}`, "data_chart");
  }
  const steps = buildUp ? rows.length : 0;
  return {
    actions: built.actions, whole: built.whole, parts: new Map([["whole", built.whole]]),
    ...(adjustments.length ? { adjustments } : {}),
    // Moved by targets: each step rewrites the card with one more item (or all of them). A chart drawn whole has no
    // step left, so a target on it is recorded as reached.
    card: {
      steps,
      stepOf: (at, target) => (target === "all_items" ? steps : Math.min(steps, at + 1)),
      play: (from, to) => (to > from ? [{
        do: "revise", target: built.whole, content: dataChartCard({ ...common, shown: to }).content, reason: compileText(plan, "再出现一项数据"),
      } as AuthoringAction] : []),
      replay: [],
    },
  };
}

export const SHARED_COMPILERS = {
  process_diagram: compileProcessDiagram,
  data_chart: compileDataChart,
} satisfies Record<string, VisualCompiler>;
