// Tools every subject uses. Today it holds the process diagram; notes, formulas,
// graphs and sliders are still core Coach and move here later in P1.
// Subject plugin (decision 0012, draft). Coach assembles its recipe registry
// and the recipe rules in its prompts from the installed plugins.
import { SHARED_PLUGIN_MANIFEST } from "octos-lesson-language/plugin-shared";
import type { CoachSubjectPlugin } from "./types.js";
import { CHART_LINE_KINDS, CHART_MOVE_TARGETS, CHART_NUMBER_LIMIT, CHART_PARAMETERS, CHART_SLIDER_NAMES, CHART_STARTS, CHART_TYPES, MODEL_CHART_SHOWS } from "./data-chart.js";

export const PROCESS_DIAGRAM_CONTRACT = {
  min_steps: 2,
  max_steps: 8,
  max_step_characters: 80,
  max_title_characters: 120,
} as const;

// The data chart's guidance: the chart types, the data each takes, what the program computes, and how values move or
// appear. No example question (owner rule: never copy one into request text).
const DATA_CHART_GUIDANCE = "数据图：chart_type 写 bar（条形图）、picture（象形统计图，icon_value 写一个图标代表 1、2、5 或 10）、dot（点图：数据点叠在数轴上）、scatter（散点图）或 line（折线图），按题目要的图写，不由数据推断。chart_rows 是全部数据，每行一项：bar、picture 写 label 和 value；dot 只写 value（可写分数 9/4 或带分数 2 1/4）；scatter、line 写 x 和 y（line 按 x 从小到大）。x_label、y_label 是两条轴的名字，chart_unit 是单位。坐标轴刻度、平均数、中位数和最佳拟合线由程序算出。chart_show 可写：values（条形图上写数、散点和折线点旁写坐标）、mean、median（bar、dot）。chart_line_kind 是画图时散点图上的直线：best_fit 是概括趋势的最佳拟合线，程序算出它并在图上写出它的方程；tilt 是学生倾斜、平移的直线，它的 slope 和 height 写在 chart_line（写 n1、n2），chart_line_label 是它的名字；none 是没有直线。chart_slider 是学生用滑杆改变的数据项：写它们的课程数值名（如 n1），最多两个，那一项在 chart_rows 里也写这个名字；空表示图上没有滑杆，其余数据项都画成它们的数。chart_start 是图刚画出时的样子，data_chart_moves 的 shown 是此后这一刻图上的样子：empty 是空图，数字是数据项数（按 chart_rows 的顺序，3 是前 3 项），all 是全部数据，best_fit 是全部数据和散点图的最佳拟合线。图上一直是最近写的样子。有滑杆（chart_slider 或 tilt 直线）的图一开始就是全部数据，画出后不再改变。";

export const SHARED_RECIPES = {
  process_diagram: {
    parts: ["whole", "first_step", "current_step", "last_step"],
    number_inputs: [],
    number_input_policies: [],
    parameter_names: ["title", "steps"],
    model_parameter_names: ["title", "steps"],
    required_model_schema_parameters: ["steps"],
    semantic_parameters: ["steps"],
    output_kinds: ["diagram"],
    student_controls: [],
    required_features: ["ordered_process_steps"],
    model_guidance: "概念或步骤流程图；没有几何移动，也不接受数值输入",
  },
  // The data chart (OLL decision 0031; Learn docs/instrument-plan/data-charts-scope.md, approved 2026-12-03; data-chart.ts).
  // A value written as a lesson number follows its slider, as the figure's do; the data appears one item per step only
  // on a chart with no slider, by targets a later moment writes on the card (`card_moves`). A trial until its paid run
  // and the owner's review.
  data_chart: {
    parts: ["whole"],
    number_inputs: ["chart_number_1", "chart_number_2"],
    number_input_policies: [{ kind: "unbounded" }, { kind: "unbounded" }],
    parameter_names: CHART_PARAMETERS,
    model_parameter_names: CHART_PARAMETERS,
    required_model_schema_parameters: ["chart_type", "chart_rows", "chart_line_kind", "chart_start", "chart_slider"],
    semantic_parameters: ["chart_type", "chart_rows", "chart_show", "chart_line_kind", "chart_line", "chart_start", "chart_slider"],
    // Bar, picture and dot are the chart kind; scatter and line are the plot kind (the note's option B).
    output_kinds: ["data_chart", "plot"],
    numbers_in_parameters: true,
    records_unused_numbers: true,
    // A published chart's axes hold its lesson numbers' ranges: a later section cannot widen one (review 2 of #242, as the
    // function plot and the figure).
    ranges_fixed_once_shown: true,
    student_controls: ["slider"],
    required_features: ["data_chart"],
    // The start-over target is not offered: the chart's steps rewrite the card, and a replay resets only variables.
    card_moves: { collection: "data_chart_moves", target: "shown", targets: CHART_MOVE_TARGETS, restart: "start_over" },
    model_guidance: DATA_CHART_GUIDANCE,
  },
} as const;

const TEXT = { type: "string" } as const;

export const SHARED_PLUGIN = {
  manifest: SHARED_PLUGIN_MANIFEST,
  recipes: SHARED_RECIPES,
  schema_properties: {
    process_diagram: {
      // Strings carry no length keywords; the validator enforces them.
      steps: { type: "array", minItems: PROCESS_DIAGRAM_CONTRACT.min_steps, maxItems: PROCESS_DIAGRAM_CONTRACT.max_steps, items: { type: "string" } },
    },
    // Values are text: a number, a fraction or a lesson number (n1), as the figure's are (a number field becomes a
    // decimal's mantissa and scale in the provider schema). x_label and y_label are the function plot's, the same text.
    data_chart: {
      chart_type: { enum: [...CHART_TYPES] },
      chart_rows: { type: "array", items: { type: "object", properties: { label: TEXT, value: TEXT, x: TEXT, y: TEXT } } },
      x_label: TEXT, y_label: TEXT, chart_unit: TEXT,
      icon_value: { enum: [1, 2, 5, 10] },
      chart_show: { type: "array", items: { enum: [...MODEL_CHART_SHOWS] } },
      chart_line_kind: { enum: [...CHART_LINE_KINDS] },
      chart_line: { type: "object", properties: { slope: TEXT, height: TEXT } },
      chart_line_label: TEXT,
      chart_start: { enum: [...CHART_STARTS] },
      // A lesson number's name, as the outline numbers them (n1 is its first); typed, so it is never another name the
      // request uses (paid run 5, CH-03 wrote the chart's number input "chart_number_1" there and in its row).
      chart_slider: { type: "array", maxItems: CHART_NUMBER_LIMIT, items: { enum: CHART_SLIDER_NAMES } },
    },
  },
  prompt_rules: {
    "outline.visual_choice": "ordered_process_steps 仅是静态流程。",
    "section.constructions": "process_diagram 无数值/动画。",
  },
} as const satisfies CoachSubjectPlugin;
