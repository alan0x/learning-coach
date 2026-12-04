// Recipe compilers of the shared plugin: validated recipe parameters to OLL authoring actions.
import { buildDataChart, dataChartCard, type DataChartInput } from "octos-lesson-language/plugin-shared";
import { buildProcessDiagram } from "octos-lesson-language/plugin-shared";
import { normalizeAuthoringLesson, validateAuthoringLesson, validateAuthoringSchema, type AuthoringAction, type AuthoringLesson } from "octos-lesson-language";
import { compileText } from "../lesson-text.js";
import { type CompiledVisual } from "../compiled-visual-reuse.js";
import { LESSON_PLAN_CARD_LIMIT, type LessonPlan, type LessonPlanVisualContent } from "../lesson-plan.js";
import { parameters, allowParameterKeys, fail, variableAlias, optionalText, optionalStringArray, place, type VisualCompiler } from "../recipe-kit.js";
import { CHART_PARAMETERS, chartCardInput, chartFault, chartNumbers, type ChartType } from "./data-chart.js";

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
 * The targets the section that draws the card (the create at `path`) moves it to, in order, from the create's moment on. Only that
 * section decides, as the place-value chart's `drawnWith` does: a section is published before later ones are written,
 * so a later section's move cannot change how the card was drawn (review of #242). A later section that moves a chart
 * drawn whole finds no step left, recorded as reached.
 */
function chartMoves(plan: LessonPlan, path: string): string[] {
  const at = /^\$lessonPlan\.sections\[(\d+)\]\.moments\[(\d+)\]\.actions\[(\d+)\]/u.exec(path);
  if (!at) return [];
  const section = plan.sections[Number(at[1])];
  const create = section?.moments[Number(at[2])]?.actions[Number(at[3])] as { reusable_item?: unknown } | undefined;
  const item = create?.reusable_item;
  if (!section || !Number.isInteger(item)) return [];
  return section.moments.slice(Number(at[2])).flatMap((moment) => moment.actions.flatMap((action) => (
    action.action === "card_move" && action.card.section === Number(at[1]) + 1 && action.card.item === item ? [String(action.to)] : []
  )));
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
  // The data appears one item per step only when the model asks for it, no value follows a slider (read as the reply is
  // read: wire_parameters), and a later moment moves the card; asked for with no move, the chart is drawn whole, recorded.
  const adjustments: Array<{ reason: string; detail: string }> = [];
  // A section whose first move on the chart names a count below all its items states that the chart shows that many
  // then, so the data appears step by step even when chart_build_up is not true (recorded): drawn whole, the chart would
  // show every item while the speech brings them in.
  const moves = chartMoves(plan, path);
  const firstCount = moves.length && /^\d+$/u.test(moves[0]!) && Number(moves[0]) < rows.length ? Number(moves[0]) : undefined;
  let buildUp = (input.chart_build_up === true || firstCount !== undefined) && !lessonNumbers.length;
  if (buildUp && input.chart_build_up !== true) {
    adjustments.push({ reason: "chart_build_up_from_moves", detail: `${path}.chart_build_up: the section's first move shows ${firstCount} of ${rows.length} items, so the data appears step by step` });
  }
  if (buildUp && !moves.length) {
    buildUp = false;
    adjustments.push({ reason: "chart_build_up_without_moves", detail: `${path}.chart_build_up: no moment moves the chart, so it is drawn whole` });
  }
  // A scatter plot drawing the line (chart_line_kind best_fit) whose section moves it draws the line as its own last
  // step: all is every item, best_fit is every item and the line, as the request states them. A section that moves it
  // to all and a later one to best_fit then draws the line when that later moment says so (paid runs 4 and 6, CH-08,
  // built up; paid run 8, CH-08b, drawn whole with a move to all). A line never moved to is drawn at the lesson's end
  // (`finish`). Drawn with no move in its section, the chart has its line from the start.
  const lineHeld = chart === "scatter" && common.show.includes("best_fit") && !card.tilt && !lessonNumbers.length && (buildUp || moves.length > 0);
  const withoutLine = (input: typeof common) => ({ ...input, show: input.show.filter((name) => name !== "best_fit") });
  // The chart as first drawn when its data appears step by step: empty, without the line of best fit.
  const atStepFirst = (input: typeof common) => ({ ...withoutLine(input), shown: 0 });
  let built;
  try {
    built = buildDataChart({ as: base, role, place: placement, ...(buildUp ? atStepFirst(common) : lineHeld ? withoutLine(common) : common) });
    checkChartWithOll(built.actions, built.whole, lessonNumbers, buildUp || lineHeld ? dataChartCard({ ...common, shown: rows.length }).content : undefined);
  } catch (error) {
    // OLL cannot draw this data (its builder, or its checks of the card, with these lesson numbers' ranges): the chart
    // goes at once and the section is written without it, never asked to write the chart again (LESSON_PLAN_CARD_LIMIT,
    // as the times-ten card's). One section call more; the lesson is kept.
    fail(LESSON_PLAN_CARD_LIMIT, path, `the data chart cannot draw this data: ${(error as Error).message}`, "data_chart");
  }
  const steps = buildUp ? rows.length : 0;
  // A move to best_fit shows every row and the line of best fit. A scatter plot drawn with its line from the start
  // (chart_line_kind best_fit, no move in its section) has it already, so the move is the same as all. A scatter plot with no line gets one step
  // more, which draws the line of best fit from then on. A chart with a line the learner tilts, with a value on a
  // slider, or of another type keeps its picture: the move is all.
  const withFit = { ...common, show: [...new Set([...common.show, "best_fit"])] as typeof common.show, shown: rows.length, line_label: compileText(plan, "最佳拟合线") };
  const fitDrawable = chart === "scatter" && (lineHeld || !common.show.includes("best_fit")) && !card.tilt && !lessonNumbers.length && (() => {
    try { dataChartCard(withFit); return true; } catch { return false; }
  })();
  const fitStep = fitDrawable ? steps + 1 : steps;
  // While the data is still appearing, the line of best fit is held back: OLL fits it to the points shown, so it would
  // appear after two points and move as each one comes. It is drawn once every point is shown (review of decision 2A).
  const atStep = (shown: number) => ((shown < rows.length || lineHeld) && common.show.includes("best_fit")
    ? { ...common, show: common.show.filter((name) => name !== "best_fit"), shown } : { ...common, shown });
  return {
    actions: built.actions, whole: built.whole, parts: new Map([["whole", built.whole]]),
    ...(adjustments.length ? { adjustments } : {}),
    // Moved by targets: a target names how many rows the card shows after it (or all of them), and the card is rewritten
    // with them. A count at or below what is shown, or any target on a chart drawn whole, is recorded as reached.
    card: {
      steps,
      stepOf: (_at, target) => (target === "best_fit" ? fitStep : target === "all" ? steps : Math.min(steps, Number(target))),
      play: (from, to) => (to > from ? [to > steps ? {
        do: "revise", target: built.whole, content: dataChartCard(withFit).content, reason: compileText(plan, "画出最佳拟合线"),
      } as AuthoringAction : {
        do: "revise", target: built.whole, content: dataChartCard(atStep(to)).content, reason: compileText(plan, "再出现一些数据"),
      } as AuthoringAction] : []),
      replay: [],
      ...(lineHeld ? { finish: "best_fit" } : {}),
    },
  };
}

export const SHARED_COMPILERS = {
  process_diagram: compileProcessDiagram,
  data_chart: compileDataChart,
} satisfies Record<string, VisualCompiler>;
