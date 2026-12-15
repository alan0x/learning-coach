// The math plugin's teaching guards: narrow checks that narration agrees with
// what a function plot or a rearrangement actually shows.
import { LessonPlanError, type LessonPlan, type LessonPlanMathToken, type LessonPlanVisualContent, type LessonPlanReference } from "../lesson-plan.js";

import { plotSampleNumbers } from "./plot-bindings.js";

/** Program-only facts. Never serialized into model catalogs or response schemas. */
export const TEACHING_CONTRACTS = {
  circle_area_rearrangement: {concept:"circle_area", relation:"pi*r^2", preserves:"sector_area", finite_shape:"curved_edges"},
  geometric_rearrangement: {constructions:["right_triangle_square","square_area_identity","triangle_to_rectangle"], excludes:["circle_area_proof"]},
  function_plot: {static_sample_limit:2, input:"slider", feedback:"secant", singularity:"undefined"},
} as const;

import { REARRANGEMENT_FACTS, type RearrangementConstruction } from "../rearrangement.js";
export { REARRANGEMENT_FACTS } from "../rearrangement.js";

// Conservative polynomial-degree check over the already validated postfix tokens.
function affineTokens(tokens: LessonPlanMathToken[]): boolean {
  const stack: number[] = [];
  for (const token of tokens) {
    if (token.kind === "input") stack.push(1);
    else if (["literal", "constant", "number"].includes(token.kind)) stack.push(0);
    else if (token.kind === "negate") continue;
    else if (token.kind === "operator") {
      const b = stack.pop(), a = stack.pop();
      if (a === undefined || b === undefined) return false;
      if (token.operator === "add" || token.operator === "subtract") stack.push(Math.max(a,b));
      else if (token.operator === "multiply") stack.push(a+b);
      else if (token.operator === "divide" && b === 0) stack.push(a);
      else return false;
    } else return false;
  }
  return stack.length === 1 && stack[0] <= 1;
}

export function fixedLineSamples(visual: LessonPlanVisualContent): boolean {
  const tokens = visual.parameters?.expression_tokens;
  return visual.capability === "function_plot" && plotSampleNumbers(visual.parameters).length === 2
    && Array.isArray(tokens)
    && !(tokens as LessonPlanMathToken[]).some(t => t.kind === "number")
    && affineTokens(tokens as LessonPlanMathToken[]);
}

/** Normalize only an input mechanism whose binding is known, never a math claim. */
export function normalizePlotInputInstructions(plan: LessonPlan): void {
  const visuals = plan.sections.flatMap(s => s.moments.flatMap(m => m.actions))
    .filter(a => a.action === "create" && a.kind === "visual")
    .map(a => (a as {content:LessonPlanVisualContent}).content);
  if (visuals.length !== 1 || visuals[0].capability !== "function_plot" || plotSampleNumbers(visuals[0].parameters).length !== 2) return;
  const tokens = visuals[0].parameters?.expression_tokens;
  if (Array.isArray(tokens) && (tokens as LessonPlanMathToken[]).some(t => t.kind === "number")) return;
  const samplesFixedLine = fixedLineSamples(visuals[0]);
  // The program's own words say what changes (a point's x-coordinate), never the control or how to work it (owner,
  // 2026-11-28: the program does not name a control either; the plot's own fixed text says how its sliders are used).
  for (const section of plan.sections) for (const moment of section.moments) {
    moment.narration = moment.narration
      .replace(/(?:directly\s+)?drag(ging)?\s+(?:the\s+)?point\s+([AB])\b/gi,
        (match: string, ing: string | undefined, label: string) => `${/^[A-Z]/u.test(match) ? "C" : "c"}hang${ing ? "ing" : "e"} the x-coordinate of point ${label}`)
      .replace(/(?:移动|调整|拖动|拖拽)点\s*([AB])\s*(?:或|和|、)\s*(?:点\s*)?([AB])(?:的)?(?:位置|横坐标)/g,
        (_match, first:string, second:string) => `改变点 ${first} 或点 ${second} 的横坐标`)
      .replace(/(?:直接)?拖(?:动|拽)(?:图上|图中|曲线上)?(?:的)?点\s*([AB])/g,
        (_match, label:string) => `改变点 ${label} 的横坐标`);
    if (samplesFixedLine) {
      moment.narration = moment.narration
        .replace(/[^。！？!?；;]*斜率如何保持不变或发生变化[^。！？!?；;]*/g,
          "观察 Δx 与 Δy 如何同比例变化，并验证斜率保持不变")
        .replace(/[^。！？!?；;]*(?:纵向|高度|纵坐标).{0,12}(?:变大|改变|变化).{0,12}(?:横向|横坐标).{0,12}不变[^。！？!?；;]*/g,
          "改变点 A 或点 B 的横坐标，观察 Δx 与 Δy 同比例变化，斜率保持不变")
        .replace(/[^。！？!?；;]*(?:看看|观察).{0,36}(?:斜率|倾斜程度).{0,32}(?:变化|改变)[^。！？!?；;]*/g,
          "改变点 A 或点 B 的横坐标，观察 Δx 与 Δy 同比例变化，斜率保持不变")
        .replace(/[^。！？!?；;]*(?:调整|移动|拖动|拖拽).{0,36}点.{0,36}(?:观察|看看).{0,36}(?:斜率|倾斜程度)[^。！？!?；;]*/g,
          "改变点 A 或点 B 的横坐标，观察 Δx 与 Δy 同比例变化，斜率保持不变");
    }
  }
  if (samplesFixedLine) for (const section of plan.sections) {
    for (const activity of section.student_activities ?? []) {
      if (activity.kind !== "number_target") continue;
      activity.prompt = activity.prompt
        .replace(/观察.{0,24}斜率.{0,12}(?:变化|改变)/g,"观察 Δx 与 Δy 同比例变化，并验证斜率保持不变")
        .replace(/改变.{0,16}(?:倾斜程度|斜率)/g,"验证固定直线的斜率保持不变");
      activity.hints = activity.hints.map((hint) => (
        /变陡|变平缓|(?:倾斜程度|倾斜状态|陡峭程度|比值).{0,16}(?:改变|变化)|(?:改变|变化).{0,16}(?:倾斜程度|斜率|陡峭程度|比值)/.test(hint)
          ? "观察 Δx 与 Δy 的比值是否保持不变"
          : hint
      ));
      if (activity.success_message
        && !/不变|保持/.test(activity.success_message)
        && /(?:改变|变化|更新|影响).{0,20}(?:倾斜程度|斜率|陡峭程度|比值)|(?:倾斜程度|斜率|陡峭程度|比值).{0,20}(?:改变|变化|更新|影响)|如何随.{0,20}变化/.test(activity.success_message)) {
        activity.success_message = "完成！移动取样点后，Δx 与 Δy 同比例变化，固定直线的斜率保持不变。";
      }
    }
  }
}

/** Match actual teaching references, never a course-title keyword. */
function validateRearrangementClaims(plan: LessonPlan): void {
  const local = new Map<string, LessonPlanVisualContent>();
  const reusable = new Map<string, LessonPlanVisualContent>();
  const byNumber = new Map<number, Set<LessonPlanVisualContent>>();
  const relatedLocal = new Map<string, Set<LessonPlanVisualContent>>();
  const relatedReusable = new Map<string, Set<LessonPlanVisualContent>>();
  const lookup = (reference: LessonPlanReference, section: number) => {
    if (reference.source === "reusable") {
      const key = `${reference.section}:${reference.item}`, visual = reusable.get(key);
      return visual ? [visual] : [...(relatedReusable.get(key) ?? [])];
    }
    if (reference.source === "local_board_item") {
      const key = `${section}:${reference.moment}:${reference.item}`, visual = local.get(key);
      return visual ? [visual] : [...(relatedLocal.get(key) ?? [])];
    }
    return [];
  };
  const check = (text: string, visuals: Set<LessonPlanVisualContent>, path: string): void => {
    // A comparison may discuss either construction; do not infer which one from prose.
    if (visuals.size !== 1) return;
    const visual = [...visuals][0];
    if (visual.capability !== "geometric_rearrangement") return;
    const construction = (visual.parameters?.construction ?? "right_triangle_square") as RearrangementConstruction;
    const facts = REARRANGEMENT_FACTS[construction];
    if (!facts) return; // Parameter validation reports unknown constructions.
    const claims = text.replace(/\\(?:text|mathrm|operatorname)\{([^{}]+)\}/gu, "$1")
      .split(/[。！？!?；;\n]/u).filter(claim =>
      !/不是|并非|不等于|没有|不能|假设|想象|另一种|另一张|其他构造|如果|not |isn't|imagine|another /iu.test(claim));
    const wrongPieces = construction === "square_area_identity" && claims.some(claim =>
      /(?:这(?:个|张|些|幅)|图中|图里|内部|里面|画面|包含).{0,20}(?:四|4)\s*(?:个|块|片)?(?:完全相同的|全等的|全等|完全相同|一样的)?(?:直角)?三角形/u.test(claim));
    const wrongFrame = construction === "right_triangle_square" && claims.some(claim =>
      /(?:外框|外侧正方形|这个大正方形|大正方形)(?:的)?边长.{0,8}(?:是|为|等于|就是).{0,4}(?:斜边\s*)?c(?![a-z])/iu.test(claim)
      || /(?:中间|中央|中心).{0,8}(?:正方形|留白).{0,8}(?:边长|面积).{0,8}(?:b\s*[-−]\s*a|a\s*[-−]\s*b)/iu.test(claim)
      || /(?:S_?\{?(?:大正方形|外框)\}?|S[（(](?:大正方形|外框)[）)])\s*=\s*c(?:²|\^\{?2\}?)/u.test(claim));
    const wrongControl = claims.some(claim =>
      /(?:拖动|拖拽|调整|滑动).{0,12}(?:滑块|滑杆|进度).{0,16}(?:改变|调整).{0,8}(?:边长|三边|斜边|直角边)/u.test(claim));
    const wrongFinal = construction === "right_triangle_square" && claims.some(claim =>
      /(?:拼成|拼合成|填满).{0,8}斜边正方形/u.test(claim));
    if (wrongPieces || wrongFrame || wrongControl || wrongFinal) {
      throw new LessonPlanError("LESSON_PLAN_TEACHING_MISMATCH", path,
        `${construction}: ${facts.pieces}; ${facts.container}; start: ${facts.initial}; end: ${facts.final}; ${facts.proof}. The control moves pieces only, not side lengths. Correct this section without replacing the established visual.`);
    }
  };
  for (const [si, section] of plan.sections.entries()) {
    for (const [mi, moment] of section.moments.entries()) {
      const selected = new Set<LessonPlanVisualContent>();
      let item = 0;
      for (const action of moment.actions) {
        if (action.action !== "create") continue;
        item += 1;
        if (action.kind !== "visual") continue;
        const visual = action.content as LessonPlanVisualContent;
        local.set(`${si + 1}:${mi + 1}:${item}`, visual);
        if (action.reusable_item) reusable.set(`${si + 1}:${action.reusable_item}`, visual);
        selected.add(visual);
        for (const number of visual.numbers ?? []) {
          const bound = byNumber.get(number) ?? new Set();
          bound.add(visual); byNumber.set(number, bound);
        }
      }
      for (const action of moment.actions) {
        const refs = action.action === "focus" ? action.references
          : action.action === "point_at" || action.action === "emphasize" || action.action === "revise" ? [action.reference] : [];
        for (const ref of refs) for (const visual of lookup(ref, si + 1)) selected.add(visual);
        if (action.action === "animate") for (const visual of byNumber.get(action.number) ?? []) selected.add(visual);
      }
      const path = `$lessonPlan.sections[${si}].moments[${mi}]`;
      check(moment.narration ?? "", selected, path);
      let boardItem = 0;
      for (const [ai, action] of moment.actions.entries()) {
        if (action.action === "create") {
          boardItem += 1;
          if (action.kind !== "visual") {
            relatedLocal.set(`${si + 1}:${mi + 1}:${boardItem}`, new Set(selected));
            if (action.reusable_item) relatedReusable.set(`${si + 1}:${action.reusable_item}`, new Set(selected));
          }
        }
        if ((action.action !== "create" && action.action !== "revise") || action.kind === "visual") continue;
        // Include board math and notes only in the moment teaching this visual.
        const content = action.content as { latex?: string; text?: string; title?: string; items?: string[] };
        check([content.latex, content.text, content.title, ...(content.items ?? [])].filter(Boolean).join("\n"),
          selected, `${path}.actions[${ai}]`);
      }
    }
    for (const [ai, activity] of (section.student_activities ?? []).entries()) {
      const selected = new Set<LessonPlanVisualContent>();
      if (activity.kind === "number_target") {
        for (const control of activity.number_controls) for (const visual of byNumber.get(control.number) ?? []) selected.add(visual);
      } else if (activity.kind === "card_practice" || activity.kind === "component_target" || activity.kind === "component_answer") {
        const visual = reusable.get(`${activity.card.section}:${activity.card.item}`);
        if (visual) selected.add(visual);
      } else {
        for (const visual of lookup(activity.reference, si + 1)) selected.add(visual);
      }
      check(activity.kind === "reflection" ? `${activity.prompt}\n${activity.answer}`
        : [activity.prompt, ...(activity.hints ?? []), activity.success_message].filter(Boolean).join("\n"),
        selected, `$lessonPlan.sections[${si}].student_activities[${ai}]`);
    }
  }
}

/** Narrow guards for known severe failures, not a claim to parse all prose. */
export function validateTeachingClaims(plan: LessonPlan): void {
  validateRearrangementClaims(plan);
  const plots = plan.sections.flatMap(section => section.moments.flatMap(moment => moment.actions))
    .filter(action => action.action === "create" && action.kind === "visual")
    .map(action => (action as {content:LessonPlanVisualContent}).content)
    .filter(visual => visual.capability === "function_plot");
  const hasCircleArea = plan.sections.some(section => section.moments.some(moment => moment.actions.some(action =>
    action.action === "create" && action.kind === "visual" && (action.content as LessonPlanVisualContent).capability === "circle_area_rearrangement")));
  const onlyFixedLineSamples = plots.length === 1 && fixedLineSamples(plots[0]);
  for (const [si,section] of plan.sections.entries()) {
    for (const [mi, moment] of section.moments.entries()) {
      const text = moment.narration ?? "";
      const claims = text.split(/[。！？!?；;]/);
      // Match the same bounded severe claims in English; formulas and all
      // numerical/construction checks remain language-independent.
      const englishClaims = text.split(/(?<=[.!?;])\s+/u).filter(claim =>
        !/\?\s*$/.test(claim) && !/\b(?:not|never|cannot|can't|doesn't|isn't|don't|whether|if)\b/i.test(claim));
      if (hasCircleArea && englishClaims.some(claim =>
        /\b(?:base|height)\b.{0,25}\b(?:exactly|equals?|is)\b.{0,15}(?:πr|pi\s*\*?\s*r|radius|\br\b)/i.test(claim))
        && !/\b(?:approach|tend|limit|infinite|finer|approx|curved)\w*\b/i.test(section.moments.slice(0,mi+1).map(moment=>moment.narration).join(" "))) {
        throw new LessonPlanError("LESSON_PLAN_TEACHING_MISMATCH",`$plan.sections[${si}].moments[${mi}]`,"finite sectors have curved edges; base tends to pi*r and height tends to r as subdivisions increase");
      }
      if (onlyFixedLineSamples && englishClaims.some(claim =>
        /\b(?:slope|steepness)\b.{0,20}\b(?:changes?|changing|varies|varying)\b/i.test(claim)
        && !/\b(?:unchanged|constant|fixed|invariant|remains?|stays?)\b/i.test(claim))) {
        throw new LessonPlanError("LESSON_PLAN_TEACHING_MISMATCH",`$plan.sections[${si}].moments[${mi}]`,"moving two samples on a fixed straight line preserves its slope; use a nonlinear curve for changing secant slope");
      }
      if (plots.length && englishClaims.some(claim=>/\b(?:larger|greater|increas\w*)\s+(?:signed\s+)?(?:slope|k)\b.{0,45}\bsteeper\b/i.test(claim))
        && !/\b(?:absolute|positive|magnitude)\b|k\s*>\s*0/i.test(text)) {
        throw new LessonPlanError("LESSON_PLAN_TEACHING_MISMATCH",`$plan.sections[${si}].moments[${mi}]`,"steepness depends on absolute slope; larger signed k is not always steeper");
      }
      if (hasCircleArea && /(?:高|底边|底边长|底)(?:度|长度)?(?:正好|恰好|精确|就是|等于|为|是){1,3}.{0,8}(?:半径|πr|r)/.test(text)
        && !/趋近|趋于|极限|无限|越来越|近似|接近/.test(section.moments.slice(0,mi+1).map(m => m.narration).join(" "))) {
        throw new LessonPlanError("LESSON_PLAN_TEACHING_MISMATCH",`$plan.sections[${si}].moments[${mi}]`,"finite sectors have curved edges; base tends to pi*r and height tends to r as subdivisions increase");
      }
      // Narration normalizePlotInputInstructions rewrote ("改变点 A 的横坐标") passes, as it did when the rewrite named
      // the slider: a drag form the rewrite leaves beside it ("再拖动一下 B 点") costs no repair round. The words to the
      // model state the fact and name no control (owner, 2026-11-28).
      if (plots.length && /拖(?:动|拽)(?:图上|图中|曲线上|一下|这个|那个|两个|两|的|\s)*(?:点\s*[ABＰP]|[ABＰP]\s*点|两个点|两点)/.test(text)
        && !/滑块|滑杆|改变点 [AB](?: 或点 [AB])? 的横坐标/.test(text)) {
        throw new LessonPlanError("LESSON_PLAN_INTERACTION_MISMATCH",`$plan.sections[${si}].moments[${mi}]`,"a plot point cannot be dragged; a point moves only when the lesson number that is its x-coordinate changes");
      }
      if (onlyFixedLineSamples && claims.some(claim =>
        /(?:斜率|倾斜角度|倾斜程度|倾斜方向|陡峭程度)(?:的数值)?(?:就|也|会|将|随之|随点移动|发生|而|从而|不断|逐渐|产生|有所|明显|直接|可以|能够|能|\s|[，,]){0,8}(?:改变|变化)(?!量|率)|(?:改变|变化)(?:了|着|其|它的|直线的|连线的|割线的|两点连线的|\s){0,5}(?:斜率|倾斜角度|倾斜程度|陡峭程度)/.test(claim)
        && !/不变|不会|不改变|保持|无论|有没有|是否|会不会/.test(claim))) {
        throw new LessonPlanError("LESSON_PLAN_TEACHING_MISMATCH",`$plan.sections[${si}].moments[${mi}]`,"moving two samples on a fixed straight line preserves its slope; use a nonlinear curve for changing secant slope");
      }
      // Only a stated claim counts: repeating the learner's question ("k 越大就越陡吗？")
      // or rejecting it ("不一定越陡") is the start of the correct explanation.
      const steepnessClaim = (text.match(/[^。！？!?；;]+[。！？!?；;]?/g) ?? []).some(sentence =>
        /(?:斜率|k).{0,10}越大.{0,12}越陡/.test(sentence)
        && !/[？?]\s*$/.test(sentence) && !/吗|是否|不一定|未必|并不|并非|不是|不总是|不能说/.test(sentence));
      if (steepnessClaim && !/绝对值|正数|为正|大于.?0|k\s*>\s*0/.test(text)) {
        throw new LessonPlanError("LESSON_PLAN_TEACHING_MISMATCH",`$plan.sections[${si}].moments[${mi}]`,"steepness depends on absolute slope; larger signed k is not always steeper");
      }
    }
    for (const [mi,moment] of section.moments.entries()) {
      const visuals=moment.actions.filter(a=>a.action==="create" && a.kind==="visual");
      for (const action of visuals) {
        if (action.action!=="create" || action.kind!=="visual") continue;
        const visual=action.content as {capability:string;parameters?:Record<string,unknown>;numbers?:number[]};
        const text=[section.purpose,moment.narration,visual.parameters?.title].join(" ");
        const path=`$plan.sections[${si}].moments[${mi}]`;
        if (visual.capability==="geometric_rearrangement" && /圆(?:的)?面积|circle.{0,12}area|area.{0,12}circle/i.test(text)
          && /证明|推导|拼|重排|prove|derive/i.test(text)) {
          throw new LessonPlanError("LESSON_PLAN_TEACHING_MISMATCH",path,"circle area requires circle_area_rearrangement; polygon recipes cannot prove pi*r^2");
        }
        if (visual.capability!=="function_plot") continue;
        const tokens=visual.parameters?.expression_tokens;
        const dynamic=Array.isArray(tokens)&&tokens.some(t=>t?.kind==="number");
        const count = plotSampleNumbers(visual.parameters).length;
        if (!dynamic && /整条.{0,8}(移动|平移)|(?:平移|移动)整条|translate.{0,12}(curve|parabola)/i.test(text)) {
          throw new LessonPlanError("LESSON_PLAN_INTERACTION_MISMATCH",path,"moving the whole curve requires formula number references; static sample inputs only move points");
        }
        if (/两个点|两点|two points/i.test(text) && /分别.{0,8}(移动|调整|拖)|移动.{0,6}(两个点|两点)|独立.{0,8}(点|控制)|move.{0,12}(both|two)/i.test(text) && count!==2) {
          throw new LessonPlanError("LESSON_PLAN_INTERACTION_MISMATCH",path,`two independently moving points require a formula without n1/n2 and parameters.points [{slider: \"n1\"}, {slider: \"n2\"}]; received ${count} sample inputs, dynamic=${dynamic}`);
        }
        if (/拖(?:动|拽).{0,10}(图上|图中|曲线上).{0,8}点/.test(text)) {
          throw new LessonPlanError("LESSON_PLAN_INTERACTION_MISMATCH",path,"a plot point cannot be dragged; a point moves only when the lesson number that is its x-coordinate changes");
        }
      }
    }
  }
}
