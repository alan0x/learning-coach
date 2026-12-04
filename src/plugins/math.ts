// Mathematics: number, algebra, functions and graphs, geometry, statistics and probability.
// Subject plugin (decision 0012, draft). Coach assembles its recipe registry
// and the recipe rules in its prompts from the installed plugins.
import { REARRANGEMENT_MODEL_GUIDANCE } from "../rearrangement.js";
import { MATH_PLUGIN_MANIFEST, MATH_SUBJECT_DESCRIPTION } from "octos-lesson-language/plugin-math";
import type { CoachSubjectPlugin } from "./types.js";
import { PLOT_MARKS } from "./plot-mark-names.js";
import { TIMES_TEN_PLACES, TIMES_TEN_TARGETS } from "./place-value-times-ten-moves.js";
import { PLACE_VALUE_TRADE_OPERATIONS, PLACE_VALUE_TRADE_TARGETS } from "./place-value-trade-moves.js";
import { MAKE_TEN_ADDENDS, MAKE_TEN_TARGETS } from "./make-ten-moves.js";
import { COMPARE_NUMERAL_LENGTH, COMPARE_TARGETS } from "./place-value-compare-moves.js";
import { FIGURE_FRAMES, FIGURE_MOVES, FIGURE_NUMBER_MEANINGS } from "./figure-words.js";
import { LESSON_NUMBER_NAME } from "../schema-marks.js";

// Counts a recipe draws, as whole numbers from min to max. The compiler fits slider ranges to them and
// refuses a stated count outside them (Coach #78); the card text quotes the same numbers.
const SIDE_COUNT = { min: 3, max: 384 } as const;
const UNIT_SQUARES_PER_SIDE = { min: 1, max: 8 } as const;

// The first camera of a math 3D scene (OLL's solids builder starts here too). A "turn to this view" task is
// judged against it: a view already this close counts as reached before the learner moves.
const SCENE_FIRST_CAMERA = { yaw: 0.72, pitch: 0.55, zoom: 1 } as const;

// The place-value chart's guidance in two parts, so the cards offered beside it can narrow what it is not for
// (`model_guidance_with`) while its text alone stays byte-identical.
const PLACE_VALUE_CHART_GUIDANCE_HEAD = "数位表：照读法、展开式或每一位有几个摆出一个数，或把一个数按数位一位一位拆开（到百万位和千分位）。不用于比较两个数、十个这一位是左边一位的一个、在表上加减、凑整";
const PLACE_VALUE_CHART_GUIDANCE_TAIL = "，也不用于低年级的十个一换一个十（用方块）。数值依次是题目的数和练习的数（另一个数，不是题目的，免得孩子照抄演示），数值写这个数本身（如 0.309），不写 0：表一开始是空的，由程序摆，写实际大小（26.075），最多三位小数。given 是卡片上给出的：摆数写 name（读法）、expanded（值的和，如 4,000 + 50）、expanded_factors（如 4 × 1,000 + 5 × 10）或 place_counts（如 8个千、6个十和3个一）；拆数写 numeral，拆的数有小数时整数部分英文课不超过三位、中文课不超过四位。只有一位不是零的数（4000、0.05）不用 expanded，也不拆。带乘号的小数写法（3 × (1/10)）只用于英文五年级的小数题或题目自己这样写；中文课用 place_counts（3个0.1、9个0.01和2个0.001）或值的和（0.3 + 0.09 + 0.002）。卡片上的读法、展开式和数字都由程序写。摆数演示时把题目的数动画到表上现在的值：从 0 起，每一步摆上一位或几位，通常从最高位起（60408：先到 60000，再到 60400，最后 60408）；后面的节再写这个数，表不变。拆数演示时把题目的数动画到表上还剩的：每一步拿出一位或几位，如 60408 先到 408，再到 8，最后到 0。练习的数是孩子课后自己做的：课上可以说“课后试试……”，但不讲它怎么做、不写出它的算式、不说它的答案，outline 也不为它安排一节。练习：要留练习时写一道 card_activities，孩子在表上摆出或拆开练习的数；摆数题的 goal 和提示不写练习的数（卡片上已经给出它的读法或展开式）；拆完以后程序出一行空，写每一部分是多少。说数位用名字（千位、十分位、hundreds），不说怎么点卡片";

// The figure's card text (scope note, 2026-11-30): what the model writes, in the order it writes it.
const FIGURE_GUIDANCE = "图形：在坐标平面（frame 写 coordinates）、只有格子的网格（grid）或白纸（plain）上画点、线段、射线、直线、多边形、圆、圆弧和角。大纲的数依次是 n1、n2…：图形用到的每个数在 lesson_numbers 写一条，说它在图上是什么：number 写 n1；is 写 x 或 y（points 里的点的横、纵坐标），distance、direction 或 angle（用 from 给出的点离 from 的距离、方向，或从 angle_from 量的角），slide_x、slide_y、turn 或 scale（用 image_of 给出的点的向右、向上平移，旋转角度，放缩倍数），step（分步作图的步数，部件写 appears，不写 points）；points 写它属于的点，可以几个。程序把数写到这些位置，那里也照样写上初值：x 和 y 都写的点，两个都要写，不留空。这几种说不了的（如 180-n1），才在位置里写短公式。别的位置（半径、弧的两端、figure_additions 加的部分）随数变时，在那里写 n1，不写初值（写成初值，滑杆就没了）。点按题目命名，位置四选一：x 和 y；from 一个点，写 distance 和 angle（度，从向右开始逆时针；写了 angle_from 一个点时，是 from 处从射线 from→angle_from 量起的角，0 到 180 度，side 写 left 逆时针或 right 顺时针）；它又在一条直线或图上画了的圆上时，distance 和 angle 只写一个，on 写 line 或 circle，of 写直线上的两个点或圆心，程序算出它在哪（绳子一端系在点上、另一端在轨道上滑：from 系住的点，distance 写绳长，on line）；直线上只画了一个点时，of 只写这个点，line_angle 写直线的方向（度，从向右开始逆时针），distance 有两个交点时取沿这个方向更远的那个；一个点由它和别的点的关系定下来（到某个点的长度不变、在某条线或圆上、两条线的交点、移动出来的像）时，按关系写，不写自己算出的坐标，滑杆动时关系才保持；image_of 一个点，写 move 和 by：slide 的 by 是 [向右, 向上]，turn 是 [角度, 中心点]，reflect 是 [两个点]（关于过这两点的直线），scale 是 [倍数, 中心点]；两个圆或两条直线的交点写 crossing，不要自己算：circles 的 of 写两个圆心、radii 写两个半径、side 写 left 或 right（从第一个圆心看第二个圆心，左边或右边那个交点），lines 的 of 写四个点（前两个一条直线，后两个一条直线）。交点可以用随滑杆动的点和半径（转动的直线与平行线的交点、半径写 n1 的两个圆），程序跟着重算；滑杆在初值时交点必须存在，之后转到平行或两圆不相交时，交点和经过它的部分暂时不画。会动的交点不能用作 from 的起点、image_of 的原点、旋转或缩放的中心、对称轴上的点；写 through 的圆，圆心和经过的点都要用 x 和 y 给出（别的点作圆心时写 radius）。作图的弧经过两个点时，两个点到圆心一样远（点会动时始终一样远）；圆心或经过的点会动时，两点始终相隔不到半圈。不随滑杆变的写数。长度和角度由程序算，不写度量：要显示长度给线段写 show_length，要显示角的大小写 show: size（mark 只画记号，直角画成方块）；要显示会动的点的坐标写 show_coordinates（坐标由程序写在名字后面并随点更新，label 不写坐标：写 P，不写 P (6, 2)）；题目问的量在它的线段、多边形、圆或圆弧上写 label \"?\"。segments 的 kind 写 ray 或 line 时由程序延长到边。作图的弧写 through（弧经过的一两个点，多半是交点；点动时弧跟着动），不写 radius、from、to。后面讲到图上还没有的部分（连一条线、一个新的点或交点、一个角），在那一刻用 figure_additions 加上：course_visual 写这张图，再写要加的部分，写法和图形里一样，已有的点按名字用；不要重画整张图。appears 只用于第一节里分步作图（number 写 n1，from 写它出现时 n1 的值），不要用在随滑杆运动的部分上（运动时会看不见）。coordinates 和 grid 都要写 x、y 的 min 和 max；plain 不写，由程序按点的位置定范围。辅助点写 hidden。最多 12 个点；圆和圆弧合计最多 8 个；线段、多边形和角合计最多 16 个；一个公式最多 32 个字符。不画曲线（用函数图）。";

// The figure's provider-schema pieces (OLL decision 0030), here so its recipe's later parts (`card_additions`) take the
// same parts as its create. Every value is text, a number or a short formula in the lesson numbers: a number field becomes
// a decimal's mantissa and scale in the provider schema, and ten of them made the figure about 2 KB larger. Points come
// first, as the solids' array does: the provider writes properties in schema order.
// The implementations on the figure, each described by its object: what it shows, what the slider is, what follows.
const RIGHT_TRIANGLE_LEG_GUIDANCE = "直角三角形（已知斜边和一条直角边，求另一条直角边）：斜边长度不变，滑杆改变已知的那条直角边，另一条直角边由程序算出、跟着变，直角始终是直角；图上写出斜边和已知直角边的长度，要求的那条边只写“?”，不写数值。数值只有一个：已知直角边的长，它就是滑杆（初值是题目给的，必须比斜边短）。parameters 写 leg（已知直角边的长，题目给的值）和 hypotenuse（斜边长）；可写 length_unit（长度单位）和三个顶点的名字：corner_label（直角顶点）、leg_end_label（已知直角边的另一端）、other_end_label（第三个顶点）。不写点的坐标，也不写任何关系。已知两条直角边求斜边、或不是直角三角形的，不用它。";
const POINT_MIRROR_GUIDANCE = "坐标平面上一个点和它关于 x 轴或 y 轴的对称点：两个滑杆改变这个点的横、纵坐标，对称点由程序算出、跟着动，两个点的坐标一直写在点旁，两点之间连一条线段（不写长度）。数值依次是两个：点的横坐标、纵坐标，它们就是两个滑杆（初值是题目给的点）。parameters 写 point_x、point_y（题目给的点的横、纵坐标）和 mirror_axis（x 或 y：关于哪条坐标轴对称）；可写 point_label 和 image_label（两个点的名字，不写坐标）。不写任何关系。关于别的直线或关于原点对称的，不用它。";
const FIGURE_TEXT = { type: "string" } as const;
// `number` names a lesson number (n1): the section schema offers the section's numbers only (schema-marks.ts).
const FIGURE_APPEARS = { type: "object", properties: { number: LESSON_NUMBER_NAME, from: FIGURE_TEXT }, required: ["number", "from"] } as const;
const FIGURE_AXIS = { type: "object", properties: { min: FIGURE_TEXT, max: FIGURE_TEXT, label: FIGURE_TEXT } } as const;
const FIGURE_NAMES = (maxItems: number) => ({ type: "array", maxItems, items: FIGURE_TEXT }) as const;
const FIGURE_PARTS = {
  points: { type: "array", minItems: 1, maxItems: 12, items: { type: "object", properties: {
    name: FIGURE_TEXT, x: FIGURE_TEXT, y: FIGURE_TEXT, from: FIGURE_TEXT, distance: FIGURE_TEXT, angle: FIGURE_TEXT,
    // Amendment 3, step B: an angle measured from the ray toward another point, and where a point given from another lies.
    // `on` names what the point lies on, and `of` its points (a line's two, a circle's center), as a crossing's `of` does.
    // After paid run 4: a line through one point (`of`) in a direction, where the figure draws only one point of it.
    angle_from: FIGURE_TEXT, on: { enum: ["line", "circle"] }, line_angle: FIGURE_TEXT, image_of: FIGURE_TEXT,
    move: { enum: [...FIGURE_MOVES] }, by: FIGURE_NAMES(2),
    // Where two circles (two centers and their radii, and a side) or two lines (four points) cross: computed by the
    // builder when fixed (amendment 1), by the player as a slider moves them (amendment 2).
    crossing: { enum: ["circles", "lines"] }, of: FIGURE_NAMES(4), radii: FIGURE_NAMES(2), side: { enum: ["left", "right"] },
    label: FIGURE_TEXT, show_coordinates: { type: "boolean" }, hidden: { type: "boolean" }, appears: FIGURE_APPEARS,
  }, required: ["name"] } },
  segments: { type: "array", maxItems: 16, items: { type: "object", properties: {
    from: FIGURE_TEXT, to: FIGURE_TEXT, kind: { enum: ["segment", "ray", "line"] }, dashed: { type: "boolean" }, show_length: { type: "boolean" }, label: FIGURE_TEXT, appears: FIGURE_APPEARS,
  }, required: ["from", "to"] } },
  polygons: { type: "array", maxItems: 8, items: { type: "object", properties: { corners: { type: "array", minItems: 3, maxItems: 12, items: FIGURE_TEXT }, label: FIGURE_TEXT, appears: FIGURE_APPEARS }, required: ["corners"] } },
  circles: { type: "array", maxItems: 8, items: { type: "object", properties: { center: FIGURE_TEXT, radius: FIGURE_TEXT, through: FIGURE_TEXT, label: FIGURE_TEXT, appears: FIGURE_APPEARS }, required: ["center"] } },
  // An arc by its radius and its ends in degrees, or through one or two points (amendment 1: radius and ends computed;
  // amendment 2: by the player when the points move).
  arcs: { type: "array", maxItems: 8, items: { type: "object", properties: { center: FIGURE_TEXT, through: FIGURE_NAMES(2), radius: FIGURE_TEXT, from: FIGURE_TEXT, to: FIGURE_TEXT, label: FIGURE_TEXT, appears: FIGURE_APPEARS }, required: ["center"] } },
  angles: { type: "array", maxItems: 16, items: { type: "object", properties: {
    at: FIGURE_TEXT, from: FIGURE_TEXT, to: FIGURE_TEXT, show: { enum: ["mark", "size"] }, label: FIGURE_TEXT, appears: FIGURE_APPEARS,
  }, required: ["at", "from", "to", "show"] } },
} as const;
// A later section's added parts appear at the moment that adds them, so they take no `appears` (review of #229: its
// number was offered from the section's numbers, which the figure's own need not include, and always refused then).
const FIGURE_ADDED_PARTS = Object.fromEntries(Object.entries(FIGURE_PARTS).map(([kind, part]) => {
  const { appears: _appears, ...properties } = part.items.properties as Record<string, unknown>;
  return [kind, { ...part, items: { ...part.items, properties } }];
}));

// The Fourier drawing takes nothing from the model: the guidance says what the card shows by itself, when it fits, and
// what narration must not claim (numbers that depend on the learner's drawing, the card's controls, moves it cannot do).
const FOURIER_DRAWING_GUIDANCE = "傅里叶画画：卡片自己演示、自己计算；不用 outline 的 numbers，parameters 什么都不写。卡片一出现就用 30 个转动的圆画它自己的样图（一颗星星）；孩子可以在卡片上自己画一幅画，卡片把画变成傅里叶级数，用一串转动的圆重新画出来，圆越多画得越像。用于：傅里叶级数，用转动的圆（周转圆、复数的旋转相加）画出任意一条闭合的线，为什么很多圆加起来能画出尖角。不用于：一个函数的图像（用函数图）、一个点的圆周运动或正弦波从哪里来（用单位圆）。讲解可以说每个圆都匀速转、转速是整数（负的是反着转）、圆越多越像，并请孩子自己画一幅试试；不说具体的半径、转速或圆的个数（这些数由孩子的画决定），不说卡片上的按钮叫什么；课不能让卡片动，也不给它练习。";

export const MATH_RECIPES = {
  function_plot: {
    parts: ["whole", "primary_curve", "moving_point", "primary_control"],
    number_inputs: ["curve_parameter_1", "curve_parameter_2", "curve_parameter_3", "curve_parameter_4"],
    number_input_policies: [{ kind: "unbounded" }, { kind: "unbounded" }, { kind: "unbounded" }, { kind: "unbounded" }],
    parameter_names: ["title", "expression", "expressions", "expression_tokens", "sample_x_numbers", "curve_label", "curve_labels", "x_label", "y_label", "x_min", "x_max", "y_min", "y_max", "marks", "pieces", "points", "sample_labels"],
    model_parameter_names: ["title", "expression", "expressions", "expression_tokens", "sample_x_numbers", "sample_labels", "points", "curve_label", "curve_labels", "x_label", "y_label", "marks", "pieces"],
    required_model_schema_parameters: ["formulas"],
    // Marks change what the plot draws, so two plots differing only in marks are different visuals.
    semantic_parameters: ["expression", "expressions", "expression_tokens", "sample_x_numbers", "sample_labels", "points", "marks", "pieces"],
    output_kinds: ["plot"],
    // Its lesson numbers are read from its parameters (formula references and sample_x_numbers): the
    // model writes no number list, and none is assumed for it.
    numbers_in_parameters: true,
    // The view is framed to the numbers it binds, so their ranges stay as they are once its section has
    // been published; a later animation may not widen them.
    ranges_fixed_once_shown: true,
    student_controls: ["slider"],
    required_features: ["cartesian_function_curve"],
    model_guidance: "函数图：公式引用滑块改曲线；采样点另声明",
  },
  unit_circle_projection: {
    parts: ["whole", "unit_circle", "moving_point", "radius", "projection_line", "primary_curve", "primary_control"],
    number_inputs: ["angle"],
    number_input_policies: [{ kind: "angle" }],
    parameter_names: ["title", "projection"],
    model_parameter_names: ["title", "projection"],
    required_model_schema_parameters: ["projection"],
    semantic_parameters: ["projection"],
    output_kinds: ["geometry", "plot"],
    student_controls: ["slider", "geometry_point"],
    required_features: ["unit_circle", "projection", "cartesian_function_curve"],
    model_guidance: "单位圆动点、投影线和正弦或余弦曲线共享同一个角度",
  },
  circle_polygon_bounds: {
    parts: ["whole", "circle", "inscribed_polygon", "circumscribed_polygon", "primary_control"],
    number_inputs: ["side_count"],
    number_input_policies: [{ kind: "side_count", ...SIDE_COUNT }],
    parameter_names: ["title", "radius"],
    model_parameter_names: ["title", "radius"],
    required_model_schema_parameters: [],
    semantic_parameters: ["radius"],
    output_kinds: ["geometry"],
    student_controls: ["slider"],
    required_features: ["inscribed_regular_polygon", "circumscribed_regular_polygon", "perimeter_bounds"],
    model_guidance: `圆周率/割圆术：固定圆与内接、外切正多边形，整数边数${SIDE_COUNT.min}..${SIDE_COUNT.max}，周长与周长÷直径上下界实时计算；边数不是角度。适合圆周率数值计算、割圆法和上下界逼近，例如‘圆周率是什么，它是如何计算的’；同一画面中的固定圆可供定义部分讲解复用，配合周长与直径比值公式，再通过增加多边形边数解释计算过程`,
  },
  circle_and_arc: {
    parts: ["whole", "circle", "arc", "radius", "primary_control"],
    number_inputs: ["angle", "radius"],
    number_input_policies: [{ kind: "angle" }, { kind: "positive" }],
    parameter_names: ["title", "radius", "angle"],
    model_parameter_names: ["title", "radius", "angle"],
    required_model_schema_parameters: [],
    semantic_parameters: ["radius", "angle"],
    output_kinds: ["geometry"],
    student_controls: ["slider", "geometry_point"],
    required_features: ["circle", "arc"],
    model_guidance: "圆、圆心角、半径和圆弧；两个数值依次控制角度和半径；不支持用边数冒充角度或用圆弧冒充正多边形。适合需要观察圆心角、圆弧或弧长关系的讲解；若只需要展示整圆、解释圆周长与直径的比值，不应仅因涉及‘圆’就选择本能力；本能力绘制圆、圆弧与半径，不会展示周长与直径的比值",
  },
  cube_with_section: {
    parts: ["whole", "solid", "vertex", "edge", "face", "section", "primary_control"],
    number_inputs: ["section_height"],
    number_input_policies: [{ kind: "bounded", min: -1, max: 1 }],
    parameter_names: ["title"],
    model_parameter_names: ["title"],
    required_model_schema_parameters: [],
    semantic_parameters: [],
    initial_camera: SCENE_FIRST_CAMERA,
    output_kinds: ["scene3d"],
    student_controls: ["slider", "scene3d_view"],
    required_features: ["solid_3d", "section_plane"],
    model_guidance: "可旋转正方体、顶点、棱、面和可变水平截面",
  },
  function_surface_with_section: {
    parts: ["whole", "surface", "section", "intersection", "primary_control"],
    number_inputs: ["section_position"],
    number_input_policies: [{ kind: "surface_section" }],
    parameter_names: ["title", "expression", "samples", "section_axis", "section_value", "x_min", "x_max", "y_min", "y_max"],
    model_parameter_names: ["title", "expression", "section_axis", "section_value"],
    required_model_schema_parameters: ["expression", "section_axis"],
    semantic_parameters: ["expression", "section_axis"],
    initial_camera: SCENE_FIRST_CAMERA,
    output_kinds: ["scene3d"],
    student_controls: ["slider", "scene3d_view"],
    required_features: ["function_surface_3d", "section_plane"],
    model_guidance: "可旋转三维函数曲面、可变截面和真实交线",
  },
  implicit_surface_with_section: {
    parts: ["whole", "surface", "section", "intersection", "primary_control"],
    number_inputs: ["section_position"],
    number_input_policies: [{ kind: "surface_section" }],
    parameter_names: ["title", "expression", "level", "section_axis"],
    model_parameter_names: ["title", "expression", "level", "section_axis"],
    required_model_schema_parameters: ["expression", "section_axis"],
    semantic_parameters: ["expression", "level", "section_axis"],
    initial_camera: SCENE_FIRST_CAMERA,
    output_kinds: ["scene3d"],
    student_controls: ["slider", "scene3d_view"],
    required_features: ["implicit_surface_3d", "section_plane"],
    model_guidance: "三变量隐式曲面 F(x,y,z)=c，以及垂直于 x、y 或 z 轴的可变截面和真实交线",
  },
  coordinate_circle: {
    parts: ["whole", "circle", "center", "radius", "primary_control"],
    number_inputs: ["radius"],
    number_input_policies: [{ kind: "positive" }],
    parameter_names: ["title", "radius", "radius_expression", "center_x", "center_y"],
    model_parameter_names: ["title", "radius", "radius_expression", "center_x", "center_y"],
    required_model_schema_parameters: [],
    semantic_parameters: ["radius", "radius_expression", "center_x", "center_y"],
    output_kinds: ["geometry"],
    student_controls: ["slider"],
    required_features: ["coordinate_circle"],
    model_guidance: "坐标系中的圆；共享数值可通过 radius_expression（例如 sqrt(n1)）驱动半径",
  },
  // Decision 0019 (amended by 0020): the model writes each solid's shape and the sizes the question states,
  // which measures to show and whether a cut or a net is wanted; the program computes the measures, builds
  // the slider and its range, and places a second solid beside the first. A trial until its speed gate.
  solid_3d: {
    parts: ["whole", "solid", "beside", "section", "primary_control"],
    number_inputs: [],
    number_input_policies: [],
    parameter_names: ["title", "solids", "join", "show", "interaction"],
    model_parameter_names: ["title", "solids", "join", "show", "interaction"],
    // show is required so the model decides it every time (probe 2: asked-for surface areas left out).
    required_model_schema_parameters: ["solids", "show"],
    semantic_parameters: ["solids", "join", "show", "interaction"],
    initial_camera: SCENE_FIRST_CAMERA,
    output_kinds: ["scene3d"],
    student_controls: ["slider", "scene3d_view"],
    // Its own feature, so the model can ask for it by name; with section_plane, a cut through any of its
    // shapes routes here, while solid_3d with section_plane still means the teaching cube.
    required_features: ["solids", "section_plane"],
    model_guidance: "立体都选solids（含截面展开），尺寸固定不建数；2个并排，join叠放或拼L；问到的体积/表面积/面棱顶点都写show，无盖不写表面积",
  },
  // Decision 0021 (amended): the model writes the fractions as values and what the card shows; the program
  // draws the parts, decides the wholes, the grid and the marked share. A trial until its probe and gate.
  fraction_model: {
    parts: ["whole", "a", "b"],
    number_inputs: [],
    number_input_policies: [],
    parameter_names: ["title", "fractions", "fraction_shape", "fraction_view", "split_each_part"],
    model_parameter_names: ["title", "fractions", "fraction_shape", "fraction_view", "split_each_part"],
    required_model_schema_parameters: ["fractions", "fraction_view"],
    semantic_parameters: ["fractions", "fraction_shape", "fraction_view", "split_each_part"],
    output_kinds: ["fraction_model"],
    student_controls: [],
    required_features: ["fraction_parts"],
    // The program may draw the card's next step as a revision (0021 amendment 2: a fraction, then its cut).
    revised_by_program: true,
    model_guidance: "分数等分图：fractions写分子分母的值；view：one、compare两个、equivalent等值、split把每份再分split_each_part份求每份、share把a个整体平分给b份写a/b；shape：bar/circle/grid（百分之几用grid）；不用于不等分、一组物体的几分之几、比；大于1写一个假分数",
  },
  // OLL decision 0023 (a trial), rebuilt 2026-11-23: the trading mat on lesson numbers.
  base_ten_trade: {
    parts: ["whole", "ones", "tens", "hundreds"],
    // The pile is lesson numbers, as every earlier component's values are (owner, 2026-11-23): the model
    // declares them in the outline, moves them in its own moments and writes the practice.
    number_inputs: ["loose_ones", "tens", "hundreds"],
    // What each number is to the card (design note "second example and copies", 2026-11-27): every count changes by
    // trades, so another picture never shows one.
    number_roles: ["demonstration", "demonstration", "demonstration"],
    number_input_policies: [{ kind: "unbounded" }, { kind: "unbounded" }, { kind: "unbounded" }],
    parameter_names: [],
    model_parameter_names: [],
    required_model_schema_parameters: [],
    semantic_parameters: [],
    output_kinds: ["base_ten_trade"],
    // No control: the learner works the mat by its own taps (OLL 0023 amendment 5; owner, 2026-11-24: the
    // model never names a control).
    student_controls: [],
    required_features: ["trade_ten_for_one"],
    model_guidance: "方块换一换：十个一换一个十，十个十换一个百。数值依次是散的一、十的个数，题目有百或一共满100时再加百的个数（没有百写0），照题目写。一共满100时画板有百位：十满十也要换成一个百，通常讲到每一位都不到十为止。讲到交换的那一刻把“一”的数值动画到换完的个数（一次少整十，如26到6），十自己跟着多；换百就把“十”动画到换完的个数（如11到1），百自己跟着多。方块的总数永远不变，只能交换：把一堆变成另一个数（如508加3个十变成538）不能在方块上练，用填数题问。课后练习时方块回到课程开头那一堆，孩子自己换；那一堆已经是目标时，从课程结束时那一堆开始，所以“换回”开头的个数也可以。练习写在 number_activities（不是 card_activities），目标是交换路上“一”或“十”的某个个数（摆面画好以后，visuals_for_section 给出 loose_ones_as_traded、tens_as_traded），goal 说成“换成几个”；方块上的练习要练本课 goals 里的交换。提示讲数学（如十个一换一个十），不讲怎么操作。填数题另出新题时用文字说一堆新的方块，题目只写回答要用的话，不加和这道题无关的事实。说方块只用数位的名字：一、十、百（如“10个十换成1个百”），不另起名字（如“十条”“百板”）",
  },
  // OLL decision 0025 (offered by default since 2026-11-26, owner): the place-value chart on lesson numbers, on the trading mat's
  // pattern. The model writes the question's number and a different practice number, what the card gives, the
  // demonstration as targets on the number (the value on the chart: built up from 0, or what is still on it as it is pulled apart) and the practice;
  // the program writes every number text on the card, plays the steps and makes the learner's task.
  place_value_chart: {
    parts: ["whole"],
    number_inputs: ["number", "practice"],
    // The number is what the demonstration moves (the value on the chart); the practice is the learner's.
    number_roles: ["demonstration", "practice"],
    number_input_policies: [{ kind: "unbounded" }, { kind: "unbounded" }],
    parameter_names: ["given"],
    model_parameter_names: ["given"],
    required_model_schema_parameters: ["given"],
    semantic_parameters: ["given"],
    output_kinds: ["place_value_chart"],
    // The chart starts on one lesson number at least (the question's; the practice number is optional): an outline
    // that declares none loses it at once, as no section can add one (35P-04 objective run, PF-17).
    min_lesson_numbers: 1,
    // Two lesson variables a column: when a lesson holds too many, the chart is the picture that goes.
    binds_many_variables: true,
    // No control: the learner works the chart by its own taps (+, a disk, take out); the model never names one.
    student_controls: [],
    required_features: ["place_value_parts"],
    model_guidance: `${PLACE_VALUE_CHART_GUIDANCE_HEAD}${PLACE_VALUE_CHART_GUIDANCE_TAIL}`,
    // Beside the times-ten card (OLL 0028), the chart does not take counting the same amount in another unit (PF-01:
    // "how many tens in one thousand" fell back to an empty chart). In a lesson not offered that card its text is unchanged.
    model_guidance_with: { place_value_times_ten: `${PLACE_VALUE_CHART_GUIDANCE_HEAD}、同一个数换一个单位来数（一万里有几个百；3个十分之一=?个千分之一）${PLACE_VALUE_CHART_GUIDANCE_TAIL}` },
  },
  // OLL decision 0026 (adopted 2026-11-29): adding and subtracting on the place-value chart, drawn as the written column
  // method, each carry or borrow a trade. The model states the question (the operation and the two numbers, in the
  // question's order); the demonstration is targets on the card's own "columns finished, counting from the right", and
  // the card plays each column by its own rules; the program makes the learner's task on the practice the model writes
  // on the card and asks for the answer.
  place_value_trade: {
    parts: ["whole"],
    // The card takes no lesson numbers (owner, 2026-11-28: the component defines its data; the program never infers the
    // question from where a number stands; trade-explicit-design.md). The model states the question in its parameters
    // (`place_value_trade_question`), moves the card's own columns finished by a target on the card
    // (`place_value_trade_moves`) and, when it wants one, writes the after-class practice on the card
    // (`place_value_trade_practice`). Nothing on the card is a lesson number, so no animation can move what stays as written.
    number_inputs: [],
    number_input_policies: [],
    numbers_in_parameters: true,
    // The outline may plan a second card of the kind in a later section, on its own question and operation (design note
    // "second example and copies"; lead, 2026-11-28): it states its own question as the first does.
    second_card: true,
    // Its demonstration: a target on the card's own columns finished, by course visual (a moment's
    // `place_value_trade_moves`), never a lesson number; `start_over` starts it again (the replay). Its practice:
    // another pair of the card's own operation and columns (a section's `place_value_trade_practice`), on the lesson's
    // first card, its numbers sent as every number is (mantissa and scale; lead, 2026-11-28: the decimals stay). Each
    // is offered only with the recipe.
    card_moves: { collection: "place_value_trade_moves", target: "columns_finished", targets: PLACE_VALUE_TRADE_TARGETS, restart: "start_over" },
    card_practice: { collection: "place_value_trade_practice", properties: {
      first_number: { type: "number" },
      second_number: { type: "number" },
    } },
    card_name: "place-value trade card",
    parameter_names: ["place_value_trade_question"],
    model_parameter_names: ["place_value_trade_question"],
    required_model_schema_parameters: ["place_value_trade_question"],
    semantic_parameters: ["place_value_trade_question"],
    output_kinds: ["place_value_trade"],
    // Up to nine lesson variables (two numbers, columns finished, a status per column): when a lesson holds too
    // many, the card is the picture that goes.
    binds_many_variables: true,
    // No control: the learner works the card by its own taps; the model never names one, and the card's own
    // fixed text says how it is used.
    student_controls: [],
    required_features: ["column_add_subtract_trades"],
    model_guidance: "数位表加减（竖式，进位、退位就是交换）：多位数加减（到十万位）和小数加减（到百分位），至少有一位要进位或退位，最多六列（从两个数最低的一位到两个数和得数最高的一位）。不用于摆数、拆数、比较、凑整、乘法，也不用于低年级的凑十（用方块）。这张卡片不用 outline 的 numbers：大纲不为它写数，它也没有可以动画的数。卡片的 parameters 里写 place_value_trade_question，三项都写：operation（add 或 subtract）、first_number、second_number，两个数照题目的顺序写实际大小（3486 + 2739：add、3486、2739；5 − 1.36：subtract、5、1.36），最多两位小数。卡片画得出的题：两个数从 0 到 999999.99，最多两位小数，至少一列要进位或退位，减法第一个数不小于第二个数，最多六列。演示只动卡片自己的“做完了几列”：在 moment 的 place_value_trade_moves 写这张卡片（course_visual）和目标 columns_finished——next_column 从右边再做完一列（程序按规则合起来、满十换一、不够拆一），all_columns 一直做到得数，start_over 从头再演示一遍；程序一列一列演，讲到哪一列就在那个 moment 写；演示做完每一列，一直到得数。要在后面的节再讲另一个例子，outline 在那一节再规划一张数位表加减卡片（一课最多两张）；那一节在第二张卡片的 place_value_trade_question 写另一个例子（不是题目的，也不是练习的），第二张卡片只演示；另一个例子画在第二张卡片上，不用练习的数，练习仍在第一张上。练习的数是孩子课后自己做的：课上可以说“课后试试……”，但不讲它怎么做、不写出它的算式、不说它的答案，outline 也不为它安排一节。练习：要留练习时写一道 place_value_trade_practice（这张卡片的练习只写在这里），写第一张卡片（course_visual）、练习的 first_number 和 second_number（另一对，不是题目的；运算和卡片一样，也要进位或退位；列和题目的一样：同样多的整数位和小数位，题目的得数多出一位时练习的也多出一位）；goal 只请孩子课后在卡片上做练习的数（如“课后在表上算一算 4658 + 1573”），孩子在表上做完练习的一对，程序再自己问得数，不另出问这一对得数的填数题；goal 和提示不写练习的得数；success_message 是孩子写完最后一行得数以后看到的话，可以说出得数。表上的数、圆片和操作说明都由卡片自己写；说数位用名字（个位、十分位、hundreds），不说怎么点卡片",
  },
  // OLL decision 0027 (adopted 2026-11-29): making ten to add on two ten frames (8 + 6 = 8 + 2 + 4 = 10 + 4). The model states the
  // question's pair; the card fills the bigger number's frame with the smaller number's counters one at a time, as far
  // as a target on the card takes it (owner, 2026-11-27: the demonstration reaches ten; no check enforces it, OLL 0027
  // §9). The program makes the learner's task on the practice pair, when the model writes one, and the row of four
  // blanks after it.
  make_ten: {
    parts: ["whole"],
    // The card takes no lesson numbers (owner, 2026-11-28: the component defines its data; the program never infers the
    // question from where a number stands). The model states the question in its parameters (`make_ten_question`),
    // moves the card's own count in the bigger frame by a target on the card (`make_ten_moves`) and, when it wants one,
    // writes the after-class practice on the card (`make_ten_practice`). Nothing on the card is a lesson number, so no
    // animation can move what stays as written.
    number_inputs: [],
    number_input_policies: [],
    numbers_in_parameters: true,
    // The outline may plan a second card of the kind in a later section, on its own question (design note "second
    // example and copies"): it states its own question as the first does.
    second_card: true,
    // Its demonstration: a target on the card's own count in the bigger frame, by course visual (a moment's
    // `make_ten_moves`), never a lesson number; `start_over` starts it again (the replay; lead, 2026-11-28). Its practice:
    // another pair the card takes (a section's `make_ten_practice`), on the lesson's first card; the plan checks each
    // field's kind from its property here, the card what it means. Each is offered only with the recipe.
    card_moves: { collection: "make_ten_moves", target: "bigger_frame", targets: MAKE_TEN_TARGETS, restart: "start_over" },
    card_practice: { collection: "make_ten_practice", properties: {
      first_addend: { enum: MAKE_TEN_ADDENDS },
      second_addend: { enum: MAKE_TEN_ADDENDS },
    } },
    card_name: "make-ten card",
    parameter_names: ["make_ten_question"],
    model_parameter_names: ["make_ten_question"],
    required_model_schema_parameters: ["make_ten_question"],
    semantic_parameters: ["make_ten_question"],
    output_kinds: ["make_ten"],
    // Four lesson variables (the pair, the two counts): when a lesson holds too many, the card is the picture that goes.
    binds_many_variables: true,
    // No control: the learner works the card by its own taps; the model never names one, and the card's own
    // fixed text says how it is used.
    student_controls: [],
    required_features: ["make_ten_to_add"],
    model_guidance: "凑十（两个十格框）：两个一位数相加、和大于10（如8+6），小数分出一部分把大数补成十。也用于问“应该拆哪个数”“怎样拆算得快”：卡片画快的拆法（拆小数补大数，如4+9拆4补9），慢的拆法只用话说，不画。不用于和正好是10、接着数、破十减、两位数加一位数、三个数相加。这道加法的画面是这张卡片；后面的节可以再用数轴把同一道加法走一遍，数轴不代替这张卡片。这张卡片不用 outline 的 numbers：大纲不为它写数，它也没有可以动画的数。卡片的 parameters 里写 make_ten_question，两项都写：first_addend、second_addend，照题目写的顺序写（3+8：3、8；问拆哪个数也照题目写这两个数，卡片总是拆小数补大数）。卡片画得出的题：两个数都是 1 到 9，和大于 10。演示只动卡片自己的“大数那一框里有几个”：在 moment 的 make_ten_moves 写这张卡片（course_visual）和目标 bigger_frame——next_counter 再移过去一个，ten_made 一直移到大数那一框满十，start_over 从头再演示一遍；程序一个一个地移圆片，讲到哪一步就在那个 moment 写。要在后面的节再讲另一个例子，outline 在那一节再规划一张凑十卡片（一课最多两张）；那一节在第二张卡片的 make_ten_question 写另一个例子（另一对，不是题目的，也不是练习的，换顺序也不算），第二张卡片只演示；另一个例子画在第二张卡片上，不用练习的数，练习仍在第一张上。练习的数是孩子课后自己做的：课上可以说“课后试试……”，但不讲它怎么做、不写出它的算式、不说它的答案，outline 也不为它安排一节。练习：要留练习时写一道 make_ten_practice（这张卡片的练习只写在这里），写第一张卡片（course_visual）、练习的 first_addend 和 second_addend（另一对，也是一位数、和大于10，不是题目的，换顺序也不算）；goal 只请孩子课后在卡片上做练习的数（如“课后用卡片凑十算 7 + 5”），孩子自己补满十，程序再出一行空（8+6=8+__+__=10+__=__）；goal 和提示不写练习的和；success_message 是孩子写完最后一行以后看到的话，可以说出和。不说怎么点卡片",
  },
  // OLL decision 0028 (adopted 2026-11-29): the same amount counted in another unit on the place-value chart, a count (3 tenths =
  // ? thousandths) or a times pair (700 is ? times 70). The model writes the amount, the unit asked and a practice of
  // the same kind; the program supplies the start unit, "counted in" (a breaking question's and a times pair's start is
  // the amount's own place, whatever the outline writes; a put-together question writes the unit it names), and the
  // demonstration animates it along the problem's path to the unit asked while the card moves one row at a time. The
  // program makes the learner's task on the practice and the card's answer row after it.
  place_value_times_ten: {
    parts: ["whole"],
    // The card takes no lesson numbers (owner, 2026-11-28: the component defines its data; the program never infers the
    // question from where a number stands). The model states the question in its parameters (`times_ten_question`),
    // moves the card's own "counted in" by a target on the card (`times_ten_moves`) and, when it wants one, writes the
    // after-class practice on the card (`times_ten_practice`). Nothing on the card is a lesson number, so no animation
    // can move what stays as written.
    number_inputs: [],
    number_input_policies: [],
    numbers_in_parameters: true,
    // The outline may plan a second card of the kind in a later section, on its own question (design note "second
    // example and copies"): it states its own question as the first does.
    second_card: true,
    // Its demonstration: a target on the card's own counted in, by course visual (a moment's `times_ten_moves`), never
    // a lesson number; `start_unit` starts it again (the replay). Its practice: the amount and unit of another question
    // of the card's own kind (a section's `times_ten_practice`), on the lesson's first card; the plan checks each field's
    // kind from its property here, the card what it means. Each is offered only with the recipe.
    card_moves: { collection: "times_ten_moves", target: "counted_in", targets: TIMES_TEN_TARGETS, restart: "start_unit" },
    card_practice: { collection: "times_ten_practice", properties: {
      amount: { type: "integer", minimum: 1 },
      unit: { enum: TIMES_TEN_PLACES },
    } },
    card_name: "times-ten card",
    parameter_names: ["times_ten_question"],
    model_parameter_names: ["times_ten_question"],
    required_model_schema_parameters: ["times_ten_question"],
    semantic_parameters: ["times_ten_question"],
    output_kinds: ["place_value_times_ten"],
    // Up to five lesson variables (the amount, the target, counted in, one or two row sets): when a lesson holds too
    // many, the card is the picture that goes.
    binds_many_variables: true,
    // No control: the learner works the card by its own taps; the model never names one, and the card's own fixed
    // text says how it is used.
    student_controls: [],
    required_features: ["count_in_another_unit"],
    model_guidance: "换一个单位来数（数位表：往右一位一个拆成十个，往左一位十个合成一个）：数单位（3个十分之一=?个千分之一；8个万=?个千；一万里有几个百；90个一=?个十）或倍数（900是90的几倍；0.9是9的十分之一；600÷60；4÷0.4）。这些题用这张卡，不用 trade_ten_for_one（它只把十个合成一个）。不用于一个数字表示多少、比较、加减、乘除以10或100、别的除以小数。这张卡片不用 outline 的 numbers：大纲不为它写数，它也没有可以动画的数。卡片的 parameters 里写 times_ten_question，四项都写：kind、amount、unit、asked_unit，单位写位的名字（millions、hundred_thousands、ten_thousands、thousands、hundreds、tens、ones、tenths、hundredths、thousandths）。数单位 kind 写 count：amount 个 unit 是几个 asked_unit，照题目说的写（3个十分之一=?个千分之一：3、tenths、thousandths；90个一=?个十：90、ones、tens；900个千分之一=?个十分之一：900、thousandths、tenths；一万里有几个百：1、ten_thousands、hundreds）。倍数 kind 写 times：amount 个 unit 是 amount 个 asked_unit 的几倍，倍数题比的是相邻的两位（900是90的几倍：9、hundreds、tens；0.9是9的十分之一：9、ones、tenths）；一个数除以它的数字往左或往右移一位的数也是倍数题，这道除法 kind 写 times，不写 count（600÷60：6、hundreds、tens；4÷0.4：4、ones、tenths）。卡片画得出的题：要数的量是一位上一个数字，两个单位最多隔两位，拆开时最多拆 9 个，合起来时合成 1 到 9 个。演示只动卡片自己的“现在用什么单位在数”：在 moment 的 times_ten_moves 写这张卡片（course_visual）和目标 counted_in——next_unit 到下一个单位，unit_asked 一直到问的单位，start_unit 从头再演示一遍；程序一行一行演，讲到哪一步就在那个 moment 写。要在后面的节讲下一步或另一个例子，outline 在那一节再规划一张这种卡片（一课最多两张）；那一节在第二张卡片的 times_ten_question 写下一步或另一个例子（不写第一张卡片的问题，那是重复；也不写练习的），如第一张先数 6个百=?个十，第二张再讲 600是60的几倍；第二张卡片只演示，不用练习的数，练习仍在第一张上。练习的数是孩子课后自己做的：课上可以说“课后试试……”，但不讲它怎么做、不写出它的算式、不说它的答案，outline 也不为它安排一节。练习：要留练习时写一道 times_ten_practice（这张卡片的练习只写在这里），写第一张卡片（course_visual）、练习的 amount 和 unit（问法、方向、隔几位都和卡片一样，问的单位由程序算：卡片是 3个十分之一=?个千分之一，练习写 5、ones 就是 5个一=?个百分之一）；goal 只请孩子课后在卡片上做练习的量（如“课后在表上数一数 5 个一是几个百分之一”），程序再出答案那一行；goal 和提示不写练习的答案；success_message 是孩子写完最后一行答案以后看到的话，可以说出答案。不说怎么点卡片",
  },
  // OLL decision 0029 (adopted 2026-11-29): comparing two numbers by place, from the largest place down: two rows of one chart,
  // lined up by place; the learner judges each place from the left ("Same" or "Different", the card's own buttons),
  // then chooses >, = or <. The model states the question's pair as written (0.70 keeps its zero); the demonstration
  // moves the card's own "compared" by a target on it (the card judges one place at a time and then chooses the sign;
  // owner, 2026-11-27: the guidance asks for the sign, no check enforces it); the practice, when there is one, is
  // another pair the model writes on the card, and the program makes the learner's task on it.
  place_value_compare: {
    parts: ["whole"],
    // The card takes no lesson numbers (owner, 2026-11-28: the component defines its data; the program never infers the
    // question from where a number stands). The model states the question in its parameters
    // (`place_value_compare_question`), moves the card's own "compared" by a target on the card
    // (`place_value_compare_moves`) and, when it wants one, writes the after-class practice on the card
    // (`place_value_compare_practice`). No target carries a value, so a demonstration cannot stop on a value the model
    // wrote (review 3).
    number_inputs: [],
    number_input_policies: [],
    numbers_in_parameters: true,
    // A lesson has one compare card: a later one planned in the outline goes there, recorded (lead, 2026-11-28).
    one_card_per_lesson: true,
    // Its demonstration: a target on the card's own compared, by course visual (a moment's `place_value_compare_moves`);
    // `start_over` starts it again (the replay). Its practice: another pair as written (a section's
    // `place_value_compare_practice`), on the lesson's card. Each is offered only with the recipe.
    card_moves: { collection: "place_value_compare_moves", target: "compared", targets: COMPARE_TARGETS, restart: "start_over" },
    card_practice: { collection: "place_value_compare_practice", properties: {
      first: { type: "string", maxLength: COMPARE_NUMERAL_LENGTH },
      second: { type: "string", maxLength: COMPARE_NUMERAL_LENGTH },
    } },
    card_name: "compare card",
    parameter_names: ["place_value_compare_question"],
    model_parameter_names: ["place_value_compare_question"],
    required_model_schema_parameters: ["place_value_compare_question"],
    semantic_parameters: ["place_value_compare_question"],
    output_kinds: ["place_value_compare"],
    // Seven lesson variables (the pair, their written decimals, compared, the learner's two), in every lesson: a practice
    // may come in a later section, so the card binds them all over its whole range. When a lesson holds too many, the
    // card is the picture that goes.
    binds_many_variables: true,
    // No control: the learner works the card by its own taps; the model never names one, and the card's own fixed
    // text says how it is used.
    student_controls: [],
    required_features: ["compare_by_place"],
    model_guidance: "按数位比大小（数位表上两个数各占一行，按数位对齐，从最高位一位一位比，第一个不一样的数位决定，后面的数位不影响）：多位数比较（到百万位）和小数比较（到千分位），问哪个大、为什么、怎么比、相等吗（0.7和0.70）。不用于数轴上的位置、凑整、加减、展开式、分数比较、二年级用方块比。这张卡片不用 outline 的 numbers：大纲不为它写数，它也没有可以动画的数。一课只用一张这种卡片。卡片的 parameters 里写 place_value_compare_question，两项都写：first、second 是题目的两个数，按题目的顺序，照题目的写法写成文字（\"3519\"、\"0.62\"），小数末尾写出来的0要保留，没写的不补（0.50 写 \"0.50\"，0.5 写 \"0.5\"）。卡片画得出的题：每个数在 0 到 9999999.999 之间、最多三位小数；两个数从最高位到写出的最低位最多七位（1000000和999999；3456.789和3456.798）；两个数的写法不完全一样（0.5和0.50可以）。演示只动卡片自己的“从左边起比了几位”：在 moment 的 place_value_compare_moves 写这张卡片（course_visual）和目标 compared——next_place 再比一位（决定大小的那一位比完后，还要再走一步才选好符号），to_sign 一位一位比到决定大小的那一位、再选好符号，start_over 从头再演示一遍；程序一位一位地演，讲到哪一步就在那个 moment 写。演示最后要选好符号：一位一位讲就每个 moment 写 next_place，讲到结论时写 to_sign（不用自己数有几位）；目标只给程序用，话里不说。练习的数是孩子课后自己做的：课上可以说“课后试试……”，但不讲它怎么做、不写出它的算式、不说它的答案，outline 也不为它安排一节。练习：要留练习时写一道 place_value_compare_practice（这张卡片的练习只写在这里），写这张卡片（course_visual）、练习的 first 和 second（另一对，照写法写成文字；不是题目的，换顺序也不算，也不是同样的值换个写法）；goal 只请孩子课后在卡片上做练习的数（如“课后在卡片上比一比 0.3 和 0.30”），孩子自己从左边起一位一位比，再选符号；goal 和提示不写练习的答案（不写哪个大，不写 >、<、=）；success_message 是孩子选好符号以后看到的话，可以说出哪个大。说数位用名字（十位、十分位、tens），不说怎么点卡片",
  },
  rectangle_unit_square_array: {
    parts: ["whole", "unit_square", "row", "column", "interior", "boundary", "primary_control", "secondary_control"],
    number_inputs: ["columns_or_length", "rows_or_width"],
    // Both numbers are required: the builder draws no rectangle without its columns and rows.
    number_input_policies: [{ kind: "positive_integer", ...UNIT_SQUARES_PER_SIDE, required: true }, { kind: "positive_integer", ...UNIT_SQUARES_PER_SIDE, required: true }],
    parameter_names: ["title"],
    model_parameter_names: ["title"],
    required_model_schema_parameters: [],
    semantic_parameters: [],
    output_kinds: ["geometry"],
    student_controls: ["slider"],
    required_features: ["unit_square_array", "row_column_count", "area_boundary_comparison"],
    model_guidance: "单位正方形按行列铺满长方形；两个整数依次控制每行方格数（长）和行数（宽），用于面积、周长与平方单位教学",
  },
  geometric_rearrangement: {
    parts: ["whole", "target_shape", "outer_square", "piece_1", "piece_2", "piece_3", "piece_4", "central_area", "leg_a", "leg_b", "hypotenuse", "primary_control"],
    number_inputs: ["progress"],
    number_input_policies: [{ kind: "normalized_progress" }],
    parameter_names: ["title", "construction", "leg_a", "leg_b"],
    model_parameter_names: ["title", "construction", "leg_a", "leg_b"],
    required_model_schema_parameters: ["construction"],
    parameter_options: {
      construction: ["right_triangle_square", "square_area_identity", "triangle_to_rectangle"],
    },
    semantic_parameters: ["construction", "leg_a", "leg_b"],
    output_kinds: ["geometry"],
    student_controls: ["slider"],
    required_features: ["polygon_pieces", "rigid_rearrangement", "area_relation"],
    model_guidance: REARRANGEMENT_MODEL_GUIDANCE,
  },
  circle_area_rearrangement: {
    parts: ["whole", "primary_control"],
    number_inputs: ["progress"],
    number_input_policies: [{kind:"normalized_progress"}],
    parameter_names: ["title", "radius"],
    model_parameter_names: ["title", "radius"],
    required_model_schema_parameters: [],
    semantic_parameters: ["radius"],
    output_kinds: ["geometry"],
    student_controls: ["slider"],
    required_features: ["circle_area_rearrangement"],
    model_guidance: "圆面积：扇形等积重排，底趋近πr、高趋近r",
  },
  number_line: {
    parts: ["whole", "start", "end", "move", "primary_control"],
    number_inputs: ["start", "change"],
    number_input_policies: [{ kind: "unbounded" }, { kind: "unbounded" }],
    // The model gives only the numbers, at their actual size; the program decides the parts per
    // unit and the hops. (A `denominator` parameter made the model write numerators: 3 for 3/4.)
    // label_style is how the question writes its numbers (0.8 or 8/10), which only the model sees;
    // it changes the labels, never the values.
    parameter_names: ["title", "label_style"],
    model_parameter_names: ["title", "label_style"],
    required_model_schema_parameters: [],
    semantic_parameters: [],
    output_kinds: ["number_line"],
    student_controls: ["slider"],
    required_features: ["number_line"],
    model_guidance: "数轴加减：a + b 起点 a、移动 b，终点由程序算；数值写实际大小（3/4 写 0.75）；问位置时起点 0；按分数数数时移动写一步（0.25）；题目写小数时 label_style 用 decimal",
  },
  // Decision 0016: comparing two numbers. Each is a point; the ticks hold both (their common
  // denominator, up to 24 parts per unit). The shared rules (actual size, label_style) are on the
  // number line's card; this card adds one line.
  number_line_compare: {
    parts: ["whole", "first", "second", "primary_control"],
    number_inputs: ["first", "second"],
    number_input_policies: [{ kind: "unbounded" }, { kind: "unbounded" }],
    parameter_names: ["title", "label_style"],
    model_parameter_names: ["title", "label_style"],
    required_model_schema_parameters: [],
    semantic_parameters: [],
    output_kinds: ["number_line"],
    student_controls: ["slider"],
    required_features: ["number_line", "number_comparison"],
    model_guidance: "数轴比较两个数：两个数值各画一点（2/3 和 3/5 也能画）",
    // Beside the compare card (OLL 0029), the number line does not take "which is greater and why, by place": the card
    // compares place by place. In a lesson not offered that card its text is unchanged.
    model_guidance_with: { place_value_compare: "数轴比较两个数：两个数值各画一点（2/3 和 3/5 也能画）；按数位比大小（哪个大、为什么、从最高位比、0.7和0.70相等吗）不用数轴" },
  },
  // Decision 0016: a solution set. The model names the relation and gives the boundaries (solved first);
  // the program draws open or filled ends and the rays or interval.
  number_line_solution: {
    parts: ["whole", "set", "set2", "primary_control"],
    number_inputs: ["a", "b"],
    number_input_policies: [{ kind: "unbounded" }, { kind: "unbounded" }],
    parameter_names: ["title", "label_style", "relation"],
    model_parameter_names: ["title", "label_style", "relation"],
    required_model_schema_parameters: ["relation"],
    semantic_parameters: ["relation"],
    output_kinds: ["number_line"],
    student_controls: ["slider"],
    required_features: ["number_line", "solution_set"],
    model_guidance: "数轴画不等式解集：先解出边界；relation 写解集形式，数值依次是 a、b（|x−3|<2 写 a<x<b，a=1，b=5）",
  },
  // Decision 0016: rounding. The model gives the number and the place; the program draws the two
  // neighbours, the halfway point and the jump to the result.
  number_line_rounding: {
    parts: ["whole", "number", "lower", "upper", "middle", "move", "primary_control"],
    number_inputs: ["number"],
    number_input_policies: [{ kind: "unbounded" }],
    parameter_names: ["title", "place"],
    model_parameter_names: ["title", "place"],
    required_model_schema_parameters: ["place"],
    semantic_parameters: ["place"],
    output_kinds: ["number_line"],
    student_controls: ["slider"],
    required_features: ["number_line", "rounding"],
    model_guidance: "数轴四舍五入：数值是要取整的数，place 写哪一位；两侧的数和结果由程序算",
  },
  // Decision 0017: two or three moves, each its own jump (make ten, tens then ones, up then down). The model
  // gives the start and each move; the program computes where each lands and the end. Its card states the
  // split from the one-move card itself, so the one-move card is unchanged.
  number_line_steps: {
    parts: ["whole", "start", "end", "move", "move2", "move3", "primary_control"],
    number_inputs: ["start", "change_1", "change_2", "change_3"],
    number_input_policies: [{ kind: "unbounded" }, { kind: "unbounded" }, { kind: "unbounded" }, { kind: "unbounded" }],
    parameter_names: ["title", "label_style"],
    model_parameter_names: ["title", "label_style"],
    required_model_schema_parameters: [],
    semantic_parameters: [],
    output_kinds: ["number_line"],
    student_controls: ["slider"],
    required_features: ["number_line", "number_steps"],
    model_guidance: "数轴分步：两到三步的加减（数轴加减是一步），如凑十、先整十再个位、上下移动；数值依次是起点和各步移动量（两步写两个），落点和终点由程序算；往回走的一步不讲一格一格",
    // Beside the make-ten card (OLL 0027) the line does not claim making ten with two one-digit numbers (MT-07: "4 + 9,
    // which number should I split?" drew the line in 2 of 2 runs). In a lesson not offered that card its text is unchanged.
    model_guidance_with: { make_ten: "数轴分步：两到三步的加减（数轴加减是一步），如先整十再个位、上下移动、两位数加一位数先凑整十（38+5）；两个一位数相加的凑十（4+9、8+6，也包括问拆哪个数），题目的画面是凑十卡片，数轴分步只在卡片之后的节里作第二种看法，数值写程序在 numbers 里给出的三个数：数轴的起点（大数）、补成十的一步、剩下的一步（8+5：8，+2，+3），这三个数只有程序动，这条数轴不留课后练习（要留练习时在凑十卡片上）；数值依次是起点和各步移动量（两步写两个），落点和终点由程序算；往回走的一步不讲一格一格" },
  },
  // The figure (OLL decision 0030; Learn docs/INSTRUMENT_PLAN.md phase 1): points, segments, rays, lines, polygons,
  // circles, arcs and angle marks from typed values, on a numbered plane, a plain grid or a plain page. The model writes
  // the figure; every length and angle shown is computed by the player, and a figure is never revised. Its lesson numbers
  // are read from its formulas (figure.ts). Adopted 2026-12-03, after five paid runs and the owner's reviews.
  figure: {
    parts: ["whole"],
    number_inputs: ["figure_number_1", "figure_number_2", "figure_number_3", "figure_number_4"],
    number_input_policies: [{ kind: "unbounded" }, { kind: "unbounded" }, { kind: "unbounded" }, { kind: "unbounded" }],
    parameter_names: ["title", "figure"],
    model_parameter_names: ["title", "figure"],
    required_model_schema_parameters: ["figure"],
    semantic_parameters: ["figure"],
    output_kinds: ["geometry"],
    numbers_in_parameters: true,
    // A plain figure's frame is fitted to every place its sliders can take its points, so the ranges stay as shown.
    ranges_fixed_once_shown: true,
    student_controls: ["slider", "geometry_point"],
    required_features: ["figure"],
    // Amendment 1, item 4: a slider the outline planned for the figure that no part uses is recorded when the reply is
    // read (paid run 1 lost four lessons' sliders unseen: the figure wrote the numbers' starting values instead of n1).
    records_unused_numbers: true,
    // Amendment 1 (owner, 2026-12-01): a later moment adds the parts its narration names, written as the figure's own.
    card_additions: { collection: "figure_additions", properties: FIGURE_ADDED_PARTS },
    model_guidance: FIGURE_GUIDANCE,
  },
  // Implementations on the figure (owner, 2026-12-03; figure-implementations.ts): a named component with inputs, whose
  // picture and rules are written once, by us, in the figure's words. The model passes numbers and names; it writes no
  // point and no rule. An input is a lesson number and a parameter of the same name, as circle_and_arc's angle and
  // radius are: the lesson's number for it is the slider, and with no number the picture is drawn still from the
  // parameter. One kind each. Adopted 2026-12-04, after their paid run (run 6) and the owner's reply to its result.
  right_triangle_leg: {
    parts: ["whole"],
    number_inputs: ["leg"],
    number_input_policies: [{ kind: "positive" }],
    parameter_names: ["title", "leg", "hypotenuse", "length_unit", "corner_label", "leg_end_label", "other_end_label"],
    model_parameter_names: ["title", "leg", "hypotenuse", "length_unit", "corner_label", "leg_end_label", "other_end_label"],
    // No default is true of a question's triangle: both lengths are always passed.
    required_model_schema_parameters: ["leg", "hypotenuse"],
    semantic_parameters: ["leg", "hypotenuse"],
    output_kinds: ["geometry"],
    // Its frame is fitted to every place the slider takes its points, as a plain figure's is.
    ranges_fixed_once_shown: true,
    // A later triangle on a slider that is already set may be drawn still (math-hooks fit_numbers): later sections
    // are told so from the compiled prefix.
    may_draw_without_numbers: true,
    student_controls: ["slider"],
    required_features: ["right_triangle_leg"],
    model_guidance: RIGHT_TRIANGLE_LEG_GUIDANCE,
  },
  point_mirror_in_axis: {
    parts: ["whole"],
    number_inputs: ["point_x", "point_y"],
    number_input_policies: [{ kind: "unbounded" }, { kind: "unbounded" }],
    parameter_names: ["title", "point_x", "point_y", "mirror_axis", "point_label", "image_label"],
    model_parameter_names: ["title", "point_x", "point_y", "mirror_axis", "point_label", "image_label"],
    required_model_schema_parameters: ["point_x", "point_y", "mirror_axis"],
    semantic_parameters: ["point_x", "point_y", "mirror_axis"],
    output_kinds: ["geometry"],
    ranges_fixed_once_shown: true,
    student_controls: ["slider"],
    required_features: ["point_mirror_in_axis"],
    model_guidance: POINT_MIRROR_GUIDANCE,
  },
  // The Fourier drawing (OLL decision 0032; owner, 2026-12-04: a sealed card of the third track). The model only chooses
  // it: no lesson numbers, no parameters, no moves, no practice. The card opens on its own example drawn by turning
  // circles, and the learner draws their own picture on it. A trial until the owner has seen lessons with it.
  fourier_drawing: {
    parts: ["whole"],
    number_inputs: [],
    number_input_policies: [],
    parameter_names: [],
    model_parameter_names: [],
    required_model_schema_parameters: [],
    semantic_parameters: [],
    output_kinds: ["fourier_drawing"],
    // No control the lesson knows of: the card's slider and buttons are its own, and the model never names a control.
    student_controls: [],
    required_features: ["fourier_drawing"],
    model_guidance: FOURIER_DRAWING_GUIDANCE,
  },
} as const;

// Provider-schema properties each recipe adds to a visual's parameters.
// Strings carry no length keywords (the Vertex schema endpoint rejects them);
// the Lesson Plan validator enforces the limits after generation.
const text = { type: "string" } as const;
const MATH_SCHEMA_PROPERTIES = {
  // The Fourier drawing takes no parameters (OLL decision 0032).
  fourier_drawing: {},
  // The compiler derives legends from the formulas when none are supplied.
  function_plot: {
    x_label: text,
    y_label: text,
    formulas: { type: "array", minItems: 1, maxItems: 8, items: text },
    // A point is what the model means: a fixed point {x, y} on the curve, or a dragged point {slider: "n1"}
    // (decision 0020; replaces sample_x_numbers, which asked for an index into the outline's numbers).
    points: { type: "array", maxItems: 2, items: { type: "object", additionalProperties: false, properties: { x: { type: "number" }, y: { type: "number" }, slider: text, label: text } } },
    marks: { type: "array", maxItems: PLOT_MARKS.length, items: { enum: [...PLOT_MARKS] } },
    pieces: { type: "array", maxItems: 4, items: { type: "object", additionalProperties: false, required: ["formula", "ends"], properties: { formula: text, x_from: { type: "number" }, x_to: { type: "number" }, ends: { enum: ["[]", "[)", "(]", "()"] } } } },
  },
  unit_circle_projection: { projection: { enum: ["sin", "cos"] } },
  circle_polygon_bounds: { radius: { type: "number", minimum: 0 } },
  circle_and_arc: { radius: { type: "number", minimum: 0 }, angle: { type: "number" } },
  function_surface_with_section: { expression: text, section_axis: { enum: ["x", "y", "z"] }, section_value: { type: "number" } },
  implicit_surface_with_section: { expression: text, section_axis: { enum: ["x", "y", "z"] }, level: { type: "number" } },
  coordinate_circle: {
    radius: { type: "number", minimum: 0 },
    radius_expression: text,
    center_x: { type: "number" },
    center_y: { type: "number" },
  },
  geometric_rearrangement: {
    construction: { enum: [...MATH_RECIPES.geometric_rearrangement.parameter_options.construction] },
    leg_a: { type: "number", minimum: 0 },
    leg_b: { type: "number", minimum: 0 },
  },
  circle_area_rearrangement: { radius: { type: "number", minimum: 0 } },
  number_line: { label_style: { enum: ["decimal", "fraction"] } },
  number_line_compare: { label_style: { enum: ["decimal", "fraction"] } },
  number_line_solution: {
    label_style: { enum: ["decimal", "fraction"] },
    relation: { enum: ["x>a", "x>=a", "x<a", "x<=a", "a<x<b", "a<=x<=b", "a<x<=b", "a<=x<b", "x<a|x>b", "x<=a|x>=b", "x<a|x>=b", "x<=a|x>b"] },
  },
  number_line_rounding: { place: { enum: ["hundreds", "tens", "ones", "tenths", "hundredths"] } },
  number_line_steps: { label_style: { enum: ["decimal", "fraction"] } },
  fraction_model: {
    // First, as the solids' array is: the provider writes properties in schema order, and with the shape
    // first the model wrote the shape and view and left the values out (fraction probe 2: 16 of 19 lessons).
    fractions: { type: "array", minItems: 1, maxItems: 2, items: { type: "object", properties: { numerator: { type: "integer" }, denominator: { type: "integer" } }, required: ["numerator", "denominator"] } },
    fraction_shape: { enum: ["bar", "circle", "grid"] },
    fraction_view: { enum: ["one", "compare", "equivalent", "split", "share"] },
    // A choice, not a free integer: as an integer the model filled it with thousands of digits when the view
    // had no use for it (fraction probe 1, 2026-11-19: 13 times in 11 of 23 lessons). Named for what it does:
    // as "split" the model wrote the number of parts there ("split": "6" for sixths) and left out the fractions
    // (probe 2).
    split_each_part: { enum: ["2", "3", "4", "5", "6"] },
  },
  // What the place-value chart gives (OLL 0025): a build form, or the numeral to pull apart. The program writes the text.
  place_value_chart: { given: { enum: ["name", "expanded", "expanded_factors", "place_counts", "numeral"] } },
  // The place-value trade card's question, stated once (OLL 0026; owner, 2026-11-28): the operation and the two numbers
  // in the question's order, every field required; the numbers go as every number does (mantissa and scale).
  place_value_trade: { place_value_trade_question: { type: "object", properties: {
    operation: { enum: [...PLACE_VALUE_TRADE_OPERATIONS] },
    first_number: { type: "number" },
    second_number: { type: "number" },
  }, required: ["operation", "first_number", "second_number"] } },
  // The make-ten card's question, stated once (owner, 2026-11-28): both addends, as the question writes them; 1 to 9 as
  // an enum (lead, 2026-11-28), so a number that is not one digit cannot be written.
  make_ten: { make_ten_question: { type: "object", properties: {
    first_addend: { enum: [...MAKE_TEN_ADDENDS] },
    second_addend: { enum: [...MAKE_TEN_ADDENDS] },
  }, required: ["first_addend", "second_addend"] } },
  // The times-ten card's question, stated once (owner, 2026-11-28): every field required, units by place name.
  place_value_times_ten: { times_ten_question: { type: "object", properties: {
    kind: { enum: ["count", "times"] },
    amount: { type: "integer", minimum: 1 },
    unit: { enum: [...TIMES_TEN_PLACES] },
    asked_unit: { enum: [...TIMES_TEN_PLACES] },
  }, required: ["kind", "amount", "unit", "asked_unit"] } },
  // The compare card's question, stated once (owner, 2026-11-28): the two numbers as written, as text (0.70 keeps its zero).
  place_value_compare: { place_value_compare_question: { type: "object", properties: {
    first: { type: "string", maxLength: COMPARE_NUMERAL_LENGTH },
    second: { type: "string", maxLength: COMPARE_NUMERAL_LENGTH },
  }, required: ["first", "second"] } },
  solid_3d: {
    // The compiler checks the fields (each solid's shape and sizes), so the schema carries no strictness keywords.
    solids: { type: "array", minItems: 1, maxItems: 2, items: { type: "object", properties: {
      shape: { enum: ["box", "cylinder", "cone", "sphere", "hemisphere", "prism", "pyramid", "frustum"] },
      // The provider writes properties in schema order, so every shape's sizes must come in an order it can
      // follow: height last. With height third, a cylinder written radius first had nowhere left for its
      // height and put it in side (probe 1, 2026-11-17: 11 of 16 lessons).
      radius: { type: "number" }, top_radius: { type: "number" }, length: { type: "number" }, width: { type: "number" }, sides: { type: "integer" }, side: { type: "number" }, height: { type: "number" },
    } } },
    // "side" read as "side by side" in probe 2 (4 of 22 lessons asked two separate solids to join): the
    // L shape is named for what it is.
    join: { enum: ["stack", "l_shape"] },
    show: { type: "array", items: { enum: ["volume", "surface_area", "counts"] } },
    interaction: { enum: ["cut", "unfold"] },
  },
  // The figure (OLL decision 0030): one object, so its points never meet the function plot's. Every value is text, a
  // number or a short formula in the lesson numbers; the compiler reads both (figure.ts). Points come first, as the
  // solids' array does: the provider writes properties in schema order.
  // `lesson_numbers` (amendment 3, step A): what each lesson number is on the figure; Coach writes it where it goes. It
  // follows the points, so it names points already written; a section with no number to name has none (schema).
  figure: { figure: { type: "object", properties: {
    frame: { enum: [...FIGURE_FRAMES] },
    points: FIGURE_PARTS.points,
    lesson_numbers: { type: "array", maxItems: 8, items: { type: "object", properties: {
      number: LESSON_NUMBER_NAME, is: { enum: [...FIGURE_NUMBER_MEANINGS] }, points: FIGURE_NAMES(12),
    }, required: ["number", "is"] } },
    ...FIGURE_PARTS,
    x: FIGURE_AXIS, y: FIGURE_AXIS, unit: FIGURE_TEXT,
  }, required: ["frame", "points"] } },
  // The implementations on the figure: only inputs, never a point or a rule.
  right_triangle_leg: { leg: { type: "number", minimum: 0 }, hypotenuse: { type: "number", minimum: 0 }, length_unit: text, corner_label: text, leg_end_label: text, other_end_label: text },
  point_mirror_in_axis: { point_x: { type: "number" }, point_y: { type: "number" }, mirror_axis: { enum: ["x", "y"] }, point_label: text, image_label: text },
};

export const MATH_PLUGIN = {
  // The manifest and the Jev subject line are the OLL shared layer's.
  manifest: MATH_PLUGIN_MANIFEST,
  subject: { description: MATH_SUBJECT_DESCRIPTION },
  recipes: MATH_RECIPES,
  schema_properties: MATH_SCHEMA_PROPERTIES,
  prompt_rules: {
    "outline.visual_choice": "多边形重排选 polygon_pieces、rigid_rearrangement、area_relation；圆面积选 circle_area_rearrangement。",
    "section.formulas": "function_plot：formulas 写右侧公式，横轴 x。平移曲线写 -(x-n1)^2+n2，不代入初值。点写 points（至多 2 个）：固定点写 x、y（曲线上的值）；学生拖的点写 slider（如 n1，该数是点的横坐标），曲线须固定；不用 content.numbers。多式仅静态比较。固定直线两点斜率不变；重合是0/0。陡峭看斜率绝对值。marks：intercepts 截距、vertex 顶点、symmetry_axis 对称轴（一次或二次）、slope_triangle 两点 Δx Δy、domain 定义域、range 值域；位置由程序算。分段写 pieces（formulas 照写各段）：每段 formula、x_from、x_to（无界不写）、ends 开闭如 [)，可为常数。",
    "section.bounds": "圆周率割圆/正多边形逼近选内接正多边形、外切正多边形和周长上下界特征；边数用整数，不可用圆弧角度替代。上下界由图形计算，讲解用 n sin(π/n) < π < n tan(π/n)。",
    "section.linked_numbers": "半径与共享量有函数关系时，coordinate_circle 写 radius_expression（如 sqrt(n1)），不写固定 radius=2 代替联动，也不要把高度直接当半径。",
    "section.constructions": "geometric_rearrangement 按构造事实讲解；a、b固定，控件只改变重排进度。复用依 visuals_for_section 的构造与当前状态，先前动画终值不会自动归零；重演需显式 restart_numbers，否则观察当前布局。圆面积用 circle_area_rearrangement。数值为重排进度；有限扇形非矩形，等分趋细时底→πr、高→r。",
  },
} as const satisfies CoachSubjectPlugin;
