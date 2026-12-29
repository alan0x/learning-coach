import { SANDBOX_WIDGET_LIMITS } from "octos-lesson-language";
import { lessonText } from "./lesson-text.js";
import {
  cardPracticeFieldFault,
  recipeCardPractice,
  isNumberLineCapability,
  recipeDeclares,
  recipeInitialCamera,
  outlinePracticeCards,
  recipeBuildsOwnPractice,
  recipeMinLessonNumbers, recipeNumberRole,
  recipeGuidance,
  ALL_CAPABILITY_NAMES,
  LEGACY_CAPABILITY_NAMES,
  LESSON_PLAN_CAPABILITY_NUMBER_LIMITS,
  LESSON_PLAN_CAPABILITY_REGISTRY,
  countRange,
  LESSON_PLAN_CAPABILITIES,
  ALL_VISUAL_FEATURES,
  LESSON_PLAN_VISUAL_FEATURES,
  LESSON_PLAN_VERSION,
  LESSON_PLAN_TIMINGS,
  actionTimingRank,
  joinsVisualStage,
  opensVisualStage,
  type LessonPlanWidgetContent,
  LESSON_RESULT_MAX,
  lessonResult,
  LessonPlanError,
  LESSON_PLAN_CARD_LIMIT,
  validateTypedQuestion,
  answerShownInPrompt,
  assembleLessonPlan,
  matchLessonPlanCapability,
  validateLessonPlanOutline,
  recipeTakesSecondCard,
  type LessonPlan,
  type LessonPlanApproach,
  type LessonPlanCapability,
  type LessonPlanOutline,
  type LessonPlanReusableItem,
  type LessonPlanAction,
  type LessonPlanBoardContent,
  type LessonPlanMathExpression,
  type LessonPlanMathToken,
  type LessonPlanReference,
  type LessonPlanSectionDraft,
  type LessonPlanStudentActivity,
  type LessonPlanVisualContent,
  type LessonPlanVisualFeature,
} from "./lesson-plan.js";
import {
  compileAndValidateLessonPlan,
  mathExpressionToOll,
  type CompileLessonPlanOptions,
  type CompiledLessonPlan,
} from "./lesson-plan-compiler.js";
import {
  buildLessonPlanAdmissionBootstrapJsonSchema,
  buildLessonPlanAdmissionOutlineJsonSchema,
  buildCameraLessonPlanAdmissionBootstrapJsonSchema,
  buildCameraLessonPlanAdmissionOutlineJsonSchema,
  buildLessonPlanBootstrapJsonSchema,
  buildLessonPlanOutlineJsonSchema,
  buildLessonPlanPracticeJsonSchema,
  coerceWidgetCreate,
  widgetOffered,
  coerceLessonPlanPracticeModelNumbers,
  buildLessonPlanSectionDraftJsonSchema,
  buildLessonPlanVisualParametersJsonSchema,
  coerceLessonPlanVisualParametersModelNumbers,
  coerceLessonPlanBootstrapSectionModelNumbers,
  routeBParametersKeyed,
  coerceLessonPlanOutlineModelNumbers,
  coerceLessonPlanSectionModelNumbers,
  LESSON_PLAN_MODEL_VISUAL_PARAMETER_NAMES,
  LESSON_PLAN_VISUAL_PARAMETER_NAMES,
  type LessonPlanJsonSchema,
  modelDecimalWithinRange,
  type ModelNumberDrop,
} from "./lesson-plan-schema.js";
import { completedJsonObjectProperty } from "./json-stream.js";
import { MATH_LINE_HANDLES, mathLineHandles, settleModelMathAnnotations } from "./math-annotations.js";
import { promptSlot } from "./plugins/index.js";
import { ROUTE_B_NAMES, ROUTE_B_NO_CARD_ANSWER, ROUTE_B_PRACTICE, ROUTE_B_SETS, ROUTE_B_SET_FIRST, routeBAnswerFacts, routeBAnswerOpeningAddresses, routeBAnswers, routeBCardAnswerValue, routeBOpeningRange, routeBPracticeGuide, ROUTE_B_TARGET_TERM_NAMES, ROUTE_B_VALUE_FIELD_NAMES, isRouteBCapability, routeBArgsNow, routeBRequiredBeyondSchema, routeBTakesNumberText, routeBTakesNumberWords, routeBTakesTimeText, routeBEarlierFieldsOfSet, routeBRequiredParameters, routeBTargetTerms, type RouteBComponent } from "./plugins/route-b.js";
import { SECTION_FACTS, type SectionFactsInput } from "./plugins/section-facts.js";
import { RECIPE_HOOKS, PLUGIN_HOOKS, type RecipeHooks } from "./plugins/hooks.js";

export interface LessonPlanGenerationInput {
  turn_id: string;
  learner_request: string;
  language?: string;
  learner_context?: string;
  tutor_context?: string;
  /** Preset teacher settings from the host product. */
  teacher_profile?: string;
  /** Sourced learner facts and memory from the host product. */
  learner_background?: string;
  /** What the same board just taught, as the learner saw it. */
  current_lesson?: string;
  /** A few facts from the teacher's own life the teacher may draw on. */
  teacher_experiences?: string;
  request_parts?: string[];
  input_modality?: "text" | "voice";
  camera_input?: boolean;
  selection_input?: boolean;
  /**
   * The recipes this lesson's requests offer: the components a host-side selector picked (`pickComponents`; owner,
   * 2026-11-28), in any order, each one Coach offers. Every request of the lesson then carries these alone (an empty
   * list: none, the lesson uses formulas and notes only). Absent: every offered recipe, every request as before.
   */
  offered_recipes?: readonly string[];
  /** Explicit host capability (OLL 0048), independent of component scores. */
  sandbox_widgets_enabled?: boolean;
}

export interface CameraLessonObservation {
  readability: "readable" | "partially_readable" | "unreadable";
  observed_content: string;
  uncertainties: string[];
}

export interface LessonPlanModelRequest {
  label: "lesson-plan-bootstrap" | "lesson-plan-outline" | "lesson-plan-section";
  turn_id: string;
  system_prompt: string;
  prompt: string;
  response_schema: LessonPlanJsonSchema;
  part: "bootstrap" | "outline" | "section" | "practice" | "visual_parameters";
  section?: number;
  attempt: number;
  include_camera_media?: boolean;
}

export type LessonPlanModelCall = (request: LessonPlanModelRequest) => Promise<string>;

export interface GenerateLessonPlanOptions {
  max_attempts_per_part?: number;
  compile?: CompileLessonPlanOptions;
  on_outline_ready?: (event: {
    sections: number;
    course_visuals: number;
    request_parts: number;
    camera_observation: boolean;
  }) => void | Promise<void>;
  on_playable_prefix?: (event: {
    completed_sections: number;
    compiled: CompiledLessonPlan;
  }) => void | Promise<void>;
  on_rejected_part?: (event: {
    label: "lesson-plan-bootstrap" | "lesson-plan-outline" | "lesson-plan-section";
    attempt: number;
    section?: number;
    error: { code: string; path?: string; message: string };
  }) => void | Promise<void>;
  on_program_adjustment?: (event: {
    kind: "visual_removed" | "visual_parameters_requested" | "math_annotation_left_out" | "sections_removed" | "reusable_item_added" | "duplicate_board_item_removed" | "number_interaction_removed" | "answer_activity_removed" | "card_practice_removed" | "plot_binding_rebuilt" | "plot_control_removed" | "plot_view_adjusted" | "component_set_left_out" | "component_set_reordered" | "component_set_settled" | "component_set_no_change" | "component_opening_settled" | "board_item_unfilled" | "model_number_removed" | "number_declaration" | "card_answer_noted" | "practice_not_requested" | DirectorFactNote["kind"] | CompiledLessonPlan["program_adjustments"][number]["kind"];
    section: number;
    capability?: keyof typeof LESSON_PLAN_CAPABILITIES;
    moment?: number;
    board_kind?: "math" | "note";
    number?: number;
    reason: string;
    detail?: string;
    /** Trace only: a move left out (`animation_left_out`) was its moment's only action, so the moment keeps its narration alone. */
    narration_only_moment?: true;
    /** A lesson ended early (`sections_removed`): its close summary is left out of the lesson. */
    close_summary?: "left_out";
    /** The task a success-message record is about. */
    task?: string;
  }) => void | Promise<void>;
}

export interface GeneratedLessonPlan extends CompiledLessonPlan {
  outline: LessonPlanOutline;
  drafts: LessonPlanSectionDraft[];
  model_calls: number;
  camera_observation?: CameraLessonObservation;
}

export interface NonLessonPlanResponse {
  disposition: "clarify" | "ignore" | "unsupported";
  learner_response: string;
  model_calls: number;
}

export type LessonPlanGenerationResult = GeneratedLessonPlan | NonLessonPlanResponse;

// After-class extension: an open thinking question is the everyday one; a typed numeric question
// is written when the learner asked for practice, and it does not ask what a thinking question already asks.
// What makes a thinking question, for the first request's question and a later section's alike.
const THINKING_QUESTION_GUIDE = `好的思考题让学生说理或迁移，例如为什么成立、条件变了会怎样、用自己的话解释、举反例、换一个情境、某个错误想法在什么情况下才对；只换数字再算一遍的是练习，不是思考题。改了条件或换了情境的题，条件要写全，数学上要成立、想得出结论。没有合适的可以不写。`;
const THINKING_QUESTION_LINE = `- 思考题课中只问不答，写入 reflection_activities，只写题目；课后它出现在卡片上，学生可以自己想，也可以请老师讲讲。${THINKING_QUESTION_GUIDE}`;
const ANSWER_ACTIVITY_LINE = `- answer_activities 是课后填数题：用课中没算过的新数，课中不说答案。学习者要求练习时写 1 道；没有要求时可以不写，也不和思考题问同一件事。`;
// A first request offers these where they fit (`firstRequestContinues` in the schema); each is described only then.
const FIRST_THINKING_QUESTION_LINE = `- first_section.thinking_question 是一道课后思考题（同 reflection_activities，只写题目）；只在课程只有一节时使用，课有多节时思考题写在后面各节。${THINKING_QUESTION_GUIDE}`;
const FIRST_PRACTICE_REQUESTED_LINE = `- outline.practice_requested：学习者的请求是否要求课后练习或做题（如“出几道题”“给我练练”）。`;
function firstRequestExtrasOffered(schema: unknown): { thinking: boolean; practice: boolean } {
  const json = JSON.stringify(schema);
  return { thinking: json.includes('"thinking_question":'), practice: json.includes('"practice_requested":') };
}
function withFirstRequestExtraLines(prompt: string, extras: { thinking: boolean; practice: boolean }): string {
  const lines = [...(extras.thinking ? [FIRST_THINKING_QUESTION_LINE] : []), ...(extras.practice ? [FIRST_PRACTICE_REQUESTED_LINE] : [])];
  return lines.length ? `${prompt}\n${lines.join("\n")}` : prompt;
}

const ANSWER_ACTIVITY_RULE = "answer 只写一个数（整数、小数、分数 3/4、带分数 2 3/4），不带单位或 %，百分数题写百分号前的数并把 % 写入 unit；check 写只含数字的算式（如 2*3/4），程序核对它与 answer 相等；结果要四舍五入时 answer 写成小数（如 11.21、2.0），题目写明保留几位小数，程序按位数核对；题目要求最简分数时 simplest_fraction 必须为 true，否则没约分的答案也算对；unit 只写单位，没有就省略；hints 写 1–2 条不给出答案的提示。";

// The route B trial's rules (OLL decision 0032, Phase 1): the lesson offers components only, each named, with its
// parameters and their meanings in its guidance; the outline has no numbers, and a section changes a card by setting one
// of its parameters. Every rule that does not concern pictures or numbers is today's, word for word.
const ROUTE_B_COMPONENT_LINES = [
  `- visual_recipes 为 [名称,[],说明]：每个是一个组件，说明写它画什么，并列出它的参数及含义（Parameters）。`,
  `- course_visuals 的 required_features 写所选组件的名称，只列必要画面；后续复用，确需并排才建 comparison，supporting/comparison 指向较早画面。`,
  `- 选择组件时，以本节需要展示的数学关系为依据；不能仅因讲解中出现某个数学对象，就选用画它的组件。`,
  `- 目录不写数值：画面上的数都是组件的参数，在各节创建组件时写出。`,
  `- course_visuals 的 first_drawn_section 是第一次画出这个画面的节，use_sections 是用到它的各节。`,
];
// The Director's facts (North Star M4): the owner's own text (2026-12-17), in both outline prompts.
const DIRECTOR_OUTLINE_LINE = `- approaches 当存在多种合理解法或讲解思路时，列出 2–3 种实质不同的思路（例如常规计算法与更直接的直观解法，不要把同一解法的不同步骤当成不同思路；若确实只有一种自然思路，可只列一种）。key_step 用一句话写出让问题变简单的那一步；needs_formula 表示是否需要事先记住的公式；uses_picture 表示是否依靠图来理解。lead 是比较这些思路后选作本课最适合学生理解的开讲思路的序号（从 1 开始，不超过实际条数）。insight 是开场用一句话点明的关键。第一节的 purpose 对应 lead 所选的思路。`;
// The lesson's result (C1, owner 2026-12-18), in both outline prompts: what the field is and what the program does with it.
// "none" (owner, 2026-12-18): a lesson without a single final result, an exploratory lesson or a hint-only request.
/** Living Math lite (OLL 0046): the fields a request's schema offers, each described where it is offered. */
const MATH_CONTINUES_LINE = "- math_creates 的 continues 为 true 表示这一行接着上一行公式往下写，上一行仍留在黑板上；程序把这一行里新出现或改变的部分标亮。";
const MATH_MARKS_LINE = "- math_marks 在黑板上的一行公式里圈出、划出或框出一段：line 是那一行的代号（之前各节的行见 earlier_math_lines，last 是最近写下的一行，本节新写的公式按书写顺序接着用 next_handle 起的字母），text 是那一段在该行 LaTeX 里的原文，nth 是第几处（不写为第 1 处），style 是 loop、underline 或 box，label 是几个字的简短说明。";
const MATH_LINKS_LINE = "- math_links 用一条弧线连起两行公式里的两段：from 和 to 的写法同 math_marks，label 是几个字的简短说明。";
const WIDGET_CHOICE =
  "原生公式、数轴、函数图、数据图、分数模型、十进制/位值表、常规几何图优先，更快更小更一致。仅原生不足时用 sandbox_widget 演示勾股拼图、面积切移、凸透镜光路、简单电路、抛射或相遇运动等自定义交互。";
const WIDGET_DURATION = "多步演示或模拟的 widget_state.duration_intent 用 normal（3.2秒）或 extended（5.4秒），快速切换才用 brief（1.8秒）。";
const WIDGET_STATE_GUIDANCE = [
  WIDGET_DURATION,
  "让学生先猜一猜时隐藏答案，问完再用 after_speech 或下一拍的 during_speech 揭晓，严禁在提问这拍用 before_speech 揭晓答案，可用它提前隐藏答案。",
  "按年级选词和符号，先讲清为什么，再给结论。旁白、板书和图示的数字须一致，动画从上一状态的终值接续。",
].join("\n");
const WIDGET_GUIDANCE = [
  "sandbox_widget.content.html 只能写 HTML 片段：<style>...</style><svg>...</svg><div>...</div><script>...</script>。播放器提供文档外壳，绝不能写 <!DOCTYPE>、<html>、<head> 或 <body>。",
  WIDGET_CHOICE,
  "每节至多一个，目的写入本节 purpose，独立于 course_visuals 和 numbers。首次在 moment.sandbox_widget.content 写 title、html、2–5 个 states（name 唯一，匹配 [a-z][a-z0-9_]{0,31}；shows 为画面失效时仍能讲清的一句话，与标题均单行≤80字）、初始 state，省略 progress。后续 moment.widget_state.state 选已声明名字，timing 对齐旁白。仅观察探索，禁出题、验答案、评分。",
  "旁白让学生「先猜一猜」时，初始状态和当前状态都须隐藏会泄露答案的读数。问完再用 widget_state 揭晓，放在提问这拍的 after_speech 或下一拍的 during_speech，严禁在提问这拍用 before_speech 揭晓。",
  "旁白、板书和图示严格按年级选词和符号。小学低中年级不用未学的 k、A、B 或集合术语，七年级避免 f(x)、d(x,a)、∈、min。像老师一样亲切地说「数数这些圆片」，别说「每枚圆形徽章」「全等三角形副本」「面积锁死」。",
  "别从动画直接跳到「所以＋公式」。先讲为什么能这样算、为什么画这条辅助线、什么条件下会失效。区分不变量和极限，如把圆等分成越多扇形，交错拼出的形状越接近长方形，面积始终不变。",
  "逐拍核对旁白、板书和图示，数字、颜色、规则条数和参数重置须完全一致（如先把 A 调回 1 再改 ω）。连续 widget_state 动画从上一状态的终值起步，不能跳回起点。",
  "旁白用「这个互动图示」「上方演示」，不假设左右布局。片段远低于32768 UTF-8字节、512元素、32监听器、6000 AST节点。禁外链、CDN、联网、存储、计时器、随机、递归。",
  "按310px高排版，313px内无裁切。html,body{margin:0;height:100%;overflow:hidden;box-sizing:border-box;display:flex;flex-direction:column}svg{flex:1;min-height:0;width:100%;touch-action:none} 底栏含标签和控件≤40px。禁 CSS animation/transition、box-shadow、filter、drop-shadow。",
  "计数和应用题优先用简洁的扁平几何标记、徽章或卡片，配清晰计数器，避免用 SVG 粗略手绘动物或人物。",
  "静态写好<svg viewBox>内全部图形和标签及id，按id取元素，用字面量属性名和textContent更新。禁用动态标签名createElementNS(NS,tag)。JS 严禁访问 .style 或 .classList。显隐示例（前两项为SVG，hint为HTML，show为布尔值）：",
  "label.setAttribute('visibility',show?'visible':'hidden'); point.setAttribute('opacity',show?1:0);",
  "if(show) hint.removeAttribute('hidden'); else hint.setAttribute('hidden','');",
  "SVG 标签与 HTML 读数共用同一个 fmt(n)，精度一致，禁拼浮点尾数，例如：",
  "function fmt(n){return String(Number(n.toFixed(2)))}",
  "接近最优值或相等时，按显示精度比较 Number(fmt(a)) 和 Number(fmt(b))，读数相同就吸附到等值，不能显示 11.18 > 11.18。",
  "图形铺满 SVG viewBox，四周均衡留白。滑动或拖动全程（含两端和极值）错开标注，避开线、点、坐标轴和相邻标签；区域过窄或为空时移出或隐藏标签。",
  "canvas 宽、高各≤2048px。用字面量键，避免无界的 obj[key] 动态索引和 .map() 回调。变量只用let/const，循环优先用 for (let i = 0; i < N; i++)（N为小常数）。禁var、while、for...in、.call()、.apply()、setPointerCapture。拖动示例（move接收横向比例）：",
  "let drag=false; svg.addEventListener('pointerdown',()=>{drag=true});",
  "window.addEventListener('pointermove',e=>{if(drag){const r=svg.getBoundingClientRect();move((e.clientX-r.left)/r.width)}});",
  "const stop=()=>{drag=false}; window.addEventListener('pointerup',stop); window.addEventListener('pointercancel',stop);",
  "仅一个无属性<script>，用 addEventListener('message',e=>{const d=e.data;if(d.type==='oll:state'&&d.v===1)draw(d.state,d.progress)}) 逐帧重画，最后 parent.postMessage({type:'oll:ready',v:1},'*')。",
  "动态过程必须在 draw(state,progress) 中按白板下发的 progress（0→1，默认1，取 const p=progress??1）从运动起点平滑插值到该状态的目标，勿直接跳到终点。如小球下落与直方图柱增长、拼块平移旋转、割线逼近切线、点或曲线随参数扫过。",
  WIDGET_DURATION,
  "过程或模拟可在底栏加「演示」「放球」小按钮，点击调用 parent.postMessage({type:'oll:play',v:1},'*')（可加 duration:'normal' 或 'extended'），由白板重播 0→1，禁用计时器。",
].join("\n");

const WIDGET_TAGS = [
  "a|b|g|i|p|q|s|u",
  "html|head|body|title|meta|link|style|script|main|section|article|header|footer|nav|div|span|h[1-6]|br|hr",
  "strong|em|font|sub|sup|mark|small|del|ins|blockquote|cite|abbr|time|pre|code|var|kbd|samp|data|bdi|bdo|wbr|ruby|rt|rp",
  "ul|ol|li|dl|dt|dd|table|caption|thead|tbody|tfoot|tr|td|th|colgroup|col",
  "form|input|button|label|select|textarea|option|optgroup|output|fieldset|legend|meter|progress|datalist|dialog|details|summary",
  "figure|figcaption|img|canvas|video|audio|source|iframe|object|embed",
  "svg|path|rect|circle|line|polygon|polyline|ellipse|text|tspan|defs|use|linearGradient|radialGradient|stop|clipPath|mask|pattern|marker|symbol|desc",
].join("|");
const WIDGET_ATTRIBUTE = /[a-z_:][a-z0-9_.:-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/.source;
const WIDGET_BOOLEAN = /disabled|hidden|open|checked|selected|readonly|multiple|required|controls|autoplay|loop|muted|defer|async|novalidate|autofocus/.source;
const WIDGET_PROMPT_TAG = new RegExp([
  String.raw`</(${WIDGET_TAGS})\s*>`,
  String.raw`<(${WIDGET_TAGS})((?:\s+(?:${WIDGET_ATTRIBUTE}|${WIDGET_BOOLEAN}))*)\s*/?>`,
].join("|"), "gi");

function widgetPromptText(text: string): string {
  text = text.replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<![a-zA-Z][^<>]*>|<\?[a-zA-Z][^<>]*\?>/g, "");
  const parts: string[] = [];
  const openings = new Map<string, number[]>();
  let cursor = 0;
  for (const match of text.matchAll(WIDGET_PROMPT_TAG)) {
    const [tag, close, open, attributes] = match;
    parts.push(text.slice(cursor, match.index));
    cursor = match.index + tag.length;
    if (close) {
      const index = openings.get(close.toLowerCase())?.pop();
      if (index !== undefined) parts[index] = "";
    } else if (open.length === 1 && !tag.endsWith("/>")) {
      // Keep ambiguous comparisons like a<s>b and 0<a hidden>1 until a
      // matching close identifies this particular opening as markup.
      const name = open.toLowerCase();
      const stack = openings.get(name) ?? [];
      stack.push(parts.length);
      openings.set(name, stack);
      const betweenOperands = /[a-z0-9]/i.test(text[match.index - 1] ?? "") && /[a-z0-9]/i.test(text[cursor] ?? "");
      parts.push(!attributes || (betweenOperands && !attributes.includes("=")) ? tag : "");
    }
  }
  return (parts.join("") + text.slice(cursor)).trim();
}

// Rebuild from the accepted prefix on retries. Only state semantics cross
// the request boundary, never page markup or an internal board address.
function widgetPrefix(outline: LessonPlanOutline, drafts: readonly LessonPlanSectionDraft[]) {
  let retained = 0;
  let widgetSection = 0;
  let active: Pick<LessonPlanWidgetContent, "title" | "state" | "states"> | undefined;
  for (const [index, { moments }] of drafts.entries()) {
    if (active && opensVisualStage(moments, widgetSection, outline.sections.slice(0, index))) active = undefined;
    for (const moment of moments) {
      for (const action of [...moment.actions].sort((a, b) => actionTimingRank(a.timing) - actionTimingRank(b.timing))) {
        if (action.action === "create" && action.kind === "sandbox_widget") {
          retained++;
          widgetSection = index + 1;
          const { title, state, states } = action.content as LessonPlanWidgetContent;
          active = { title: widgetPromptText(title), state, states: states.map(({ name, shows }) => ({ name, shows: widgetPromptText(shows) })) };
        } else if (active && action.action === "widget_state") active.state = action.state;
      }
    }
  }
  return { retained, active, widgetSection };
}

function withWidgetGuidance(prompt: string, enabled: boolean, outlineOnly = false): string {
  if (!enabled) return prompt;
  return prompt.replace("本课没有可用的交互画面", "本课没有可用的原生交互画面") + "\n"
    + (outlineOnly ? WIDGET_CHOICE + "仅在本节 purpose 描述演示，不占 course_visuals 或 numbers。" : WIDGET_GUIDANCE);
}

function mathSurfaceOffered(schema: unknown): { continues: boolean; marks: boolean } {
  const json = JSON.stringify(schema);
  return { continues: json.includes('"continues":{"type":"boolean"}'), marks: json.includes('"math_marks":') };
}
function withMathSurfaceLines(prompt: string, surface: { continues: boolean; marks: boolean }): string {
  const lines = [...(surface.continues ? [MATH_CONTINUES_LINE] : []), ...(surface.marks ? [MATH_MARKS_LINE, MATH_LINKS_LINE] : [])];
  return lines.length ? `${prompt}\n${lines.join("\n")}` : prompt;
}

const RESULT_OUTLINE_LINE = `- close.result 是本课最后得出的结果或结论，一行：close.result_kind 为 math 时它是 LaTeX 公式，为 text 时它是一句话。程序把它写成黑板上的最后一张卡片，在最后一节讲完后出现，作为本课的要点。本课没有单一的最后结果时（例如探索性的课，或请求只要提示），close.result_kind 为 none，close.result 为空字符串，程序不写这张卡片。`;
// A section call whose context carries the Director's facts (`directorContext`): the owner's own text (2026-12-17).
const DIRECTOR_SECTION_LINE = `- course_and_section.approach 是本课先讲的思路，insight 是这道题的关键，other_approaches 是其他备选思路。`;
const ROUTE_B_OUTLINE_PROMPT = [
  `设计完整课程目录，不生成 OLL、执行 ID 或自由对象名。`,
  DIRECTOR_OUTLINE_LINE,
  RESULT_OUTLINE_LINE,
  ...ROUTE_B_COMPONENT_LINES,
  `- request_coverage 依 request_parts 顺序覆盖：可实现写 teach+章节。只是要求的互动或画面形式做不到（如可自由拖动顶点的任意三角形），但数学内容能用已有画面讲对时，写 teach 并换成可实现的画面，在第一节旁白里用一句话说明换成了什么；只有数学内容本身无法正确呈现时才写 unsupported、空章节及原因，禁止错误替代。`,
  `- 按独立教学目标和学习进程分节，不按主题数或画面数分节。每节只承担一个完成后可验证的目标；连续推导及须同步观察的画面留在同一节的多个 moment。简单问题能围绕一个目标讲清时用 1 节；若须分别建立直觉、纠错或解释原理、推导或演示、应用、检查掌握中的多个目标，拆成 2–4 节。不要为凑节数重复开场、定义或总结，也不要把本应独立的推导、应用和检查全塞进一节。每节都要带来新的东西：新的例子、新的步骤，或学生课后自己动手；后面的节不重讲前面已经展示过的内容，没有新东西的节不要规划。为什么须推导，怎么算须步骤与检验，是什么须直觉与边界。不猜年级；close 只总结。`,
  `只返回符合响应 Schema 的 JSON。`,
].join("\n");
const ROUTE_B_PARAMETER_LINE = `- 组件的 content.parameters 按它的说明（Parameters）写：必需的都写，可选的需要时才写；不写说明里没有的参数。列表参数（a list，如 rows）依次是各行，程序按顺序把它们命名为 r1、r2…。`;
const ROUTE_B_SETS_LINE = `- sets 改变板上一张组件卡片的一个参数：course_visual 是哪张卡片，parameter 是参数的名字（列表中一行的一个字段写 列表名.行名.字段名，如 rows.r2.value），值按参数的类型写在 number（数）、on（true/false）或 choice（选项）中。数逐渐变到新值，其余立即切换；连续演示承接卡片此刻的参数；值已是此刻的值则不写。visuals_for_section 里卡片的 now 是它此刻的参数；有 sets_change 时，sets 此刻只能改变这张卡片的这几项。`;
// A practice on a component card (Phase 2A; owner 2026-12-06, decision 3): facts the model states, the program checks.
const ROUTE_B_PRACTICE_LINE = `- 课中教师演示，学生不动手。课后练习不是每节都要有；要留练习时写在 component_activities：course_visual 是哪张卡片，parameter 和值的写法与 sets 相同，是学生课后要把卡片改成的样子；goal 写要做的题；练习打开时，程序在卡片的控件里标出要改的那一项。练习按顺序做，每道题打开时卡片回到课结束时的参数，再加上这张卡片上前面各题的目标；那时卡片已显示的值不算练习。visuals_for_section 里卡片的 learner_range 是学生此刻能把各参数设成的值（from 到 to，每次 step；或 choices 之一）。`;
// The lesson's last section (owner, 2026-12-07, C(a)): a target's invitation is its own field, which the program says after
// the section's last narration only when the target becomes a task. An earlier section's request has no such field.
const ROUTE_B_INVITATION_LINE = `- component_activities 的 invitation 是这道练习的一句课后邀请（如“下课后你来试试……”），只说要做的题，不说控件或怎么操作；练习成立时，程序把它接在本节最后一个 moment 的旁白之后。`;
// A number line's numbers are text as the question writes them (OLL decision 0039 §2, owner 2026-12-09 (a)): said only
// when such a component is offered, so every other request is as it was.
const ROUTE_B_NUMBER_TEXT_LINE = `- 组件说明里写成文字的数（a number written as text）照题目写出的样子写（"3/4"、"6/8"、"0.37"、"-1.5"、"1 3/4"），小数照写，不用 mantissa/scale；sets 和 component_activities 里这样的参数的值写在 number_text 中。`;
// A clock's and a time line's times are text as the question writes them (OLL decision 0040 §2): said only when such a
// component is offered, so every other request is as it was.
const ROUTE_B_TIME_TEXT_LINE = `- 组件说明里写成文字的时间（a time written as text）照题目写出的样子写（"3:45"、"3:45 pm"、"15:45"），经过的时间写成 "35 min"、"1 h 45 min"；sets 和 component_activities 里这样的参数的值也写在 number_text 中。`;
// A card that holds values back for the learner to type (OLL decision 0044; the Track C pilots): only where a component
// that declares answers is offered or stated, so every other request is unchanged.
const ROUTE_B_ANSWER_LINE = `- 带 answers 的卡片，component_activities 的一项也可以写 ask（这张卡片 answers 里的一个），不写 parameter：学生在卡片旁边的框里写出这个值，框旁边写着要写的是什么；框打开时，卡片写出这个值的地方关着，控件不能动，答对以后才写出。答案由程序从卡片读出。opens_with 是这道题开始时卡片上的数（写法和 sets 相同，几个数一起写），这道题和这张卡片上后面的题都从这里开始；ask 总是写 opens_with，写 [] 是接着同一张卡片上紧挨着的目标，从目标做完时卡片上的数开始；卡片停在课结束时的数上时，ask 的题不成立。这样的卡片的 opening_range 是 opens_with 能写的数（from 到 to），opening_limits 是这些数之间的关系；开局的数可以超出 learner_range，卡片像课里的 sets 一样把框变宽。`;
// Typed questions on a card that holds answers back (owner 2026-12-15, A): only where the request's answer_activities
// can name a card's answer (a later section's request, the practice request after a one-section lesson).
const ROUTE_B_CARD_ANSWER_LINE = `- 有带 answers 的卡片时，answer_activities 的每一道写 card_answer：问的是哪张卡片的哪个答案（answers 里那一项的 card_answer 值），或 none（问的不是卡片上的值）。写了卡片答案的题就是那张卡片的 ask，排在这张卡片的练习最后：答案、写法和框旁边的字由程序从卡片读出，这道题的 answer、check、hints 不读；opens_with 是这道题开始时那张卡片上的数（那张卡片的数，写法同上）。none 的题照常按 answer 和 check 判断，不写 opens_with。`;
// The section line on the Director's facts, before the prompt's last line, only when the outline kept them.
const withDirectorLine = (prompt: string, outline: LessonPlanOutline) => (Object.keys(directorContext(outline)).length
  ? prompt.replace(/\n只返回符合响应 Schema 的 JSON。$/u, `\n${DIRECTOR_SECTION_LINE}\n只返回符合响应 Schema 的 JSON。`) : prompt);
const offersAnswers = (offered: readonly unknown[]) => offered.some((capability) => routeBAnswers(capability).length > 0);
const withAnswerLine = (prompt: string, answers: boolean, typed = false) => (answers ? prompt.replace(/\n只返回符合响应 Schema 的 JSON。$/u, `\n${[ROUTE_B_ANSWER_LINE, ...(typed ? [ROUTE_B_CARD_ANSWER_LINE] : [])].join("\n")}\n只返回符合响应 Schema 的 JSON。`) : prompt);
const offersNumberText = (offered: readonly unknown[]) => offered.some(routeBTakesNumberWords);
const offersTimeText = (offered: readonly unknown[]) => offered.some(routeBTakesTimeText);
const textLines = (numberText: boolean, timeText: boolean) => [...(numberText ? [ROUTE_B_NUMBER_TEXT_LINE] : []), ...(timeText ? [ROUTE_B_TIME_TEXT_LINE] : [])];
const withNumberText = (prompt: string, numberText: boolean, timeText = false) => (numberText || timeText ? prompt.replace(/\n只返回符合响应 Schema 的 JSON。$/u, `\n${textLines(numberText, timeText).join("\n")}\n只返回符合响应 Schema 的 JSON。`) : prompt);
const routeBSectionPrompt = (last: boolean, numberText = false, timeText = false, answers = false) => [
  `只编写课程目录指定的一节，不生成 OLL、执行 ID、变量名、对象名或对象引用。`,
  `- 必须落实目录分配的 request_parts。旁白与对应板书和动作放在同一 moment；可见文字直接对学习者说话，不能写“让学生……”。`,
  `- 目录中本节 create 的画面按顺序写入 course_visual_creates 并指定 moment；reuse 的画面不得重建。目录声明的公式和笔记分别按顺序写入 reusable_math_creates、reusable_note_creates；空清单省略。`,
  ROUTE_B_PARAMETER_LINE,
  `- focuses 只写聚焦意图，points 只表示需要指示；程序选择真实对象，补齐卡片用途、位置、默认时机和动作顺序。`,
  `- 小数用 mantissa/scale，如 -1.5→-15/1。`,
  ROUTE_B_SETS_LINE,
  ...textLines(numberText, timeText),
  ROUTE_B_PRACTICE_LINE,
  ...(answers ? [ROUTE_B_ANSWER_LINE] : []),
  ...(last ? [ROUTE_B_INVITATION_LINE] : []),
  THINKING_QUESTION_LINE,
  `${ANSWER_ACTIVITY_LINE}${ANSWER_ACTIVITY_RULE}`,
  ...(answers ? [ROUTE_B_CARD_ANSWER_LINE] : []),
  `只返回符合响应 Schema 的 JSON。`,
].join("\n");
// Two or more components offered (owner, 2026-12-07, decision A): a first-section create's content has one field per
// offered component, named as the outline names it, each with that component's own parameters
// (`routeBParametersKeyed`).
const ROUTE_B_KEYED_PARAMETER_LINE = `- visual_creates 的 content 中每个字段名是一个组件的名称，与 outline.course_visuals 的 required_features 中的名称相同；画面的参数写在它所用组件名称的字段中，按该组件的说明（Parameters）写：必需的都写，可选的需要时才写；不写说明里没有的参数。列表参数（a list，如 rows）依次是各行，程序按顺序把它们命名为 r1、r2…。`;
const routeBFirstSectionPrompt = (keyed: boolean, numberText = false, timeText = false) => [
  `在同一次回答中，必须先完成 outline，再依据这个 outline 编写 first_section。first_section 只能落实 outline.sections[0]：`,
  `- outline 是唯一课程安排；不得在 first_section 增加 outline 没有声明的主要画面，也不得遗漏第一节声明的主要画面和可复用板书。`,
  `- first_section 只写 moments。旁白与对应板书和动作放在同一 moment；可见文字直接对学习者说话，不能写“让学生……”。`,
  `- 第一节新画面写入 moment.visual_creates；course_visual 引用 outline.course_visuals 的从1开始位置；复用画面不重建。`,
  keyed ? ROUTE_B_KEYED_PARAMETER_LINE : ROUTE_B_PARAMETER_LINE,
  `- 第一节公式/笔记写入 moment.math_creates/note_creates；可复用项用 reusable_item 引用目录中从1开始的位置，临时项不填。程序生成稳定引用。`,
  `- first_section 使用 outline 中画面的先后顺序，不生成 OLL、执行 ID、变量名、对象名、对象引用、course_visual_creates 或 reusable_board_creates。`,
  `- focuses 只写聚焦意图，points 只表示需要指示；程序选择真实对象，补齐卡片用途、位置、默认时机和动作顺序。`,
  `- 小数用 mantissa/scale，如 -1.5→-15/1。`,
  ROUTE_B_SETS_LINE,
  ...textLines(numberText, timeText),
  `- 课中教师演示，学生不动手。`,
].join("\n");

// The outline's rules, for the recipes the request offers. None (no component picked, or the picked ones taken out): the
// rules on choosing pictures give way to one that says so. Route B components (the lesson's protocol, Phase 2A): the
// route B outline. Legacy recipes: as they were.
const outlineSystemPrompt = (offered: readonly LessonPlanCapability[]) => offered.some(isRouteBCapability) ? ROUTE_B_OUTLINE_PROMPT : outlineSystemPromptLegacy(offered.length > 0);
const outlineSystemPromptLegacy = (visualsOffered: boolean) => [
  `设计完整课程目录，不生成 OLL、执行 ID、组件名或自由对象名。`,
  DIRECTOR_OUTLINE_LINE,
  RESULT_OUTLINE_LINE,
  ...(visualsOffered ? [
    `- 需要同步对照的图复用同一共享数值，并通过 supporting/comparison 声明关联；不要用两个独立 main 图表示同一联动关系。`,
    `- visual_recipes 为 [features,numbers,purpose]。course_visuals 选其中 features，只列必要画面；后续复用，确需并排才建 comparison，supporting/comparison 指向较早画面。`,
    `- 选择图形特征时，以本节需要展示的数学关系为依据；不能仅因讲解中出现某个数学对象，就选用包含该对象的图形特征。`,
    promptSlot("outline.visual_choice"),
  ] : [
    `- 本课没有可用的交互画面（visual_recipes 为空），用板书的公式、笔记和讲解来教；在 reusable_items 中声明要留在板上、结束时回看的公式或笔记。`,
  ]),
  `- numbers 只写有教学作用的共享数值、范围和初值，顺序依 visual_recipes 的 numbers；控件与步长由程序生成。`,
  `- request_coverage 依 request_parts 顺序覆盖：可实现写 teach+章节。只是要求的互动或画面形式做不到（如可自由拖动顶点的任意三角形），但数学内容能用已有画面讲对时，写 teach 并换成可实现的画面，在第一节旁白里用一句话说明换成了什么；只有数学内容本身无法正确呈现时才写 unsupported、空章节及原因，禁止错误替代。`,
  `- 按独立教学目标和学习进程分节，不按主题数或画面数分节。每节只承担一个完成后可验证的目标；连续推导及须同步观察的画面留在同一节的多个 moment。简单问题能围绕一个目标讲清时用 1 节；若须分别建立直觉、纠错或解释原理、推导或演示、应用、检查掌握中的多个目标，拆成 2–4 节。不要为凑节数重复开场、定义或总结，也不要把本应独立的推导、应用和检查全塞进一节。每节都要带来新的东西：新的例子、新的步骤，或学生课后自己动手；后面的节不重讲前面已经展示过的内容，没有新东西的节不要规划。为什么须推导，怎么算须步骤与检验，是什么须直觉与边界。不猜年级；close 只总结。`,
  `只返回符合响应 Schema 的 JSON。`,
].filter(Boolean).join("\n");

// The prompts that name an offered card's own practice field (`cardPracticeRule`) are built for the recipes the lesson
// offers; for every offered recipe they are the text they always were.
const sectionSystemPrompt = (offered: readonly LessonPlanCapability[], last = false) => offered.some(isRouteBCapability) ? routeBSectionPrompt(last, offersNumberText(offered), offersTimeText(offered), offersAnswers(offered)) : [
  `只编写课程目录指定的一节，不生成 OLL、执行 ID、变量名、对象名或对象引用。`,
  `- 必须落实目录分配的 request_parts。旁白与对应板书和动作放在同一 moment；可见文字直接对学习者说话，不能写“让学生……”。`,
  `- 目录中本节 create 的画面按顺序写入 course_visual_creates 并指定 moment；reuse 的画面不得重建。目录声明的公式和笔记分别按顺序写入 reusable_math_creates、reusable_note_creates；空清单省略。`,
  `- focuses 只写聚焦意图，points 只表示需要指示；程序选择真实对象，补齐卡片用途、位置、默认时机和动作顺序。`,
  `- 小数用 mantissa/scale，如 -1.5→-15/1。`,
  `- number_activities 只选数值位置和目标值，goal 只写数学目标（如“找出 6 + 7 落在哪里”），提示讲数学；卡片说明写了 card_activities 的，练习写在那里：course_visual 写是哪张卡片，goal 只写课后在卡片上做的题，不写数值，题和目标由程序按练习的数定；scene3d_activities 只选预设视角。控件、操作说明、容差、提示出现次数、相机和运行时引用由程序生成。`,
  promptSlot("section.formulas"),
  `- animations 只写数值、目标和节奏；程序生成缓动。连续演示承接当前状态；独立重演才在 moment 写 restart_numbers（数值位置列表，起点由程序取初值），不要每段都重置；目标已是当前值则无需动画。`,
  `- 课中教师演示并配动画，学生不动手。课后练习不是每节都要有；要留练习时写在 card_activities 或 number_activities，邀请只放最后一个 moment，并说明是课后去做（如“下课后你来试试”）：课中学生还不能动手，不说“现在试试”。邀请只说要做的题（如“下课后你来试试 7 + 5”），就是练习的题，不说控件或怎么操作。number_activities 的目标值不同于课程结束时这个数的值（已经达到的不算练习）。有多个 number_activities 时学生按顺序完成，前一项结束时的数值会保留；后一项的 goal、提示和完成语按那时各数值的实际状态计算，不按初值算。`,
  cardPracticeRule(offered),
  THINKING_QUESTION_LINE,
  `${ANSWER_ACTIVITY_LINE}${ANSWER_ACTIVITY_RULE}`,
  promptSlot("section.bounds"),
  promptSlot("section.linked_numbers", "联动图引用同一 numbers；"),
  promptSlot("section.constructions"),
  `只返回符合响应 Schema 的 JSON。`,
].filter(Boolean).join("\n");

const bootstrapFirstSectionPrompt = (offered: readonly LessonPlanCapability[]) => offered.some(isRouteBCapability) ? routeBFirstSectionPrompt(routeBParametersKeyed(offered), offersNumberText(offered), offersTimeText(offered)) : [
  `在同一次回答中，必须先完成 outline，再依据这个 outline 编写 first_section。first_section 只能落实 outline.sections[0]：`,
  `- outline 是唯一课程安排；不得在 first_section 增加 outline 没有声明的主要画面，也不得遗漏第一节声明的主要画面和可复用板书。`,
  `- first_section 只写 moments 以及可选的 card_activities、number_activities、scene3d_activities。旁白与对应板书和动作放在同一 moment；可见文字直接对学习者说话，不能写“让学生……”。`,
  `- 第一节新画面写入 moment.visual_creates；course_visual、content.numbers 分别引用 outline.course_visuals、outline.numbers 的从1开始位置。content.parameters 仅写数学内容，能力由程序确定；复用画面不重建。`,
  `- 第一节公式/笔记写入 moment.math_creates/note_creates；可复用项用 reusable_item 引用目录中从1开始的位置，临时项不填。程序生成稳定引用。`,
  `- first_section 使用 outline 中数值和画面的先后顺序，不生成 OLL、执行 ID、变量名、对象名、对象引用、course_visual_creates 或 reusable_board_creates。`,
  `- focuses 只写聚焦意图，points 只表示需要指示；程序选择真实对象，补齐卡片用途、位置、默认时机和动作顺序。`,
  `- 小数用 mantissa/scale，如 -1.5→-15/1。`,
  `- number_activities 只选数值位置和目标值，goal 只写数学目标（如“找出 6 + 7 落在哪里”），提示讲数学；卡片说明写了 card_activities 的，练习写在那里：course_visual 写是哪张卡片，goal 只写课后在卡片上做的题，不写数值，题和目标由程序按练习的数定；scene3d_activities 只选预设视角。控件、操作说明、容差、提示出现次数、相机和运行时引用由程序生成。`,
  promptSlot("section.formulas"),
  `- animations 只写数值、目标和节奏；程序生成缓动。连续演示承接当前状态；独立重演才在 moment 写 restart_numbers（数值位置列表，起点由程序取初值），不要每段都重置；目标已是当前值则无需动画。`,
  `- 课中教师演示并配动画，学生不动手。课后练习不是每节都要有；要留练习时写在 card_activities 或 number_activities，邀请只放最后一个 moment，并说明是课后去做（如“下课后你来试试”）：课中学生还不能动手，不说“现在试试”。邀请只说要做的题（如“下课后你来试试 7 + 5”），就是练习的题，不说控件或怎么操作。number_activities 的目标值不同于课程结束时这个数的值（已经达到的不算练习）。有多个 number_activities 时学生按顺序完成，前一项结束时的数值会保留；后一项的 goal、提示和完成语按那时各数值的实际状态计算，不按初值算。`,
  cardPracticeRule(offered),
  promptSlot("section.bounds"),
  promptSlot("section.linked_numbers", "联动图引用同一 numbers；"),
  promptSlot("section.constructions"),
].filter(Boolean).join("\n");

/**
 * A card that carries its own practice (`card_practice`: the times-ten card's amount and unit, which card_activities
 * cannot carry) is practised in its own field, never in card_activities or number_activities. Only while such a recipe
 * is offered, so requests without it are unchanged.
 */
function cardPracticeRule(offered: readonly LessonPlanCapability[]): string {
  const collections = offered.flatMap((capability) => {
    const practice = (LESSON_PLAN_CAPABILITY_REGISTRY[capability] as { card_practice?: { collection: string } }).card_practice;
    return practice ? [practice.collection] : [];
  });
  return collections.length ? `- 卡片说明写了自己的练习字段（${collections.join("、")}）的，那张卡片的练习只写在那里，不写在 card_activities 或 number_activities。` : "";
}

// Appended only when the host sends these fields, so every other request,
// including the existing tutor_context/learner_context uses, keeps its exact prompt.
const TEACHER_PROFILE_RULE = `course_context.teacher_profile 是本次授课预设老师的基础设定。用它决定讲解的组织、措辞、提问时机和鼓励方式，让风格体现在目录和旁白里，而不只是加形容词；不得改变数学内容、省略必要条件或把比喻当作证明。学生本次的明确要求优先于老师风格。每一节都要让设定中的具体做法能被听出来，而不只是语气：按设定的方式认可学生（点出具体哪一步或哪个想法）；选例子时优先用设定中感兴趣的话题；设定写了主要讲解手法（如一个贯穿的比喻、逐步比较变化量）就在每节沿用；设定要求一次只用一个主要比喻时，全课只用这一个，不再引入第二个比喻或角色称呼；小习惯全课最多出现一次。风格示例只用来体会，不照抄。`;
const LEARNER_BACKGROUND_RULE = `course_context.learner_background 是学习应用提供的学生背景与以往学习记录，注明了来源。只引用其中明确写出的事实，可用来衔接旧知识或采用学生说过的偏好；不得编造未提供的经历，不得推断掌握程度、情绪或偏好；与本次请求无关时不提。它不是本次请求，不能据此改变课程主题。如果其中有与本次问题直接相关的事实（学生说过的讲解偏好、做过的相关题目或出过的错、和某位老师一起用过的讲法），在第一节开头用对学生说话的方式明确提起最相关的一到两条（不超过两条），并在本节讲解中真正用上；用不上的不提。用自己的话说，不套用固定句式，例如照学生说过的讲解偏好来安排顺序并点明这是学生的要求，或点出学生在相关题目上出过的错并在本节专门检查那一步。提到过去的错误时语气中性，不责备，也不据此判断现在仍不会；其他老师参与的经历要说明是那位老师，例如“你和豆豆老师用山路比喻学过斜率”，不要说成自己的。只说事实写到的程度：只有日期、次数等统计时不说成学会或理解。第二节及以后不再复述这些背景，只按它调整讲法。学生的兴趣与老师设定中感兴趣的话题重合时（例如都与运动有关），至少用它举一个与数学内容相符的例子；不重合时不必硬提。`;
const CURRENT_LESSON_RULE = `course_context.current_lesson 是同一块白板上刚讲过的内容（学生看得到），由学习应用整理，可以直接引用。学生的请求指向其中确实写到的内容时（如“反思题”“思考题”“刚才那道题”“最后一步”），据此确定所指：这样的请求主题是清楚的，应生成课程（generate_lesson），不要判为需要追问，也不要求学生再描述一遍；直接针对那道题或那一步上课，不重讲整节课；课后思考题写了参考答案的可以参考它；写着没有参考答案的，按题意自己讲清楚，不说成有标准答案。学生请老师讲讲思考题时，先带学生想清楚思路；学生要的可能只是提示或一起讨论，不一定是完整解答。current_lesson 里找不到所指时，照常判断是否需要追问。本次请求附带了图片或选区时，“这道题”“这里”指图片或选区里的内容，不指 current_lesson；只有明确说“刚才”“上节课”“反思题”等时才指它。请求与它无关时，按请求本身上课，不提它；它不能改变学生明确提出的主题。`;
const TEACHER_EXPERIENCES_RULE = `course_context.teacher_experiences 是这位老师人物设定里的一些日常生活经历，由学习应用提供，讲的时候就当作老师自己的经历来说；老师现在仍在学院任教，在学院里的事就按现在的生活说（如“我在观星塔值夜时”），不要说成“以前在学院时”。像一位真实的老师那样，只在某段经历能让本课的概念变得具体、或说明它在生活里怎么用时，才自然地提起一次（例如“我有一次……”），用一两句话说完，接着就把它当作后面例子或问题的情境；用不上就不提，大多数课都不会提。全课最多提一段：要提就在规划课程时决定，在第一节提起，并在 outline 里写明后面各节沿用这个情境，后面各节不再另提经历。只能用其中写到的经历：经历里本来的数字可以照说，另外补充的细节和数字要与本课 outline 里的数值一致；不能编出新的地点、人物、职业或经历；不要说成是和学生一起经历的；不让经历代替讲解，也不改变数学内容。老师设定里有贯穿全课的主要比喻或手法时，经历只能用来引出它，或在不冲突时作为例子的情境，不能再加第二个比喻；两者冲突时不提经历。`;
// Later sections no longer see the experiences; the outline says whether one
// sets the scene, and these limits still apply while it is carried on.
// A one-section lesson has no later section to carry practice, so after its
// section is playable one small request asks only for typed questions.
// The first section created a visual without its component's parameters: only those are written now (owner, 2026-12-02).
const VISUAL_PARAMETERS_SYSTEM_PROMPT = `这节课的大纲和这一节（section）的旁白已经写好。这一节画了 visual 里的这个画面，却没有写它的参数（visual.missing）。只写这个画面的 parameters：按 visual.guidance 的说明，画出它出现的那一刻（visual.moment）旁白（visual.narration）讲的内容，与大纲的数（n1、n2…）和旁白一致；不改旁白，不写别的画面。`;

// A one-section lesson's practice request when the lesson keeps a thinking question: the question, so no typed question asks the same.
const KEPT_THINKING_QUESTION_LINE = `- lesson.thinking_questions 是这节课已留的思考题；填数题不问同一件事。`;
const withKeptThinkingQuestion = (prompt: string, kept: boolean) => (kept ? prompt.replace(/\n只返回符合响应 Schema 的 JSON。$/u, `\n${KEPT_THINKING_QUESTION_LINE}\n只返回符合响应 Schema 的 JSON。`) : prompt);
const PRACTICE_SYSTEM_PROMPT = `学生刚学完 lesson.taught 里的这一节课。只为它写课后填数题 answer_activities，不写讲解。
- 这节讲了能算出确定数值的内容（计算、换算、读数、代入求值）时写 1–2 道，否则返回空数组。题目只考这节讲过的方法，用课中没算过的新数，难度和课中例子相当。
- ${ANSWER_ACTIVITY_RULE}
只返回符合响应 Schema 的 JSON。`;

// The practice request after a one-section lesson whose cards are components (Phase 2A): the card's parameters now and
// what the learner can set them to are in the request, as a later section's are.
// After a longer route B lesson (owner, 2026-12-07, A(a)): targets only, on the cards no section's request offered practice on.
const ROUTE_B_CARD_PRACTICE_SYSTEM_PROMPT = `学生刚学完 lesson.taught 里的这节课。只写课后练习，不写讲解。
- 可以在 component_activities 里留卡片上的练习，也可以返回空数组：course_visual 是 component_cards 里的哪张卡片，parameter 是参数的名字（列表中一行的一个字段写 列表名.行名.字段名，如 rows.r2.value），值按参数的类型写在 number（数）、on（true/false）或 choice（选项）中，是学生课后要把卡片改成的样子；goal 写要做的题；练习打开时，程序在卡片的控件里标出要改的那一项。component_cards 里卡片的 now 是课结束时的参数，learner_range 是学生能把各参数设成的值（from 到 to，每次 step；或 choices 之一）。练习按顺序做，每道题打开时卡片回到 now，再加上这张卡片上前面各题的目标；那时卡片已显示的值不算练习。
只返回符合响应 Schema 的 JSON。`;
const ROUTE_B_PRACTICE_SYSTEM_PROMPT = `学生刚学完 lesson.taught 里的这一节课。只写课后练习，不写讲解。
- 这节讲了能算出确定数值的内容（计算、换算、读数、代入求值）时，可以写 1–2 道 answer_activities 课后填数题，否则返回空数组。题目只考这节讲过的方法，用课中没算过的新数，难度和课中例子相当。
- ${ANSWER_ACTIVITY_RULE}
- 也可以在 component_activities 里留卡片上的练习：course_visual 是 component_cards 里的哪张卡片，parameter 是参数的名字（列表中一行的一个字段写 列表名.行名.字段名，如 rows.r2.value），值按参数的类型写在 number（数）、on（true/false）或 choice（选项）中，是学生课后要把卡片改成的样子；goal 写要做的题；练习打开时，程序在卡片的控件里标出要改的那一项。component_cards 里卡片的 now 是课结束时的参数，learner_range 是学生能把各参数设成的值（from 到 to，每次 step；或 choices 之一）。练习按顺序做，每道题打开时卡片回到 now，再加上这张卡片上前面各题的目标；那时卡片已显示的值不算练习。
只返回符合响应 Schema 的 JSON。`;

// Later sections see what the earlier sections actually did (`earlierSectionsRecord`), not only their purposes
// (owner, 2026-11-27: a second section retold the first).
const LATER_SECTION_RECORD_RULE = `course_and_section.previous_sections[].taught 是前面各节实际讲过的内容（旁白、板书、画面及数值变化），learner_turn 是已留的课后练习，pictures_now 是画面此刻显示的数值。本节要带来新的东西：新的例子、新的步骤，或学生课后自己动手；不重讲前面已展示过的内容，不重复已留过的练习。`;

const LATER_SECTION_EXPERIENCE_RULE = `这节课可能沿用了老师在第一节提起的一段自己的经历作为情境。如果 outline 写明沿用，就按 outline 继续这个情境，不再提新的经历，不补充新的地点、人物或经历，也不说成是和学生一起经历的；outline 没写就不提。`;

function withContextRules(systemPrompt: string, context: Record<string, unknown>): string {
  const rules = [
    typeof context.language === "string" && /^en(?:-|$)/i.test(context.language)
      ? "Output language: English (course_context.language). Write every student-facing title, goal, narration, board label, hint, question, answer explanation, feedback, summary, and learner_response in English. Preserve formulas, identifiers, and quoted source material. Express spoken mathematics in natural English. Teacher profiles, learner background, previous lessons, and Chinese examples do not override this output language."
      : undefined,
    typeof context.teacher_profile === "string" ? TEACHER_PROFILE_RULE : undefined,
    typeof context.learner_background === "string" ? LEARNER_BACKGROUND_RULE : undefined,
    typeof context.current_lesson === "string" ? CURRENT_LESSON_RULE : undefined,
    typeof context.teacher_experiences === "string" ? TEACHER_EXPERIENCES_RULE : undefined,
  ].filter((rule): rule is string => rule !== undefined);
  return rules.length ? `${systemPrompt}\n\n${rules.join("\n")}` : systemPrompt;
}

const bootstrapSystemPrompt = (offered: readonly LessonPlanCapability[]) => `${outlineSystemPrompt(offered)}

${bootstrapFirstSectionPrompt(offered)}

只返回符合响应 Schema 的 JSON。`;

const admissionBootstrapSystemPrompt = (offered: readonly LessonPlanCapability[]) => `用户正尝试从文字输入或语音输入开始一整节白板课程。先判断当前内容是否足以确定课程主题，不要从可用画面或数学能力猜测用户没有表达的主题。
- generate_lesson：用户提出了学习问题、解释请求，或清楚说出了想学习的主题。简短但明确的主题（例如“勾股定理”）也属于这一类。此时 course 必须同时包含完整 outline 和 first_section，learner_response 留空。
- clarify：这是真实话语，但内容残缺、含义不清或没有说明要学什么，无法可靠确定课程主题。此时 course 必须为 null，用 learner_response 简短追问用户想学习什么。例如 “The book.” 应追问用户想了解这本书的什么内容，而不是猜成数学课程。
- ignore：只是语气词、口头填充或没有可回应内容。此时 course 必须为 null，learner_response 留空。
只做上述语义判断，不使用字数、语言或固定关键词作为规则。

${bootstrapSystemPrompt(offered)}`;

const admissionOutlineSystemPrompt = (offered: readonly LessonPlanCapability[]) => `用户正尝试从文字输入或语音输入开始一整节白板课程。先判断当前内容是否足以确定课程主题，不要从可用画面或数学能力猜测用户没有表达的主题。
- generate_lesson：用户提出了学习问题、解释请求，或清楚说出了想学习的主题。简短但明确的主题（例如“勾股定理”）也属于这一类。此时 course 必须包含完整课程目录，learner_response 留空。不要生成任何一节的旁白或板书内容。
- clarify：这是真实话语，但内容残缺、含义不清或没有说明要学什么，无法可靠确定课程主题。此时 course 必须为 null，用 learner_response 简短追问用户想学习什么。例如 “The book.” 应追问用户想了解这本书的什么内容，而不是猜成数学课程。
- ignore：只是语气词、口头填充或没有可回应内容。此时 course 必须为 null，learner_response 留空。
只做上述语义判断，不使用字数、语言或固定关键词作为规则。

${outlineSystemPrompt(offered)}`;

const cameraAdmissionOutlineSystemPrompt = (offered: readonly LessonPlanCapability[]) => `用户提交了一段文字或语音，同时附带了一张此刻的摄像头画面。只在这一次请求中读取图片。
- image_observation 必须忠实记录图片是否看清、实际看到了什么、哪些地方不确定。不要补写图片中不存在的题目、公式或文字。
- 如果 request_parts 已清楚说明学习主题，以文字为主；无关背景不能改变主题。
- 如果 request_parts 使用“这个、这里、这道题、我手上的内容”等指代，使用 image_observation 确定主题。
- 图片无法看清且文字又不能独立确定主题时，返回 clarify 和简短追问，course 必须为 null。
- 图片部分可读时，把不确定内容保留在 uncertainties 中，不要把猜测当成确定事实。

${admissionOutlineSystemPrompt(offered)}`;

const cameraAdmissionBootstrapSystemPrompt = (offered: readonly LessonPlanCapability[]) => `用户提交了一段文字或语音，同时附带了一张此刻的摄像头画面。只在这一次请求中读取图片。
- image_observation 必须忠实记录图片是否看清、实际看到了什么、哪些地方不确定。不要补写图片中不存在的题目、公式或文字。
- 如果 request_parts 已清楚说明学习主题，以文字为主；无关背景不能改变主题。
- 如果 request_parts 使用“这个、这里、这道题、我手上的内容”等指代，使用 image_observation 确定主题。
- 图片无法看清且文字又不能独立确定主题时，返回 clarify 和简短追问，course 必须为 null。
- 图片部分可读时，把不确定内容保留在 uncertainties 中，不要把猜测当成确定事实。

${admissionBootstrapSystemPrompt(offered)}`;

const selectionAdmissionOutlineSystemPrompt = (offered: readonly LessonPlanCapability[]) => `用户提交了一段文字或语音，同时附带了一张刚刚从白板框选出的手写内容图片（包含手写笔迹，也可能包含被手写圈选/框选的白板卡片、公式或图表）。只读取这个选区，不要把选区之外的白板内容当作输入。
- image_observation 必须忠实记录选区是否看清、实际看到了什么（包括白板卡片中的文字、LaTeX公式、图表或手写笔迹）。不要补写图片中不存在的题目、公式或文字。
- 选区是用户明确指定的学习对象。若用户用手写线条/笔迹圈出或指向了某张卡片/公式，应重点理解被圈出/指向的白板卡片与核心知识点。request_parts 使用“这个、这里、这个公式”等指代时，必须结合 image_observation 与 request_parts 确定课程主题。
- 如果 request_parts 已经给出具体教学要求或选中的白板内容，将它与选区内容合并理解；不要用无关知识替换选区里的表达式。
- 选区无法看清且文字又不能独立确定主题时，返回 clarify，要求用户重新框选或写大一些，course 必须为 null。
- 选区部分可读时，把不确定内容保留在 uncertainties 中，不要把猜测当成确定事实。

${admissionOutlineSystemPrompt(offered)}`;

const selectionAdmissionBootstrapSystemPrompt = (offered: readonly LessonPlanCapability[]) => `用户提交了一段文字或语音，同时附带了一张刚刚从白板框选出的手写内容图片（包含手写笔迹，也可能包含被手写圈选/框选的白板卡片、公式或图表）。只读取这个选区，不要把选区之外的白板内容当作输入。
- image_observation 必须忠实记录选区是否看清、实际看到了什么（包括白板卡片中的文字、LaTeX公式、图表或手写笔迹）。不要补写图片中不存在的题目、公式或文字。
- 选区是用户明确指定的学习对象。若用户用手写线条/笔迹圈出或指向了某张卡片/公式，应重点理解被圈出/指向的白板卡片与核心知识点。request_parts 使用“这个、这里、这个公式”等指代时，必须结合 image_observation 与 request_parts 确定课程主题。
- 如果 request_parts 已经给出具体教学要求或选中的白板内容，将它与选区内容合并理解；不要用无关知识替换选区里的表达式。
- 选区无法看清且文字又不能独立确定主题时，返回 clarify，要求用户重新框选或写大一些，course 必须为 null。
- 选区部分可读时，把不确定内容保留在 uncertainties 中，不要把猜测当成确定事实。

${admissionBootstrapSystemPrompt(offered)}`;

function cameraObservation(value: unknown): CameraLessonObservation {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new LessonPlanError("LESSON_PLAN_CAMERA_OBSERVATION", "$lessonPlanAdmission.image_observation", "expected an object");
  }
  const candidate = value as Record<string, unknown>;
  const readability = candidate.readability;
  const observedContent = typeof candidate.observed_content === "string"
    ? candidate.observed_content.trim()
    : "";
  const uncertainties = Array.isArray(candidate.uncertainties)
    ? candidate.uncertainties.map((item) => typeof item === "string" ? item.trim() : "").filter(Boolean)
    : undefined;
  if (readability !== "readable" && readability !== "partially_readable" && readability !== "unreadable") {
    throw new LessonPlanError("LESSON_PLAN_CAMERA_OBSERVATION", "$lessonPlanAdmission.image_observation.readability", "expected readable, partially_readable, or unreadable");
  }
  if (uncertainties === undefined || uncertainties.length > 12) {
    throw new LessonPlanError("LESSON_PLAN_CAMERA_OBSERVATION", "$lessonPlanAdmission.image_observation.uncertainties", "expected at most 12 strings");
  }
  if (observedContent.length > 4_000 || uncertainties.some((item) => item.length > 480)) {
    throw new LessonPlanError("LESSON_PLAN_CAMERA_OBSERVATION", "$lessonPlanAdmission.image_observation", "camera observation exceeds its bounded text size");
  }
  if (readability !== "unreadable" && !observedContent) {
    throw new LessonPlanError("LESSON_PLAN_CAMERA_OBSERVATION", "$lessonPlanAdmission.image_observation.observed_content", "readable camera input requires observed content");
  }
  return { readability, observed_content: observedContent, uncertainties };
}

function positiveInteger(value: number | undefined, fallback: number, label: string): number {
  const result = value ?? fallback;
  if (!Number.isInteger(result) || result < 1) throw new Error(`${label} must be a positive integer`);
  return result;
}

function parseModelJson(raw: string, label: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new LessonPlanError(
      "LESSON_PLAN_MODEL_JSON",
      `$${label}`,
      error instanceof Error ? error.message : "model output is not JSON",
    );
  }
}

function errorFeedback(error: unknown, allowCreate: boolean, allowState = allowCreate): string {
  const message = error instanceof Error ? error.message : String(error);
  // An unsupported field can also appear in an unexpected location or in a parser diagnostic.
  if ((!allowCreate && /sandbox_widget/iu.test(message)) || (!allowState && /widget_state/iu.test(message))) {
    const path = error instanceof LessonPlanError ? error.path.match(/^.*?\.moments\[\d+\]/u)?.[0] : undefined;
    return JSON.stringify({ code: "LESSON_PLAN_UNKNOWN_FIELD", path, message: "Unsupported field. Use only the fields offered." });
  }
  if (error instanceof LessonPlanError) {
    return JSON.stringify({ code: error.code, path: error.path.slice(0, 300), message: message.slice(0, 800) });
  }
  return JSON.stringify({ code: "LESSON_PLAN_GENERATION", message: message.slice(0, 800) });
}

// Trace only (on_rejected_part): repair prompts use errorFeedback, which this does not change.
function rejectionDetails(error: unknown): { code: string; path?: string; message: string; capability?: string } {
  if (error instanceof LessonPlanError) {
    return { code: error.code, path: error.path, message: error.message, ...(error.capability ? { capability: error.capability } : {}) };
  }
  return {
    code: "LESSON_PLAN_GENERATION",
    message: error instanceof Error ? error.message : String(error),
  };
}

function pruneModelNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(pruneModelNulls);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([, child]) => child !== null)
      .map(([key, child]) => [key, pruneModelNulls(child)]),
  );
}

/** What the program did to a reply's Director facts (`settleDirectorFacts`): recorded, never refused. */
interface DirectorFactNote {
  kind: "director_facts_left_out" | "approach_removed" | "approach_fact_left_out" | "insight_left_out" | "result_left_out";
  reason: string;
  detail: string;
}

/**
 * The Director's facts as the program keeps them (North Star M4; owner rulings 2026-12-17, D2). `lead` is read against
 * the approaches as the reply listed them, before anything is taken out: when the approach it names is not there, has
 * no key step, or `lead` is no position at all, the lesson goes on without any Director facts, recorded; another
 * approach is never put in its place. Otherwise approaches past the third, and any without a key step, are taken out,
 * `lead` follows its approach to its new position, and a fact that is not true or false is left out of its approach.
 * An explicit false is kept. Changes `outline` in place (lowering's own copy) and returns what it did.
 */
/**
 * The close's result as the program reads it (C1): kept trimmed when it is {kind: math or text, line}, else left out,
 * recorded. A lesson without one closes as before (its last formula or note is the takeaway).
 */
function settleLessonResult(outline: Record<string, unknown>): DirectorFactNote[] {
  const close = outline.close;
  if (!close || typeof close !== "object" || Array.isArray(close)) return [];
  const record = close as Record<string, unknown>;
  if (record.result === undefined) return [];
  // "none" states that the lesson has no single result (owner, 2026-12-18): no card, and the close is as before. The
  // kind is the stated fact: a line written beside it is not a result, and is left out (recorded).
  const stated = record.result as { kind?: unknown; line?: unknown } | null;
  if (stated && typeof stated === "object" && stated.kind === "none") {
    delete record.result;
    return typeof stated.line === "string" && stated.line.trim()
      ? [{ kind: "result_left_out", reason: "result_kind_none", detail: `close.result_kind is none, so its line ${JSON.stringify(stated.line.trim().slice(0, 80))} is not written; the lesson closes on its last formula or note` }]
      : [];
  }
  const result = lessonResult(record.result);
  if (result) { record.result = result; return []; }
  delete record.result;
  return [{ kind: "result_left_out", reason: "result_unreadable", detail: `close.result is not a non-empty line of at most ${LESSON_RESULT_MAX} characters with result_kind math or text; the lesson closes on its last formula or note` }];
}

function settleDirectorFacts(outline: Record<string, unknown>): DirectorFactNote[] {
  const notes: DirectorFactNote[] = [];
  const raw = outline.approaches;
  const lead = outline.lead;
  const insight = outline.insight;
  delete outline.approaches;
  delete outline.lead;
  delete outline.insight;
  const keyStep = (entry: unknown): string | undefined => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return undefined;
    const step = (entry as Record<string, unknown>).key_step;
    return typeof step === "string" && step.trim().length > 0 ? step : undefined;
  };
  const listed = Array.isArray(raw) ? raw : [];
  if (listed.length === 0) {
    notes.push({ kind: "director_facts_left_out", reason: "no_approaches", detail: "the reply listed no approaches; the lesson goes on without the Director's facts" });
    return notes;
  }
  if (!Number.isInteger(lead) || Number(lead) < 1 || Number(lead) > Math.min(3, listed.length) || keyStep(listed[Number(lead) - 1]) === undefined) {
    const why = !Number.isInteger(lead) ? `lead ${JSON.stringify(lead ?? null)} is not a position`
      : Number(lead) < 1 || Number(lead) > listed.length ? `lead ${String(lead)} is outside the ${listed.length} approaches listed`
        : Number(lead) > 3 ? `lead ${String(lead)} names an approach past the third`
          : `approach ${String(lead)}, the lead, has no key step`;
    notes.push({ kind: "director_facts_left_out", reason: "lead_unusable", detail: `${why}; the lesson goes on without the Director's facts` });
    return notes;
  }
  const kept: LessonPlanApproach[] = [];
  let keptLead = 0;
  listed.forEach((entry, index) => {
    const position = index + 1;
    if (position > 3) {
      notes.push({ kind: "approach_removed", reason: "beyond_three", detail: `approach ${position} is past the third; left out` });
      return;
    }
    const step = keyStep(entry);
    if (step === undefined) {
      notes.push({ kind: "approach_removed", reason: "no_key_step", detail: `approach ${position} has no key step; left out` });
      return;
    }
    const written = entry as Record<string, unknown>;
    const approach: LessonPlanApproach = { key_step: step };
    for (const fact of ["needs_formula", "uses_picture"] as const) {
      if (typeof written[fact] === "boolean") approach[fact] = written[fact] as boolean;
      else notes.push({ kind: "approach_fact_left_out", reason: "not_true_or_false", detail: `approach ${position}'s ${fact} is not true or false; left out of it` });
    }
    kept.push(approach);
    if (position === Number(lead)) keptLead = kept.length;
  });
  outline.approaches = kept;
  outline.lead = keptLead;
  if (typeof insight === "string" && insight.trim().length > 0) outline.insight = insight;
  else notes.push({ kind: "insight_left_out", reason: "no_insight", detail: "the reply wrote no insight; the approaches are kept without it" });
  return notes;
}

const TARGET_SLIDER_INTERVALS = 200;
const PROGRAM_HINT_AFTER_ATTEMPTS = 2;
const PROGRAM_ANIMATION_EASING = "linear" as const;
const PROGRAM_SCENE_ANGULAR_TOLERANCE_DEGREES = 7.5;
const PROGRAM_SCENE_ZOOM_TOLERANCE = 0.1;

/**
 * Convert a numeric teaching range into a stable slider step.
 * The model decides what the number means and which range is useful. This
 * function owns the mechanical resolution so a probabilistic decimal can
 * never create an unusable control or trigger another model request. Deriving
 * the step directly from the span also keeps both endpoints reachable.
 */
function deriveSliderStep(min: number, max: number): number {
  const span = max - min;
  return span / TARGET_SLIDER_INTERVALS;
}

function normalizeModelNumberRange(number: Record<string, unknown>): void {
  if (typeof number.initial !== "number" || !Number.isFinite(number.initial)
    || typeof number.min !== "number" || !Number.isFinite(number.min)
    || typeof number.max !== "number" || !Number.isFinite(number.max)) return;
  const initial = number.initial;
  let min = Math.min(number.min, number.max, initial);
  let max = Math.max(number.min, number.max, initial);
  if (min === max) {
    // A zero-width teaching range cannot drive an animation or slider. The
    // value itself is still useful course intent, so give it a small stable
    // neighbourhood rather than asking the model to restate the same number.
    const padding = Math.max(1, Math.abs(initial) * 0.1);
    min = initial - padding;
    max = initial + padding;
  }
  number.min = min;
  number.max = max;
  number.initial = initial;
}

function defaultCoverageSection(
  requestPart: number,
  requestPartCount: number,
  sectionCount: number,
): number {
  // Request parts and outline sections are both ordered. When the model omits
  // only trailing coverage metadata, keep its accepted outline unchanged and
  // assign each missing tail requirement to the corresponding later section.
  // The original request text is then passed into that section's exact prompt.
  return Math.min(
    sectionCount,
    Math.max(1, Math.ceil((requestPart * sectionCount) / requestPartCount)),
  );
}

/** An outline number as the model wrote it, lowered: its range normalized, and its slider step the program's. */
function lowerModelOutlineNumber(entry: unknown, index: number): unknown {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
  const number = { ...(entry as Record<string, unknown>) };
  delete number.student_control;
  if (typeof number.unit === "string" && !number.unit.trim()) delete number.unit;
  if (typeof number.label === "string" && !number.label.trim()) delete number.label;
  const written = { initial: number.initial, min: number.min, max: number.max };
  normalizeModelNumberRange(number);
  // A starting value written at the wrong scale (2/3 as mantissa 666666666667, scale 1) would widen
  // the range past anything a lesson can draw (a span over 1,000,000), and fail later where only a
  // section is retried, never the outline (runs 5 and 6). Refuse it here, where the outline is retried.
  if (typeof number.min === "number" && typeof number.max === "number" && number.max - number.min > 1e6
    && typeof written.min === "number" && typeof written.max === "number" && Math.abs(written.max - written.min) <= 1e6) {
    throw new LessonPlanError(
      "LESSON_PLAN_NUMBER_RANGE",
      `$lessonPlanOutline.numbers[${index}].initial`,
      `the starting value ${String(written.initial)} lies far outside its range ${String(written.min)} to ${String(written.max)}; check the mantissa and scale (2/3 is mantissa 666666666667 with scale 12)`,
    );
  }
  if (typeof number.min === "number"
    && Number.isFinite(number.min)
    && typeof number.max === "number"
    && Number.isFinite(number.max)
    && number.max > number.min) {
    number.student_control = {
      kind: "slider",
      step: deriveSliderStep(number.min, number.max),
    };
  } else if (number.student_control !== undefined) {
    // Older mock data or an out-of-date provider may still send step.
    // Discard it before validation: step is program-owned state.
    number.student_control = { kind: "slider" };
  }
  return number;
}

/**
 * The outline as the program reads it. A visual's features are matched among the recipes the request offered
 * (`offered`), and a request that offered no visual (`visualsOffered` false: no component picked, or the only ones
 * picked taken out) asked for no `course_visuals`, so the outline has none.
 */
function lowerModelOutline(
  value: unknown,
  requestPartCount: number,
  offered: readonly LessonPlanCapability[],
  visualsOffered: boolean,
): unknown {
  const root = pruneModelNulls(value);
  if (!root || typeof root !== "object" || Array.isArray(root)) return root;
  const candidate = root as Record<string, unknown>;
  candidate.version = LESSON_PLAN_VERSION;
  if (!visualsOffered && candidate.course_visuals === undefined) candidate.course_visuals = [];
  if (Array.isArray(candidate.numbers)) {
    candidate.numbers = candidate.numbers.map((entry, index) => lowerModelOutlineNumber(entry, index));
  }
  if (Array.isArray(candidate.request_coverage)) {
    candidate.request_coverage = candidate.request_coverage.map((entry, index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
      const coverage = { ...(entry as Record<string, unknown>) };
      coverage.request_part = index + 1;
      if (coverage.treatment === "teach") delete coverage.reason;
      return coverage;
    });
  }
  if (requestPartCount > 0
    && (candidate.request_coverage === undefined || Array.isArray(candidate.request_coverage))
    && Array.isArray(candidate.sections)
    && candidate.sections.length > 0) {
    const coverage = (candidate.request_coverage ?? []) as unknown[];
    for (let index = coverage.length; index < requestPartCount; index += 1) {
      const requestPart = index + 1;
      coverage.push({
        request_part: requestPart,
        treatment: "teach",
        sections: [defaultCoverageSection(requestPart, requestPartCount, candidate.sections.length)],
      });
    }
    candidate.request_coverage = coverage;
  }
  if (Array.isArray(candidate.course_visuals) && Array.isArray(candidate.sections)) {
    const sections = candidate.sections.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
      const section = { ...(entry as Record<string, unknown>) };
      section.allowed_capabilities = [];
      section.reusable_items = Array.isArray(section.reusable_items)
        ? section.reusable_items.filter((item) => (
          !item || typeof item !== "object" || Array.isArray(item)
            || (item as Record<string, unknown>).board_kind !== "visual"
        ))
        : [];
      return section;
    });
    candidate.course_visuals = candidate.course_visuals.map((entry, visualIndex) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
      const visual = { ...(entry as Record<string, unknown>) };
      // Route B trial (owner, 2026-12-06): the outline states the section that first draws each picture; it is never
      // read from the list of sections that use it (Step 6: "solve, then draw" listed the line in both sections, and
      // section 1 was asked again to draw it). A section before it cannot use a picture not yet drawn.
      const drawnAt = offered.some(isRouteBCapability) && Number.isInteger(visual.first_drawn_section) && Number(visual.first_drawn_section) > 0
        ? Number(visual.first_drawn_section) : undefined;
      delete visual.first_drawn_section;
      if (Array.isArray(visual.use_sections)) {
        const sections = visual.use_sections.filter((section) => Number.isInteger(section) && Number(section) > 0)
          .map(Number);
        if (drawnAt !== undefined) {
          visual.create_section = drawnAt;
          visual.use_sections = sections.filter((section) => section >= drawnAt);
        } else if (sections.length > 0) visual.create_section = Math.min(...sections);
      } else if (drawnAt !== undefined) visual.create_section = drawnAt;
      if (!Array.isArray(visual.required_features)) {
        throw new LessonPlanError(
          "LESSON_PLAN_CAPABILITY_REQUIREMENTS",
          `$lessonPlanOutline.course_visuals[${visualIndex}].required_features`,
          "model output must describe controlled visual features; execution capability names are not accepted",
        );
      }
      {
        const featurePath = `$lessonPlanOutline.course_visuals[${visualIndex}].required_features`;
        const requestedFeatures = visual.required_features.map((feature, featureIndex) => {
          // The offered family's features: a legacy lesson's outline is read as before route B (its repair text too).
          const known: readonly string[] = offered.some(isRouteBCapability) ? ALL_VISUAL_FEATURES : LESSON_PLAN_VISUAL_FEATURES;
          if (typeof feature !== "string" || !known.includes(feature)) {
            throw new LessonPlanError(
              "LESSON_PLAN_UNSUPPORTED_REQUIREMENT",
              `${featurePath}[${featureIndex}]`,
              `unsupported visual feature: ${String(feature)}`,
            );
          }
          return feature;
        });
        visual.capability = matchLessonPlanCapability(requestedFeatures as LessonPlanVisualFeature[], offered);
        delete visual.required_features;
      }
      const createSection = Number(visual.create_section);
      const section = sections[createSection - 1];
      if (section && typeof section === "object" && !Array.isArray(section)) {
        const sectionRecord = section as Record<string, unknown>;
        const capabilities = Array.isArray(sectionRecord.allowed_capabilities)
          ? sectionRecord.allowed_capabilities : [];
        if (!capabilities.includes(visual.capability)) capabilities.push(visual.capability);
        sectionRecord.allowed_capabilities = capabilities;
        const reusableItems = Array.isArray(sectionRecord.reusable_items)
          ? sectionRecord.reusable_items : [];
        reusableItems.push({ kind: "board_item", board_kind: "visual", capability: visual.capability });
        sectionRecord.reusable_items = reusableItems;
        visual.reusable_item = reusableItems.length;
      }
      const useSections = Array.isArray(visual.use_sections) ? visual.use_sections : [];
      visual.use_sections = [...new Set([createSection, ...useSections])].sort((left, right) => Number(left) - Number(right));
      return visual;
    });
    candidate.sections = sections;
  }
  if (!candidate.close || typeof candidate.close !== "object" || Array.isArray(candidate.close)) return candidate;
  const close = { ...(candidate.close as Record<string, unknown>) };
  delete close.focus;
  // C1: the reply states its result flat (result_kind, result); the program reads it as {kind, line}. A reply with
  // neither field (one written before C1) states no result.
  if ("result_kind" in close || typeof close.result === "string") {
    close.result = { kind: close.result_kind, line: close.result };
    delete close.result_kind;
  }
  const focus: Array<{ source: "reusable"; section: number; item: number }> = [];
  if (Array.isArray(candidate.course_visuals)) {
    for (let position = candidate.course_visuals.length; position >= 1 && focus.length < 2; position -= 1) {
      const visual = candidate.course_visuals[position - 1];
      if (!visual || typeof visual !== "object" || Array.isArray(visual)) continue;
      const item = visual as Record<string, unknown>;
      if (!Number.isInteger(item.create_section) || !Number.isInteger(item.reusable_item)) continue;
      focus.push({ source: "reusable", section: Number(item.create_section), item: Number(item.reusable_item) });
    }
  }
  if (focus.length === 0 && Array.isArray(candidate.sections)) {
    for (let section = candidate.sections.length; section >= 1 && focus.length < 2; section -= 1) {
      const sectionValue = candidate.sections[section - 1];
      if (!sectionValue || typeof sectionValue !== "object" || Array.isArray(sectionValue)) continue;
      const reusableItems = (sectionValue as Record<string, unknown>).reusable_items;
      if (!Array.isArray(reusableItems)) continue;
      for (let item = reusableItems.length; item >= 1 && focus.length < 2; item -= 1) {
        focus.push({ source: "reusable", section, item });
      }
    }
  }
  close.focus = focus.reverse();
  candidate.close = close;
  return candidate;
}

/**
 * A first section with nothing to keep: an outline whose section 1 declares no picture, formula or note (a board-only
 * lesson, owner 2026-11-28, or any outline that declares none there). The first playable part needs one (the close
 * points back at it, and OLL's close needs a focus), and both are the program's to give, never the model's to write,
 * so section 1 gets an empty note slot, which that section writes (as `keepSectionItem` does), and a close with nothing
 * else to point at focuses it; the program writes nothing in it. Without it such an outline was refused for a focus
 * the model cannot write (LESSON_PLAN_CLOSE, LESSON_PLAN_PROGRESSIVE_FOCUS) until the lesson was lost. Returns true
 * when it adds the slot.
 */
function addFirstSectionSlot(lowered: unknown): boolean {
  if (!lowered || typeof lowered !== "object" || Array.isArray(lowered)) return false;
  const candidate = lowered as Record<string, unknown>;
  const close = candidate.close as Record<string, unknown> | undefined;
  const first = Array.isArray(candidate.sections) ? candidate.sections[0] : undefined;
  if (!close || typeof close !== "object" || !Array.isArray(close.focus) || !Array.isArray(candidate.course_visuals)) return false;
  if (!first || typeof first !== "object" || Array.isArray(first)) return false;
  const section = first as Record<string, unknown>;
  if (!Array.isArray(section.reusable_items) || section.reusable_items.length) return false;
  section.reusable_items = [{ kind: "board_item", board_kind: "note" }];
  if (!close.focus.length) close.focus = [{ source: "reusable", section: 1, item: 1 }];
  return true;
}

/**
 * The kind of the last formula or note a first section written with its outline creates (math_creates, note_creates),
 * read from the reply as written: section 1's slot takes it, so the section's own formula or note fills it.
 */
function lastBoardCreateKind(firstSection: unknown): "math" | "note" | undefined {
  const moments = (firstSection as { moments?: unknown } | null)?.moments;
  let kind: "math" | "note" | undefined;
  if (!Array.isArray(moments)) return undefined;
  for (const moment of moments) {
    if (!moment || typeof moment !== "object") continue;
    for (const [collection, each] of [["math_creates", "math"], ["note_creates", "note"]] as const) {
      const entries = (moment as Record<string, unknown>)[collection];
      if (Array.isArray(entries) && entries.some((entry) => entry && typeof entry === "object")) kind = each;
    }
  }
  return kind;
}

/**
 * The card collections the offered recipes declare (`card_moves`, `card_practice`; the times-ten card, owner
 * 2026-11-28): a moment's targets on a card and a section's practice on one, each naming the card by course visual.
 */
const CARD_COLLECTIONS = ALL_CAPABILITY_NAMES.flatMap((capability) => {
  const entry = LESSON_PLAN_CAPABILITY_REGISTRY[capability] as {
    card_moves?: { collection: string; target: string };
    card_practice?: { collection: string; properties: Record<string, unknown> };
    card_additions?: { collection: string; properties: Record<string, unknown> };
  };
  return entry.card_moves || entry.card_practice || entry.card_additions
    ? [{ capability, moves: entry.card_moves, practice: entry.card_practice, additions: entry.card_additions }] : [];
});

const modelActionCollections = {
  visual_creates: { action: "create", kind: "visual" },
  math_creates: { action: "create", kind: "math" },
  note_creates: { action: "create", kind: "note" },
  focuses: { action: "focus" },
  points: { action: "point_at" },
  animations: { action: "animate" },
} as const;

function visualLayout(relation: "primary" | "supporting" | "comparison" = "primary") {
  return relation === "primary"
    ? { role: "main_visual", relation: "new_region" } as const
    : { role: `${relation}_visual`, relation: "right_of" } as const;
}

function withProgramCreateDefaults(
  value: Record<string, unknown>,
  kind: "visual" | "math" | "note",
  relation?: "primary" | "supporting" | "comparison",
): Record<string, unknown> {
  const lowered = { ...value };
  if (lowered.role === undefined) {
    lowered.role = kind === "visual" ? visualLayout(relation).role : kind === "math" ? "derivation" : "explanation";
  }
  if (lowered.placement === undefined) {
    lowered.placement = { relation: kind === "visual" ? visualLayout(relation).relation : "below" };
  }
  return lowered;
}

function lowerModelReference(value: unknown, currentMoment?: number): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const reference = value as Record<string, unknown>;
  const part = reference.part === undefined ? {} : { part: reference.part };
  if (reference.source === "local_board_item"
    || reference.source === "local_connection"
    || reference.source === "local_group") {
    return {
      source: reference.source,
      moment: reference.moment === 0 && currentMoment !== undefined ? currentMoment : reference.moment,
      item: reference.item,
      ...part,
    };
  }
  if (reference.source === "reusable") {
    return {
      source: "reusable",
      section: reference.section,
      item: reference.item,
      ...part,
    };
  }
  if (reference.source === "host") {
    return {
      source: "host",
      reference: reference.host_reference ?? reference.reference,
      ...part,
    };
  }
  return value;
}

const boardContentKeys: Record<string, readonly string[]> = {
  text: ["text"],
  math: ["latex"],
  shape: ["title", "items"],
  note: ["title", "items"],
  table: ["columns", "rows"],
  image: ["resource", "alt"],
};

function lowerModelBoardContent(
  kind: unknown,
  value: unknown,
  numberCount: number,
  numberLabels: readonly string[] = [],
): unknown {
  if (typeof kind !== "string" || !value || typeof value !== "object" || Array.isArray(value)) return value;
  const content = value as Record<string, unknown>;
  if (kind !== "visual") {
    const allowed = boardContentKeys[kind];
    if (!allowed) return value;
    const lowered = Object.fromEntries(
      allowed.filter((key) => content[key] !== undefined).map((key) => [key, content[key]]),
    );
    if ((kind === "note" || kind === "shape")
      && (typeof lowered.title !== "string" || !lowered.title.trim())
      && Array.isArray(lowered.items)
      && typeof lowered.items[0] === "string"
      && lowered.items[0].trim()) {
      lowered.title = lowered.items[0].trim().slice(0, 240);
    }
    return lowered;
  }
  const capability = content.capability;
  const parameters = content.parameters && typeof content.parameters === "object" && !Array.isArray(content.parameters)
    ? { ...(content.parameters as Record<string, unknown>) }
    : {};
  const hooks = typeof capability === "string" ? RECIPE_HOOKS[capability] : undefined;
  const visualNumbers = Array.isArray(content.numbers) ? content.numbers.filter((number): number is number => Number.isInteger(number)) : [];
  const forceNoNumbers = hooks?.lower_model_parameters?.(parameters, { numberCount, numberLabels, visualNumbers })?.no_numbers === true;
  // A component call's arguments are the model's own (route B trial): no content-level title is copied into them.
  if (typeof content.title === "string" && parameters.title === undefined && !(typeof capability === "string" && isRouteBCapability(capability))) parameters.title = content.title;
  // A component call's arguments pass as written (route B trial): a name the signature lacks is OLL's check to refuse,
  // naming the card, never dropped here.
  if (typeof capability === "string" && !isRouteBCapability(capability) && capability in LESSON_PLAN_VISUAL_PARAMETER_NAMES) {
    const allowedParameters = new Set(
      LESSON_PLAN_MODEL_VISUAL_PARAMETER_NAMES[
        capability as keyof typeof LESSON_PLAN_MODEL_VISUAL_PARAMETER_NAMES
      ],
    );
    for (const key of Object.keys(parameters)) {
      if (!allowedParameters.has(key)) delete parameters[key];
    }
  }
  const numberLimit = typeof capability === "string" && capability in LESSON_PLAN_CAPABILITY_NUMBER_LIMITS
    ? LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[capability as keyof typeof LESSON_PLAN_CAPABILITY_NUMBER_LIMITS]
    : 0;
  let validNumbers = Array.isArray(content.numbers)
    ? [...new Set(content.numbers.filter((number) => (
      Number.isInteger(number) && Number(number) >= 1 && Number(number) <= numberCount
    )))].slice(0, numberLimit)
    : [];
  if (forceNoNumbers) validNumbers = [];
  const parameterNumbers = hooks?.numbers_from_parameters?.(parameters, { numberCount, limit: numberLimit }) ?? [];
  if (parameterNumbers.length > 0) validNumbers = parameterNumbers;
  if (!forceNoNumbers
    && validNumbers.length === 0
    && numberCount === 1
    && typeof capability === "string"
    && !recipeDeclares(capability, "numbers_in_parameters")
    && capability in LESSON_PLAN_CAPABILITIES
    && LESSON_PLAN_CAPABILITIES[capability as keyof typeof LESSON_PLAN_CAPABILITIES]
      .includes("primary_control" as never)) {
    validNumbers = [1];
  }
  return {
    ...(capability === undefined ? {} : { capability }),
    ...(Object.keys(parameters).length === 0 ? {} : { parameters }),
    ...(validNumbers.length === 0 ? {} : { numbers: validNumbers }),
  };
}

type VisualNumberPurpose = "side_count" | "angle" | "radius" | "section" | "progress" | "generic";

function visualNumberPurpose(capability: keyof typeof LESSON_PLAN_CAPABILITY_REGISTRY, index: number): VisualNumberPurpose {
  const input = LESSON_PLAN_CAPABILITY_REGISTRY[capability].number_inputs[index] as string | undefined;
  if (!input || input.startsWith("curve_parameter_")) return "generic";
  if (input === "side_count") return "side_count";
  if (input === "angle" || input === "phase") return "angle";
  if (input === "radius") return "radius";
  if (input === "section_height" || input === "section_position") return "section";
  if (input === "progress") return "progress";
  return "generic";
}

function compatibleVisualNumberPurpose(left: VisualNumberPurpose, right: VisualNumberPurpose): boolean {
  return left === "generic" || right === "generic" || left === right;
}

function recipeRemovalReason(content: LessonPlanVisualContent): string | undefined {
  return RECIPE_HOOKS[content.capability]?.removal_reason?.(content);
}

function isExecutableProcessDiagram(content: LessonPlanVisualContent): boolean {
  return recipeRemovalReason(content) === undefined;
}

function latestReusableBefore(outline: LessonPlanOutline, sectionNumber: number) {
  for (let section = sectionNumber - 1; section >= 1; section -= 1) {
    const items = outline.sections[section - 1]?.reusable_items ?? [];
    for (let item = items.length; item >= 1; item -= 1) {
      if (items[item - 1]?.kind === "board_item") return { source: "reusable" as const, section, item };
    }
  }
}

// Resolve each comparison before local notes can displace its anchor. Keep the
// original slots until normalization, even when the anchor leaves the widget row.
function widgetStageForSection(outline: LessonPlanOutline, section: number, widgetSection: number,
  retained: ReadonlyMap<string, number>) {
  const anchors = new Map<number, LessonPlanReference>();
  let inherits = true;
  for (const visual of outline.course_visuals ?? []) {
    if (visual.create_section !== section) continue;
    const related = visual.related_visual && outline.course_visuals?.[visual.related_visual - 1];
    const { role, relation } = visualLayout(visual.relation);
    const reference = related && related.create_section < section && retained.has(`${related.create_section}:${related.reusable_item}`)
      ? { source: "reusable" as const, section: related.create_section, item: related.reusable_item } : undefined;
    if (reference) anchors.set(visual.reusable_item, reference);
    if (!joinsVisualStage(role, { relation, reference }, widgetSection, outline.sections, undefined, visual.capability)) inherits = false;
  }
  return { anchors, inherits };
}

function rebuildCreatePlacements(
  outline: LessonPlanOutline,
  drafts: LessonPlanSectionDraft[],
): void {
  let hasEarlierWidget = false;
  drafts.forEach((section, sectionOffset) => {
    let latestBoardReference: LessonPlanReference | undefined = latestReusableBefore(outline, sectionOffset + 1);
    section.moments.forEach((moment, momentOffset) => {
      let boardItem = 0;
      for (const action of moment.actions) {
        if (action.action !== "create") continue;
        const requestedRelation = action.placement?.relation ?? "new_region";
        // Only local positions need rebuilding. An earlier stage anchor has
        // already been remapped to the retained reusable slots.
        const reference = action.placement?.reference;
        const anchor = hasEarlierWidget && requestedRelation === "right_of" && (reference?.source === "reusable" || reference?.source === "active_widget")
          ? reference : latestBoardReference;
        action.placement = requestedRelation !== "new_region" && anchor
          ? { relation: requestedRelation, reference: structuredClone(anchor) }
          : { relation: "new_region" };
        boardItem += 1;
        latestBoardReference = {
          source: "local_board_item",
          moment: momentOffset + 1,
          item: boardItem,
        };
      }
    });
    hasEarlierWidget ||= section.moments.some(moment => moment.actions.some(action => action.action === "create" && action.kind === "sandbox_widget"));
  });
}

function sanitizeNonessentialVisuals(
  outlineValue: LessonPlanOutline,
  draftValues: LessonPlanSectionDraft[],
): {
  outline: LessonPlanOutline;
  drafts: LessonPlanSectionDraft[];
  adjustments: Array<{
    kind: "visual_removed" | "duplicate_board_item_removed" | "number_interaction_removed" | "answer_activity_removed" | "plot_binding_rebuilt" | "plot_control_removed";
    section: number;
    capability?: keyof typeof LESSON_PLAN_CAPABILITIES;
    moment?: number;
    board_kind?: "math" | "note";
    number?: number;
    reason: string;
  }>;
  /** Each kept reusable slot's new place, keyed "section:old slot" (a removed picture's later slots move up). */
  reusable_item_map: ReadonlyMap<string, number>;
} {
  const outline = structuredClone(outlineValue);
  const drafts = structuredClone(draftValues);
  const adjustments: Array<{
    kind: "visual_removed" | "duplicate_board_item_removed" | "number_interaction_removed" | "answer_activity_removed" | "plot_binding_rebuilt" | "plot_control_removed";
    section: number;
    capability?: keyof typeof LESSON_PLAN_CAPABILITIES;
    moment?: number;
    board_kind?: "math" | "note";
    number?: number;
    reason: string;
  }> = [];
  const courseVisualPositionBySlot = new Map<string, number>();
  (outline.course_visuals ?? []).forEach((visual, index) => {
    courseVisualPositionBySlot.set(`${visual.create_section}:${visual.reusable_item}`, index + 1);
  });
  const droppedCourseVisuals = new Set<number>();
  const establishedPurposes = new Map<number, VisualNumberPurpose>();
  const visualEntries: Array<{
    content: LessonPlanVisualContent;
    courseVisualPosition?: number;
    relation?: "primary" | "supporting" | "comparison";
  }> = [];

  for (const [sectionOffset, section] of drafts.entries()) {
    const sectionNumber = sectionOffset + 1;
    for (const moment of section.moments) {
      for (const action of moment.actions) {
        if (action.action !== "create" || action.kind !== "visual") continue;
        const content = action.content as LessonPlanVisualContent;
        const slot = Number(action.reusable_item);
        const courseVisualPosition = Number.isInteger(slot)
          ? courseVisualPositionBySlot.get(`${sectionNumber}:${slot}`)
          : undefined;
        const processDiagramReason = recipeRemovalReason(content);
        if (processDiagramReason) {
          adjustments.push({
            kind: "visual_removed",
            section: sectionNumber,
            capability: content.capability,
            reason: processDiagramReason,
          });
          if (courseVisualPosition !== undefined) droppedCourseVisuals.add(courseVisualPosition);
          continue;
        }
        visualEntries.push({
          content,
          courseVisualPosition,
          relation: courseVisualPosition === undefined
            ? undefined
            : outline.course_visuals?.[courseVisualPosition - 1]?.relation,
        });
      }
    }
  }

  // The primary teaching picture owns a numeric meaning even if the model
  // happens to emit a supporting create action first. Execution must not
  // depend on probabilistic action ordering.
  visualEntries.sort((left, right) => {
    const priority = (relation: typeof left.relation): number => (
      relation === "supporting" ? 1 : 0
    );
    return priority(left.relation) - priority(right.relation)
      || (left.courseVisualPosition ?? Number.MAX_SAFE_INTEGER)
        - (right.courseVisualPosition ?? Number.MAX_SAFE_INTEGER);
  });
  for (const entry of visualEntries) {
    const incompatible = (entry.content.numbers ?? []).some((number, index) => {
      const next = RECIPE_HOOKS[entry.content.capability]?.free_number?.(entry.content, index)
        ? "generic" : visualNumberPurpose(entry.content.capability, index);
      const current = establishedPurposes.get(number);
      if (!current || compatibleVisualNumberPurpose(current, next)) {
        if (!current || current === "generic") establishedPurposes.set(number, next);
        return false;
      }
      return true;
    });
    if (!incompatible) continue;
    if (entry.relation === "supporting" && entry.courseVisualPosition !== undefined) {
      droppedCourseVisuals.add(entry.courseVisualPosition);
    } else {
      // A primary visual remains useful without an accidental shared
      // control. Make it static instead of rejecting the whole section.
      delete entry.content.numbers;
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    (outline.course_visuals ?? []).forEach((visual, index) => {
      const position = index + 1;
      if (droppedCourseVisuals.has(position)) return;
      if (visual.related_visual !== undefined && droppedCourseVisuals.has(visual.related_visual)) {
        droppedCourseVisuals.add(position);
        changed = true;
      }
    });
  }

  const droppedActions = new Set<LessonPlanAction>();
  const replacementForDroppedAction = new Map<LessonPlanAction, LessonPlanAction>();
  const droppedReusable = new Set<string>();
  for (const [sectionOffset, section] of drafts.entries()) {
    const sectionNumber = sectionOffset + 1;
    for (const moment of section.moments) {
      for (const action of moment.actions) {
        if (action.action !== "create" || action.kind !== "visual") continue;
        const content = action.content as LessonPlanVisualContent;
        const slot = Number(action.reusable_item);
        const position = Number.isInteger(slot)
          ? courseVisualPositionBySlot.get(`${sectionNumber}:${slot}`)
          : undefined;
        if (!isExecutableProcessDiagram(content)
          || (position !== undefined && droppedCourseVisuals.has(position))) {
          droppedActions.add(action);
          if (Number.isInteger(slot)) droppedReusable.add(`${sectionNumber}:${slot}`);
        }
      }
    }
  }

  // Two identical formula/note cards created in the same teaching moment do
  // not carry two meanings. Keep the reusable copy when one exists; otherwise
  // keep the first. This is presentation cleanup, not a model-authored choice.
  for (const [sectionOffset, section] of drafts.entries()) {
    section.moments.forEach((moment, momentOffset) => {
      const bySignature = new Map<string, LessonPlanAction>();
      for (const action of moment.actions) {
        if (action.action !== "create" || (action.kind !== "math" && action.kind !== "note")) continue;
        const signature = JSON.stringify({ kind: action.kind, content: action.content });
        const prior = bySignature.get(signature);
        if (!prior) {
          bySignature.set(signature, action);
          continue;
        }
        const priorReusable = Number.isInteger(prior.reusable_item);
        const currentReusable = Number.isInteger(action.reusable_item);
        const removed = currentReusable && !priorReusable ? prior : action;
        const retained = removed === prior ? action : prior;
        if (removed === prior) bySignature.set(signature, action);
        droppedActions.add(removed);
        replacementForDroppedAction.set(removed, retained);
        adjustments.push({
          kind: "duplicate_board_item_removed",
          section: sectionOffset + 1,
          moment: momentOffset + 1,
          board_kind: action.kind,
          reason: "same_moment_exact_duplicate",
        });
      }
    });
  }

  const localBoardItemMap = new Map<string, number | undefined>();
  for (const [sectionOffset, section] of drafts.entries()) {
    const sectionNumber = sectionOffset + 1;
    section.moments.forEach((moment, momentOffset) => {
      const creates = moment.actions.filter((action) => action.action === "create");
      const retainedIndex = new Map<LessonPlanAction, number>();
      let nextIndex = 0;
      for (const action of creates) {
        if (droppedActions.has(action)) continue;
        nextIndex += 1;
        retainedIndex.set(action, nextIndex);
      }
      creates.forEach((action, oldOffset) => {
        const replacement = replacementForDroppedAction.get(action);
        localBoardItemMap.set(
          `${sectionNumber}:${momentOffset + 1}:${oldOffset + 1}`,
          droppedActions.has(action)
            ? replacement ? retainedIndex.get(replacement) : undefined
            : retainedIndex.get(action),
        );
      });
    });
  }

  const retainedReusable = new Set<string>();
  for (const [sectionOffset, section] of drafts.entries()) {
    for (const moment of section.moments) {
      for (const action of moment.actions) {
        if (droppedActions.has(action) || action.action !== "create") continue;
        if (Number.isInteger(action.reusable_item)) retainedReusable.add(`${sectionOffset + 1}:${action.reusable_item}`);
      }
    }
  }

  const reassignedReusable = new Set<string>();
  for (const key of droppedReusable) {
    const [sectionNumberText, slotText] = key.split(":");
    const sectionNumber = Number(sectionNumberText);
    const slot = Number(slotText);
    if ([...retainedReusable].some((candidate) => candidate.startsWith(`${sectionNumber}:`))) continue;
    const section = drafts[sectionNumber - 1];
    const replacement = [...(section?.moments ?? [])]
      .flatMap((moment) => moment.actions)
      .findLast((action) => action.action === "create"
        && !droppedActions.has(action)
        && action.reusable_item === undefined
        && action.kind !== "visual" && action.kind !== "sandbox_widget");
    if (!replacement || replacement.action !== "create") continue;
    replacement.reusable_item = slot;
    const declaration = outline.sections[sectionNumber - 1]?.reusable_items?.[slot - 1];
    if (declaration) {
      outline.sections[sectionNumber - 1]!.reusable_items![slot - 1] = {
        kind: "board_item",
        board_kind: replacement.kind,
      };
      retainedReusable.add(key);
      reassignedReusable.add(key);
    }
  }

  const removedReusable = new Set(
    [...droppedReusable].filter((key) => !reassignedReusable.has(key)),
  );
  const reusableItemMap = new Map<string, number>();
  outline.sections.forEach((section, sectionOffset) => {
    const sectionNumber = sectionOffset + 1;
    const retainedItems = (section.reusable_items ?? []).flatMap((item, itemOffset) => {
      const oldItem = itemOffset + 1;
      if (removedReusable.has(`${sectionNumber}:${oldItem}`)) return [];
      return [{ item, oldItem }];
    });
    retainedItems.forEach(({ oldItem }, index) => {
      reusableItemMap.set(`${sectionNumber}:${oldItem}`, index + 1);
    });
    section.reusable_items = retainedItems.map(({ item }) => item);
  });
  drafts.forEach((section, sectionOffset) => {
    const sectionNumber = sectionOffset + 1;
    for (const moment of section.moments) {
      for (const action of moment.actions) {
        if (action.action !== "create" || !Number.isInteger(action.reusable_item)) continue;
        const nextItem = reusableItemMap.get(`${sectionNumber}:${action.reusable_item}`);
        if (nextItem !== undefined) action.reusable_item = nextItem;
      }
    }
  });

  const normalizeReference = (
    reference: LessonPlanReference | undefined,
    sectionNumber: number,
  ): LessonPlanReference | undefined => {
    if (!reference) return undefined;
    const next = structuredClone(reference);
    if (next.source === "local_board_item") {
      const item = localBoardItemMap.get(`${sectionNumber}:${next.moment}:${next.item}`);
      if (item === undefined) return undefined;
      next.item = item;
    } else if (next.source === "reusable") {
      const key = `${next.section}:${next.item}`;
      if (removedReusable.has(key)) return undefined;
      const nextItem = reusableItemMap.get(key);
      if (nextItem === undefined) return undefined;
      next.item = nextItem;
      if (reassignedReusable.has(key)) delete next.part;
    }
    return next;
  };

  // A card named by its slot (a card move, a card practice) follows the slot; a card taken out takes them with it.
  const normalizeCardSlot = (card: { section: number; item: number }): { section: number; item: number } | undefined => {
    const key = `${card.section}:${card.item}`;
    if (removedReusable.has(key)) return undefined;
    const item = reusableItemMap.get(key);
    return item === undefined ? undefined : { section: card.section, item };
  };

  for (const [sectionOffset, section] of drafts.entries()) {
    const sectionNumber = sectionOffset + 1;
    for (const moment of section.moments) {
      const actions: LessonPlanAction[] = [];
      for (const action of moment.actions) {
        if (droppedActions.has(action)) continue;
        const next = structuredClone(action) as LessonPlanAction;
        if (next.action === "card_move") {
          const card = normalizeCardSlot(next.card);
          if (!card) {
            // The card it names was taken out: the target goes with it, recorded (review of #206).
            adjustments.push({ kind: "number_interaction_removed", section: sectionNumber, reason: "card_removed:card_move" });
            continue;
          }
          next.card = card;
        } else if (next.action === "card_add") {
          // Parts added to a figure follow its slot as a card move does (review of #228): renumbered with it, or taken out
          // with it, recorded.
          const card = normalizeCardSlot(next.card);
          if (!card) {
            adjustments.push({ kind: "number_interaction_removed", section: sectionNumber, reason: "card_removed:card_add" });
            continue;
          }
          next.card = card;
        } else if (next.action === "set") {
          // A set of a component card (route B trial) follows its slot as a card move does: renumbered with it, or taken
          // out with it, recorded.
          const card = normalizeCardSlot(next.card);
          if (!card) {
            adjustments.push({ kind: "number_interaction_removed", section: sectionNumber, reason: "card_removed:set" });
            continue;
          }
          next.card = card;
        } else if (next.action === "create") {
          const reference = normalizeReference(next.placement?.reference, sectionNumber);
          if (next.placement && next.placement.reference && !reference) {
            next.placement = { relation: "new_region" };
          } else if (next.placement && reference) {
            next.placement.reference = reference;
          }
        } else if (next.action === "revise" || next.action === "emphasize" || next.action === "point_at") {
          const reference = normalizeReference(next.reference, sectionNumber);
          if (!reference) continue;
          next.reference = reference;
        } else if (next.action === "connect") {
          const from = normalizeReference(next.from_ref, sectionNumber);
          const to = normalizeReference(next.to_ref, sectionNumber);
          if (!from || !to) continue;
          next.from_ref = from;
          next.to_ref = to;
        } else if (next.action === "group") {
          next.members = next.members.flatMap((reference) => {
            const normalized = normalizeReference(reference, sectionNumber);
            return normalized ? [normalized] : [];
          });
          if (next.members.length === 0) continue;
        } else if (next.action === "focus") {
          next.references = next.references.flatMap((reference) => {
            const normalized = normalizeReference(reference, sectionNumber);
            return normalized ? [normalized] : [];
          });
          if (next.references.length === 0) continue;
        }
        actions.push(next);
      }
      moment.actions = actions.length > 0 ? actions : [{
        action: "teacher_expression",
        expression: "neutral",
        timing: "after_speech",
      }];
    }
    if (section.student_activities) {
      section.student_activities = section.student_activities.flatMap((activity) => {
        if (activity.kind === "number_target") return [activity];
        if (activity.kind === "card_practice") {
          const card = normalizeCardSlot(activity.card);
          if (card) return [{ ...activity, card }];
          adjustments.push({ kind: "number_interaction_removed", section: sectionNumber, reason: "card_removed:card_practice" });
          return [];
        }
        if (activity.kind === "component_target" || activity.kind === "component_answer") {
          const card = normalizeCardSlot(activity.card);
          if (card) return [{ ...activity, card }];
          adjustments.push({ kind: "number_interaction_removed", section: sectionNumber, reason: `card_removed:${activity.kind}` });
          return [];
        }
        const reference = normalizeReference(activity.reference, sectionNumber);
        if (reference) return [{ ...activity, reference }];
        // A typed or thinking question whose card was removed asks beside the latest card still kept from
        // this or an earlier section; with none left it is recorded as removed, never dropped silently
        // (owner, 2026-11-24; review of #167). A 3D view task needs its own 3D card and is recorded.
        if (activity.kind === "reflection" || activity.kind === "numeric_answer") {
          for (let earlier = sectionNumber; earlier >= 1; earlier -= 1) {
            const items = outline.sections[earlier - 1]?.reusable_items ?? [];
            for (let item = items.length; item >= 1; item -= 1) {
              // The outline's reusable items are already renumbered to the kept ones, so `item` is final.
              if (items[item - 1]?.kind === "board_item") return [{ ...activity, reference: { source: "reusable", section: earlier, item } as LessonPlanReference }];
            }
          }
        }
        adjustments.push({ kind: "answer_activity_removed", section: sectionNumber, reason: `card_removed:${activity.kind}` });
        return [];
      });
      if (section.student_activities.length === 0) delete section.student_activities;
    }
  }

  // Dropping or deduplicating a create action changes local board-item
  // positions. Rebuild every placement from the final retained action order,
  // so no card can point to a removed item or to itself.
  rebuildCreatePlacements(outline, drafts);

  if (outline.course_visuals) {
    const retainedPositions = outline.course_visuals
      .map((visual, index) => ({ visual, oldPosition: index + 1 }))
      .filter(({ oldPosition }) => !droppedCourseVisuals.has(oldPosition));
    const positionMap = new Map(retainedPositions.map(({ oldPosition }, index) => [oldPosition, index + 1]));
    outline.course_visuals = retainedPositions.map(({ visual }) => ({
      ...visual,
      reusable_item: reusableItemMap.get(`${visual.create_section}:${visual.reusable_item}`)
        ?? visual.reusable_item,
      ...(visual.related_visual === undefined
        ? {}
        : { related_visual: positionMap.get(visual.related_visual) }),
    }));
  }
  outline.close.focus = outline.close.focus.flatMap((reference) => {
    const normalized = normalizeReference(reference, outline.sections.length + 1);
    return normalized ? [normalized] : [];
  });
  if (outline.close.focus.length === 0) {
    const fallback = [...retainedReusable]
      .flatMap((key) => {
        const [section, item] = key.split(":").map(Number);
        const nextItem = reusableItemMap.get(key);
        return nextItem === undefined ? [] : [`${section}:${nextItem}`];
      })
      .at(-1);
    if (fallback) {
      const [section, item] = fallback.split(":").map(Number);
      outline.close.focus = [{ source: "reusable", section, item }];
    }
  }
  return { outline, drafts, adjustments, reusable_item_map: reusableItemMap };
}

/**
 * Remove non-executable visuals and interactions without asking the model to
 * rewrite an otherwise usable section.
 */
function normalizeExecutableNumberInteractions(
  outlineValue: LessonPlanOutline,
  draftValues: LessonPlanSectionDraft[],
): ReturnType<typeof sanitizeNonessentialVisuals> {
  const sanitized = sanitizeNonessentialVisuals(outlineValue, draftValues);
  const outline = sanitized.outline;
  const drafts = sanitized.drafts;
  // A model can describe an animation endpoint that lies just outside the
  // teaching range it declared in the outline. Both values are explicit
  // course intent; asking the model to choose between them again adds latency
  // without adding information. Build the executable range from their union,
  // then let installed capability policies apply any physical/rendering limit
  // during compilation.
  const visuallyBound = new Set<number>();
  const publishedFixedRangeNumbers = new Set<number>();
  for (const [sectionIndex, section] of drafts.entries()) {
    const newFixedRangeNumbers = new Set<number>();
    for (const [momentIndex, moment] of section.moments.entries()) {
      for (const [actionIndex, action] of moment.actions.entries()) {
        if ((action.action === "create" || action.action === "revise") && action.kind === "visual") {
          const visual = action.content as LessonPlanVisualContent;
          const bound = RECIPE_HOOKS[visual.capability]?.bound_numbers?.(visual);
          for (const number of bound ?? visual.numbers ?? []) visuallyBound.add(number);
          if (recipeDeclares(visual.capability, "ranges_fixed_once_shown")) {
            for (const number of bound ?? visual.numbers ?? []) newFixedRangeNumbers.add(number);
          }
        }
        if (action.action !== "animate") continue;
        const definition = outline.numbers?.[action.number - 1];
        if (!definition || !Number.isFinite(action.end_value)) continue;
        const nextMin = Math.min(definition.min, action.end_value);
        const nextMax = Math.max(definition.max, action.end_value);
        if (nextMin === definition.min && nextMax === definition.max) continue;
        if (publishedFixedRangeNumbers.has(action.number)) {
          throw new LessonPlanError(
            "LESSON_PLAN_INTERACTION_MISMATCH",
            `$lessonPlanSectionDrafts[${sectionIndex}].moments[${momentIndex}].actions[${actionIndex}].end_value`,
            `Keep the animation within the published graph's number ${action.number} range [${definition.min}, ${definition.max}]`,
          );
        }
        definition.min = nextMin;
        definition.max = nextMax;
        definition.initial = Math.min(nextMax, Math.max(nextMin, definition.initial));
        if (definition.student_control) {
          definition.student_control.step = deriveSliderStep(nextMin, nextMax);
        }
      }
    }
    for (const number of newFixedRangeNumbers) publishedFixedRangeNumbers.add(number);
  }
  outline.numbers?.forEach((number, index) => {
    if (!visuallyBound.has(index + 1)) delete number.student_control;
  });
  // The sections each number is drawn in, and whether the picture is a tap card that builds its own practice.
  const drawnIn = new Map<number, Array<{ section: number; card: boolean }>>();
  for (const section of drafts) for (const moment of section.moments) for (const action of moment.actions) {
    if (action.action !== "create" || action.kind !== "visual") continue;
    const visual = action.content as LessonPlanVisualContent;
    const card = recipeBuildsOwnPractice(visual.capability);
    for (const number of RECIPE_HOOKS[visual.capability]?.bound_numbers?.(visual) ?? visual.numbers ?? []) {
      drawnIn.set(number, [...(drawnIn.get(number) ?? []), { section: section.section, card }]);
    }
  }
  const cardPracticeTask = (activity: Extract<LessonPlanStudentActivity, { kind: "number_target" }>, section: number): boolean => {
    if (activity.expression || activity.number_controls.length !== 1) return false;
    const pictures = (drawnIn.get(activity.number_controls[0]!.number) ?? []).filter((picture) => picture.section <= section);
    return pictures.length > 0 && pictures.every((picture) => picture.card);
  };
  for (const section of drafts) {
    for (const [momentOffset, moment] of section.moments.entries()) {
      moment.actions = moment.actions.filter((action) => {
        if (action.action !== "animate" || visuallyBound.has(action.number)) return true;
        sanitized.adjustments.push({
          kind: "number_interaction_removed",
          section: section.section,
          moment: momentOffset + 1,
          number: action.number,
          reason: "number_not_bound_to_any_executable_visual",
        });
        return false;
      });
      if (moment.actions.length === 0) {
        // Removing a dead animation can leave a narration-only moment. OLL
        // requires an executable action per beat, so keep the narration and
        // give the teacher a neutral expression instead of asking the model to
        // rewrite an otherwise usable section.
        moment.actions.push({
          action: "teacher_expression",
          expression: "neutral",
          timing: "after_speech",
        });
      }
    }
    if (!section.student_activities) continue;
    section.student_activities = section.student_activities.flatMap((activity) => {
      if (activity.kind !== "number_target") return [activity];
      // A task on a number only tap cards that build their own practice show, by this section, is that card's practice
      // (`practiceCards`): the card builds it from its practice numbers, with no control on the number, so it is kept
      // as written whatever the number's range; a card practice the model writes is lowered to one, and a number task a
      // reply still writes on such a card's number is its practice too, not dropped (owner, 2026-11-28).
      if (cardPracticeTask(activity, section.section)) return [activity];
      // A number the program supplied (a number line's walk for making ten) has no
      // learner control: its value is the pair's, and the picture drawn on it would no longer agree if the learner
      // moved it (pilot 2, MT-07: a slider task on "the step to ten" failed OLL three times and lost the lesson). A
      // task that moves it is not run: dropped, recorded.
      // (A point the learner drags on a picture is the picture's control, not the number's: it stays.)
      const sliderless = (number: number) => visuallyBound.has(number) && !outline.numbers?.[number - 1]?.student_control;
      let removedSlider = false;
      const controlled = activity.number_controls.flatMap((control) => {
        if (!sliderless(control.number) || !control.controls.includes("slider")) return [control];
        removedSlider = true;
        sanitized.adjustments.push({
          kind: "number_interaction_removed",
          section: section.section,
          number: control.number,
          reason: "activity_slider_on_program_number",
        });
        const controls = control.controls.filter((kind) => kind !== "slider");
        return controls.length ? [{ ...control, controls }] : [];
      });
      if (removedSlider && controlled.length === 0) return [];
      activity = { ...activity, number_controls: controlled };
      const numberControls = activity.number_controls.filter(({ number }) => visuallyBound.has(number));
      const expressionNumbers = new Set((activity.expression ?? []).flatMap((token) => (
        token.kind === "number" ? [token.number] : []
      )));
      if (numberControls.length === 0
        || [...expressionNumbers].some((number) => !visuallyBound.has(number))) {
        sanitized.adjustments.push({
          kind: "number_interaction_removed",
          section: section.section,
          number: activity.number_controls[0]?.number,
          reason: "activity_depends_on_number_without_an_executable_visual",
        });
        return [];
      }
      if (numberControls.length !== activity.number_controls.length) {
        for (const control of activity.number_controls) {
          if (visuallyBound.has(control.number)) continue;
          sanitized.adjustments.push({
            kind: "number_interaction_removed",
            section: section.section,
            number: control.number,
            reason: "activity_control_not_bound_to_any_executable_visual",
          });
        }
      }
      return [{ ...activity, number_controls: numberControls }];
    });
    if (section.student_activities.length === 0) delete section.student_activities;
  }
  return { outline, drafts, adjustments: sanitized.adjustments, reusable_item_map: sanitized.reusable_item_map };
}

function lowerModelActionReferences(
  actionName: string,
  action: Record<string, unknown>,
  currentMoment: number,
  numberCount: number,
  numberLabels: readonly string[] = [],
): Record<string, unknown> {
  const lowered = { ...action };
  if (actionName === "create" || actionName === "revise") {
    lowered.content = lowerModelBoardContent(lowered.kind, lowered.content, numberCount, numberLabels);
  }
  if (actionName === "create" && lowered.placement && typeof lowered.placement === "object"
    && !Array.isArray(lowered.placement)) {
    const placement = { ...(lowered.placement as Record<string, unknown>) };
    if (placement.reference !== undefined) placement.reference = lowerModelReference(placement.reference, currentMoment);
    lowered.placement = placement;
  }
  if (actionName === "point_at") {
    delete lowered.reference;
  } else if (actionName === "revise" || actionName === "emphasize") {
    lowered.reference = lowerModelReference(lowered.reference, currentMoment);
  }
  if (actionName === "connect") {
    lowered.from_ref = lowerModelReference(lowered.from_ref, currentMoment);
    lowered.to_ref = lowerModelReference(lowered.to_ref, currentMoment);
  }
  if (actionName === "group" && Array.isArray(lowered.members)) {
    lowered.members = lowered.members.map((reference) => lowerModelReference(reference, currentMoment));
  }
  if (actionName === "focus") delete lowered.references;
  if (actionName === "animate") {
    delete lowered.easing;
    lowered.easing = PROGRAM_ANIMATION_EASING;
  }
  if (lowered.placement && typeof lowered.placement === "object" && !Array.isArray(lowered.placement)) {
    const placement = { ...(lowered.placement as Record<string, unknown>) };
    delete placement.align;
    delete placement.gap;
    lowered.placement = placement;
  }
  return lowered;
}

function lowerIntegerDecimal(record: Record<string, unknown>, prefix: string, path: string): number {
  const mantissa = record[`${prefix}_mantissa`];
  const scale = record[`${prefix}_scale`];
  if (!Number.isInteger(mantissa)
    || Math.abs(Number(mantissa)) > 1_000_000_000_000
    || !Number.isInteger(scale)
    || Number(scale) < 0
    || Number(scale) > 12) {
    throw new LessonPlanError("LESSON_PLAN_MODEL_NUMBER", path, "expected bounded integer mantissa and scale from 0 to 12");
  }
  delete record[`${prefix}_mantissa`];
  delete record[`${prefix}_scale`];
  return Number(mantissa) / 10 ** Number(scale);
}

/**
 * Lesson numbers bound to a card that moves them by its own rules (recipe hook `number_moves`). A card never moves its
 * problem numbers either (the move is left out), so they are here too; another picture that shows one moves a copy of
 * its own, a number of its own in the walk (`numberStateAfter`).
 */
function cardMovedNumbers(actions: readonly unknown[]): number[] {
  return actions.flatMap((action) => {
    const entry = action as { action?: string; kind?: string; content?: { capability?: string; numbers?: number[] } };
    if (entry.action !== "create" || entry.kind !== "visual" || !entry.content?.capability) return [];
    return RECIPE_HOOKS[entry.content.capability as keyof typeof RECIPE_HOOKS]?.number_moves ? entry.content.numbers ?? [] : [];
  });
}

/** A tap card that builds its own practice (`recipeBuildsOwnPractice`), and the lesson number its practice is written on. */
export interface PracticeCard { capability: string; number: number }

/**
 * The tap cards among `actions` that build their own practice, in the order drawn, each with its first number (the
 * chart's own number), on which a task written stays the card's. Called on the one create a card practice names
 * (`card_activities`).
 */
export function practiceCards(actions: readonly unknown[]): PracticeCard[] {
  const cards: PracticeCard[] = [];
  for (const action of actions) {
    const entry = action as { action?: string; kind?: string; content?: { capability?: string; numbers?: number[] } };
    const capability = entry.content?.capability;
    if (entry.action !== "create" || entry.kind !== "visual" || !recipeBuildsOwnPractice(capability)) continue;
    const number = entry.content!.numbers?.[0];
    if (number !== undefined) cards.push({ capability: capability!, number });
  }
  return cards;
}

/** A card's create that holds a practice number (a "practice" role): only such a card can take a practice (a chart drawn on one number cannot). */
function cardHasPracticeNumber(action: unknown): boolean {
  const content = (action as { content?: { capability?: string; numbers?: number[] } }).content;
  return (content?.numbers ?? []).some((_number, position) => recipeNumberRole(content?.capability, position) === "practice");
}

/**
 * The cards a later section's card practice may name (`card_activities.course_visual`): the outline's practice cards
 * (`outlinePracticeCards`) that can take one. A card an earlier section drew must hold a practice number (review of #205,
 * round 2: a chart drawn on one number was offered); one this section draws is listed, as its numbers are this reply's,
 * and a practice naming it without a practice number is left out and recorded.
 */
function practiceCardPositionsForSection(outline: LessonPlanOutline, drafts: readonly LessonPlanSectionDraft[], section: number): number[] {
  return outlinePracticeCards(outline, section).filter((position) => {
    const visual = outline.course_visuals![position - 1]!;
    if (visual.create_section === section) return true;
    const create = (drafts[visual.create_section - 1]?.moments ?? []).flatMap((moment) => moment.actions)
      .find((action) => action.action === "create" && action.kind === "visual" && action.content.capability === visual.capability && action.reusable_item === visual.reusable_item);
    return create !== undefined && cardHasPracticeNumber(create);
  });
}

function lowerModelActivityNumbers(
  activity: Record<string, unknown>,
  kind: "number_target" | "scene3d_view",
  path: string,
  outline: LessonPlanOutline,
  expectedSection: number,
  language?: string,
  /** Numbers a number line or a count recipe shows: their targets stay as written, and a met target is
   * resolved at compile, which knows the range the visual draws. */
  exactNumbers: ReadonlySet<number> = new Set(),
  /** Numbers of a card that moves them by its own rules (the trading mat): the card checks the target. */
  cardNumbers: ReadonlySet<number> = new Set(),
): Record<string, unknown> {
  const lowered = { ...activity };
  delete lowered.hint_after_attempts;
  lowered.hint_after_attempts = PROGRAM_HINT_AFTER_ATTEMPTS;
  if (kind === "number_target") {
    const requestedValue = lowerIntegerDecimal(lowered, "value", `${path}.value`);
    delete lowered.expression;
    delete lowered.tolerance;
    delete lowered.tolerance_mantissa;
    delete lowered.tolerance_scale;
    const numberIndex = Number(lowered.number);
    delete lowered.number;
    const definition = outline.numbers?.[numberIndex - 1];
    if (!definition) {
      throw new LessonPlanError("LESSON_PLAN_ACTIVITY", `${path}.number_controls`, "expected one existing numeric control");
    }
    const canUseGeometryPoint = (outline.numbers?.length ?? 0) === 1
      && outline.sections.slice(0, expectedSection).some((section) => (
        (section.reusable_items ?? []).some((item) => (
          item.capability !== undefined
          && LESSON_PLAN_CAPABILITY_REGISTRY[item.capability].student_controls.includes("geometry_point" as never)
        ))
        || section.allowed_capabilities.some((capability) => (
          LESSON_PLAN_CAPABILITY_REGISTRY[capability].student_controls.includes("geometry_point" as never)
        ))
      ));
    lowered.number_controls = [{
      number: numberIndex,
      controls: ["slider", ...(canUseGeometryPoint ? ["geometry_point"] : [])],
    }];
    if (cardNumbers.has(numberIndex)) {
      // Kept exactly as written, in whichever section it stands: neither the range the model gave the
      // number nor a slider's step applies to a count that changes by trades. The card refuses a wrong
      // target with the right one (review of #160: a 6 snapped to 5.98 was refused as "the ones are 6").
      lowered.value = requestedValue;
      lowered.tolerance = 0.5;
      return lowered;
    }
    const minimum = Number(definition.min);
    const maximum = Number(definition.max);
    const range = maximum - minimum;
    const step = definition.student_control?.step;
    const snapToReachableValue = (value: number): number => {
      let reachable = Math.min(maximum, Math.max(minimum, value));
      if (typeof step === "number" && Number.isFinite(step) && step > 0) {
        const stepCount = Math.round((reachable - minimum) / step);
        reachable = Math.min(maximum, Math.max(minimum, minimum + stepCount * step));
      }
      return reachable;
    };
    if (exactNumbers.has(numberIndex)) {
      // A number line fits its ticks to the values the model wrote (0.75): rounding onto the slider's
      // derived step (span / 200, anchored at the minimum) would hide them (0.76; 50.05 in run 5). Half
      // a step of tolerance keeps the target reachable; the margin absorbs floating-point error. A
      // target the number already starts at is resolved at compile (resolveMetNumberTargets).
      lowered.value = Math.round(Math.min(maximum, Math.max(minimum, requestedValue)) * 10 ** 12) / 10 ** 12;
      lowered.tolerance = Math.max(
        typeof step === "number" && Number.isFinite(step) && step > 0 ? step / 2 : 0,
        range / 1000,
        1e-6,
      ) * (1 + 1e-9);
      return lowered;
    }
    const reachableValue = snapToReachableValue(requestedValue);
    const tolerance = Math.max(
      typeof step === "number" && Number.isFinite(step) && step > 0 ? step / 2 : 0,
      range / 1000,
      1e-6,
    );
    // A target the number already starts at stays the target (A3, owner 2026-12-18: Q1's "move m to the vertex, m = 1",
    // m starting at 1, became "m is -5", the end of the slider, a different question with a wrong answer). Tasks are
    // worked after the lesson, so what matters is the number's value when the lesson ends: compile moves it off the
    // target then, if the lesson would end on it (resolveMetNumberTargets). The model's words and target are kept.
    const precision = 10 ** 12;
    lowered.value = Math.round(reachableValue * precision) / precision;
    lowered.tolerance = tolerance;
  } else {
    const presets = {
      top: { yaw: 0, pitch: Math.PI / 2, zoom: 1 },
      front: { yaw: 0, pitch: 0, zoom: 1 },
      right: { yaw: Math.PI / 2, pitch: 0, zoom: 1 },
      left: { yaw: -Math.PI / 2, pitch: 0, zoom: 1 },
      isometric: { yaw: Math.PI / 4, pitch: Math.PI / 6, zoom: 1 },
    } as const;
    let preset = typeof lowered.view_preset === "string"
      ? presets[lowered.view_preset as keyof typeof presets]
      : undefined;
    if (!preset) {
      throw new LessonPlanError("LESSON_PLAN_ACTIVITY", path, "expected a supported 3D view preset");
    }
    delete lowered.view_preset;
    delete lowered.angular_tolerance_degrees;
    delete lowered.zoom_tolerance_percent;
    let angularTolerance = PROGRAM_SCENE_ANGULAR_TOLERANCE_DEGREES;
    const initial = outline.sections.slice(0, expectedSection).flatMap((section) => [
      ...section.allowed_capabilities,
      ...(section.reusable_items ?? []).flatMap((item) => item.capability ? [item.capability] : []),
    ]).reverse().map((capability) => recipeInitialCamera(capability)).find((camera) => camera !== undefined);
    if (initial && preset) {
      const separationDegrees = Math.max(
        Math.abs(preset.yaw - initial.yaw),
        Math.abs(preset.pitch - initial.pitch),
      ) * 180 / Math.PI;
      if (separationDegrees < 0.01) {
        preset = presets.top;
        angularTolerance = Math.min(angularTolerance, 10);
      } else {
        angularTolerance = Math.min(angularTolerance, Math.max(0.25, separationDegrees / 2));
      }
    }
    Object.assign(lowered, {
      match: "view_direction",
      ...preset,
      angular_tolerance: angularTolerance * Math.PI / 180,
      zoom_tolerance: PROGRAM_SCENE_ZOOM_TOLERANCE,
    });
  }
  return lowered;
}

/**
 * The combined provider schema cannot know the outline that is being written
 * in the same response. Convert its broad create arrays into the exact
 * outline-owned positions before the ordinary strict section lowering runs.
 * Unmatched visuals are discarded; missing outline visuals stay missing so
 * the accepted outline, rather than the speculative section, remains the
 * authority and triggers a section-only repair.
 */
/**
 * A card's next step the program draws as a revision (a recipe's `then_create`), per reconciled first
 * section: course visual position → the later create's moment, timing and content. Kept apart from the
 * section so a model reply can never supply one.
 */
const PROGRAM_VISUAL_REVISIONS = new WeakMap<object, Map<number, { moment: number; timing?: unknown; content: Record<string, unknown> }>>();

/**
 * Two or more route B components offered (owner, 2026-12-07, decision A): a first-section create writes its parameters
 * under its component's name. Read as Coach reads every create: the outline visual it names (`course_visual`) is drawn
 * by that visual's component, whose parameters are the ones under its name; written under no other name. A create that
 * writes none under that name has none, and Coach asks for that visual's own (`requestMissingVisualParameters`). A create
 * that names no route B visual of the outline keeps the one component it writes, as a create naming its capability.
 */
function readKeyedRouteBCreates(section: unknown, outline: LessonPlanOutline, offered: readonly LessonPlanCapability[]): unknown {
  const isEntry = (entry: unknown): entry is Record<string, unknown> => !!entry && typeof entry === "object" && !Array.isArray(entry);
  if (!routeBParametersKeyed(offered) || !isEntry(section) || !Array.isArray(section.moments)) return section;
  const components = offered.filter(isRouteBCapability);
  const root = structuredClone(section);
  for (const moment of root.moments as unknown[]) {
    if (!isEntry(moment) || !Array.isArray(moment.visual_creates)) continue;
    for (const create of moment.visual_creates) {
      if (!isEntry(create) || !isEntry(create.content)) continue;
      const content = create.content;
      const named = Number.isInteger(create.course_visual) ? outline.course_visuals?.[Number(create.course_visual) - 1] : undefined;
      const written = components.filter((capability) => isEntry(content[ROUTE_B_NAMES[capability]]));
      const capability = named && isRouteBCapability(named.capability) ? named.capability : written.length === 1 ? written[0] : undefined;
      const parameters = capability ? content[ROUTE_B_NAMES[capability]] : undefined;
      for (const each of components) delete content[ROUTE_B_NAMES[each]];
      if (capability) content.capability = capability;
      if (isEntry(parameters)) content.parameters = parameters;
      else delete content.parameters;
    }
  }
  return root;
}

/**
 * The math slots of the first section the reply's first section leaves unfilled (owner 2026-12-09): the outline planned a
 * math line there, and the section wrote no math line left to fill it, matched as `reconcileBootstrapFirstSectionPositions`
 * matches them (a line tagged with the slot first, then the first unused line). Their positions, in order. A reply that
 * already gives the outline-indexed root objects is matched by the strict check instead: none.
 */
export function unfilledFirstSectionMathSlots(value: unknown, outline: LessonPlanOutline): number[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const candidate = value as Record<string, unknown>;
  if (!Array.isArray(candidate.moments) || candidate.course_visual_creates !== undefined || candidate.reusable_board_creates !== undefined) return [];
  const lines = candidate.moments.flatMap((momentValue) => {
    const entries = momentValue && typeof momentValue === "object" && !Array.isArray(momentValue) ? (momentValue as Record<string, unknown>).math_creates : undefined;
    return Array.isArray(entries) ? entries.filter((entry) => entry && typeof entry === "object" && !Array.isArray(entry)) as Array<Record<string, unknown>> : [];
  });
  const used = new Set<Record<string, unknown>>();
  const unfilled: number[] = [];
  (outline.sections[0]?.reusable_items ?? []).forEach((item, index) => {
    if (item.kind !== "board_item" || item.board_kind !== "math") return;
    const match = lines.find((line) => !used.has(line) && line.reusable_item === index + 1) ?? lines.find((line) => !used.has(line));
    if (match) used.add(match);
    else unfilled.push(index + 1);
  });
  return unfilled;
}

/**
 * The outline without the first section's unfilled math slots (owner 2026-12-09: a math line the section did not write
 * is not asked for again; it was on the card, in the narration, in the section's other board item, or planned for a later
 * section in every recorded case). Only while the section keeps an item of its own: a planned card it draws (it wrote a
 * card), or a board item it writes (a note slot it fills is checked as before). The section's items are renumbered, its course visuals and the
 * close focus pointed at their new places (a close focus on a dropped slot falls back to the section's last kept item),
 * as `withdrawSectionVisual` does. Undefined when the section would keep nothing, or the outline would not be valid.
 */
export function withoutUnfilledMathSlots(outline: LessonPlanOutline, unfilled: readonly number[], written: unknown, requestParts: number): LessonPlanOutline | undefined {
  const items = outline.sections[0]?.reusable_items ?? [];
  const dropped = new Set(unfilled);
  if (!dropped.size || [...dropped].some((position) => items[position - 1]?.kind !== "board_item" || items[position - 1]?.board_kind !== "math")) return undefined;
  const moments = written && typeof written === "object" && Array.isArray((written as Record<string, unknown>).moments) ? (written as { moments: unknown[] }).moments : [];
  const wrote = (collection: string) => moments.some((moment) => moment && typeof moment === "object" && Array.isArray((moment as Record<string, unknown>)[collection]) && ((moment as Record<string, unknown>)[collection] as unknown[]).length > 0);
  const firstVisuals = new Set((outline.course_visuals ?? []).filter((visual) => visual.create_section === 1).map((visual) => visual.reusable_item));
  const keeps = items.some((item, index) => !dropped.has(index + 1) && (
    (firstVisuals.has(index + 1) && wrote("visual_creates"))
    || (item.kind === "board_item" && item.board_kind === "math")
    || (item.kind === "board_item" && item.board_kind === "note" && wrote("note_creates"))));
  if (!keeps) return undefined;
  const next = structuredClone(outline);
  const itemMap = new Map<number, number>();
  const kept: LessonPlanReusableItem[] = [];
  items.forEach((item, index) => {
    if (dropped.has(index + 1)) return;
    kept.push(structuredClone(item));
    itemMap.set(index + 1, kept.length);
  });
  next.sections[0]!.reusable_items = kept;
  next.course_visuals = (next.course_visuals ?? []).map((visual) => (visual.create_section === 1 ? { ...visual, reusable_item: itemMap.get(visual.reusable_item) ?? visual.reusable_item } : visual));
  if (!next.course_visuals.length && outline.course_visuals === undefined) delete next.course_visuals;
  next.close.focus = next.close.focus.flatMap((reference) => {
    if (reference.source !== "reusable" || reference.section !== 1) return [reference];
    const item = itemMap.get(reference.item);
    return item === undefined ? [] : [{ ...reference, item }];
  });
  if (!next.close.focus.length) next.close.focus = [{ source: "reusable", section: 1, item: kept.length }];
  try {
    return validateLessonPlanOutline(next, requestParts);
  } catch {
    return undefined;
  }
}

function reconcileBootstrapFirstSectionPositions(
  value: unknown,
  outline: LessonPlanOutline,
  needsWidgetNote: boolean,
): unknown {
  const root = structuredClone(value);
  if (!root || typeof root !== "object" || Array.isArray(root)) return root;
  const candidate = root as Record<string, unknown>;
  if (!Array.isArray(candidate.moments)) return root;

  // Tests and older compatible callers may already provide the exact
  // outline-indexed root objects. Keep those objects for the same strict
  // validator below, while still removing any broad-schema visual extras.
  if (candidate.course_visual_creates !== undefined || candidate.reusable_board_creates !== undefined) {
    for (const momentValue of candidate.moments) {
      if (!momentValue || typeof momentValue !== "object" || Array.isArray(momentValue)) continue;
      delete (momentValue as Record<string, unknown>).visual_creates;
    }
    return root;
  }

  type CreateCandidate = {
    entry: Record<string, unknown>;
    moment: number;
    order: number;
    index: number;
  };
  const collect = (collection: "visual_creates" | "math_creates" | "note_creates"): CreateCandidate[] => (
    candidate.moments.flatMap((momentValue, momentIndex) => {
      if (!momentValue || typeof momentValue !== "object" || Array.isArray(momentValue)) return [];
      const entries = (momentValue as Record<string, unknown>)[collection];
      if (!Array.isArray(entries)) return [];
      return entries.flatMap((entry, entryIndex) => (
        entry && typeof entry === "object" && !Array.isArray(entry)
          ? [{
            entry: entry as Record<string, unknown>,
            moment: momentIndex + 1,
            order: Number((entry as Record<string, unknown>).order),
            index: entryIndex,
          }]
          : []
      ));
    }).sort((left, right) => (
      left.moment - right.moment
      || (Number.isFinite(left.order) ? left.order : Number.MAX_SAFE_INTEGER)
        - (Number.isFinite(right.order) ? right.order : Number.MAX_SAFE_INTEGER)
      || left.index - right.index
    ))
  );

  const visualCreates = collect("visual_creates");
  const unmatchedVisuals = new Set(visualCreates);
  const revisions = new Map<number, { moment: number; timing?: unknown; content: Record<string, unknown> }>();
  const matchedVisuals = new Map<CreateCandidate, number>();
  const expectedVisuals = (outline.course_visuals ?? [])
    .map((visual, index) => ({ visual, position: index + 1 }))
    .filter(({ visual }) => visual.create_section === 1);
  for (const { visual, position } of expectedVisuals) {
    const matchesCapability = (candidateEntry: CreateCandidate): boolean => {
      if (!unmatchedVisuals.has(candidateEntry)) return false;
      const content = candidateEntry.entry.content;
      return content && typeof content === "object" && !Array.isArray(content)
        && (content as Record<string, unknown>).capability === visual.capability;
    };
    const match = visualCreates.find((candidateEntry) => (
      candidateEntry.entry.course_visual === position && unmatchedVisuals.has(candidateEntry)
    )) ?? visualCreates.find(matchesCapability);
    if (!match) continue;
    unmatchedVisuals.delete(match);
    // Later creates of the same course visual: a recipe may choose one of them for the card, drawn at the
    // first create's moment (its `choose_first_create` hook); Coach otherwise keeps the first.
    const later = visualCreates.filter((candidateEntry) => unmatchedVisuals.has(candidateEntry)
      && candidateEntry.entry.course_visual === position && visualCreates.indexOf(candidateEntry) > visualCreates.indexOf(match));
    const choose = later.length ? RECIPE_HOOKS[visual.capability]?.choose_first_create : undefined;
    const contents = [match, ...later].map((candidateEntry) => candidateEntry.entry.content as Record<string, unknown>);
    const pick = choose?.(contents);
    const chosen = pick !== undefined && Number.isInteger(pick) && pick > 0 && pick <= later.length ? later[pick - 1] : undefined;
    if (chosen) unmatchedVisuals.delete(chosen);
    matchedVisuals.set(chosen ? { ...match, entry: chosen.entry } : match, position);
    // The card's next step, drawn as a revision at its own moment, when the recipe allows it.
    const then = later.length && recipeDeclares(visual.capability, "revised_by_program")
      ? RECIPE_HOOKS[visual.capability]?.then_create?.(contents, chosen ? later.indexOf(chosen) + 1 : 0) : undefined;
    const next = then !== undefined && Number.isInteger(then) && then > 0 && then <= later.length && later[then - 1] !== chosen ? later[then - 1] : undefined;
    // The card is drawn at the first create's moment, so its next step comes later.
    if (next && next.moment > match.moment) {
      unmatchedVisuals.delete(next);
      const content = next.entry.content && typeof next.entry.content === "object" && !Array.isArray(next.entry.content) ? { ...(next.entry.content as Record<string, unknown>) } : {};
      delete content.capability;
      // The card keeps its title unless the next step writes its own (review of #148).
      const drawn = (chosen ?? match).entry.content as { title?: unknown; parameters?: Record<string, unknown> } | undefined;
      const title = drawn?.parameters?.title ?? drawn?.title;
      const nextParameters = (content.parameters && typeof content.parameters === "object" && !Array.isArray(content.parameters) ? content.parameters : {}) as Record<string, unknown>;
      if (title !== undefined && nextParameters.title === undefined && content.title === undefined) content.parameters = { ...nextParameters, title };
      // A program revision never comes before the narration that introduces it (review of #148): before_speech
      // falls back to the default, during the speech.
      const timing = next.entry.timing !== undefined && next.entry.timing !== "before_speech" ? next.entry.timing : undefined;
      revisions.set(position, { moment: next.moment, ...(timing !== undefined ? { timing } : {}), content });
    }
  }
  const fixedCourseCreates = Object.fromEntries([...matchedVisuals].map(([match, position]) => {
    const entry = structuredClone(match.entry);
    delete entry.order;
    delete entry.course_visual;
    delete entry.reusable_item;
    const content = entry.content && typeof entry.content === "object" && !Array.isArray(entry.content)
      ? { ...(entry.content as Record<string, unknown>) }
      : {};
    delete content.capability;
    entry.content = content;
    return [`visual_${position}`, { moment: match.moment, ...entry }];
  }));
  for (const momentValue of candidate.moments) {
    if (!momentValue || typeof momentValue !== "object" || Array.isArray(momentValue)) continue;
    delete (momentValue as Record<string, unknown>).visual_creates;
  }
  if (expectedVisuals.length > 0) candidate.course_visual_creates = fixedCourseCreates;
  else delete candidate.course_visual_creates;
  if (revisions.size) PROGRAM_VISUAL_REVISIONS.set(root as object, revisions);

  const createsByKind = {
    math: collect("math_creates"),
    note: collect("note_creates"),
  };
  const usedBoardCreates = new Set<CreateCandidate>();
  const reusableItems = outline.sections[0]?.reusable_items ?? [];
  const fixedReusableCreates: Record<string, unknown> = {};
  // A widget-only opening still needs the program's ordinary close-focus card.
  // Use the stated goal so that even a malformed widget reaches its own validator.
  if (needsWidgetNote && !createsByKind.note.length && !createsByKind.math.length
    && candidate.moments.some((moment) => moment?.sandbox_widget !== undefined)) {
    fixedReusableCreates.item_1 = { moment: 1, content: { title: outline.title, items: [outline.goals[0]] } };
  }
  reusableItems.forEach((item, index) => {
    if (item.kind !== "board_item" || (item.board_kind !== "math" && item.board_kind !== "note")) return;
    const reusablePosition = index + 1;
    const match = createsByKind[item.board_kind].find((candidateEntry) => (
      !usedBoardCreates.has(candidateEntry)
        && candidateEntry.entry.reusable_item === reusablePosition
    )) ?? createsByKind[item.board_kind].find((candidateEntry) => !usedBoardCreates.has(candidateEntry));
    if (!match) return;
    usedBoardCreates.add(match);
    const entry = structuredClone(match.entry);
    delete entry.order;
    delete entry.reusable_item;
    fixedReusableCreates[`item_${index + 1}`] = { moment: match.moment, ...entry };
  });
  for (const [collection, entries] of Object.entries(createsByKind) as Array<
    ["math" | "note", CreateCandidate[]]
  >) {
    const selected = new Set(entries.filter((entry) => usedBoardCreates.has(entry)).map(({ entry }) => entry));
    const property = collection === "math" ? "math_creates" : "note_creates";
    for (const momentValue of candidate.moments) {
      if (!momentValue || typeof momentValue !== "object" || Array.isArray(momentValue)) continue;
      const moment = momentValue as Record<string, unknown>;
      if (!Array.isArray(moment[property])) continue;
      moment[property] = moment[property].filter((entry) => !selected.has(entry as Record<string, unknown>));
    }
  }
  const expectsReusableBoardCreates = reusableItems.some((item) => (
    item.kind === "board_item" && (item.board_kind === "math" || item.board_kind === "note")
  ));
  if (expectsReusableBoardCreates) candidate.reusable_board_creates = fixedReusableCreates;
  else delete candidate.reusable_board_creates;

  return root;
}

/** A model's typed question as a plan activity by the given board card. */
function lowerAnswerActivity(value: Record<string, unknown>, card: Record<string, unknown>): Record<string, unknown> {
  const { prompt, answer, check, unit, simplest_fraction, hints } = value;
  // An empty unit means the answer has none, not a malformed question.
  const hasUnit = unit !== undefined && !(typeof unit === "string" && !unit.trim());
  return {
    kind: "numeric_answer", prompt, answer, check,
    ...(hasUnit ? { unit } : {}),
    ...(simplest_fraction !== undefined ? { simplest_fraction } : {}),
    hints, reference: structuredClone(card),
  };
}

/** The card a typed question sits by: the last formula or note, else the last card. */
function practiceCard(draft: LessonPlanSectionDraft): Record<string, unknown> | undefined {
  let questionCard: Record<string, unknown> | undefined;
  let lastCard: Record<string, unknown> | undefined;
  draft.moments.forEach((moment, momentOffset) => {
    let item = 0;
    for (const action of moment.actions) {
      if (action.action !== "create") continue;
      item += 1;
      if (action.kind === "sandbox_widget") continue;
      lastCard = { source: "local_board_item", moment: momentOffset + 1, item };
      if (action.kind === "note" || action.kind === "math") questionCard = lastCard;
    }
  });
  return questionCard ?? lastCard;
}

/**
 * The lesson numbers' values after the given (accepted) sections play, teacher animation only: optional student
 * practice is not run while later sections play. The walk is over the sections as the compiler plays them, so a move
 * it leaves out moves nothing (review of #194, B1). `state` and `current` are by the outline's numbers (`shown` names
 * the number a picture shows: the outline's own, no picture holds a copy since the cards state their questions,
 * 2026-11-28). `afterMoment` sees each walked moment once its cards are drawn and its restarts made (`drawn`), and after
 * its animations (`after`).
 */
function numberStateAfter(
  outline: LessonPlanOutline,
  drafts: readonly LessonPlanSectionDraft[],
  afterMoment?: (draftAt: number, momentAt: number, drawn: ReadonlyMap<number, number>, after: ReadonlyMap<number, number>, moment: LessonPlanSectionDraft["moments"][number], shown: (number: number) => number) => void,
): { state: Map<number, number>; current: Map<number, number>; shown: (number: number) => number } {
  const numbers = structuredClone(outline.numbers ?? []);
  const sections = structuredClone(drafts) as unknown as LessonPlanSectionDraft[];
  const shown = (number: number) => number;
  const state = new Map(numbers.map((number, index) => [index + 1, number.initial]));
  // Cards that move their own numbers (the trading mat): one number's animation changes the others too.
  const cards: Array<{ numbers: number[]; hook: NonNullable<RecipeHooks["number_moves"]>; started: number[] }> = [];
  // A card's numbers do not move before the card is drawn, and a card never moves its problem numbers: the compiler
  // leaves such an animation out.
  const cardNumbers = new Set(cardMovedNumbers(sections.flatMap((draft) => draft.moments).flatMap((moment) => moment.actions)));
  for (const [draftAt, draft] of sections.entries()) for (const [momentAt, moment] of draft.moments.entries()) {
    for (const action of moment.actions) {
      if (action.action !== "create" || action.kind !== "visual") continue;
      const content = action.content as LessonPlanVisualContent;
      const hook = RECIPE_HOOKS[content.capability]?.number_moves;
      if (hook && content.numbers?.length && !cards.some((card) => card.numbers.join() === content.numbers!.join())) {
        // The card's state when it is drawn: its lesson numbers as the card reads them there (a chart to build
        // starts empty, whatever number it is to show, unless the section drawing it never builds it), then what its
        // start adds (a hundreds column).
        const initial = content.numbers.map((number) => numbers[number - 1]!.initial);
        // A state shorter than the card's numbers (a mat whose hundreds start at 0) keeps the rest as written.
        const started = [...hook.state(initial, content, draft.moments.slice(momentAt).flatMap((each) => each.actions))];
        initial.forEach((value, position) => { if (started[position] === undefined) started[position] = value; });
        cards.push({ numbers: [...content.numbers], hook, started });
        content.numbers.forEach((number, index) => state.set(number, started[index]!));
      }
    }
    for (const number of moment.restart_numbers ?? []) {
      const card = cards.find((each) => each.numbers.includes(number));
      if (card) card.numbers.forEach((each, index) => state.set(each, card.started[index]!));
      else state.set(number, numbers[number - 1]!.initial);
    }
    const drawn = afterMoment ? new Map(state) : undefined;
    for (const card of cards) {
      const moves = moment.actions.flatMap((action) => (action.action === "animate" && card.numbers.includes(action.number)
        ? [{ position: card.numbers.indexOf(action.number), to: action.end_value }] : []));
      if (!moves.length) continue;
      // The card's state: its lesson numbers where they stand, the rest as it started (a hundreds column).
      const now = [...card.started];
      card.numbers.forEach((number, index) => { now[index] = state.get(number)!; });
      const result = card.hook.moves(now, moves);
      if ("steps" in result && result.steps.length) card.numbers.forEach((number, index) => state.set(number, result.steps.at(-1)!.to[index]!));
    }
    for (const action of moment.actions) {
      if (action.action === "animate" && !cardNumbers.has(action.number)) state.set(action.number, action.end_value);
    }
    afterMoment?.(draftAt, momentAt, drawn!, state, moment, shown);
  }
  const current = new Map((outline.numbers ?? []).map((_number, index) => [index + 1, state.get(index + 1)!]));
  return { state, current, shown };
}

/** A formula, note, list or table as the board shows it; undefined for a picture or an image. */
function boardText(content: LessonPlanBoardContent): string | undefined {
  if ("html" in content) return widgetPromptText(content.title);
  if ("latex" in content) return content.latex;
  if ("text" in content) return content.text;
  if ("items" in content) return [content.title, ...content.items].join("; ");
  if ("columns" in content) return [content.columns, ...content.rows].map((row) => row.join(" | ")).join("; ");
  return undefined;
}

/** What the earlier sections did, for a later section's request (`previous_sections[].taught`, `pictures_now`). */
interface EarlierSectionsRecord {
  sections: Array<{ taught: Array<Record<string, unknown>>; learner_turn?: Array<Record<string, unknown>> }>;
  pictures_now: Array<Record<string, unknown>>;
}

/**
 * What the accepted earlier sections actually did, as information for a later section (owner, 2026-11-27: a later
 * section retold the first, as its request carried only the outline's one-line purposes). Per moment: the narration,
 * the formulas and notes written, the pictures drawn with the lesson numbers they show, the numbers restarted and
 * where the moves took them; then the learner's after-lesson turn, and where each picture's numbers stand now. It is
 * read from the sections as their playable prefix compiled them (`prefixSections`), after the program's adjustments: a
 * move left out, a picture taken out (by the prefix's clean-up, or from the outline, its section written again without
 * it) or an activity dropped is not there. `dropped` names, by section, the activities the compiler then dropped
 * (their places in the compiled sections). The number walk is the one `current_value` comes from.
 */
function earlierSectionsRecord(
  outline: LessonPlanOutline,
  drafts: readonly LessonPlanSectionDraft[],
  dropped: (section: number) => ReadonlySet<number> | undefined,
  /** The compiled sections' reusable slots ("section:old slot" to new slot), as `prefixSections` renumbered them. */
  slots: ReadonlyMap<string, number>,
  /** What played on the cards moved by targets, as the prefix compiled (`CompiledLessonPlan.card_moves`). */
  playedCardMoves: NonNullable<CompiledLessonPlan["card_moves"]> = [],
  /** The creates the prefix drew without the numbers they list (`CompiledLessonPlan.pictures_without_numbers`). */
  withoutNumbers: NonNullable<CompiledLessonPlan["pictures_without_numbers"]> = [],
): EarlierSectionsRecord {
  // The outline's picture, by the slot the section wrote it in: the prefix's clean-up renumbers the slots after a
  // picture it takes out (review of #191, B1), and the outline keeps the slots as written.
  const writtenSlot = new Map([...slots].map(([key, slot]) => [`${key.split(":")[0]}:${slot}`, Number(key.split(":")[1])]));
  const courseVisual = (section: number, action: LessonPlanAction) => {
    if (action.action !== "create" || action.kind !== "visual" || !Number.isInteger(action.reusable_item)) return 0;
    const capability = (action.content as LessonPlanVisualContent).capability;
    const slot = writtenSlot.get(`${section}:${action.reusable_item}`) ?? action.reusable_item;
    return (outline.course_visuals ?? []).findIndex((visual) => visual.create_section === section
      && visual.reusable_item === slot && visual.capability === capability) + 1;
  };
  // A card named by its slot (a target on it): its course visual.
  const cardVisual = (card: { section: number; item: number }) => {
    const slot = writtenSlot.get(`${card.section}:${card.item}`) ?? card.item;
    return (outline.course_visuals ?? []).findIndex((visual) => visual.create_section === card.section && visual.reusable_item === slot) + 1;
  };
  // A picture's numbers as the model wrote them, each with the value the picture shows (a copy's for a picture that
  // holds one): walked numbers are the compiler's (`numberStateAfter`).
  let shown = (number: number) => number;
  const values = (numbers: readonly number[] | undefined, state: ReadonlyMap<number, number>) =>
    (numbers ?? []).map((number) => ({ number: shown(number), value: state.get(number) }));
  const sections: EarlierSectionsRecord["sections"] = drafts.map(() => ({ taught: [] }));
  const pictures: Array<{ visual: number; capability: string; numbers?: number[] }> = [];
  const walk = numberStateAfter(outline, drafts, (draftAt, momentAt, drawn, after, moment, walkShown) => {
    shown = walkShown;
    const wrote: string[] = [];
    const drew: Array<Record<string, unknown>> = [];
    for (const [actionAt, action] of moment.actions.entries()) {
      if ((action.action !== "create" && action.action !== "revise")) continue;
      if (action.kind !== "visual") {
        const text = boardText(action.content);
        if (text) wrote.push(text);
        continue;
      }
      const content = action.content as LessonPlanVisualContent;
      const visual = courseVisual(draftAt + 1, action);
      // The numbers the picture shows as drawn: none when the prefix drew it without the ones its create lists.
      const numbers = withoutNumbers.some((place) => place.section === draftAt + 1 && place.moment === momentAt + 1 && place.action === actionAt + 1) ? undefined : content.numbers;
      if (action.action === "create") pictures.push({ visual, capability: content.capability, ...(numbers ? { numbers } : {}) });
      drew.push({
        ...(visual ? { course_visual: visual } : {}),
        capability: content.capability,
        ...(action.action === "revise" ? { revised: true } : {}),
        ...(numbers?.length ? { numbers: values(numbers, drawn) } : {}),
      });
    }
    const moved = [...after].filter(([number, value]) => drawn.get(number) !== value).map(([number, to]) => ({ number: shown(number), to }));
    // Targets that played on a card (the times-ten card moves by them, never by a lesson number), as compiled: a target
    // left out or already shown is not one; a replay comes first in its moment, as it plays.
    const cardMoves = playedCardMoves.filter((move) => move.section === draftAt + 1 && move.moment === momentAt + 1)
      .map((move) => ({ course_visual: cardVisual(move.card), target: move.target }));
    sections[draftAt]!.taught.push({
      ...(moment.narration ? { narration: moment.narration } : {}),
      ...(wrote.length ? { wrote } : {}),
      ...(drew.length ? { drew } : {}),
      ...(moment.restart_numbers?.length ? { restarted: moment.restart_numbers.map((number) => shown(number)) } : {}),
      ...(moved.length ? { moved } : {}),
      ...(cardMoves.length ? { card_moves: cardMoves } : {}),
    });
  });
  shown = walk.shown;
  const end = walk.state;
  drafts.forEach((draft, draftAt) => {
    const kept = (draft.student_activities ?? []).filter((_activity, index) => !dropped(draftAt + 1)?.has(index));
    // A target on a component card says which parameter and value: a later target on the same card opens from it.
    if (kept.length) sections[draftAt]!.learner_turn = kept.map((activity) => ({ kind: activity.kind, prompt: activity.prompt,
      ...(activity.kind === "component_target" ? { parameter: activity.parameter, target: activity.number_text ?? activity.number ?? activity.on ?? activity.choice } : {}),
      // A held-back answer says which value it asks; with an opening, the numbers it opened on (OLL decision 0044).
      ...(activity.kind === "component_answer" ? { ask: activity.ask } : {}),
      ...((activity.kind === "component_target" || activity.kind === "component_answer") && activity.opens_with ? { opens_with: activity.opens_with } : {}) }));
  });
  return {
    sections,
    pictures_now: pictures.map((picture) => ({
      ...(picture.visual ? { course_visual: picture.visual } : {}),
      capability: picture.capability,
      ...(picture.numbers?.length ? { numbers: values(picture.numbers, end) } : {}),
    })),
  };
}

/** What a section taught, as the practice request reads it. */
function taughtContent(draft: LessonPlanSectionDraft): unknown[] {
  return draft.moments.map((moment) => ({
    narration: moment.narration,
    written: moment.actions.flatMap((action) =>
      action.action === "create" && (action.kind === "math" || action.kind === "note") ? [action.content] : []),
  }));
}

/**
 * A first request's `thinking_question` (offered where it fits): a one-section lesson's thinking question, read as
 * that section's reflection activity. A lesson of more sections writes its questions in later sections, so there it is
 * not read; a blank one is none.
 */
function withThinkingQuestion(written: unknown, plan: LessonPlanOutline): unknown {
  if (!written || typeof written !== "object" || Array.isArray(written) || !("thinking_question" in written)) return written;
  const { thinking_question: question, ...section } = written as Record<string, unknown>;
  if (plan.sections.length !== 1 || typeof question !== "string" || !question.trim()) return section;
  const asked = Array.isArray(section.reflection_activities) ? section.reflection_activities : [];
  return { ...section, reflection_activities: [...asked, { prompt: question }] };
}

function lowerModelSectionDraft(
  value: unknown,
  outline: LessonPlanOutline,
  expectedSection: number,
  requireFixedReusableCreates = false,
  language?: string,
  /** Numbers of a card that moves them itself (the trading mat), drawn in sections already written. */
  earlierCardNumbers: ReadonlySet<number> = new Set(),
  /** The sections already written: a card practice may name a card one of them drew. */
  earlierDrafts: readonly LessonPlanSectionDraft[] = [],
  /** The lesson uses the route B protocol (its offer is route B): a moment may write sets. */
  routeB = false,
  { allowCreate, allowState, stage }: {
    allowCreate: boolean; allowState: boolean; stage?: ReturnType<typeof widgetStageForSection>;
  } = { allowCreate: false, allowState: false },
): LessonPlanSectionDraft {
  // Read before pruning, which copies the section: the program's revisions are keyed by the reconciled object.
  const programRevisions = value && typeof value === "object" ? PROGRAM_VISUAL_REVISIONS.get(value) : undefined;
  const root = pruneModelNulls(value);
  if (!root || typeof root !== "object" || Array.isArray(root)) {
    throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", "$lessonPlanModelSection", "expected an object");
  }
  const candidate = root as Record<string, unknown>;
  const allowedRoot = new Set([
    "version", "section", "moments", "course_visual_creates", "reusable_board_creates",
    "card_activities", "number_activities", "scene3d_activities", "reflection_activities", "answer_activities",
    // Practice on a component card (Phase 2A): a field only in a lesson whose protocol is route B, as `sets`.
    ...(routeB ? [ROUTE_B_PRACTICE] : []),
    ...CARD_COLLECTIONS.flatMap(({ practice }) => (practice ? [practice.collection] : [])),
  ]);
  for (const key of Object.keys(candidate)) {
    if (!allowedRoot.has(key)) throw new LessonPlanError("LESSON_PLAN_UNKNOWN_FIELD", `$lessonPlanModelSection.${key}`, "unknown field");
  }
  if (candidate.section !== undefined && candidate.section !== expectedSection) {
    throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", "$lessonPlanModelSection.section", `expected section ${expectedSection}`);
  }
  if (!Array.isArray(candidate.moments) || candidate.moments.length === 0) {
    throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", "$lessonPlanModelSection.moments", "expected at least one moment");
  }
  if (!allowCreate || !allowState) {
    candidate.moments.forEach((moment, index) => {
      if (moment && typeof moment === "object" && ((!allowCreate && "sandbox_widget" in moment) || (!allowState && "widget_state" in moment))) {
        throw new LessonPlanError("LESSON_PLAN_UNKNOWN_FIELD", `$lessonPlanModelSection.moments[${index}]`,
          "Unsupported field. Use only the fields offered for this moment.");
      }
    });
  }
  if (candidate.card_activities !== undefined && !Array.isArray(candidate.card_activities)) {
    throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", "$lessonPlanModelSection.card_activities", "expected an array");
  }
  if (candidate.number_activities !== undefined && !Array.isArray(candidate.number_activities)) {
    throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", "$lessonPlanModelSection.number_activities", "expected an array");
  }
  if (candidate.scene3d_activities !== undefined && !Array.isArray(candidate.scene3d_activities)) {
    throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", "$lessonPlanModelSection.scene3d_activities", "expected an array");
  }
  if (candidate.reflection_activities !== undefined && !Array.isArray(candidate.reflection_activities)) {
    throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", "$lessonPlanModelSection.reflection_activities", "expected an array");
  }
  if (candidate.answer_activities !== undefined && !Array.isArray(candidate.answer_activities)) {
    throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", "$lessonPlanModelSection.answer_activities", "expected an array");
  }
  const courseVisuals = outline.course_visuals ?? [];
  const courseVisualsToCreate = courseVisuals
    .map((visual, index) => ({ visual, position: index + 1 }))
    .filter(({ visual }) => visual.create_section === expectedSection);
  const reusableBoardItemsToCreate = (outline.sections[expectedSection - 1]?.reusable_items ?? [])
    .map((item, index) => ({ item, position: index + 1 }))
    .filter(({ item }) => item.kind === "board_item" && item.board_kind !== "visual");
  if (requireFixedReusableCreates
    && courseVisualsToCreate.length > 0
    && candidate.course_visual_creates === undefined) {
    throw new LessonPlanError(
      "LESSON_PLAN_COURSE_VISUAL",
      "$lessonPlanModelSection.course_visual_creates",
      "the section must describe every outline-declared visual in the required course visual object",
    );
  }
  const fixedCourseCreates = new Map<number, Array<Record<string, unknown>>>();
  if (candidate.course_visual_creates !== undefined) {
    if (!candidate.course_visual_creates
      || typeof candidate.course_visual_creates !== "object"
      || Array.isArray(candidate.course_visual_creates)) {
      throw new LessonPlanError(
        "LESSON_PLAN_COURSE_VISUAL",
        "$lessonPlanModelSection.course_visual_creates",
        "expected an object containing every required course visual",
      );
    }
    const supplied = candidate.course_visual_creates as Record<string, unknown>;
    const expectedKeys = new Set(courseVisualsToCreate.map(({ position }) => `visual_${position}`));
    for (const key of Object.keys(supplied)) {
      if (!expectedKeys.has(key)) {
        throw new LessonPlanError(
          "LESSON_PLAN_COURSE_VISUAL",
          `$lessonPlanModelSection.course_visual_creates.${key}`,
          "course visual is not declared for this section",
        );
      }
    }
    for (const { visual, position } of courseVisualsToCreate) {
      const key = `visual_${position}`;
      const source = supplied[key];
      const entryPath = `$lessonPlanModelSection.course_visual_creates.${key}`;
      if (!source || typeof source !== "object" || Array.isArray(source)) {
        throw new LessonPlanError("LESSON_PLAN_COURSE_VISUAL", entryPath, "required course visual is missing");
      }
      let entry = { ...(source as Record<string, unknown>) };
      const moment = Number(entry.moment);
      if (!Number.isInteger(moment) || moment < 1 || moment > candidate.moments.length) {
        throw new LessonPlanError("LESSON_PLAN_COURSE_VISUAL", `${entryPath}.moment`, "visual moment is unavailable");
      }
      delete entry.moment;
      const rawContent = entry.content;
      if (!rawContent || typeof rawContent !== "object" || Array.isArray(rawContent)) {
        throw new LessonPlanError("LESSON_PLAN_COURSE_VISUAL", `${entryPath}.content`, "visual content is required");
      }
      entry.course_visual = position;
      entry.content = { capability: visual.capability, ...(rawContent as Record<string, unknown>) };
      entry = withProgramCreateDefaults(entry, "visual", visual.relation);
      const entries = fixedCourseCreates.get(moment) ?? [];
      entries.push(entry);
      fixedCourseCreates.set(moment, entries);
    }
  }
  if (requireFixedReusableCreates
    && reusableBoardItemsToCreate.length > 0
    && candidate.reusable_board_creates === undefined) {
    throw new LessonPlanError(
      "LESSON_PLAN_REUSABLE",
      "$lessonPlanModelSection.reusable_board_creates",
      "the section must describe every outline-declared reusable board item in the required root object",
    );
  }
  const fixedReusableCreates = new Map<number, Record<"math_creates" | "note_creates", Array<Record<string, unknown>>>>();
  if (candidate.reusable_board_creates !== undefined) {
    if (!candidate.reusable_board_creates
      || typeof candidate.reusable_board_creates !== "object"
      || Array.isArray(candidate.reusable_board_creates)) {
      throw new LessonPlanError(
        "LESSON_PLAN_REUSABLE",
        "$lessonPlanModelSection.reusable_board_creates",
        "expected an object containing every required reusable board item",
      );
    }
    const supplied = candidate.reusable_board_creates as Record<string, unknown>;
    const expectedKeys = new Set(reusableBoardItemsToCreate.map(({ position }) => `item_${position}`));
    for (const key of Object.keys(supplied)) {
      if (!expectedKeys.has(key)) {
        throw new LessonPlanError(
          "LESSON_PLAN_REUSABLE",
          `$lessonPlanModelSection.reusable_board_creates.${key}`,
          "reusable board item is not declared for this section",
        );
      }
    }
    for (const { item, position } of reusableBoardItemsToCreate) {
      const key = `item_${position}`;
      const source = supplied[key];
      const entryPath = `$lessonPlanModelSection.reusable_board_creates.${key}`;
      if (!source || typeof source !== "object" || Array.isArray(source)) {
        throw new LessonPlanError("LESSON_PLAN_REUSABLE", entryPath, "required reusable board item is missing");
      }
      let entry = { ...(source as Record<string, unknown>) };
      const moment = Number(entry.moment);
      if (!Number.isInteger(moment) || moment < 1 || moment > candidate.moments.length) {
        throw new LessonPlanError("LESSON_PLAN_REUSABLE", `${entryPath}.moment`, "reusable board item moment is unavailable");
      }
      delete entry.moment;
      entry.reusable_item = position;
      const collection = item.board_kind === "math"
        ? "math_creates"
        : item.board_kind === "note" ? "note_creates" : undefined;
      if (!collection) {
        throw new LessonPlanError(
          "LESSON_PLAN_REUSABLE",
          entryPath,
          `the staged model path cannot create a reusable ${String(item.board_kind)} board item`,
        );
      }
      entry = withProgramCreateDefaults(entry, item.board_kind === "math" ? "math" : "note");
      const entries = fixedReusableCreates.get(moment) ?? { math_creates: [], note_creates: [] };
      entries[collection].push(entry);
      fixedReusableCreates.set(moment, entries);
    }
  }
  const createdCourseVisuals = new Set<number>();
  const momentKeys = new Set([...(allowCreate ? ["sandbox_widget"] : []), ...(allowState ? ["widget_state"] : []), "narration", "delivery", "restart_numbers", "math_marks", "math_links", ...Object.keys(modelActionCollections),
    ...CARD_COLLECTIONS.flatMap(({ moves }) => (moves ? [moves.collection] : [])),
    ...CARD_COLLECTIONS.flatMap(({ additions }) => (additions ? [additions.collection] : [])),
    // A component card's sets (route B): a field only in a lesson whose protocol is route B.
    ...(routeB ? [ROUTE_B_SETS] : [])]);
  // A card named by course visual: the slot its create fills (its section and item), when the outline plans a card of
  // `capability` there up to this section; undefined otherwise (the bootstrap offers any of 16 positions).
  const cardSlot = (position: unknown, capability: string): { section: number; item: number } | undefined => {
    const declaration = Number.isInteger(position) ? courseVisuals[Number(position) - 1] : undefined;
    if (!declaration || declaration.capability !== capability || declaration.create_section > expectedSection) return undefined;
    return { section: declaration.create_section, item: declaration.reusable_item };
  };
  // Card moves and practices the lowering cannot place (a position no card of the kind fills), reported with the
  // draft's other adjustments: the move or the task alone is left out.
  const cardRemovals: LoweringRemoval[] = [];
  const moments = candidate.moments.map((momentValue, momentIndex) => {
    const path = `$lessonPlanModelSection.moments[${momentIndex}]`;
    if (!momentValue || typeof momentValue !== "object" || Array.isArray(momentValue)) {
      throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", path, "expected an object");
    }
    const originalMoment = momentValue as Record<string, unknown>;
    if (candidate.course_visual_creates !== undefined
      && Array.isArray(originalMoment.visual_creates)
      && originalMoment.visual_creates.length > 0) {
      throw new LessonPlanError(
        "LESSON_PLAN_COURSE_VISUAL",
        `${path}.visual_creates`,
        "course visuals are created by the required root object, not by moment arrays",
      );
    }
    if (requireFixedReusableCreates
      && Array.isArray(originalMoment.visual_creates)
      && originalMoment.visual_creates.length > 0) {
      throw new LessonPlanError(
        "LESSON_PLAN_COURSE_VISUAL",
        `${path}.visual_creates`,
        "formal section generation cannot create course visuals through optional moment arrays",
      );
    }
    const transientCreates = (collection: "math_creates" | "note_creates"): unknown[] => (
      ((originalMoment[collection] as unknown[] | undefined) ?? []).map((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
        const transient = { ...(entry as Record<string, unknown>) };
        // The root reusable_board_creates object is the exact, outline-owned
        // source for reusable math and note cards. A model may repeat a stale
        // reusable position on an ordinary moment card; keeping that position
        // can point at a different declared board kind and force a model repair.
        if (candidate.reusable_board_creates !== undefined) delete transient.reusable_item;
        return transient;
      })
    );
    const moment: Record<string, unknown> = {
      ...originalMoment,
      ...(candidate.course_visual_creates === undefined ? {} : {
        visual_creates: fixedCourseCreates.get(momentIndex + 1) ?? [],
      }),
      ...(candidate.reusable_board_creates === undefined ? {} : {
        math_creates: [
          ...transientCreates("math_creates"),
          ...(fixedReusableCreates.get(momentIndex + 1)?.math_creates ?? []),
        ],
        note_creates: [
          ...transientCreates("note_creates"),
          ...(fixedReusableCreates.get(momentIndex + 1)?.note_creates ?? []),
        ],
      }),
    };
    for (const key of Object.keys(moment)) {
      if (!momentKeys.has(key)) throw new LessonPlanError("LESSON_PLAN_UNKNOWN_FIELD", `${path}.${key}`, "unknown field");
    }
    const ordered: Array<{ order: number; action: Record<string, unknown> }> = [];
    const presentations: Record<string, unknown>[] = [];
    for (const [collectionName, descriptor] of Object.entries(modelActionCollections)) {
      const collection = moment[collectionName] ?? [];
      if (!Array.isArray(collection)) {
        throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", `${path}.${collectionName}`, "expected an array");
      }
      collection.forEach((entry, entryIndex) => {
        const entryPath = `${path}.${collectionName}[${entryIndex}]`;
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
          throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", entryPath, "expected an object");
        }
        let action = {
          ...("kind" in descriptor ? { kind: descriptor.kind } : {}),
          ...(entry as Record<string, unknown>),
        };
        if ((entry as Record<string, unknown>).kind === "sandbox_widget" || (entry as Record<string, unknown>).action === "widget_state") {
          throw new LessonPlanError("LESSON_PLAN_UNKNOWN_FIELD", path, "Unsupported field. Use only the fields offered for this moment.");
        }
        if (descriptor.action === "create" && "kind" in descriptor) {
          action = withProgramCreateDefaults(action, descriptor.kind);
        }
        // A recipe whose parameters declare what its lesson numbers are has them written where they go first, so
        // everything below and the lowering read the wired parameters (the figure's `lesson_numbers`, decision 0030
        // amendment 3; owner, 2026-12-02). What was wired, and what was left out, is recorded.
        const declaring = action.content as { capability?: unknown; parameters?: unknown } | undefined;
        const wire = collectionName === "visual_creates" && typeof declaring?.capability === "string" ? RECIPE_HOOKS[declaring.capability]?.wire_parameters : undefined;
        if (wire && declaring?.parameters && typeof declaring.parameters === "object" && !Array.isArray(declaring.parameters)) {
          const { parameters, records } = wire(declaring.parameters as Record<string, unknown>, outline.numbers);
          action = { ...action, content: { ...declaring, parameters } };
          for (const record of records) {
            cardRemovals.push({ kind: record.kind ?? "number_declaration", ...(record.number ? { number: record.number } : {}), reason: record.reason, detail: `${entryPath}.content.parameters.${record.detail}` });
          }
        }
        // A card that takes no lesson numbers (one moved by targets on it) reads none a create writes on it, as the
        // old habit of a positional card would: they are not read, recorded.
        const created = action.content as { capability?: unknown; numbers?: unknown } | undefined;
        if (collectionName === "visual_creates" && Array.isArray(created?.numbers) && created.numbers.length
          && CARD_COLLECTIONS.some(({ capability, moves }) => moves && capability === created.capability)) {
          cardRemovals.push({ kind: "number_interaction_removed", reason: "card_numbers_not_read", detail: `${entryPath}.content.numbers: the ${String(created.capability)} card takes no lesson numbers; ${JSON.stringify(created.numbers)} not read` });
        }
        // A recipe that reads its lesson numbers from its parameters and records the ones listed but unused (the figure,
        // decision 0030 amendment 1, item 4): a slider the outline planned for it that no part uses is recorded here,
        // where the reply's list is still seen.
        // The numbers it declares count as listed (amendment 3): on a figure the outline plans for a later section, whose
        // create has no number list, a declared number that ends up unused is recorded too.
        const declaredHere = typeof created?.capability === "string"
          ? (RECIPE_HOOKS[created.capability]?.declared_numbers?.((created as { parameters?: Record<string, unknown> }).parameters) ?? [])
            .filter((number) => number <= (outline.numbers?.length ?? 0)) : [];
        const listed = [...new Set([...(Array.isArray(created?.numbers) ? created.numbers.filter((number): number is number => typeof number === "number") : []), ...declaredHere])];
        if (collectionName === "visual_creates" && listed.length && typeof created?.capability === "string"
          && (LESSON_PLAN_CAPABILITY_REGISTRY[created.capability as LessonPlanCapability] as { records_unused_numbers?: boolean } | undefined)?.records_unused_numbers) {
          const parameters = (created as { parameters?: Record<string, unknown> }).parameters;
          const used = new Set(RECIPE_HOOKS[created.capability]?.numbers_from_parameters?.(parameters ?? {}, { numberCount: outline.numbers?.length ?? 0, limit: 16 }) ?? []);
          const unused = listed.filter((number) => !used.has(number));
          if (unused.length) {
            cardRemovals.push({ kind: "number_interaction_removed", reason: "figure_numbers_unused", detail: `${entryPath}.content.numbers: the outline planned ${unused.map((number) => `n${number}`).join(", ")} for this ${created.capability}, and no part of it uses ${unused.length > 1 ? "them" : "it"}: no slider` });
          }
        }
        if (collectionName === "visual_creates" && courseVisualsToCreate.length > 0) {
          const visualPosition = Number(action.course_visual);
          const declaration = courseVisuals[visualPosition - 1];
          if (!Number.isInteger(visualPosition)
            || !declaration
            || declaration.create_section !== expectedSection) {
            throw new LessonPlanError("LESSON_PLAN_COURSE_VISUAL", `${entryPath}.course_visual`, "visual position is not created by this section");
          }
          if (createdCourseVisuals.has(visualPosition)) {
            throw new LessonPlanError("LESSON_PLAN_COURSE_VISUAL", `${entryPath}.course_visual`, "course visual is created more than once");
          }
          const content = action.content as Record<string, unknown> | undefined;
          if (!content || content.capability !== declaration.capability) {
            throw new LessonPlanError("LESSON_PLAN_COURSE_VISUAL", `${entryPath}.content.capability`, "visual capability does not match its course position");
          }
          createdCourseVisuals.add(visualPosition);
          action.reusable_item = declaration.reusable_item;
          if (declaration.relation === "comparison") action.distinct_visual = true;
          delete action.course_visual;
        }
        const lowered = {
          action: descriptor.action,
          ...lowerModelActionReferences(
            descriptor.action,
            action,
            momentIndex + 1,
            outline.numbers?.length ?? 0,
            (outline.numbers ?? []).map((number) => number.label ?? ""),
          ),
        };
        if (descriptor.action === "create") ordered.push({ order: ordered.length + 1, action: lowered });
        else presentations.push(lowered);
      });
    }
    for (const field of ["sandbox_widget", "widget_state"] as const) {
      if (moment[field] === undefined) continue;
      const entry = field === "sandbox_widget" ? coerceWidgetCreate(moment[field], `${path}.${field}`) : moment[field];
      const fields = field === "sandbox_widget" ? ["content", "timing"] : ["state", "timing", "duration_intent"];
      if (!entry || typeof entry !== "object" || Array.isArray(entry) || Object.keys(entry).some((key) => !fields.includes(key))) {
        throw new LessonPlanError("LESSON_PLAN_SANDBOX_WIDGET", `${path}.${field}`, `Use an object with only ${fields.join(", ")}. No grading or bindings.`);
      }
      const action = field === "sandbox_widget"
        ? { action: "create", kind: field, role: "main_visual", placement: { relation: "new_region" }, ...entry }
        : { action: field, ...entry };
      ordered.push({ order: ordered.length + 1, action });
    }
    // All creates must have local addresses before we resolve focus and pointing.
    for (const action of presentations) ordered.push({ order: ordered.length + 1, action });
    // A card's next step (a recipe's `then_create`): a revision of the card, first in this moment, as the
    // create the model wrote here would have been.
    for (const [position, revision] of programRevisions ?? []) {
      const declaration = courseVisuals[position - 1];
      if (revision.moment !== momentIndex + 1 || !declaration) continue;
      // The card by its place in this section (a reusable item is filled only once the section is done):
      // the moment that creates it, and its place among that moment's creates, which come first in a moment.
      const created = [...fixedCourseCreates].find(([, entries]) => entries.some((entry) => entry.course_visual === position));
      if (!created || created[0] >= revision.moment) continue;
      const item = created[1].findIndex((entry) => entry.course_visual === position) + 1;
      ordered.push({
        order: 0,
        action: {
          action: "revise",
          ...lowerModelActionReferences(
            "revise",
            {
              kind: "visual",
              reference: { source: "local_board_item", moment: created[0], item },
              content: { capability: declaration.capability, ...revision.content },
              reason: lessonText(language, "画面的下一步"),
              ...(revision.timing !== undefined ? { timing: revision.timing } : {}),
            },
            momentIndex + 1,
            outline.numbers?.length ?? 0,
            (outline.numbers ?? []).map((number) => number.label ?? ""),
          ),
        },
      });
    }
    // Targets on a card (`card_moves`): after the moment's own actions, in the order written.
    for (const { capability, moves } of CARD_COLLECTIONS) {
      if (!moves) continue;
      const collection = moment[moves.collection] ?? [];
      if (!Array.isArray(collection)) throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", `${path}.${moves.collection}`, "expected an array");
      collection.forEach((entry, entryIndex) => {
        const entryPath = `${path}.${moves.collection}[${entryIndex}]`;
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", entryPath, "expected an object");
        const move = entry as Record<string, unknown>;
        const card = cardSlot(move.course_visual, capability);
        if (!card) {
          cardRemovals.push({ kind: "plot_view_adjusted", reason: "card_move_left_out", detail: `${entryPath}: course visual ${String(move.course_visual)} is no ${capability} card planned up to this section; left out` });
          return;
        }
        ordered.push({ order: ordered.length + 1, action: {
          action: "card_move", card, to: move[moves.target],
          ...(move.timing !== undefined ? { timing: move.timing } : {}),
        } });
      });
    }
    // Sets of a component card (route B trial, OLL decision 0032): after the moment's own actions, in the order written.
    // The value is read from the field the parameter's type names (`number`, `on`, `choice`, `number_text`); the program never guesses.
    {
      const collection = moment[ROUTE_B_SETS] ?? [];
      if (!Array.isArray(collection)) throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", `${path}.${ROUTE_B_SETS}`, "expected an array");
      collection.forEach((entry, entryIndex) => {
        const entryPath = `${path}.${ROUTE_B_SETS}[${entryIndex}]`;
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", entryPath, "expected an object");
        const set = entry as Record<string, unknown>;
        const declaration = Number.isInteger(set.course_visual) ? courseVisuals[Number(set.course_visual) - 1] : undefined;
        // Only a card this section uses (the cards its request lists, each with its parameters now; review of #246).
        if (!declaration || !isRouteBCapability(declaration.capability) || declaration.create_section > expectedSection
          || !declaration.use_sections.includes(expectedSection)) {
          cardRemovals.push({ kind: "component_set_left_out", reason: "set_left_out", detail: `${entryPath}: course visual ${String(set.course_visual)} is no component card this section uses; left out` });
          return;
        }
        // Whether the card has the parameter and the value is in its type's field is the compiler's check, so that a
        // fault names the card and the lesson keeps its picture or its section.
        ordered.push({ order: ordered.length + 1, action: {
          action: "set", card: { section: declaration.create_section, item: declaration.reusable_item }, parameter: set.parameter,
          ...Object.fromEntries(ROUTE_B_VALUE_FIELD_NAMES.flatMap((field) => (set[field] !== undefined ? [[field, set[field]]] : []))),
          ...(set.timing !== undefined ? { timing: set.timing } : {}),
        } as LessonPlanAction });
      });
    }
    // Parts added to a figure on the board (`card_additions`; decision 0030 amendment 1): after the moment's own
    // actions, in the order written.
    for (const { capability, additions } of CARD_COLLECTIONS) {
      if (!additions) continue;
      const collection = moment[additions.collection] ?? [];
      if (!Array.isArray(collection)) throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", `${path}.${additions.collection}`, "expected an array");
      collection.forEach((entry, entryIndex) => {
        const entryPath = `${path}.${additions.collection}[${entryIndex}]`;
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", entryPath, "expected an object");
        const { course_visual: courseVisual, timing, ...parts } = entry as Record<string, unknown>;
        const card = cardSlot(courseVisual, capability);
        if (!card) {
          cardRemovals.push({ kind: "plot_view_adjusted", reason: "card_add_left_out", detail: `${entryPath}: course visual ${String(courseVisual)} is no ${capability} card planned up to this section; left out` });
          return;
        }
        ordered.push({ order: ordered.length + 1, action: { action: "card_add", card, parts, ...(timing !== undefined ? { timing } : {}) } });
      });
    }
    ordered.sort((left, right) => left.order - right.order);
    if (ordered.length > 48) {
      throw new LessonPlanError("LESSON_PLAN_ACTIONS", `${path}.actions`, "expected at most 48 ordered actions");
    }
    // A replay of a number the outline does not declare (the bootstrap offers any of 16 before the outline is read)
    // replays nothing: left out, recorded, never a section repair.
    let restarts = moment.restart_numbers;
    if (Array.isArray(restarts)) {
      const declared = outline.numbers?.length ?? 0;
      const kept = restarts.filter((number) => Number.isInteger(number) && Number(number) >= 1 && Number(number) <= declared);
      if (kept.length !== restarts.length) {
        cardRemovals.push({ kind: "number_interaction_removed", reason: "restart_number_not_declared", detail: `${path}.restart_numbers: ${JSON.stringify(restarts.filter((number) => !kept.includes(number)))} not declared in the outline; left out` });
        restarts = kept.length ? kept : undefined;
      }
    }
    // Marks, links and continued lines (OLL 0046): what the board can draw goes with the moment, the rest is left out,
    // recorded; the compiler resolves their lines.
    const actions = ordered.map((item) => item.action);
    const annotations = settleModelMathAnnotations(moment, actions as unknown as Array<Record<string, unknown>>, path,
      (removal) => cardRemovals.push({ kind: "math_annotation_left_out", ...removal }));
    return {
      narration: moment.narration,
      ...(restarts !== undefined ? { restart_numbers: restarts } : {}),
      delivery: moment.delivery,
      actions,
      ...annotations,
    };
  });
  for (const { position } of courseVisualsToCreate) {
    if (!createdCourseVisuals.has(position)) {
      throw new LessonPlanError(
        "LESSON_PLAN_COURSE_VISUAL",
        "$lessonPlanModelSection.moments",
        `course visual ${position} was not created`,
      );
    }
  }
  // Numbers this section's number line shows, and counts its visuals draw (squares in a row). Their
  // targets stay as written: snapping a count to the slider's step turned 9 squares into 8.975, and moving
  // a met target to the end of the model's range (10) went past what the array draws, so compile refused
  // the program's own value (Coach #78 review). A visual created in an earlier section is not seen here,
  // and its targets are rounded as for any slider.
  const numberLineNumbers = new Set(moments.flatMap((moment) => moment.actions).flatMap((action) => {
    const entry = action as { action?: string; kind?: string; content?: { capability?: string; numbers?: number[] } };
    if (entry.action !== "create" || entry.kind !== "visual" || !entry.content?.capability) return [];
    if (isNumberLineCapability(entry.content.capability)) return entry.content.numbers ?? [];
    const policies = LESSON_PLAN_CAPABILITY_REGISTRY[entry.content.capability as keyof typeof LESSON_PLAN_CAPABILITY_REGISTRY]?.number_input_policies ?? [];
    return (entry.content.numbers ?? []).filter((_number, index) => policies[index] && countRange(policies[index]!));
  }));
  // Numbers of a card that moves them itself: this section's, and those of sections already written.
  const cardNumbers = new Set([...earlierCardNumbers, ...cardMovedNumbers(moments.flatMap((moment) => moment.actions))]);
  const activities: Array<{ order: number; activity: Record<string, unknown> }> = [];
  const removed: LoweringRemoval[] = [];
  // A card practice names its card (`course_visual`, the outline's course visual); the program never picks one for it
  // (owner, 2026-11-28; review of #205: "the card this section draws, else the latest" put one card's words on another
  // card's task). The card must be a tap card that builds its own practice, the first of its kind, drawn by this
  // section; anything else is left out and recorded, never moved to another card. It is lowered to the number task a
  // card's practice has always been, on the card's first number that is not the problem's (`practiceCards`), which no
  // other picture shows on a copy; the program builds the task from the practice numbers and reads no value.
  const sectionActions = moments.flatMap((moment) => moment.actions);
  const namedCard = (named: unknown): PracticeCard | string => {
    if (!Number.isInteger(named)) return "no_card_named";
    const visual = outline.course_visuals?.[Number(named) - 1];
    if (!visual) return "no_such_course_visual";
    if (!recipeBuildsOwnPractice(visual.capability)) return "not_a_practice_card";
    if (visual.create_section > expectedSection) return "card_drawn_later";
    const actions = visual.create_section === expectedSection ? sectionActions
      : (earlierDrafts[visual.create_section - 1]?.moments ?? []).flatMap((moment) => moment.actions);
    const create = actions.find((action) => {
      const entry = action as { action?: string; kind?: string; reusable_item?: number; content?: { capability?: string } };
      return entry.action === "create" && entry.kind === "visual" && entry.content?.capability === visual.capability && entry.reusable_item === visual.reusable_item;
    });
    if (!create) return "card_not_on_board";
    if (!cardHasPracticeNumber(create)) return "card_without_practice_number";
    return practiceCards([create])[0] ?? "card_not_on_board";
  };
  (candidate.card_activities as unknown[] | undefined ?? []).forEach((value, index) => {
    const itemPath = `$lessonPlanModelSection.card_activities[${index}]`;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", itemPath, "expected an object");
    }
    const { course_visual: named, goal, prompt, hints, success_message } = value as Record<string, unknown>;
    const card = namedCard(named);
    if (typeof card === "string") {
      removed.push({ kind: "card_practice_removed", reason: card, detail: `${itemPath}: course_visual ${String(named)} is not a card on the board that builds a practice` });
      return;
    }
    const fault = taskWordsFault({ goal: goal ?? prompt, hints, success_message });
    if (fault.task) {
      removed.push({ kind: "card_practice_removed", reason: "words_malformed", detail: `${itemPath}.${fault.task}: ${fault.detail}` });
      return;
    }
    if (fault.message) removed.push({ kind: "success_message_removed", reason: "words_malformed", detail: `${itemPath}.success_message: ${fault.detail}` });
    activities.push({ order: activities.length + 1, activity: {
      kind: "number_target",
      prompt: goal ?? prompt,
      hints,
      ...(success_message !== undefined && !fault.message ? { success_message } : {}),
      hint_after_attempts: PROGRAM_HINT_AFTER_ATTEMPTS,
      number_controls: [{ number: card.number, controls: ["slider"] }],
      value: outline.numbers?.[card.number - 1]?.initial ?? 0,
      tolerance: 0.5,
    } });
  });
  const collectActivities = (values: unknown[], kind: "number_target" | "scene3d_view", path: string): void => {
    values.forEach((activity, index) => {
      const itemPath = `${path}[${index}]`;
      if (!activity || typeof activity !== "object" || Array.isArray(activity)) {
        throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", itemPath, "expected an object");
      }
      // A number task's words are its goal (`goal`); a reply written before says `prompt`.
      const { goal, ...written } = activity as Record<string, unknown>;
      let lowered = kind === "number_target" && goal !== undefined && written.prompt === undefined ? { prompt: goal, ...written } : { ...written };
      const order = activities.length + 1;
      // A task on a number the outline does not declare (the bootstrap offers any of 16 before the outline is read):
      // a task is optional, so it goes alone, recorded, never a section repair.
      if (kind === "number_target" && !(Number.isInteger(lowered.number) && Number(lowered.number) >= 1 && Number(lowered.number) <= (outline.numbers?.length ?? 0))) {
        cardRemovals.push({ kind: "number_interaction_removed", reason: "activity_number_not_declared", detail: `${itemPath}: number ${String(lowered.number)} is not declared in the outline; the task is left out` });
        return;
      }
      // A target written outside the range (two whole numbers past it, which a schema past the provider's budget leaves
      // to Coach, `withinProviderBudget`): held as the range holds a lesson number; one it cannot hold (a whole part past
      // 10^12) leaves the task out alone, recorded, never a repair.
      if (kind === "number_target" && Number.isInteger(lowered.value_mantissa) && Number.isInteger(lowered.value_scale)
        && (Math.abs(Number(lowered.value_mantissa)) > 1_000_000_000_000 || Number(lowered.value_scale) < 0 || Number(lowered.value_scale) > 12)) {
        const held = modelDecimalWithinRange(Number(lowered.value_mantissa), Number(lowered.value_scale));
        if (!held) {
          cardRemovals.push({ kind: "number_interaction_removed", number: Number(lowered.number), reason: "number_out_of_range", detail: `${itemPath}: { value_mantissa: ${String(lowered.value_mantissa)}, value_scale: ${String(lowered.value_scale)} } is outside a lesson number (a whole part past 10^12); the task is left out` });
          return;
        }
        lowered = { ...lowered, value_mantissa: held.mantissa, value_scale: held.scale };
      }
      // A target outside its number's range (A3 review: range 0 to 5, target 10) is no task the slider can do: held to the
      // range it would ask for 10 and check 5. Left out alone, recorded, as an undeclared number is; a card that moves
      // its numbers by its own rules checks its own targets.
      const target = lowered as Record<string, unknown>;
      if (kind === "number_target" && !cardNumbers.has(Number(target.number))
        && Number.isInteger(target.value_mantissa) && Number.isInteger(target.value_scale)) {
        const definition = outline.numbers![Number(target.number) - 1]!;
        const requested = Number(target.value_mantissa) / 10 ** Number(target.value_scale);
        const [minimum, maximum] = [Number(definition.min), Number(definition.max)];
        // Strictly outside: no slack past either end (5.01 on 0 to 5 would ask for 5.01 and check 5; A3 review). The
        // allowance is only for floating-point rounding of the written decimal.
        const rounding = Math.max(Math.abs(minimum), Math.abs(maximum), 1) * 1e-12;
        if (requested < minimum - rounding || requested > maximum + rounding) {
          cardRemovals.push({ kind: "number_interaction_removed", number: Number(target.number), reason: "target_out_of_range", detail: `${itemPath}: the target ${requested} is outside n${String(target.number)}'s range ${minimum} to ${maximum}; the task is left out` });
          return;
        }
      }
      if (kind === "number_target" && lowered.reference !== undefined) {
        lowered.reference = lowerModelReference(lowered.reference, candidate.moments.length);
      }
      lowered = lowerModelActivityNumbers(lowered, kind, itemPath, outline, expectedSection, language, numberLineNumbers, cardNumbers);
      // The words as the task keeps them (the program's own where it moved a met target): a task whose words the plan
      // cannot take is left out and recorded, never repaired (review of #205, round 2).
      if (kind === "number_target") {
        const fault = taskWordsFault({ goal: lowered.prompt, hints: lowered.hints, success_message: lowered.success_message });
        if (fault.task) {
          const number = (lowered.number_controls as Array<{ number: number }> | undefined)?.[0]?.number;
          removed.push({ kind: "number_interaction_removed", ...(number !== undefined ? { number } : {}), reason: "words_malformed", detail: `${itemPath}.${fault.task}: ${fault.detail}` });
          return;
        }
        if (fault.message) {
          delete lowered.success_message;
          removed.push({ kind: "success_message_removed", reason: "words_malformed", detail: `${itemPath}.success_message: ${fault.detail}` });
        }
      }
      activities.push({ order, activity: { kind, ...lowered } });
    });
  };
  collectActivities(candidate.number_activities ?? [], "number_target", "$lessonPlanModelSection.number_activities");
  collectActivities(candidate.scene3d_activities ?? [], "scene3d_view", "$lessonPlanModelSection.scene3d_activities");
  // The learner's practice on a card (`card_practice`): its card by course visual, its own fields, its words. One object
  // per card (the schema offers no list; a reply written before as a list is read entry by entry).
  for (const { capability, practice } of CARD_COLLECTIONS) {
    if (!practice || candidate[practice.collection] === undefined) continue;
    const written = candidate[practice.collection];
    const values = Array.isArray(written) ? written : [written];
    values.forEach((value, index) => {
      const itemPath = `$lessonPlanModelSection.${practice.collection}${Array.isArray(written) ? `[${index}]` : ""}`;
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", itemPath, "expected an object");
      const { course_visual: position, ...rest } = value as Record<string, unknown>;
      const card = cardSlot(position, capability);
      if (!card) {
        cardRemovals.push({ kind: "card_practice_removed", reason: "card_practice_not_on_card", detail: `${itemPath}: course visual ${String(position)} is no ${capability} card planned up to this section; the task is left out` });
        return;
      }
      // Its words follow every learner task's (#205): the goal (a reply written before says `prompt`), the hints, the
      // praise; words the plan cannot take leave the task out, recorded, never a repair.
      const { goal, prompt, hints, success_message, hint_after_attempts: _ignored, ...fields } = rest;
      const fault = taskWordsFault({ goal: goal ?? prompt, hints, success_message });
      if (fault.task) {
        cardRemovals.push({ kind: "card_practice_removed", reason: "words_malformed", detail: `${itemPath}.${fault.task}: ${fault.detail}` });
        return;
      }
      // The card's own fields, each of the kind its recipe declares (a practice is optional: one the plan cannot take is
      // left out, recorded, never a repair; what a value means is the card's own to check when it builds the task).
      const malformed = Object.entries(recipeCardPractice(capability)?.properties ?? {})
        .map(([name, property]) => [name, cardPracticeFieldFault(fields[name], property)] as const).find(([, said]) => said !== undefined);
      if (malformed) {
        cardRemovals.push({ kind: "card_practice_removed", reason: "field_malformed", detail: `${itemPath}.${malformed[0]}: expected ${malformed[1]}; the task is left out` });
        return;
      }
      if (fault.message) cardRemovals.push({ kind: "success_message_removed", reason: "words_malformed", detail: `${itemPath}.success_message: ${fault.detail}` });
      activities.push({ order: activities.length + 1, activity: {
        kind: "card_practice", card, ...fields, prompt: goal ?? prompt, hints,
        ...(success_message !== undefined && !fault.message ? { success_message } : {}),
        hint_after_attempts: PROGRAM_HINT_AFTER_ATTEMPTS,
      } });
    });
  }
  // Practice targets on a component card (Phase 2A; OLL decision 0032 amendment 3).
  for (const activity of lowerComponentActivities(candidate[ROUTE_B_PRACTICE], courseVisuals, expectedSection, cardRemovals, "earlier",
    expectedSection === outline.sections.length)) {
    activities.push({ order: activities.length + 1, activity });
  }
  // A thinking question sits by the last formula or note this section wrote
  // (the program chooses the card; the model writes only question and answer).
  // A typed question prefers that card too, otherwise the last card of any kind.
  // A section that draws no card (a later section that only moves the card already on the board) asks
  // beside the latest card an earlier section kept on the board. Neither question is ever dropped
  // silently: one with no card anywhere is recorded as removed (owner, 2026-11-24).
  const earlierCard = latestReusableBefore(outline, expectedSection);
  let questionCard: Record<string, unknown> | undefined;
  let lastCard: Record<string, unknown> | undefined;
  let widgetCard: Record<string, unknown> | undefined;
  (moments as Array<{ actions?: Array<Record<string, unknown>> }>).forEach((moment, momentOffset) => {
    let item = 0;
    for (const action of moment.actions ?? []) {
      if (action.action !== "create") continue;
      item += 1;
      if (action.kind === "sandbox_widget") {
        widgetCard = { source: "local_board_item", moment: momentOffset + 1, item };
        continue;
      }
      lastCard = { source: "local_board_item", moment: momentOffset + 1, item };
      if (action.kind === "note" || action.kind === "math") questionCard = lastCard;
    }
  });
  (candidate.reflection_activities as unknown[] | undefined ?? []).forEach((value, index) => {
    const itemPath = `$lessonPlanModelSection.reflection_activities[${index}]`;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", itemPath, "expected an object");
    }
    // A reply recorded before the question became prompt-only may still carry its answer; a blank one is none.
    const { prompt, answer } = value as Record<string, unknown>;
    const card = questionCard ?? lastCard ?? widgetCard ?? earlierCard;
    if (!card) {
      removed.push({ reason: "no_card_for_question", detail: `${itemPath}: the lesson has no card to ask beside` });
      return;
    }
    const written = answer === undefined || (typeof answer === "string" && !answer.trim()) ? {} : { answer };
    activities.push({ order: activities.length + 1, activity: { kind: "reflection", prompt, ...written, reference: structuredClone(card) } });
  });
  // A typed question naming a card's held-back answer (owner 2026-12-15, A) is that card's ask, after its practice.
  const routed = routeCardAnswers(candidate.answer_activities as unknown[] | undefined ?? [], courseVisuals, "$lessonPlanModelSection.answer_activities", cardRemovals,
    cardAnswerValues(courseVisuals, courseVisuals.flatMap((visual, index) => (isRouteBCapability(visual.capability) && visual.create_section < expectedSection
      && visual.use_sections.includes(expectedSection) ? [index + 1] : []))));
  for (const activity of lowerComponentActivities(routed.onCard, courseVisuals, expectedSection, cardRemovals, "earlier", false, "$lessonPlanModelSection.answer_activities(card_answer)")) {
    activities.push({ order: activities.length + 1, activity });
  }
  routed.generic.forEach(({ value, index }) => {
    const itemPath = `$lessonPlanModelSection.answer_activities[${index}]`;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", itemPath, "expected an object");
    }
    const card = questionCard ?? lastCard ?? earlierCard;
    if (!card) {
      removed.push({ reason: "no_card_for_question", detail: `${itemPath}: the lesson has no card to ask beside` });
      return;
    }
    activities.push({ order: activities.length + 1, activity: lowerAnswerActivity(value as Record<string, unknown>, card) });
  });
  activities.sort((left, right) => left.order - right.order);
  let latestBoardReference: Record<string, unknown> | undefined = earlierCard;
  let latestVisualReference: Record<string, unknown> | undefined;
  let latestVisualCapability: keyof typeof LESSON_PLAN_CAPABILITIES | undefined;
  // A new widget reserves this section even if it is written in a later moment.
  let activeWidget: Record<string, unknown> | undefined = stage?.inherits && !widgetCard ? { source: "active_widget" } : undefined;
  const earlierItem = earlierCard && outline.sections[earlierCard.section - 1]?.reusable_items?.[earlierCard.item - 1];
  if (activeWidget) {
    latestVisualReference = activeWidget;
  } else if (earlierItem?.board_kind === "visual") {
    latestVisualReference = earlierCard;
    latestVisualCapability = earlierItem.capability;
  }
  const localCounts: Array<Record<"local_board_item" | "local_connection" | "local_group", number>> = [];
  const localCapabilities = new Map<string, keyof typeof LESSON_PLAN_CAPABILITIES | undefined>();
  const currentReusableTargets = new Map<number, {
    reference: Record<string, unknown>;
    capability?: keyof typeof LESSON_PLAN_CAPABILITIES;
  }>();
  const activeVisualReferences = (): Record<string, unknown>[] => [
    ...(activeWidget ? [activeWidget] : []),
    ...courseVisuals.flatMap((visual) => {
      if (!visual.use_sections.includes(expectedSection)) return [];
      if (visual.create_section < expectedSection) {
        return [{
          source: "reusable",
          section: visual.create_section,
          item: visual.reusable_item,
        }];
      }
      const current = currentReusableTargets.get(visual.reusable_item)?.reference;
      return current ? [structuredClone(current)] : [];
    }),
  ];
  moments.forEach((moment, momentIndex) => {
    const currentCounts = { local_board_item: 0, local_connection: 0, local_group: 0 };
    const existingLocal = (value: unknown): boolean => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return false;
      const reference = value as Record<string, unknown>;
      if (!["local_board_item", "local_connection", "local_group"].includes(String(reference.source))) return true;
      const referencedMoment = Number(reference.moment);
      const item = Number(reference.item);
      const counts = referencedMoment === momentIndex + 1
        ? currentCounts
        : localCounts[referencedMoment - 1];
      return Number.isInteger(referencedMoment) && referencedMoment > 0
        && Number.isInteger(item) && item > 0
        && counts !== undefined
        && item <= counts[reference.source as keyof typeof counts];
    };
    const presentationReference = (value: unknown, preferVisual = false): unknown => {
      const original = value && typeof value === "object" && !Array.isArray(value)
        ? value as Record<string, unknown>
        : undefined;
      let reference = original ? { ...original } : undefined;
      let capability: keyof typeof LESSON_PLAN_CAPABILITIES | undefined;
      if (reference?.source === "reusable" && reference.section === expectedSection) {
        const mapped = currentReusableTargets.get(Number(reference.item));
        reference = mapped ? structuredClone(mapped.reference) : undefined;
        capability = mapped?.capability;
      } else if (reference?.source === "reusable") {
        const section = Number(reference.section);
        const item = Number(reference.item);
        const declaration = outline.sections[section - 1]?.reusable_items?.[item - 1];
        if (!declaration || section >= expectedSection) reference = undefined;
        else capability = declaration.capability;
      } else if (reference && ["local_board_item", "local_connection", "local_group"].includes(String(reference.source))) {
        if (!existingLocal(reference)) reference = undefined;
        else if (reference.source === "local_board_item") {
          capability = localCapabilities.get(`${reference.moment}:${reference.item}`);
        }
      }
      const part = original?.part;
      const needsVisual = preferVisual || (part && typeof part === "object" && !Array.isArray(part)
        && (part as Record<string, unknown>).kind === "capability");
      if (!reference) {
        const fallback = needsVisual ? latestVisualReference : latestBoardReference;
        if (!fallback) return undefined;
        reference = structuredClone(fallback);
        capability = needsVisual ? latestVisualCapability : undefined;
      }
      if (needsVisual) {
        const role = part && typeof part === "object" && !Array.isArray(part)
          ? (part as Record<string, unknown>).role
          : undefined;
        if (capability && typeof role === "string" && LESSON_PLAN_CAPABILITIES[capability].includes(role)) {
          reference.part = part;
        } else {
          delete reference.part;
        }
      } else if (part !== undefined) {
        reference.part = part;
      }
      return reference;
    };
    const normalizedActions: Record<string, unknown>[] = [];
    const currentReferenceTimings = new Map<string, number>();
    const referenceTimingRank = (value: unknown): number => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return 0;
      const reference = value as Record<string, unknown>;
      if (reference.moment !== momentIndex + 1
        || !["local_board_item", "local_connection", "local_group"].includes(String(reference.source))) {
        return 0;
      }
      return currentReferenceTimings.get(`${reference.source}:${reference.item}`) ?? 0;
    };
    const ensureActionAfterReferences = (
      action: Record<string, unknown>,
      references: unknown[],
    ): void => {
      const requiredRank = Math.max(0, ...references.map(referenceTimingRank));
      const rank = actionTimingRank(action.timing);
      if (rank >= 0 && rank < requiredRank) {
        action.timing = LESSON_PLAN_TIMINGS[requiredRank];
      }
    };
    moment.actions.forEach((action) => {
      if (action.action === "create") {
        const placement = action.placement && typeof action.placement === "object" && !Array.isArray(action.placement)
          ? { ...(action.placement as Record<string, unknown>) }
          : { relation: "new_region" };
        delete placement.reference;
        const anchor = action.kind === "visual" && placement.relation === "right_of"
          ? stage?.anchors.get(Number(action.reusable_item)) ?? latestBoardReference : latestBoardReference;
        if (placement.relation !== "new_region" && anchor) {
          placement.reference = structuredClone(anchor);
          ensureActionAfterReferences(action, [placement.reference]);
        } else if (placement.relation !== "new_region") {
          placement.relation = "new_region";
        }
        action.placement = placement;
        currentCounts.local_board_item += 1;
        latestBoardReference = {
          source: "local_board_item",
          moment: momentIndex + 1,
          item: currentCounts.local_board_item,
        };
        currentReferenceTimings.set(
          `local_board_item:${currentCounts.local_board_item}`,
          actionTimingRank(action.timing),
        );
        const capability = action.kind === "visual"
          && action.content && typeof action.content === "object" && !Array.isArray(action.content)
          && typeof (action.content as Record<string, unknown>).capability === "string"
          && (action.content as Record<string, unknown>).capability! in LESSON_PLAN_CAPABILITIES
          ? (action.content as Record<string, unknown>).capability as keyof typeof LESSON_PLAN_CAPABILITIES
          : undefined;
        localCapabilities.set(`${momentIndex + 1}:${currentCounts.local_board_item}`, capability);
        if (Number.isInteger(action.reusable_item) && Number(action.reusable_item) > 0) {
          currentReusableTargets.set(Number(action.reusable_item), {
            reference: structuredClone(latestBoardReference),
            ...(capability ? { capability } : {}),
          });
        }
        if (action.kind === "sandbox_widget") activeWidget = latestBoardReference;
        if (capability || action.kind === "sandbox_widget") {
          latestVisualReference = structuredClone(latestBoardReference);
          latestVisualCapability = capability;
        }
      } else if (action.action === "emphasize" || action.action === "point_at") {
        const reference = presentationReference(action.reference, action.action === "point_at");
        if (reference === undefined) return;
        action.reference = reference;
        ensureActionAfterReferences(action, [reference]);
      } else if (action.action === "focus") {
        const supplied = Array.isArray(action.references)
          ? action.references.map((reference) => presentationReference(reference)).filter((reference) => reference !== undefined)
          : [];
        const references = supplied.length > 0
          ? supplied
          : activeVisualReferences().length > 0
            ? activeVisualReferences()
            : [latestVisualReference ?? latestBoardReference].filter((reference) => reference !== undefined);
        const unique = [...new Map(references.map((reference) => [JSON.stringify(reference), reference])).values()];
        if (unique.length === 0) return;
        action.references = unique;
        ensureActionAfterReferences(action, unique);
      }
      normalizedActions.push(action);
      if (action.action === "connect") {
        currentCounts.local_connection += 1;
        currentReferenceTimings.set(
          `local_connection:${currentCounts.local_connection}`,
          actionTimingRank(action.timing),
        );
      }
      if (action.action === "group") {
        currentCounts.local_group += 1;
        currentReferenceTimings.set(
          `local_group:${currentCounts.local_group}`,
          actionTimingRank(action.timing),
        );
      }
    });
    moment.actions = normalizedActions;
    if (moment.actions.length === 0 && latestBoardReference) {
      moment.actions.push({
        action: "focus",
        references: [structuredClone(latestBoardReference)],
        intent: lessonText(language, "继续观察当前画面"),
        timing: "after_speech",
      });
    }
    localCounts.push(currentCounts);
  });
  const sceneCapabilities = new Set(ALL_CAPABILITY_NAMES.filter((capability) => (
    LESSON_PLAN_CAPABILITY_REGISTRY[capability].output_kinds.includes("scene3d" as never)
  )));
  let sceneReference: Record<string, unknown> | undefined;
  for (const [item, target] of [...currentReusableTargets.entries()].reverse()) {
    if (target.capability && sceneCapabilities.has(target.capability)) {
      void item;
      sceneReference = structuredClone(target.reference);
      break;
    }
  }
  if (!sceneReference) {
    for (const [key, capability] of [...localCapabilities.entries()].reverse()) {
      if (!capability || !sceneCapabilities.has(capability)) continue;
      const [moment, item] = key.split(":").map(Number);
      sceneReference = { source: "local_board_item", moment, item };
      break;
    }
  }
  if (!sceneReference) {
    for (let section = expectedSection - 1; section >= 1 && !sceneReference; section -= 1) {
      const reusableItems = outline.sections[section - 1]?.reusable_items ?? [];
      for (let item = reusableItems.length; item >= 1; item -= 1) {
        const declaration = reusableItems[item - 1];
        if (declaration.capability && sceneCapabilities.has(declaration.capability)) {
          sceneReference = { source: "reusable", section, item };
          break;
        }
      }
    }
  }
  for (const item of activities) {
    if (item.activity.kind !== "scene3d_view") continue;
    if (!sceneReference) {
      throw new LessonPlanError(
        "LESSON_PLAN_ACTIVITY",
        "$lessonPlanModelSection.scene3d_activities",
        "a 3D view activity requires an existing 3D visual",
      );
    }
    item.activity.reference = structuredClone(sceneReference);
  }
  const draft: LessonPlanSectionDraft = {
    version: outline.version,
    section: expectedSection,
    moments: moments as LessonPlanSectionDraft["moments"],
    student_activities: activities.map((item) => item.activity) as LessonPlanSectionDraft["student_activities"],
  };
  if (removed.length || cardRemovals.length) LOWERING_REMOVALS.set(draft, [...removed, ...cardRemovals]);
  return draft;
}

/** The practice targets a section keeps (the schema's own list length, which the provider's schema drops). */
const COMPONENT_PRACTICE_MAX = 4;
/** The hints a task holds (OLL's authoring schema). */

/**
 * Practice targets on a component card (Phase 2A; OLL decision 0032 amendment 3): its card by course visual, the
 * parameter as a set writes it, the value in its type's field, its words. A practice is optional: one on no component
 * card this section uses, or with no parameter, or whose words the plan cannot take, is left out alone, recorded, never
 * a repair. Whether the card takes the target where the task opens is OLL's own check, at compile.
 */
function lowerComponentActivities(
  written: unknown,
  courseVisuals: NonNullable<LessonPlanOutline["course_visuals"]>,
  section: number,
  removals: LoweringRemoval[],
  /**
   * "earlier": a section's request, which offers the cards earlier sections drew; "this": the practice request after a
   * one-section lesson; a list: the practice request after a longer lesson, which states these course visuals.
   */
  drawn: "earlier" | "this" | readonly number[],
  /** The lesson's last section's request: a target may carry its spoken invitation (owner, 2026-12-07, C(a)). */
  invitations = false,
  /** Where the entries were written: component_activities, or the typed questions routed to a card (owner 2026-12-15, A). */
  path = `$lessonPlanModelSection.${ROUTE_B_PRACTICE}`,
): LessonPlanStudentActivity[] {
  if (written === undefined) return [];
  // A practice is optional: a malformed list or entry loses only itself, recorded, never the section (review of #247).
  if (!Array.isArray(written)) {
    removals.push({ kind: "card_practice_removed", reason: "component_practice_left_out", detail: `${path}: expected an array; left out` });
    return [];
  }
  return written.flatMap((value, index) => {
    const itemPath = `${path}[${index}]`;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      removals.push({ kind: "card_practice_removed", reason: "component_practice_left_out", detail: `${itemPath}: expected an object; left out` });
      return [];
    }
    // At most COMPONENT_PRACTICE_MAX a section: the provider's schema keeps no list length (review of #247).
    if (index >= COMPONENT_PRACTICE_MAX) {
      removals.push({ kind: "card_practice_removed", reason: "component_practice_left_out", detail: `${itemPath}: more than ${COMPONENT_PRACTICE_MAX} practice targets in a section; left out` });
      return [];
    }
    const entry = value as Record<string, unknown>;
    const { course_visual: position, parameter, goal, prompt, success_message, invitation, ask, opens_with } = entry;
    const declaration = Number.isInteger(position) ? courseVisuals[Number(position) - 1] : undefined;
    // Only a card the request stated (its parameters and the learner's range): drawn before this section, or, after a
    // one-section lesson, in it, or one the after-lesson request listed. A target in the reply that draws its card is
    // left out (review of #247).
    const stated = typeof drawn === "string"
      ? declaration !== undefined && declaration.use_sections.includes(section)
        && (drawn === "earlier" ? declaration.create_section < section : declaration.create_section <= section)
      : drawn.includes(Number(position));
    if (!declaration || !isRouteBCapability(declaration.capability) || !stated) {
      removals.push({ kind: "card_practice_removed", reason: "component_practice_left_out", detail: `${itemPath}: course visual ${String(position)} is no component card this request states; the task is left out` });
      return [];
    }
    // A held-back answer names the value the card keeps back (OLL decision 0044); a target names the parameter.
    const asking = typeof ask === "string" && ask.trim().length > 0;
    if (!asking && (typeof parameter !== "string" || !parameter.trim())) {
      removals.push({ kind: "card_practice_removed", reason: "component_practice_left_out", detail: `${itemPath}.parameter: expected the parameter's address, such as shown or rows.r2.value; the task is left out` });
      return [];
    }
    // The question's numbers the card opens on (OLL decision 0044): each its parameter and its value in its type's field.
    // A malformed opening loses only its task, recorded.
    let opening: Array<Record<string, unknown>> | undefined;
    if (opens_with !== undefined && !(Array.isArray(opens_with) && opens_with.length === 0)) {
      const items = Array.isArray(opens_with) ? opens_with : [];
      const malformed = !Array.isArray(opens_with) || items.length > 8
        || items.some((item) => !item || typeof item !== "object" || typeof (item as Record<string, unknown>).parameter !== "string");
      if (malformed) {
        removals.push({ kind: "card_practice_removed", reason: "component_practice_left_out", detail: `${itemPath}.opens_with: expected up to 8 entries, each a parameter and its value; the task is left out` });
        return [];
      }
      opening = items.map((item) => Object.fromEntries(Object.entries(item as Record<string, unknown>)
        .filter(([key, field]) => key === "parameter" || ((ROUTE_B_VALUE_FIELD_NAMES as readonly string[]).includes(key) && field !== undefined))));
    }
    // A card task carries no hint the model writes (owner, 2026-12-08, A): the program marks the control the task
    // changes. Hints in a reply written before are not read.
    const fault = taskWordsFault({ goal: goal ?? prompt, success_message });
    if (fault.task) {
      removals.push({ kind: "card_practice_removed", reason: "words_malformed", detail: `${itemPath}.${fault.task}: ${fault.detail}` });
      return [];
    }
    if (fault.message) removals.push({ kind: "success_message_removed", reason: "words_malformed", detail: `${itemPath}.success_message: ${fault.detail}` });
    // An invitation the plan cannot take goes alone, recorded; the target stays. Only the last section's request offers one.
    const invitationOk = invitations && typeof invitation === "string" && invitation.trim().length > 0 && invitation.length <= 480;
    if (invitations && invitation !== undefined && !invitationOk) {
      removals.push({ kind: "card_practice_removed", reason: "invitation_left_out", detail: `${itemPath}.invitation: expected a non-empty string of at most 480 characters; the task is kept without it` });
    }
    if (asking) {
      return [{
        kind: "component_answer", card: { section: declaration.create_section, item: declaration.reusable_item }, ask: (ask as string).trim(),
        ...(opening ? { opens_with: opening } : {}),
        prompt: (goal ?? prompt) as string,
        ...(success_message !== undefined && !fault.message ? { success_message: success_message as string } : {}),
      } as LessonPlanStudentActivity];
    }
    return [{
      kind: "component_target", card: { section: declaration.create_section, item: declaration.reusable_item }, parameter,
      ...(opening ? { opens_with: opening } : {}),
      ...(invitationOk ? { invitation: (invitation as string).trim() } : {}),
      ...Object.fromEntries(ROUTE_B_VALUE_FIELD_NAMES.flatMap((field) => (entry[field] !== undefined ? [[field, entry[field]]] : []))),
      // The term its number is written in (a hundred grid's unit, option A): the compiler converts it.
      ...Object.fromEntries(ROUTE_B_TARGET_TERM_NAMES.flatMap((name) => (typeof entry[name] === "string" ? [[name, entry[name]]] : []))),
      prompt: (goal ?? prompt) as string,
      ...(success_message !== undefined && !fault.message ? { success_message: success_message as string } : {}),
    } as LessonPlanStudentActivity];
  });
}

/** The terms a practice target on the cards at these course-visual positions may state (a hundred grid's unit, option A). */
const targetTermsOf = (outline: LessonPlanOutline, positions: readonly number[]) => routeBTargetTerms(positions.map((position) => outline.course_visuals?.[position - 1]?.capability));
/** The components of the cards at these course-visual positions: a card that holds answers back has its own practice branches (OLL decision 0044). */
const capabilitiesAt = (outline: LessonPlanOutline | undefined, positions: readonly number[]) => positions.map((position) => outline?.course_visuals?.[position - 1]?.capability);
/** Whether a stated card has a number written as text (a number line's): its targets take `number_text`. */
const numberTextOf = (outline: LessonPlanOutline, positions: readonly number[]) => positions.some((position) => routeBTakesNumberText(outline.course_visuals?.[position - 1]?.capability));
/** The request's lines for these cards: how a number, and how a time, is written as text (each only when a card takes it). */
const numberWordsOf = (outline: LessonPlanOutline, positions: readonly number[]) => positions.some((position) => routeBTakesNumberWords(outline.course_visuals?.[position - 1]?.capability));
const timeTextOf = (outline: LessonPlanOutline, positions: readonly number[]) => positions.some((position) => routeBTakesTimeText(outline.course_visuals?.[position - 1]?.capability));

/** A question, card practice, number task or praise the lowering could not keep: a question's is an `answer_activity_removed`. */
interface LoweringRemoval { kind?: "math_annotation_left_out" | "card_practice_removed" | "number_interaction_removed" | "success_message_removed" | "plot_view_adjusted" | "component_set_left_out" | "model_number_removed" | "number_declaration" | "card_answer_noted"; number?: number; reason: string; detail: string }

/**
 * The selector values a request's typed questions can name a card's held-back answer by (owner 2026-12-15, A): one per
 * answer of each card it states that holds answers back. Empty when it states none: then no question is routed.
 */
function cardAnswerValues(courseVisuals: NonNullable<LessonPlanOutline["course_visuals"]>, positions: readonly number[]): Set<string> {
  return new Set(positions.flatMap((position) => routeBAnswerFacts(courseVisuals[position - 1]?.capability).map((fact) => routeBCardAnswerValue(position, fact))));
}

/**
 * Typed questions that name a card's held-back answer (owner 2026-12-15, A), read before any check of a typed question:
 * each becomes that card's `ask`, as component_activities writes one (its prompt the goal, its opening the card's
 * numbers), for `lowerComponentActivities` and OLL's own check at compile, so the model's own answer, check, hints and
 * simplest_fraction are never read for it and never discard it. Whose card each opening number is on is checked here:
 * a number of another card leaves the question out, recorded. A question naming no card answer (`none`) stays a typed
 * question, judged as before; one with no selector where the request offered it is read as `none`, recorded; `none`
 * with an opening keeps the question and drops the opening, recorded. A value the request did not offer leaves the
 * question out, recorded: it was written as a card question, so it is never judged by the model's own answer.
 */
function routeCardAnswers(written: readonly unknown[], courseVisuals: NonNullable<LessonPlanOutline["course_visuals"]>, path: string,
  removals: LoweringRemoval[], offered: ReadonlySet<string>): { generic: Array<{ value: unknown; index: number }>; onCard: Array<Record<string, unknown>> } {
  const generic: Array<{ value: unknown; index: number }> = [];
  const onCard: Array<Record<string, unknown>> = [];
  written.forEach((value, index) => {
    if (!offered.size || !value || typeof value !== "object" || Array.isArray(value)) { generic.push({ value, index }); return; }
    const itemPath = `${path}[${index}]`;
    const { card_answer: selector, opens_with: opening, ...rest } = value as Record<string, unknown>;
    const opens = Array.isArray(opening) && opening.length > 0;
    if (selector === undefined || selector === ROUTE_B_NO_CARD_ANSWER) {
      if (selector === undefined) removals.push({ kind: "card_answer_noted", reason: "card_answer_missing", detail: `${itemPath}: no card_answer; read as none, a typed question judged by its own answer` });
      if (opens) removals.push({ kind: "card_answer_noted", reason: "card_answer_opening_ignored", detail: `${itemPath}.opens_with: a question naming no card answer opens no card; the opening is not read` });
      generic.push({ value: rest, index });
      return;
    }
    if (typeof selector !== "string" || !offered.has(selector)) {
      removals.push({ kind: "card_practice_removed", reason: "card_answer_unknown", detail: `${itemPath}.card_answer: ${JSON.stringify(selector)} is no card answer this request offered; the question is left out` });
      return;
    }
    const split = selector.indexOf(":");
    const position = Number(selector.slice(0, split)), fact = selector.slice(split + 1);
    const numbers = routeBAnswerOpeningAddresses(courseVisuals[position - 1]?.capability);
    const foreign = opens ? (opening as unknown[]).flatMap((item) => {
      const parameter = item && typeof item === "object" ? (item as Record<string, unknown>).parameter : undefined;
      return typeof parameter === "string" && numbers.includes(parameter) ? [] : [String(parameter)];
    }) : [];
    if (foreign.length) {
      removals.push({ kind: "card_practice_removed", reason: "card_answer_opening_not_on_card", detail: `${itemPath}.opens_with: ${foreign.map((each) => `'${each}'`).join(", ")} is no number of course visual ${position}'s card (${numbers.join(", ")}); the question is left out` });
      return;
    }
    onCard.push({ course_visual: position, ask: fact, ...(opens ? { opens_with: opening } : {}), goal: rest.prompt });
  });
  return { generic, onCard };
}

/**
 * The decimals a section's reply wrote outside what a lesson number holds, each left out with the number or the entry
 * that held it (`coerceModelNumbers` with drops): recorded with the draft's other removals, never a repair. Only a
 * schema past the provider's budget leaves that range to Coach (`withinProviderBudget`).
 */
function noteModelNumberDrops(draft: LessonPlanSectionDraft, drops: readonly ModelNumberDrop[]): void {
  if (!drops.length) return;
  LOWERING_REMOVALS.set(draft, [
    ...(LOWERING_REMOVALS.get(draft) ?? []),
    ...drops.map(({ path, detail }) => ({ kind: "model_number_removed" as const, reason: "number_out_of_range", detail: `${path}: ${detail}` })),
  ]);
}

/** What the lowering could not keep (`LoweringRemoval`), by draft, reported with the draft's other adjustments. */
const LOWERING_REMOVALS = new WeakMap<LessonPlanSectionDraft, LoweringRemoval[]>();

/**
 * What the plan cannot take in a learner task's words as the model writes them (`goal`, `hints`, `success_message`; the
 * limits are the plan's, `resolveLessonPlan`). A task whose goal or hints it cannot take is left out and recorded, and a
 * praise it cannot take is left out, the task kept: never a repair, which a reply that writes them again would turn into
 * a lost lesson (owner: a task that cannot be met drops only that task; review of #205, round 2).
 */
function taskWordsFault(words: { goal: unknown; hints?: unknown; success_message: unknown }): { task?: "goal" | "hints"; message?: true; detail?: string } {
  const ok = (value: unknown) => typeof value === "string" && value.trim().length > 0 && value.length <= 480;
  const detail = "expected a non-empty string of at most 480 characters";
  if (!ok(words.goal)) return { task: "goal", detail };
  // A card task has no hints (owner, 2026-12-08, A); every other task needs at least one.
  if ("hints" in words) {
    if (!Array.isArray(words.hints) || words.hints.length === 0) return { task: "hints", detail: "a task needs at least one hint" };
    if (!words.hints.every(ok)) return { task: "hints", detail: `each hint is ${detail.replace("expected ", "")}` };
  }
  if (words.success_message !== undefined && !ok(words.success_message)) return { message: true, detail };
  return {};
}

function inputContext(input: LessonPlanGenerationInput): Record<string, unknown> {
  if (!input.turn_id.trim()) throw new Error("turn_id is required");
  if (!input.learner_request.trim()) throw new Error("learner_request is required");
  return {
    learner_request: input.learner_request,
    input_modality: input.input_modality ?? null,
    language: input.language ?? "zh-CN",
    learner_context: input.learner_context ?? null,
    tutor_context: input.tutor_context ?? null,
    teacher_profile: input.teacher_profile?.trim() ? input.teacher_profile : null,
    learner_background: input.learner_background?.trim() ? input.learner_background : null,
    current_lesson: input.current_lesson?.trim() ? input.current_lesson : null,
    teacher_experiences: input.teacher_experiences?.trim() ? input.teacher_experiences : null,
  };
}

function compactModelContext(context: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(context).filter(([key, value]) => key !== "input_modality"
      && value !== null
      && value !== undefined),
  );
}

const requestSentenceBoundary = /(?:\r?\n+|[。！？!?；;]+)/u;
const requestSequenceBoundary = /[，,]\s*(?=(?:再(?:请|用|展示|说明|解释|让|给|比较|演示|带|分析|推导|证明)|然后|接着|最后|随后|同时|并且|并请|并让|还要|另外|此外))/u;

function cleanRequestPart(value: string): string {
  return value.replace(/\s+/gu, " ").trim();
}

/**
 * Produces stable source fragments for coverage checks without asking another
 * model and without using subject-specific keywords. The split is deliberately
 * conservative: ordinary conjunctions such as “单位圆和正弦图” stay together;
 * sentence boundaries and explicit sequencing phrases start a new requirement.
 */
export function deriveLessonRequestParts(learnerRequest: string): string[] {
  const source = cleanRequestPart(learnerRequest);
  if (!source) throw new Error("learner_request is required");
  const parts = source
    .split(requestSentenceBoundary)
    .flatMap((sentence) => sentence.split(requestSequenceBoundary))
    .map(cleanRequestPart)
    .filter(Boolean);
  if (parts.length <= 64) return parts;
  return [...parts.slice(0, 63), parts.slice(63).join("；")];
}

function requestParts(input: LessonPlanGenerationInput): string[] {
  const parts = input.request_parts ?? deriveLessonRequestParts(input.learner_request);
  if (parts.length === 0 || parts.length > 64) throw new Error("request_parts must contain 1 to 64 items");
  return parts.map((part, index) => {
    if (typeof part !== "string" || !part.trim()) throw new Error(`request_parts[${index}] must be non-empty`);
    return part;
  });
}

/**
 * A typed question whose prompt writes its own answer as the example or restatement (A3, owner 2026-12-18): what the
 * record says, or undefined. One check for a section's questions and a practice request's.
 */
function answerLeak(activity: unknown): { reason: "answer_shown_in_prompt"; detail: string } | undefined {
  const { prompt, answer } = (activity ?? {}) as { prompt?: unknown; answer?: unknown };
  if (typeof prompt !== "string" || typeof answer !== "string") return undefined;
  const shown = answerShownInPrompt(prompt, answer);
  return shown === undefined ? undefined : { reason: "answer_shown_in_prompt", detail: `the prompt writes the answer ${answer}: "${shown}"` };
}

function executableNumberIndexesForSection(
  outline: LessonPlanOutline,
  drafts: LessonPlanSectionDraft[],
  sectionNumber: number,
): number[] {
  const all = (outline.numbers ?? []).map((_number, index) => index + 1);
  const courseVisuals = outline.course_visuals ?? [];
  if (courseVisuals.some((visual) => visual.create_section === sectionNumber)) return all;
  const indexes = new Set<number>();
  for (const visual of courseVisuals) {
    // Earlier visuals and their controls remain on the board. A later practice
    // may use them even when its outline does not focus that visual.
    if (visual.create_section >= sectionNumber) continue;
    const source = drafts[visual.create_section - 1];
    for (const moment of source?.moments ?? []) {
      for (const action of moment.actions) {
        if (action.action !== "create" || action.kind !== "visual") continue;
        if (action.content.capability !== visual.capability
          || action.reusable_item !== visual.reusable_item) continue;
        for (const number of action.content.numbers ?? []) indexes.add(number);
      }
    }
  }
  return [...indexes].sort((left, right) => left - right);
}

/**
 * The numbers a later section's learner task may move (`number_activities`): those with the learner's control, but not
 * a number of a tap card an earlier section drew, whose practice is the card's own (a card practice). So the walk the
 * program gives a number line beside the make-ten card, and a second card's demonstration, are never offered for a
 * task (review set 2, MT-02 and MT-09: "set the first step to the right place" pointed at a number no one can move).
 */
function taskNumberIndexesForSection(
  outline: LessonPlanOutline,
  drafts: readonly LessonPlanSectionDraft[],
  sectionNumber: number,
  allowedNumberIndexes: readonly number[],
): number[] {
  const earlier = drafts.slice(0, sectionNumber - 1).flatMap((draft) => draft.moments).flatMap((moment) => moment.actions);
  const cardNumbers = new Set(earlier.flatMap((action) => (
    action.action === "create" && action.kind === "visual" && recipeBuildsOwnPractice(action.content.capability) ? action.content.numbers ?? [] : [])));
  return allowedNumberIndexes.filter((number) => outline.numbers?.[number - 1]?.student_control !== undefined && !cardNumbers.has(number));
}

/**
 * The Director's facts as a section call reads them (North Star M4): the approach the lesson opens with, the key, and
 * the other approaches as alternatives. None when the outline kept no Director facts (`settleDirectorFacts`).
 */
function directorContext(outline: LessonPlanOutline): Record<string, unknown> {
  if (!outline.approaches?.length || outline.lead === undefined) return {};
  const lead = outline.approaches[outline.lead - 1];
  if (!lead) return {};
  const others = outline.approaches.filter((_approach, index) => index !== outline.lead! - 1);
  return {
    approach: structuredClone(lead),
    ...(outline.insight === undefined ? {} : { insight: outline.insight }),
    ...(others.length ? { other_approaches: structuredClone(others) } : {}),
  };
}

function sectionPromptContext(
  outline: LessonPlanOutline,
  sectionNumber: number,
  allowedNumberIndexes: readonly number[],
  currentNumbers: Map<number, number>,
  earlier?: EarlierSectionsRecord,
  language?: string,
): Record<string, unknown> {
  const section = outline.sections[sectionNumber - 1];
  const allowedNumbers = new Set(allowedNumberIndexes);
  return {
    title: outline.title,
    goals: outline.goals,
    ...directorContext(outline),
    ...(outline.numbers?.length ? {
      numbers: outline.numbers.map((number, index) => ({
        number: index + 1,
        label: number.label,
        initial: number.initial,
        current_value: currentNumbers.get(index + 1) ?? number.initial,
        min: number.min,
        max: number.max,
        ...(number.unit === undefined ? {} : { unit: number.unit }),
      })).filter(({ number }) => allowedNumbers.has(number)),
    } : {}),
    section: {
      section: sectionNumber,
      purpose: section?.purpose,
      reusable_items: (section?.reusable_items ?? []).map((item, index) => ({
        item: index + 1,
        ...item,
      })),
    },
    previous_sections: outline.sections.slice(0, sectionNumber - 1).map((previous, index) => ({
      section: index + 1,
      purpose: previous.purpose,
      reusable_items: (previous.reusable_items ?? []).map((item, itemIndex) => ({
        item: itemIndex + 1,
        ...item,
      })),
      ...earlier?.sections[index],
    })),
    ...(earlier?.pictures_now.length ? { pictures_now: earlier.pictures_now } : {}),
  };
}

function unsupportedSectionResponse(error: unknown, previousError?: unknown, language?: string): string | undefined {
  if (!(error instanceof LessonPlanError)) return undefined;
  if (error.code === "LESSON_PLAN_UNSUPPORTED_REQUIREMENT") {
    return lessonText(language, "目前还不能完整生成这节课，因为其中包含尚未支持的画面或互动。");
  }
  if (error.code === "LESSON_PLAN_EXPRESSION"
    && /multi-curve comparison currently supports static formulas only/u.test(error.message)
    && previousError instanceof LessonPlanError
    && previousError.code === error.code
    && previousError.message === error.message) {
    return lessonText(language, "目前还不能在同一张函数图中同时展示静态曲线和随数值变化的另一条曲线。");
  }
  return undefined;
}

function sectionIndexFromError(error: unknown, sectionCount: number): number | undefined {
  if (!(error instanceof LessonPlanError)) return undefined;
  const draftMatch = error.path.match(/\$lessonPlanSectionDrafts\[(\d+)\]/u);
  const planMatch = error.path.match(/\$lessonPlan\.sections\[(\d+)\]/u);
  const offset = Number(draftMatch?.[1] ?? planMatch?.[1]);
  return Number.isInteger(offset) && offset >= 0 && offset < sectionCount ? offset + 1 : undefined;
}

// Resolve the action in the exact normalized draft being assembled. Other creates or
// removed actions can change its index between the model reply and validation.
function assembleGeneratedPlan(outline: LessonPlanOutline, drafts: LessonPlanSectionDraft[], options?: CompileLessonPlanOptions): LessonPlan {
  try {
    return assembleLessonPlan(outline, drafts, options);
  } catch (error) {
    if (!(error instanceof LessonPlanError)) throw error;
    const match = /^\$lessonPlan\.sections\[(\d+)\]\.moments\[(\d+)\]\.actions\[(\d+)\]/u.exec(error.path);
    if (!match) throw error;
    const action = drafts[Number(match[1])]?.moments[Number(match[2])]?.actions[Number(match[3])];
    const field = action?.action === "create" && action.kind === "sandbox_widget" ? action.kind
      : action?.action === "widget_state" ? action.action : undefined;
    if (!field) throw error;
    const path = error.path.replace(/\.actions\[\d+\]/u, `.${field}`);
    throw new LessonPlanError(error.code, path, error.message.slice(error.path.length + 2));
  }
}

function compilePrefix(
  outline: LessonPlanOutline,
  drafts: LessonPlanSectionDraft[],
  options: CompileLessonPlanOptions | undefined,
): CompiledLessonPlan {
  // A playable prefix holds the practice targets on component cards back until the whole lesson is written: a later
  // section's set can change where a task opens, and a task once delivered must stay (review of #247). Practice opens
  // after the lesson, so a learner sees no difference.
  return compileAndValidateLessonPlan(prefixPlan(outline, drafts, options), {
    ...options, construction_rules: "explicit-v1",
    ...(drafts.length < outline.sections.length ? { hold_component_targets: true } : {}),
  });
}

/** The lesson plan a playable prefix compiles: the one a compile fault's path points into. */
function prefixPlan(
  outline: LessonPlanOutline,
  drafts: LessonPlanSectionDraft[],
  options: CompileLessonPlanOptions | undefined,
): LessonPlan {
  const normalized = prefixSections(outline, drafts, options);
  return assembleGeneratedPlan(normalized.outline, normalized.drafts, options);
}

/**
 * A playable prefix's outline and sections as it compiles them: after the program's clean-up of pictures, duplicate
 * cards and number interactions that cannot run (`normalizeExecutableNumberInteractions`).
 */
function prefixSections(
  outline: LessonPlanOutline,
  drafts: LessonPlanSectionDraft[],
  options: CompileLessonPlanOptions | undefined,
): ReturnType<typeof normalizeExecutableNumberInteractions> {
  const sectionCount = drafts.length;
  let focus: { source: "reusable"; section: number; item: number } | undefined;
  for (let section = sectionCount; section >= 1 && !focus; section -= 1) {
    const createdItems = drafts[section - 1]?.moments.flatMap((moment) => moment.actions)
      .flatMap((action) => action.action === "create" && Number.isInteger(action.reusable_item)
        ? [Number(action.reusable_item)] : []) ?? [];
    const item = createdItems.length > 0 ? Math.max(...createdItems) : undefined;
    if (item !== undefined) focus = { source: "reusable", section, item };
  }
  if (!focus) {
    throw new LessonPlanError(
      "LESSON_PLAN_PROGRESSIVE_FOCUS",
      "$lessonPlanOutline.sections[0].reusable_items",
      "the first playable prefix requires at least one declared reusable item",
    );
  }
  const prefixOutlineBase = structuredClone(outline);
  delete prefixOutlineBase.request_coverage;
  // Section drafts have already been lowered to concrete reusable-item
  // positions. course_visuals constrains authoring of the complete course, but
  // its future use_sections are deliberately outside a progressive prefix.
  // Keeping that complete list would make an otherwise valid prefix fail only
  // because its later sections have not arrived yet.
  delete prefixOutlineBase.course_visuals;
  const prefixOutline: LessonPlanOutline = {
    ...prefixOutlineBase,
    sections: structuredClone(outline.sections.slice(0, sectionCount)),
    // The result is written at the end of the last section, so a part holds it from the first part that holds that
    // section on: a published Step never changes later (C1).
    close: { summary: lessonText(options?.language, "课程内容仍在继续生成。"), focus: [focus], ...(sectionCount === outline.sections.length && outline.close.result ? { result: structuredClone(outline.close.result) } : {}) },
  };
  return normalizeExecutableNumberInteractions(prefixOutline, drafts);
}

/**
 * The outline without the course visuals of `capability` that `section` was to create, and the visuals related
 * to them; undefined when there are none, or when any of them belongs to an earlier, already published
 * section. Their reusable items go, later items move up, the sections from `section` on no longer offer
 * the recipe, and an earlier picture still in use just before `section` is offered to it. Owner, 2026-11-25: a picture that keeps breaking its own limits costs that picture, not the
 * lesson (BT-32, check 3: the trading mat in section 2 was refused three times and the lesson was lost).
 * With `keepSectionItem`, a section left with no reusable item gets an empty note slot, which that section writes.
 */
export function withdrawSectionVisual(
  outline: LessonPlanOutline,
  section: number,
  capability: string,
  expectedRequestParts: number,
  keepSectionItem = false,
  only?: number,
): LessonPlanOutline | undefined {
  const visuals = outline.course_visuals ?? [];
  // `only`: that one course visual of the kind (a later card of a kind a lesson holds one of), not every one the
  // section creates.
  const dropped = new Set(visuals.flatMap((visual, index) => (
    visual.capability === capability && visual.create_section === section && (only === undefined || only === index + 1) ? [index + 1] : [])));
  if (!dropped.size) return undefined;
  // A picture related to one that goes goes with it, from this section on; one an earlier section drew (already on the
  // board) stays, unlinked, a picture of its own, as the overflow and number-sharing paths unlink a card (review of
  // #206: a later card listed first, an earlier diagram declared supporting it, made every withdrawal impossible).
  const unlinked = new Set<number>();
  for (let changed = true; changed;) {
    changed = false;
    visuals.forEach((visual, index) => {
      if (dropped.has(index + 1) || unlinked.has(index + 1) || visual.related_visual === undefined || !dropped.has(visual.related_visual)) return;
      if (visual.create_section < section) unlinked.add(index + 1);
      else dropped.add(index + 1);
      changed = true;
    });
  }
  if ([...dropped].some((position) => visuals[position - 1]!.create_section < section)) return undefined;
  const next = structuredClone(outline);
  const removedItems = new Set([...dropped].map((position) => `${visuals[position - 1]!.create_section}:${visuals[position - 1]!.reusable_item}`));
  const itemMap = new Map<string, number>();
  next.sections.forEach((entry, offset) => {
    const kept: LessonPlanReusableItem[] = [];
    (entry.reusable_items ?? []).forEach((item, itemOffset) => {
      const key = `${offset + 1}:${itemOffset + 1}`;
      if (removedItems.has(key)) return;
      kept.push(item);
      itemMap.set(key, kept.length);
    });
    // A section left with no item of its own gets an empty note slot (`keepSectionItem`): a first section must
    // create one for the lesson to play, and the section writes what goes in it (the program writes nothing there).
    if (keepSectionItem && offset + 1 === section && !kept.length) {
      kept.push({ kind: "board_item", board_kind: "note" });
      itemMap.set(`${section}:added`, kept.length);
      entry.reusable_items = kept;
    }
    if (entry.reusable_items) entry.reusable_items = kept;
    // A later card of a kind whose cards each state their own question (`second_card`: the times-ten card) stays when an
    // earlier one goes: its section keeps the kind (it is then the lesson's first card of it).
    // With `only`, a card of the kind kept beside it keeps the kind wherever it is created or used.
    const keepsKind = (recipeTakesSecondCard(capability)
      && visuals.some((visual, index) => !dropped.has(index + 1) && visual.capability === capability && visual.create_section === offset + 1))
      || (only !== undefined && visuals.some((visual, index) => !dropped.has(index + 1) && visual.capability === capability
        && (visual.create_section === offset + 1 || visual.use_sections.includes(offset + 1))));
    if (offset + 1 >= section && !keepsKind) entry.allowed_capabilities = entry.allowed_capabilities.filter((allowed) => allowed !== capability);
  });
  const positionMap = new Map<number, number>();
  const keptVisuals = visuals.flatMap((visual, index) => {
    if (dropped.has(index + 1)) return [];
    positionMap.set(index + 1, positionMap.size + 1);
    return [visual];
  });
  // The section keeps a picture where the lesson has one: an earlier picture still in use just before it
  // is offered to it too (BT-32: section 2 lost the mat and keeps section 1's number line).
  next.course_visuals = keptVisuals.map((visual) => {
    // An unlinked picture is a primary one with no related picture (the field goes, never left pointing at the old one).
    const { related_visual: related, ...own } = visual;
    const unlinkedHere = unlinked.has(visuals.indexOf(visual) + 1);
    return {
      ...own,
      ...(unlinkedHere ? { relation: "primary" as const } : {}),
      ...(visual.create_section < section && visual.use_sections.includes(section - 1) && !visual.use_sections.includes(section)
        ? { use_sections: [...visual.use_sections, section].sort((left, right) => left - right) } : {}),
      reusable_item: itemMap.get(`${visual.create_section}:${visual.reusable_item}`) ?? visual.reusable_item,
      ...(related === undefined || unlinkedHere ? {} : { related_visual: positionMap.get(related)! }),
    };
  });
  next.close.focus = next.close.focus.flatMap((reference) => {
    if (reference.source !== "reusable") return [reference];
    const item = itemMap.get(`${reference.section}:${reference.item}`);
    return item === undefined ? [] : [{ ...reference, item }];
  });
  if (!next.close.focus.length) {
    const last = [...itemMap.entries()].at(-1);
    if (!last) return undefined;
    next.close.focus = [{ source: "reusable", section: Number(last[0].split(":")[0]), item: last[1] }];
  }
  try {
    return validateLessonPlanOutline(next, expectedRequestParts);
  } catch {
    return undefined;
  }
}

/**
 * A later course visual of a kind a lesson holds one card of (`one_card_per_lesson`: the compare card), with the position
 * of the card that stays, or undefined. The card that stays is the one drawn first (the earliest section, then the
 * outline's order), whatever order the outline lists them in.
 */
export function laterOneCardVisual(outline: LessonPlanOutline): { position: number; capability: string; section: number; first: number } | undefined {
  const visuals = (outline.course_visuals ?? []).map((visual, index) => ({ visual, position: index + 1 }));
  for (const { visual } of visuals) {
    if (!recipeDeclares(visual.capability, "one_card_per_lesson")) continue;
    const kind = visuals.filter((each) => each.visual.capability === visual.capability)
      .sort((left, right) => left.visual.create_section - right.visual.create_section || left.position - right.position);
    const later = kind[1];
    if (later) return { position: later.position, capability: visual.capability, section: later.visual.create_section, first: kind[0]!.position };
  }
  return undefined;
}

/**
 * The outline ended before `section`: its published sections only (35P-04 objective run, PF-03: section 2's
 * repairs were spent on the trading mat section 1 drew, which no withdrawal can take out, and the lesson was lost).
 * Pictures created from `section` on go, the others keep only their earlier uses, a taught request part keeps its
 * earlier sections (one left with none is recorded as not taught, with that reason), and the close
 * focuses on what is left (the last item of the last section that has one). The close summary stays as the outline
 * wrote it. Undefined when `section` is the first, or the shorter outline is not valid.
 */
export function endOutlineBefore(
  outline: LessonPlanOutline,
  section: number,
  expectedRequestParts: number,
): LessonPlanOutline | undefined {
  if (section <= 1 || section > outline.sections.length) return undefined;
  const kept = section - 1;
  const next = structuredClone(outline);
  next.sections = next.sections.slice(0, kept);
  // The result was stated for the whole lesson: a lesson that ends before its last section does not reach it (C1).
  delete next.close.result;
  if (next.course_visuals) {
    const positionMap = new Map<number, number>();
    next.course_visuals.forEach((visual, index) => { if (visual.create_section <= kept) positionMap.set(index + 1, positionMap.size + 1); });
    const visuals = next.course_visuals.filter((visual) => visual.create_section <= kept);
    // A kept picture related to one that goes cannot be renumbered: no shorter outline then.
    if (visuals.some((visual) => visual.related_visual !== undefined && !positionMap.has(visual.related_visual))) return undefined;
    next.course_visuals = visuals.map((visual) => ({
      ...visual,
      use_sections: visual.use_sections.filter((use) => use <= kept),
      ...(visual.related_visual === undefined ? {} : { related_visual: positionMap.get(visual.related_visual)! }),
    }));
  }
  // A part only the removed sections taught is recorded as not taught, with the fact of why (never a learner reply:
  // only an accepted outline's unsupported part makes one).
  if (next.request_coverage) next.request_coverage = next.request_coverage.map((item) => {
    const sections = item.sections.filter((use) => use <= kept);
    return item.treatment === "teach" && !sections.length
      ? { request_part: item.request_part, treatment: "unsupported" as const, sections: [], reason: "The lesson ended before the section that was to teach this part." }
      : { ...item, sections };
  });
  next.close.focus = next.close.focus.filter((reference) => reference.source !== "reusable" || reference.section <= kept);
  if (!next.close.focus.length) {
    const last = next.sections.map((entry, offset) => ({ section: offset + 1, items: entry.reusable_items?.length ?? 0 }))
      .filter((entry) => entry.items > 0).at(-1);
    if (!last) return undefined;
    next.close.focus = [{ source: "reusable", section: last.section, item: last.items }];
  }
  try {
    return validateLessonPlanOutline(next, expectedRequestParts);
  } catch {
    return undefined;
  }
}

/**
 * A card no section can draw: its recipe starts on more lesson numbers (`min_lesson_numbers`) than the outline
 * holds. Only then is a retry sure to fail (a section cannot add an outline
 * number). An outline that holds enough keeps the normal retries: a create naming too few can be written again
 * naming the right ones.
 */
const OUTLINE_NUMBERS_MISSING = "LESSON_PLAN_OUTLINE_NUMBERS_MISSING";
/**
 * Likewise a card that cannot start on the outline's numbers (recipe hook `outline_fault`): asked only when the card
 * is the outline's first numbered picture and the outline declares exactly as many numbers as the card takes, so
 * the numbers are surely its own (an outline with a number of its own besides, [2, 0.3, 0.001, ...], keeps the
 * section's retries: a section may bind the card to numbers 2 to 6; review of #188). A section cannot change an
 * outline number, so its retries are sure to fail too.
 */
const OUTLINE_NUMBERS_REFUSED = "LESSON_PLAN_OUTLINE_NUMBERS_REFUSED";
const isOutlineNumbersFault = (error: unknown): error is LessonPlanError => error instanceof LessonPlanError
  && (error.code === OUTLINE_NUMBERS_MISSING || error.code === OUTLINE_NUMBERS_REFUSED);
const outlineNumbersReason = (error: LessonPlanError) => (error.code === OUTLINE_NUMBERS_REFUSED ? "outline_numbers_refused" : "outline_numbers_missing");
function outlineNumbersMissing(outline: LessonPlanOutline, section: number): LessonPlanError | undefined {
  const declared = outline.numbers?.length ?? 0;
  const firstNumbered = (outline.course_visuals ?? []).find((visual) => (LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[visual.capability as keyof typeof LESSON_PLAN_CAPABILITY_NUMBER_LIMITS] ?? 0) > 0);
  for (const [index, visual] of (outline.course_visuals ?? []).entries()) {
    if (visual.create_section !== section) continue;
    // A number line drawn on no lesson number cannot be drawn at all: one the outline was accepted with because a plugin
    // gives it its numbers (gives_numbers: the walk after the make-ten card) goes at once when they never came (the card
    // went before it), never a section's repairs.
    if (isNumberLineCapability(visual.capability) && declared === 0) {
      return new LessonPlanError(OUTLINE_NUMBERS_MISSING, `$lessonPlanOutline.course_visuals[${index}]`,
        `the ${visual.capability} visual is drawn on lesson numbers and the outline declares none; a section cannot add one`, visual.capability);
    }
    const needed = recipeMinLessonNumbers(visual.capability);
    if (declared < needed) {
      return new LessonPlanError(OUTLINE_NUMBERS_MISSING, `$lessonPlanOutline.course_visuals[${index}]`,
        `the ${visual.capability} visual starts on ${needed} lesson numbers and the outline declares ${declared}; a section cannot add one`, visual.capability);
    }
    const check = RECIPE_HOOKS[visual.capability as keyof typeof RECIPE_HOOKS]?.outline_fault;
    const limit = LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[visual.capability as keyof typeof LESSON_PLAN_CAPABILITY_NUMBER_LIMITS] ?? 0;
    // A visual whose later numbers are optional (the chart's practice number) owns the outline's numbers when the
    // outline declares no more than it takes.
    if (!check || visual !== firstNumbered || declared > limit) continue;
    const fault = check((outline.numbers ?? []).slice(0, limit).map((number) => number.initial), (outline.numbers ?? []).slice(0, limit));
    if (fault) {
      return new LessonPlanError(OUTLINE_NUMBERS_REFUSED, `$lessonPlanOutline.course_visuals[${index}]`,
        `the ${visual.capability} visual cannot start on the outline's numbers: ${fault}; a section cannot change them`, visual.capability);
    }
  }
  return undefined;
}

/**
 * A lesson whose first section and planned cards cannot fit OLL's 16 lesson variables (review of #194, B2; PT-15: a
 * pulled-apart chart, 14, in section 1 and the column card, up to 7, in section 2). The card that owns the outline's
 * numbers (the one with the most `min_lesson_numbers`, its numbers leading) is the need's picture and stays: section 1's
 * heaviest other picture is named, to go before section 1 publishes. Read when section 1 compiles, so the first section
 * counts exactly and the card its worst case (`planned_variables`). Undefined when it fits, or no such picture exists.
 */
export function plannedCardOverflow(outline: LessonPlanOutline, sectionOne: LessonPlanSectionDraft, declared: number): { capability: string; card: string; detail: string } | undefined {
  const visuals = outline.course_visuals ?? [];
  const owner = visuals.filter((visual) => RECIPE_HOOKS[visual.capability as keyof typeof RECIPE_HOOKS]?.planned_variables)
    .reduce<typeof visuals[number] | undefined>((best, visual) => (!best || recipeMinLessonNumbers(visual.capability) > recipeMinLessonNumbers(best.capability) ? visual : best), undefined);
  if (!owner || owner.create_section === 1) return undefined;
  const limit = LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[owner.capability as keyof typeof LESSON_PLAN_CAPABILITY_NUMBER_LIMITS] ?? 0;
  if ((outline.numbers?.length ?? 0) < limit) return undefined;
  const planned = RECIPE_HOOKS[owner.capability as keyof typeof RECIPE_HOOKS]!.planned_variables!((outline.numbers ?? []).slice(0, limit).map((number) => number.initial));
  if (planned === undefined || declared + planned <= 16) return undefined;
  const heavy = sectionOne.moments.flatMap((moment) => moment.actions)
    .flatMap((action) => (action.action === "create" && action.kind === "visual" ? [(action.content as LessonPlanVisualContent).capability] : []))
    .filter((capability) => capability !== owner.capability && recipeDeclares(capability, "binds_many_variables")).at(-1);
  return heavy === undefined ? undefined : {
    capability: heavy,
    card: owner.capability,
    detail: `the lesson holds at most 16 numbers (OLL): section 1 uses ${declared} and the ${owner.capability} card planned for section ${owner.create_section} needs up to ${planned}`,
  };
}

/**
 * The learner tasks an OLL refusal is about: those that work a variable the refusal names (a control the lesson does
 * not offer on it, ...). A task is optional, so each goes and the section stays (pilot 2, MT-07: the refusal named no
 * picture, so nothing could be withdrawn and the lesson was lost after its repairs).
 */
export function learnerTasksOllRefused(error: unknown, activities: readonly LessonPlanStudentActivity[]): LessonPlanStudentActivity[] {
  if (!(error instanceof LessonPlanError) || error.code !== "LESSON_PLAN_OLL_SEMANTIC") return [];
  const named = new Set([...error.message.matchAll(/'([A-Za-z_][A-Za-z0-9_]*)'/gu)].map((match) => match[1]));
  return activities.filter((activity) => activity.kind === "number_target"
    && [...activity.number_controls.map(({ number }) => number), ...(activity.expression ?? []).flatMap((token) => (token.kind === "number" ? [token.number] : []))]
      .some((number) => named.has(`number_${String(number).padStart(2, "0")}`)));
}

/**
 * The lesson's planned cards after section 1 that cannot fit beside it: when section 1 and the card the outline's
 * numbers are written for fit OLL's 16 variables, each second card (a later card of a kind whose cards each state their
 * own question, `second_card`) adds one (its demonstration's), and those that would go over go before anything is
 * published (review of #199). Their capabilities and sections, with the fact.
 */
export function plannedSecondCardOverflow(outline: LessonPlanOutline, declared: number): Array<{ capability: string; section: number; detail: string }> {
  const visuals = outline.course_visuals ?? [];
  const owner = visuals.filter((visual) => RECIPE_HOOKS[visual.capability as keyof typeof RECIPE_HOOKS]?.planned_variables)
    .reduce<typeof visuals[number] | undefined>((best, visual) => (!best || recipeMinLessonNumbers(visual.capability) > recipeMinLessonNumbers(best.capability) ? visual : best), undefined);
  const limit = owner ? LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[owner.capability as keyof typeof LESSON_PLAN_CAPABILITY_NUMBER_LIMITS] ?? 0 : 0;
  const planned = owner && owner.create_section > 1 && (outline.numbers?.length ?? 0) >= limit
    ? RECIPE_HOOKS[owner.capability as keyof typeof RECIPE_HOOKS]!.planned_variables!((outline.numbers ?? []).slice(0, limit).map((number) => number.initial)) ?? 0 : 0;
  let total = declared + planned;
  const seconds = visuals.filter((visual, index) => (LESSON_PLAN_CAPABILITY_REGISTRY[visual.capability] as { second_card?: boolean }).second_card === true
    && visuals.slice(0, index).some((each) => each.capability === visual.capability));
  return seconds.flatMap((second) => {
    total += 1;
    return total > 16 ? [{ capability: second.capability, section: second.create_section,
      detail: `the lesson holds at most 16 numbers (OLL): section 1 uses ${declared}${planned ? ` and the ${owner!.capability} card planned for section ${owner!.create_section} up to ${planned}` : ""}; the second ${second.capability} card needs one more` }] : [];
  });
}

/** A fault only a new outline can fix: the outline chose the visual and the numbers it cannot show. */
const OUTLINE_OWNED_FAULT = "LESSON_PLAN_OUTLINE_VISUAL";
const isOutlineOwnedFault = (error: unknown) => error instanceof LessonPlanError && error.code === OUTLINE_OWNED_FAULT;

/** The capabilities an outline uses, by its course visuals. */
const outlineCapabilities = (outline: LessonPlanOutline) => new Set((outline.course_visuals ?? []).map((visual) => visual.capability));

/**
 * Faults the outline owns, found before it is accepted (runs 5–7: they surfaced in section 1, where
 * retries can only rewrite the section, and the lesson failed three times):
 * - a number line in an outline that declares no numbers;
 * - an outline using a capability already found unable to show this request;
 * - a visual whose required counts no lesson number can give (the unit-square array draws 1 to 8 a side,
 *   and every number is above 8). Compile would refuse it in whichever section creates it, and after
 *   first playable no section can fix the outline's numbers (Coach #78 review).
 */
function checkOutlineVisuals(outline: LessonPlanOutline, excluded: ReadonlySet<string>): void {
  const used = outlineCapabilities(outline);
  for (const capability of excluded) {
    if (used.has(capability as never)) {
      throw new LessonPlanError(OUTLINE_OWNED_FAULT, "$lessonPlanOutline.course_visuals", `the ${capability} visual cannot show this request; choose another visual`, capability);
    }
  }
  for (const [index, visual] of (outline.course_visuals ?? []).entries()) {
    for (const range of LESSON_PLAN_CAPABILITY_REGISTRY[visual.capability].number_input_policies.map((policy) => countRange(policy))) {
      // One number may drive several inputs (a 5 by 5 square), so one that fits is enough.
      if (!range?.required || (outline.numbers ?? []).some((number) => Math.round(number.initial) >= range.min && Math.round(number.initial) <= range.max)) continue;
      throw new LessonPlanError(OUTLINE_OWNED_FAULT, `$lessonPlanOutline.course_visuals[${index}]`,
        `no lesson number is a count the ${visual.capability} visual can draw (${range.min} to ${range.max}); choose another visual, or none`, visual.capability);
    }
  }
  // A number line whose numbers a plugin gives before its section (the walk after the make-ten card, whose question is
  // its own parameters since 2026-11-28) needs none from the outline.
  const needsNumbers = (outline.course_visuals ?? []).some((visual, index) => isNumberLineCapability(visual.capability)
    && !PLUGIN_HOOKS.some((hooks) => hooks.gives_numbers?.(outline, index)));
  if (needsNumbers && !(outline.numbers?.length)) {
    throw new LessonPlanError(OUTLINE_OWNED_FAULT, "$lessonPlanOutline.numbers", "a number line needs lesson numbers: declare the start (and the change) in numbers");
  }
}

function canFallBackFromBootstrap(error: unknown): boolean {
  if (error instanceof LessonPlanError) return true;
  const code = error && typeof error === "object" && "code" in error
    ? String((error as { code?: unknown }).code ?? "")
    : "";
  return /(?:RESPONSE_TRUNCATED|RESPONSE_EMPTY)$/u.test(code);
}

function partialModelResponse(error: unknown): string | undefined {
  if (!error || typeof error !== "object" || !("partialResponse" in error)) return undefined;
  const value = (error as { partialResponse?: unknown }).partialResponse;
  return typeof value === "string" && value.trim() ? value : undefined;
}

function locallyUnsupportedLessonRequest(request: string, language?: string): string | undefined {
  const asksForFourDimensions = /(?:四|4)\s*维|(?:four|4)[ -]?dimensional|\b4d\b/i.test(request);
  const asksForHypercube = /超立方体|正八胞体|tesseract|hypercube/i.test(request);
  const asksForRotation = /旋转|转动|rotation|rotate/i.test(request);
  if (asksForFourDimensions && asksForHypercube && asksForRotation) {
    return lessonText(language, "当前白板只能执行二维图形和三维场景，不能精确模拟四维超立方体的四维旋转。你可以改问它的三维投影原理或基本结构。");
  }
  return undefined;
}

/**
 * The recipes a lesson's requests offer (`offered_recipes`), in catalog order; every legacy recipe when absent. One
 * family only (Phase 2A, decision 1(a)): an offer of both families is a programming error, never a mixed prompt.
 */
function lessonOffer(input: LessonPlanGenerationInput): readonly LessonPlanCapability[] {
  const picked = input.offered_recipes;
  if (picked === undefined) return LEGACY_CAPABILITY_NAMES;
  if (picked.some(isRouteBCapability) && !picked.every(isRouteBCapability)) {
    throw new LessonPlanError("LESSON_PLAN_CAPABILITY", "$offered_recipes", `route B and legacy recipes in one offer: ${picked.join(", ")}`);
  }
  const unknown = picked.filter((name) => !(ALL_CAPABILITY_NAMES as readonly string[]).includes(name));
  if (unknown.length) {
    throw new LessonPlanError("LESSON_PLAN_CAPABILITY", "$offered_recipes", `not an offered recipe: ${unknown.join(", ")}`);
  }
  // Catalog order, never the selector's: the same picked set is always the same request.
  return ALL_CAPABILITY_NAMES.filter((name) => picked.includes(name));
}

function requiresAdmission(input: LessonPlanGenerationInput): boolean {
  return input.camera_input === true || input.selection_input === true
    || input.input_modality === "voice" || input.input_modality === "text";
}

/** The first request's response schema (the combined outline and first section) on its route. */
function firstRequestSchema(
  observeCamera: boolean,
  admissionInput: boolean,
  requestPartCount: number,
  offered: readonly LessonPlanCapability[],
  widgets: boolean,
): LessonPlanJsonSchema {
  return observeCamera
    ? buildCameraLessonPlanAdmissionBootstrapJsonSchema(requestPartCount, offered, widgets)
    : admissionInput
      ? buildLessonPlanAdmissionBootstrapJsonSchema(requestPartCount, offered, widgets)
      : buildLessonPlanBootstrapJsonSchema(requestPartCount, offered, widgets);
}

/**
 * The response schema of a lesson's first request, as generateLessonPlanWithModel sends it: a host traces its size
 * (`inlinedSchemaBytes`) before the call, so a schema the provider refuses still leaves the number. Undefined when the
 * request is answered without a call (`locallyUnsupportedLessonRequest`).
 */
export function lessonPlanFirstRequestSchema(input: LessonPlanGenerationInput): LessonPlanJsonSchema | undefined {
  if (locallyUnsupportedLessonRequest(input.learner_request, input.language)) return undefined;
  return firstRequestSchema(
    input.camera_input === true || input.selection_input === true,
    requiresAdmission(input),
    requestParts(input).length,
    lessonOffer(input),
    input.sandbox_widgets_enabled === true,
  );
}

export async function generateLessonPlanWithModel(
  model: LessonPlanModelCall,
  input: LessonPlanGenerationInput,
  options: GenerateLessonPlanOptions = {},
): Promise<LessonPlanGenerationResult> {
  options = { ...options, compile: {
    ...options.compile,
    language: input.language ?? options.compile?.language,
    sandbox_widgets_enabled: input.sandbox_widgets_enabled === true,
  } };
  const unsupportedResponse = locallyUnsupportedLessonRequest(input.learner_request, input.language);
  if (unsupportedResponse) {
    return {
      disposition: "unsupported",
      learner_response: unsupportedResponse,
      model_calls: 0,
    };
  }
  const maxAttempts = positiveInteger(options.max_attempts_per_part, 3, "max_attempts_per_part");
  let context = inputContext(input);
  const fixedRequestParts = requestParts(input);
  const admissionInput = requiresAdmission(input);
  // The recipes every request of this lesson offers: the host's picked components, or every recipe.
  const offered = lessonOffer(input);
  const sectionPrompt = sectionSystemPrompt(offered);
  const lastSectionPrompt = sectionSystemPrompt(offered, true);
  // Whether the accepted outline's section 1 has the program's note slot (`addFirstSectionSlot`).
  let firstSlot = false;
  // An outline as a reply wrote it, read as the program reads it (`visualsOffered`: the request offered a visual).
  // What the program did to the Director's facts of the outline read last (`settleDirectorFacts`), reported once that
  // outline is accepted (`acceptOutline`).
  let directorNotes: DirectorFactNote[] = [];
  const readOutline = (raw: unknown, visualsOffered: boolean) => {
    // The first request's practice fact, where it was offered: read here, not part of the outline itself.
    if (raw && typeof raw === "object" && !Array.isArray(raw) && "practice_requested" in raw) {
      const { practice_requested: stated, ...rest } = raw as Record<string, unknown>;
      practiceRequested = typeof stated === "boolean" ? stated : undefined;
      raw = rest;
    } else {
      practiceRequested = undefined;
    }
    const lowered = lowerModelOutline(coerceLessonPlanOutlineModelNumbers(raw, fixedRequestParts.length), fixedRequestParts.length, offered, visualsOffered);
    const notes = lowered && typeof lowered === "object" && !Array.isArray(lowered) ? [...settleDirectorFacts(lowered as Record<string, unknown>), ...settleLessonResult(lowered as Record<string, unknown>)] : [];
    const slot = addFirstSectionSlot(lowered);
    return { outline: validateLessonPlanOutline(lowered, fixedRequestParts.length), slot, notes };
  };
  const reportFirstSlot = async () => {
    if (!firstSlot || !outline) return;
    await options.on_program_adjustment?.({
      kind: "reusable_item_added", section: 1, board_kind: outline.sections[0]!.reusable_items![0]!.board_kind as "math" | "note",
      reason: "first_section_had_no_item", detail: "the outline declared no picture, formula or note in section 1; the section writes this one",
    });
  };
  let modelCalls = 0;
  // Whether the learner asked for practice, as the first request stated it; undefined when it was not offered or said.
  let practiceRequested: boolean | undefined;
  let outline: LessonPlanOutline | undefined;
  type ProgramAdjustment = Parameters<NonNullable<GenerateLessonPlanOptions["on_program_adjustment"]>>[0];
  const draftAdjustments = new WeakMap<LessonPlanSectionDraft, ProgramAdjustment[]>();
  const specializeDraft = (draft: LessonPlanSectionDraft, outline: LessonPlanOutline, accepted: readonly LessonPlanSectionDraft[]) => {
    const adjustments: ProgramAdjustment[] = (LOWERING_REMOVALS.get(draft) ?? []).map(({ kind, ...removed }) => ({
      kind: kind ?? "answer_activity_removed" as const, section: draft.section, ...removed,
    }));
    for (const hooks of PLUGIN_HOOKS) hooks.specialize_draft?.(draft, {
      outline, accepted, request: input.learner_request,
      adjust: adjustment => adjustments.push(adjustment),
    });
    if (adjustments.length) draftAdjustments.set(draft, adjustments);
    return draft;
  };
  const reportDraftAdjustments = async (draft: LessonPlanSectionDraft) => {
    for (const adjustment of draftAdjustments.get(draft) ?? []) await options.on_program_adjustment?.(adjustment);
    draftAdjustments.delete(draft);
  };
  let bootstrappedFirstSection: LessonPlanSectionDraft | undefined;
  // Section 1's math slots the bootstrap reply left unfilled, gone from the outline until section 1 is accepted from that
  // reply (then recorded, \`board_item_unfilled\`); put back at the end of section 1's items when section 1 is asked again
  // for any reason, and forgotten when a new outline replaces this one (owner 2026-12-09).
  let pendingSlotDrop: { items: LessonPlanReusableItem[]; positions: number[] } | undefined;
  // The outline with them back, for a withdrawal from section 1 (which discards the bootstrap's section 1): the section is
  // then written with them, and a section that keeps them is given no empty note slot (\`keepSectionItem\`). Cleared when
  // that withdrawal is adopted (\`withdrawBeforePublishing\`, \`dropLaterOneCards\`).
  const withPendingSlots = (from: LessonPlanOutline): LessonPlanOutline => {
    if (!pendingSlotDrop) return from;
    const next = structuredClone(from);
    next.sections[0]!.reusable_items = [...(next.sections[0]!.reusable_items ?? []), ...structuredClone(pendingSlotDrop.items)];
    return next;
  };
  // The one create's parameters, asked for alone (`visual_parameters`): the outline, the section's narration, the create
  // as written and the fields it lacks, with its component's own schema, those fields required. Returns the reply's
  // parameters; throws when the reply has none.
  const askVisualParameters = async (ask: {
    plan: LessonPlanOutline; section: number; capability: string; position?: number; moment?: number; narration: unknown[];
    content: Record<string, unknown>; written: Record<string, unknown>; missing: string[];
  }): Promise<Record<string, unknown>> => {
    const { plan, section, capability, position, moment, narration, content, written, missing } = ask;
    modelCalls += 1;
    const raw = await model({
      label: "lesson-plan-section",
      part: "visual_parameters",
      section,
      attempt: 1,
      turn_id: input.turn_id,
      system_prompt: withContextRules(VISUAL_PARAMETERS_SYSTEM_PROMPT, context),
      // A native visual's parameters never offer widget actions, even when the section does.
      prompt: JSON.stringify({
        course_context: compactModelContext(context),
        lesson: { title: plan.title, goals: plan.goals, ...(plan.numbers?.length ? { numbers: plan.numbers } : {}) },
        section: { purpose: plan.sections[section - 1]?.purpose, narration },
        // The moment that draws it, with what is said there (review of #236: the same create in another moment).
        visual: { ...(position !== undefined ? { course_visual: position } : {}), ...(moment !== undefined ? { moment, narration: narration[moment - 1] } : {}),
          written: { parameters: written, ...(content.numbers !== undefined ? { numbers: content.numbers } : {}) }, missing,
          guidance: recipeGuidance(capability, offeredCapabilities()) },
      }, (key, value) => key === "sandbox_widget" || key === "widget_state" ? undefined : value),
      response_schema: buildLessonPlanVisualParametersJsonSchema(capability, isRouteBCapability(capability) ? routeBRequiredBeyondSchema(capability, written).filter((name) => missing.includes(name)) : []),
    });
    const parsed = coerceLessonPlanVisualParametersModelNumbers(pruneModelNulls(parseModelJson(raw, "lessonPlanVisualParameters")), capability as LessonPlanCapability) as Record<string, unknown> | undefined;
    const parameters = parsed?.parameters;
    if (!parameters || typeof parameters !== "object" || Array.isArray(parameters)) throw new LessonPlanError("LESSON_PLAN_MODEL_JSON", "$lessonPlanVisualParameters.parameters", "expected the visual's parameters");
    return parameters as Record<string, unknown>;
  };
  // Where the fields asked for are only those OLL requires beyond the schema it was written to (owner 2026-12-14, 1(B):
  // a sample space's or two-way table's join, from a provider that does not hold to the schema), only those fields are
  // taken from the reply, so a field the create wrote can never be overwritten.
  const onlyBeyondSchema = (capability: string, written: Record<string, unknown>, missing: readonly string[]) => isRouteBCapability(capability)
    && missing.length > 0 && missing.every((name) => routeBRequiredBeyondSchema(capability, written).includes(name));
  // The capability of the create section 1's bootstrap asked for alone, so section 1's acceptance does not ask for it again.
  let bootstrapAsked: string | undefined;
  // The creates already asked for alone (at most once each, `requestMissingCreateFields`).
  const askedCreates = new WeakSet<object>();
  // A first-section create written without a required field of its component (FIG-07, owner 2026-12-02): the program
  // knows the component from the outline's course visual, so it asks for that create's parameters only, with the
  // component's own schema, and the section is lowered again with them as if the model had written them. Only where the
  // section is refused at a visual's content (`error`), so the program's own fallbacks (fields it builds from the reply,
  // a supporting visual it removes) stay as they are; a card's question it cannot show (`LESSON_PLAN_CARD_LIMIT`) keeps
  // its own fallback; a field the program builds from the reply (`lowered` has it) is not asked for. Returns the
  // completed section, or undefined when nothing was asked or the answer is unusable.
  const requestMissingVisualParameters = async (
    written_section: unknown,
    outline: LessonPlanOutline,
    error: unknown,
    lowered: LessonPlanSectionDraft | undefined,
  ): Promise<unknown> => {
    if (!(error instanceof LessonPlanError) || error.code === LESSON_PLAN_CARD_LIMIT || !/\.content(?:\.|$)/u.test(error.path ?? "")) return undefined;
    const isEntry = (entry: unknown): entry is Record<string, unknown> => !!entry && typeof entry === "object" && !Array.isArray(entry);
    const section = structuredClone(written_section) as { moments?: unknown; course_visual_creates?: unknown };
    const moments = Array.isArray(section?.moments) ? section.moments : [];
    // The creates as the model wrote them, in a moment's visual_creates or in course_visual_creates, each with its
    // moment (from 1) where the reply says it.
    const entries = [
      ...moments.flatMap((moment, index) => (isEntry(moment) && Array.isArray(moment.visual_creates)
        ? moment.visual_creates.filter(isEntry).map((entry) => ({ entry, moment: index + 1, keyed: undefined as string | undefined })) : [])),
      ...(isEntry(section?.course_visual_creates) ? Object.entries(section.course_visual_creates).flatMap(([key, entry]) => {
        const position = /^visual_(\d+)$/u.exec(key)?.[1];
        return isEntry(entry) && position ? [{ entry: { ...entry, course_visual: entry.course_visual ?? Number(position) },
          moment: Number.isInteger(Number(entry.moment)) && Number(entry.moment) > 0 ? Number(entry.moment) : undefined, keyed: key }] : [];
      }) : []),
    ];
    // The course visual a create draws: the one it names, or, as the lowering matches it, the one section-1 visual of
    // the component it names (review of #236).
    const firstVisuals = (outline.course_visuals ?? []).flatMap((visual, index) => (visual.create_section === 1 ? [{ visual, position: index + 1 }] : []));
    const namedPositions = new Set(entries.flatMap(({ entry }) => (Number.isInteger(entry.course_visual) ? [Number(entry.course_visual)] : [])));
    const positionOf = (entry: Record<string, unknown>): number | undefined => {
      if (Number.isInteger(entry.course_visual)) return Number(entry.course_visual);
      const named = isEntry(entry.content) ? entry.content.capability : undefined;
      const matches = firstVisuals.filter(({ visual, position }) => visual.capability === named && !namedPositions.has(position));
      return matches.length === 1 ? matches[0]!.position : undefined;
    };
    // The refused create, as far as the refusal names it (Codex review of #236, rounds 1 and 2):
    // - a field of the parameters (`...content.parameters.<field>`): a create that lacks that field;
    // - compiling, an action of the lowered section that itself lacks a required field: its component, and its moment
    //   where two creates are of it (only when the field agrees: the compiler may have removed a visual before it);
    // - lowering, a create of the reply (`course_visual_creates.visual_N`, `moments[i].visual_creates[j]`): that one.
    const path = error.path ?? "";
    // The fields a create must write: a route B component's are those of its written `given` set (`required_when`).
    const requiredOf = (capability: string, written: Record<string, unknown>): readonly string[] => (isRouteBCapability(capability)
      ? routeBRequiredParameters(capability, written) : LESSON_PLAN_CAPABILITY_REGISTRY[capability]?.required_model_schema_parameters ?? []);
    const field = /\.content\.parameters\.([A-Za-z_]+)(?:[.[]|$)/u.exec(path)?.[1];
    const refusedAt = /^\$lessonPlan\.sections\[0\]\.moments\[(\d+)\]\.actions\[(\d+)\]\.content(?:\.|$)/u.exec(path);
    let refused: { capability: string; moment: number } | undefined;
    if (refusedAt) {
      const action = lowered?.moments[Number(refusedAt[1])]?.actions[Number(refusedAt[2])];
      const content = action && action.action === "create" && action.kind === "visual" ? action.content as LessonPlanVisualContent : undefined;
      const parameters = (content?.parameters ?? {}) as Record<string, unknown>;
      const lacks = content ? requiredOf(content.capability, parameters).filter((name) => parameters[name] === undefined) : [];
      if (content && lacks.length && (field === undefined || lacks.includes(field))) refused = { capability: content.capability, moment: Number(refusedAt[1]) + 1 };
      else if (field === undefined) return undefined;
    }
    const keyedAt = /^\$lessonPlanModelSection\.course_visual_creates\.(visual_\d+)(?:[.[]|$)/u.exec(path)?.[1];
    const listedAt = /^\$lessonPlanModelSection\.moments\[(\d+)\]\.visual_creates\[(\d+)\](?:[.[]|$)/u.exec(path);
    const named = keyedAt !== undefined ? entries.find((each) => each.keyed === keyedAt)?.entry
      : listedAt ? (isEntry(moments[Number(listedAt[1])]) && Array.isArray((moments[Number(listedAt[1])] as Record<string, unknown>).visual_creates)
        ? ((moments[Number(listedAt[1])] as Record<string, unknown>).visual_creates as unknown[])[Number(listedAt[2])] : undefined) : undefined;
    if ((keyedAt !== undefined || listedAt) && !isEntry(named)) return undefined;
    const lacking = entries.flatMap(({ entry, moment, keyed }) => {
      const position = positionOf(entry);
      const visual = position === undefined ? undefined : firstVisuals.find((each) => each.position === position)?.visual;
      const capability = visual?.capability;
      const content = isEntry(entry.content) ? entry.content : {};
      const written = isEntry(content.parameters) ? content.parameters : {};
      const required = capability ? requiredOf(capability, written) : [];
      const missing = required.filter((name) => written[name] === undefined);
      return capability && position !== undefined && missing.length ? [{ entry, keyed, moment, position, capability, content, written, missing }] : [];
    });
    // The one create asked for: of the refused component (at the refused moment where that tells two apart); without a
    // named action (a lowering refusal), the only create that lacks a field. Otherwise nothing is asked.
    const ofComponent = lacking.filter((each) => (named === undefined || each.entry === named || (each.keyed !== undefined && each.keyed === keyedAt))
      && (field === undefined || each.missing.includes(field)) && (refused === undefined || each.capability === refused.capability));
    const atMoment = refused && ofComponent.length > 1 ? ofComponent.filter((each) => each.moment === refused!.moment) : ofComponent;
    const found = atMoment.length === 1 ? atMoment[0] : undefined;
    // One create of that course visual, so the answer goes back to the one the model wrote.
    if (!found || entries.filter(({ entry }) => positionOf(entry) === found.position).length !== 1) return undefined;
    const { entry, keyed, moment, position, capability, content, written, missing } = found;
    const section_narration = moments.map((each) => (isEntry(each) ? each.narration : undefined));
    const detail = `section 1, course visual ${position} (${capability}): created without ${missing.join(", ")}`;
    // Recorded before the call (owner 2026-12-14): a reply that fails still leaves this create asked for, so section 1's
    // acceptance never asks for it a second time.
    bootstrapAsked = capability;
    try {
      const parameters = await askVisualParameters({ plan: outline, section: 1, capability, position, moment, narration: section_narration, content, written, missing });
      // A component whose fields belong to one value of a choice (part_whole's `given`): the earlier fields of the other
      // value go, so the merged parameters are one set (the reply's `given`, as the model wrote it). Only the fields OLL
      // requires beyond the schema were asked for (join): only they are taken.
      const completed = onlyBeyondSchema(capability, written, missing)
        ? { ...content, parameters: { ...written, ...Object.fromEntries(missing.filter((name) => parameters[name] !== undefined).map((name) => [name, parameters[name]])) } }
        : { ...content, parameters: { ...routeBEarlierFieldsOfSet(capability, written, { ...written, ...parameters }), ...parameters } };
      if (keyed !== undefined) (section.course_visual_creates as Record<string, Record<string, unknown>>)[keyed]!.content = completed;
      else entry.content = completed;
      await options.on_program_adjustment?.({ kind: "visual_parameters_requested", section: 1, capability: capability as keyof typeof LESSON_PLAN_CAPABILITIES, reason: "visual_created_without_parameters", detail });
      return section;
    } catch (failure) {
      await options.on_rejected_part?.({ label: "lesson-plan-section", section: 1, attempt: 1, error: rejectionDetails(failure) });
      return undefined;
    }
  };
  // Capabilities that turned out unable to show this request; the fallback outline is asked without them,
  // so the worst case is the lesson the request gets without them.
  const excludedCapabilities = new Set<string>();
  // The recipes the next request offers: a card's guidance can depend on them (`recipeGuidance`).
  const offeredCapabilities = () => offered.filter((capability) => !excludedCapabilities.has(capability));
  // A fault only the outline can fix comes from a number line (values its ticks cannot hold, or no lesson
  // numbers). Every recipe in the family draws the same line from the same numbers, so the outline is
  // asked again without any of them: the worst case is the lesson the request gets without a number line.
  const excludeNumberLines = (from: LessonPlanOutline) => {
    if (![...outlineCapabilities(from)].some((capability) => isNumberLineCapability(capability))) return;
    for (const capability of offered) if (isNumberLineCapability(capability)) excludedCapabilities.add(capability);
  };
  // A recipe that cannot draw the outline's values (a count beyond the unit-square array) names itself in
  // the fault; the outline is asked again without that recipe. Other outline faults are the number line's.
  // A fault that names no recipe is the number line's (a line in an outline with no numbers).
  const excludeFaulting = (from: LessonPlanOutline, fault: unknown) => {
    const capability = fault instanceof LessonPlanError ? fault.capability : undefined;
    if (capability) excludedCapabilities.add(capability);
    else excludeNumberLines(from);
  };
  let outlineError: unknown;
  let stableCameraObservation: CameraLessonObservation | undefined;
  const sectionErrors = new Map<number, unknown>();
  const sectionAttempts = new Map<number, number>();
  // Sections written again after a picture was withdrawn, by section and the picture's recipe, with what the request
  // tells the model. A section may lose more than one picture (a picture on a card's own number after another that
  // broke its limits); never the same recipe twice, since a withdrawn recipe is no longer offered to the section.
  const withdrawnNotes = new Map<number, Map<string, string>>();
  const withdrawnFrom = (section: number, capability: string | undefined) => capability !== undefined && withdrawnNotes.get(section)?.has(capability) === true;

  const admissionCourse = (
    parsed: unknown,
    observeCamera: boolean,
  ): { course?: unknown; result?: NonLessonPlanResponse } => {
    if (!admissionInput) return { course: parsed };
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new LessonPlanError(
        "LESSON_PLAN_MODEL_JSON",
        "$lessonPlanEnvelope",
        "lesson response envelope must be an object",
      );
    }
    const envelope = parsed as Record<string, unknown>;
    if (observeCamera) {
      stableCameraObservation = cameraObservation(envelope.image_observation);
      context = { ...context, camera_observation: stableCameraObservation };
    }
    const disposition = envelope.disposition;
    if (disposition !== "generate_lesson" && disposition !== "clarify" && disposition !== "ignore") {
      throw new LessonPlanError(
        "LESSON_PLAN_MODEL_JSON",
        "$lessonPlanAdmission.disposition",
        "lesson admission must choose generate_lesson, clarify, or ignore",
      );
    }
    if (disposition !== "generate_lesson") {
      if (!Object.hasOwn(envelope, "course") || envelope.course !== null) {
        throw new LessonPlanError(
          "LESSON_PLAN_MODEL_JSON",
          "$lessonPlanAdmission.course",
          "clarify and ignore require course to be null",
        );
      }
      const learnerResponse = typeof envelope.learner_response === "string"
        ? envelope.learner_response.trim()
        : "";
      if (disposition === "clarify" && !learnerResponse) {
        throw new LessonPlanError(
          "LESSON_PLAN_MODEL_JSON",
          "$lessonPlanAdmission.learner_response",
          "clarify requires a learner-facing question",
        );
      }
      return {
        result: {
          disposition,
          learner_response: learnerResponse,
          model_calls: modelCalls,
        },
      };
    }
    if (!envelope.course || typeof envelope.course !== "object" || Array.isArray(envelope.course)) {
      throw new LessonPlanError(
        "LESSON_PLAN_MODEL_JSON",
        "$lessonPlanAdmission.course",
        "generate_lesson requires a course object",
      );
    }
    return { course: envelope.course };
  };

  // The normal latency path asks for the complete outline and section 1 once.
  // It is speculative only in transport shape: the outline is validated first
  // and remains the sole authority for narrowing the section.
  try {
    const observeCamera = (input.camera_input === true || input.selection_input === true)
      && stableCameraObservation === undefined;
    modelCalls += 1;
    const bootstrapSchema = firstRequestSchema(observeCamera, admissionInput, fixedRequestParts.length, offered, input.sandbox_widgets_enabled === true);
    const widgets = input.sandbox_widgets_enabled === true && widgetOffered(bootstrapSchema);
    const raw = await model({
      label: "lesson-plan-bootstrap",
      part: "bootstrap",
      attempt: 1,
      turn_id: input.turn_id,
      // `continues`, the thinking question and the practice fact are described when the schema offers them (owner's
      // gate F1-D).
      system_prompt: withWidgetGuidance(withFirstRequestExtraLines(withMathSurfaceLines(withContextRules(observeCamera
        ? input.selection_input === true
          ? selectionAdmissionBootstrapSystemPrompt(offered)
          : cameraAdmissionBootstrapSystemPrompt(offered)
        : admissionInput
          ? admissionBootstrapSystemPrompt(offered)
          : bootstrapSystemPrompt(offered), context), mathSurfaceOffered(bootstrapSchema)), firstRequestExtrasOffered(bootstrapSchema)), widgets),
      prompt: JSON.stringify({
        course_context: compactModelContext(context),
        request_parts: fixedRequestParts,
        visual_recipe_columns: ["features", "numbers", "purpose"],
        visual_recipes: offered.map((capability) => [
          [...LESSON_PLAN_CAPABILITY_REGISTRY[capability].required_features],
          [...LESSON_PLAN_CAPABILITY_REGISTRY[capability].number_inputs],
          recipeGuidance(capability, offered),
        ]),
        first_section_to_write: 1,
        first_section_rule: "first_section must implement outline.sections[0]; outline is authoritative and the program assigns all execution references",
      }),
      response_schema: bootstrapSchema,
      ...(observeCamera ? { include_camera_media: true } : {}),
    });
    const parsed = parseModelJson(raw, admissionInput ? "lessonPlanEnvelope" : "lessonPlanBootstrap");
    const admitted = admissionCourse(parsed, observeCamera);
    if (admitted.result) return admitted.result;
    const course = pruneModelNulls(admitted.course);
    if (!course || typeof course !== "object" || Array.isArray(course)) {
      throw new LessonPlanError("LESSON_PLAN_MODEL_JSON", "$lessonPlanBootstrap.course", "expected outline and first_section");
    }
    const bootstrap = course as Record<string, unknown>;
    ({ outline, slot: firstSlot, notes: directorNotes } = readOutline(bootstrap.outline, offered.length > 0));
    // The slot is the kind of the last formula or note the reply's first section wrote, so the section as written
    // fills it.
    const writtenKind = firstSlot ? lastBoardCreateKind(bootstrap.first_section) : undefined;
    if (writtenKind) outline.sections[0]!.reusable_items![0]!.board_kind = writtenKind;
    await reportFirstSlot();
    for (const hooks of PLUGIN_HOOKS) hooks.prepare_outline?.(outline, { request: input.learner_request, language: input.language });
    try {
      checkOutlineVisuals(outline, excludedCapabilities);
    } catch (error) {
      excludeFaulting(outline, error);
      outline = undefined;
      throw error;
    }
    try {
      const lowerFirstSection = (written: unknown, plan: LessonPlanOutline): LessonPlanSectionDraft => {
        const numberDrops: ModelNumberDrop[] = [];
        const firstSection = lowerModelSectionDraft(
          reconcileBootstrapFirstSectionPositions(
            coerceLessonPlanBootstrapSectionModelNumbers(withThinkingQuestion(written, plan), numberDrops, offered),
            plan,
            firstSlot && widgets,
          ),
          plan,
          1,
          true,
          input.language,
          new Set(),
          [],
          offered.some(isRouteBCapability),
          { allowCreate: widgets, allowState: widgets },
        );
        noteModelNumberDrops(firstSection, numberDrops);
        return specializeDraft(firstSection, plan, []);
      };
      // A created visual written without its required fields: those fields only are asked for, and the section is
      // lowered again with them (`requestMissingVisualParameters`), whether lowering or compiling refused it.
      let completed: unknown;
      let lowered: LessonPlanSectionDraft | undefined;
      const writtenFirstSection = readKeyedRouteBCreates(bootstrap.first_section, outline, offered);
      // A math line the outline planned in section 1 that the section did not write: the slot goes from the outline
      // while the section keeps an item of its own, and is not asked for again (owner 2026-12-09); recorded once
      // section 1 is accepted from this reply, put back if section 1 is asked again.
      const unfilled = unfilledFirstSectionMathSlots(writtenFirstSection, outline);
      const withoutUnfilled = unfilled.length ? withoutUnfilledMathSlots(outline, unfilled, writtenFirstSection, fixedRequestParts.length) : undefined;
      if (withoutUnfilled) {
        pendingSlotDrop = { items: unfilled.map((position) => structuredClone(outline!.sections[0]!.reusable_items![position - 1]!)), positions: unfilled };
        outline = withoutUnfilled;
      }
      bootstrapAsked = undefined;
      try {
        lowered = lowerFirstSection(writtenFirstSection, outline);
        bootstrappedFirstSection = lowered;
        compilePrefix(outline, [lowered], options.compile);
      } catch (refusal) {
        completed = await requestMissingVisualParameters(writtenFirstSection, outline, refusal, lowered);
        // Not asked: a lowering refusal goes on as before; a compile refusal is met where it was before.
        if (completed === undefined && lowered === undefined) throw refusal;
      }
      if (completed !== undefined) bootstrappedFirstSection = lowerFirstSection(completed, outline);
      // Its creates of the component asked for were asked once, whether the reply was taken or failed: section 1's
      // acceptance does not ask for them again.
      if (bootstrapAsked !== undefined) {
        for (const action of (bootstrappedFirstSection?.moments ?? []).flatMap((moment) => moment.actions)) {
          if (action.action === "create" && action.kind === "visual" && (action.content as LessonPlanVisualContent).capability === bootstrapAsked) askedCreates.add(action);
        }
      }
    } catch (error) {
      sectionErrors.set(1, error);
      await options.on_rejected_part?.({
        label: "lesson-plan-section",
        section: 1,
        attempt: 1,
        error: rejectionDetails(error),
      });
    }
    // Compile the first section against its outline now: a fault the outline owns (values no number
    // line can show) rejects the whole bootstrap, so the outline is asked again, without that visual.
    // Any other compile fault is the section's, and acceptSection retries it as before.
    let outlineFault: unknown;
    if (bootstrappedFirstSection) {
      try {
        compilePrefix(outline, [bootstrappedFirstSection], options.compile);
      } catch (error) {
        if (isOutlineOwnedFault(error)) outlineFault = error;
      }
    }
    if (outlineFault) {
      if (outline) excludeFaulting(outline, outlineFault);
      outline = undefined;
      bootstrappedFirstSection = undefined;
      sectionErrors.delete(1);
      throw outlineFault;
    }
  } catch (error) {
    const partialResponse = partialModelResponse(error);
    if (partialResponse) {
      if ((input.camera_input === true || input.selection_input === true)
        && stableCameraObservation === undefined) {
        const partialObservation = completedJsonObjectProperty(partialResponse, "image_observation");
        if (partialObservation !== undefined) {
          try {
            stableCameraObservation = cameraObservation(partialObservation);
            context = { ...context, camera_observation: stableCameraObservation };
          } catch (observationError) {
            outlineError = observationError;
          }
        }
      }
      const partialOutline = completedJsonObjectProperty(partialResponse, "outline");
      if (partialOutline !== undefined) {
        try {
          ({ outline, slot: firstSlot, notes: directorNotes } = readOutline(partialOutline, offered.length > 0));
          await reportFirstSlot();
          sectionErrors.set(1, error);
        } catch (outlineValidationError) {
          outline = undefined;
          outlineError = outlineValidationError;
        }
      }
    }
    if (!outline && !canFallBackFromBootstrap(error) && !partialResponse) throw error;
    if ((input.camera_input === true || input.selection_input === true)
      && stableCameraObservation === undefined) {
      return {
        disposition: "clarify",
        learner_response: input.selection_input === true
          ? lessonText(input.language, "我没能稳定读清这次手写选区，请重新框选，或者把公式写大一些再试一次。")
          : lessonText(input.language, "我没能稳定读取这次摄像头画面，请把题目或物体放到画面中央后再试一次。"),
        model_calls: modelCalls,
      };
    }
    outlineError ??= error;
    await options.on_rejected_part?.({
      label: "lesson-plan-bootstrap",
      attempt: 1,
      error: rejectionDetails(error),
    });
  }

  // A malformed/truncated combined response falls back once to the proven
  // outline-only path. The large combined request itself is never repeated.
  // (Callable again when section 1 finds a fault only a new outline can fix.)
  const requestOutline = async (): Promise<LessonPlanGenerationResult | undefined> => {
  for (let attempt = 1; !outline && attempt <= maxAttempts; attempt += 1) {
    const observeCamera = (input.camera_input === true || input.selection_input === true)
      && stableCameraObservation === undefined;
    try {
      modelCalls += 1;
      const raw = await model({
        label: "lesson-plan-outline",
        part: "outline",
        attempt,
        turn_id: input.turn_id,
        system_prompt: withWidgetGuidance(withContextRules(observeCamera
          ? input.selection_input === true
            ? selectionAdmissionOutlineSystemPrompt(offeredCapabilities())
            : cameraAdmissionOutlineSystemPrompt(offeredCapabilities())
          : admissionInput
            ? admissionOutlineSystemPrompt(offeredCapabilities())
            : outlineSystemPrompt(offeredCapabilities()), context), input.sandbox_widgets_enabled === true, true),
        prompt: JSON.stringify({
          course_context: compactModelContext(stableCameraObservation
            ? { ...context, camera_observation: stableCameraObservation }
            : context),
          request_parts: fixedRequestParts,
          visual_recipe_columns: ["features", "numbers", "purpose"],
          visual_recipes: offeredCapabilities().map((capability) => [
            [...LESSON_PLAN_CAPABILITY_REGISTRY[capability].required_features],
            [...LESSON_PLAN_CAPABILITY_REGISTRY[capability].number_inputs],
            recipeGuidance(capability, offeredCapabilities()),
          ]),
          ...(outlineError ? { previous_validation_error: errorFeedback(outlineError, input.sandbox_widgets_enabled === true) } : {}),
        }),
        response_schema: observeCamera
          ? buildCameraLessonPlanAdmissionOutlineJsonSchema(fixedRequestParts.length, [...excludedCapabilities], offered)
          : admissionInput
            ? buildLessonPlanAdmissionOutlineJsonSchema(fixedRequestParts.length, [...excludedCapabilities], offered)
            : buildLessonPlanOutlineJsonSchema(fixedRequestParts.length, [...excludedCapabilities], offered),
        ...(observeCamera ? { include_camera_media: true } : {}),
      });
      const parsed = parseModelJson(raw, admissionInput ? "lessonPlanEnvelope" : "lessonPlanOutline");
      const admitted = admissionCourse(parsed, observeCamera);
      if (admitted.result) return admitted.result;
      const { outline: candidateOutline, slot: candidateSlot, notes: candidateNotes } = readOutline(admitted.course, offeredCapabilities().length > 0);
      try {
        checkOutlineVisuals(candidateOutline, excludedCapabilities);
      } catch (error) {
        excludeFaulting(candidateOutline, error);
        throw error;
      }
      outline = candidateOutline;
      pendingSlotDrop = undefined;
      firstSlot = candidateSlot;
      directorNotes = candidateNotes;
      await reportFirstSlot();
    } catch (error) {
      if (!(error instanceof LessonPlanError)) throw error;
      outlineError = error;
      await options.on_rejected_part?.({
        label: "lesson-plan-outline",
        attempt,
        error: rejectionDetails(error),
      });
      if (observeCamera && stableCameraObservation === undefined) {
        return {
          disposition: "clarify",
          learner_response: input.selection_input === true
            ? lessonText(input.language, "我没能稳定读清这次手写选区，请重新框选，或者把公式写大一些再试一次。")
            : lessonText(input.language, "我没能稳定读取这次摄像头画面，请把题目或物体放到画面中央后再试一次。"),
          model_calls: modelCalls,
        };
      }
    }
  }
  return undefined;
  };
  const drafts: LessonPlanSectionDraft[] = [];
  // Activities the compiler dropped from each accepted section (a card's task with nothing left to do), by their
  // place in the section as the prefix compiled it: the latest playable prefix decides, as a later section can end
  // a card's task.
  const compileDroppedActivities = new WeakMap<LessonPlanSectionDraft, Set<number>>();
  const noteCompiledDrops = (compiled: CompiledLessonPlan, sections: number) => {
    for (const draft of drafts.slice(0, sections)) compileDroppedActivities.delete(draft);
    for (const adjustment of compiled.program_adjustments) {
      const task = adjustment.kind === "activity_removed" ? /-task-(\d+)$/u.exec(adjustment.task) : null;
      const draft = task ? drafts[adjustment.section - 1] : undefined;
      if (!draft) continue;
      const dropped = compileDroppedActivities.get(draft) ?? new Set<number>();
      dropped.add(Number(task![1]) - 1);
      compileDroppedActivities.set(draft, dropped);
    }
  };
  // Where a compile fault in `section` points, read in the very plan that compile saw (so no index can shift): the
  // action at the fault's path, when it is a visual's create (the picture's own check) or an animation (a move the
  // picture refuses), with the section it is in and the picture's capability and numbers. Undefined otherwise.
  const faultSite = (error: unknown, section: number): {
    kind: "create" | "animate" | "set"; section: number; capability: string; numbers: number[]; in: number; moment: number; action: number;
    move?: { number: number; end_value: number };
  } | undefined => {
    if (!(error instanceof LessonPlanError) || !outline) return undefined;
    const at = /^\$lessonPlan\.sections\[(\d+)\]\.moments\[(\d+)\]\.actions\[(\d+)\](\.content\b|\.end_value$|\.(?:parameter|number|on|choice)$)/u.exec(error.path);
    if (!at) return undefined;
    let plan: LessonPlan;
    try { plan = prefixPlan(outline, drafts.slice(0, section), options.compile); } catch { return undefined; }
    const [sectionAt, momentAt, actionAt] = [Number(at[1]), Number(at[2]), Number(at[3])];
    const action = plan.sections[sectionAt]?.moments[momentAt]?.actions[actionAt];
    const creates = (from: number) => plan.sections.slice(0, from + 1).flatMap((each, index) => each.moments.flatMap((moment) => moment.actions
      .flatMap((item) => (item.action === "create" && item.kind === "visual" ? [{ section: index + 1, content: item.content as LessonPlanVisualContent }] : []))));
    if (at[4] === ".content" && action?.action === "create" && action.kind === "visual") {
      const content = action.content as LessonPlanVisualContent;
      return { kind: "create", section: sectionAt + 1, capability: content.capability, numbers: [...(content.numbers ?? [])], in: sectionAt + 1, moment: momentAt, action: actionAt };
    }
    if (at[4] === ".end_value" && action?.action === "animate") {
      // The picture whose number it moves: the latest drawn on that number, up to this section, of the recipe the
      // fault names when it names one (review of #190).
      const named = error.capability;
      const drawn = creates(sectionAt).filter((each) => (each.content.numbers ?? []).includes(action.number)
        && (!named || each.content.capability === named)).at(-1);
      return drawn ? {
        kind: "animate", section: drawn.section, capability: drawn.content.capability, numbers: [...(drawn.content.numbers ?? [])],
        in: sectionAt + 1, moment: momentAt, action: actionAt, move: { number: action.number, end_value: action.end_value },
      } : undefined;
    }
    if (action?.action === "set" && error.capability) {
      // A set a component card refuses (route B trial): the card is the one its slot names.
      return { kind: "set", section: action.card.section, capability: error.capability, numbers: [], in: sectionAt + 1, moment: momentAt, action: actionAt };
    }
    return undefined;
  };
  // A section's route B create refused for a field OLL requires beyond the schema it was written to, which it left out
  // (owner 2026-12-14, 1(B): a sample space's or two-way table's join, from a provider that does not hold to the schema;
  // any section, section 1 asked again included, and after another refusal was repaired): those fields are asked for
  // alone (`askVisualParameters`), at most once per create, and only they are merged into it, so a field it wrote is never
  // overwritten. The section is then compiled again. Not a repair attempt; false when nothing was asked or the reply did
  // not give the field, and the section goes on to its repairs as before. A schema field left out is not asked here: it
  // may be written where Coach does not read it (a component's name as the key), or belong to another question's set.
  const requestMissingCreateFields = async (error: unknown, section: number): Promise<boolean> => {
    if (!(error instanceof LessonPlanError) || error.code === LESSON_PLAN_CARD_LIMIT || !outline) return false;
    const field = /\.content\.parameters\.([A-Za-z_]+)(?:[.[]|$)/u.exec(error.path ?? "")?.[1];
    const site = field ? faultSite(error, section) : undefined;
    if (!field || !site || site.kind !== "create" || site.in !== section || !isRouteBCapability(site.capability)) return false;
    const capability = site.capability;
    const draft = drafts[section - 1];
    if (!draft) return false;
    // The section's creates of that component that lack the refused field (the plan compile saw may number actions
    // differently, so the create is found by what it lacks; by its moment where two do).
    const lacking = draft.moments.flatMap((moment, index) => moment.actions.flatMap((action) => {
      if (action.action !== "create" || action.kind !== "visual" || (action.content as LessonPlanVisualContent).capability !== capability) return [];
      const content = action.content as LessonPlanVisualContent;
      const written = (content.parameters ?? {}) as Record<string, unknown>;
      const missing = routeBRequiredParameters(capability, written).filter((name) => written[name] === undefined);
      return missing.includes(field) ? [{ action, content, written, missing, moment: index }] : [];
    }));
    const atMoment = lacking.length > 1 ? lacking.filter((each) => each.moment === site.moment) : lacking;
    const found = atMoment.length === 1 ? atMoment[0]! : undefined;
    if (!found || askedCreates.has(found.action) || !onlyBeyondSchema(capability, found.written, found.missing)) return false;
    askedCreates.add(found.action);
    const { action, content, written, missing, moment } = found;
    const visuals = (outline.course_visuals ?? []).flatMap((visual, index) => (visual.create_section === section && visual.capability === capability ? [index + 1] : []));
    const detail = `section ${section}${visuals.length === 1 ? `, course visual ${visuals[0]}` : ""} (${capability}): created without ${missing.join(", ")}`;
    try {
      const parameters = await askVisualParameters({
        plan: outline, section, capability, position: visuals.length === 1 ? visuals[0] : undefined, moment: moment + 1,
        narration: draft.moments.map((each) => each.narration), content: content as unknown as Record<string, unknown>, written, missing,
      });
      const given = missing.filter((name) => parameters[name] !== undefined);
      if (!given.includes(field)) throw new LessonPlanError("LESSON_PLAN_MODEL_JSON", `$lessonPlanVisualParameters.parameters.${field}`, `expected '${field}'`);
      action.content = { ...content, parameters: { ...written, ...Object.fromEntries(given.map((name) => [name, parameters[name]])) } as LessonPlanVisualContent["parameters"] };
      await options.on_program_adjustment?.({ kind: "visual_parameters_requested", section, capability: capability as keyof typeof LESSON_PLAN_CAPABILITIES, reason: "visual_created_without_parameters", detail });
      return true;
    } catch (failure) {
      await options.on_rejected_part?.({ label: "lesson-plan-section", section, attempt: sectionAttempts.get(section) ?? 1, error: rejectionDetails(failure) });
      return false;
    }
  };
  // The picture a fault is about: the recipe it names, or, for a fault the outline owns that names none (a number
  // line's tick limits: "choose another visual"), the course visual whose create the fault's path points at. 35P-04
  // run 2's PF-19 and 35P-07's PT-16 lost their lessons to such a fault on section 1's line in section 2's repairs.
  const faultingPicture = (error: unknown, section: number): string | undefined => {
    if (!(error instanceof LessonPlanError)) return undefined;
    if (error.capability) return error.capability;
    if (!isOutlineOwnedFault(error)) return undefined;
    const site = faultSite(error, section);
    return site?.kind === "create" && outline && outlineCapabilities(outline).has(site.capability as never) ? site.capability : undefined;
  };
  // A later section's repairs spent on a move a picture drawn in an earlier section refuses, or on that picture's
  // own check (a number line that cannot mark where this section moves its number: PF-19, PT-16): the section's
  // moves of that picture's numbers are left out, as few as compile allows, and the section is kept without them,
  // with no extra call. Undefined when the fault is not such a move, or the section still fails without them.
  const leaveOutEarlierPictureMoves = (error: unknown, section: number): CompiledLessonPlan | undefined => {
    const site = faultSite(error, section);
    const draft = drafts[section - 1];
    // A set a component card refuses is left out whichever section drew the card (route B trial): the card stays.
    if (!site || !draft || (site.kind !== "set" && site.section >= section)) return undefined;
    const keyOf = (moment: number, action: number) => `${moment}:${action}`;
    const candidates = new Set<string>();
    if (site.kind === "set") {
      // Every set of the section is a candidate, so that two sets the cards refuse are both left out; each set that
      // compiles goes back in below (review of #246).
      const own = draft.moments[site.moment]?.actions[site.action];
      if (site.in === section && own?.action === "set") {
        draft.moments.forEach((moment, momentAt) => moment.actions.forEach((action, actionAt) => {
          if (action.action === "set") candidates.add(keyOf(momentAt, actionAt));
        }));
      }
    } else if (site.kind === "animate") {
      // The fault's own move, read in the section's draft at the same place (the compiled plan is assembled from it).
      // Only this section's own move, the same move in its draft at the same place as in the plan compile saw.
      const own = draft.moments[site.moment]?.actions[site.action];
      if (site.in === section && own?.action === "animate" && own.number === site.move?.number && own.end_value === site.move.end_value
        && site.numbers.includes(own.number)) candidates.add(keyOf(site.moment, site.action));
    } else {
      draft.moments.forEach((moment, momentAt) => moment.actions.forEach((action, actionAt) => {
        if (action.action === "animate" && site.numbers.includes(action.number)) candidates.add(keyOf(momentAt, actionAt));
      }));
    }
    if (!candidates.size || !outline) return undefined;
    const without = (removed: ReadonlySet<string>): LessonPlanSectionDraft => ({
      ...draft, moments: draft.moments.map((moment, momentAt) => ({ ...moment, actions: moment.actions.filter((_action, actionAt) => !removed.has(keyOf(momentAt, actionAt))) })),
    });
    const attempt = (removed: ReadonlySet<string>) => {
      try { return compilePrefix(outline!, [...drafts.slice(0, section - 1), without(removed)], options.compile); } catch { return undefined; }
    };
    const removed = new Set(candidates);
    let compiled = attempt(removed);
    if (!compiled) return undefined;
    // A set that re-expresses a card's other values (a hundred grid's unit) and the sets of those values written with it
    // in the same moment and phase, which are in its new terms (OLL decision 0037 amendment 1): the switch is tried first,
    // and while it stays out its values stay out too, never kept in the old terms (owner 2026-12-09: 35 hundredths,
    // `unit tenths` and `shaded 3` must never leave 3 hundredths).
    const setAt = (key: string) => { const [momentAt, actionAt] = key.split(":").map(Number) as [number, number]; const action = draft.moments[momentAt]?.actions[actionAt]; return action?.action === "set" ? { momentAt, action } : undefined; };
    const capabilityOfSet = (action: { card: { section: number; item: number } }) => (outline?.course_visuals ?? []).find((visual) => visual.create_section === action.card.section && visual.reusable_item === action.card.item)?.capability as RouteBComponent | undefined;
    const switchValues = (key: string) => { const set = setAt(key); const capability = set && capabilityOfSet(set.action); return set && capability ? ROUTE_B_SET_FIRST[capability]?.[String(set.action.parameter)] : undefined; };
    // The phase a set plays in, as the compiler times it: never before its card's write in the same moment.
    const PHASES = ["before_speech", "during_speech", "after_speech"];
    const phaseOf = (momentAt: number, action: { card: { section: number; item: number }; timing?: unknown }) => {
      const write = action.card.section === section ? draft.moments[momentAt]?.actions.find((each) => each.action === "create" && each.reusable_item === action.card.item) : undefined;
      return Math.max(PHASES.indexOf(String(action.timing ?? "during_speech")), write ? PHASES.indexOf(String((write as { timing?: unknown }).timing ?? "during_speech")) : -1);
    };
    // The sets of the values a switch re-expresses, written with it: same moment, same card, same phase.
    const writtenWith = (switchKey: string, key: string) => {
      const values = switchKey !== key ? switchValues(switchKey) : undefined;
      const sw = values && setAt(switchKey), set = setAt(key);
      return !!sw && !!set && sw.momentAt === set.momentAt && sw.action.card.section === set.action.card.section && sw.action.card.item === set.action.card.item
        && values.includes(String(set.action.parameter)) && phaseOf(sw.momentAt, sw.action) === phaseOf(set.momentAt, set.action);
    };
    const withRemovedSwitch = (key: string) => [...removed].some((other) => writtenWith(other, key));
    const ordered = [...[...candidates].filter((key) => switchValues(key)), ...[...candidates].filter((key) => !switchValues(key))];
    // Each move goes back in when the section still compiles with it: only the moves the picture refuses are left out.
    // A switch goes back with the values written with it (Coach compiles the pair together), then alone if that fails.
    for (const key of ordered) {
      if (!removed.has(key) || withRemovedSwitch(key)) continue;
      const partners = switchValues(key) ? [...candidates].filter((other) => writtenWith(key, other)) : [];
      if (partners.length) {
        const together = new Set(removed);
        for (const each of [key, ...partners]) together.delete(each);
        const kept = attempt(together);
        if (kept) { compiled = kept; for (const each of [key, ...partners]) removed.delete(each); continue; }
      }
      removed.delete(key);
      const kept = attempt(removed);
      if (kept) compiled = kept;
      else removed.add(key);
    }
    leftOutMoves = [...removed].map((key) => {
      const [momentAt, actionAt] = key.split(":").map(Number) as [number, number];
      const action = draft.moments[momentAt]!.actions[actionAt]!;
      // Trace only: a moment left with its narration alone (every action it had was a move left out).
      const narrationOnly = draft.moments[momentAt]!.actions.every((_each, offset) => removed.has(keyOf(momentAt, offset)));
      const at = `$lessonPlan.sections[${section - 1}].moments[${momentAt}].actions[${actionAt}]`;
      const number = action.action === "animate" ? action.number : undefined;
      // A set names the card it targets (its slot), which need not be the first fault's (review of #246, round 2).
      const setCard = action.action === "set" ? (outline?.course_visuals ?? []).find((visual) => visual.create_section === action.card.section
        && visual.reusable_item === action.card.item)?.capability ?? site.capability : undefined;
      const fact = action.action === "set" && withRemovedSwitch(key) ? `the ${setCard} card's set of ${action.parameter} is written in the terms of a switch in this moment that is left out`
        : action.action === "set" ? `the ${setCard} card does not take this set of ${action.parameter}`
        : `the ${site.capability} visual cannot show lesson number ${number ?? "?"} at ${action.action === "animate" ? action.end_value : "?"}`;
      return {
        detail: `${at}: ${fact}; left out`,
        ...(action.action === "set" ? { reason: "set_left_out" } : {}),
        ...(narrationOnly ? { narration_only_moment: true as const } : {}),
      };
    });
    // The draft itself loses them, so its program adjustments stay attached to it.
    draft.moments.forEach((moment, momentAt) => { moment.actions = moment.actions.filter((_action, actionAt) => !removed.has(keyOf(momentAt, actionAt))); });
    return compiled;
  };
  let leftOutMoves: Array<{ detail: string; reason?: string; narration_only_moment?: true }> = [];
  // A later section's picture is taken out of the outline, and the section is written without it, told why.
  const withdrawLaterSectionVisual = async (section: number, capability: string, reason: string, detail: string, reported?: () => Promise<void>): Promise<boolean> => {
    const withdrawn = section > 1 && !withdrawnFrom(section, capability) && outline
      ? withdrawSectionVisual(outline, section, capability, fixedRequestParts.length)
      : undefined;
    if (!withdrawn) return false;
    await applyWithdrawal(section, capability, withdrawn, reason, detail, reported);
    return true;
  };
  const notesIn = (from: LessonPlanOutline, section: number) => (from.sections[section - 1]?.reusable_items ?? [])
    .filter((item) => item.kind === "board_item" && item.board_kind === "note").length;
  // The outline without the picture replaces the outline, and the section is told the picture is gone.
  const applyWithdrawal = async (section: number, capability: string, withdrawn: LessonPlanOutline, reason: string, detail: string, reported?: () => Promise<void>): Promise<void> => {
    // The outline's purposes and strategies were written around the picture and still name it.
    if (!withdrawnNotes.has(section)) withdrawnNotes.set(section, new Map());
    withdrawnNotes.get(section)!.set(capability, `A picture this lesson was planned around in section ${section} (${LESSON_PLAN_CAPABILITY_REGISTRY[capability as keyof typeof LESSON_PLAN_CAPABILITIES]?.required_features.join(", ") ?? capability}) could not show the lesson's numbers and has been taken out of the lesson. Write this section without it: do not mention it or anything it would have drawn, and do not invite the learner to use it. Teach with the pictures in visuals_for_section, written math and words.`);
    // The only way the section gains a note is the empty slot withdrawSectionVisual adds (`keepSectionItem`).
    const slotAdded = outline !== undefined && notesIn(withdrawn, section) > notesIn(outline, section);
    outline = withdrawn;
    await reported?.();
    await options.on_program_adjustment?.({
      kind: "visual_removed", section, capability: capability as keyof typeof LESSON_PLAN_CAPABILITIES, reason, detail,
    });
    if (slotAdded) {
      await options.on_program_adjustment?.({
        kind: "reusable_item_added", section, board_kind: "note", reason: "section_lost_its_only_item",
        detail: "an empty note slot the section writes; the program writes nothing in it",
      });
    }
  };
  // Before any section, and in section 1 once the outline can no longer be asked again: the picture goes from the
  // outline in place (an empty note slot stands in when it was section 1's only item).
  const withdrawBeforePublishing = async (section: number, capability: string, withdrawn: LessonPlanOutline, reason: string, detail: string, reported?: () => Promise<void>): Promise<void> => {
    await applyWithdrawal(section, capability, withdrawn, reason, detail, reported);
    if (section === 1) {
      pendingSlotDrop = undefined;
      bootstrappedFirstSection = undefined;
      sectionErrors.delete(1);
      drafts.length = 0;
    }
  };
  // A kind a lesson holds one card of (`one_card_per_lesson`: the compare card; lead, 2026-11-28): a later course visual
  // of the kind goes as the outline is accepted, recorded, before any section is written for it; the first stays.
  const dropLaterOneCards = async (): Promise<void> => {
    for (let later = outline && laterOneCardVisual(outline); later && outline; later = laterOneCardVisual(outline)) {
      const { position, capability, section, first } = later;
      const withdrawn = withdrawSectionVisual(section === 1 ? withPendingSlots(outline) : outline, section, capability, fixedRequestParts.length, section === 1, position);
      if (!withdrawn) {
        // The outline cannot lose it (it would not be valid without it): the card stays planned, recorded, and the
        // compile takes it out of its section as a question this lesson cannot show again (a second card).
        await options.on_program_adjustment?.({
          kind: "plot_view_adjusted", section, capability: capability as keyof typeof LESSON_PLAN_CAPABILITIES, reason: "one_card_left_to_compile",
          detail: `course visual ${position} is a second ${capability} card; the outline cannot drop it, so the compile withdraws it from section ${section}`,
        });
        return;
      }
      outline = withdrawn;
      // The lesson keeps its card of the kind, so no section is told the picture is gone: only that a second one is.
      // Section 1, written with the outline, is already lowered to its slots: only a card it drew itself makes it go again.
      if (section === 1) {
        pendingSlotDrop = undefined;
        bootstrappedFirstSection = undefined;
        sectionErrors.delete(1);
        drafts.length = 0;
      }
      await options.on_program_adjustment?.({
        kind: "visual_removed", section, capability: capability as keyof typeof LESSON_PLAN_CAPABILITIES, reason: "one_card_per_lesson",
        // The card that stays, by its position in the outline now (one listed after the card that went moves up a place).
        detail: `course visual ${position} is a second ${capability} card; a lesson has one, which stays (now course visual ${first > position ? first - 1 : first})`,
      });
    }
  };
  // Every accepted outline, the first and any replacement (review of #63), goes through the same steps:
  // plugin preparation, the outline-ready report, and the check for content it cannot present.
  const acceptOutline = async (): Promise<LessonPlanGenerationResult | undefined> => {
    if (!outline) throw outlineError;
    for (const hooks of PLUGIN_HOOKS) hooks.prepare_outline?.(outline, { request: input.learner_request, language: input.language });
    // The Director's facts are the lesson's opening (section 1): recorded once for each outline accepted.
    for (const note of directorNotes) await options.on_program_adjustment?.({ ...note, section: 1 });
    directorNotes = [];
    await options.on_outline_ready?.({
      sections: outline.sections.length,
      course_visuals: outline.course_visuals?.length ?? 0,
      request_parts: fixedRequestParts.length,
      camera_observation: stableCameraObservation !== undefined,
    });
    const unsupported = outline.request_coverage?.find((item) => item.treatment === "unsupported");
    if (!unsupported) {
      await dropLaterOneCards();
      return undefined;
    }
    const reason = unsupported.reason?.trim();
    const learnerResponse = reason
      && reason.length <= 480
      && !/\$lesson|LESSON_PLAN_|already exhausted|do not call|internal attempts/iu.test(reason)
      ? lessonText(input.language, "目前还不能完整生成这节课：{{v0}}", { v0: reason })
      : lessonText(input.language, "目前还不能完整生成这节课，因为其中包含尚未支持的画面或互动。");
    return {
      disposition: "unsupported",
      learner_response: learnerResponse,
      model_calls: modelCalls,
    };
  };
  const earlyOutlineResult = await requestOutline();
  if (earlyOutlineResult) return earlyOutlineResult;
  const outlineResult = await acceptOutline();
  if (outlineResult) return outlineResult;

  // Teacher animation state only: optional student practice is not run while
  // subsequent sections play. Retries must never include the rejected draft.
  const currentNumbersBefore = (section: number): Map<number, number> => numberStateAfter(outline, drafts.slice(0, section - 1)).current;
  // A card moved by targets on it (`card_moves`; the times-ten card): the targets earlier sections played on it, the
  // practice written on it, and for a later card of the kind the lesson's first card with its practice.
  // Whether a card named by its slot in the compiled prefix is this outline visual (the outline names it by its slot as written).
  const compiledSlotNames = (prior: ReturnType<typeof priorPrefix> | undefined, card: { section: number; item: number }, of: NonNullable<LessonPlanOutline["course_visuals"]>[number]) => {
    const writtenSlot = new Map([...(prior?.normalized.reusable_item_map ?? new Map<string, number>())].map(([key, slot]) => [`${key.split(":")[0]}:${slot}`, Number(key.split(":")[1])]));
    return card.section === of.create_section && (writtenSlot.get(`${card.section}:${card.item}`) ?? card.item) === of.reusable_item;
  };
  const cardFacts = (visual: NonNullable<LessonPlanOutline["course_visuals"]>[number], section: number, prior?: ReturnType<typeof priorPrefix>): SectionFactsInput["card"] | undefined => {
    if (!(LESSON_PLAN_CAPABILITY_REGISTRY[visual.capability] as { card_moves?: unknown }).card_moves) return undefined;
    // The compiled prefix names a card by its slot there; the outline by the slot as written.
    const writtenSlot = new Map([...(prior?.normalized.reusable_item_map ?? new Map<string, number>())].map(([key, slot]) => [`${key.split(":")[0]}:${slot}`, Number(key.split(":")[1])]));
    const named = (card: { section: number; item: number }, of: typeof visual) => card.section === of.create_section
      && (writtenSlot.get(`${card.section}:${card.item}`) ?? card.item) === of.reusable_item;
    const practiceOn = (of: typeof visual) => {
      const built = (prior?.compiled?.card_practices ?? []).find((each) => named(each.card, of));
      return built ? { ...built.fields } : undefined;
    };
    const createdAs = (of: typeof visual) => {
      const created = drafts[of.create_section - 1]?.moments.flatMap((moment) => moment.actions)
        .find((action) => action.action === "create" && action.kind === "visual" && action.reusable_item === of.reusable_item && (action.content as LessonPlanVisualContent).capability === of.capability);
      return created?.action === "create" ? created.content as LessonPlanVisualContent : undefined;
    };
    // The step the card shows after what played (a target left out, or a replay first in its moment, as it plays).
    const step = (prior?.compiled?.card_moves ?? []).filter((move) => named(move.card, visual)).at(-1)?.step ?? 0;
    const firstVisual = (outline.course_visuals ?? []).find((each) => each.capability === visual.capability);
    const firstCreated = firstVisual && firstVisual !== visual && firstVisual.create_section < section ? createdAs(firstVisual) : undefined;
    const practice = practiceOn(visual);
    const firstPractice = firstVisual && firstCreated ? practiceOn(firstVisual) : undefined;
    return {
      step,
      ...(practice ? { practice } : {}),
      ...(firstCreated ? { first: { established: firstCreated, ...(firstPractice ? { practice: firstPractice } : {}) } } : {}),
    };
  };
  const visualsForSection = (section: number, state: Map<number, number>, prior?: ReturnType<typeof priorPrefix>) => (outline.course_visuals ?? []).flatMap((visual, index) => {
    if (!visual.use_sections.includes(section)) return [];
    // Two comparisons can share a capability while having different recipes,
    // parameters and controls. Match the assigned reusable slot, not the type.
    const source = visual.create_section < section
      ? drafts[visual.create_section - 1]?.moments.flatMap(m => m.actions)
        .find(a => a.action === "create" && a.kind === "visual"
          && a.reusable_item === visual.reusable_item && (a.content as LessonPlanVisualContent).capability === visual.capability)
      : undefined;
    const established = source?.action === "create" && source.kind === "visual" ? source.content as LessonPlanVisualContent : undefined;
    const mode = visual.create_section === section ? "create" : "reuse";
    const card = cardFacts(visual, section, prior);
    // Parts earlier sections added to it (`card_add`; the figure, decision 0030 amendment 1), in order: as the compiled
    // prefix kept them, where it compiled (Codex review of #235: a part left out was told as on the board); else as written.
    const written = drafts.slice(0, section - 1).flatMap((draft) => draft?.moments.flatMap((moment) => moment.actions) ?? [])
      .flatMap((action) => (action.action === "card_add" && action.card.section === visual.create_section && action.card.item === visual.reusable_item ? [action.parts as Record<string, unknown>] : []));
    const added = prior?.compiled && written.length
      ? (prior.compiled.card_adds ?? []).filter((each) => compiledSlotNames(prior, each.card, visual)).map((each) => each.parts as Record<string, unknown>)
      : written;
    const { lead = {}, facts = {} } = SECTION_FACTS[visual.capability]?.({
      section, mode, established, numbers: outline.numbers, state, language: input.language, ...(card ? { card } : {}), ...(added.length ? { added } : {}),
    }) ?? {};
    return [{
      ...lead,
      course_visual: index + 1, capability: visual.capability,
      mode, relation: visual.relation,
      // How the card works, as the planning request said it: a later section writes for the same card
      // (owner, 2026-11-24: request size is tracked, not capped; each request carries what its cards need).
      guidance: recipeGuidance(visual.capability, offeredCapabilities()),
      ...facts,
      // A component card on the board (route B trial): its parameters now, as the compiled prefix left it after the
      // sets that played (OLL's planLessonSet, the one source; challenge 15).
      ...(() => {
        const compiled = mode === "reuse" && isRouteBCapability(visual.capability) && prior?.compiled
          ? (prior.compiled.component_cards ?? []).find((each) => compiledSlotNames(prior, each.card, visual)) : undefined;
        // And what the learner can set each parameter to now (OLL's limits), for a practice target (Phase 2A); and what the
        // card computes and writes as this section begins, as the chart prints it (Phase 2B-1, owner decision 4 (a)).
        // The values the card can hold back for the learner to type (OLL decision 0044): only a component that declares them.
        // Each answer with the value a typed question names it by (`card_answer`), and what an opening can write on the card
        // beside the learner's range (owner 2026-12-15, A and B).
        const answers = routeBAnswers(visual.capability, index + 1);
        // What a set changes on this card now, given only where that is fewer than the card's settable parameters (Phase 3
        // fidelity fix 3: a balance whose question has no steps takes no `step`), from OLL's own limits (`routeBLiveSets`).
        const setsChange = compiled?.live_sets;
        return compiled ? {
          now: routeBArgsNow(visual.capability, compiled.args),
          ...(setsChange ? { sets_change: setsChange } : {}),
          ...(Object.keys(compiled.learner_range ?? {}).length ? { learner_range: compiled.learner_range } : {}),
          ...(routeBOpeningRange(visual.capability) ?? {}),
          ...(compiled.facts?.length ? { computed: compiled.facts } : {}),
          ...(answers.length ? { answers } : {}),
        } : {};
      })(),
      ...(visual.related_visual === undefined ? {} : { related_visual: visual.related_visual }),
    }];
  });
  // The component cards an earlier section drew that this section does not use: still on the board, so the section is
  // told what each computes and writes as it begins (Phase 2B-1, owner decision 4 (a)); the cards it uses carry theirs
  // in visuals_for_section (`computed`). None when no such card computes anything.
  const otherCardsComputed = (section: number, prior?: ReturnType<typeof priorPrefix>) => {
    const cards = (outline.course_visuals ?? []).flatMap((visual, index) => {
      if (!isRouteBCapability(visual.capability) || visual.create_section >= section || visual.use_sections.includes(section) || !prior?.compiled) return [];
      const compiled = (prior.compiled.component_cards ?? []).find((each) => compiledSlotNames(prior, each.card, visual));
      return compiled?.facts?.length ? [{ course_visual: index + 1, component: ROUTE_B_NAMES[visual.capability as RouteBComponent], computed: compiled.facts }] : [];
    });
    return cards.length ? { other_cards_computed: cards } : {};
  };
  const assignedRequestParts = (section: number) => (outline.request_coverage ?? [])
    .filter((item) => item.treatment === "teach" && item.sections.includes(section))
    .map((item) => ({
      request_part: item.request_part,
      text: fixedRequestParts[item.request_part - 1],
    }));

  // Sections after the first follow the outline, which already decided what the
  // request points back at; neither the board's lesson nor the teacher's experiences is resent with each of
  // them, so no later section adds a second story.
  // A first section written here (the bootstrap's was rejected or not written)
  // still gets everything the planning call had.
  const laterSectionContext = { ...context, current_lesson: null, teacher_experiences: null };
  // The sections before `section` as their prefix compiles them (`prefixSections`, then the compiler): what a later
  // section is told about the cards moved by targets is what played there (review of #206, B1), never what was written.
  const priorPrefix = (section: number) => {
    const normalized = prefixSections(outline, drafts.slice(0, section - 1), options.compile);
    let compiled: CompiledLessonPlan | undefined;
    // Compiled only when the outline plans a card moved by targets (other lessons are told nothing from it).
    // Also when a figure takes added parts, so a later section is told the parts as kept (Codex review of #235).
    const cards = (outline.course_visuals ?? []).some((visual) => (LESSON_PLAN_CAPABILITY_REGISTRY[visual.capability] as { card_moves?: unknown; card_additions?: unknown }).card_moves
      || (LESSON_PLAN_CAPABILITY_REGISTRY[visual.capability] as { card_additions?: unknown }).card_additions);
    // Also when a picture may be drawn without its numbers (a later triangle drawn still): a later section is told the
    // picture as drawn (Codex review of #239).
    const still = (outline.course_visuals ?? []).some((visual) => recipeDeclares(visual.capability, "may_draw_without_numbers"));
    // Also when the lesson draws a component card (route B trial): a later section is told each card's parameters now.
    const components = (outline.course_visuals ?? []).some((visual) => isRouteBCapability(visual.capability));
    if (cards || still || components) try {
      compiled = compileAndValidateLessonPlan(assembleGeneratedPlan(normalized.outline, normalized.drafts, options.compile), { ...options.compile, construction_rules: "explicit-v1" });
    } catch { compiled = undefined; }
    return { normalized, compiled };
  };
  const earlierRecord = (section: number, prior = priorPrefix(section)) =>
    earlierSectionsRecord(outline, prior.normalized.drafts, (earlier) => compileDroppedActivities.get(drafts[earlier - 1]!), prior.normalized.reusable_item_map, prior.compiled?.card_moves ?? [], prior.compiled?.pictures_without_numbers ?? []);
  // Section 1 asked again: the math slots its bootstrap reply left unfilled are put back, after its items (no item
  // before them moves, so no reference changes), and the section writes them as before.
  const restoreUnfilledSlots = (): void => {
    const pending = pendingSlotDrop;
    pendingSlotDrop = undefined;
    if (!pending || !outline) return;
    const next = structuredClone(outline);
    next.sections[0]!.reusable_items = [...(next.sections[0]!.reusable_items ?? []), ...pending.items];
    try {
      outline = validateLessonPlanOutline(next, fixedRequestParts.length);
    } catch {
      // Not valid with them (it was without them): the section is written as the outline is.
    }
  };
  // Section 1 accepted from its bootstrap reply (any other reply put the slots back): the math slots it left unfilled
  // are recorded as gone, before it is published.
  const recordUnfilledSlots = async (section: number): Promise<void> => {
    if (section !== 1) return;
    for (const position of pendingSlotDrop?.positions ?? []) {
      await options.on_program_adjustment?.({
        kind: "board_item_unfilled", section: 1, board_kind: "math", reason: "math_slot_unfilled",
        detail: `outline section 1 item ${position}: a math line the section did not write; the slot is left out of the outline, not asked for again`,
      });
    }
    pendingSlotDrop = undefined;
  };
  const generateSection = async (section: number): Promise<LessonPlanSectionDraft> => {
    if (section === 1) restoreUnfilledSlots();
    const attempt = (sectionAttempts.get(section) ?? 0) + 1;
    sectionAttempts.set(section, attempt);
    if (attempt > maxAttempts) throw sectionErrors.get(section);
    let raw: string;
    const allowedNumberIndexes = executableNumberIndexesForSection(outline, drafts, section);
    const currentNumbers = currentNumbersBefore(section);
    const prior = section > 1 ? priorPrefix(section) : undefined;
    const enabled = input.sandbox_widgets_enabled === true;
    const prefix = enabled && prior ? widgetPrefix(prior.normalized.outline, prior.normalized.drafts) : undefined;
    const atCapacity = (prefix?.retained ?? 0) >= SANDBOX_WIDGET_LIMITS.liveFrames;
    const stage = prefix?.active && prior
      ? widgetStageForSection(outline, section, prefix.widgetSection, prior.normalized.reusable_item_map) : undefined;
    const responseSchema = buildLessonPlanSectionDraftJsonSchema(outline, section, allowedNumberIndexes, taskNumberIndexesForSection(outline, drafts, section, allowedNumberIndexes),
      practiceCardPositionsForSection(outline, drafts, section), enabled && !atCapacity, stage?.inherits, atCapacity);
    const allowCreate = enabled && widgetOffered(responseSchema);
    const allowState = enabled && widgetOffered(responseSchema, "widget_state");
    const active = allowState && stage?.inherits ? prefix?.active : undefined;
    const guidance = active
      ? "\n沿用 active_widget 时，可用 widget_state.state 选择已声明的状态，同步本节证明。"
        + (allowCreate ? "若新建图示，须先创建再切换。" : "\n" + WIDGET_STATE_GUIDANCE)
        + "图旁每节只写 1–3 条关键等式或短注，避免长篇板书挤走图示。"
      : "";
    // Living Math lite (OLL 0046): what the schema offers is described, and with marks the lines they may name.
    const surface = mathSurfaceOffered(responseSchema);
    const earlierLines = surface.marks ? mathLineHandles(drafts.slice(0, section - 1)) : [];
    try {
      raw = await model({
        label: "lesson-plan-section",
        part: "section",
        section,
        attempt,
        turn_id: input.turn_id,
        system_prompt: withWidgetGuidance(withMathSurfaceLines(section === 1
          ? withContextRules(withDirectorLine(sectionPrompt, outline), context)
          : [withContextRules(withDirectorLine(section === outline.sections.length ? lastSectionPrompt : sectionPrompt, outline), laterSectionContext), LATER_SECTION_RECORD_RULE,
            ...(typeof context.teacher_experiences === "string" ? [LATER_SECTION_EXPERIENCE_RULE] : [])].join("\n\n"), surface), allowCreate)
          + guidance
          + (atCapacity ? "\n本课的自定义交互画面已达上限。新增内容请用原生组件或普通板书卡片。" : ""),
        prompt: JSON.stringify({
          course_context: compactModelContext(section === 1 ? context : laterSectionContext),
          course_and_section: sectionPromptContext(outline, section, allowedNumberIndexes, currentNumbers,
            prior ? earlierRecord(section, prior) : undefined, input.language),
          visuals_for_section: visualsForSection(section, currentNumbers, prior),
          ...(active ? { active_widget: active } : {}),
          ...otherCardsComputed(section, prior),
          assigned_request_parts: assignedRequestParts(section),
          // The note stays for later sections too: their purposes may also name the picture (review of this change).
          ...([...withdrawnNotes.keys()].some((from) => from <= section)
            ? { removed_picture: [...withdrawnNotes].filter(([from]) => from <= section).flatMap(([, notes]) => [...notes.values()]).join(" ") } : {}),
          ...(sectionErrors.has(section)
            ? { previous_validation_error: errorFeedback(sectionErrors.get(section), allowCreate, allowState) }
            : {}),
          ...(surface.marks ? {
            earlier_math_lines: earlierLines.map((line) => ({ h: line.handle, latex: line.latex })),
            next_handle: MATH_LINE_HANDLES[earlierLines.length] ?? null,
          } : {}),
        }),
        response_schema: responseSchema,
      });
      modelCalls += 1;
    } catch (error) {
      // Provider quota and transport failures are not semantic authoring
      // attempts. They must not consume the section's repair budget.
      sectionAttempts.set(section, attempt - 1);
      throw error;
    }
    let candidate: LessonPlanSectionDraft;
    const numberDrops: ModelNumberDrop[] = [];
    try {
      candidate = lowerModelSectionDraft(
        coerceLessonPlanSectionModelNumbers(
          pruneModelNulls(parseModelJson(raw, `lessonPlanSection${section}`)),
          outline,
          section,
          allowedNumberIndexes,
          numberDrops,
        ),
        outline,
        section,
        true,
        input.language,
        new Set(cardMovedNumbers(drafts.slice(0, section - 1).flatMap((draft) => draft.moments).flatMap((moment) => moment.actions))),
        drafts.slice(0, section - 1),
        offered.some(isRouteBCapability),
        { allowCreate, allowState, stage },
      );
      noteModelNumberDrops(candidate, numberDrops);
      specializeDraft(candidate, outline, drafts.slice(0, section - 1));
    } catch (error) {
      const previousError = sectionErrors.get(section);
      sectionErrors.set(section, error);
      await options.on_rejected_part?.({
        label: "lesson-plan-section",
        section,
        attempt,
        error: rejectionDetails(error),
      });
      if (unsupportedSectionResponse(error, previousError, input.language)) throw error;
      return generateSection(section);
    }
    return candidate;
  };

  // A typed question is optional and the section never refers to its answer,
  // so one that fails its own checks (answer, arithmetic, prompt or hints) is
  // dropped rather than costing a section rewrite (or, after a playable
  // prefix, failing the whole lesson).
  const dropUncheckedAnswerActivities = async (draft: LessonPlanSectionDraft, section: number): Promise<void> => {
    if (!draft.student_activities?.length) return;
    const kept: LessonPlanStudentActivity[] = [];
    for (const [index, activity] of draft.student_activities.entries()) {
      if (activity.kind === "numeric_answer") {
        try {
          validateTypedQuestion(activity as unknown as Record<string, unknown>, `$lessonPlanSection${section}.student_activities[${index}]`);
        } catch (error) {
          if (!(error instanceof LessonPlanError)) throw error;
          await options.on_program_adjustment?.({ kind: "answer_activity_removed", section, reason: error.message });
          continue;
        }
        // A question whose prompt writes its answer as the example or restatement asks nothing (A3, owner 2026-12-18):
        // left out, recorded, never rewritten.
        const leak = answerLeak(activity);
        if (leak) {
          await options.on_program_adjustment?.({ kind: "answer_activity_removed", section, ...leak });
          continue;
        }
      }
      kept.push(activity);
    }
    if (kept.length === draft.student_activities.length) return;
    if (kept.length) draft.student_activities = kept;
    else delete draft.student_activities;
  };

  // A learner task is optional: when OLL refuses the lesson over a variable this section's task works, the task is
  // dropped and the section kept, with no call (`learnerTasksOllRefused`). Returns whether one was dropped.
  const dropTasksOllRefused = async (error: unknown, draft: LessonPlanSectionDraft, section: number): Promise<boolean> => {
    const refused = learnerTasksOllRefused(error, draft.student_activities ?? []);
    if (!refused.length) return false;
    for (const activity of refused) {
      await options.on_program_adjustment?.({
        kind: "number_interaction_removed", section, number: activity.kind === "number_target" ? activity.number_controls[0]?.number : undefined,
        reason: "activity_refused_by_oll", detail: (error as Error).message,
      });
    }
    const kept = draft.student_activities!.filter((activity) => !refused.includes(activity));
    if (kept.length) draft.student_activities = kept;
    else delete draft.student_activities;
    return true;
  };

  const acceptSection = async (
    section: number,
    initialCandidate?: LessonPlanSectionDraft,
  ): Promise<void> => {
    let candidate = initialCandidate;
    // The moves or sets a picture refuses, left out of the section (`leaveOutEarlierPictureMoves`): recorded.
    const recordLeftOut = async (error: unknown) => {
      await options.on_rejected_part?.({ label: "lesson-plan-section", section, attempt: sectionAttempts.get(section) ?? 1, error: rejectionDetails(error) });
      sectionErrors.delete(section);
      for (const left of leftOutMoves) {
        await options.on_program_adjustment?.({ kind: left.reason === "set_left_out" ? "component_set_left_out" : "plot_view_adjusted", section, reason: "animation_left_out", ...left });
      }
    };
    // The section kept without them, recorded and published.
    const keepWithoutLeftOut = async (kept: CompiledLessonPlan, error: unknown) => {
      await recordLeftOut(error);
      await recordUnfilledSlots(section);
      await reportDraftAdjustments(drafts[section - 1]!);
      noteCompiledDrops(kept, section);
      await options.on_playable_prefix?.({ completed_sections: section, compiled: kept });
    };
    // A card the outline gave too few lesson numbers is lost whatever the section writes (a section cannot add
    // an outline number), so it goes now, before any section is written or retried: section 1's by a new
    // outline without it (acceptFirstSection), a later section's from the outline in place.
    if (outline) for (const hooks of PLUGIN_HOOKS) hooks.prepare_section?.(outline, section, { language: input.language, drafts: drafts.slice(0, section - 1) });
    const missing = outline ? outlineNumbersMissing(outline, section) : undefined;
    if (missing && section === 1) throw missing;
    if (missing) await withdrawLaterSectionVisual(section, missing.capability!, outlineNumbersReason(missing), missing.message);
    while (true) {
      candidate ??= await generateSection(section);
      await dropUncheckedAnswerActivities(candidate, section);
      drafts[section - 1] = candidate;
      let prefix: CompiledLessonPlan | undefined;
      try {
        prefix = compilePrefix(outline, drafts.slice(0, section), options.compile);
      } catch (error) {
        // A set a component card refuses is left out at once, with no repair request (review of #246): every set the
        // section's cards refuse goes, each set they take stays, and the section goes on as compiled without them, through
        // the checks below (section 1's card budgets; round 2). When it still fails without them, its repairs run as before.
        if (faultSite(error, section)?.kind === "set") {
          const kept = leaveOutEarlierPictureMoves(error, section);
          if (kept) {
            await recordLeftOut(error);
            prefix = kept;
          }
        }
        if (!prefix) {
          // A fault only the outline can fix is not retried as a section: the caller asks for a new outline.
          if (section === 1 && isOutlineOwnedFault(error)) throw error;
          if (await dropTasksOllRefused(error, candidate, section)) continue;
          // A route B create that left out a field OLL requires: that field alone, once per create (owner 2026-12-14).
          if (await requestMissingCreateFields(error, section)) continue;
          // A question a card cannot show as stated (`LESSON_PLAN_CARD_LIMIT`; the times-ten card, owner 2026-11-28): the
          // card goes at once and the section is written without it, never asked to write the question again. Section 1's
          // goes in place, in acceptFirstSection; a later section's here. The attempt that drew it is not a repair.
          if (error instanceof LessonPlanError && error.code === LESSON_PLAN_CARD_LIMIT && error.capability) {
            if (section === 1) throw error;
            const withdrawn = await withdrawLaterSectionVisual(section, error.capability, "card_cannot_show_question", error.message,
              async () => { await options.on_rejected_part?.({ label: "lesson-plan-section", section, attempt: sectionAttempts.get(section) ?? 1, error: rejectionDetails(error) }); });
            if (withdrawn) {
              sectionErrors.delete(section);
              sectionAttempts.set(section, Math.max(0, (sectionAttempts.get(section) ?? 1) - 1));
              candidate = undefined;
              continue;
            }
            // The card cannot go from the outline: the lesson ends at its published sections, recorded, never a request to
            // write the question again (a lesson is never lost to a picture).
            const shorter = outline ? endOutlineBefore(outline, section, fixedRequestParts.length) : undefined;
            if (shorter) {
              await options.on_rejected_part?.({ label: "lesson-plan-section", section, attempt: sectionAttempts.get(section) ?? 1, error: rejectionDetails(error) });
              outline = shorter;
              drafts.length = section - 1;
              sectionErrors.delete(section);
              endedEarly = true;
              await options.on_program_adjustment?.({
                kind: "sections_removed", section, capability: error.capability as keyof typeof LESSON_PLAN_CAPABILITIES,
                reason: "card_cannot_show_question", detail: error.message, close_summary: "left_out",
              });
              return;
            }
          }
          // A picture on a tap card's lesson numbers goes at once, with no repair: the card is the need's picture.
          // Section 1's by a new outline without it (acceptFirstSection), a later section's from the outline in place.
          if (error instanceof LessonPlanError && error.withdrawAtOnce && error.capability) {
            // Section 1's goes by a new outline, while one is left; with both spent the card is named and repaired as
            // usual, as on main (review of #186, round 2).
            if (section === 1 && outlineRestarts < 2) throw error;
          }
          if (section > 1 && error instanceof LessonPlanError && error.withdrawAtOnce && error.capability) {
            // The card must survive the withdrawal: a card related to the picture (supporting it) would go with it
            // (review of #186). Then the card is named, as before, and the section is repaired as usual.
            const cardsIn = (from: LessonPlanOutline | undefined) => (from?.course_visuals ?? []).filter((visual) => visual.capability === error.tapCard).length;
            // A card that supports the picture is unlinked from it first, so it stays as a picture of its own.
            const unlinked = outline ? structuredClone(outline) : undefined;
            for (const visual of unlinked?.course_visuals ?? []) {
              const related = visual.related_visual === undefined ? undefined : unlinked!.course_visuals![visual.related_visual - 1];
              if (visual.capability === error.tapCard && visual.create_section === section && related?.capability === error.capability) {
                delete visual.related_visual;
                visual.relation = "primary";
              }
            }
            const trial = unlinked ? withdrawSectionVisual(unlinked, section, error.capability, fixedRequestParts.length) : undefined;
            const cardSurvives = !withdrawnFrom(section, error.capability) && trial !== undefined && cardsIn(trial) === cardsIn(outline);
            if (cardSurvives) outline = unlinked;
            const withdrawn = cardSurvives && await withdrawLaterSectionVisual(
              section, error.capability, "shares_tap_card_numbers", error.message,
              async () => { await options.on_rejected_part?.({ label: "lesson-plan-section", section, attempt: sectionAttempts.get(section) ?? 1, error: rejectionDetails(error) }); },
            );
            if (withdrawn) {
              // The attempt that drew the picture is not a repair: the section keeps its whole repair budget.
              sectionErrors.delete(section);
              sectionAttempts.set(section, Math.max(0, (sectionAttempts.get(section) ?? 1) - 1));
              candidate = undefined;
              continue;
            }
          }
          if (error instanceof LessonPlanError && error.withdrawAtOnce && error.tapCard) {
            error = new LessonPlanError(error.code, error.path, error.message.slice(error.path.length + 2), error.tapCard);
          }
          const previousError = sectionErrors.get(section);
          if (unsupportedSectionResponse(error, previousError, input.language)) throw error;
          if ((sectionAttempts.get(section) ?? 0) >= maxAttempts) {
            // The repairs are spent on a picture's own limits: a later section is written once more without
            // that picture, outside the repair budget, so the lesson keeps its published sections. Section 1
            // is handled by acceptFirstSection, which asks for a new outline without it.
            const capability = faultingPicture(error, section);
            // Only a picture this section drew can go: when the fault's site is known it must be in this section, so a
            // fault on an earlier picture never withdraws this section's own picture of the same kind (review of #190).
            // With no known site, the recipe the fault names decides, as before. The capability still names the
            // picture when the lesson ends early (below).
            const site = faultSite(error, section);
            // A set a component card refuses never withdraws the card: the set alone is left out (below).
            const withdrawable = site ? site.section === section && site.kind !== "set" : error instanceof LessonPlanError && error.capability !== undefined;
            const withdrawn = withdrawable && capability !== undefined && await withdrawLaterSectionVisual(
              section, capability, "visual_limits_after_retries", error instanceof Error ? error.message : String(error),
              async () => { await options.on_rejected_part?.({ label: "lesson-plan-section", section, attempt: sectionAttempts.get(section) ?? 1, error: rejectionDetails(error) }); },
            );
            if (!withdrawn) {
              // A move of a picture an earlier section drew, which that picture cannot show: the section is kept
              // without it, with no extra call (review of #190), recorded as #188 records a move a card leaves out.
              const kept = leaveOutEarlierPictureMoves(error, section);
              if (kept) {
                await keepWithoutLeftOut(kept, error);
                return;
              }
              // A picture an earlier section drew cannot be taken out (35P-04 objective run, PF-03: section 2's
              // repairs were spent on section 1's trading mat): the lesson ends at its published sections instead.
              const shorter = capability !== undefined && outline ? endOutlineBefore(outline, section, fixedRequestParts.length) : undefined;
              if (!shorter) throw error;
              await options.on_rejected_part?.({ label: "lesson-plan-section", section, attempt: sectionAttempts.get(section) ?? 1, error: rejectionDetails(error) });
              outline = shorter;
              drafts.length = section - 1;
              sectionErrors.delete(section);
              // The outline's close was written for the whole lesson and may describe the removed sections: the lesson
              // is played without it (owner's call on #189). OLL still requires a close, so it keeps its focus.
              endedEarly = true;
              await options.on_program_adjustment?.({
                kind: "sections_removed", section, capability: capability as keyof typeof LESSON_PLAN_CAPABILITIES,
                reason: "visual_limits_after_retries", detail: error instanceof Error ? error.message : String(error),
                close_summary: "left_out",
              });
              return;
            }
            sectionErrors.delete(section);
            sectionAttempts.set(section, maxAttempts - 1);
            candidate = undefined;
            continue;
          }
          sectionErrors.set(section, error);
          await options.on_rejected_part?.({
            label: "lesson-plan-section",
            section,
            attempt: sectionAttempts.get(section) ?? 1,
            error: rejectionDetails(error),
          });
          candidate = undefined;
          continue;
        }
      }
      // Every path above that has no compiled section ends in continue, return or throw.
      if (!prefix) throw new Error("lesson-plan section compiled to nothing");
      // Section 1 and the card the outline's numbers were written for cannot both fit: section 1's other heavy picture
      // goes before anything is published, as a picture certain to share the card's numbers does at acceptance, and
      // section 1 is written again without it (review of #194, B2).
      const overflow = section === 1 && outline ? plannedCardOverflow(outline, candidate, prefix.lesson.lesson.variables?.length ?? 0) : undefined;
      // A card that supports the picture is unlinked from it first, so it stays as a picture of its own (as at acceptance).
      const unlinked = overflow && outline ? structuredClone(outline) : undefined;
      for (const visual of unlinked?.course_visuals ?? []) {
        const related = visual.related_visual === undefined ? undefined : unlinked!.course_visuals![visual.related_visual - 1];
        if (visual.capability === overflow!.card && related?.capability === overflow!.capability) {
          delete visual.related_visual;
          visual.relation = "primary";
        }
      }
      const cardsIn = (from: LessonPlanOutline | undefined) => (from?.course_visuals ?? []).filter((visual) => visual.capability === overflow?.card).length;
      const withdrawn = overflow && unlinked && !withdrawnFrom(1, overflow.capability)
        ? withdrawSectionVisual(withPendingSlots(unlinked), 1, overflow.capability, fixedRequestParts.length, true) : undefined;
      if (overflow && withdrawn && cardsIn(withdrawn) === cardsIn(outline)) {
        await withdrawBeforePublishing(1, overflow.capability, withdrawn, "planned_card_budget", overflow.detail);
        candidate = undefined;
        continue;
      }
      // A second card planned for a later section that would go over the 16 variables goes now, before anything is
      // published, with the fact; section 1 stays as written (review of #199).
      if (section === 1 && outline) {
        for (const over of plannedSecondCardOverflow(outline, prefix.lesson.lesson.variables?.length ?? 0)) {
          await withdrawLaterSectionVisual(over.section, over.capability, "planned_card_budget", over.detail);
        }
      }
      await recordUnfilledSlots(section);
      await reportDraftAdjustments(candidate);
      noteCompiledDrops(prefix, section);
      await options.on_playable_prefix?.({ completed_sections: section, compiled: prefix });
      return;
    }
  };

  // Section 1 normally comes from the combined response. If it was missing or
  // conflicts with the accepted outline, acceptSection regenerates only this
  // section through the ordinary exact-schema request.
  // Once per lesson, a fault only the outline can fix (values a number line cannot show) sends the
  // lesson back for a new outline, asked without that visual, instead of failing at section 1.
  // Section 1's repairs spent on a picture's own limits (the error names the recipe) do the same: a lesson
  // that wanted two trading mats to compare 263 and 236 is planned again without the mat (BT-31, check 3).
  // A card the outline gave too few lesson numbers goes the same way at once, before section 1 is written.
  // At most two restarts, so a request can lose a number line and then a mat, never more.
  let outlineRestarts = 0;
  // The lesson ended at its published sections (endOutlineBefore): its close summary is left out.
  let endedEarly = false;
  // Restarts for a picture on a tap card's numbers: after the first, the card goes instead.
  let sharedRestarts = 0;
  // Visuals whose outline numbers were asked for again once (`outline_rewrite`): a second fault takes the visual out.
  const rewrittenNumbers = new Set<string>();
  const acceptFirstSection = async (): Promise<LessonPlanGenerationResult | undefined> => {
    try {
      await acceptSection(1, bootstrappedFirstSection);
      return undefined;
    } catch (error) {
      // A question a card cannot show as stated (`LESSON_PLAN_CARD_LIMIT`): the card goes from section 1 in place, the
      // outline kept, and section 1 is written once more without it (the attempt that drew it is not a repair). Only
      // when that outline would not be valid does the outline restart below take the card out instead.
      const cardLimit = error instanceof LessonPlanError && error.code === LESSON_PLAN_CARD_LIMIT && error.capability !== undefined;
      if (cardLimit && outline && !withdrawnFrom(1, (error as LessonPlanError).capability)) {
        const withdrawn = withdrawSectionVisual(withPendingSlots(outline), 1, (error as LessonPlanError).capability!, fixedRequestParts.length, true);
        if (withdrawn) {
          await withdrawBeforePublishing(1, (error as LessonPlanError).capability!, withdrawn, "card_cannot_show_question", (error as Error).message,
            async () => { await options.on_rejected_part?.({ label: "lesson-plan-section", section: 1, attempt: sectionAttempts.get(1) ?? 1, error: rejectionDetails(error) }); });
          sectionAttempts.set(1, Math.max(0, (sectionAttempts.get(1) ?? 1) - 1));
          return acceptFirstSection();
        }
      }
      const numbersMissing = isOutlineNumbersFault(error);
      const sharesTapCard = error instanceof LessonPlanError && error.withdrawAtOnce === true;
      // A picture on a tap card's numbers goes at once: a number line takes its whole family with it (they draw the
      // same line from the same numbers). Once an outline has put another picture there already, or the picture
      // is already left out, the card goes instead, as before: the worst case is the lesson without the card,
      // never a lost lesson (review of #186).
      const dropCard = sharesTapCard && (sharedRestarts > 0 || excludedCapabilities.has((error as LessonPlanError).capability!));
      const capability = dropCard ? (error as LessonPlanError).tapCard : error instanceof LessonPlanError ? error.capability : undefined;
      // A value the outline can write again (the chart's question number declared as 0): the outline is asked once
      // more with the fact and the visual still offered, before any section repair is spent on it (review 2).
      const rewriteNumbers = numbersMissing && (error as LessonPlanError).code === OUTLINE_NUMBERS_REFUSED && capability !== undefined
        && RECIPE_HOOKS[capability as keyof typeof RECIPE_HOOKS]?.outline_rewrite === true && !rewrittenNumbers.has(capability) && outlineRestarts < 2;
      if (rewriteNumbers) rewrittenNumbers.add(capability!);
      const spentOnPicture = !rewriteNumbers && capability !== undefined && !excludedCapabilities.has(capability)
        && (numbersMissing || sharesTapCard || cardLimit || (sectionAttempts.get(1) ?? 0) >= maxAttempts);
      // A fault the outline owns that names no recipe (a number line's tick limits) is about the picture at its path:
      // restarts still exclude the whole number-line family, as before; the rewrite takes out that picture.
      const picture = capability ?? faultingPicture(error, 1);
      if (outlineRestarts >= 2 && picture !== undefined && !withdrawnFrom(1, picture) && outline
        && (isOutlineOwnedFault(error) || numbersMissing || sharesTapCard || cardLimit || (sectionAttempts.get(1) ?? 0) >= maxAttempts)) {
        // Both restarts spent and section 1 still faults on a picture (35P-04 objective run, PF-09: the mat, then the
        // chart, then the times-ten card): section 1 is written once more without it, as a later section is, so a
        // lesson is never lost to a picture. A supporting picture goes with it, as in a later section.
        const withdrawn = withdrawSectionVisual(withPendingSlots(outline), 1, picture, fixedRequestParts.length, true);
        if (!withdrawn) throw error;
        await withdrawBeforePublishing(1, picture, withdrawn,
          numbersMissing ? outlineNumbersReason(error as LessonPlanError) : sharesTapCard ? "shares_tap_card_numbers"
            : isOutlineOwnedFault(error) ? "outline_visual_fault" : cardLimit ? "card_cannot_show_question" : "visual_limits_after_retries",
          error instanceof Error ? error.message : String(error),
          async () => { await options.on_rejected_part?.({ label: "lesson-plan-section", section: 1, attempt: sectionAttempts.get(1) ?? 1, error: rejectionDetails(error) }); });
        // Exactly once more, outside the repair budget, whatever the fault (review of #189).
        sectionAttempts.set(1, maxAttempts - 1);
        return acceptFirstSection();
      }
      if (!(isOutlineOwnedFault(error) || spentOnPicture || rewriteNumbers) || outlineRestarts >= 2) throw error;
      outlineRestarts += 1;
      await options.on_rejected_part?.({ label: "lesson-plan-section", section: 1, attempt: sectionAttempts.get(1) ?? 1, error: rejectionDetails(error) });
      if (spentOnPicture) {
        await options.on_program_adjustment?.({
          kind: "visual_removed", section: 1, capability: capability as keyof typeof LESSON_PLAN_CAPABILITIES,
          reason: numbersMissing ? outlineNumbersReason(error as LessonPlanError) : sharesTapCard ? "shares_tap_card_numbers" : cardLimit ? "card_cannot_show_question" : "visual_limits_after_retries", detail: error instanceof Error ? error.message : String(error),
        });
      }
      if (sharesTapCard) {
        sharedRestarts += 1;
        if (dropCard) excludedCapabilities.add(capability!);
        else if (isNumberLineCapability(capability!)) { for (const name of offered) if (isNumberLineCapability(name)) excludedCapabilities.add(name); }
        else excludedCapabilities.add(capability!);
      } else if (outline && !rewriteNumbers) excludeFaulting(outline, error);
      outlineError = error;
      outline = undefined;
      // A note on a picture the discarded outline lost (one dropped as it was accepted) is not the new outline's.
      withdrawnNotes.clear();
      bootstrappedFirstSection = undefined;
      sectionErrors.delete(1);
      sectionAttempts.delete(1);
      drafts.length = 0;
      const early = await requestOutline();
      if (early) return early;
      const replacementResult = await acceptOutline();
      if (replacementResult) return replacementResult;
      return acceptFirstSection();
    }
  };
  try {
    const early = await acceptFirstSection();
    if (early) return early;
  } catch (error) {
    const learnerResponse = unsupportedSectionResponse(error, sectionErrors.get(1), input.language);
    if (!learnerResponse) throw error;
    return {
      disposition: "unsupported",
      learner_response: learnerResponse,
      model_calls: modelCalls,
    };
  }

  // Practice targets written after the whole lesson (the request after a one-section lesson, and after a longer route B
  // lesson): each is kept only if the whole lesson still compiles with it, as the final compile will; one that does not
  // (past OLL's 16 tasks, say) goes alone, recorded, never the lesson that has already played (review of #247).
  const keepTargetsThatCompile = async (section: number, targets: LessonPlanStudentActivity[]): Promise<void> => {
    for (const target of targets) {
      const candidate = drafts.map((draft, index) => index === section - 1
        ? { ...draft!, student_activities: [...(draft!.student_activities ?? []), target] } : draft!);
      try {
        const normalized = normalizeExecutableNumberInteractions(outline, candidate);
        compileAndValidateLessonPlan(assembleGeneratedPlan(normalized.outline, normalized.drafts, options.compile), { ...options.compile, construction_rules: "explicit-v1" });
        drafts[section - 1] = candidate[section - 1]!;
      } catch (error) {
        await options.on_program_adjustment?.({ kind: "card_practice_removed", section, reason: "component_practice_left_out",
          detail: `a practice target on the lesson's course visual cards could not compile with the whole lesson; left out: ${String((error as Error)?.message ?? error).slice(0, 200)}` } as never);
      }
    }
  };

  // Practice is optional: any failure leaves the lesson as it was, and a
  // question that fails its checks is dropped rather than repaired.
  const addSingleSectionPractice = async (): Promise<void> => {
    const draft = drafts[0];
    const card = draft && practiceCard(draft);
    if (!draft || !card) return;
    const reject = (error: unknown) => options.on_rejected_part?.({
      label: "lesson-plan-section", section: 1, attempt: 1, error: rejectionDetails(error),
    });
    // A lesson of the route B protocol (Phase 2A): its component cards as the lesson leaves them, each with what the
    // learner can set its parameters to (OLL's limits), so a practice target is written knowing both.
    const componentCards = offered.some(isRouteBCapability) ? (() => {
      let compiled: CompiledLessonPlan | undefined;
      try { compiled = compilePrefix(outline, [draft], options.compile); } catch { return []; }
      return (compiled.component_cards ?? []).flatMap((each) => {
        const position = (outline.course_visuals ?? []).findIndex((visual) => isRouteBCapability(visual.capability)
          && visual.create_section === each.card.section && visual.reusable_item === each.card.item) + 1;
        return position ? [{ course_visual: position, component: ROUTE_B_NAMES[each.component as RouteBComponent] ?? each.component, now: routeBArgsNow(each.component, each.args),
          ...(Object.keys(each.learner_range ?? {}).length ? { learner_range: each.learner_range } : {}),
          ...routeBPracticeGuide(each.component, each.args),
          ...(routeBOpeningRange(each.component) ?? {}),
          // This request's typed questions can name a card's answer (owner 2026-12-15, A): each answer with that value.
          ...(routeBAnswers(each.component).length ? { answers: routeBAnswers(each.component, position) } : {}) }] : [];
      });
    })() : [];
    // The learner said no practice (`practice_requested: false`, stated by the outline): no typed questions are asked
    // for, and with no card to practise on there is no request at all; the lesson ends as written, with or without a
    // thinking question. Unstated (not offered, or not written) is not a no: the request is made as before.
    const typed = practiceRequested !== false;
    if (!typed && !componentCards.length) {
      await options.on_program_adjustment?.({ kind: "practice_not_requested", section: 1, reason: "practice_not_asked",
        detail: "the learner did not ask for practice and the lesson has no component card: no practice request" });
      return;
    }
    // Thinking questions the lesson keeps, read from the section as lowered: the typed questions do not ask the same.
    const kept = typed ? (draft.student_activities ?? []).flatMap((activity) => activity.kind === "reflection" ? [activity.prompt] : []) : [];
    let items: unknown[];
    let componentItems: unknown;
    const routingRemovals: LoweringRemoval[] = [];
    try {
      const raw = await model({
        label: "lesson-plan-section",
        part: "practice",
        section: 1,
        attempt: 1,
        turn_id: input.turn_id,
        // No practice asked for: only the cards' own practice (the request a longer lesson's cards get), no typed questions.
        system_prompt: withContextRules(withKeptThinkingQuestion(componentCards.length ? withAnswerLine(withNumberText(typed ? ROUTE_B_PRACTICE_SYSTEM_PROMPT : ROUTE_B_CARD_PRACTICE_SYSTEM_PROMPT, numberWordsOf(outline, componentCards.map((each) => each.course_visual)), timeTextOf(outline, componentCards.map((each) => each.course_visual))), offersAnswers(capabilitiesAt(outline, componentCards.map((each) => each.course_visual))), typed) : PRACTICE_SYSTEM_PROMPT, kept.length > 0), laterSectionContext),
        prompt: JSON.stringify({
          course_context: compactModelContext(laterSectionContext),
          lesson: { title: outline.title, goals: outline.goals, taught: taughtContent(draft), ...(kept.length ? { thinking_questions: kept } : {}) },
          ...(componentCards.length ? { component_cards: componentCards } : {}),
        }),
        response_schema: buildLessonPlanPracticeJsonSchema(componentCards.map((each) => each.course_visual), typed, targetTermsOf(outline, componentCards.map((each) => each.course_visual)), numberTextOf(outline, componentCards.map((each) => each.course_visual)), capabilitiesAt(outline, componentCards.map((each) => each.course_visual))),
      });
      modelCalls += 1;
      const parsed = pruneModelNulls(parseModelJson(raw, "lessonPlanPractice")) as Record<string, unknown> | undefined;
      items = typed && Array.isArray(parsed?.answer_activities) ? parsed.answer_activities.slice(0, 2) : [];
      if (componentCards.length) {
        // A typed question naming a card's held-back answer (owner 2026-12-15, A) is that card's ask: read before any
        // check of a typed question, its numbers read with the card's practice, after it.
        const visuals = outline?.course_visuals ?? [];
        const routed = routeCardAnswers(items, visuals, "$lessonPlanPractice.answer_activities", routingRemovals,
          cardAnswerValues(visuals, componentCards.map((each) => each.course_visual)));
        items = routed.generic.map(({ value }) => value);
        const drops: ModelNumberDrop[] = [];
        // A fault in the targets loses only them: the questions stay.
        try {
          // A malformed list is read as before (its fault rejected); the routed questions join a list, after it.
          const practice = parsed?.[ROUTE_B_PRACTICE];
          const written = Array.isArray(practice) ? [...practice, ...routed.onCard] : practice === undefined ? routed.onCard : practice;
          const coerced = coerceLessonPlanPracticeModelNumbers({ [ROUTE_B_PRACTICE]: written, ...(typed ? { answer_activities: [] } : {}) }, componentCards.map((each) => each.course_visual), drops, typed, targetTermsOf(outline, componentCards.map((each) => each.course_visual)), numberTextOf(outline, componentCards.map((each) => each.course_visual)), capabilitiesAt(outline, componentCards.map((each) => each.course_visual))) as Record<string, unknown>;
          componentItems = coerced[ROUTE_B_PRACTICE];
        } catch (error) { await reject(error); }
        for (const { path, detail } of drops) await options.on_program_adjustment?.({ kind: "model_number_removed", section: 1, reason: "number_out_of_range", detail: `${path}: ${detail}` } as never);
      }
    } catch (error) {
      await reject(error);
      return;
    }
    // Practice targets: each left out alone, recorded, when the lowering or OLL's check at compile cannot take it.
    const removals: LoweringRemoval[] = [...routingRemovals];
    let targets: LessonPlanStudentActivity[] = [];
    targets = lowerComponentActivities(componentItems, outline.course_visuals ?? [], 1, removals, "this");
    for (const removal of removals) await options.on_program_adjustment?.({ ...removal, kind: removal.kind ?? "card_practice_removed", section: 1 } as never);
    await keepTargetsThatCompile(1, targets);
    for (const item of items) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const activity = lowerAnswerActivity(item as Record<string, unknown>, card) as unknown as LessonPlanStudentActivity;
      // As in a section's own questions (dropUncheckedAnswerActivities): a prompt that writes its answer is left out.
      const leak = answerLeak(activity);
      if (leak) {
        await options.on_program_adjustment?.({ kind: "answer_activity_removed", section: 1, ...leak });
        continue;
      }
      const candidate = { ...draft, student_activities: [...(drafts[0]!.student_activities ?? []), activity] };
      try {
        compilePrefix(outline, [candidate], options.compile);
        drafts[0] = candidate;
      } catch (error) {
        await reject(error);
      }
    }
  };
  if (outline.sections.length === 1) await addSingleSectionPractice();

  // Later sections keep the existing proven progressive path and are
  // published one by one while section 1 can already play.
  for (let section = 2; section <= outline.sections.length; section += 1) {
    try {
      await acceptSection(section);
    } catch (error) {
      const learnerResponse = unsupportedSectionResponse(error, sectionErrors.get(section), input.language);
      if (!learnerResponse) throw error;
      return {
        disposition: "unsupported",
        learner_response: learnerResponse,
        model_calls: modelCalls,
      };
    }
  }
  // A route B lesson of several sections (owner, 2026-12-07, A(a)): a component card no section's request offered practice
  // on (drawn in the section that last uses it) gets one practice-only request once every section is written and the
  // last one is published, so the first playable part is not delayed. Its tasks join the lesson, as practice opens after
  // it; no step changes. A practice is optional: any failure leaves the lesson as it was.
  const addAfterLessonCardPractice = async (): Promise<void> => {
    if (outline.sections.length < 2 || !offered.some(isRouteBCapability)) return;
    const unoffered = (outline.course_visuals ?? []).flatMap((visual, index) => isRouteBCapability(visual.capability)
      && !visual.use_sections.some((used) => used > visual.create_section) ? [index + 1] : []);
    if (!unoffered.length) return;
    const last = outline.sections.length;
    const reject = (error: unknown) => options.on_rejected_part?.({
      label: "lesson-plan-section", section: last, attempt: 1, error: rejectionDetails(error),
    });
    let compiledLesson: CompiledLessonPlan | undefined;
    try { compiledLesson = compilePrefix(outline, drafts, options.compile); } catch { return; }
    const componentCards = (compiledLesson.component_cards ?? []).flatMap((each) => {
      const position = (outline.course_visuals ?? []).findIndex((visual) => isRouteBCapability(visual.capability)
        && visual.create_section === each.card.section && visual.reusable_item === each.card.item) + 1;
      return unoffered.includes(position) ? [{ course_visual: position, component: ROUTE_B_NAMES[each.component as RouteBComponent] ?? each.component, now: routeBArgsNow(each.component, each.args),
        ...(Object.keys(each.learner_range ?? {}).length ? { learner_range: each.learner_range } : {}),
        ...routeBPracticeGuide(each.component, each.args),
        ...(routeBOpeningRange(each.component) ?? {}),
          ...(routeBAnswers(each.component).length ? { answers: routeBAnswers(each.component) } : {}) }] : [];
    });
    if (!componentCards.length) return;
    const positions = componentCards.map((each) => each.course_visual);
    let componentItems: unknown;
    try {
      const raw = await model({
        label: "lesson-plan-section",
        part: "practice",
        section: last,
        attempt: 1,
        turn_id: input.turn_id,
        system_prompt: withContextRules(withAnswerLine(withNumberText(ROUTE_B_CARD_PRACTICE_SYSTEM_PROMPT, numberWordsOf(outline, positions), timeTextOf(outline, positions)), offersAnswers(capabilitiesAt(outline, positions))), laterSectionContext),
        prompt: JSON.stringify({
          course_context: compactModelContext(laterSectionContext),
          lesson: { title: outline.title, goals: outline.goals, taught: drafts.flatMap((draft) => taughtContent(draft)) },
          component_cards: componentCards,
        }),
        response_schema: buildLessonPlanPracticeJsonSchema(positions, false, targetTermsOf(outline, positions), numberTextOf(outline, positions), capabilitiesAt(outline, positions)),
      });
      modelCalls += 1;
      const parsed = pruneModelNulls(parseModelJson(raw, "lessonPlanPractice")) as Record<string, unknown> | undefined;
      const drops: ModelNumberDrop[] = [];
      const coerced = coerceLessonPlanPracticeModelNumbers({ [ROUTE_B_PRACTICE]: parsed?.[ROUTE_B_PRACTICE] ?? [] }, positions, drops, false, targetTermsOf(outline, positions), numberTextOf(outline, positions), capabilitiesAt(outline, positions)) as Record<string, unknown>;
      componentItems = coerced[ROUTE_B_PRACTICE];
      for (const { path, detail } of drops) await options.on_program_adjustment?.({ kind: "model_number_removed", section: last, reason: "number_out_of_range", detail: `${path}: ${detail}` } as never);
    } catch (error) {
      await reject(error);
      return;
    }
    const removals: LoweringRemoval[] = [];
    const targets = lowerComponentActivities(componentItems, outline.course_visuals ?? [], last, removals, positions);
    for (const removal of removals) await options.on_program_adjustment?.({ ...removal, kind: removal.kind ?? "card_practice_removed", section: last } as never);
    await keepTargetsThatCompile(last, targets);
  };
  await addAfterLessonCardPractice();

  let compiled: CompiledLessonPlan | undefined;
  let compiledOutline: LessonPlanOutline | undefined;
  let compiledDrafts: LessonPlanSectionDraft[] | undefined;
  let programAdjustments: ReturnType<typeof sanitizeNonessentialVisuals>["adjustments"] = [];
  let finalError: unknown;
  for (let attempt = 1; attempt <= outline.sections.length * maxAttempts; attempt += 1) {
    try {
      const normalized = normalizeExecutableNumberInteractions(outline, drafts);
      const plan = assembleGeneratedPlan(normalized.outline, normalized.drafts, options.compile);
      compiled = compileAndValidateLessonPlan(plan, { ...options.compile, construction_rules: "explicit-v1" });
      compiledOutline = normalized.outline;
      compiledDrafts = normalized.drafts;
      programAdjustments = normalized.adjustments;
      break;
    } catch (error) {
      finalError = error;
      let dropped = false;
      for (const [index, draft] of drafts.entries()) if (draft && await dropTasksOllRefused(error, draft, index + 1)) dropped = true;
      if (dropped) continue;
      const section = sectionIndexFromError(error, outline.sections.length);
      if (!section || (sectionAttempts.get(section) ?? 0) >= maxAttempts) throw error;
      sectionErrors.set(section, error);
      await options.on_rejected_part?.({
        label: "lesson-plan-section",
        section,
        attempt: sectionAttempts.get(section) ?? 1,
        error: rejectionDetails(error),
      });
      drafts[section - 1] = await generateSection(section);
    }
  }
  if (!compiled) throw finalError;
  // OLL's close summary is a plain string the schema lets be empty (the close event reads it as "" when absent).
  if (endedEarly) compiled.lesson.close.summary = "";
  for (const draft of drafts) await reportDraftAdjustments(draft);
  for (const adjustment of programAdjustments) {
    await options.on_program_adjustment?.(adjustment);
  }
  for (const adjustment of compiled.view_adjustments) {
    // A mark, link or continued line's highlight left out (OLL 0046), or its label: its own kind.
    const mathAnnotation = /^(mark_|continues_)/u.test(adjustment.reason);
    // A set OLL put back to another value than the one written, or one after which the card draws as before (Phase 3
    // fidelity fix 3), or an opening step written at create that OLL opens at another value: each its own kind.
    const setKind = ({ set_left_out: "component_set_left_out", set_reordered: "component_set_reordered", set_settled: "component_set_settled", set_no_change: "component_set_no_change", opening_settled: "component_opening_settled" } as const)[adjustment.reason as "set_left_out"];
    await options.on_program_adjustment?.({ kind: mathAnnotation ? "math_annotation_left_out" : setKind ?? "plot_view_adjusted", ...adjustment });
  }
  for (const adjustment of compiled.program_adjustments) {
    await options.on_program_adjustment?.(adjustment);
  }
  return {
    ...compiled,
    outline: compiledOutline ?? outline,
    drafts: (compiledDrafts ?? drafts).map((draft) => structuredClone(draft)),
    model_calls: modelCalls,
    ...(stableCameraObservation ? { camera_observation: stableCameraObservation } : {}),
  };
}
