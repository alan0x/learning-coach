// Tools every subject uses. Today it holds the process diagram; notes, formulas,
// graphs and sliders are still core Coach and move here later in P1.
// Subject plugin (decision 0012, draft). Coach assembles its recipe registry
// and the recipe rules in its prompts from the installed plugins.
import { SHARED_PLUGIN_MANIFEST } from "octos-lesson-language/plugin-shared";
import type { CoachSubjectPlugin } from "./types.js";
import { CHART_MOVE_TARGETS, CHART_PARAMETERS, CHART_SHOWS, CHART_TYPES } from "./data-chart.js";

export const PROCESS_DIAGRAM_CONTRACT = {
  min_steps: 2,
  max_steps: 8,
  max_step_characters: 80,
  max_title_characters: 120,
} as const;

// The data chart's guidance: the chart types, the data each takes, what the program computes, and how values move or
// appear. No example question (owner rule: never copy one into request text).
const DATA_CHART_GUIDANCE = "数据图：chart_type 写 bar（条形图）、picture（象形统计图，icon_value 写一个图标代表 1、2、5 或 10）、dot（点图：数据点叠在数轴上）、scatter（散点图）或 line（折线图），按题目要的图写，不由数据推断。chart_rows 每行一项数据：bar、picture 写 label 和 value；dot 只写 value（可写分数 9/4 或带分数 2 1/4）；scatter、line 写 x 和 y（line 按 x 从小到大）。x_label、y_label 写两条轴的名字，chart_unit 写单位。坐标轴刻度、平均数、中位数、最佳拟合线都由程序算出，不要写。讲解要说到概括散点趋势的直线时，chart_show 写 best_fit（或写 chart_line 让学生倾斜），直线和它的方程由程序画在图上，讲解里不要自己算直线的方程。chart_show 可写：values（条形图上写数、散点和折线点旁写坐标）、mean、median（bar、dot）、best_fit（scatter 的最佳拟合线）。要让一项数据随滑杆变，把它写成课程数值名（如 n1）。散点图上让学生倾斜、平移的直线写 chart_line 的 slope 和 height（写 n1、n2），chart_line_label 是它的名字。chart_rows 总要写出全部数据。chart_build_up 为 true 时这些数据先不画出：画图的这一节里，画图之后的时刻在 data_chart_moves 的 shown 写这时图上共有几项数据（按 chart_rows 的顺序，3 是前 3 项）或 all（全部），讲解说到哪几项就写到那里；后面的节可接着写；这一节不写就整图画出。有滑杆的图不能逐项出现。";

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
    required_model_schema_parameters: ["chart_type", "chart_rows"],
    semantic_parameters: ["chart_type", "chart_rows", "chart_show", "chart_line", "chart_build_up"],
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
      chart_show: { type: "array", items: { enum: [...CHART_SHOWS] } },
      chart_line: { type: "object", properties: { slope: TEXT, height: TEXT } },
      chart_line_label: TEXT,
      chart_build_up: { type: "boolean" },
    },
  },
  prompt_rules: {
    "outline.visual_choice": "ordered_process_steps 仅是静态流程。",
    "section.constructions": "process_diagram 无数值/动画。",
  },
} as const satisfies CoachSubjectPlugin;
