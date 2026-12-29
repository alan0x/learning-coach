import { compileText, setLessonTextLanguage } from "./lesson-text.js";
import { settleBoardMath, settleInlineMath, type MathAdjustment } from "./math-check.js";
import { CompiledVisualRegistry, type CompiledVisual } from "./compiled-visual-reuse.js";
import { callComponent, checkComponentTarget, componentAnswerStart, componentPracticeStart, componentSignature, planLessonSet, type ComponentCardState, type JsonObject, type PracticeOpening, type PracticeStep } from "octos-lesson-language";
import { ROUTE_B_NAMES, ROUTE_B_SET_FIRST, ROUTE_B_VALUE_FIELDS, isRouteBCapability, routeBWrittenAt, routeBWrittenValue, routeBTargetTerm, routeBImpliedTargetTerm, setFirstOrder, routeBAnswerFacts, routeBAnswerSwitches, routeBCardFacts, routeBDefinition, routeBLearnerRange, routeBLiveSets, routeBParameterType, ROUTE_B_OPENING_STEP, type RouteBComponent } from "./plugins/route-b.js";
import { applyLessonOpeningPolicy, type LessonOpeningPolicy, compileMathExpression, GEOMETRY_PART_FIELDS, normalizeAuthoringLesson, reduceCanonicalEvents, validateAuthoringLesson, validateAuthoringSchema, type AuthoringAction, type AuthoringLesson, type ResourceContext } from "octos-lesson-language";
import { LESSON_PLAN_CAPABILITY_REGISTRY, LESSON_PLAN_CARD_LIMIT, LessonPlanError, writtenFractionValues, cardPracticeFields, countRange, isNumberLineCapability, recipeCardMoves, recipeDeclares, LESSON_PLAN_CAPABILITY_NUMBER_LIMITS, numericAnswerTolerance, roundingPlaces, roundingTolerance, resolveLessonPlan, type LessonPlan, type LessonPlanBoardContent, type LessonPlanBoardKind, type LessonPlanHostReference, type LessonPlanVisualContent, type ResolveLessonPlanOptions, type ResolvedLessonPlan, type ResolvedLessonPlanReference } from "./lesson-plan.js";
import { fail, pad, variableAlias, parameters, optionalNumber, assertRange, safeFunctionExpression, mathExpressionToOll, place, includeWrittenCardsInFocus, namedNumbers, actionWhen } from "./recipe-kit.js";
import { PLUGIN_COMPILERS, VISUAL_COMPILERS } from "./plugins/compilers.js";
import { INSTALLED_PLUGINS, RECIPE_PLUGIN } from "./plugins/index.js";
import { PLUGIN_HOOKS, RECIPE_HOOKS } from "./plugins/hooks.js";
import { praiseArithmetic } from "./praise-arithmetic.js";
import { compileMathAnnotations } from "./math-annotations.js";
export { PLUGIN_COMPILERS };

export { includeWrittenCardsInFocus, mathExpressionToOll } from "./recipe-kit.js";

export interface CompileLessonPlanOptions extends ResolveLessonPlanOptions {
  construction_rules?: "legacy" | "explicit-v1";
  /** A playable prefix: practice targets on component cards are held back until the whole lesson (review of #247). */
  hold_component_targets?: boolean;
  opening_policy?: LessonOpeningPolicy;
  language?: string;
  adaptation_context_refs?: string[];
  board_context?: { board_id: string; revision: number };
  validation_host?: { lesson_id?: string; board_id?: string; base_revision?: number };
}


/** JSON with object keys sorted: two component calls' arguments compared by value. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export interface CompiledLessonPlan {
  lesson: AuthoringLesson;
  resolved: ResolvedLessonPlan;
  /** Plugin ID to version for the plugins that built this lesson's visuals. */
  plugins: Record<string, string>;
  /** Visual decisions the program made for this lesson, by section (1-based). */
  view_adjustments: Array<{ section: number; reason: string; detail: string }>;
  /** Other program changes to the lesson's text, by section (1-based); each names its kind. */
  program_adjustments: Array<{ section: number; kind: "success_message_removed" | "success_message_unchecked" | "activity_removed" | "invitation_removed" | "component_target_converted"; reason: string; detail: string; task: string }>;
  /**
   * Targets that played on a card moved by targets (`card_move`; the times-ten card), in the order they play (a replay
   * first in its moment), each with the step the card then shows; a target left out or already shown is not here.
   * Present only when a card moved. The card is named by its slot in the compiled plan.
   */
  card_moves?: Array<{ section: number; moment: number; card: { section: number; item: number }; target: string; step: number }>;
  /**
   * Pictures the range step drew without the lesson numbers their create lists (a later triangle on a slider that is
   * already set, drawn still), by the create's place in the compiled plan (section, moment and action, each 1-based).
   * Present only when there is one. A later section is told from it that the picture shows no number.
   */
  pictures_without_numbers?: Array<{ section: number; moment: number; action: number }>;
  /**
   * Each component card (route B trial, OLL decision 0032) as the lesson leaves it, after the sets that played: its
   * slot in the compiled plan, the component and its current arguments (OLL's `planLessonSet`, the one source). Present
   * only when the lesson draws one; a later section is told from it what each card shows, and what its body computes
   * (`facts`, OLL's `componentCardFacts` as the chart prints them; Phase 2B-1).
   */
  component_cards?: Array<{ card: { section: number; item: number }; component: string; args: JsonObject; learner_range: Record<string, unknown>; facts: string[];
    /** The parameters a lesson's set changes on this card now, only when fewer than it has (`routeBLiveSets`; fix 3). */
    live_sets?: string[] }>;
  /**
   * The practices a card built into a task (`card_practice`), by the card's slot in the compiled plan, each with the
   * card's own fields as written, in the order its recipe declares them. Present only when one did.
   */
  card_practices?: Array<{ section: number; card: { section: number; item: number }; fields: Record<string, unknown> }>;
  /**
   * The parts each `card_add` added to a figure, as the figure kept them (a part left out is not here), by the card's
   * slot in the compiled plan, in order. Present only when a moment added parts (Codex review of #235: a later section
   * was told of the parts as written, a left-out one among them).
   */
  card_adds?: Array<{ section: number; moment: number; card: { section: number; item: number }; parts: Record<string, unknown[]> }>;
}

/** Compiled kinds a lesson number can drive: every output kind of a registered recipe with number inputs. */
// A recipe whose card binds variables it creates itself (the trading mat's counts, which the lesson taps and
// animates) is number-driven too.
// A card moved by targets on it (`card_moves`: the times-ten card) takes no lesson numbers and binds its own.
const NUMBER_DRIVEN_KINDS: ReadonlySet<string> = new Set(Object.values(LESSON_PLAN_CAPABILITY_REGISTRY as Record<string, { number_inputs?: readonly string[]; output_kinds?: readonly string[]; card_moves?: unknown }>)
  .flatMap((recipe) => (recipe.number_inputs?.length || recipe.card_moves ? recipe.output_kinds ?? [] : [])));

function normalizedVisualIdentity(content: LessonPlanVisualContent, includeNumbers = true): string {
  const sourceParameters = content.parameters ?? {};
  const parameters = Object.fromEntries(
    LESSON_PLAN_CAPABILITY_REGISTRY[content.capability].semantic_parameters
      .filter((name) => sourceParameters[name] !== undefined)
      .map((name) => [name, sourceParameters[name]]),
  );
  const normalize = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(normalize);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, child]) => [key, normalize(child)]),
    );
  };
  return JSON.stringify(normalize({
    capability: content.capability,
    parameters,
    ...(includeNumbers ? { numbers: content.numbers ?? [] } : {}),
  }));
}


function mergeEquivalentVisualInputs(plan: LessonPlan, withoutNumbers: ReadonlyMap<LessonPlanVisualContent, unknown>): void {
  const groups = new Map<string, LessonPlanVisualContent[]>();
  for (const section of plan.sections) {
    for (const moment of section.moments) {
      for (const action of moment.actions) {
        if (action.action !== "create" || action.kind !== "visual") continue;
        const content = action.content as LessonPlanVisualContent;
        // A picture the range step drew without its numbers is not given an equal picture's: it would move with a
        // number it was taken off, or with another one (Codex review of #239).
        if (withoutNumbers.has(content)) continue;
        const identity = normalizedVisualIdentity(content, false);
        const group = groups.get(identity) ?? [];
        group.push(content);
        groups.set(identity, group);
      }
    }
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const inputs = [...new Set(group.flatMap((content) => content.numbers ?? []))];
    const limit = LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[group[0].capability];
    if (inputs.length > limit) continue;
    for (const content of group) content.numbers = [...inputs];
  }
}

/**
 * The plugins whose recipes built this plan's visuals, with the plugins they
 * depend on, each at its installed version. This is compilation metadata: it
 * says what produced the lesson, not what a player needs to play it.
 */
export function lessonPlanPlugins(plan: LessonPlan): Record<string, string> {
  const installed = new Map(INSTALLED_PLUGINS.map((plugin) => [plugin.manifest.id as string, plugin.manifest]));
  const used = new Set<string>();
  const add = (id: string): void => {
    if (used.has(id)) return;
    used.add(id);
    for (const dependency of Object.keys(installed.get(id)?.depends ?? {})) add(dependency);
  };
  for (const section of plan.sections) for (const moment of section.moments) for (const action of moment.actions) {
    if (action.action !== "create" || action.kind !== "visual") continue;
    add(RECIPE_PLUGIN[(action.content as LessonPlanVisualContent).capability]);
  }
  return Object.fromEntries([...used].sort().map((id) => [id, installed.get(id)!.version]));
}

function intersectProgramRange(
  definition: NonNullable<LessonPlan["numbers"]>[number],
  allowedMin: number,
  allowedMax: number,
): void {
  let min = Math.max(definition.min, allowedMin);
  let max = Math.min(definition.max, allowedMax);
  if (!(min < max)) {
    min = allowedMin;
    max = allowedMax;
  }
  definition.min = min;
  definition.max = max;
  definition.initial = Math.min(max, Math.max(min, definition.initial));
  if (definition.student_control) definition.student_control.step = (max - min) / 200;
}

function positiveProgramRange(definition: NonNullable<LessonPlan["numbers"]>[number]): void {
  if (definition.max <= 0) {
    definition.min = 0.1;
    definition.max = 5;
    definition.initial = 1;
  } else {
    const positiveMinimum = Math.max(1e-6, definition.max / 1_000);
    definition.min = Math.max(definition.min, positiveMinimum);
    if (!(definition.min < definition.max)) definition.min = Math.max(1e-6, definition.max / 200);
    definition.initial = Math.min(definition.max, Math.max(definition.min, definition.initial));
  }
  if (definition.student_control) {
    definition.student_control.step = (definition.max - definition.min) / 200;
  }
}

function positiveIntegerProgramRange(
  definition: NonNullable<LessonPlan["numbers"]>[number],
  maximum: number,
): void {
  // Edges round like the counts they bound (3.4 squares draws as 3), so a decimal edge never excludes
  // the count its own starting value draws.
  const min = Math.max(1, Math.round(definition.min));
  const max = Math.min(maximum, Math.round(definition.max));
  if (min <= max) {
    definition.min = min;
    definition.max = max;
    definition.initial = Math.min(max, Math.max(min, Math.round(definition.initial)));
  } else {
    definition.min = 1;
    definition.max = maximum;
    definition.initial = Math.min(maximum, Math.max(1, Math.round(definition.initial)));
  }
  if (definition.student_control) definition.student_control.step = 1;
}


/**
 * Apply physical and rendering constraints after the model-authored teaching
 * plan has been resolved, but before OLL variables, animations, and tasks are
 * emitted. The model may request a useful teaching range; installed
 * capabilities own the executable range that can actually affect a visual.
 */
function normalizeProgramOwnedNumberRanges(plan: LessonPlan): Map<LessonPlanVisualContent, { section: number; moment: number; action: number }> {
  // The creates a fit left without the numbers they listed, each with its place (1-based).
  const withoutNumbers = new Map<LessonPlanVisualContent, { section: number; moment: number; action: number }>();
  const constrained = new Set<number>();
  const integerSides = new Set<number>();
  // Numbers a number line fitted to its ticks, with the tick step (0: ranges only, no ticks to snap to).
  const tickSteps = new Map<number, number>();
  // How many visuals show each number: a number line fits only numbers no other visual shows.
  const visualsUsing = new Map<number, number>();
  for (const section of plan.sections) for (const moment of section.moments) for (const action of moment.actions) {
    if (action.action !== "create" || action.kind !== "visual") continue;
    // The numbers a visual binds, as the loop below resolves them: a function plot's come from its
    // formula and sample points, not only from its number list.
    const content = action.content as LessonPlanVisualContent;
    const bound = RECIPE_HOOKS[content.capability]?.bound_numbers?.(content);
    const numbers = bound?.length ? bound : bound ? [] : content.numbers ?? [];
    for (const number of new Set(numbers)) visualsUsing.set(number, (visualsUsing.get(number) ?? 0) + 1);
  }
  // Counts a recipe draws (squares in a row, sides of a polygon), with the model's own starting values,
  // checked after fitting. The program may narrow a slider's range, but never moves a count the lesson
  // shows and its narration states: a lesson titled "12 cookies" must not draw 8 squares (M2/M3
  // baseline, Coach #77). Such a count fails, and the model repairs the plan. Positions in a recipe's
  // own frame (a cube's section from −1 to 1) are still fitted: the model cannot know that frame.
  // Every count recipe that draws a number, in plan order: a count is checked against each of them, so the
  // verdict never depends on which visual comes first.
  const counts = new Map<number, Array<{ capability: string; path: string; section: number; min: number; max: number }>>();
  const written = new Map((plan.numbers ?? []).map((definition, index) => [index + 1, definition.initial]));
  // How each recipe's fit changed a number's range, in order: a stated count pushed out of the range is
  // blamed on the fit that pushed it out (a 3 by 3 square drawn 1 by 3 beside a cube section from −1 to 1),
  // not on the first visual that happens to share the number.
  const fits = new Map<number, Array<{ capability: string; path: string; before: [number, number]; after: [number, number] }>>();
  const publishedFixedRangeNumbers = new Set<number>();
  for (const [sectionIndex, section] of plan.sections.entries()) {
    const newFixedRangeNumbers = new Set<number>();
    for (const [momentIndex, moment] of section.moments.entries()) {
      for (const [actionIndex, action] of moment.actions.entries()) {
        if ((action.action !== "create" && action.action !== "revise")
          || action.kind !== "visual") continue;
        const content = action.content as LessonPlanVisualContent;
        const bound = RECIPE_HOOKS[content.capability]?.bound_numbers?.(content);
        if (bound?.length) content.numbers = bound;
        else if (bound) delete content.numbers;
        if (recipeDeclares(content.capability, "ranges_fixed_once_shown")) {
          for (const number of bound ?? content.numbers ?? []) newFixedRangeNumbers.add(number);
        }
        const fit = RECIPE_HOOKS[content.capability]?.fit_numbers;
        if (fit && action.action === "create") {
          const shared = new Set([...visualsUsing].filter(([number, count]) => count > 1 && content.numbers?.includes(number)).map(([number]) => number));
          const listed = (content.numbers?.length ?? 0) > 0;
          for (const [number, step] of fit(content, plan, shared)) {
            constrained.add(number);
            if (step > 0) tickSteps.set(number, step);
          }
          if (listed && !content.numbers?.length) withoutNumbers.set(content, { section: sectionIndex + 1, moment: momentIndex + 1, action: actionIndex + 1 });
        }
        const policies = LESSON_PLAN_CAPABILITY_REGISTRY[content.capability].number_input_policies;
        for (const [inputIndex, numberIndex] of (content.numbers ?? []).entries()) {
          const definition = plan.numbers?.[numberIndex - 1];
          const policy = policies[inputIndex];
          if (!definition || !policy) continue;
          if (RECIPE_HOOKS[content.capability]?.free_number?.(content, inputIndex)) continue;
          const path = `$lessonPlan.sections[${sectionIndex}].moments[${momentIndex}].actions[${actionIndex}].content.parameters`;
          const prior = publishedFixedRangeNumbers.has(numberIndex)
            ? { min: definition.min, max: definition.max, initial: definition.initial, step: definition.student_control?.step }
            : undefined;
          const range = countRange(policy);
          if (range && !counts.get(numberIndex)?.some((owner) => owner.capability === content.capability)) {
            counts.set(numberIndex, [...(counts.get(numberIndex) ?? []), { capability: content.capability, path, section: sectionIndex, ...range }]);
          }
          const before: [number, number] = [definition.min, definition.max];
          if (policy.kind === "side_count") {
            integerSides.add(numberIndex);
            intersectProgramRange(definition, range!.min, range!.max);
            definition.min = Math.round(definition.min);
            definition.max = Math.round(definition.max);
            if (definition.min >= definition.max) { definition.min = range!.min; definition.max = range!.max; }
            definition.initial = Math.min(definition.max, Math.max(definition.min, Math.round(definition.initial)));
            if (definition.student_control) definition.student_control.step = 1;
            constrained.add(numberIndex);
          } else if (policy.kind === "bounded") {
            intersectProgramRange(definition, policy.min, policy.max);
            constrained.add(numberIndex);
          } else if (policy.kind === "positive") {
            positiveProgramRange(definition);
            constrained.add(numberIndex);
          } else if (policy.kind === "positive_integer") {
            positiveIntegerProgramRange(definition, range!.max);
            constrained.add(numberIndex);
          } else if (policy.kind === "surface_section") {
            const allowed = RECIPE_HOOKS[content.capability]?.section_range?.(content, path);
            if (allowed && allowed.min < allowed.max) {
              intersectProgramRange(definition, allowed.min, allowed.max);
              constrained.add(numberIndex);
            }
          }
          if (definition.min !== before[0] || definition.max !== before[1]) {
            fits.set(numberIndex, [...(fits.get(numberIndex) ?? []), { capability: content.capability, path, before, after: [definition.min, definition.max] }]);
          }
          if (prior && (definition.min !== prior.min || definition.max !== prior.max || definition.initial !== prior.initial
            || definition.student_control?.step !== prior.step)) {
            fail("LESSON_PLAN_INTERACTION_MISMATCH", path,
              `Use a number that fits this visual without changing number ${numberIndex} in the published graph`);
          }
        }
      }
    }
    for (const number of newFixedRangeNumbers) publishedFixedRangeNumbers.add(number);
  }
  if (constrained.size === 0) return withoutNumbers;
  // Counts are whole numbers: 3.4 squares draws as 3, which is a rounding, not a change.
  const count = (value: number) => Math.round(value);
  // A count the lesson states is never moved: it is drawn as stated, or refused for the part of the plan
  // that can change it. `kind` says what states it: the outline's starting value, an animation, or a task.
  const check = (number: number, value: number, path: string, kind: "start" | "animation" | "task") => {
    // Messages quote the whole count: a target the program snapped to a slider step (9 became 8.975) is
    // reported as the 9 the model wrote, never as a number it did not write.
    const drawn = count(value);
    // First every recipe that draws the count: a count one of them cannot draw is never another's fault.
    for (const own of counts.get(number)!) {
      if (drawn >= own.min && drawn <= own.max) continue;
      const range = `the ${own.capability} visual can draw only ${own.min} to ${own.max}`;
      if (kind === "start" && own.section === 0) {
        // Before first playable, only a new outline can fix it: the outline chose both the visual and the
        // count, and is asked again without this recipe (decision 0013's outline-owned fault).
        throw new LessonPlanError("LESSON_PLAN_OUTLINE_VISUAL", `$lessonPlan.numbers[${number - 1}].initial`,
          `number ${number} is ${drawn}, but ${range}; choose another visual, or none`, own.capability);
      }
      // After first playable the outline cannot change. The outline check guarantees a lesson number the
      // visual can draw (checkOutlineVisuals), so the section that creates it can drive it with that one.
      if (kind === "start") {
        fail("LESSON_PLAN_NUMBER_NOT_DRAWABLE", own.path, `number ${number} is ${drawn}, but ${range}; drive this visual with a lesson number in that range`);
      }
      fail("LESSON_PLAN_NUMBER_NOT_DRAWABLE", path, `number ${number} would reach ${drawn}, but ${range}; use a value in that range`);
    }
    // Then the range the fits left: the fit that pushed the count out is the visual to change.
    const definition = plan.numbers![number - 1]!;
    if (drawn >= definition.min && drawn <= definition.max) return;
    const pushed = fits.get(number)?.find(({ before, after }) => drawn >= before[0] && drawn <= before[1] && (drawn < after[0] || drawn > after[1]));
    if (pushed) {
      fail("LESSON_PLAN_SHARED_NUMBER", pushed.path,
        `number ${number} is ${drawn}, a count the ${counts.get(number)![0]!.capability} visual shows, but the ${pushed.capability} visual sharing it allows only ${definition.min} to ${definition.max}; drive the ${pushed.capability} visual with a different lesson number, or with none`);
    }
    // No fit excluded it: the plan's own range for the number does (an animation past the slider's end).
    fail("LESSON_PLAN_NUMBER_NOT_DRAWABLE", path, `number ${number} would reach ${drawn}, outside its range ${definition.min} to ${definition.max}; use a value in that range`);
  };
  for (const number of counts.keys()) {
    const value = written.get(number);
    if (value !== undefined) check(number, value, `$lessonPlan.numbers[${number - 1}].initial`, "start");
  }
  // Side counts are whole numbers; a fitted number line's numbers sit on its ticks.
  const roundToProgramGrid = (number: number, value: number) => {
    if (integerSides.has(number)) return Math.round(value);
    const step = tickSteps.get(number);
    return step ? Number((Math.round(value / step) * step).toPrecision(12)) : value;
  };
  for (const [sectionIndex, section] of plan.sections.entries()) {
    for (const [momentIndex, moment] of section.moments.entries()) {
      for (const [actionIndex, action] of moment.actions.entries()) {
        if (action.action !== "animate" || !constrained.has(action.number)) continue;
        // A count is checked, never moved; other numbers are fitted to the range their visual draws.
        if (counts.has(action.number)) {
          check(action.number, action.end_value, `$lessonPlan.sections[${sectionIndex}].moments[${momentIndex}].actions[${actionIndex}].end_value`, "animation");
        }
        const definition = plan.numbers![action.number - 1]!;
        action.end_value = Math.min(definition.max, Math.max(definition.min, roundToProgramGrid(action.number, action.end_value)));
      }
    }
    // A practice target on a count is checked like an animation: moving it to the visual's edge could land
    // on the starting value, and the task would then ask for a count the lesson never named (a target of 12
    // on an array starting at 8 became "set it to 1"; Coach #78 review). Other numbers keep the earlier rule:
    // a target beyond the visual's range moves to its edge, with the task prompt rewritten to match (probe 3).
    for (const [activityIndex, activity] of (section.student_activities ?? []).entries()) {
      if (activity.kind !== "number_target") continue;
      const number = activity.number_controls[0]?.number;
      if (!number || !constrained.has(number)) continue;
      if (counts.has(number) && !activity.expression) {
        check(number, activity.value, `$lessonPlan.sections[${sectionIndex}].student_activities[${activityIndex}].value`, "task");
        // A count's target is a whole number, whichever section asked for it: a section that does not
        // create the visual still has its target snapped to the slider's step (6 became 5.995).
        activity.value = count(activity.value);
      }
      const definition = plan.numbers![number - 1]!;
      const original = activity.value;
      activity.value = Math.min(definition.max, Math.max(definition.min, activity.expression ? activity.value : roundToProgramGrid(number, activity.value)));
      activity.tolerance = Math.max(
        (definition.student_control?.step ?? (definition.max - definition.min) / 200) / 2,
        (definition.max - definition.min) / 1_000,
        1e-6,
      );
      if (activity.value !== original) {
        const value = Number(activity.value.toPrecision(12));
        const label = definition.label?.trim() || compileText(plan, "数值");
        const unit = definition.unit?.trim();
        // The program's own words for a target it moved: the goal, never the control or how to work it (owner, 2026-11-28).
        activity.prompt = compileText(plan, "目标：{{v0}}是 {{v1}}{{v2}}。", { v0: label, v1: value, v2: unit ? ` ${unit}` : "" });
        activity.success_message = compileText(plan, "完成，{{v0}}现在是 {{v1}}{{v2}}。", { v0: label, v1: value, v2: unit ? ` ${unit}` : "" });
      }
    }
  }
  return withoutNumbers;
}

function compileVisual(
  base: string,
  content: LessonPlanVisualContent,
  role: string,
  placement: ReturnType<typeof place>,
  plan: LessonPlan,
  path: string,
): CompiledVisual {
  if ((content.numbers?.length ?? 0) > LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[content.capability]) {
    fail(
      "LESSON_PLAN_COMPILER_CONTROL_LIMIT",
      `${path}.numbers`,
      `'${content.capability}' supports at most ${LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[content.capability]} numeric inputs`,
    );
  }
  const compiler = VISUAL_COMPILERS[content.capability];
  if (!compiler) fail("LESSON_PLAN_COMPILER_CAPABILITY", path, `no compiler is registered for '${String(content.capability)}'`);
  return compiler(base, content, role, placement, plan, path);
}

function compilePlainContent(
  kind: Exclude<LessonPlanBoardKind, "visual">,
  content: LessonPlanBoardContent,
  options: CompileLessonPlanOptions,
  path: string,
  adjust: (adjustment: MathAdjustment) => void = () => {},
): Record<string, unknown> {
  // Formulas as the board will show them (OLL decision 0045 §1): one KaTeX cannot parse is repaired only by taking out
  // spacing-only array column separators, else written as plain text, recorded (`settleBoardMath`, `settleInlineMath`).
  const inline = (value: string, at: string) => { const settled = settleInlineMath(value, at); settled.adjustments.forEach(adjust); return settled.value; };
  const cell = (value: string | number, at: string) => (typeof value === "string" ? inline(value, at) : value);
  if (kind === "sandbox_widget") return structuredClone(content) as Record<string, unknown>;
  if (kind === "text" || kind === "shape") return { text: inline((content as { text: string }).text, `${path}.text`) };
  if (kind === "math") {
    const settled = settleBoardMath((content as { latex: string }).latex, `${path}.latex`);
    if (settled.adjustment) adjust(settled.adjustment);
    return settled.content;
  }
  if (kind === "note") {
    const note = content as { title: string; items: string[] };
    return { title: inline(note.title, `${path}.title`), items: note.items.map((item, index) => inline(item, `${path}.items[${index}]`)) };
  }
  if (kind === "table") {
    const table = content as { columns: string[]; rows: Array<Array<string | number>> };
    return { columns: table.columns.map((column, index) => inline(column, `${path}.columns[${index}]`)), rows: table.rows.map((row, r) => row.map((value, c) => cell(value, `${path}.rows[${r}][${c}]`))) };
  }
  if (kind === "image") {
    const image = content as { resource: number; alt?: string };
    const resource = options.image_resources?.[image.resource - 1];
    if (!resource) fail("LESSON_PLAN_IMAGE_RESOURCE", `${path}.resource`, "image resource is unavailable");
    return { asset_id: resource.asset_id, ...(image.alt ? { alt: image.alt } : {}) };
  }
  fail("LESSON_PLAN_COMPILER", path, `unsupported plain board kind '${kind}'`);
}

/**
 * A practice task already met when the learner reaches it would have nothing to do. On a number line
 * (owner, option a, after run 5), the line goes back to where it starts before the learner tries, and
 * the target stays the one the lesson is about:
 * - met at the end of the lesson (the model animated the change to 48, then asked for 48): the number
 *   returns to 0 (or the end of its range farthest from the target) after the last moment's speech;
 * - met by the starting value itself (the change starts at 0.75 and the task asks for 0.75), which OLL
 *   rejects outright: the number also starts there, and moves to the value the lesson shows as soon
 *   as its line appears (unless that moment already animates it).
 * Other visuals' targets stay; a task its number's starting value meets starts its practice away from the target (A3).
 * The plan is the compiler's own copy, so each compile of a growing lesson does this once.
 */

/**
 * The rows of a route B card that stand in for another fraction (A3): rows with a numerator, a denominator and a label
 * (fraction_strips' strips, by its signature), whose label names fractions (writtenFractionValues: a fraction, a mixed
 * number, or a sum or product of them done as arithmetic) and
 * - none of them is the row's own value: "近似对比 11/111" on 1/10, or a bare "11/111" on it; or
 * - one of them is not, and the label says a value is approximate (A3 review): "1/10 ≈ 11/111" on 1/10.
 * "1/11 (即 11/121)" on 1/11, "2/3 比 3/4 小" on 2/3 and "1/2 + 1/4" on 3/4 name their own value; "约 1/3" on 1/3 too. A label
 * with no fraction is not read. Only a card that writes a comparison of its rows (a `reveal`) is read. Each row described;
 * none: [].
 */
function standInRows(content: LessonPlanVisualContent): string[] {
  if (!isRouteBCapability(content.capability)) return [];
  const signature = routeBDefinition(content.capability).signature as unknown as Array<{ name: string; rows?: { fields?: Array<{ name: string }> } }>;
  if (!signature.some((parameter) => parameter.name === "reveal")) return [];
  const rowParameters = signature.filter((parameter) => {
    const fields = new Set((parameter.rows?.fields ?? []).map((field) => field.name));
    return fields.has("numerator") && fields.has("denominator") && fields.has("label");
  }).map((parameter) => parameter.name);
  const parameters = (content.parameters ?? {}) as Record<string, unknown>;
  return rowParameters.flatMap((name) => (Array.isArray(parameters[name]) ? parameters[name] as unknown[] : []).flatMap((row, index) => {
    if (!row || typeof row !== "object") return [];
    const { numerator, denominator, label } = row as Record<string, unknown>;
    if (typeof label !== "string" || typeof numerator !== "number" || typeof denominator !== "number" || denominator <= 0) return [];
    const { values, approximate } = writtenFractionValues(label);
    const own = (value: number) => Math.abs(value - numerator / denominator) < 1e-12;
    const others = values.filter((each) => !own(each.value));
    if (!others.length || (others.length < values.length && !approximate)) return [];
    return [`${name}[${index}] is ${numerator}/${denominator}, labelled ${JSON.stringify(label)} (${others.map((each) => each.text).join(", ")})`];
  }));
}

/** Roles of a written card that conclude nothing (the close's takeaway, A3 review). */
const NOT_A_CONCLUSION_ROLES = new Set(["wrong_attempt", "counterexample", "practice", "question"]);
/** A blank to fill, as a card writes one (in its JSON text: a backslash is written twice). */
const BLANK = /\\\\(?:square|Box)(?![A-Za-z])|[□☐▢◻]|\\\\underline\{(?:\s|\\\\q?quad|~)*\}|_{3,}/u;
/**
 * Whether a card's content (as JSON) concludes nothing (A3): it asks (a question mark) or leaves a blank to fill.
 * Shared by the close's conclusion (A3) and the stated result (C1).
 */
function concludesNothing(json: string): "asks" | "blank" | undefined {
  if (/[?？]/u.test(json)) return "asks";
  if (BLANK.test(json)) return "blank";
  return undefined;
}

/** A number task's practice start, where the value it would open on already meets the target (resolveMetNumberTargets). */
const PRACTICE_STARTS = new WeakMap<object, number>();

type LessonNumber = NonNullable<LessonPlan["numbers"]>[number];

/**
 * A value the number's slider stops at, nearest `value`: within the range, on the step counted from the minimum, and
 * never past the maximum (A3 review: 0 to 5 by 2 stops at 0, 2 and 4, so the far end is 4, not 5). Rounded for display
 * (2π to 12 digits is above 2π; OLL refuses a start outside the variable's domain).
 */
function sliderStop(definition: LessonNumber, value: number): number {
  const step = definition.student_control?.step;
  let reachable = Math.min(definition.max, Math.max(definition.min, value));
  if (typeof step === "number" && Number.isFinite(step) && step > 0) {
    const last = Math.floor((definition.max - definition.min) / step + 1e-9);
    reachable = definition.min + Math.min(last, Math.max(0, Math.round((reachable - definition.min) / step))) * step;
  }
  return Math.min(definition.max, Math.max(definition.min, Number(reachable.toPrecision(12))));
}

/**
 * Where a task on `number` starts away from its target: 0, else the end of the range farther from the target, else the
 * nearer one, each at a slider stop, the first the target does not meet and every picture of the number can be drawn at
 * (A3 review: a dragged point on 1/x never starts at x = 0 while another stop is drawable). With no such value among
 * them, the other stops (at most 400, evenly spaced on a slider without a step), farthest from the target first; with
 * none drawable, the first the target does not meet. Undefined when every stop meets the target.
 */
function practiceStartAway(plan: LessonPlan, number: number, target: number, met: (value: number) => boolean): number | undefined {
  const definition = plan.numbers![number - 1]!;
  const pictures = plan.sections.flatMap((section) => section.moments).flatMap((moment) => moment.actions).flatMap((action) => (
    action.action === "create" && action.kind === "visual" && ((action.content as LessonPlanVisualContent).numbers ?? []).includes(number)
      ? [action.content as LessonPlanVisualContent] : []));
  const drawable = (value: number) => pictures.every((content) => RECIPE_HOOKS[content.capability]?.drawable_at?.(content, plan, number, value) ?? true);
  const unique = (values: number[]) => values.filter((value, index) => values.indexOf(value) === index);
  const preferred = unique([0, ...[definition.min, definition.max].sort((a, b) => Math.abs(b - target) - Math.abs(a - target))]
    .map((value) => sliderStop(definition, value))).filter((value) => !met(value));
  const first = preferred.find(drawable);
  if (first !== undefined) return first;
  const step = definition.student_control?.step;
  const span = definition.max - definition.min;
  const count = typeof step === "number" && Number.isFinite(step) && step > 0 ? Math.min(400, Math.floor(span / step + 1e-9)) : 400;
  const others = unique(Array.from({ length: count + 1 }, (_unused, index) => sliderStop(definition, definition.min + (span * index) / Math.max(1, count))))
    .filter((value) => !met(value) && drawable(value))
    .sort((a, b) => Math.abs(b - target) - Math.abs(a - target));
  return others[0] ?? preferred[0];
}

/**
 * `opensOnBoard`: whether a number task without a start opens on the board as it is (OLL web runtime, activatePractice):
 * the number where the lesson ends, or where the task before it on the number left it. Generated lessons
 * (`construction_rules: "explicit-v1"`) give every number task a practice start (addTask), which opens it on the number's
 * starting value: there that value is where the task opens, and the only one checked.
 */
function resolveMetNumberTargets(plan: LessonPlan, opensOnBoard: boolean): void {
  const lineNumbers = new Set<number>();
  // Where each number's line is first drawn, so the number can move there as the line appears.
  const lineCreations = new Map<number, { moment: LessonPlan["sections"][number]["moments"][number]; isStart: boolean }>();
  for (const section of plan.sections) for (const moment of section.moments) for (const action of moment.actions) {
    if (action.action === "create" && action.kind === "visual" && isNumberLineCapability((action.content as LessonPlanVisualContent).capability)) {
      for (const [position, number] of ((action.content as LessonPlanVisualContent).numbers ?? []).entries()) {
        lineNumbers.add(number);
        if (!lineCreations.has(number)) lineCreations.set(number, { moment, isStart: position === 0 });
      }
    }
  }
  const ownNumbers = new Set(plan.sections.flatMap((section) => section.moments).flatMap((moment) => moment.actions).flatMap((action) => (
    action.action === "create" && action.kind === "visual" && RECIPE_HOOKS[(action.content as LessonPlanVisualContent).capability]?.number_moves
      ? (action.content as LessonPlanVisualContent).numbers ?? [] : [])));
  const lastMoment = plan.sections.at(-1)?.moments.at(-1);
  // One return per number, however many of its tasks the lesson's end would meet.
  const resetNumbers = new Set<number>();
  // Each number's last task so far, in the lesson's order (one practice queue per lesson, OLL decision 0038).
  const before = new Map<number, { value: number; tolerance: number }>();
  // The tasks kept so far, by the key addTask leaves a duplicate out by (operations and completion): a task left out
  // there is never the task before another (A3 review: 0.25, 0.75, 0.25, 0.76 opened the last on 0.75's stop).
  const kept = new Set<string>();
  // A number's value when the lesson ends: its starting value, then each animation in order.
  const valueAtEnd = (number: number) => {
    let value = plan.numbers![number - 1]!.initial;
    for (const section of plan.sections) for (const moment of section.moments) for (const action of moment.actions) {
      if (action.action === "animate" && action.number === number) value = action.end_value;
    }
    return value;
  };
  for (const [sectionIndex, section] of plan.sections.entries()) {
    for (const [activityIndex, activity] of (section.student_activities ?? []).entries()) {
      if (activity.kind !== "number_target" || activity.expression || activity.number_controls.length !== 1) continue;
      const number = activity.number_controls[0]!.number;
      const definition = plan.numbers?.[number - 1];
      if (!definition || !lastMoment) continue;
      // A card that moves its own numbers (the trading mat) starts its task from its own pile and checks
      // the value itself: nothing here moves the target or the number.
      if (ownNumbers.has(number)) continue;
      const key = JSON.stringify([activity.number_controls.map((control) => [control.number, [...control.controls]]), activity.value, activity.tolerance]);
      if (kept.has(key)) continue;
      kept.add(key);
      const met = (value: number) => Math.abs(activity.value - value) <= activity.tolerance * (1 + 1e-9);
      // The value the task opens on: where the task before it on this number was met (the learner stops within that
      // task's tolerance of its target), else where the lesson ends.
      const previous = before.get(number);
      const entryMeets = () => opensOnBoard && (previous
        ? Math.abs(activity.value - previous.value) <= (activity.tolerance + previous.tolerance) * (1 + 1e-9)
        : met(valueAtEnd(number)));
      if (!lineNumbers.has(number)) {
        // Other visuals (A3, owner 2026-12-18): the target the model wrote stays. A task met by its number's starting
        // value (Q1: "move m to the vertex, m = 1", m starting at 1) starts its practice away from it instead: the
        // task's own practice start (OLL resolvePhaseStart, values), at 0, else the end of the number's range farther
        // from the target. The lesson's variables never change, so a part already published never sees them change.
        // Before A3 the target itself was moved to an end of the range ("m is -5": another question, a wrong answer).
        // The task opens on the number's starting value (OLL's own check reads it), or, where it opens on the board, on
        // the value the lesson or the task before it left (A3 review).
        if (met(definition.initial) || entryMeets()) {
          const path = `$lessonPlan.sections[${sectionIndex}].student_activities[${activityIndex}]`;
          const start = practiceStartAway(plan, number, activity.value, met);
          if (start === undefined) fail("LESSON_PLAN_ACTIVITY", path, "numeric task has no reachable target distinct from the initial value");
          PRACTICE_STARTS.set(activity, start);
        }
        before.set(number, activity);
        continue;
      }
      const metAtStart = met(definition.initial);
      // A task after another on the number that opens on the board opens where that one was met: it starts away from it
      // (A3 review).
      const metAfterTask = previous !== undefined && entryMeets();
      before.set(number, activity);
      if (!metAtStart && !met(valueAtEnd(number)) && !metAfterTask) continue;
      const path = `$lessonPlan.sections[${sectionIndex}].student_activities[${activityIndex}]`;
      const reset = practiceStartAway(plan, number, activity.value, met);
      if (reset === undefined) fail("LESSON_PLAN_ACTIVITY", path, "numeric task has no reachable target distinct from the initial value");
      if (metAfterTask) PRACTICE_STARTS.set(activity, reset);
      if (metAtStart) {
        const shown = definition.initial;
        definition.initial = reset;
        // Appended, never inserted: references were recorded by each action's position.
        // The change moves while the teacher speaks, as the demonstration itself ("move 3 quarters");
        // the start moves before the speech, so the line never shows another problem while the
        // teacher says "we start at 5".
        const created = lineCreations.get(number);
        if (created && !created.moment.actions.some((action) => action.action === "animate" && action.number === number)) {
          created.moment.actions.push({
            action: "animate", number, end_value: shown, easing: "ease_in_out",
            duration_intent: created.isStart ? "brief" : "normal", timing: created.isStart ? "before_speech" : "during_speech",
          });
        }
      }
      if (met(valueAtEnd(number)) && !resetNumbers.has(number)) {
        resetNumbers.add(number);
        lastMoment.actions.push({ action: "animate", number, end_value: reset, easing: "ease_in_out", duration_intent: "brief", timing: "after_speech" });
      }
    }
  }
}

export function compileLessonPlan(value: unknown, options: CompileLessonPlanOptions = {}): CompiledLessonPlan {
  const resolved = resolveLessonPlan(value, options);
  const plan = resolved.plan;
  setLessonTextLanguage(plan, options.language);
  for (const hooks of PLUGIN_HOOKS) hooks.normalize_plan?.(plan);
  for (const hooks of PLUGIN_HOOKS) hooks.check_plan?.(plan);
  const withoutNumbers = normalizeProgramOwnedNumberRanges(plan);
  resolveMetNumberTargets(plan, options.construction_rules !== "explicit-v1");
  mergeEquivalentVisualInputs(plan, withoutNumbers);
  for (const [sectionIndex, section] of plan.sections.entries()) for (const moment of section.moments) for (const action of moment.actions) {
    if (action.action !== "create" || action.kind !== "visual") continue;
    const visual = action.content as LessonPlanVisualContent;
    RECIPE_HOOKS[visual.capability]?.before_compile?.(visual, plan, sectionIndex);
  }
  const resolvedReferences = new Map(resolved.references.map((item) => [item.path, item]));
  const wholeTargets = new Map<string, string>();
  const partTargets = new Map<string, Map<string, string>>();
  const primaryScenes = new Map<string, string>();
  const reusableVisuals = new Map<string, CompiledVisual>();
  // Sliders a visual creates itself (a solid's cut or net), by alias, in the order the visuals appear.
  const visualVariables = new Map<string, NonNullable<CompiledVisual["variables"]>[number]>();
  const viewAdjustments: CompiledLessonPlan["view_adjustments"] = [];
  /**
   * What a lesson's set did on its card, by OLL's own check (`planLessonSet`, the one source; 2026-12-20, Phase 3 fidelity
   * fix 3). Recorded, never refused: the set is passed to OLL unchanged and the lesson compiles as before.
   * - `set_settled`: OLL drew the parameter set at another value than the one written (C21: `step` 1 on a balance whose
   *   question has no steps draws step 0, "this solve has 0 steps"). A record of another field (a count the card widens
   *   for, 0035 §6) is the card fitting the value written, and is not traced, as before.
   * - `set_no_change`: after the set the card draws as before (the body's `derived` and `frame`, what the picture is
   *   drawn from, are unchanged): a value it already showed (C22: `cells` 4 on an area model whose cells were all
   *   filled). A value a switch earlier in the moment already re-expressed (a hundred grid's shaded with its unit,
   *   `ROUTE_B_SET_FIRST`) is that switch's, and is not traced.
   */
  // An opening step written at create that OLL draws at another value (its own settle record, the one source): recorded
  // like a set's, never refused (cleanup after Phase 3 fidelity fix 3; C22's area model with `cells: 9` opens at 4).
  // A parameter left out takes OLL's default and is not recorded; another field's settle is the card fitting (0035 §6).
  const noteOpeningSettled = (sectionIndex: number, actionPath: string, capability: string, written: Record<string, unknown>, card: ComponentCardState) => {
    const parameter = ROUTE_B_OPENING_STEP[capability as RouteBComponent];
    if (!parameter || !Object.hasOwn(written, parameter)) return;
    const asWritten = (record: { from: unknown; to: unknown }, side: "from" | "to") => {
      const value = record[side] as Record<string, unknown> | undefined;
      return value && typeof value === "object" && Object.hasOwn(value, parameter) ? value[parameter] : value;
    };
    const records = (card.settled ?? []).filter((record) => record.field === parameter && canonicalJson(asWritten(record, "to")) !== canonicalJson(written[parameter]));
    if (!records.length) return;
    viewAdjustments.push({ section: sectionIndex, reason: "opening_settled", detail: `${actionPath}.content.parameters.${parameter}: ${capability} written with ${parameter} = ${JSON.stringify(written[parameter])} opens at ${records.map((record) => `${JSON.stringify(asWritten(record, "to"))} (${record.reason})`).join("; ")}` });
  };
  const noteSetEffect = (sectionIndex: number, actionPath: string, slot: { section: number; item: number }, parameter: string, value: unknown, before: ComponentCardState, after: ComponentCardState, reExpressed = false) => {
    const where = `${actionPath}: ${parameter} = ${JSON.stringify(value)} on the card of section ${slot.section}, item ${slot.item}`;
    const records = (after.settled ?? []).slice(before.settled?.length ?? 0).filter((record) => record.field === parameter);
    if (records.length) {
      viewAdjustments.push({ section: sectionIndex, reason: "set_settled", detail: `${where} is drawn as ${records.map((record) => `${JSON.stringify(record.to)} (${record.reason})`).join("; ")}` });
      return;
    }
    if (!reExpressed && canonicalJson(before.derived) === canonicalJson(after.derived) && canonicalJson(before.frame) === canonicalJson(after.frame)) {
      viewAdjustments.push({ section: sectionIndex, reason: "set_no_change", detail: `${where}: the card draws as before` });
    }
  };
  const programAdjustments: CompiledLessonPlan["program_adjustments"] = [];
  // OLL's adaptation strategies: a stored plan's own strategies as before; otherwise the key step of each of the
  // Director's approaches, in the order the reply listed them (North Star M4; OLL's format is unchanged).
  const strategies = plan.teaching_strategies?.length ? [...plan.teaching_strategies] : (plan.approaches ?? []).map((approach) => approach.key_step);
  // What visuals add themselves (OLL decision 0023): tasks before the model's, and the cards whose practice
  // the program writes, so the model's questions on them are dropped.
  // Visuals whose numbers change only by their own rules (the trading mat), by lesson number; and each
  // one's state as the lesson plays, so every move starts from what the card shows.
  const movers = new Map<number, { visual: CompiledVisual; capability: LessonPlanVisualContent["capability"]; position: number }>();
  const moverStates = new Map<CompiledVisual, { start: number[]; now: number[] }>();
  // Cards moved by targets on them (`card_move`), by the slot their create fills ("section:item"), and each one's step
  // as the lesson plays (0 is its start).
  const slotVisuals = new Map<string, CompiledVisual>();
  // The capability each such slot's create names: its recipe declares the card's targets, restart and practice fields.
  const slotCapabilities = new Map<string, string>();
  const cardSteps = new Map<CompiledVisual, number>();
  // Component cards (route B trial), by slot: the alias the call is written under and the card as the lesson has set it.
  const componentCards = new Map<string, { slot: { section: number; item: number }; alias: string; capability: RouteBComponent; card: ComponentCardState }>();
  // What played on each card, as it plays, and the practices that became tasks: later sections are told these.
  const cardMovesPlayed: NonNullable<CompiledLessonPlan["card_moves"]> = [];
  const cardAddsKept: NonNullable<CompiledLessonPlan["card_adds"]> = [];
  const cardPracticesBuilt: NonNullable<CompiledLessonPlan["card_practices"]> = [];
  // Lesson numbers such a card reads but does not bind (the place-value chart): not declared in the lesson.
  const unboundNumbers = new Set<number>();
  // Every number such a card binds anywhere in the plan: none of them moves before its card is drawn.
  const cardNumbers = new Set(plan.sections.flatMap((section) => section.moments).flatMap((moment) => moment.actions).flatMap((action) => (
    action.action === "create" && action.kind === "visual" && RECIPE_HOOKS[(action.content as LessonPlanVisualContent).capability]?.number_moves
      ? (action.content as LessonPlanVisualContent).numbers ?? [] : [])));
  let renderedVisuals: CompiledVisualRegistry | undefined;
  const reuseCompiledVisual = (visual: CompiledVisual) => {
    // The first component cannot duplicate earlier content. Initialize the
    // subview registry only when a different component is actually requested.
    if (reusableVisuals.size === 0) return visual;
    if (!renderedVisuals) {
      renderedVisuals = new CompiledVisualRegistry();
      for (const earlier of reusableVisuals.values()) renderedVisuals.reuse(earlier);
    }
    return renderedVisuals.reuse(visual);
  };

  const resolvedReference = (path: string): ResolvedLessonPlanReference => {
    const item = resolvedReferences.get(path);
    if (!item) fail("LESSON_PLAN_COMPILER_REFERENCE", path, "validated reference was not recorded");
    return item;
  };
  const reference = (path: string): string => {
    const item = resolvedReference(path);
    if (!item.part) return wholeTargets.get(item.authoring_alias) ?? item.authoring_alias;
    if (item.part.kind === "capability") {
      const result = partTargets.get(item.authoring_alias)?.get(item.part.role);
      if (!result) fail("LESSON_PLAN_COMPILER_REFERENCE", path, `capability part '${item.part.role}' was not produced`);
      return result;
    }
    if (item.part.kind === "index") return `${item.authoring_alias}#part-${pad(item.part.index)}`;
    fail("LESSON_PLAN_COMPILER_REFERENCE", path, "unsupported reference part");
  };

  let widgetAlias: string | undefined;
  const steps: AuthoringLesson["steps"] = [];
  plan.sections.forEach((section, sectionOffset) => {
    const sectionIndex = sectionOffset + 1;
    const sectionPath = `$lessonPlan.sections[${sectionOffset}]`;
    const beats: AuthoringLesson["steps"][number]["beats"] = [];
    section.moments.forEach((moment, momentOffset) => {
      const momentIndex = momentOffset + 1;
      const momentPath = `${sectionPath}.moments[${momentOffset}]`;
      const actions: AuthoringAction[] = [];
      // A replayed number of such a visual replays the whole card: its other numbers and its own variables.
      const replayed = new Set((moment.restart_numbers ?? []).map(variableAlias));
      // Cards whose opening this moment's replay already plays (a replay naming two of a card's numbers fills it once).
      const reopened = new Set<CompiledVisual>();
      for (const number of moment.restart_numbers ?? []) {
        const mover = movers.get(number);
        const state = mover && moverStates.get(mover.visual);
        if (!mover && cardNumbers.has(number)) {
          // The card that moves this number is not drawn yet: there is nothing to restart (a card that reads its
          // numbers unbound has no variable for it, and OLL would refuse the lesson). Left out and recorded, as an
          // animation before its card is.
          replayed.delete(variableAlias(number));
          viewAdjustments.push({ section: sectionIndex, reason: "restart_before_card", detail: `${momentPath}.restart_numbers: number ${number} is replayed before the card that moves it is drawn; left out` });
          continue;
        }
        if (!mover || !state) continue;
        state.now = [...state.start];
        // A card that binds none of its numbers replays its own variables only (they are not declared).
        for (const other of mover.visual.mover!.numbers) {
          if (mover.visual.mover!.unbound) replayed.delete(variableAlias(other));
          else replayed.add(variableAlias(other));
        }
        for (const variable of mover.visual.variables ?? []) replayed.add(variable.as);
        // The replay resets the card's variables to their written start; a card drawn in another state fills again,
        // once however many of its numbers the replay names.
        if (!reopened.has(mover.visual)) {
          reopened.add(mover.visual);
          actions.push(...(mover.visual.mover!.opening ?? []).map((action) => ({ ...action, ...actionWhen("before_speech") })));
        }
      }
      // A target on a card that starts it again (its recipe's `card_moves.restart`; the times-ten card's `start_unit`):
      // a replay of the card's own variables, from its start.
      for (const item of moment.actions) {
        if (item.action !== "card_move") continue;
        const slot = `${item.card.section}:${item.card.item}`;
        if (item.to !== recipeCardMoves(slotCapabilities.get(slot))?.restart) continue;
        const visual = slotVisuals.get(slot);
        if (!visual?.card) continue;
        cardSteps.set(visual, 0);
        for (const variable of visual.card.replay) replayed.add(variable);
        cardMovesPlayed.push({ section: sectionIndex, moment: momentIndex, card: { ...item.card }, target: item.to, step: 0 });
      }
      // This moment's animations of such a visual are one teaching step: applied lowest place first, and
      // played where the first of them stands. Worked out at that first animation, so a card drawn earlier
      // in the same moment can move in it.
      const moved = new Set<CompiledVisual>();
      // A card written in this moment, and the phase of its write: its moves play no earlier than it (OLL plays
      // before, during and after speech in turn), so a demonstration never moves a card before it is drawn (#184).
      const writtenHere = new Map<CompiledVisual, unknown>();
      // An animation left out because its card is drawn in a later section (below).
      let leftOut = false;
      const playMoves = (visual: CompiledVisual, capability: LessonPlanVisualContent["capability"]): AuthoringAction[] => {
        const state = moverStates.get(visual)!;
        const animations = moment.actions.flatMap((item, offset) => (item.action === "animate" && movers.get(item.number)?.visual === visual
          ? [{ offset, position: movers.get(item.number)!.position, to: item.end_value, timing: item.timing }] : []));
        const result = RECIPE_HOOKS[capability]!.number_moves!.moves(state.now, animations);
        if ("refused" in result) {
          const at = animations.find((animation) => animation.position === result.refused.position)!;
          // Named by the card's recipe, so a section whose repairs are spent on it can lose that card, not the
          // lesson (BT-31, check 4: two piles to compare, moved as one; Coach #170).
          fail("LESSON_PLAN_NUMBER_NOT_DRAWABLE", `${momentPath}.actions[${at.offset}].end_value`, result.refused.reason, capability);
        }
        // An animation the card leaves out (a number it never moves) is recorded, each at its own offset; the rest
        // play, at the timing of the first that plays (review of #188).
        const left = new Set<number>();
        for (const ignored of result.ignored ?? []) {
          const at = ignored.index !== undefined ? animations[ignored.index]! : animations.find((animation) => animation.position === ignored.position)!;
          left.add(at.offset);
          viewAdjustments.push({ section: sectionIndex, reason: "animation_left_out", detail: `${momentPath}.actions[${at.offset}]: ${ignored.reason}; left out` });
        }
        const playing = animations.filter((animation) => !left.has(animation.offset));
        const timed = playing[0] ?? animations[0]!;
        state.now = result.steps.at(-1)?.to ?? state.now;
        const PHASES = ["before_speech", "during_speech", "after_speech"];
        const phase = (timing: unknown) => PHASES.indexOf(String(timing ?? "during_speech"));
        const written = writtenHere.has(visual) ? writtenHere.get(visual) : undefined;
        const when = actionWhen(writtenHere.has(visual) && phase(written) > phase(timed.timing) ? written ?? "during_speech" : timed.timing);
        // What the moment can still hold: OLL's 24 actions in a beat, less what it has and what is to come.
        const first = animations[0]!.offset;
        const room = 24 - actions.length - moment.actions.slice(first + 1).filter((item) => !(item.action === "animate" && movers.get(item.number)?.visual === visual)).length;
        const played = visual.mover!.play(result.steps, room).map((action) => ({ ...action, ...when }));
        // An animation to the value already shown changes nothing: the moment still looks at the card.
        return played.length ? played : [{ do: "focus", targets: [visual.whole], intent: compileText(plan, "继续观察已有的同一画面"), ...when } as AuthoringAction];
      };
      let boardItemIndex = 0;
      let connectionIndex = 0;
      let groupIndex = 0;
      // A card's sets compile in the order OLL applies them (by phase, then as written), and a set that re-expresses a
      // card's other values goes ahead of their sets in its phase (a hundred grid's unit before its shaded: OLL decision
      // 0037 amendment 1), recorded; every other action keeps its place.
      const createdHere = (section: number, slot: number) => section === sectionIndex
        ? (moment.actions.find((each) => each.action === "create" && each.kind === "visual" && each.reusable_item === slot)?.content as LessonPlanVisualContent | undefined)?.capability
        : undefined;
      const writtenPhase = (section: number, slot: number) => {
        const write = section === sectionIndex ? moment.actions.find((each) => each.action === "create" && each.reusable_item === slot) : undefined;
        return write ? ["before_speech", "during_speech", "after_speech"].indexOf(String((write as { timing?: unknown }).timing ?? "during_speech")) : -1;
      };
      const compileOrder = setFirstOrder(moment.actions as never, (section, slot) => slotCapabilities.get(`${section}:${slot}`) ?? createdHere(section, slot), writtenPhase);
      for (const { offset, before } of compileOrder.moved) {
        const set = moment.actions[offset] as { parameter?: string; card: { section: number; item: number } };
        viewAdjustments.push({ section: sectionIndex, reason: "set_reordered", detail: `${momentPath}.actions[${offset}]: the set of ${set.parameter} on the card of section ${set.card.section}, item ${set.card.item} applies before actions[${before}]: the card's other values written in this moment are in its new terms` });
      }
      // A set the card took together with the re-expressing set before it (count first, below): already compiled.
      const takenWithSwitch = new Set<number>();
      // The values a switch set earlier in this moment re-expressed on its card (`ROUTE_B_SET_FIRST`), by card and name.
      const reExpressedHere = new Set<string>();
      compileOrder.order.forEach((actionOffset) => {
        if (takenWithSwitch.has(actionOffset)) return;
        const item = moment.actions[actionOffset]!;
        const actionPath = `${momentPath}.actions[${actionOffset}]`;
        if (item.action === "create") {
          boardItemIndex += 1;
          const alias = `section-${pad(sectionIndex)}-moment-${pad(momentIndex)}-item-${pad(boardItemIndex)}`;
          const placement = place(item.placement, `${actionPath}.placement`, reference);
          if (item.kind === "visual") {
            const visualContent = item.content as LessonPlanVisualContent;
            // A card whose rows stand in for other fractions cannot show the question (A3, owner 2026-12-18): a strip
            // labelled with a fraction of another value than its own ("近似对比 11/111" on a 1/10 strip, Q4) has the card
            // write "1/11 < 1/10" as if it were the question's, with reveal off too, at one tick of the learner's 写出答案.
            // The card goes as a card limit does, never asked to be written again (LESSON_PLAN_CARD_LIMIT).
            const standIns = standInRows(visualContent);
            if (standIns.length) {
              fail(LESSON_PLAN_CARD_LIMIT, `${actionPath}.content.parameters`, `the ${ROUTE_B_NAMES[visualContent.capability as RouteBComponent] ?? visualContent.capability} card draws each row's own fraction and cannot show the fractions its rows stand for: ${standIns.join("; ")}`, visualContent.capability);
            }
            const identity = normalizedVisualIdentity(visualContent);
            // A card moved by targets on it (`card_moves`: the times-ten and trade cards) states its own question in every
            // create, and the outline plans each one as its own course visual (its slot): it is always drawn as its own
            // card, never merged into an earlier card that states the same question (review of #215: a second card stated
            // as the question became a focus on the first, and section 2's targets played the question's own columns).
            // A route B component card is its own card too: the lesson's sets name its slot and change it, so a later call
            // that writes the same arguments is a new card, never a focus on one an earlier set may have changed (review
            // of #246).
            const ownCard = Number.isInteger(item.reusable_item)
              && (recipeCardMoves(visualContent.capability) !== undefined || isRouteBCapability(visualContent.capability));
            const existing = ownCard ? undefined : reusableVisuals.get(identity);
            // A route B comparison must differ from a card of the same component as that card is now, after the sets that
            // played (review of #246, round 2): its first state beside the changed card is a comparison; the same state is not.
            const sameRouteBCard = item.distinct_visual && isRouteBCapability(visualContent.capability)
              && [...componentCards.values()].some((entry) => entry.capability === visualContent.capability
                && canonicalJson(entry.card.args) === canonicalJson(callComponent({ component: visualContent.capability, args: (visualContent.parameters ?? {}) as JsonObject }).args));
            if (item.distinct_visual && (existing || sameRouteBCard)) {
              fail(
                "LESSON_PLAN_COURSE_VISUAL",
                `${actionPath}.content.parameters`,
                "an explicit comparison must differ in teaching content, not only in title, viewport, camera, color, sampling, or layout",
              );
            }
            const visual = existing
              ?? (() => {
                const compiledVisual = compileVisual(alias, visualContent, item.role, placement, plan, `${actionPath}.content.parameters`);
                for (const adjustment of compiledVisual.adjustments ?? []) viewAdjustments.push({ section: sectionIndex, ...adjustment });
                return reuseCompiledVisual(compiledVisual);
              })();
            if (existing) {
              actions.push({
                do: "focus",
                targets: [existing.whole],
                intent: compileText(plan, "继续观察已有的同一画面"),
                ...actionWhen(item.timing),
              });
            } else {
              if (!reusableVisuals.has(identity)) reusableVisuals.set(identity, visual);
              for (const variable of visual.variables ?? []) if (!visualVariables.has(variable.as)) visualVariables.set(variable.as, variable);
              actions.push(...[...visual.actions, ...(visual.mover?.opening ?? [])].map((action) => ({ ...action, ...actionWhen(item.timing) })));
              writtenHere.set(visual, item.timing);
              if (visual.mover && RECIPE_HOOKS[visualContent.capability]?.number_moves) {
                const start = visual.mover.numbers.map((number) => plan.numbers![number - 1]!.initial);
                const drawnWith = section.moments.slice(momentOffset).flatMap((each) => each.actions);
                const state = RECIPE_HOOKS[visualContent.capability]!.number_moves!.state(start, visualContent, drawnWith);
                moverStates.set(visual, { start: state, now: [...state] });
                visual.mover.numbers.forEach((number, index) => movers.set(number, { visual, capability: visualContent.capability, position: index }));
                if (visual.mover.unbound) for (const number of visual.mover.numbers) unboundNumbers.add(number);
              }
            }
            if (Number.isInteger(item.reusable_item)) {
              slotVisuals.set(`${sectionIndex}:${item.reusable_item}`, visual);
              slotCapabilities.set(`${sectionIndex}:${item.reusable_item}`, visualContent.capability);
              if (!existing && isRouteBCapability(visualContent.capability)) {
                const card = callComponent({ component: visualContent.capability, args: (visualContent.parameters ?? {}) as JsonObject });
                componentCards.set(`${sectionIndex}:${item.reusable_item}`, {
                  slot: { section: sectionIndex, item: item.reusable_item! }, alias: visual.whole, capability: visualContent.capability, card,
                });
                noteOpeningSettled(sectionIndex, actionPath, visualContent.capability, (visualContent.parameters ?? {}) as Record<string, unknown>, card);
              }
            }
            if (visual.card && !existing) cardSteps.set(visual, 0);
            wholeTargets.set(alias, visual.whole);
            partTargets.set(alias, visual.parts);
            if (visual.primaryScene) primaryScenes.set(alias, visual.primaryScene);
          } else {
            actions.push({
              do: "write",
              as: alias,
              kind: item.kind,
              role: item.role,
              content: compilePlainContent(item.kind, item.content, options, `${actionPath}.content`, (adjustment) => viewAdjustments.push({ section: sectionIndex, ...adjustment })),
              place: placement,
              ...actionWhen(item.timing),
            });
            if (item.kind === "sandbox_widget") widgetAlias = alias;
            wholeTargets.set(alias, alias);
          }
        } else if (item.action === "widget_state") {
          if (!widgetAlias) fail("LESSON_PLAN_SANDBOX_WIDGET", actionPath, "Write sandbox_widget before widget_state.");
          actions.push({
            do: "set", target: `${widgetAlias}.state`, value: item.state,
            ...(item.duration_intent ? { duration_intent: item.duration_intent } : {}),
            ...actionWhen(item.timing),
          });
        } else if (item.action === "revise") {
          const target = reference(`${actionPath}.reference`);
          if (item.kind === "visual" || (item.content as LessonPlanVisualContent).capability) {
            // A recipe that declares `revised_by_program` draws its card's next step as a revision: the content
            // compiles as a create would, and the revision carries the whole card (OLL 0021 amendment 2).
            const visualContent = item.content as LessonPlanVisualContent;
            if (!recipeDeclares(visualContent.capability, "revised_by_program")) {
              fail("LESSON_PLAN_COMPILER_UNSUPPORTED_REVISION", `${actionPath}.content`, "visual capability revision is not in the first compiler batch");
            }
            const compiled = compileVisual(target, visualContent, "main_visual", { relation: "new_region" } as ReturnType<typeof place>, plan, `${actionPath}.content.parameters`);
            const write = compiled.actions.length === 1 && compiled.actions[0]!.do === "write" ? compiled.actions[0] as { content: Record<string, unknown> } : undefined;
            if (!write || write.content.bindings !== undefined || compiled.variables?.length) {
              fail("LESSON_PLAN_COMPILER_UNSUPPORTED_REVISION", `${actionPath}.content`, "a revised card is one fixed card, with no slider");
            }
            actions.push({ do: "revise", target, content: write!.content, reason: item.reason, ...actionWhen(item.timing) } as AuthoringAction);
            return;
          }
          const content = item.content as LessonPlanBoardContent;
          actions.push({
            do: "revise", target,
            content: compilePlainContent(item.kind, content, options, `${actionPath}.content`, (adjustment) => viewAdjustments.push({ section: sectionIndex, ...adjustment })),
            reason: item.reason, ...actionWhen(item.timing),
          });
        } else if (item.action === "emphasize") {
          actions.push({ do: "emphasize", target: reference(`${actionPath}.reference`), emphasis: item.emphasis, ...actionWhen(item.timing) });
        } else if (item.action === "connect") {
          connectionIndex += 1;
          const alias = `section-${pad(sectionIndex)}-moment-${pad(momentIndex)}-connection-${pad(connectionIndex)}`;
          actions.push({
            do: "connect", as: alias,
            from: reference(`${actionPath}.from_ref`),
            to: reference(`${actionPath}.to_ref`),
            relation: item.relation,
            ...(item.label ? { label: item.label } : {}),
            ...actionWhen(item.timing),
          });
          wholeTargets.set(alias, alias);
        } else if (item.action === "group") {
          groupIndex += 1;
          const alias = `section-${pad(sectionIndex)}-moment-${pad(momentIndex)}-group-${pad(groupIndex)}`;
          actions.push({
            do: "group", as: alias, role: item.role, label: item.label,
            members: item.members.map((_member, index) => reference(`${actionPath}.members[${index}]`)),
            ...actionWhen(item.timing),
          });
          wholeTargets.set(alias, alias);
        } else if (item.action === "focus") {
          actions.push({
            do: "focus",
            targets: item.references.map((_item, index) => reference(`${actionPath}.references[${index}]`)),
            intent: item.intent,
            ...actionWhen(item.timing),
          });
        } else if (item.action === "point_at") {
          actions.push({ do: "point", target: reference(`${actionPath}.reference`), ...actionWhen(item.timing) });
        } else if (item.action === "teacher_expression") {
          actions.push({ do: "expression", expression: item.expression, ...actionWhen(item.timing) });
        } else if (item.action === "card_move") {
          const visual = slotVisuals.get(`${item.card.section}:${item.card.item}`);
          if (!visual?.card) {
            // No such card is on the board (it is drawn later, or the slot holds another picture): nothing to move.
            viewAdjustments.push({ section: sectionIndex, reason: "card_move_left_out", detail: `${actionPath}: no card drawn in section ${item.card.section}, item ${item.card.item} moves by targets; left out` });
            leftOut = true;
            return;
          }
          const PHASES = ["before_speech", "during_speech", "after_speech"];
          const phase = (timing: unknown) => PHASES.indexOf(String(timing ?? "during_speech"));
          const written = writtenHere.get(visual);
          const when = actionWhen(writtenHere.has(visual) && phase(written) > phase(item.timing) ? written ?? "during_speech" : item.timing);
          if (item.to === recipeCardMoves(slotCapabilities.get(`${item.card.section}:${item.card.item}`))?.restart) {
            // The replay is the moment's start (above); the moment looks at the card.
            actions.push({ do: "focus", targets: [visual.whole], intent: compileText(plan, "继续观察已有的同一画面"), ...when } as AuthoringAction);
            return;
          }
          const from = cardSteps.get(visual) ?? 0;
          const to = visual.card.stepOf(from, item.to);
          if (to <= from) {
            // The card already shows the target: nothing to play, recorded; the moment looks at the card.
            viewAdjustments.push({ section: sectionIndex, reason: "card_target_reached", detail: `${actionPath}: the card already shows ${item.to}; nothing to play` });
            actions.push({ do: "focus", targets: [visual.whole], intent: compileText(plan, "继续观察已有的同一画面"), ...when } as AuthoringAction);
            return;
          }
          cardSteps.set(visual, to);
          cardMovesPlayed.push({ section: sectionIndex, moment: momentIndex, card: { ...item.card }, target: item.to, step: to });
          actions.push(...visual.card.play(from, to).map((action) => ({ ...action, ...when })));
        } else if (item.action === "set") {
          // A parameter of a component card (route B trial): OLL's own check decides whether the card takes it, and the
          // set passes to OLL as written. A fault names the card's component, so the picture can be withdrawn.
          const entry = componentCards.get(`${item.card.section}:${item.card.item}`);
          if (!entry) {
            viewAdjustments.push({ section: sectionIndex, reason: "set_left_out", detail: `${actionPath}: no component card drawn in section ${item.card.section}, item ${item.card.item}; left out` });
            leftOut = true;
            return;
          }
          // The value is in the field the parameter's type names (the signature's type, never a guess from the value).
          const type = routeBParameterType(entry.capability, item.parameter);
          if (!type) fail("LESSON_PLAN_COMPONENT_SET", `${actionPath}.parameter`, `'${item.parameter}' is no parameter of ${ROUTE_B_NAMES[entry.capability]} the lesson can set`, entry.capability);
          // A control the request never offers a set (OLL decision 0042 §20: the balance's value, takes and division): it
          // reaches here only from a provider that does not hold to the schema; named as what it is.
          const model = routeBDefinition(entry.capability).signature.find((parameter) => parameter.name === String(item.parameter).split(".")[0])?.model;
          if (model && model !== "sets") fail("LESSON_PLAN_COMPONENT_SET", `${actionPath}.parameter`, `'${item.parameter}' of ${ROUTE_B_NAMES[entry.capability]} is ${model === "target" ? "a practice target only" : "the learner's alone"}, never a lesson's set`, entry.capability);
          const field = ROUTE_B_VALUE_FIELDS[type];
          const read = routeBWrittenAt(type, item as unknown as Record<string, unknown>);
          const value = read.value;
          if (value === undefined) fail("LESSON_PLAN_COMPONENT_SET", `${actionPath}.${field}`, `'${item.parameter}' is a ${type}: its value is written in ${field}`, entry.capability);
          if (read.field !== field && read.field === "choice" && type === "exact") viewAdjustments.push({ section: sectionIndex, reason: "number_text_in_choice", detail: `${actionPath}: the number for '${item.parameter}' was written in choice ("${String(value)}"); read as the number written as text` });
          if (read.field !== field && type === "integer") viewAdjustments.push({ section: sectionIndex, reason: "whole_number_as_text", detail: `${actionPath}: the whole number for '${item.parameter}' was written as text in ${read.field} ("${String(value)}"); read as ${String(value)}` });
          const PHASES = ["before_speech", "during_speech", "after_speech"];
          const phase = (timing: unknown) => PHASES.indexOf(String(timing ?? "during_speech"));
          const visual = slotVisuals.get(`${item.card.section}:${item.card.item}`);
          const written = visual ? writtenHere.get(visual) : undefined;
          const when = actionWhen(visual && writtenHere.has(visual) && phase(written) > phase(item.timing) ? written ?? "during_speech" : item.timing);
          const definition = routeBDefinition(entry.capability);
          // A set that re-expresses the card's other values (a hundred grid's unit) with a new value of one of them in the
          // same phase (the lesson writes that value in the new terms): when the card's present value has no whole form in
          // the new terms (35 hundredths in tenths), the new value goes first, written in the present terms by OLL's own
          // switch, and then the switch (owner 2026-12-09: a switch with its new count always plays; the count is never
          // kept in the old unit). The other order always works then: every tenth is a whole number of hundredths.
          const reExpressed = ROUTE_B_SET_FIRST[entry.capability as RouteBComponent]?.[String(item.parameter)];
          const phaseOf = (action: typeof item) => Math.max(phase((action as { timing?: unknown }).timing), writtenPhase(item.card.section, item.card.item));
          const partnerOffset = reExpressed ? compileOrder.order.slice(compileOrder.order.indexOf(actionOffset) + 1).find((other) => {
            const each = moment.actions[other]!;
            return each.action === "set" && each.card?.section === item.card.section && each.card?.item === item.card.item
              && reExpressed.includes(String(each.parameter)) && phaseOf(each) === phaseOf(item);
          }) : undefined;
          let alone: string | undefined;
          try { planLessonSet(definition, entry.card, item.parameter, value, (_at, message) => { throw new Error(message); }); } catch (error) { alone = (error as Error).message; }
          if (alone !== undefined && partnerOffset !== undefined) {
            const partner = moment.actions[partnerOffset]! as typeof item;
            const partnerType = routeBParameterType(entry.capability, partner.parameter);
            const partnerValue = partnerType ? routeBWrittenValue(partnerType, partner as unknown as Record<string, unknown>) : undefined;
            // The card's present value of the switch, its default when the lesson never wrote it.
            const before = entry.card.args[item.parameter] ?? definition.signature.find((each) => each.name === item.parameter)?.default;
            const countBefore = entry.card.args[partner.parameter];
            let first: unknown;
            try {
              const inNewTerms = callComponent({ component: entry.capability, args: { ...entry.card.args, [item.parameter]: value, [partner.parameter]: partnerValue } as JsonObject });
              first = planLessonSet(definition, inNewTerms, item.parameter, before).card.args[partner.parameter];
              const counted = planLessonSet(definition, entry.card, partner.parameter, first);
              const switched = planLessonSet(definition, counted.card, item.parameter, value);
              if (switched.card.args[partner.parameter] !== partnerValue) throw new Error("the switch does not give the value written with it");
              noteSetEffect(sectionIndex, actionPath, item.card, String(item.parameter), value, entry.card, switched.card);
              entry.card = switched.card;
            } catch { first = undefined; }
            if (first !== undefined) {
              takenWithSwitch.add(partnerOffset);
              viewAdjustments.push({ section: sectionIndex, reason: "set_reordered", detail: `${actionPath}: ${String(countBefore)} ${partner.parameter} (${String(before)}) on the card of section ${item.card.section}, item ${item.card.item} has no whole form in ${String(value)}, so the ${partner.parameter} of ${momentPath}.actions[${partnerOffset}] (${String(partnerValue)} ${String(value)}) applies first as ${String(first)} ${String(before)}, then the set of ${item.parameter}` });
              actions.push({ do: "set", target: `${entry.alias}.${partner.parameter}`, value: first, ...when } as AuthoringAction);
              actions.push({ do: "set", target: `${entry.alias}.${item.parameter}`, value, ...when } as AuthoringAction);
              return;
            }
          }
          const change = planLessonSet(definition, entry.card, item.parameter, value,
            (at, message) => fail("LESSON_PLAN_COMPONENT_SET", `${actionPath}.${at === "value" ? field : "parameter"}`, message, entry.capability));
          const slotKey = `${item.card.section}:${item.card.item}`;
          noteSetEffect(sectionIndex, actionPath, item.card, String(item.parameter), value, entry.card, change.card, reExpressedHere.has(`${slotKey}:${String(item.parameter)}`));
          for (const name of reExpressed ?? []) reExpressedHere.add(`${slotKey}:${name}`);
          entry.card = change.card;
          actions.push({ do: "set", target: `${entry.alias}.${item.parameter}`, value, ...when } as AuthoringAction);
        } else if (item.action === "card_add") {
          // Parts a moment adds to a figure on the board (decision 0030 amendment 1): the figure revised with them and
          // with every part added before, keeping its bindings.
          const visual = slotVisuals.get(`${item.card.section}:${item.card.item}`);
          if (!visual?.adder) {
            viewAdjustments.push({ section: sectionIndex, reason: "card_add_left_out", detail: `${actionPath}: no figure drawn in section ${item.card.section}, item ${item.card.item} takes added parts; left out` });
            leftOut = true;
            return;
          }
          // Never before the figure itself, when this moment writes it later in its speech (review of #228), as a card move.
          const PHASES = ["before_speech", "during_speech", "after_speech"];
          const phase = (timing: unknown) => PHASES.indexOf(String(timing ?? "during_speech"));
          const written = writtenHere.get(visual);
          const when = actionWhen(writtenHere.has(visual) && phase(written) > phase(item.timing) ? written ?? "during_speech" : item.timing);
          const added = visual.adder(item.parts as Record<string, unknown>, `${actionPath}.parts`);
          for (const detail of added.left_out) viewAdjustments.push({ section: sectionIndex, reason: "card_add_left_out", detail });
          // Added points settled to what OLL takes (step B), recorded as the figure's own are.
          for (const detail of added.settled ?? []) viewAdjustments.push({ section: sectionIndex, reason: "figure_point_settled", detail });
          if (added.left_out.length) leftOut = true;
          if (added.kept && Object.keys(added.kept).length) cardAddsKept.push({ section: sectionIndex, moment: momentIndex, card: { ...item.card }, parts: added.kept });
          actions.push(...added.actions.map((action) => ({ ...action, ...when }) as AuthoringAction));
        } else if (movers.has(item.number)) {
          const { visual, capability } = movers.get(item.number)!;
          if (!moved.has(visual)) {
            moved.add(visual);
            actions.push(...playMoves(visual, capability));
          }
        } else if (cardNumbers.has(item.number) && plan.sections.slice(sectionOffset + 1).some((later) => later.moments.some((each) => each.actions.some((action) => action.action === "create" && action.kind === "visual" && ((action.content as LessonPlanVisualContent).numbers ?? []).includes(item.number) && RECIPE_HOOKS[(action.content as LessonPlanVisualContent).capability]?.number_moves)))) {
          // The card that moves this number is drawn in a later section, which cannot repair this one: the
          // animation is left out and recorded, as it is while only this section exists (no visual shows the
          // number yet). The card then starts from its lesson numbers (review of #160, round 2).
          viewAdjustments.push({ section: sectionIndex, reason: "animation_before_card", detail: `${actionPath}: number ${item.number} is animated before the card that moves it is drawn; left out` });
          leftOut = true;
        } else if (cardNumbers.has(item.number)) {
          // The card that moves this number is drawn later in this section: a plain animation would change its
          // pile without its rules, and the mat would start at a wrong amount (review of #160: 96 drawn for 116).
          fail("LESSON_PLAN_NUMBER_NOT_DRAWABLE", `${actionPath}.end_value`, "this number belongs to a card that is drawn later: animate it in the moment that draws the card, after its create, or in a later moment");
        } else {
          actions.push({
            do: "animate", variable: variableAlias(item.number), value: item.end_value,
            ...(item.easing ? { easing: item.easing } : {}),
            ...(item.duration_intent ? { duration_intent: item.duration_intent } : {}),
            ...actionWhen(item.timing),
          });
        }
      });
      if (actions.length > 24 && moved.size) {
        fail("LESSON_PLAN_NUMBER_NOT_DRAWABLE", `${momentPath}.actions`, "this moment holds more than the board can play at once with its trades: make the second place's trade, or the pointing, in the next moment");
      }
      // A moment left with nothing but its sentence keeps it, with the neutral expression the section got
      // while it stood alone (a dead animation is replaced the same way when a section is first accepted),
      // so a section already playing does not change (review of #160, round 3).
      if (actions.length === 0 && leftOut) actions.push({ do: "expression", expression: "neutral", when: "after_speech" } as AuthoringAction);
      if (actions.length === 0) {
        fail("LESSON_PLAN_COMPILER_EMPTY_BEAT", `${momentPath}.actions`, "OLL requires at least one action per moment");
      }
      // A replayed number of a card written in this moment: the card opens fresh anyway, so the replay has nothing
      // to restart there (a number no variable carries would refuse the lesson at OLL).
      for (const number of moment.restart_numbers ?? []) {
        const mover = movers.get(number);
        if (mover && writtenHere.has(mover.visual)) {
          for (const other of mover.visual.mover!.numbers) replayed.delete(variableAlias(other));
          for (const variable of mover.visual.variables ?? []) replayed.delete(variable.as);
        }
      }
      includeWrittenCardsInFocus(actions);
      beats.push({
        key: `moment-${pad(momentIndex)}`,
        ...(replayed.size ? { start: { kind: "replay" as const, variables: [...replayed] } } : {}),
        // The model sometimes writes a formula placeholder (n1) in spoken or
        // written text; learners hear and read the number's own symbol.
        ...(moment.narration ? { say: namedNumbers(moment.narration, plan) } : {}),
        ...(moment.delivery ? { delivery: moment.delivery } : {}),
        actions,
      });
    });
    steps.push({ key: `section-${pad(sectionIndex)}`, purpose: section.purpose, beats });
  });

  const tasks: NonNullable<AuthoringLesson["lesson"]["tasks"]> = [];
  const reflections: NonNullable<AuthoringLesson["lesson"]["reflections"]> = [];
  const seenTaskSemantics = new Set<string>();
  /**
   * `dropped` records a success message the arithmetic check left out; it is kept only if the task is (a
   * duplicate is left out, and recorded as `duplicate_task`). A duplicate's message never moves to the kept task: it
   * was written for another prompt.
   */
  const addTask = (task: NonNullable<AuthoringLesson["lesson"]["tasks"]>[number], dropped?: CompiledLessonPlan["program_adjustments"][number], resolvedKey?: string): void => {
    // A card task (a held-back answer or a target) is the same task only where its card opens the same (owner
    // 2026-12-15): its key is that resolved state, never its written opening, so two answers after two targets, each with
    // no opening, stay two, and a target after the card was moved back is not read as the first.
    const semanticKey = resolvedKey !== undefined ? resolvedKey : JSON.stringify({
      allowed_operations: task.allowed_operations,
      completion: task.completion,
      // The numbers a card task opens on make it another question (OLL decision 0044); absent, the key is as before.
      opens_with: (task as { opens_with?: unknown }).opens_with,
    });
    if (seenTaskSemantics.has(semanticKey)) {
      // A task that does what an earlier one does is left out, and recorded (review of #205: a card's practice written
      // twice, in one section or again in a later one, went silently). A row a card adds after its task goes with it.
      const own = /^section-(\d+)-task-\d+$/u.exec(String(task.as));
      if (own) programAdjustments.push({ section: Number(own[1]), kind: "activity_removed", reason: "duplicate_task", task: String(task.as), detail: `${String(task.as)}: the same task as an earlier one; left out` });
      return;
    }
    if (dropped) programAdjustments.push(dropped);
    seenTaskSemantics.add(semanticKey);
    // A task that brings its own pile (the trading mat's slider) keeps it: the mat restarts whole, trays too.
    if (options.construction_rules === "explicit-v1" && task.completion.kind === "expression_target" && !task.start) {
      task.start = { kind: "practice", variables: task.allowed_operations.flatMap(operation =>
        operation.kind === "variable_change" ? [operation.variable] : []) };
    }
    tasks.push(task);
  };
  // The openings and targets of the practice tasks kept on each component card, in order: where the next task on it
  // opens (OLL decision 0032 amendment 3; decision 0044).
  const componentTargets = new Map<string, PracticeStep[]>();
  /**
   * The component cards a practice task left out at compile would have moved (OLL decision 0044 item 4, owner
   * 2026-12-15; only cards that hold answers back, see markIfMoved): a later practice task on such a card, a held-back
   * answer or a target, would open on a state its words did not assume, so it is left out too, recorded.
   */
  const cardsWithDroppedPractice = new Set<string>();
  // A card's state where a question opens, each signature number at its value or its default, by name: the same state
  // however the opening was written (in another order, a default written out, reached by a target or by an opening).
  const openedState = (card: ComponentCardState): Array<[string, unknown]> => {
    const definition = routeBDefinition(card.component as RouteBComponent);
    const args = card.args as Record<string, unknown>;
    const { parameters } = componentSignature(definition) as { parameters: Array<{ name: string; default?: unknown }> };
    return parameters.map((parameter): [string, unknown] => [parameter.name, args[parameter.name] ?? parameter.default ?? null])
      .sort(([left], [right]) => left.localeCompare(right));
  };
  // Where a card stands, on its numbers: the switches its answers hide (show_count, reveal) are off in any box, so they
  // say nothing about where the card is.
  const standingNumbers = (capability: RouteBComponent, card: ComponentCardState): string => {
    const hidden = new Set(routeBAnswerSwitches(capability));
    return JSON.stringify(openedState(card).filter(([name]) => !hidden.has(name)));
  };
  /**
   * One rule for every practice task left out (OLL decision 0044 item 4, owner 2026-12-15): it marks its card only on a
   * card that holds answers back, and only if it would have moved the card, its opening and target together, on the
   * card's numbers. `after` is where the card would stand with it; none (or one that cannot be read) cannot show the card
   * stayed, so it marks. A card with no answers keeps "one it cannot take goes alone": a target left out drops nothing
   * after it.
   */
  const markIfMoved = (entry: { alias: string; capability: RouteBComponent; card: ComponentCardState }, earlier: PracticeStep[], after?: () => ComponentCardState): boolean => {
    if (routeBAnswerFacts(entry.capability).length === 0) return false;
    let moved = true;
    if (after) {
      try { moved = standingNumbers(entry.capability, componentPracticeStart(entry.card, earlier)) !== standingNumbers(entry.capability, after()); } catch { /* unreadable: marked */ }
    }
    if (moved) cardsWithDroppedPractice.add(entry.alias);
    return moved;
  };
  // Each held-back answer kept, by its card, its answer and the card's state where it opens (owner 2026-12-15, A): the same
  // question written twice (an ask and a typed question naming the card's answer) is kept once.
  const keptAnswers = new Set<string>();
  /**
   * A card practice's opening as OLL takes it (decision 0044): each number in the field its parameter's type names, read
   * as a set's value is. One the card's component does not take leaves the task out, recorded, with the reason.
   */
  const openingOf = (capability: RouteBComponent, written: readonly Record<string, unknown>[] | undefined): PracticeOpening[] | string | undefined => {
    if (!written?.length) return undefined;
    const opening: PracticeOpening[] = [];
    for (const item of written) {
      const parameter = String(item.parameter);
      const type = routeBParameterType(capability, parameter);
      if (!type) return `'${parameter}' is no parameter of ${ROUTE_B_NAMES[capability]} a lesson sets`;
      const value = routeBWrittenAt(type, item).value;
      if (value === undefined) return `'${parameter}' is a ${type}: its value is written in ${ROUTE_B_VALUE_FIELDS[type]}`;
      opening.push({ parameter, value: value as PracticeOpening["value"] });
    }
    return opening;
  };
  plan.sections.forEach((section, sectionOffset) => {
    const sectionPath = `$lessonPlan.sections[${sectionOffset}]`;
    section.student_activities?.forEach((activity, activityOffset) => {
      const activityPath = `${sectionPath}.student_activities[${activityOffset}]`;
      if (activity.kind === "reflection") {
        const anchor = resolvedReference(`${activityPath}.reference`);
        const anchorTarget = wholeTargets.get(anchor.authoring_alias) ?? anchor.authoring_alias;
        reflections.push({
          as: `section-${pad(sectionOffset + 1)}-reflection-${pad(activityOffset + 1)}`,
          prompt: namedNumbers(activity.prompt, plan),
          ...(activity.answer === undefined ? {} : { answer: namedNumbers(activity.answer, plan) }),
          anchor: wholeTargets.get(anchor.authoring_alias) ?? anchor.authoring_alias,
          availability: { kind: "after_lesson" },
        });
        return;
      }
      // A success message whose arithmetic is false is dropped, never repaired (decision 0020; plan 3.6).
      const taskAlias = `section-${pad(sectionOffset + 1)}-task-${pad(activityOffset + 1)}`;
      let praise = activity.success_message ? namedNumbers(activity.success_message, plan) : undefined;
      // The check can only remove a message, never cost the lesson: if it fails, the message stays.
      // A task that asks for rounding to decimal places lets its message show results rounded to those places.
      // Whole-number rounding is left out: a bare "round" in a prompt ("Round 2: …") with a whole answer reads
      // as 0 places, and would let 7 ÷ 2 = 4 through.
      const asked = activity.kind === "numeric_answer" ? roundingPlaces(activity.prompt, String(activity.answer)) : undefined;
      const places = asked !== undefined && asked > 0 ? asked : undefined;
      let droppedPraise: CompiledLessonPlan["program_adjustments"][number] | undefined;
      let praiseClaims: ReturnType<typeof praiseArithmetic> | undefined;
      if (praise) {
        try { praiseClaims = praiseArithmetic(praise, { places }); } catch (error) {
          droppedPraise = { section: sectionOffset + 1, kind: "success_message_unchecked", reason: "praise_check_failed", task: taskAlias, detail: `${taskAlias} (${activityPath}.success_message): ${String((error as Error)?.message ?? error).slice(0, 200)}` };
        }
      }
      if (praiseClaims?.verdict === "false") {
        const wrong = praiseClaims.claims.filter((claim) => !claim.holds).map((claim) => claim.text).join("; ");
        droppedPraise = { section: sectionOffset + 1, kind: "success_message_removed", reason: "praise_false_arithmetic", task: taskAlias, detail: `${taskAlias} (${activityPath}.success_message): ${wrong}` };
        praise = undefined;
      }
      const common = {
        as: taskAlias,
        prompt: namedNumbers(activity.prompt, plan),
        availability: { kind: "after_lesson" as const },
        // A card task has no hints (owner, 2026-12-08, A: the program marks the control it changes), even from a plan
        // written before that holds some; nor a held-back answer (OLL decision 0044: the words beside the box say what).
        ...(activity.kind === "component_target" || activity.kind === "component_answer" ? {} : {
          hints: (activity.hints ?? []).map(hint => namedNumbers(hint, plan)),
          ...(activity.hint_after_attempts ? { hint_after_attempts: activity.hint_after_attempts } : {}),
        }),
        ...(praise ? { success_message: praise } : {}),
      };
      if (activity.kind === "component_target") {
        if (options.hold_component_targets) return;
        // A practice target on a component card (Phase 2A; OLL decision 0032 amendment 3): the value is in the field the
        // parameter's type names, and OLL's own check, on the card where the task opens (the lesson's last values with
        // the earlier targets on it), decides whether it becomes a task. One it cannot take goes alone, recorded.
        const entry = componentCards.get(`${activity.card.section}:${activity.card.item}`);
        const leaveOut = (reason: string, detail: string, after?: () => ComponentCardState) => {
          if (entry) markIfMoved(entry, componentTargets.get(entry.alias) ?? [], after);
          programAdjustments.push({ section: sectionOffset + 1, kind: "activity_removed", reason, task: taskAlias, detail: `${taskAlias} (${activityPath}): ${detail}` });
        };
        if (!entry) { leaveOut("component_target_not_on_card", `no component card drawn in section ${activity.card.section}, item ${activity.card.item}`); return; }
        // A card an earlier left-out task would have moved (OLL decision 0044 item 4, owner 2026-12-15): a target on it
        // would open where its words did not assume, so it goes too, recorded, as a held-back answer does.
        if (cardsWithDroppedPractice.has(entry.alias)) {
          leaveOut("component_target_after_dropped", `an earlier practice task on this card was left out, so the card would not open where this target's words assume`);
          return;
        }
        const type = routeBParameterType(entry.capability, activity.parameter);
        if (!type) { leaveOut("component_target_parameter", `'${activity.parameter}' is no parameter of ${ROUTE_B_NAMES[entry.capability]} the learner can set`); return; }
        // The learner's alone (OLL decision 0042 §20: the balance's takes and division): never a target the request names.
        // A lesson's set only (OLL decision 0043 §8: chance's trials, sample_space's steps, venn's placed): not a target either.
        const targetModel = routeBDefinition(entry.capability).signature.find((parameter) => parameter.name === activity.parameter.split(".")[0])?.model;
        if (targetModel === "none" || targetModel === "sets") { leaveOut("component_target_parameter", `'${activity.parameter}' of ${ROUTE_B_NAMES[entry.capability]} is ${targetModel === "sets" ? "a lesson's set only" : "the learner's alone"}, not a practice target`); return; }
        const field = ROUTE_B_VALUE_FIELDS[type];
        const read = routeBWrittenAt(type, activity as unknown as Record<string, unknown>);
        const value = read.value as typeof activity.number;
        if (value === undefined) { leaveOut("component_target_value", `'${activity.parameter}' is a ${type}: its value is written in ${field}`); return; }
        if (read.field !== field && type === "integer") programAdjustments.push({ section: sectionOffset + 1, kind: "component_target_converted", reason: "whole_number_as_text", task: taskAlias, detail: `${taskAlias} (${activityPath}): the whole number for '${activity.parameter}' was written as text in ${read.field} ("${String(value)}"); read as ${String(value)}` });
        if (read.field !== field && read.field === "choice" && type === "exact") programAdjustments.push({ section: sectionOffset + 1, kind: "component_target_converted", reason: "number_text_in_choice", task: taskAlias, detail: `${taskAlias} (${activityPath}): the number for '${activity.parameter}' was written in choice ("${String(value)}"); read as the number written as text` });
        const earlier = componentTargets.get(entry.alias) ?? [];
        // The question's numbers the card opens on (OLL decision 0044), checked by OLL as one state.
        const opening = openingOf(entry.capability, activity.opens_with as unknown as Record<string, unknown>[] | undefined);
        if (typeof opening === "string") { leaveOut("component_opening", opening); return; }
        let start: ComponentCardState;
        try { start = componentPracticeStart(entry.card, opening ? [...earlier, { opens_with: opening }] : earlier); }
        catch (error) { leaveOut("component_opening", (error as Error).message); return; }
        // A target on a value a unit re-expresses (a hundred grid's shaded; option A, owner 2026-12-08) states the unit
        // its number counts in; the program converts it, with OLL's own switch, to the card's unit where the task opens.
        let target = value;
        const term = routeBTargetTerm(entry.capability, activity.parameter);
        if (term) {
          const writtenTerm = (activity as unknown as Record<string, unknown>)[term];
          const stated = writtenTerm === undefined ? routeBImpliedTargetTerm(entry.capability, term, start) : writtenTerm;
          const definition = routeBDefinition(entry.capability);
          const shown = start.args[term] ?? definition.signature.find((parameter) => parameter.name === term)?.default;
          if (typeof stated !== "string") { leaveOut("component_target_term", `a target on '${activity.parameter}' of ${ROUTE_B_NAMES[entry.capability]} states in '${term}' what its number counts`); return; }
          if (stated !== shown) {
            try {
              const written = callComponent({ component: entry.capability, args: { ...start.args, [term]: stated, [activity.parameter]: value } as JsonObject });
              target = planLessonSet(definition, written, term, shown).card.args[activity.parameter] as typeof value;
            } catch (error) { leaveOut("component_target_term", `'${activity.parameter}' ${String(value)} in ${stated}: ${(error as Error).message}`); return; }
            programAdjustments.push({ section: sectionOffset + 1, kind: "component_target_converted", reason: "component_target_converted", task: taskAlias, detail: `${taskAlias} (${activityPath}): '${activity.parameter}' ${String(value)} in ${stated} is ${String(target)} in ${String(shown)}, the card's ${term} where the task opens` });
          }
        }
        const verdict = checkComponentTarget(start, activity.parameter, target);
        if (verdict !== true) {
          // A target the card already shows would leave it where it opens: it moved the card only by its own opening. Any
          // other the card cannot take cannot show the card stayed.
          leaveOut(`component_target_${verdict.code}`, verdict.reason, verdict.code === "already" ? () => start : undefined);
          return;
        }
        const before = tasks.length;
        addTask({
          ...common,
          allowed_operations: [{ kind: "parameter_change", node: entry.alias, parameter: activity.parameter }],
          ...(opening ? { opens_with: opening } : {}),
          completion: { kind: "component_target", node: entry.alias, parameter: activity.parameter, value: target },
        } as unknown as NonNullable<AuthoringLesson["lesson"]["tasks"]>[number], droppedPraise,
        // On a card that holds answers back its key is the state it opens on; a target-only card keeps its written key, as
        // before (owner 2026-12-15: no change on those cards).
        routeBAnswerFacts(entry.capability).length > 0
          ? JSON.stringify({ component_target: [entry.alias, activity.parameter, target, standingNumbers(entry.capability, start)] }) : undefined);
        // The same target where the card opens the same, left out: its opening and target together are where it would
        // have left the card (split 2, then split 2 again opening on split 1: the card stays on split 2, unmarked).
        const step: PracticeStep = { ...(opening ? { opens_with: opening } : {}), target: { parameter: activity.parameter, value: target } } as PracticeStep;
        if (tasks.length === before) markIfMoved(entry, earlier, () => componentPracticeStart(entry.card, [...earlier, step]));
        if (tasks.length > before) {
          componentTargets.set(entry.alias, [...earlier, step]);
          // Its invitation joins the section's last narration only now that it is a task (owner, 2026-12-07, C(a)).
          // One that would take the line past what OLL says in one beat goes alone, recorded; the task stays.
          if (activity.invitation) {
            const beat = steps[sectionOffset]?.beats.at(-1);
            const said = beat ? joinSpoken(beat.say, namedNumbers(activity.invitation, plan)) : undefined;
            if (beat && said!.length <= SAY_MAX) beat.say = said;
            else programAdjustments.push({ section: sectionOffset + 1, kind: "invitation_removed", reason: "invitation_too_long", task: taskAlias, detail: `${taskAlias} (${activityPath}.invitation): the section's last line with it would pass ${SAY_MAX} characters; the task is kept without it` });
          }
        }
        return;
      }
      if (activity.kind === "component_answer") {
        if (options.hold_component_targets) return;
        // A value the card holds back, typed by the learner (OLL decision 0044): OLL reads the answer from the card where
        // the task opens (the lesson's last values, the earlier tasks' openings and targets on it, then its own opening)
        // and decides whether it becomes a task. One it cannot take goes alone, recorded.
        const entry = componentCards.get(`${activity.card.section}:${activity.card.item}`);
        // An answer left out changes where later tasks on the card open only by its opening: one without leaves the card
        // where it was (review of the to_ten guard), and one whose opening is where the card already stands leaves it
        // there too (owner 2026-12-15); one whose opening cannot be read cannot show the card stayed.
        const opensCard = Boolean((activity.opens_with as unknown[] | undefined)?.length);
        let opensAt: (() => ComponentCardState) | undefined;
        const leaveOut = (reason: string, detail: string) => {
          if (entry && opensCard) markIfMoved(entry, componentTargets.get(entry.alias) ?? [], opensAt);
          programAdjustments.push({ section: sectionOffset + 1, kind: "activity_removed", reason, task: taskAlias, detail: `${taskAlias} (${activityPath}): ${detail}` });
        };
        if (!entry) { leaveOut("component_answer_not_on_card", `no component card drawn in section ${activity.card.section}, item ${activity.card.item}`); return; }
        if (cardsWithDroppedPractice.has(entry.alias)) {
          leaveOut("component_answer_after_dropped", `an earlier practice task on this card was left out, so the card would not open where this question's words assume`);
          return;
        }
        const opening = openingOf(entry.capability, activity.opens_with as unknown as Record<string, unknown>[] | undefined);
        if (typeof opening === "string") { leaveOut("component_opening", opening); return; }
        const earlier = componentTargets.get(entry.alias) ?? [];
        if (opening) opensAt = () => componentPracticeStart(entry.card, [...earlier, { opens_with: opening }]);
        let opened: ReturnType<typeof componentAnswerStart>;
        try { opened = componentAnswerStart(entry.card, earlier, opening, activity.ask); }
        catch (error) {
          const path = (error as { path?: unknown }).path;
          leaveOut(typeof path === "string" && path.startsWith("fact") ? "component_answer_fact" : "component_opening", (error as Error).message);
          return;
        }
        // A question already asked on this card where it opens the same: left out, recorded. If its opening would have
        // moved the card (owner 2026-12-15: 1/2, 1/3, 1/2 again, then a recut), the card is marked, so a later question on
        // it is not read on a state its words did not assume (a target reads the mark too);
        // one opening where the card already is leaves it unmarked.
        const answerKey = JSON.stringify([entry.alias, activity.ask, openedState(opened.card)]);
        if (keptAnswers.has(answerKey)) {
          // Compared on the card's numbers: the switches its answers hide are off in any box, not where the card stands.
          const moves = markIfMoved(entry, earlier, () => opened.card);
          programAdjustments.push({ section: sectionOffset + 1, kind: "activity_removed", reason: "component_answer_duplicate", task: taskAlias, detail: `${taskAlias} (${activityPath}): the same question as an earlier one on this card (${activity.ask}, opening on the same numbers)${moves ? "; its opening would have moved the card, so later practice tasks on it are left out" : ""}` });
          return;
        }
        const before = tasks.length;
        addTask({
          ...common,
          anchor: entry.alias,
          ...(opening ? { opens_with: opening } : {}),
          allowed_operations: [{ kind: "answer_entry" }],
          completion: { kind: "component_answer", node: entry.alias, fact: activity.ask },
        } as unknown as NonNullable<AuthoringLesson["lesson"]["tasks"]>[number], droppedPraise, JSON.stringify({ component_answer: answerKey }));
        if (tasks.length === before && opening) markIfMoved(entry, earlier, () => opened.card);
        if (tasks.length > before) keptAnswers.add(answerKey);
        if (tasks.length > before && opening) componentTargets.set(entry.alias, [...earlier, { opens_with: opening }]);
        return;
      }
      if (activity.kind === "card_practice") {
        // The learner's practice on a card: the card builds the task from its own fields (as its recipe declares them,
        // `card_practice.properties`; the times-ten card's amount and unit); a practice it cannot set goes alone,
        // recorded, never the lesson. The goal and hints are checked for the answer: the learner reads them before
        // finding it. The praise is not (the paid run on d1e16fd, 2026-11-28: "5 tenths is equal to 50 hundredths" cost
        // 9 of 22 times-ten practices): it shows on the practice's last step, the card's answer row or the tap that
        // ends it, where saying the answer is right; praise that states something false goes alone, recorded.
        const slot = `${activity.card.section}:${activity.card.item}`;
        const visual = slotVisuals.get(slot);
        const fields = cardPracticeFields(slotCapabilities.get(slot), activity);
        const own = visual?.card?.practice
          ? visual.card.practice(fields, [activity.prompt, ...activity.hints])
          : { drop: `no card drawn in section ${activity.card.section}, item ${activity.card.item} takes a practice`, reason: "practice_not_on_card" };
        if ("drop" in own) {
          programAdjustments.push({ section: sectionOffset + 1, kind: "activity_removed", reason: own.reason ?? "nothing_to_do_on_card", task: taskAlias, detail: `${taskAlias} (${activityPath}): ${own.drop}` });
          return;
        }
        // The card's own reading of the praise (the compare card: the wrong sign): a false claim drops the praise alone.
        const falseClaim = praise ? own.praiseFault?.(praise) : undefined;
        if (falseClaim) {
          droppedPraise = { section: sectionOffset + 1, kind: "success_message_removed", reason: "praise_states_false", task: taskAlias, detail: `${taskAlias} (${activityPath}.success_message): ${falseClaim}` };
          praise = undefined;
        }
        const { success_message: _onTheTap, ...tap } = common;
        const rows = own.then ?? [];
        const ended = (step: Record<string, unknown>) => (praise ? { ...step, success_message: praise } : step);
        addTask((rows.length ? { ...tap, ...own.task } : ended({ ...tap, ...own.task })) as unknown as NonNullable<AuthoringLesson["lesson"]["tasks"]>[number], droppedPraise);
        rows.forEach((extra, index) => {
          const row = {
            as: `${taskAlias}-${index + 2}`, availability: { kind: "after_lesson" as const }, hints: [...common.hints],
            ...(common.hint_after_attempts ? { hint_after_attempts: common.hint_after_attempts } : {}), ...extra,
          };
          addTask((index === rows.length - 1 ? ended(row) : row) as unknown as NonNullable<AuthoringLesson["lesson"]["tasks"]>[number]);
        });
        cardPracticesBuilt.push({ section: sectionOffset + 1, card: { ...activity.card }, fields });
        return;
      }
      if (activity.kind === "number_target") {
        const firstNumber = activity.number_controls[0]?.number;
        if (!firstNumber) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.number_controls`, "number task requires controls");
        const mover = movers.get(firstNumber);
        if (mover) {
          // The card's own task: "bring this number to a value" is done on the card, by its rules.
          // The mat's state when the lesson ends: every section's moves have been played by now.
          const end = moverStates.get(mover.visual)?.now ?? [];
          const own = mover.visual.mover!.task(mover.position, activity.value, end, [activity.prompt, ...activity.hints]);
          if ("refuse" in own) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.value`, own.refuse);
          if ("drop" in own) {
            programAdjustments.push({ section: sectionOffset + 1, kind: "activity_removed", reason: own.reason ?? "nothing_to_do_on_card", task: taskAlias, detail: `${taskAlias} (${activityPath}): ${own.drop}` });
            return;
          }
          addTask({ ...common, ...own.task } as unknown as NonNullable<AuthoringLesson["lesson"]["tasks"]>[number], droppedPraise);
          // What the card adds after its task (the place-value chart's row of parts): its own prompt, and the
          // hints the model wrote for the task, which are about the same number's places.
          own.then?.forEach((extra, index) => addTask({
            as: `${taskAlias}-${index + 2}`, availability: { kind: "after_lesson" as const }, hints: [...common.hints],
            ...(common.hint_after_attempts ? { hint_after_attempts: common.hint_after_attempts } : {}), ...extra,
          } as unknown as NonNullable<AuthoringLesson["lesson"]["tasks"]>[number]));
          return;
        }
        const practiceStart = PRACTICE_STARTS.get(activity);
        addTask({
          ...common,
          ...(practiceStart === undefined ? {} : {
            start: { kind: "practice" as const, variables: [variableAlias(firstNumber)], values: { [variableAlias(firstNumber)]: practiceStart } },
          }),
          allowed_operations: activity.number_controls.map((control) => ({
            kind: "variable_change" as const,
            variable: variableAlias(control.number),
            controls: [...control.controls],
          })),
          completion: {
            kind: "expression_target",
            expression: activity.expression ? mathExpressionToOll(activity.expression) : variableAlias(firstNumber),
            value: activity.value,
            tolerance: activity.tolerance,
          },
        }, droppedPraise);
      } else if (activity.kind === "numeric_answer") {
        const anchor = resolvedReference(`${activityPath}.reference`);
        // A rounded answer accepts anything that rounds to it, so a learner who
        // types the unrounded value or keeps more places is not marked wrong.
        const tolerance = Math.max(
          numericAnswerTolerance(activity.answer, compileMathExpression(activity.check, [])({})) ?? 0,
          roundingTolerance(activity.prompt, activity.answer) ?? 0,
        );
        addTask({
          ...common,
          anchor: wholeTargets.get(anchor.authoring_alias) ?? anchor.authoring_alias,
          allowed_operations: [{ kind: "answer_entry" }],
          completion: {
            kind: "numeric_answer",
            answer: activity.answer,
            ...(tolerance ? { tolerance } : {}),
            ...(activity.unit ? { unit: activity.unit } : {}),
            ...(activity.simplest_fraction ? { form: "simplest_fraction" as const } : {}),
          },
        }, droppedPraise);
} else {
        const resolvedTarget = resolvedReference(`${activityPath}.reference`);
        const node = primaryScenes.get(resolvedTarget.authoring_alias)
          ?? wholeTargets.get(resolvedTarget.authoring_alias)
          ?? resolvedTarget.authoring_alias;
        addTask({
          ...common,
          allowed_operations: [{ kind: "scene3d_view", node, controls: [...activity.controls] }],
          completion: {
            kind: "scene3d_view_target", node, match: activity.match,
            yaw: activity.yaw, pitch: activity.pitch, zoom: activity.zoom,
            angular_tolerance: activity.angular_tolerance, zoom_tolerance: activity.zoom_tolerance,
          },
        }, droppedPraise);
      }
    });
  });

  const hostReferences = options.host_references ?? [];
  if (hostReferences.length > 0 && !options.board_context) {
    fail("LESSON_PLAN_BOARD_CONTEXT", "$options.board_context", "host references require board context");
  }
  // The lesson's result (C1, owner 2026-12-18): the line the outline states is the lesson's last card, written in its
  // last section's last moment after the speech, below the last card the lesson wrote, and the one card the close names
  // (the takeaway: B1 marks it, OLL's close frames it). A card the lesson already wrote with the same content is that
  // card: it is named, and nothing is written twice. Without a result the close is as before (below).
  // Continued lines, marks and links (OLL 0046), resolved in the order the lesson plays; any it cannot resolve is left out
  // and recorded.
  compileMathAnnotations(plan, steps, (adjustment) => viewAdjustments.push(adjustment));
  const resultCard = writeLessonResult(plan, steps, options, (adjustment) => viewAdjustments.push({ section: plan.sections.length, ...adjustment }));
  // Practice keeps the anchor the lesson states (owner, 2026-12-18): where the result card lands under the same card as
  // practice, the player orders the result above that practice (Learn's layout), not this compiler.
  const closeFocus = resultCard ? [resultCard] : plan.close.focus.map((_item, index) => reference(`$lessonPlan.close.focus[${index}]`));
  // The lesson's conclusion is among what its close names (A3, owner 2026-12-18): the last formula, text or note the
  // lesson writes, the card the class ends on. The outline's close names only pictures and slots, so a conclusion
  // the section writes as its own card (Q2's "4", Q3's k_max = 4/3, Q4's 1/11 < 11/111) was never the close's, and the
  // stage never marked it as the lesson's takeaway (B1). Added after the outline's own. The close is the program's own
  // (lowering builds its focus; the model writes none), so this is no change to the reply, and is not recorded.
  // A card that writes a question mark ("1250 + 870 = ?", "为什么从高位比？") asks, and concludes nothing: the last card
  // without one is the conclusion (9 of 1,315 saved lessons' last cards were such questions, A3 corpus).
  // A last section that writes no card (its practice, or a move on a picture) ends on the last card an earlier one wrote.
  // Nor does a card with a blank to fill (\square, \Box, □, \underline{\quad}, ___) conclude anything, or one written
  // as a wrong attempt, a counterexample, a practice or a question (its role; A3 review). The lowering gives every card
  // it writes the role derivation or explanation, so today the roles are a guard for a plan written another way.
  const conclusion = steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => {
    const written = action as { do?: string; kind?: string; as?: string; role?: string; content?: unknown };
    const text = JSON.stringify(written.content ?? "");
    return written.do === "write" && typeof written.as === "string" && ["math", "text", "note"].includes(String(written.kind))
      && !NOT_A_CONCLUSION_ROLES.has(String(written.role)) && !concludesNothing(text);
  }).at(-1) as { as: string } | undefined;
  if (!resultCard && conclusion && !closeFocus.some((target) => String(target).split("#")[0] === conclusion.as)) {
    closeFocus.push(conclusion.as);
  }
  // A lesson number is declared only once the lesson uses it: a picture binds it, a move or a replay names it, a task
  // works it, or the learner has a control on it. A later part may add a variable, never drop or change one (the web
  // runtime's lessonOpenCanExtend): Learn rebuilds its runtime when lesson.open changes, and the class started over
  // when a card first drawn in section 2 read, unbound, numbers section 1's part had declared for nothing (2026-11-27).
  const used = new Set<number>();
  const use = (expression: unknown) => {
    if (typeof expression !== "string") return;
    for (const match of expression.matchAll(/\bnumber_(\d{2,})\b/gu)) used.add(Number(match[1]));
  };
  // Only OLL expressions and variable references bind a lesson number. In particular,
  // page source, board text and literal set values (including state names) are opaque.
  const readBindings = (content: unknown): void => {
    if (!content || typeof content !== "object") return;
    for (const [key, value] of Object.entries(content)) {
      if (key === "expression" || key === "variable") use(value);
      else readBindings(value);
    }
  };
  for (const step of steps) for (const beat of step.beats) {
    beat.start?.variables?.forEach(use);
    for (const action of beat.actions) {
      if (action.do === "animate") use(action.variable);
      if ((action.do === "write" && action.kind !== "sandbox_widget") || action.do === "revise") readBindings(action.content);
    }
  }
  for (const task of tasks) {
    task.start?.variables?.forEach(use);
    for (const operation of task.allowed_operations) if (operation.kind === "variable_change") use(operation.variable);
    if (task.completion.kind === "expression_target") use(task.completion.expression);
  }
  const declared = (index: number) => !unboundNumbers.has(index)
    && (used.has(index) || plan.numbers?.[index - 1]?.student_control !== undefined);
  // Numbers the lesson planned that nothing in the finished lesson uses have no slider. Recorded once for the lesson,
  // so a planned number never goes without a trace (paid run 5: a picture written with fixed values, whose create
  // listed no number).
  const unusedNumbers = (plan.numbers ?? []).flatMap((number, index) => (!declared(index + 1) ? [`n${index + 1} (${JSON.stringify(number.label)}, starting at ${number.initial})`] : []));
  if (unusedNumbers.length) {
    viewAdjustments.push({ section: 1, reason: "planned_number_unused", detail: `numbers: the lesson planned ${unusedNumbers.join(", ")} and nothing in it uses ${unusedNumbers.length > 1 ? "them" : "it"}: no slider` });
  }
  const lesson: AuthoringLesson = {
    dsl: "octos.lesson",
    version: "0.1",
    profile: "authoring",
    ...(options.board_context ? {
      board_context: {
        board_id: options.board_context.board_id,
        revision: options.board_context.revision,
        references: hostReferences.map((host: LessonPlanHostReference, index) => ({
          as: `host-${pad(index + 1)}`,
          type: host.type,
          target_id: host.target_id,
          ...(host.label ? { label: host.label } : {}),
          fragments: (host.parts ?? []).map((targetId, partOffset) => ({
            as: `part-${pad(partOffset + 1)}`,
            target_id: targetId,
          })),
        })),
      },
    } : {}),
    lesson: {
      mode: "explain",
      language: options.language ?? "zh-CN",
      title: plan.title,
      goals: [...plan.goals],
      ...(strategies.length > 0 || (options.adaptation_context_refs?.length ?? 0) > 0 ? {
        adaptation: {
          ...(strategies.length ? { strategies } : {}),
          ...(options.adaptation_context_refs?.length ? { context_refs: [...options.adaptation_context_refs] } : {}),
        },
      } : {}),
      ...((plan.numbers ?? []).some((_number, index) => declared(index + 1)) || visualVariables.size ? {
        variables: [...(plan.numbers ?? []).flatMap((number, index) => (declared(index + 1) ? [number] : []).map((number) => ({
          as: variableAlias(index + 1), initial: number.initial, min: number.min, max: number.max,
          ...(number.label ? { label: number.label } : {}),
          ...(number.unit ? { unit: number.unit } : {}),
          ...(number.student_control ? {
            control: {
              kind: "slider" as const,
              ...(number.student_control.step ? { step: number.student_control.step } : {}),
            },
          } : {}),
        }))), ...[...visualVariables.values()].map((variable) => ({ ...variable, ...(variable.control ? { control: { ...variable.control } } : {}) }))],
      } : {}),
      ...(tasks.length ? { tasks } : {}),
      ...(reflections.length ? { reflections } : {}),
    },
    steps,
    close: { summary: plan.close.summary, focus: closeFocus },
  };
  return { lesson: applyLessonOpeningPolicy(lesson, options.opening_policy ?? (options.construction_rules === "explicit-v1" ? { kind: "title" } : { kind: "preserve" })), resolved, plugins: lessonPlanPlugins(plan), view_adjustments: viewAdjustments, program_adjustments: programAdjustments,
    ...(cardMovesPlayed.length ? { card_moves: cardMovesPlayed } : {}), ...(withoutNumbers.size ? { pictures_without_numbers: [...withoutNumbers.values()] } : {}), ...(cardPracticesBuilt.length ? { card_practices: cardPracticesBuilt } : {}),
    ...(cardAddsKept.length ? { card_adds: cardAddsKept } : {}),
    ...(componentCards.size ? { component_cards: [...componentCards.values()].map((entry) => ({ card: { ...entry.slot }, component: entry.capability, args: structuredClone(entry.card.args), learner_range: routeBLearnerRange(entry.capability, entry.card), facts: routeBCardFacts(entry.card), ...(() => { const live = routeBLiveSets(entry.capability, entry.card); return live ? { live_sets: live } : {}; })() })) } : {}) };
}

/** The alias of the result card (C1). */
export const LESSON_RESULT_ALIAS = "lesson-result";

/**
 * Writes the plan's stated result (`close.result`) as the lesson's last card and returns the card the close names, or
 * undefined when the plan states none. The card is the model's own line: math through the board's formula settling
 * (`compilePlainContent`), text as written. A write already in the lesson with the same kind and content (spacing aside)
 * is named instead of a second copy.
 */
function writeLessonResult(
  plan: LessonPlan,
  steps: AuthoringLesson["steps"],
  options: CompileLessonPlanOptions,
  adjust: (adjustment: { reason: string; detail: string }) => void,
): string | undefined {
  const result = plan.close.result;
  const beat = steps.at(-1)?.beats.at(-1);
  if (!result || !beat) return undefined;
  // A result that asks or leaves a blank to fill concludes nothing (A3's safeguard): it is left out, recorded, and the
  // close is as without one (owner, 2026-12-18). No retry: the rest of the lesson stands.
  const empty = concludesNothing(JSON.stringify(result.line));
  if (empty) {
    adjust({ reason: "result_left_out", detail: `close.result ${empty === "asks" ? "asks a question" : "leaves a blank to fill"} (${JSON.stringify(result.line.slice(0, 80))}), so it is not the lesson's takeaway; the close names its last formula or note` });
    return undefined;
  }
  const content = compilePlainContent(result.kind, result.kind === "math" ? { latex: result.line } : { text: result.line }, options, "$lessonPlan.close.result", adjust);
  const key = (kind: unknown, value: unknown) => `${String(kind)}:${JSON.stringify(value).replace(/\s+/gu, "")}`;
  const all = steps.flatMap((step) => step.beats).flatMap((each) => each.actions) as Array<AuthoringAction & { as?: string; target?: unknown; kind?: string; role?: string; content?: unknown }>;
  const writes = all.filter((action) => action.do === "write" && typeof action.as === "string") as Array<AuthoringAction & { as: string; kind?: string; role?: string; content?: unknown }>;
  // Each card as it is last shown: a revise replaces its content; a revise of one part of it leaves its content unknown.
  // A card written as a wrong attempt, a counterexample, a practice or a question is never the result (A3's roles).
  const shown = new Map<string, { kind?: string; role?: string; content?: unknown }>();
  for (const action of all) {
    if (action.do === "write" && typeof action.as === "string") shown.set(action.as, { kind: action.kind, role: action.role, content: action.content });
    else if (action.do === "revise" && typeof action.target === "string") {
      const [alias, part] = action.target.split("#");
      const card = shown.get(alias!);
      if (!card) continue;
      if (part === undefined) card.content = action.content; else shown.delete(alias!);
    }
  }
  const same = [...shown].findLast(([, card]) => !NOT_A_CONCLUSION_ROLES.has(String(card.role)) && key(card.kind, card.content) === key(result.kind, content));
  if (same) return same[0];
  const anchor = writes.at(-1)?.as;
  beat.actions.push({
    do: "write",
    as: LESSON_RESULT_ALIAS,
    kind: result.kind,
    role: result.kind === "math" ? "derivation" : "explanation",
    content,
    place: anchor ? { relation: "below", anchor } : { relation: "new_region", region_role: `section-${pad(plan.sections.length)}` },
    when: "after_speech",
  } as AuthoringAction);
  return LESSON_RESULT_ALIAS;
}

function expressionReferencesVariable(expression: unknown, variable: string): boolean {
  if (typeof expression !== "string") return false;
  const escaped = variable.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return new RegExp(`(^|[^A-Za-z0-9_])${escaped}([^A-Za-z0-9_]|$)`, "u").test(expression);
}

/**
 * Verify the compiler's output rather than trusting a capability declaration.
 * Every exposed, animated, or task-controlled number must occur in a real
 * visual expression: a geometry/3D binding or a plot curve expression.
 */
function validateCompiledVisualEffects(lesson: AuthoringLesson): void {
  const required = new Map<string, string>();
  (lesson.lesson.variables ?? []).forEach((variable, index) => {
    if (variable.control) required.set(variable.as, `$lesson.lesson.variables[${index}]`);
  });
  lesson.steps.forEach((step, stepIndex) => step.beats.forEach((beat, beatIndex) => {
    beat.actions.forEach((action, actionIndex) => {
      if (action.do === "animate") {
        required.set(action.variable, `$lesson.steps[${stepIndex}].beats[${beatIndex}].actions[${actionIndex}].variable`);
      }
    });
  }));
  (lesson.lesson.tasks ?? []).forEach((task, taskIndex) => {
    task.allowed_operations.forEach((operation, operationIndex) => {
      if (operation.kind === "variable_change") {
        required.set(operation.variable, `$lesson.lesson.tasks[${taskIndex}].allowed_operations[${operationIndex}].variable`);
      }
    });
  });
  if (required.size === 0) return;

  const visualExpressions: unknown[] = [];
  // A geometry part shown from a lesson number's value on (OLL decision 0030, `appears_from`; the figure's steps): the
  // number changes the figure where its range crosses that value, though no formula names it (figure paid run 1,
  // 2026-12-01: a construction's step number was refused three times and the lesson lost).
  const stepThresholds: Array<{ variable: string; value: number }> = [];
  lesson.steps.forEach((step) => step.beats.forEach((beat) => beat.actions.forEach((action) => {
    if (action.do !== "write" || !NUMBER_DRIVEN_KINDS.has(action.kind)) return;
    const content = action.content as Record<string, unknown>;
    if (action.kind === "geometry") {
      // OLL's own list of the parts that take `appears_from`, so a part it adds later is read here too (review of #227).
      for (const field of GEOMETRY_PART_FIELDS) {
        for (const part of Array.isArray(content[field]) ? content[field] as unknown[] : []) {
          const shown = part as { visible?: unknown; appears_from?: { variable?: unknown; value?: unknown } } | null;
          // A part the board never draws (a hidden helper point) changes nothing on screen when it appears.
          if (shown?.visible === false) continue;
          const appears = shown?.appears_from;
          if (typeof appears?.variable === "string" && typeof appears.value === "number") stepThresholds.push({ variable: appears.variable, value: appears.value });
        }
      }
    }
    const bindings = Array.isArray(content.bindings) ? content.bindings : [];
    bindings.forEach((binding) => {
      if (binding && typeof binding === "object" && !Array.isArray(binding)) {
        visualExpressions.push((binding as Record<string, unknown>).expression);
      }
    });
    // An OLL plot also evaluates each curve's formula (an OLL field, whichever plugin built the plot).
    if (action.kind === "plot") {
      const curves = Array.isArray(content.curves) ? content.curves : [];
      curves.forEach((curve) => {
        if (curve && typeof curve === "object" && !Array.isArray(curve)) {
          visualExpressions.push((curve as Record<string, unknown>).expression);
        }
      });
    }
  })));

  for (const [variable, path] of required) {
    const steps = stepThresholds.filter((threshold) => threshold.variable === variable);
    if (steps.length) {
      const stepped = (lesson.lesson.variables ?? []).find((candidate) => candidate.as === variable);
      // The highest value the number can take: its slider's last position when the slider has a step (min 0, max 4,
      // step 3 stops at 3), else its maximum (review of #227). A part shows the change when the number can start below
      // its step value and reach it.
      const step = stepped?.control?.step;
      const highest = stepped === undefined ? undefined
        : typeof step === "number" && step > 0 ? stepped.min + Math.floor((stepped.max - stepped.min) / step + 1e-9) * step : stepped.max;
      if (stepped && highest !== undefined && steps.some(({ value }) => stepped.min < value && value <= highest + 1e-9)) continue;
    }
    const matchingExpressions = visualExpressions.filter((expression) => (
      expressionReferencesVariable(expression, variable)
    ));
    if (matchingExpressions.length === 0) {
      fail(
        "LESSON_PLAN_COMPILED_NO_EFFECT",
        path,
        `numeric control '${variable}' does not affect any compiled visual`,
      );
    }

    const definitions = lesson.lesson.variables ?? [];
    const definition = definitions.find((candidate) => candidate.as === variable);
    if (!definition) continue;
    const aliases = [...new Set([...definitions.map((candidate) => candidate.as), "x", "y", "z"])];
    const baseValues = Object.fromEntries(definitions.map((candidate) => [candidate.as, candidate.initial]));
    const samples = [definition.min, (definition.min + definition.max) / 2, definition.max];
    const coordinates = [
      { x: -1, y: -1, z: -1 },
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 1, z: 1 },
      { x: 2, y: -0.5, z: 0.5 },
    ];
    const changes = matchingExpressions.some((expression) => {
      if (typeof expression !== "string") return false;
      let evaluateExpression: ReturnType<typeof compileMathExpression>;
      try {
        evaluateExpression = compileMathExpression(expression, aliases);
      } catch {
        return false;
      }
      return coordinates.some((coordinate) => {
        const results = samples.map((sample) => {
          try {
            return evaluateExpression({ ...baseValues, ...coordinate, [variable]: sample });
          } catch {
            return Number.NaN;
          }
        }).filter(Number.isFinite);
        if (results.length < 2) return false;
        const spread = Math.max(...results) - Math.min(...results);
        const scale = Math.max(1, ...results.map((result) => Math.abs(result)));
        return spread > scale * 1e-9;
      });
    });
    if (!changes) {
      fail(
        "LESSON_PLAN_COMPILED_NO_EFFECT",
        path,
        `numeric control '${variable}' is mentioned but does not change any compiled visual across its range`,
      );
    }
  }
}

export function compileAndValidateLessonPlan(value: unknown, options: CompileLessonPlanOptions = {}): CompiledLessonPlan {
  const compiled = compileLessonPlan(value, options);
  validateCompiledVisualEffects(compiled.lesson);
  const schemaResult = validateAuthoringSchema(compiled.lesson);
  if (!schemaResult.valid) {
    const first = schemaResult.errors[0];
    // Too many lesson variables: a picture whose recipe declares `binds_many_variables` (the place-value chart, two
    // a column) is the one that can go, and the lesson is kept without it (review of #174: a Chinese pull-apart
    // beside two other numbers was lost whole).
    // The picture named is one the last section drew, the section being written: a lesson that a later section's
    // pictures push over the limit loses one of them, never a card an earlier, published section drew (that one
    // cannot be withdrawn, and the lesson would end there). Read from the section's own creates, by recipe: an OLL kind
    // names no recipe (number_line, geometry, plot and scene3d are each drawn by several; review of #193, B1). Its
    // heavy picture first; else its last picture on lesson numbers; else its last picture; else, as before, a heavy
    // picture anywhere.
    const overVariables = first?.instancePath === "/lesson/variables" && first?.keyword === "maxItems";
    const createsIn = (sections: LessonPlan["sections"]) => sections.flatMap((section) => section.moments.flatMap((moment) => moment.actions))
      .flatMap((action) => (action.action === "create" && action.kind === "visual" ? [action.content as LessonPlanVisualContent] : []));
    const isHeavy = (content: LessonPlanVisualContent) => recipeDeclares(content.capability, "binds_many_variables");
    const sections = compiled.resolved.plan.sections;
    const lastDrawn = createsIn(sections.slice(-1));
    const blamed = !overVariables ? undefined
      : (lastDrawn.filter(isHeavy).at(-1) ?? lastDrawn.filter((content) => (content.numbers?.length ?? 0) > 0).at(-1) ?? lastDrawn.at(-1)
        ?? createsIn(sections).find(isHeavy))?.capability;
    fail("LESSON_PLAN_OLL_SCHEMA", first?.instancePath ?? "$lesson", first?.message ?? "compiled OLL failed schema validation", blamed);
  }
  const resourceContext: ResourceContext = {
    assets: (options.image_resources ?? []).map((resource) => ({ asset_id: resource.asset_id })),
  };
  try {
    validateAuthoringLesson(compiled.lesson, resourceContext);
    const events = normalizeAuthoringLesson(compiled.lesson, {
      lessonId: options.validation_host?.lesson_id ?? "lesson-plan-validation",
      boardId: options.validation_host?.board_id ?? options.board_context?.board_id ?? "lesson-plan-board",
      baseRevision: options.validation_host?.base_revision ?? options.board_context?.revision ?? 0,
      resourceContext,
    });
    if (!compiled.lesson.board_context?.references.length) reduceCanonicalEvents(events);
  } catch (error) {
    fail("LESSON_PLAN_OLL_SEMANTIC", "$lesson", error instanceof Error ? error.message : "compiled OLL failed semantic validation");
  }
  return compiled;
}

/** The most a beat says (OLL's authoring schema, `say`). */
const SAY_MAX = 1200;

/**
 * A sentence said after a narration: a space between them unless the narration ends in CJK text or a mark CJK text ends
 * with (…, —, ”, kana, full-width forms), or has none.
 */
function joinSpoken(said: string | undefined, more: string): string {
  if (!said?.trim()) return more;
  return /[\u2014\u2026\u201c\u201d\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uff00-\uffef]$/u.test(said.trimEnd()) ? `${said.trimEnd()}${more}` : `${said.trimEnd()} ${more}`;
}
