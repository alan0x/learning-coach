import {
  compileMathExpression, isSimplestFraction, parseNumericAnswer,
  SANDBOX_WIDGET_LIMITS, validateSandboxWidgetContent, setSandboxWidgetState, type SandboxWidgetContent, type JsonObject,
} from "octos-lesson-language";
import { widgetGradesAnswers } from "./widget-grading.js";
import { checkSandboxWidget } from "octos-lesson-language/core/sandbox-widget-check";

import { PLUGIN_RECIPE_REGISTRY } from "./plugins/index.js";
import { RECIPE_HOOKS, type RecipeValidationContext } from "./plugins/hooks.js";
import { ROUTE_B_SECOND_CARD, ROUTE_B_TARGET_TERM_NAMES } from "./plugins/route-b.js";
export const LESSON_PLAN_VERSION = "0.1" as const;

export { PROCESS_DIAGRAM_CONTRACT } from "./plugins/shared.js";

/**
 * The single program-owned declaration for every deterministic visual,
 * assembled from the installed subject plugins (src/plugins). Provider
 * schemas, model catalogs, reference parts, numeric-input limits, compiler
 * identity, and coverage tests are all derived from this registry.
 */
export const LESSON_PLAN_CAPABILITY_REGISTRY = PLUGIN_RECIPE_REGISTRY;

export type LessonPlanCapability = keyof typeof LESSON_PLAN_CAPABILITY_REGISTRY;
export type LessonPlanVisualFeature = typeof LESSON_PLAN_CAPABILITY_REGISTRY[LessonPlanCapability]["required_features"][number];

/** Every registered capability, both families (Phase 2A): the legacy recipes, then the route B components. */
export const ALL_CAPABILITY_NAMES = Object.keys(LESSON_PLAN_CAPABILITY_REGISTRY) as LessonPlanCapability[];

/**
 * The legacy recipes, in catalog order: what a lesson is offered when no host picked its components. Since Phase 2A the
 * registry also holds the route B components (ALL_CAPABILITY_NAMES); a request never offers both families, so the
 * default and this name keep their meaning from before route B joined the registry.
 */
export const LESSON_PLAN_CAPABILITY_NAMES = ALL_CAPABILITY_NAMES.filter((name) => !(LESSON_PLAN_CAPABILITY_REGISTRY[name] as { route_b?: true }).route_b);
export const LEGACY_CAPABILITY_NAMES = LESSON_PLAN_CAPABILITY_NAMES;

/**
 * Whether a recipe draws a number line (OLL decisions 0013 and 0016). Every safeguard the number line
 * needs applies to the whole family, not to one recipe name: targets kept as written, a task already met
 * at the start, faults only the outline can fix, and the exclusion that follows them.
 */
export function isNumberLineCapability(capability: string | undefined): boolean {
  const kinds = recipeEntry(capability)?.output_kinds;
  return Array.isArray(kinds) && kinds.includes("number_line");
}
/** A registered recipe's entry, read as plain data, or undefined. */
function recipeEntry(capability: string | undefined): Record<string, unknown> | undefined {
  return capability === undefined ? undefined : (LESSON_PLAN_CAPABILITY_REGISTRY as Record<string, Record<string, unknown> | undefined>)[capability];
}

/** A 3D recipe's declared first camera (`initial_camera`), or undefined; a declaration that is not three finite numbers fails. */
export function recipeInitialCamera(capability: string | undefined): { yaw: number; pitch: number; zoom: number } | undefined {
  const camera = recipeEntry(capability)?.initial_camera as { yaw?: unknown; pitch?: unknown; zoom?: unknown } | undefined;
  if (camera === undefined) return undefined;
  if (![camera.yaw, camera.pitch, camera.zoom].every((value) => typeof value === "number" && Number.isFinite(value))) {
    throw new LessonPlanError("LESSON_PLAN_CAPABILITY", `$recipes.${capability}.initial_camera`, "a recipe's initial_camera needs finite yaw, pitch and zoom");
  }
  return camera as { yaw: number; pitch: number; zoom: number };
}

/**
 * A question a card cannot show, as stated (the times-ten card's limits, owner 2026-11-28): the card goes from the
 * section at once, recorded, and the section is written without it; never a request to write the question again.
 */
export const LESSON_PLAN_CARD_LIMIT = "LESSON_PLAN_CARD_LIMIT";

/** A recipe's declared flag (`numbers_in_parameters`, `ranges_fixed_once_shown`); false when absent. */
export function recipeDeclares(capability: string | undefined, flag: "numbers_in_parameters" | "ranges_fixed_once_shown" | "revised_by_program" | "binds_many_variables" | "one_card_per_lesson" | "may_draw_without_numbers"): boolean {
  return recipeEntry(capability)?.[flag] === true;
}
/**
 * A value of a program-supplied number: fixed, or computed from the card's other numbers, the starting values
 * the outline declares for the card, in the card's number order (`declared[0]` is the card's first number).
 */
/** What a card's number at `position` is to it (`number_roles`): undefined for a recipe that declares none. */
export type NumberRole = "practice" | "demonstration";
export function recipeNumberRole(capability: string | undefined, position: number): NumberRole | undefined {
  const roles = recipeEntry(capability)?.number_roles;
  return Array.isArray(roles) ? roles[position] as NumberRole | undefined : undefined;
}

/**
 * A tap card whose practice the program builds from its practice number (a "practice" role: the place-value chart):
 * the task, its start and its target are the program's, so the model writes only the invitation, as a card practice
 * (`card_activities`; owner, 2026-11-28: the model never names a control). The trading mat is not one: its practice is a
 * count the model chooses on the way of the trades. (The cards that state their own question carry their practice in a
 * field of their own, `card_practice`.)
 */
export function recipeBuildsOwnPractice(capability: string | undefined): boolean {
  const roles = recipeEntry(capability)?.number_roles;
  return Array.isArray(roles) && roles.includes("practice");
}

/**
 * The outline's course visuals (positions from 1) a card practice may name in `section`: tap cards that build their own
 * practice, drawn in that section or an earlier one. A card practice names its card; the program
 * never picks one for it (owner, 2026-11-28: a component's inputs are explicit, the program never infers intent;
 * review of #205).
 */
export function outlinePracticeCards(outline: Pick<LessonPlanOutline, "course_visuals">, section: number): number[] {
  const visuals = outline.course_visuals ?? [];
  return visuals.flatMap((visual, index) => (
    recipeBuildsOwnPractice(visual.capability) && visual.create_section <= section ? [index + 1] : []));
}

/**
 * A recipe's guidance as a request that offers `offered` gives it. A recipe whose description depends on another
 * recipe being offered declares `model_guidance_with` ({ other recipe: its guidance then }): the first entry whose
 * recipe is offered is its guidance; otherwise, and for every other recipe, `model_guidance`. So a card can narrow what
 * another card claims in a lesson that offers both, and the other card's text stays as it is in a lesson not offered
 * it (the place-value chart beside the times-ten card; the number line in steps beside the make-ten card).
 */
export function recipeGuidance(capability: string, offered: Iterable<string>): string {
  const entry = recipeEntry(capability);
  const base = String(entry?.model_guidance ?? "");
  const variants = entry?.model_guidance_with as Readonly<Record<string, string>> | undefined;
  if (!variants) return base;
  const names = new Set(offered);
  const found = Object.entries(variants).find(([other]) => names.has(other));
  return found ? found[1] : base;
}

/**
 * Whether a recipe's kind takes a second card in a later section: one that states its own question as the first does
 * (`second_card`: the trade, make-ten and times-ten cards), or a route B component that takes one (`ROUTE_B_SECOND_CARD`:
 * the balance, fix 5).
 */
export function recipeTakesSecondCard(capability: string | undefined): boolean {
  return recipeEntry(capability)?.second_card === true || (capability !== undefined && ROUTE_B_SECOND_CARD.has(capability));
}

/**
 * A card moved by targets on it, as its recipe declares (`card_moves`; owner, 2026-11-28): the moment collection that
 * holds its targets, the field the target goes in, the card's own targets, and the one of them that starts the card
 * again (a replay of its demonstration). Undefined for a recipe that declares none.
 */
export interface RecipeCardMoves { collection: string; target: string; targets: readonly string[]; restart: string }
export function recipeCardMoves(capability: string | undefined): RecipeCardMoves | undefined {
  return recipeEntry(capability)?.card_moves as RecipeCardMoves | undefined;
}

/**
 * Parts a later moment adds to a card, as its recipe declares (`card_additions`; the figure, decision 0030 amendment 1,
 * owner 2026-12-01): the moment collection that holds them and the provider-schema properties of the parts. Undefined
 * for a recipe that declares none.
 */
export interface RecipeCardAdditions { collection: string; properties: Readonly<Record<string, unknown>> }
export function recipeCardAdditions(capability: string | undefined): RecipeCardAdditions | undefined {
  return recipeEntry(capability)?.card_additions as RecipeCardAdditions | undefined;
}

/**
 * The after-class practice a card carries itself, as its recipe declares (`card_practice`; owner, 2026-11-28): the
 * section collection that holds it and the card's own fields, each a schema property. The schema offers the fields; the
 * plan checks each field's kind from its property (a whole number and its minimum, a number, or a word); what a value
 * means is the card's own to check when it builds the task (a practice it cannot set goes alone, never the section).
 */
export interface RecipeCardPractice { collection: string; properties: Record<string, CardPracticeProperty> }
export interface CardPracticeProperty { type?: "integer" | "number" | "string"; minimum?: number; enum?: readonly unknown[] }
export function recipeCardPractice(capability: string | undefined): RecipeCardPractice | undefined {
  return recipeEntry(capability)?.card_practice as RecipeCardPractice | undefined;
}

/** The keys every card practice activity carries besides the card's own fields. */
const CARD_PRACTICE_KEYS = ["kind", "card", "prompt", "hints", "hint_after_attempts", "success_message"] as const;

/** A card practice activity's own fields, in the order its card's recipe declares them (none when it declares none). */
export function cardPracticeFields(capability: string | undefined, activity: Record<string, unknown>): Record<string, unknown> {
  const declared = recipeCardPractice(capability)?.properties ?? {};
  return Object.fromEntries(Object.keys(declared).filter((name) => activity[name] !== undefined).map((name) => [name, activity[name]]));
}

/** The fewest lesson numbers a recipe's visual can start on (`min_lesson_numbers`), or 0 when it declares none. */
export function recipeMinLessonNumbers(capability: string | undefined): number {
  const declared = recipeEntry(capability)?.min_lesson_numbers;
  return typeof declared === "number" && Number.isInteger(declared) && declared > 0 ? declared : 0;
}
/** The features the legacy recipes provide, in catalog order (as before route B joined the registry). */
export const LESSON_PLAN_VISUAL_FEATURES = [...new Set(
  LESSON_PLAN_CAPABILITY_NAMES.flatMap((name) => [...LESSON_PLAN_CAPABILITY_REGISTRY[name].required_features]),
)] as LessonPlanVisualFeature[];
/** Every feature some registered capability provides, both families: the legacy features, then route B's own names. */
export const ALL_VISUAL_FEATURES = [...new Set(
  ALL_CAPABILITY_NAMES.flatMap((name) => [...LESSON_PLAN_CAPABILITY_REGISTRY[name].required_features]),
)] as LessonPlanVisualFeature[];
export const LESSON_PLAN_CAPABILITIES = Object.fromEntries(
  ALL_CAPABILITY_NAMES.map((name) => [name, LESSON_PLAN_CAPABILITY_REGISTRY[name].parts]),
) as Record<LessonPlanCapability, readonly string[]>;
export const LESSON_PLAN_CAPABILITY_NUMBER_INPUTS = Object.fromEntries(
  ALL_CAPABILITY_NAMES.map((name) => [name, LESSON_PLAN_CAPABILITY_REGISTRY[name].number_inputs]),
) as Record<LessonPlanCapability, readonly string[]>;
export const LESSON_PLAN_CAPABILITY_NUMBER_LIMITS = Object.fromEntries(
  ALL_CAPABILITY_NAMES.map((name) => [name, LESSON_PLAN_CAPABILITY_REGISTRY[name].number_inputs.length]),
) as Record<LessonPlanCapability, number>;

/**
 * The counts a number input draws (squares in a row, a polygon's sides): whole numbers from min to max,
 * as its recipe declares them. `required` is set when the recipe draws nothing without the number.
 */
export function countRange(policy: { readonly kind: string; readonly min?: number; readonly max?: number; readonly required?: boolean }):
  { min: number; max: number; required: boolean } | undefined {
  if ((policy.kind !== "side_count" && policy.kind !== "positive_integer") || policy.min === undefined || policy.max === undefined) return undefined;
  return { min: policy.min, max: policy.max, required: policy.required === true };
}

/**
 * The recipe that provides a visual's features, among the recipes the request offered (`offered`: every recipe unless
 * a host picked the lesson's components), so an outline never holds a recipe its lesson was not offered.
 */
export function matchLessonPlanCapability(
  features: readonly LessonPlanVisualFeature[],
  offered: readonly LessonPlanCapability[] = LEGACY_CAPABILITY_NAMES,
): LessonPlanCapability {
  const requested = [...new Set(features)];
  if (requested.length === 0) {
    throw new LessonPlanError(
      "LESSON_PLAN_CAPABILITY_REQUIREMENTS",
      "$lessonPlanOutline.course_visuals.required_features",
      "a visual requires at least one controlled feature",
    );
  }
  const candidates = offered
    .map((capability) => {
      const provided: readonly string[] = LESSON_PLAN_CAPABILITY_REGISTRY[capability].required_features;
      return {
        capability,
        // The model describes the features it needs; it does not select an
        // execution program. A program may provide fixed companion features
        // the model omitted, but it may never omit a requested feature.
        extra: provided.filter((feature) => !requested.includes(feature)).length,
        matches: requested.every((feature) => provided.includes(feature)),
      };
    })
    .filter((candidate) => candidate.matches)
    .sort((left, right) => left.extra - right.extra || left.capability.localeCompare(right.capability));
  if (candidates.length === 0) {
    throw new LessonPlanError(
      "LESSON_PLAN_UNSUPPORTED_REQUIREMENT",
      "$lessonPlanOutline.course_visuals.required_features",
      `no installed visual capability provides: ${requested.join(", ")}`,
    );
  }
  const best = candidates[0]!;
  const equallySpecific = candidates.filter((candidate) => candidate.extra === best.extra);
  if (equallySpecific.length > 1) {
    throw new LessonPlanError(
      "LESSON_PLAN_CAPABILITY_REQUIREMENTS",
      "$lessonPlanOutline.course_visuals.required_features",
      `visual requirements are ambiguous between: ${equallySpecific.map((candidate) => candidate.capability).join(", ")}`,
    );
  }
  return best.capability;
}
export const LESSON_PLAN_TIMINGS = ["before_speech", "during_speech", "after_speech"] as const;
export type LessonPlanTiming = typeof LESSON_PLAN_TIMINGS[number];

// OLL plays actions with no explicit timing during the narration.
export function actionTimingRank(timing: unknown): number {
  return LESSON_PLAN_TIMINGS.indexOf((timing ?? "during_speech") as LessonPlanTiming);
}
export type LessonPlanDelivery = "neutral" | "patient" | "encouraging" | "careful" | "emphatic";
export type LessonPlanBoardKind = "text" | "math" | "shape" | "note" | "table" | "image" | "visual" | "sandbox_widget";
export type LessonPlanReusableKind = "board_item" | "connection" | "group";
export type LessonPlanEmphasis = "focus" | "supporting" | "warning" | "resolved";
export type LessonPlanTeacherExpression = "neutral" | "encouraging" | "careful" | "celebrating";

type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export interface LessonPlanNumber {
  initial: number;
  min: number;
  max: number;
  label?: string;
  unit?: string;
  student_control?: { kind: "slider"; step?: number };
}

export type LessonPlanMathToken =
  | { kind: "input" }
  | { kind: "number"; number: number }
  | { kind: "literal"; value: number }
  | { kind: "constant"; name: "pi" | "e" }
  | { kind: "negate" }
  | {
    kind: "operator";
    operator: "add" | "subtract" | "multiply" | "divide" | "power";
  }
  | {
    kind: "function";
    name: "abs" | "acos" | "asin" | "atan" | "ceil" | "cos" | "exp"
      | "floor" | "ln" | "log" | "round" | "sin" | "sqrt" | "tan";
  };

export type LessonPlanMathExpression = LessonPlanMathToken[];

export type LessonPlanPartReference =
  | { kind: "capability"; role: string }
  | { kind: "index"; index: number };

export type LessonPlanReference =
  | { source: "active_widget"; part?: never }
  | {
    source: "local_board_item" | "local_connection" | "local_group";
    moment: number;
    item: number;
    part?: LessonPlanPartReference;
  }
  | {
    source: "reusable";
    section: number;
    item: number;
    part?: LessonPlanPartReference;
  }
  | {
    source: "host";
    reference: number;
    part?: LessonPlanPartReference;
  };

export interface LessonPlanPlacement {
  relation: "new_region" | "below" | "above" | "left_of" | "right_of" | "near" | "inside" | "overlay";
  reference?: LessonPlanReference;
  align?: "start" | "center" | "end";
  gap?: "tight" | "normal" | "wide";
}

export interface LessonPlanVisualContent {
  capability: LessonPlanCapability;
  parameters?: Record<string, JsonValue>;
  numbers?: number[];
}

export type LessonPlanWidgetContent = Omit<SandboxWidgetContent, "progress"> & { progress?: number };

export type LessonPlanBoardContent =
  | LessonPlanWidgetContent
  | { text: string }
  | { latex: string }
  | { title: string; items: string[] }
  | { columns: string[]; rows: Array<Array<string | number>> }
  | { resource: number; alt?: string }
  | LessonPlanVisualContent;

export interface LessonPlanCreateAction {
  action: "create";
  kind: LessonPlanBoardKind;
  role: string;
  content: LessonPlanBoardContent;
  timing?: LessonPlanTiming;
  placement: LessonPlanPlacement;
  reusable_item?: number;
  /** Program-authored only: keep an explicitly requested comparison view separate. */
  distinct_visual?: boolean;
  /** A math line that continues the math line played just before it: its new parts are lightly highlighted (OLL 0046). */
  continues?: boolean;
}

/**
 * A math line the model names (Living Math lite, OLL 0046): a handle Coach gives every math line in write order
 * ("A", "B", ...), or "last", the latest math line played before the mark. The program resolves it when compiling;
 * one it cannot resolve is left out and recorded, never refused.
 */
export interface LessonPlanMathTarget {
  line: string;
  text: string;
  nth?: number;
}

export interface LessonPlanMathMark extends LessonPlanMathTarget {
  style: "loop" | "underline" | "box";
  label?: string;
}

export interface LessonPlanMathLink {
  from: LessonPlanMathTarget;
  to: LessonPlanMathTarget;
  label?: string;
}

export interface LessonPlanReviseAction {
  action: "revise";
  reference: LessonPlanReference;
  kind: LessonPlanBoardKind;
  content: LessonPlanBoardContent;
  reason: string;
  timing?: LessonPlanTiming;
}

export interface LessonPlanEmphasizeAction {
  action: "emphasize";
  reference: LessonPlanReference;
  emphasis: LessonPlanEmphasis;
  timing?: LessonPlanTiming;
}

export interface LessonPlanConnectAction {
  action: "connect";
  from_ref: LessonPlanReference;
  to_ref: LessonPlanReference;
  relation: string;
  label?: string;
  timing?: LessonPlanTiming;
  reusable_item?: number;
}

export interface LessonPlanGroupAction {
  action: "group";
  role: string;
  label: string;
  members: LessonPlanReference[];
  timing?: LessonPlanTiming;
  reusable_item?: number;
}

export interface LessonPlanFocusAction {
  action: "focus";
  references: LessonPlanReference[];
  intent: string;
  timing?: LessonPlanTiming;
}

export interface LessonPlanAnimateAction {
  action: "animate";
  number: number;
  end_value: number;
  easing?: "linear" | "ease_in_out";
  duration_intent?: "brief" | "normal" | "extended";
  timing?: LessonPlanTiming;
}

/**
 * A target on a card's own moving value (owner, 2026-11-28; the times-ten card, OLL 0028): the card is named by the
 * reusable slot its course visual fills (`card`: its section and item), never by a lesson number, so no move can reach
 * what the card keeps as written. `to` is one of the card's own targets (`card_moves.targets` in its recipe), one of
 * which starts it again (`card_moves.restart`: a replay of its demonstration).
 */
export interface LessonPlanCardMoveAction {
  action: "card_move";
  card: { section: number; item: number };
  to: string;
  timing?: LessonPlanTiming;
}

/**
 * Parts added to a figure on the board (decision 0030 amendment 1; owner, 2026-12-01: the lesson draws what its
 * narration names). The card is named by its slot, as a card move's is; `parts` holds the parts the moment adds, written
 * as the figure's own are (its recipe's `card_additions`). The compiler adds them to the figure and revises it with its
 * bindings, so its sliders keep driving every part.
 */
export interface LessonPlanCardAddAction {
  action: "card_add";
  card: { section: number; item: number };
  parts: { [key: string]: JsonValue };
  timing?: LessonPlanTiming;
}

/**
 * A change of one parameter of a component card on the board (route B trial, OLL decision 0032): the card is named by
 * its slot, as a card move's is, and the parameter by its address in the call (`shown`, `rows.r2.value`). The value is
 * in the field its parameter's type names (`number`, `on`, `choice`), as the model wrote it; the compiler reads that
 * field and passes it to OLL's `set` unchanged, after OLL's own check (`planLessonSet`).
 */
export interface LessonPlanSetAction {
  action: "set";
  card: { section: number; item: number };
  parameter: string;
  number?: number;
  on?: boolean;
  choice?: string;
  /** A number as the question writes it ("3/4"), for a number line's numbers (OLL decision 0039 §2). */
  number_text?: string;
  timing?: LessonPlanTiming;
}

/** The current stage's widget has one address. It never occupies a scored component slot. */
export interface LessonPlanWidgetStateAction {
  action: "widget_state";
  state: string;
  timing?: LessonPlanTiming;
  duration_intent?: LessonPlanAnimateAction["duration_intent"];
}

export interface LessonPlanPointAtAction {
  action: "point_at";
  reference: LessonPlanReference;
  timing?: LessonPlanTiming;
}

export interface LessonPlanTeacherExpressionAction {
  action: "teacher_expression";
  expression: LessonPlanTeacherExpression;
  timing?: LessonPlanTiming;
}

export type LessonPlanAction =
  | LessonPlanCreateAction
  | LessonPlanReviseAction
  | LessonPlanEmphasizeAction
  | LessonPlanConnectAction
  | LessonPlanGroupAction
  | LessonPlanFocusAction
  | LessonPlanPointAtAction
  | LessonPlanTeacherExpressionAction
  | LessonPlanAnimateAction
  | LessonPlanCardMoveAction
  | LessonPlanCardAddAction
  | LessonPlanWidgetStateAction
  | LessonPlanSetAction;

/** A group joins only when it contains visuals and all of them are in the
 * current row. The earliest visual also covers members of nested groups. */
type GroupVisualSection = (section: number, item: number) => number | undefined;

export function joinsVisualStage(
  role: string, placement: LessonPlanPlacement, widgetSection: number, earlierSections: readonly unknown[],
  groupVisualSection?: GroupVisualSection, capability?: LessonPlanCapability,
): boolean {
  // A composite's second visual anchors to the first within this section.
  // The player starts a new teaching row even if the first joins an earlier row.
  if (capability && LESSON_PLAN_CAPABILITY_REGISTRY[capability]?.output_kinds.length > 1) return false;
  if (placement?.relation !== "right_of" || (role !== "supporting_visual" && role !== "comparison_visual")) return false;
  const anchor = placement.reference;
  if (anchor?.source === "active_widget") return true;
  if (anchor?.source !== "reusable" || anchor.section < widgetSection) return false;
  const section = earlierSections[anchor.section - 1] as Partial<LessonPlanSection> | undefined;
  const item = section?.reusable_items?.[anchor.item - 1];
  if (item?.kind === "group") return (groupVisualSection?.(anchor.section, anchor.item) ?? 0) >= widgetSection;
  return item?.kind === "board_item" && (role === "supporting_visual" || item.board_kind === "visual" || item.board_kind === "image");
}

export function opensVisualStage(
  moments: readonly unknown[], widgetSection: number, earlierSections: readonly unknown[], groupVisualSection?: GroupVisualSection,
): boolean {
  return moments.some(moment => {
    const actions = (moment as Partial<LessonPlanMoment> | null)?.actions;
    return Array.isArray(actions) && actions.some(action => action?.action === "create"
      && (action.kind === "sandbox_widget" || ((action.kind === "visual" || action.kind === "image")
        && !joinsVisualStage(action.role, action.placement, widgetSection, earlierSections, groupVisualSection,
          action.kind === "visual" ? (action.content as LessonPlanVisualContent)?.capability : undefined))));
  });
}

export interface LessonPlanMoment {
  restart_numbers?: number[];
  narration?: string;
  delivery?: LessonPlanDelivery;
  actions: LessonPlanAction[];
  /** Marks on earlier math lines (section 2 on; OLL 0046), drawn after the moment's own lines. */
  math_marks?: LessonPlanMathMark[];
  /** Links between two math lines (section 2 on; OLL 0046). */
  math_links?: LessonPlanMathLink[];
}

export interface LessonPlanReusableItem {
  kind: LessonPlanReusableKind;
  board_kind?: LessonPlanBoardKind;
  capability?: LessonPlanCapability;
}

/** A question number a card practice opens the card on (OLL decision 0044): its address and its value in its type's field. */
export interface LessonPlanComponentOpening {
  parameter: string;
  number?: number;
  on?: boolean;
  choice?: string;
  number_text?: string;
}

export type LessonPlanStudentActivity =
  | {
    /**
     * A thinking question: asked in class, open after the lesson in its own card. A reference answer, when there is
     * one, stays collapsed in the card; a question with no single answer has none (OLL `reflections:no_answer`).
     */
    kind: "reflection";
    prompt: string;
    answer?: string;
    /** The board card that poses the question; the card opens under it. */
    reference: LessonPlanReference;
  }
  | {
    kind: "number_target";
    prompt: string;
    number_controls: Array<{
      number: number;
      controls: Array<"slider" | "geometry_point">;
    }>;
    expression?: LessonPlanMathExpression;
    value: number;
    tolerance: number;
    hints: string[];
    hint_after_attempts?: number;
    success_message?: string;
  }
  | {
    /** A question answered by typing a number; the program checks the answer. */
    kind: "numeric_answer";
    prompt: string;
    /** Whole number, decimal, fraction or mixed number, as a learner would type it. */
    answer: string;
    /** Arithmetic that gives the answer; the program evaluates it and rejects a mismatch. A decimal answer may be the check rounded to the places written. */
    check: string;
    unit?: string;
    simplest_fraction?: boolean;
    /** The board card that poses the question; the task opens under it. */
    reference: LessonPlanReference;
    hints: string[];
    hint_after_attempts?: number;
    success_message?: string;
  }
  | {
    /**
     * The learner's after-class practice on a card (owner 2026-11-28): the card's own fields, as its recipe declares
     * them (`card_practice.properties`; the times-ten card's amount and unit), beside the task's words; the program
     * builds the task's start, its completion and the answer row.
     */
    kind: "card_practice";
    card: { section: number; item: number };
    prompt: string;
    hints: string[];
    hint_after_attempts?: number;
    success_message?: string;
    [field: string]: unknown;
  }
  | {
    /**
     * A practice target on a component card's parameter (Phase 2A; OLL decision 0032 amendment 3): the card, the
     * parameter's address as a set writes it, the value in its type's field. OLL's own check, on the card where the task
     * opens, decides at compile whether it becomes a task.
     */
    kind: "component_target";
    card: { section: number; item: number };
    parameter: string;
    /**
     * The question's numbers the card opens on (OLL decision 0044), each written as a set writes it: the parameter and
     * its value in its type's field. This task and the later ones on the card start from them.
     */
    opens_with?: LessonPlanComponentOpening[];
    number?: number;
    on?: boolean;
    choice?: string;
    /** A number as the question writes it ("3/4"), for a number line's numbers (OLL decision 0039 §2). */
    number_text?: string;
    /** The unit a hundred grid's `shaded` target counts in (option A, owner 2026-12-08); the compiler converts it. */
    unit?: string;
    prompt: string;
    /** None: a card task carries no model hint (owner, 2026-12-08, A); a plan written before may still hold some, never compiled. */
    hints?: string[];
    hint_after_attempts?: number;
    success_message?: string;
    /**
     * Said after the section's last narration when the target becomes a task (owner, 2026-12-07, C(a)): an invitation
     * is never spoken for a task the lesson does not have. Only a target the lesson's last section writes has one.
     */
    invitation?: string;
  }
  | {
    /**
     * A value the card holds back, typed by the learner (OLL decision 0044): one of the answers the card's component
     * declares. OLL reads the expected answer from the card where the task opens; no model writes it.
     */
    kind: "component_answer";
    card: { section: number; item: number };
    ask: string;
    opens_with?: LessonPlanComponentOpening[];
    prompt: string;
    hints?: string[];
    hint_after_attempts?: number;
    success_message?: string;
  }
  | {
    kind: "scene3d_view";
    reference: LessonPlanReference;
    prompt: string;
    controls: Array<"orbit" | "zoom" | "preset" | "reset">;
    match: "view_direction" | "camera_pose";
    yaw: number;
    pitch: number;
    zoom: number;
    angular_tolerance: number;
    zoom_tolerance: number;
    hints: string[];
    hint_after_attempts?: number;
    success_message?: string;
  };

export interface LessonPlanSection {
  purpose: string;
  reusable_items?: LessonPlanReusableItem[];
  moments: LessonPlanMoment[];
  student_activities?: LessonPlanStudentActivity[];
}

/** One way to see the question (North Star M4, the Director's facts): the step that makes it simple, as the model wrote it. */
export interface LessonPlanApproach {
  key_step: string;
  /** Whether this way needs a formula learned beforehand; left out when the reply did not state it. */
  needs_formula?: boolean;
  /** Whether this way rests on a picture; left out when the reply did not state it. */
  uses_picture?: boolean;
}

/** The Director's facts as Coach keeps them: 1 to 3 approaches, the 1-based one the lesson opens with, and the key. */
export interface LessonPlanDirectorFacts {
  approaches?: LessonPlanApproach[];
  lead?: number;
  insight?: string;
}

export interface LessonPlan extends LessonPlanDirectorFacts {
  version: typeof LESSON_PLAN_VERSION;
  title: string;
  goals: string[];
  teaching_strategies?: string[];
  numbers?: LessonPlanNumber[];
  sections: LessonPlanSection[];
  close: LessonPlanClose;
}

/**
 * The lesson's result (C1, owner 2026-12-18): one line the outline states, `math` (LaTeX) or `text`. The compiler writes
 * it as the lesson's last board card, at the end of its last section, and it is the one card the close names (the
 * takeaway). Optional here: a plan without it (a library caller's, a reply that left it out) closes as before.
 */
export interface LessonPlanResult { kind: "math" | "text"; line: string }
export interface LessonPlanClose { summary: string; focus: LessonPlanReference[]; result?: LessonPlanResult }

/** A close's result, as stated, or undefined; a malformed one is never repaired (`lessonResult` is the reader). */
export function lessonResult(value: unknown): LessonPlanResult | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const { kind, line } = value as Record<string, unknown>;
  if ((kind !== "math" && kind !== "text") || typeof line !== "string" || !line.trim() || line.length > LESSON_RESULT_MAX) return undefined;
  return { kind, line: line.trim() };
}
export const LESSON_RESULT_MAX = 480;
function validateCloseResult(close: Record<string, unknown>, path: string): void {
  if (close.result === undefined) return;
  if (!lessonResult(close.result)) fail("LESSON_PLAN_CLOSE", `${path}.result`, `expected {kind: math or text, line: a non-empty string of at most ${LESSON_RESULT_MAX} characters}`);
}

export interface LessonPlanOutline extends LessonPlanDirectorFacts {
  version: typeof LESSON_PLAN_VERSION;
  title: string;
  goals: string[];
  teaching_strategies?: string[];
  numbers?: LessonPlanNumber[];
  request_coverage?: Array<{
    request_part: number;
    treatment: "teach" | "unsupported";
    sections: number[];
    reason?: string;
  }>;
  course_visuals?: Array<{
    capability: LessonPlanCapability;
    create_section: number;
    use_sections: number[];
    relation: "primary" | "supporting" | "comparison";
    related_visual?: number;
    reusable_item: number;
  }>;
  sections: Array<{
    purpose: string;
    allowed_capabilities: LessonPlanCapability[];
    reusable_items?: LessonPlanReusableItem[];
  }>;
  close: LessonPlanClose;
}

export interface LessonPlanSectionDraft {
  version: typeof LESSON_PLAN_VERSION;
  section: number;
  moments: LessonPlanMoment[];
  student_activities?: LessonPlanStudentActivity[];
}

export interface LessonPlanHostReference {
  target_id: string;
  type: "node" | "connection" | "group";
  label?: string;
  parts?: string[];
}

export interface ResolveLessonPlanOptions {
  /** The host must explicitly support interactive sandbox pages. */
  sandbox_widgets_enabled?: boolean;
  host_references?: LessonPlanHostReference[];
  image_resources?: Array<{ asset_id: string }>;
}

export interface ResolvedLessonPlanReference {
  path: string;
  target_id: string;
  authoring_alias: string;
  target_kind: "board_item" | "connection" | "group" | "host";
  board_kind?: LessonPlanBoardKind;
  capability?: LessonPlanCapability;
  part?: LessonPlanPartReference;
}

export interface ResolvedLessonPlan {
  plan: LessonPlan;
  numbers: Array<{ index: number; variable_id: string }>;
  sections: Array<{
    index: number;
    section_id: string;
    moments: Array<{
      index: number;
      moment_id: string;
      board_item_ids: string[];
      connection_ids: string[];
      group_ids: string[];
    }>;
    reusable_items: Array<{
      index: number;
      target_id: string;
      target_kind: LessonPlanReusableKind;
    }>;
  }>;
  references: ResolvedLessonPlanReference[];
}

export class LessonPlanError extends Error {
  readonly code: string;
  readonly path: string;
  /** The recipe that cannot show what the plan asks of it, when the fault is that recipe's. */
  readonly capability?: string;
  /**
   * The picture named by `capability` goes at once, with no repair: it shows a tap card's lesson numbers, and the
   * card is the need's picture (make-ten objective check 1: a number line on the card's numbers was refused three
   * times before it went, three calls and about 20 s each).
   */
  readonly withdrawAtOnce?: boolean;
  /** With `withdrawAtOnce`: the tap card whose numbers the picture shows, named instead when the picture cannot go alone. */
  readonly tapCard?: string;

  constructor(code: string, path: string, message: string, capability?: string, withdrawAtOnce?: boolean, tapCard?: string) {
    super(`${path}: ${message}`);
    this.name = "LessonPlanError";
    this.code = code;
    this.path = path;
    if (capability) this.capability = capability;
    if (capability && withdrawAtOnce) this.withdrawAtOnce = true;
    if (capability && withdrawAtOnce && tapCard) this.tapCard = tapCard;
  }
}

const FORBIDDEN_PARAMETER_KEYS = new Set([
  "id", "as", "key", "target", "targets", "anchor", "variable", "variables",
  "binding", "bindings", "members", "node_id", "target_id", "action_id",
  "lesson_id", "board_id", "base_revision",
]);

const deliveries = new Set<LessonPlanDelivery>(["neutral", "patient", "encouraging", "careful", "emphatic"]);
const boardKinds = new Set<LessonPlanBoardKind>(["text", "math", "shape", "note", "table", "image", "visual"]);
const emphasisValues = new Set<LessonPlanEmphasis>(["focus", "supporting", "warning", "resolved"]);
const teacherExpressions = new Set<LessonPlanTeacherExpression>(["neutral", "encouraging", "careful", "celebrating"]);

function fail(code: string, path: string, message: string): never {
  throw new LessonPlanError(code, path, message);
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    fail("LESSON_PLAN_TYPE", path, "expected an object");
  }
  return value as Record<string, unknown>;
}

function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) fail("LESSON_PLAN_TYPE", path, "expected an array");
  return value;
}

function allowedKeys(value: Record<string, unknown>, allowed: readonly string[], path: string): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (!allowedSet.has(key)) fail("LESSON_PLAN_UNKNOWN_FIELD", `${path}.${key}`, "unknown field");
  }
}

function nonEmptyString(value: unknown, path: string, max = 1_200): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > max) {
    fail("LESSON_PLAN_STRING", path, `expected a non-empty string of at most ${max} characters`);
  }
  return value;
}

function optionalString(value: unknown, path: string, max = 1_200): string | undefined {
  return value === undefined ? undefined : nonEmptyString(value, path, max);
}

/**
 * The kind a card practice field is checked against: its declared property, an enum's being its members' (the make-ten
 * card's addends, 1 to 9, are whole numbers; the times-ten card's units are words). Whether a value is one the card takes
 * is the card's own to check.
 */
function cardPracticeFieldKind(declared: CardPracticeProperty): CardPracticeProperty {
  const members = declared.enum ?? [];
  return declared.type || !members.length || !members.every((member) => typeof member === "number")
    ? declared : { type: members.every((member) => Number.isInteger(member)) ? "integer" : "number" };
}

/**
 * Why a card practice field is not of its declared kind (a whole number and its minimum, a number, or a word of 1 to 40
 * characters), or undefined: the lowering leaves such a practice out, recorded, before the plan would refuse it.
 */
export function cardPracticeFieldFault(value: unknown, declared: CardPracticeProperty): string | undefined {
  const property = cardPracticeFieldKind(declared);
  if (property.type === "integer") {
    return typeof value === "number" && Number.isInteger(value) && (property.minimum === undefined || value >= property.minimum)
      ? undefined : `a whole number${property.minimum === undefined ? "" : `, ${property.minimum} or more`}`;
  }
  if (property.type === "number") return typeof value === "number" && Number.isFinite(value) ? undefined : "a finite number";
  return typeof value === "string" && value.trim().length > 0 && value.length <= 40 ? undefined : "a non-empty word of at most 40 characters";
}

/** A card practice field's kind (`cardPracticeFieldKind`): a whole number (and its minimum), a number or a word. */
function validateCardPracticeField(value: unknown, declared: CardPracticeProperty, name: string, path: string): void {
  const property = cardPracticeFieldKind(declared);
  if (property.type === "integer") {
    if (typeof value !== "number" || !Number.isInteger(value) || (property.minimum !== undefined && value < property.minimum)) {
      fail("LESSON_PLAN_ACTIVITY", path, `a practice ${name} is a whole number${property.minimum === undefined ? "" : `, ${property.minimum} or more`}`);
    }
  } else if (property.type === "number") {
    finiteNumber(value, path);
  } else {
    nonEmptyString(value, path, 40);
  }
}

function finiteNumber(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) fail("LESSON_PLAN_NUMBER", path, "expected a finite number");
  return value;
}

function positiveIndex(value: unknown, path: string): number {
  if (!Number.isInteger(value) || (value as number) < 1) fail("LESSON_PLAN_INDEX", path, "expected a positive integer index");
  return value as number;
}

function optionalTiming(value: unknown, path: string): LessonPlanTiming | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !LESSON_PLAN_TIMINGS.includes(value as LessonPlanTiming)) fail("LESSON_PLAN_TIMING", path, "unsupported timing");
  return value as LessonPlanTiming;
}

function validateParameters(value: unknown, path: string): void {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    finiteNumber(value, path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => validateParameters(item, `${path}[${index}]`));
    return;
  }
  const object = record(value, path);
  for (const [key, item] of Object.entries(object)) {
    if (FORBIDDEN_PARAMETER_KEYS.has(key) || key.endsWith("_id")) {
      fail("LESSON_PLAN_MODEL_ID", `${path}.${key}`, "business identity fields are not allowed in model-authored parameters");
    }
    validateParameters(item, `${path}.${key}`);
  }
}

function recipeValidationContext(path: string, numberCount: number): RecipeValidationContext {
  return { path, numberCount, fail, record, array, validateMathExpression };
}

function validateMathExpression(
  value: unknown,
  path: string,
  numberCount: number,
  allowInput = false,
): number[] {
  const tokens = array(value, path);
  if (tokens.length === 0 || tokens.length > 128) fail("LESSON_PLAN_EXPRESSION", path, "expected 1 to 128 expression tokens");
  let stackDepth = 0;
  const numbers = new Set<number>();
  tokens.forEach((entry, index) => {
    const tokenPath = `${path}[${index}]`;
    const token = record(entry, tokenPath);
    const kind = token.kind;
    if (kind === "input") {
      allowedKeys(token, ["kind"], tokenPath);
      if (!allowInput) fail("LESSON_PLAN_EXPRESSION", tokenPath, "an independent input is not allowed here");
      stackDepth += 1;
    } else if (kind === "number") {
      allowedKeys(token, ["kind", "number"], tokenPath);
      const number = positiveIndex(token.number, `${tokenPath}.number`);
      if (number > numberCount) fail("LESSON_PLAN_NUMBER_REFERENCE", `${tokenPath}.number`, "number reference is unavailable");
      numbers.add(number);
      stackDepth += 1;
    } else if (kind === "literal") {
      allowedKeys(token, ["kind", "value"], tokenPath);
      finiteNumber(token.value, `${tokenPath}.value`);
      stackDepth += 1;
    } else if (kind === "constant") {
      allowedKeys(token, ["kind", "name"], tokenPath);
      if (!["pi", "e"].includes(String(token.name))) fail("LESSON_PLAN_EXPRESSION", `${tokenPath}.name`, "unsupported constant");
      stackDepth += 1;
    } else if (kind === "negate") {
      allowedKeys(token, ["kind"], tokenPath);
      if (stackDepth < 1) fail("LESSON_PLAN_EXPRESSION", tokenPath, "negate requires one earlier value");
    } else if (kind === "operator") {
      allowedKeys(token, ["kind", "operator"], tokenPath);
      if (!["add", "subtract", "multiply", "divide", "power"].includes(String(token.operator))) fail("LESSON_PLAN_EXPRESSION", `${tokenPath}.operator`, "unsupported operator");
      if (stackDepth < 2) fail("LESSON_PLAN_EXPRESSION", tokenPath, "binary operator requires two earlier values");
      stackDepth -= 1;
    } else if (kind === "function") {
      allowedKeys(token, ["kind", "name"], tokenPath);
      if (!["abs", "acos", "asin", "atan", "ceil", "cos", "exp", "floor", "ln", "log", "round", "sin", "sqrt", "tan"].includes(String(token.name))) fail("LESSON_PLAN_EXPRESSION", `${tokenPath}.name`, "unsupported function");
      if (stackDepth < 1) fail("LESSON_PLAN_EXPRESSION", tokenPath, "function requires one earlier value");
    } else {
      fail("LESSON_PLAN_EXPRESSION", `${tokenPath}.kind`, "unsupported expression token");
    }
  });
  if (stackDepth !== 1) fail("LESSON_PLAN_EXPRESSION", path, "expression tokens must produce exactly one result");
  return [...numbers];
}

function capability(value: unknown, path: string): LessonPlanCapability {
  if (typeof value !== "string" || !(value in LESSON_PLAN_CAPABILITIES)) {
    fail("LESSON_PLAN_CAPABILITY", path, "unsupported capability");
  }
  return value as LessonPlanCapability;
}

function validatePart(value: unknown, path: string): LessonPlanPartReference {
  const part = record(value, path);
  const kind = part.kind;
  if (kind === "capability") {
    allowedKeys(part, ["kind", "role"], path);
    return { kind, role: nonEmptyString(part.role, `${path}.role`, 80) };
  }
  if (kind === "index") {
    allowedKeys(part, ["kind", "index"], path);
    return { kind, index: positiveIndex(part.index, `${path}.index`) };
  }
  fail("LESSON_PLAN_PART", `${path}.kind`, "unsupported part reference");
}

/** A card named by its reusable slot (`card_move`, `card_practice`): a section up to this one, and an item there. */
/**
 * A card practice's opening (OLL decision 0044) as the plan holds it: a list of parameters, each with its value in one of
 * the value fields. Whether each is a parameter the card's lesson sets, its type and the state it makes are the
 * compiler's to check with OLL's own check: a fault leaves only that task out, recorded.
 */
function validateComponentOpening(value: unknown, path: string): void {
  if (value === undefined) return;
  const items = array(value, path);
  if (items.length === 0 || items.length > 8) fail("LESSON_PLAN_ACTIVITY", path, "from 1 to 8 numbers the card opens on");
  items.forEach((item, index) => {
    const opening = record(item, `${path}[${index}]`);
    allowedKeys(opening, ["parameter", "number", "on", "choice", "number_text"], `${path}[${index}]`);
    if (typeof opening.parameter !== "string" || !opening.parameter) fail("LESSON_PLAN_ACTIVITY", `${path}[${index}].parameter`, "the parameter's address, as a set writes it");
  });
}

function validateCardSlot(value: unknown, path: string, sectionIndex: number): void {
  const card = record(value, path);
  allowedKeys(card, ["section", "item"], path);
  const section = positiveIndex(card.section, `${path}.section`);
  positiveIndex(card.item, `${path}.item`);
  if (section > sectionIndex) fail("LESSON_PLAN_REFERENCE_ORDER", `${path}.section`, "a card is named in its own section or a later one");
}

/**
 * The capability of the picture a card slot holds in the plan as written (the create in the slot's section that fills
 * its item), or undefined when no picture fills it.
 */
function cardCapabilityAt(sections: readonly unknown[], value: unknown): string | undefined {
  const card = value as { section?: unknown; item?: unknown };
  const section = sections[Number(card.section) - 1] as { moments?: unknown } | undefined;
  for (const moment of Array.isArray(section?.moments) ? section!.moments as unknown[] : []) {
    const actions = (moment as { actions?: unknown } | null)?.actions;
    for (const raw of Array.isArray(actions) ? actions : []) {
      const action = raw as { action?: unknown; kind?: unknown; reusable_item?: unknown; content?: { capability?: unknown } } | null;
      if (action?.action === "create" && action.kind === "visual" && action.reusable_item === card.item) {
        return typeof action.content?.capability === "string" ? action.content.capability : undefined;
      }
    }
  }
  return undefined;
}

/** "a, b or c". */
const orList = (names: readonly string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names.join(""));

function validateReference(value: unknown, path: string, presentation = false): LessonPlanReference {
  const ref = record(value, path);
  if (presentation && ref.source === "active_widget") {
    allowedKeys(ref, ["source"], path);
    return { source: "active_widget" };
  }
  const part = ref.part === undefined ? undefined : validatePart(ref.part, `${path}.part`);
  if (ref.source === "local_board_item" || ref.source === "local_connection" || ref.source === "local_group") {
    allowedKeys(ref, ["source", "moment", "item", "part"], path);
    return {
      source: ref.source,
      moment: positiveIndex(ref.moment, `${path}.moment`),
      item: positiveIndex(ref.item, `${path}.item`),
      ...(part ? { part } : {}),
    };
  }
  if (ref.source === "reusable") {
    allowedKeys(ref, ["source", "section", "item", "part"], path);
    return {
      source: "reusable",
      section: positiveIndex(ref.section, `${path}.section`),
      item: positiveIndex(ref.item, `${path}.item`),
      ...(part ? { part } : {}),
    };
  }
  if (ref.source === "host") {
    allowedKeys(ref, ["source", "reference", "part"], path);
    return {
      source: "host",
      reference: positiveIndex(ref.reference, `${path}.reference`),
      ...(part ? { part } : {}),
    };
  }
  fail("LESSON_PLAN_REFERENCE", `${path}.source`, "unsupported reference source");
}

function validatePlacement(value: unknown, path: string, allowWidgetAnchor: boolean): LessonPlanPlacement {
  const placement = record(value, path);
  allowedKeys(placement, ["relation", "reference", "align", "gap"], path);
  const relation = placement.relation;
  const relations = new Set(["new_region", "below", "above", "left_of", "right_of", "near", "inside", "overlay"]);
  if (typeof relation !== "string" || !relations.has(relation)) fail("LESSON_PLAN_PLACEMENT", `${path}.relation`, "unsupported placement relation");
  const reference = placement.reference === undefined ? undefined : validateReference(placement.reference, `${path}.reference`, allowWidgetAnchor && relation === "right_of");
  if (relation === "new_region" && reference) fail("LESSON_PLAN_PLACEMENT", `${path}.reference`, "new_region cannot have a reference");
  if (relation !== "new_region" && !reference) fail("LESSON_PLAN_PLACEMENT", `${path}.reference`, "relative placement requires a reference");
  if (placement.align !== undefined && !["start", "center", "end"].includes(String(placement.align))) fail("LESSON_PLAN_PLACEMENT", `${path}.align`, "unsupported alignment");
  if (placement.gap !== undefined && !["tight", "normal", "wide"].includes(String(placement.gap))) fail("LESSON_PLAN_PLACEMENT", `${path}.gap`, "unsupported gap");
  return placement as unknown as LessonPlanPlacement;
}

// OLL validates the envelope (including UTF-8 size) before its separate, non-executing
// page checker parses markup, CSS and script. Keep diagnostics small enough for a retry.
function validateWidget(content: JsonObject, path: string): void {
  const reject = (at: string, message: string): never => {
    // OLL appends JSON pointer segments to the plan path. Never echo an unbounded field name.
    const suffix = at.slice(path.length).replace(/\/(\d+)(?=\/|$)/gu, "[$1]").replaceAll("/", ".");
    fail("LESSON_PLAN_SANDBOX_WIDGET", path + suffix.slice(0, 120), message.slice(0, 600));
  };
  validateSandboxWidgetContent(content, path, reject);
  const page = content as unknown as LessonPlanWidgetContent;
  const problems = checkSandboxWidget(page);
  if (problems.length) {
    // Repeated calls to one unsupported method should not crowd out other fixes.
    const details = [...new Set(problems.map(({ rule, line, message }) =>
      `${rule}${line ? " line " + line : ""}: ${message.slice(0, 120)}`))].slice(0, 3);
    reject(`${path}.html`, `Fix sandbox_widget or replace it with board notes. ${details.join(" / ")}`);
  }
  if (widgetGradesAnswers(page.html)) {
    reject(`${path}.html`, "Remove grading and answer checks. Use the widget only for exploration and ask a separate question.");
  }
}

function validateBoardContent(kind: LessonPlanBoardKind, value: unknown, path: string, numberCount: number, resourceCount: number): LessonPlanBoardContent {
  const content = record(value, path);
  if (kind === "sandbox_widget") {
    validateWidget(content as JsonObject, path);
  } else if (kind === "text" || kind === "shape") {
    allowedKeys(content, ["text"], path);
    nonEmptyString(content.text, `${path}.text`);
  } else if (kind === "math") {
    allowedKeys(content, ["latex"], path);
    nonEmptyString(content.latex, `${path}.latex`);
  } else if (kind === "note") {
    allowedKeys(content, ["title", "items"], path);
    nonEmptyString(content.title, `${path}.title`, 240);
    const items = array(content.items, `${path}.items`);
    if (items.length === 0) fail("LESSON_PLAN_CONTENT", `${path}.items`, "note requires at least one item");
    items.forEach((item, index) => nonEmptyString(item, `${path}.items[${index}]`));
  } else if (kind === "table") {
    allowedKeys(content, ["columns", "rows"], path);
    const columns = array(content.columns, `${path}.columns`);
    if (columns.length === 0) fail("LESSON_PLAN_CONTENT", `${path}.columns`, "table requires columns");
    columns.forEach((item, index) => nonEmptyString(item, `${path}.columns[${index}]`));
    const rows = array(content.rows, `${path}.rows`);
    rows.forEach((row, rowIndex) => {
      const cells = array(row, `${path}.rows[${rowIndex}]`);
      if (cells.length !== columns.length) fail("LESSON_PLAN_CONTENT", `${path}.rows[${rowIndex}]`, "row width must equal column count");
      cells.forEach((cell, columnIndex) => {
        if (typeof cell === "number") finiteNumber(cell, `${path}.rows[${rowIndex}][${columnIndex}]`);
        else nonEmptyString(cell, `${path}.rows[${rowIndex}][${columnIndex}]`);
      });
    });
  } else if (kind === "image") {
    allowedKeys(content, ["resource", "alt"], path);
    const index = positiveIndex(content.resource, `${path}.resource`);
    if (index > resourceCount) fail("LESSON_PLAN_IMAGE_RESOURCE", `${path}.resource`, "image resource is unavailable");
    optionalString(content.alt, `${path}.alt`, 480);
  } else {
    allowedKeys(content, ["capability", "parameters", "numbers"], path);
    const visualCapability = capability(content.capability, `${path}.capability`);
    const hooks = RECIPE_HOOKS[visualCapability];
    const hookContext = recipeValidationContext(path, numberCount);
    if (content.parameters !== undefined) validateParameters(content.parameters, `${path}.parameters`);
    hooks?.validate_parameters?.(content.parameters, hookContext);
    if (content.numbers !== undefined) {
      const numbers = array(content.numbers, `${path}.numbers`);
      if (numbers.length > 16) fail("LESSON_PLAN_CONTENT", `${path}.numbers`, "too many number references");
      numbers.forEach((item, index) => {
        const number = positiveIndex(item, `${path}.numbers[${index}]`);
        if (number > numberCount) fail("LESSON_PLAN_NUMBER_REFERENCE", `${path}.numbers[${index}]`, "number reference is unavailable");
      });
      hooks?.validate_numbers?.(numbers, content, hookContext);
    }
  }
  return content as LessonPlanBoardContent;
}

interface TargetRecord {
  id: string;
  authoringAlias: string;
  kind: LessonPlanReusableKind | "host";
  boardKind?: LessonPlanBoardKind;
  capability?: LessonPlanCapability;
  hostParts?: Set<string>;
  earliestVisualSection?: number;
}

function pad(index: number): string {
  return String(index).padStart(2, "0");
}

function localKey(section: number, moment: number, kind: LessonPlanReusableKind, item: number): string {
  return `${section}:${moment}:${kind}:${item}`;
}

function reusableKey(section: number, item: number): string {
  return `${section}:${item}`;
}

function assertPart(target: TargetRecord, part: LessonPlanPartReference | undefined, path: string): void {
  if (!part) return;
  if (part.kind === "capability") {
    if (!target.capability) fail("LESSON_PLAN_PART", path, "capability part requires a visual capability target");
    const roles: readonly string[] = LESSON_PLAN_CAPABILITIES[target.capability];
    if (!roles.includes(part.role)) fail("LESSON_PLAN_PART", path, `capability '${target.capability}' has no part '${part.role}'`);
  } else if (part.kind === "index") {
    if (!target.hostParts) fail("LESSON_PLAN_PART", path, "index parts are only available on host nodes");
    if (part.index > target.hostParts.size) fail("LESSON_PLAN_PART", path, "host part is unavailable");
  }
}

export function validateLessonPlanNumbers(value: unknown, path: string): unknown[] {
  const numbers = value === undefined ? [] : array(value, path);
  if (numbers.length > 16) fail("LESSON_PLAN_NUMBERS", path, "expected at most 16 numeric states");
  numbers.forEach((entry, index) => {
    const numberPath = `${path}[${index}]`;
    const number = record(entry, numberPath);
    allowedKeys(number, ["initial", "min", "max", "label", "unit", "student_control"], numberPath);
    const initial = finiteNumber(number.initial, `${numberPath}.initial`);
    const min = finiteNumber(number.min, `${numberPath}.min`);
    const max = finiteNumber(number.max, `${numberPath}.max`);
    if (!(min < max && initial >= min && initial <= max)) {
      fail("LESSON_PLAN_NUMBER_RANGE", numberPath, "expected min < max and initial inside the range");
    }
    optionalString(number.label, `${numberPath}.label`, 80);
    optionalString(number.unit, `${numberPath}.unit`, 32);
    if (number.student_control === undefined) return;
    const controlPath = `${numberPath}.student_control`;
    const control = record(number.student_control, controlPath);
    allowedKeys(control, ["kind", "step"], controlPath);
    if (control.kind !== "slider") fail("LESSON_PLAN_CONTROL", `${controlPath}.kind`, "only slider is supported");
    if (control.step === undefined) return;
    const step = finiteNumber(control.step, `${controlPath}.step`);
    if (step <= 0 || step > max - min) {
      fail("LESSON_PLAN_CONTROL", `${controlPath}.step`, "step must be positive and inside the range");
    }
    if ((max - min) / step > 1_000) {
      fail(
        "LESSON_PLAN_CONTROL_RESOLUTION",
        `${controlPath}.step`,
        "a slider cannot expose more than 1000 distinct intervals; use a coarser step or a smaller range",
      );
    }
  });
  return numbers;
}

const DIRECTOR_FACT_KEYS = ["approaches", "lead", "insight"] as const;

/**
 * The Director's facts as Coach keeps them, after the program settled the reply (`settleDirectorFacts`): an outline or
 * plan has either none of them, or 1 to 3 approaches with a lead among them and an optional insight. The text has no
 * length limit (a long sentence is still the model's own), so this check cannot fail a lesson the program settled.
 */
function validateDirectorFacts(root: Record<string, unknown>, path: string): void {
  if (root.approaches === undefined) {
    if (root.lead !== undefined || root.insight !== undefined) {
      fail("LESSON_PLAN_DIRECTOR", path, "lead and insight are kept only with the approaches they belong to");
    }
    return;
  }
  const approaches = array(root.approaches, `${path}.approaches`);
  if (approaches.length < 1 || approaches.length > 3) fail("LESSON_PLAN_DIRECTOR", `${path}.approaches`, "expected 1 to 3 approaches");
  approaches.forEach((entry, index) => {
    const approachPath = `${path}.approaches[${index}]`;
    const approach = record(entry, approachPath);
    allowedKeys(approach, ["key_step", "needs_formula", "uses_picture"], approachPath);
    if (typeof approach.key_step !== "string" || approach.key_step.trim().length === 0) {
      fail("LESSON_PLAN_DIRECTOR", `${approachPath}.key_step`, "expected a non-empty string");
    }
    for (const fact of ["needs_formula", "uses_picture"] as const) {
      if (approach[fact] !== undefined && typeof approach[fact] !== "boolean") fail("LESSON_PLAN_DIRECTOR", `${approachPath}.${fact}`, "expected true or false");
    }
  });
  if (!Number.isInteger(root.lead) || Number(root.lead) < 1 || Number(root.lead) > approaches.length) {
    fail("LESSON_PLAN_DIRECTOR", `${path}.lead`, "expected the 1-based position of one of the approaches");
  }
  if (root.insight !== undefined && (typeof root.insight !== "string" || root.insight.trim().length === 0)) {
    fail("LESSON_PLAN_DIRECTOR", `${path}.insight`, "expected a non-empty string");
  }
}

export function resolveLessonPlan(value: unknown, options: ResolveLessonPlanOptions = {}): ResolvedLessonPlan {
  const root = record(value, "$lessonPlan");
  allowedKeys(root, ["version", "title", "goals", "teaching_strategies", ...DIRECTOR_FACT_KEYS, "numbers", "sections", "close"], "$lessonPlan");
  if (root.version !== LESSON_PLAN_VERSION) fail("LESSON_PLAN_VERSION", "$lessonPlan.version", `expected '${LESSON_PLAN_VERSION}'`);
  nonEmptyString(root.title, "$lessonPlan.title", 160);
  const goals = array(root.goals, "$lessonPlan.goals");
  if (goals.length < 1 || goals.length > 8) fail("LESSON_PLAN_GOALS", "$lessonPlan.goals", "expected 1 to 8 goals");
  goals.forEach((goal, index) => nonEmptyString(goal, `$lessonPlan.goals[${index}]`, 480));
  if (root.teaching_strategies !== undefined) {
    const strategies = array(root.teaching_strategies, "$lessonPlan.teaching_strategies");
    if (strategies.length > 16) fail("LESSON_PLAN_STRATEGIES", "$lessonPlan.teaching_strategies", "expected at most 16 strategies");
    strategies.forEach((strategy, index) => nonEmptyString(strategy, `$lessonPlan.teaching_strategies[${index}]`, 240));
  }
  validateDirectorFacts(root, "$lessonPlan");

  const rawNumbers = validateLessonPlanNumbers(root.numbers, "$lessonPlan.numbers");

  const hostReferences = options.host_references ?? [];
  const imageResources = options.image_resources ?? [];
  imageResources.forEach((resource, index) => {
    nonEmptyString(resource.asset_id, `$options.image_resources[${index}].asset_id`);
  });
  const hosts = new Map<number, TargetRecord>();
  hostReferences.forEach((host, index) => {
    nonEmptyString(host.target_id, `$options.host_references[${index}].target_id`);
    if (!["node", "connection", "group"].includes(host.type)) {
      fail("LESSON_PLAN_HOST_REFERENCE", `$options.host_references[${index}].type`, "unsupported host reference type");
    }
    optionalString(host.label, `$options.host_references[${index}].label`, 160);
    if (host.type !== "node" && (host.parts?.length ?? 0) > 0) {
      fail("LESSON_PLAN_HOST_REFERENCE", `$options.host_references[${index}].parts`, "only host nodes can expose parts");
    }
    hosts.set(index + 1, {
      id: host.target_id,
      authoringAlias: `host-${pad(index + 1)}`,
      kind: "host",
      hostParts: new Set(host.parts ?? []),
    });
  });

  let widgetCount = 0;
  let widget: { content: JsonObject; target: TargetRecord; section: number } | undefined;
  const rawSections = array(root.sections, "$lessonPlan.sections");
  if (rawSections.length < 1 || rawSections.length > 24) fail("LESSON_PLAN_SECTIONS", "$lessonPlan.sections", "expected 1 to 24 sections");
  const locals = new Map<string, TargetRecord>();
  const reusables = new Map<string, TargetRecord>();
  const references: ResolvedLessonPlanReference[] = [];
  const visuallyBoundNumbers = new Set<number>();
  const requiredVisualNumberUses: Array<{ number: number; path: string }> = [];
  // Numbers of a card that moves them by its own rules (the trading mat): the card sets their range and
  // checks every move itself, with the reason, so the range the model wrote is not what refuses a move.
  const cardMovedNumbers = new Set<number>();
  const resolvedSections: ResolvedLessonPlan["sections"] = [];

  const resolveReference = (raw: unknown, path: string, sectionIndex: number, momentIndex: number, presentation = false): TargetRecord => {
    const ref = validateReference(raw, path, presentation);
    let target: TargetRecord | undefined;
    if (ref.source === "active_widget") {
      if (!widget) fail("LESSON_PLAN_REFERENCE", path, "No active widget in this stage.");
      target = widget.target;
    } else if (ref.source === "host") {
      target = hosts.get(ref.reference);
      if (!target) fail("LESSON_PLAN_HOST_REFERENCE", path, "host reference is unavailable");
    } else if (ref.source === "reusable") {
      if (ref.section > sectionIndex) fail("LESSON_PLAN_REFERENCE_ORDER", path, "reusable references cannot point to a future section");
      target = reusables.get(reusableKey(ref.section, ref.item));
      if (!target) fail("LESSON_PLAN_REFERENCE", path, "reusable item has not been filled");
    } else {
      if (ref.moment > momentIndex) fail("LESSON_PLAN_REFERENCE_ORDER", path, "local references cannot point to a future moment");
      const kind: LessonPlanReusableKind = ref.source === "local_board_item"
        ? "board_item"
        : ref.source === "local_connection" ? "connection" : "group";
      target = locals.get(localKey(sectionIndex, ref.moment, kind, ref.item));
      if (!target) fail("LESSON_PLAN_REFERENCE", path, "local item does not exist");
    }
    assertPart(target, ref.part, `${path}.part`);
    references.push({
      path,
      target_id: target.id,
      authoring_alias: target.authoringAlias,
      target_kind: target.kind,
      ...(target.boardKind ? { board_kind: target.boardKind } : {}),
      ...(target.capability ? { capability: target.capability } : {}),
      ...(ref.part ? { part: ref.part } : {}),
    });
    return target;
  };

  rawSections.forEach((rawSection, sectionOffset) => {
    const sectionIndex = sectionOffset + 1;
    const path = `$lessonPlan.sections[${sectionOffset}]`;
    const section = record(rawSection, path);
    allowedKeys(section, ["purpose", "reusable_items", "moments", "student_activities"], path);
    nonEmptyString(section.purpose, `${path}.purpose`, 480);
    const reusableDeclarations = section.reusable_items === undefined
      ? [] : array(section.reusable_items, `${path}.reusable_items`);
    if (reusableDeclarations.length > 32) fail("LESSON_PLAN_REUSABLE", `${path}.reusable_items`, "expected at most 32 reusable items");
    const declarations = reusableDeclarations.map((entry, declarationOffset) => {
      const declarationPath = `${path}.reusable_items[${declarationOffset}]`;
      const declaration = record(entry, declarationPath);
      allowedKeys(declaration, ["kind", "board_kind", "capability"], declarationPath);
      if (!["board_item", "connection", "group"].includes(String(declaration.kind))) fail("LESSON_PLAN_REUSABLE", `${declarationPath}.kind`, "unsupported reusable item kind");
      if (declaration.kind === "board_item") {
        if (typeof declaration.board_kind !== "string" || !boardKinds.has(declaration.board_kind as LessonPlanBoardKind)) fail("LESSON_PLAN_REUSABLE", `${declarationPath}.board_kind`, "board_item requires a supported board_kind");
        if (declaration.board_kind === "visual") capability(declaration.capability, `${declarationPath}.capability`);
        else if (declaration.capability !== undefined) fail("LESSON_PLAN_REUSABLE", `${declarationPath}.capability`, "only visual board items declare a capability");
      } else if (declaration.board_kind !== undefined || declaration.capability !== undefined) {
        fail("LESSON_PLAN_REUSABLE", declarationPath, "connection and group declarations do not use board_kind or capability");
      }
      return declaration as unknown as LessonPlanReusableItem;
    });
    const assigned = new Map<number, TargetRecord>();
    const assignReusable = (slotValue: unknown, target: TargetRecord, assignmentPath: string): void => {
      if (slotValue === undefined) return;
      const slot = positiveIndex(slotValue, assignmentPath);
      const declaration = declarations[slot - 1];
      if (!declaration) fail("LESSON_PLAN_REUSABLE", assignmentPath, "reusable slot is not declared");
      if (assigned.has(slot)) fail("LESSON_PLAN_REUSABLE", assignmentPath, "reusable slot is filled more than once");
      if (declaration.kind !== target.kind) fail("LESSON_PLAN_REUSABLE", assignmentPath, "reusable slot kind does not match the created item");
      if (target.kind === "board_item") {
        if (declaration.board_kind !== target.boardKind) fail("LESSON_PLAN_REUSABLE", assignmentPath, "reusable board kind does not match");
        if (declaration.capability !== target.capability) fail("LESSON_PLAN_REUSABLE", assignmentPath, "reusable capability does not match");
      }
      assigned.set(slot, target);
    };

    const rawMoments = array(section.moments, `${path}.moments`);
    if (rawMoments.length < 1 || rawMoments.length > 12) fail("LESSON_PLAN_MOMENTS", `${path}.moments`, "expected 1 to 12 moments");
    const resolvedMoments: ResolvedLessonPlan["sections"][number]["moments"] = [];
    // Reserve a new row before reading any actions, even when its visual
    // arrives later. A premature state must never change the previous row.
    if (widget && opensVisualStage(rawMoments, widget.section, rawSections.slice(0, sectionOffset),
      (section, item) => reusables.get(reusableKey(section, item))?.earliestVisualSection)) widget = undefined;
    rawMoments.forEach((rawMoment, momentOffset) => {
      const momentIndex = momentOffset + 1;
      const momentPath = `${path}.moments[${momentOffset}]`;
      const moment = record(rawMoment, momentPath);
      allowedKeys(moment, ["narration", "delivery", "actions", "restart_numbers", "math_marks", "math_links"], momentPath);
      // Marks and links: their shape here; whether each names a line and text the board has is settled when compiling.
      const mathTarget = (value: unknown, at: string) => {
        const target = record(value, at);
        allowedKeys(target, ["line", "text", "nth"], at);
        nonEmptyString(target.line, `${at}.line`, 8);
        nonEmptyString(target.text, `${at}.text`, 240);
        if (target.nth !== undefined && (!Number.isInteger(target.nth) || Number(target.nth) < 1 || Number(target.nth) > 9)) fail("LESSON_PLAN_MATH_ANNOTATION", `${at}.nth`, "expected an integer from 1 to 9");
      };
      if (moment.math_marks !== undefined) array(moment.math_marks, `${momentPath}.math_marks`).forEach((entry, index) => {
        const at = `${momentPath}.math_marks[${index}]`;
        const mark = record(entry, at);
        allowedKeys(mark, ["line", "text", "nth", "style", "label"], at);
        mathTarget({ line: mark.line, text: mark.text, ...(mark.nth === undefined ? {} : { nth: mark.nth }) }, at);
        if (!["loop", "underline", "box"].includes(String(mark.style))) fail("LESSON_PLAN_MATH_ANNOTATION", `${at}.style`, "expected loop, underline or box");
        optionalString(mark.label, `${at}.label`);
      });
      if (moment.math_links !== undefined) array(moment.math_links, `${momentPath}.math_links`).forEach((entry, index) => {
        const at = `${momentPath}.math_links[${index}]`;
        const link = record(entry, at);
        allowedKeys(link, ["from", "to", "label"], at);
        mathTarget(link.from, `${at}.from`);
        mathTarget(link.to, `${at}.to`);
        optionalString(link.label, `${at}.label`);
      });
      if (moment.restart_numbers !== undefined) {
        const restarts = array(moment.restart_numbers, `${momentPath}.restart_numbers`);
        if (!restarts.length || new Set(restarts).size !== restarts.length) fail("LESSON_PLAN_PHASE_START", momentPath, "restart_numbers must be nonempty and unique");
        for (const number of restarts) {
          const index = positiveIndex(number, `${momentPath}.restart_numbers`);
          if (index > rawNumbers.length) fail("LESSON_PLAN_PHASE_START", momentPath, "unknown restart number");
        }
      }
      optionalString(moment.narration, `${momentPath}.narration`);
      if (moment.delivery !== undefined && (typeof moment.delivery !== "string" || !deliveries.has(moment.delivery as LessonPlanDelivery))) fail("LESSON_PLAN_DELIVERY", `${momentPath}.delivery`, "unsupported delivery");
      const actions = array(moment.actions, `${momentPath}.actions`);
      if (actions.length > 48) fail("LESSON_PLAN_ACTIONS", `${momentPath}.actions`, "expected at most 48 ordered actions");
      const boardItemIds: string[] = [];
      const connectionIds: string[] = [];
      const groupIds: string[] = [];
      let widgetWriteRank = -1;
      let boardItemIndex = 0;
      let connectionIndex = 0;
      let groupIndex = 0;
      actions.forEach((entry, actionOffset) => {
        const itemPath = `${momentPath}.actions[${actionOffset}]`;
        const action = record(entry, itemPath);
        const actionKind = action.action;
        if ((actionKind === "widget_state" || (actionKind === "create" && action.kind === "sandbox_widget"))
          && options.sandbox_widgets_enabled !== true) {
          fail("LESSON_PLAN_SANDBOX_WIDGET", itemPath, "Sandbox widgets require explicit host opt-in.");
        }
        if (actionKind === "create") {
          allowedKeys(action, ["action", "kind", "role", "content", "timing", "placement", "reusable_item", "distinct_visual", "continues"], itemPath);
          if (action.continues !== undefined && (action.kind !== "math" || typeof action.continues !== "boolean")) {
            fail("LESSON_PLAN_MATH_ANNOTATION", `${itemPath}.continues`, "continues is a boolean on a math create");
          }
          if (action.kind !== "sandbox_widget" && (typeof action.kind !== "string" || !boardKinds.has(action.kind as LessonPlanBoardKind))) fail("LESSON_PLAN_BOARD_KIND", `${itemPath}.kind`, "unsupported board item kind");
          const kind = action.kind as LessonPlanBoardKind;
          nonEmptyString(action.role, `${itemPath}.role`, 80);
          optionalTiming(action.timing, `${itemPath}.timing`);
          const allowWidgetAnchor = (kind === "visual" || kind === "image")
            && (action.role === "comparison_visual" || action.role === "supporting_visual");
          const placement = validatePlacement(action.placement, `${itemPath}.placement`, allowWidgetAnchor);
          if (placement.reference) resolveReference(placement.reference, `${itemPath}.placement.reference`, sectionIndex, momentIndex, allowWidgetAnchor);
          const content = validateBoardContent(kind, action.content, `${itemPath}.content`, rawNumbers.length, imageResources.length);
          if (kind === "sandbox_widget") {
            if (widget || action.reusable_item !== undefined) fail("LESSON_PLAN_SANDBOX_WIDGET", itemPath, "Write at most one new widget per section without a reusable slot. Change it with widget_state.");
            if (++widgetCount > SANDBOX_WIDGET_LIMITS.liveFrames) {
              fail("LESSON_PLAN_SANDBOX_WIDGET", itemPath, "All interactive frames are in use. Write a native visual or board card.");
            }
            widgetWriteRank = actionTimingRank(action.timing);
          }
          if (action.distinct_visual !== undefined) {
            if (kind !== "visual" || typeof action.distinct_visual !== "boolean") {
              fail("LESSON_PLAN_COURSE_VISUAL", `${itemPath}.distinct_visual`, "distinct_visual is only valid on visual creates");
            }
          }
          if (kind === "visual") {
            const visualContent = content as LessonPlanVisualContent;
            const boundNumbers = RECIPE_HOOKS[visualContent.capability]?.bound_numbers?.(visualContent);
            for (const number of boundNumbers ?? visualContent.numbers ?? []) visuallyBoundNumbers.add(number);
            if (RECIPE_HOOKS[visualContent.capability]?.number_moves) for (const number of visualContent.numbers ?? []) cardMovedNumbers.add(number);
          }
          boardItemIndex += 1;
          const id = `section-${pad(sectionIndex)}-moment-${pad(momentIndex)}-item-${pad(boardItemIndex)}`;
          const target: TargetRecord = { id, authoringAlias: id, kind: "board_item", boardKind: kind };
          if (kind === "visual" || kind === "image" || kind === "sandbox_widget") target.earliestVisualSection = sectionIndex;
          if (kind === "sandbox_widget") widget = { content: content as JsonObject, target, section: sectionIndex };
          if (kind === "visual") target.capability = (content as LessonPlanVisualContent).capability;
          locals.set(localKey(sectionIndex, momentIndex, "board_item", boardItemIndex), target);
          boardItemIds.push(id);
          assignReusable(action.reusable_item, target, `${itemPath}.reusable_item`);
        } else if (actionKind === "revise") {
          allowedKeys(action, ["action", "reference", "kind", "content", "reason", "timing"], itemPath);
          const target = resolveReference(action.reference, `${itemPath}.reference`, sectionIndex, momentIndex);
          if (target.boardKind === "sandbox_widget") fail("LESSON_PLAN_SANDBOX_WIDGET", itemPath, "A widget cannot be revised. Use widget_state.");
          if (typeof action.kind !== "string" || !boardKinds.has(action.kind as LessonPlanBoardKind)) fail("LESSON_PLAN_BOARD_KIND", `${itemPath}.kind`, "unsupported revision board kind");
          const revisionKind = action.kind as LessonPlanBoardKind;
          if (target.kind !== "board_item" || !target.boardKind) fail("LESSON_PLAN_ACTION_TARGET", `${itemPath}.reference`, "revise requires a board item created by this lesson; host board references are read-only");
          if (target.boardKind !== revisionKind) fail("LESSON_PLAN_ACTION_TARGET", `${itemPath}.kind`, "revision kind must match the board item");
          validateBoardContent(revisionKind, action.content, `${itemPath}.content`, rawNumbers.length, imageResources.length);
          nonEmptyString(action.reason, `${itemPath}.reason`, 480);
          optionalTiming(action.timing, `${itemPath}.timing`);
        } else if (actionKind === "emphasize") {
          allowedKeys(action, ["action", "reference", "emphasis", "timing"], itemPath);
          resolveReference(action.reference, `${itemPath}.reference`, sectionIndex, momentIndex);
          if (typeof action.emphasis !== "string" || !emphasisValues.has(action.emphasis as LessonPlanEmphasis)) fail("LESSON_PLAN_EMPHASIS", `${itemPath}.emphasis`, "unsupported emphasis");
          optionalTiming(action.timing, `${itemPath}.timing`);
        } else if (actionKind === "connect") {
          allowedKeys(action, ["action", "from_ref", "to_ref", "relation", "label", "timing", "reusable_item"], itemPath);
          resolveReference(action.from_ref, `${itemPath}.from_ref`, sectionIndex, momentIndex);
          resolveReference(action.to_ref, `${itemPath}.to_ref`, sectionIndex, momentIndex);
          nonEmptyString(action.relation, `${itemPath}.relation`, 80);
          optionalString(action.label, `${itemPath}.label`, 160);
          optionalTiming(action.timing, `${itemPath}.timing`);
          connectionIndex += 1;
          const id = `section-${pad(sectionIndex)}-moment-${pad(momentIndex)}-connection-${pad(connectionIndex)}`;
          const target: TargetRecord = { id, authoringAlias: id, kind: "connection" };
          locals.set(localKey(sectionIndex, momentIndex, "connection", connectionIndex), target);
          connectionIds.push(id);
          assignReusable(action.reusable_item, target, `${itemPath}.reusable_item`);
        } else if (actionKind === "group") {
          allowedKeys(action, ["action", "role", "label", "members", "timing", "reusable_item"], itemPath);
          nonEmptyString(action.role, `${itemPath}.role`, 80);
          nonEmptyString(action.label, `${itemPath}.label`, 160);
          const members = array(action.members, `${itemPath}.members`);
          if (members.length === 0) fail("LESSON_PLAN_GROUP", `${itemPath}.members`, "group requires members");
          const targets = members.map((member, index) => resolveReference(member, `${itemPath}.members[${index}]`, sectionIndex, momentIndex));
          optionalTiming(action.timing, `${itemPath}.timing`);
          groupIndex += 1;
          const id = `section-${pad(sectionIndex)}-moment-${pad(momentIndex)}-group-${pad(groupIndex)}`;
          const target: TargetRecord = { id, authoringAlias: id, kind: "group" };
          for (const member of targets) {
            if (member.earliestVisualSection !== undefined) {
              target.earliestVisualSection = Math.min(target.earliestVisualSection ?? sectionIndex, member.earliestVisualSection);
            }
          }
          locals.set(localKey(sectionIndex, momentIndex, "group", groupIndex), target);
          groupIds.push(id);
          assignReusable(action.reusable_item, target, `${itemPath}.reusable_item`);
        } else if (actionKind === "focus") {
          allowedKeys(action, ["action", "references", "intent", "timing"], itemPath);
          const refs = array(action.references, `${itemPath}.references`);
          if (refs.length === 0) fail("LESSON_PLAN_FOCUS", `${itemPath}.references`, "focus requires references");
          refs.forEach((ref, index) => resolveReference(ref, `${itemPath}.references[${index}]`, sectionIndex, momentIndex, true));
          nonEmptyString(action.intent, `${itemPath}.intent`, 160);
          optionalTiming(action.timing, `${itemPath}.timing`);
        } else if (actionKind === "point_at") {
          allowedKeys(action, ["action", "reference", "timing"], itemPath);
          resolveReference(action.reference, `${itemPath}.reference`, sectionIndex, momentIndex, true);
          optionalTiming(action.timing, `${itemPath}.timing`);
        } else if (actionKind === "teacher_expression") {
          allowedKeys(action, ["action", "expression", "timing"], itemPath);
          if (typeof action.expression !== "string" || !teacherExpressions.has(action.expression as LessonPlanTeacherExpression)) fail("LESSON_PLAN_EXPRESSION", `${itemPath}.expression`, "unsupported teacher expression");
          optionalTiming(action.timing, `${itemPath}.timing`);
        } else if (actionKind === "card_move") {
          allowedKeys(action, ["action", "card", "to", "timing"], itemPath);
          validateCardSlot(action.card, `${itemPath}.card`, sectionIndex);
          // The card's own targets (its recipe's `card_moves`). A slot no such card fills is the compiler's to leave out,
          // recorded, as it leaves out a move on a card drawn later.
          const targets = recipeCardMoves(cardCapabilityAt(rawSections, action.card))?.targets;
          if (targets ? !targets.includes(String(action.to)) : typeof action.to !== "string" || !action.to) {
            fail("LESSON_PLAN_ANIMATION", `${itemPath}.to`, targets ? `a card's target is ${orList(targets)}` : "a card's target is one of the card's own targets");
          }
          optionalTiming(action.timing, `${itemPath}.timing`);
        } else if (actionKind === "card_add") {
          allowedKeys(action, ["action", "card", "parts", "timing"], itemPath);
          validateCardSlot(action.card, `${itemPath}.card`, sectionIndex);
          // The parts are the recipe's to check when it adds them (the figure's builder); a slot no such card fills is
          // the compiler's to leave out, recorded, as it leaves out a move on a card drawn later.
          if (!action.parts || typeof action.parts !== "object" || Array.isArray(action.parts)) fail("LESSON_PLAN_ACTION", `${itemPath}.parts`, "the parts the moment adds to the card");
          optionalTiming(action.timing, `${itemPath}.timing`);
        } else if (actionKind === "widget_state") {
          allowedKeys(action, ["action", "state", "timing", "duration_intent"], itemPath);
          if (!widget) fail("LESSON_PLAN_SANDBOX_WIDGET", itemPath, "Write sandbox_widget in this stage before widget_state.");
          if (typeof action.state !== "string" || action.state.length > SANDBOX_WIDGET_LIMITS.stateName) {
            fail("LESSON_PLAN_SANDBOX_WIDGET", `${itemPath}.state`, `Choose a declared state of at most ${SANDBOX_WIDGET_LIMITS.stateName} characters.`);
          }
          setSandboxWidgetState(widget.content, "state", action.state, (_, message) => fail("LESSON_PLAN_SANDBOX_WIDGET", `${itemPath}.state`, message));
          optionalTiming(action.timing, `${itemPath}.timing`);
          // Check before OLL replaces the authored action path with a compiled widget alias.
          if (actionTimingRank(action.timing) < widgetWriteRank) {
            fail("LESSON_PLAN_SANDBOX_WIDGET", `${itemPath}.timing`,
              "The widget changes state before it is written. Use the same timing as sandbox_widget or a later phase.");
          }
          if (action.duration_intent !== undefined && (typeof action.duration_intent !== "string" || !["brief", "normal", "extended"].includes(action.duration_intent))) {
            fail("LESSON_PLAN_SANDBOX_WIDGET", `${itemPath}.duration_intent`, "Use brief, normal or extended.");
          }
        } else if (actionKind === "set") {
          allowedKeys(action, ["action", "card", "parameter", "number", "on", "choice", "number_text", "timing"], itemPath);
          validateCardSlot(action.card, `${itemPath}.card`, sectionIndex);
          // Which field holds the value, whether the card has this parameter and whether it can take the value are the
          // compiler's to check, by the signature and OLL's own check (`planLessonSet`), so a fault names the card; a slot
          // no component card fills is the compiler's to leave out, recorded, as a card move's is.
          if (typeof action.parameter !== "string") fail("LESSON_PLAN_ACTION", `${itemPath}.parameter`, "the parameter's address in the call, such as shown or rows.r2.value");
          optionalTiming(action.timing, `${itemPath}.timing`);
        } else if (actionKind === "animate") {
          allowedKeys(action, ["action", "number", "end_value", "easing", "duration_intent", "timing"], itemPath);
          const number = positiveIndex(action.number, `${itemPath}.number`);
          requiredVisualNumberUses.push({ number, path: `${itemPath}.number` });
          if (number > rawNumbers.length) fail("LESSON_PLAN_NUMBER_REFERENCE", `${itemPath}.number`, "number reference is unavailable");
          const end = finiteNumber(action.end_value, `${itemPath}.end_value`);
          const definition = record(rawNumbers[number - 1], `$lessonPlan.numbers[${number - 1}]`);
          if (!cardMovedNumbers.has(number) && (end < Number(definition.min) || end > Number(definition.max))) fail("LESSON_PLAN_ANIMATION", `${itemPath}.end_value`, "animation end is outside the number range");
          if (action.easing !== undefined && !["linear", "ease_in_out"].includes(String(action.easing))) fail("LESSON_PLAN_ANIMATION", `${itemPath}.easing`, "unsupported easing");
          if (action.duration_intent !== undefined && !["brief", "normal", "extended"].includes(String(action.duration_intent))) fail("LESSON_PLAN_ANIMATION", `${itemPath}.duration_intent`, "unsupported duration intent");
          optionalTiming(action.timing, `${itemPath}.timing`);
        } else {
          fail("LESSON_PLAN_ACTION", `${itemPath}.action`, "unsupported action");
        }
      });

      resolvedMoments.push({
        index: momentIndex,
        moment_id: `section-${pad(sectionIndex)}-moment-${pad(momentIndex)}`,
        board_item_ids: boardItemIds,
        connection_ids: connectionIds,
        group_ids: groupIds,
      });
    });

    const resolvedReusable = declarations.map((declaration, declarationOffset) => {
      const slot = declarationOffset + 1;
      const target = assigned.get(slot);
      if (!target) fail("LESSON_PLAN_REUSABLE_UNFILLED", `${path}.reusable_items[${declarationOffset}]`, "declared reusable item was not created");
      reusables.set(reusableKey(sectionIndex, slot), target);
      return { index: slot, target_id: target.id, target_kind: declaration.kind };
    });

    const activities = section.student_activities === undefined
      ? [] : array(section.student_activities, `${path}.student_activities`);
    activities.forEach((entry, index) => {
      const activityPath = `${path}.student_activities[${index}]`;
      const activity = record(entry, activityPath);
      if (activity.kind === "reflection") {
        allowedKeys(activity, ["kind", "prompt", "answer", "reference"], activityPath);
        nonEmptyString(activity.prompt, `${activityPath}.prompt`, 480);
        if (activity.answer !== undefined) nonEmptyString(activity.answer, `${activityPath}.answer`, 960);
        const target = resolveReference(activity.reference, `${activityPath}.reference`, sectionIndex, rawMoments.length);
        if (target.kind !== "board_item") fail("LESSON_PLAN_ACTIVITY", `${activityPath}.reference`, "a thinking question must sit by a board card");
        return;
      }
      if (activity.kind === "number_target") {
        allowedKeys(activity, [
          "kind", "prompt", "number_controls", "expression", "value", "tolerance",
          "hints", "hint_after_attempts", "success_message",
        ], activityPath);
        const numberControls = array(activity.number_controls, `${activityPath}.number_controls`);
        if (numberControls.length === 0) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.number_controls`, "number task requires at least one controllable number");
        const seenNumbers = new Set<number>();
        numberControls.forEach((entry, controlIndex) => {
          const controlPath = `${activityPath}.number_controls[${controlIndex}]`;
          const control = record(entry, controlPath);
          allowedKeys(control, ["number", "controls"], controlPath);
          const number = positiveIndex(control.number, `${controlPath}.number`);
          requiredVisualNumberUses.push({ number, path: `${controlPath}.number` });
          if (number > rawNumbers.length) fail("LESSON_PLAN_NUMBER_REFERENCE", `${controlPath}.number`, "number reference is unavailable");
          if (seenNumbers.has(number)) fail("LESSON_PLAN_ACTIVITY", `${controlPath}.number`, "each number may appear only once in a task");
          seenNumbers.add(number);
          const controls = array(control.controls, `${controlPath}.controls`);
          if (controls.length === 0 || controls.some((item) => !["slider", "geometry_point"].includes(String(item)))) fail("LESSON_PLAN_ACTIVITY", `${controlPath}.controls`, "unsupported number controls");
        });
        if (activity.expression !== undefined) validateMathExpression(activity.expression, `${activityPath}.expression`, rawNumbers.length);
        else if (numberControls.length !== 1) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.expression`, "tasks with multiple numbers require an explicit expression");
        finiteNumber(activity.value, `${activityPath}.value`);
        if (finiteNumber(activity.tolerance, `${activityPath}.tolerance`) <= 0) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.tolerance`, "tolerance must be positive");
      } else if (activity.kind === "card_practice") {
        // The card's own fields, as its recipe declares them (`card_practice.properties`). Their values are the card's to
        // check (its limits drop only this task): here, their kinds. A slot no such card fills is the compiler's to drop,
        // recorded; its fields are any card's.
        const declared = recipeCardPractice(cardCapabilityAt(rawSections, activity.card))?.properties;
        const fields = declared ? Object.keys(declared) : ALL_CAPABILITY_NAMES.flatMap((name) => Object.keys(recipeCardPractice(name)?.properties ?? {}));
        allowedKeys(activity, [...CARD_PRACTICE_KEYS, ...fields], activityPath);
        validateCardSlot(activity.card, `${activityPath}.card`, sectionIndex);
        for (const [name, property] of Object.entries(declared ?? {})) validateCardPracticeField(activity[name], property, name, `${activityPath}.${name}`);
      } else if (activity.kind === "component_target") {
        // The value's field, the parameter and the target are the compiler's to check by the signature and OLL's own
        // check, so a fault leaves only this task out, recorded; a slot no component card fills is left out the same way.
        allowedKeys(activity, ["kind", "card", "parameter", "number", "on", "choice", "number_text", ...ROUTE_B_TARGET_TERM_NAMES, "opens_with", "prompt", "hints", "hint_after_attempts", "success_message", "invitation"], activityPath);
        if (activity.invitation !== undefined) nonEmptyString(activity.invitation, `${activityPath}.invitation`, 480);
        validateCardSlot(activity.card, `${activityPath}.card`, sectionIndex);
        if (typeof activity.parameter !== "string") fail("LESSON_PLAN_ACTIVITY", `${activityPath}.parameter`, "the parameter's address in the call, such as shown or rows.r2.value");
        validateComponentOpening(activity.opens_with, `${activityPath}.opens_with`);
      } else if (activity.kind === "component_answer") {
        // Which answer, the opening and its values are the compiler's to check by the component and OLL's own check, so a
        // fault leaves only this task out, recorded (OLL decision 0044).
        allowedKeys(activity, ["kind", "card", "ask", "opens_with", "prompt", "hints", "hint_after_attempts", "success_message"], activityPath);
        validateCardSlot(activity.card, `${activityPath}.card`, sectionIndex);
        if (typeof activity.ask !== "string" || !activity.ask) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.ask`, "one of the answers the card holds back, such as left");
        validateComponentOpening(activity.opens_with, `${activityPath}.opens_with`);
      } else if (activity.kind === "scene3d_view") {
        allowedKeys(activity, [
          "kind", "reference", "prompt", "controls", "match", "yaw", "pitch", "zoom",
          "angular_tolerance", "zoom_tolerance", "hints", "hint_after_attempts", "success_message",
        ], activityPath);
        const target = resolveReference(activity.reference, `${activityPath}.reference`, sectionIndex, rawMoments.length);
        if (target.kind !== "board_item"
          || target.boardKind !== "visual"
          || !target.capability
          || !LESSON_PLAN_CAPABILITY_REGISTRY[target.capability].output_kinds.includes("scene3d" as never)) {
          fail("LESSON_PLAN_ACTIVITY", `${activityPath}.reference`, "scene3d_view requires a 3D visual target");
        }
        const controls = array(activity.controls, `${activityPath}.controls`);
        if (controls.length === 0 || controls.some((item) => !["orbit", "zoom", "preset", "reset"].includes(String(item)))) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.controls`, "unsupported scene controls");
        if (!['view_direction', 'camera_pose'].includes(String(activity.match))) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.match`, "unsupported 3D match mode");
        finiteNumber(activity.yaw, `${activityPath}.yaw`);
        const pitch = finiteNumber(activity.pitch, `${activityPath}.pitch`);
        if (pitch < -Math.PI / 2 || pitch > Math.PI / 2) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.pitch`, "pitch is outside the supported range");
        const zoom = finiteNumber(activity.zoom, `${activityPath}.zoom`);
        if (zoom < 0.2 || zoom > 5) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.zoom`, "zoom is outside the supported range");
        if (finiteNumber(activity.angular_tolerance, `${activityPath}.angular_tolerance`) <= 0) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.angular_tolerance`, "angular tolerance must be positive");
        if (finiteNumber(activity.zoom_tolerance, `${activityPath}.zoom_tolerance`) <= 0) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.zoom_tolerance`, "zoom tolerance must be positive");
      } else if (activity.kind === "numeric_answer") {
        allowedKeys(activity, [
          "kind", "prompt", "answer", "check", "unit", "simplest_fraction", "reference",
          "hints", "hint_after_attempts", "success_message",
        ], activityPath);
        const target = resolveReference(activity.reference, `${activityPath}.reference`, sectionIndex, rawMoments.length);
        if (target.boardKind === "sandbox_widget") fail("LESSON_PLAN_SANDBOX_WIDGET", `${activityPath}.reference`, "No grading on a widget. Attach the question to a formula or note instead.");
        if (target.kind !== "board_item") fail("LESSON_PLAN_ACTIVITY", `${activityPath}.reference`, "a typed question must sit by a board card");
        validateNumericAnswerActivity(activity, activityPath);
      } else {
        fail("LESSON_PLAN_ACTIVITY", `${activityPath}.kind`, "unsupported student activity");
      }
      nonEmptyString(activity.prompt, `${activityPath}.prompt`, 480);
      // A card task needs no hints (owner, 2026-12-08, A); a plan written before may hold some, checked as before.
      if (!((activity.kind === "component_target" || activity.kind === "component_answer") && activity.hints === undefined)) {
        const hints = array(activity.hints, `${activityPath}.hints`);
        if (hints.length === 0) fail("LESSON_PLAN_ACTIVITY", `${activityPath}.hints`, "activity requires hints");
        hints.forEach((hint, hintIndex) => nonEmptyString(hint, `${activityPath}.hints[${hintIndex}]`, 480));
      }
      if (activity.hint_after_attempts !== undefined) positiveIndex(activity.hint_after_attempts, `${activityPath}.hint_after_attempts`);
      optionalString(activity.success_message, `${activityPath}.success_message`, 480);
    });

    resolvedSections.push({
      index: sectionIndex,
      section_id: `section-${pad(sectionIndex)}`,
      moments: resolvedMoments,
      reusable_items: resolvedReusable,
    });
  });

  const close = record(root.close, "$lessonPlan.close");
  allowedKeys(close, ["summary", "focus", "result"], "$lessonPlan.close");
  nonEmptyString(close.summary, "$lessonPlan.close.summary", 1_200);
  validateCloseResult(close, "$lessonPlan.close");
  const closeFocus = array(close.focus, "$lessonPlan.close.focus");
  if (closeFocus.length === 0) fail("LESSON_PLAN_CLOSE", "$lessonPlan.close.focus", "close requires focus references");
  closeFocus.forEach((ref, index) => resolveReference(ref, `$lessonPlan.close.focus[${index}]`, rawSections.length + 1, 0));

  for (const use of requiredVisualNumberUses) {
    if (!visuallyBoundNumbers.has(use.number)) {
      fail(
        "LESSON_PLAN_UNBOUND_NUMBER",
        use.path,
        `number ${use.number} is animated or assigned to a student task but does not drive any visual`,
      );
    }
  }

  return {
    plan: structuredClone(value) as LessonPlan,
    numbers: rawNumbers.map((_entry, index) => ({ index: index + 1, variable_id: `number_${pad(index + 1)}` })),
    sections: resolvedSections,
    references,
  };
}

/**
 * How far a typed answer may be from the expected answer and still count:
 * 0 when the answer equals its check, or half a unit in the answer's last
 * decimal place (plus a floating-point slack) when the answer is its check
 * rounded to the places written
 * (11.21 for 2.02/18.02*100 = 11.2097...). Whole numbers, fractions and mixed
 * numbers must equal the check exactly, so a math slip such as 7/2 written as
 * 3 is still caught. Undefined means the answer does not match its check.
 */
export function numericAnswerTolerance(answer: string, checked: number): number | undefined {
  const expected = parseNumericAnswer(answer);
  if (!expected || !Number.isFinite(checked)) return undefined;
  const difference = Math.abs(checked - expected.value);
  if (difference === 0) return 0;
  if (expected.form !== "decimal") {
    return difference <= 1e-9 * Math.max(1, Math.abs(expected.value)) ? 0 : undefined;
  }
  // Count places the way the grader reads the answer (full-width digits and points included).
  const written = answer.trim()
    .replace(/[０-９]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0))
    .replace(/[．。]/g, ".");
  const places = /\.(\d+)$/.exec(written)?.[1]?.length;
  if (!places) return undefined;
  const halfUnit = 0.5 * 10 ** -places;
  const gradingSlack = halfUnit * 1e-6;
  // An exact decimal computed in binary is off by noise far below its last written place (0.60-0.58 gives
  // 0.020000000000000018; 100.02-100 is off by 4e-15, much more than the result's own precision): within a
  // millionth of that place the check equals the answer, so the answer is graded exactly. The bound follows the
  // places written, not the answer's size, so a large answer's real rounding is never read as equality.
  if (difference <= gradingSlack) return 0;
  const roundoff = Math.min(gradingSlack, Number.EPSILON * Math.max(Math.abs(expected.value), Math.abs(checked)));
  // Either side of an exact tie is accepted. Include the checked value in the
  // emitted tolerance even if serializing the tolerance rounds it down.
  if (difference > halfUnit + roundoff) return undefined;
  return Math.max(difference, Number((halfUnit + gradingSlack).toPrecision(10)));
}

const ROUNDING_DIGITS: Record<string, number> = {
  "0": 0, "1": 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6,
  一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
};
const ROUNDING_PLACE_NAMES: Record<string, number> = {
  个位: 0, 整数: 0, 十分位: 1, 百分位: 2, 千分位: 3,
  "whole number": 0, integer: 0, one: 0, tenth: 1, hundredth: 2, thousandth: 3,
};

/**
 * The decimal places a question asks the learner to round to, read from its
 * prompt: "保留一位小数", "精确到百分位", "四舍五入", "round to the nearest
 * tenth", "to 2 decimal places". A bare "round" uses the answer's own places.
 * Undefined when the prompt does not ask for rounding.
 */
export function roundingPlaces(prompt: string, answer: string): number | undefined {
  const text = prompt.replace(/\s+/gu, " ");
  if (/(?:不(?:用|要|必|需要?)|无需|别)\s*(?:四舍五入|取近似|保留)|\b(?:do not|don't|without|no need to) round/iu.test(text)) return undefined;
  const chinesePlaces = /保留\s*([0-6一二两三四五六])\s*位小数/u.exec(text);
  if (chinesePlaces) return ROUNDING_DIGITS[chinesePlaces[1]!];
  const chineseNamed = /精确到\s*(个位|整数|十分位|百分位|千分位)/u.exec(text);
  if (chineseNamed) return ROUNDING_PLACE_NAMES[chineseNamed[1]!];
  const chineseUnit = /精确到\s*0?\.(0*)1(?![0-9])/u.exec(text);
  if (chineseUnit) return chineseUnit[1]!.length + 1;
  if (/保留整数|取整数|(?:四舍五入|精确)(?:到|为|成)\s*(?:整数|个位)/u.test(text)) return 0;
  const englishPlaces = /\b([0-6]|one|two|three|four|five|six)\s+decimal\s+places?\b/iu.exec(text);
  if (englishPlaces) return ROUNDING_DIGITS[englishPlaces[1]!.toLowerCase()];
  const englishNamed = /\bnearest\s+(whole number|integer|one|tenth|hundredth|thousandth)s?\b/iu.exec(text);
  if (englishNamed) return ROUNDING_PLACE_NAMES[englishNamed[1]!.toLowerCase()];
  const englishUnit = /\bnearest\s+0?\.(0*)1(?![0-9])/iu.exec(text);
  if (englishUnit) return englishUnit[1]!.length + 1;
  if (/四舍五入|\bround(?:ed|ing)?\b/iu.test(text)) {
    const written = answer.trim().replace(/[０-９]/gu, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0)).replace(/[．。]/gu, ".");
    return /\.(\d+)$/u.exec(written)?.[1]?.length ?? 0;
  }
  return undefined;
}

/**
 * A rounding question accepts any typed value that rounds to its answer, so
 * the learner may type the unrounded value too (2.15 for "保留一位小数", answer
 * 2.2). Either side of an exact tie counts, as in numericAnswerTolerance.
 */
export function roundingTolerance(prompt: string, answer: string): number | undefined {
  const places = roundingPlaces(prompt, answer);
  if (places === undefined) return undefined;
  const halfUnit = 0.5 * 10 ** -places;
  return Number((halfUnit + halfUnit * 1e-6).toPrecision(10));
}

/**
 * The model writes both the answer and the arithmetic behind it. The program
 * evaluates that arithmetic, so a slip between the two never reaches a learner
 * as a wrong expected answer. It cannot tell whether the arithmetic models a
 * word problem correctly; that stays with the lesson's review.
 */
/**
 * Every check a typed question gets except where it sits on the board, so an
 * optional question that would fail can be dropped before it costs its section.
 */
export function validateTypedQuestion(activity: Record<string, unknown>, path: string): void {
  allowedKeys(activity, [
    "kind", "prompt", "answer", "check", "unit", "simplest_fraction", "reference",
    "hints", "hint_after_attempts", "success_message",
  ], path);
  validateNumericAnswerActivity(activity, path);
  nonEmptyString(activity.prompt, `${path}.prompt`, TYPED_QUESTION_PROMPT_MAX);
  const hints = array(activity.hints, `${path}.hints`);
  if (hints.length === 0) fail("LESSON_PLAN_ACTIVITY", `${path}.hints`, "activity requires hints");
  hints.forEach((hint, hintIndex) => nonEmptyString(hint, `${path}.hints[${hintIndex}]`, 480));
  if (activity.hint_after_attempts !== undefined) positiveIndex(activity.hint_after_attempts, `${path}.hint_after_attempts`);
  optionalString(activity.success_message, `${path}.success_message`, 480);
}

/** The longest prompt a typed question may write (validateTypedQuestion); the leak check reads no further. */
export const TYPED_QUESTION_PROMPT_MAX = 480;

/**
 * Numbers as text writes them, read alike wherever Coach reads a written number (A3 review): full-width digits and
 * slashes, the fraction slash ⁄ and the minus sign − are read as their ASCII forms. Same length in, same length out, so
 * a match's index is the original's.
 */
export function numberNotation(text: string): string {
  return text.replace(/[０-９]/gu, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0)).replace(/[／⁄]/gu, "/").replace(/[−﹣－]/gu, "-");
}

/**
 * Where a written number's edges are (A3 review): it starts after no digit, point or slash, and ends before no digit, no
 * slash and no decimal point with a digit after it. So "1/11." (a sentence's end) is 1/11, "0.5" is not 5, and a date
 * "2026/12/18" holds no fraction.
 */
const NUMBER_START = String.raw`(?<![\d./])`;
const NUMBER_END = String.raw`(?![\d/]|\.\d)`;

/** A fraction as text writes it, a/b, or a mixed number w a/b: groups whole, numerator, denominator (after numberNotation). */
export const WRITTEN_FRACTION = new RegExp(String.raw`${NUMBER_START}(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)${NUMBER_END}`, "gu");

/** The fractions a text writes (a/b, w a/b, in any notation numberNotation reads), each with its value; a 0 denominator is none. */
export function writtenFractions(text: string): Array<{ text: string; index: number; denominator: number; value: number }> {
  return [...numberNotation(text).matchAll(WRITTEN_FRACTION)]
    .filter((match) => Number(match[3]) > 0)
    .map((match) => ({ text: text.slice(match.index!, match.index! + match[0].length), index: match.index!, denominator: Number(match[3]), value: Number(match[1] ?? 0) + Number(match[2]) / Number(match[3]) }));
}

/**
 * The values a short text names with fractions (A3 review, a fraction row's label): each run of numbers joined by
 * + − × ÷ that holds a fraction is one value, its arithmetic done ("1/2 + 1/4" is 3/4, "1 − 1/4" is 3/4); a fraction alone
 * is its own value. `approximate`: whether the text says a value is approximate (≈, ~, 约, 近似, approx…).
 */
export function writtenFractionValues(text: string): { values: Array<{ text: string; value: number }>; approximate: boolean } {
  const normalized = numberNotation(text);
  const operand = String.raw`(?:\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:\.\d+)?)`;
  const run = new RegExp(String.raw`${NUMBER_START}${operand}(?:\s*[-+×÷*·]\s*${operand})*${NUMBER_END}`, "gu");
  const values: Array<{ text: string; value: number }> = [];
  for (const match of normalized.matchAll(run)) {
    if (!/\//u.test(match[0])) continue;
    const parts = match[0].split(/\s*([-+×÷*·])\s*/u);
    // A fraction over 0 has no value (NaN), and nothing divides by 0: such an expression names no value (A3 review:
    // "1/2 ÷ 1/0" read as 0).
    const valueOf = (written: string) => {
      const mixed = /^(\d+)\s+(\d+)\s*\/\s*(\d+)$/u.exec(written);
      if (mixed) return Number(mixed[3]) === 0 ? Number.NaN : Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
      const fraction = /^(\d+)\s*\/\s*(\d+)$/u.exec(written);
      if (fraction) return Number(fraction[2]) === 0 ? Number.NaN : Number(fraction[1]) / Number(fraction[2]);
      return Number(written);
    };
    // × and ÷ first, then + and − from the left.
    const terms: number[] = [valueOf(parts[0]!)]; const signs: number[] = [1];
    let readable = Number.isFinite(terms[0]);
    for (let index = 1; index < parts.length && readable; index += 2) {
      const operator = parts[index]!; const value = valueOf(parts[index + 1]!);
      if (!Number.isFinite(value) || (operator === "÷" && value === 0)) { readable = false; break; }
      if (operator === "×" || operator === "*" || operator === "·") terms[terms.length - 1]! *= value;
      else if (operator === "÷") terms[terms.length - 1]! /= value;
      else { terms.push(value); signs.push(operator === "-" ? -1 : 1); }
    }
    const value = terms.reduce((sum, term, index) => sum + signs[index]! * term, 0);
    if (readable && Number.isFinite(value)) values.push({ text: text.slice(match.index!, match.index! + match[0].length), value });
  }
  return { values, approximate: /[≈≒~～∼]|约|近似|大约|接近|approx|about|roughly|nearly|close to/iu.test(normalized) };
}

/**
 * Where a typed question's prompt writes its own answer as an example or a restatement (A3, owner 2026-12-18): the
 * answer's number after 如 / 例如 / 比如 / 即 / 也就是 / e.g. / for example / such as / i.e., in the same clause (up to a
 * closing bracket or the end of the sentence). Q4: "（即 30/190 的分母 190）" with answer 190; "（请填分数，如 1/5）" with
 * answer 1/5. Whole numbers and decimals compare by value (3.20 is 3.2, .5 is 0.5); a fraction by how it is written (6/8
 * is not 3/4, which a question may ask to simplify to); a mixed number by its whole part and fraction. Numbers are read
 * alike in every notation numberNotation reads (3／4, −2). A number the question itself names elsewhere ("Which is larger,
 * 0.45 or 0.5?") is not an example, and is not read; 如 and 即 count only where a number follows them (如图, 如果, 立即, 即可
 * are words). A clause that lists choices ("e.g. 3/4 or 3/8", "填 3.08 或 3.8") names the question's options, not an
 * example of its answer, and is not read (A3 review). Only the first TYPED_QUESTION_PROMPT_MAX characters are read (no
 * typed question's prompt is longer). Returns the clause, or undefined. Measured on the 2,145 saved typed questions: 8
 * found, each writing its answer as the example.
 */
export function answerShownInPrompt(prompt: string, answer: string): string | undefined {
  if (answer.length > 64) return undefined;
  const text = numberNotation(prompt.slice(0, TYPED_QUESTION_PROMPT_MAX));
  const written = numberNotation(answer).trim();
  const fraction = /^(-?\d+)\s*\/\s*(\d+)$/u.exec(written);
  const mixed = /^(-?\d+)\s+(\d+)\s*\/\s*(\d+)$/u.exec(written);
  const plain = /^-?(?:\d+(?:\.\d+)?|\.\d+)$/u.test(written) ? Number(written) : undefined;
  if (!fraction && !mixed && plain === undefined) return undefined;
  // 如 and 即 are markers only where a number follows them ("如 1/5", "如：2", "即 30/190"); 如图, 如果, 立即, 即可 are not.
  const marker = /(?:例如|比如|譬如|也就是|(?<![立随旋])即(?=\s*[：:]?\s*-?\.?\d)|如(?=\s*[：:]?\s*-?\.?\d)|e\.g\.|for example|such as|i\.e\.)/giu;
  // A full stop ends the clause; the stop of an abbreviation ("3/4 vs. 3/8", "e.g.", "i.e.") does not (A3 review).
  const end = /[）)\]】。？?！!；;]|(?<!\b(?:vs|e\.g|i\.e))\.(?:\s|$)/iu;
  const number = String.raw`-?(?:\d+(?:\.\d+)?|\.\d+)(?:\s*\/\s*\d+)?`;
  const token = new RegExp(String.raw`${NUMBER_START}(-?(?:\d+(?:\.\d+)?|\.\d+))(?:\s+(\d+))?(?:\s*\/\s*(\d+))?${NUMBER_END}`, "gu");
  const choices = new RegExp(String.raw`${number}\s*[,，、]?\s*(?:or|vs\.?|versus|或者?|还是)\s*${number}`, "iu");
  for (const found of text.matchAll(marker)) {
    const rest = text.slice(found.index! + found[0].length);
    const stop = end.exec(rest);
    const clause = stop ? rest.slice(0, stop.index) : rest;
    if (choices.test(clause)) continue;
    for (const [, first, second, denominator] of clause.matchAll(token)) {
      const shown = mixed
        ? second !== undefined && denominator !== undefined && Number(first) === Number(mixed[1]) && Number(second) === Number(mixed[2]) && Number(denominator) === Number(mixed[3])
        : fraction
          ? second === undefined && denominator !== undefined && Number(first) === Number(fraction[1]) && Number(denominator) === Number(fraction[2])
          // A whole number or decimal: written alone (Q4's "190"), never as a part of a fraction ("such as 1/2" is no 2).
          : second === undefined && denominator === undefined && Number(first) === plain;
      if (shown) return `${found[0]}${clause}`.trim();
    }
  }
  return undefined;
}

export function validateNumericAnswerActivity(activity: Record<string, unknown>, path: string): void {
  nonEmptyString(activity.answer, `${path}.answer`, 64);
  const expected = parseNumericAnswer(activity.answer as string);
  if (!expected) fail("LESSON_PLAN_ACTIVITY", `${path}.answer`, "answer must be a whole number, decimal, fraction or mixed number");
  nonEmptyString(activity.check, `${path}.check`, 256);
  let checked: number;
  try {
    checked = compileMathExpression(activity.check as string, [])({});
  } catch (error) {
    fail("LESSON_PLAN_ACTIVITY", `${path}.check`, `check must be arithmetic on numbers only: ${(error as Error).message}`);
  }
  if (numericAnswerTolerance(activity.answer as string, checked!) === undefined) {
    fail("LESSON_PLAN_ACTIVITY", `${path}.answer`, `answer ${String(activity.answer)} does not equal its check ${String(activity.check)}`);
  }
  optionalString(activity.unit, `${path}.unit`, 16);
  if (activity.simplest_fraction !== undefined && typeof activity.simplest_fraction !== "boolean") {
    fail("LESSON_PLAN_ACTIVITY", `${path}.simplest_fraction`, "expected a boolean");
  }
  if (activity.simplest_fraction && !isSimplestFraction(expected!)) {
    fail("LESSON_PLAN_ACTIVITY", `${path}.answer`, "a simplest-fraction answer must itself be in lowest terms");
  }
}

export function validateLessonPlan(value: unknown, options: ResolveLessonPlanOptions = {}): LessonPlan {
  return resolveLessonPlan(value, options).plan;
}

export function validateLessonPlanOutline(value: unknown, expectedRequestParts = 0): LessonPlanOutline {
  const outline = record(value, "$lessonPlanOutline");
  allowedKeys(outline, ["version", "title", "goals", "teaching_strategies", ...DIRECTOR_FACT_KEYS, "numbers", "request_coverage", "course_visuals", "sections", "close"], "$lessonPlanOutline");
  if (expectedRequestParts > 0 && outline.course_visuals === undefined) {
    fail(
      "LESSON_PLAN_COURSE_VISUAL",
      "$lessonPlanOutline.course_visuals",
      "a model-authored outline must explicitly declare its course visuals, or an empty list for a text-only course",
    );
  }
  if (outline.version !== LESSON_PLAN_VERSION) {
    fail("LESSON_PLAN_VERSION", "$lessonPlanOutline.version", `expected '${LESSON_PLAN_VERSION}'`);
  }
  nonEmptyString(outline.title, "$lessonPlanOutline.title", 160);
  const goals = array(outline.goals, "$lessonPlanOutline.goals");
  if (goals.length < 1 || goals.length > 8) fail("LESSON_PLAN_GOALS", "$lessonPlanOutline.goals", "expected 1 to 8 goals");
  goals.forEach((goal, index) => nonEmptyString(goal, `$lessonPlanOutline.goals[${index}]`, 480));
  if (outline.teaching_strategies !== undefined) {
    const strategies = array(outline.teaching_strategies, "$lessonPlanOutline.teaching_strategies");
    if (strategies.length > 16) fail("LESSON_PLAN_STRATEGIES", "$lessonPlanOutline.teaching_strategies", "expected at most 16 strategies");
    strategies.forEach((strategy, index) => nonEmptyString(strategy, `$lessonPlanOutline.teaching_strategies[${index}]`, 240));
  }
  validateDirectorFacts(outline, "$lessonPlanOutline");
  const numbers = validateLessonPlanNumbers(outline.numbers, "$lessonPlanOutline.numbers");

  const sections = array(outline.sections, "$lessonPlanOutline.sections");
  if (sections.length < 1 || sections.length > 24) fail("LESSON_PLAN_SECTIONS", "$lessonPlanOutline.sections", "expected 1 to 24 sections");
  const declarationsBySection: LessonPlanReusableItem[][] = [];
  sections.forEach((entry, index) => {
    const path = `$lessonPlanOutline.sections[${index}]`;
    const section = record(entry, path);
    allowedKeys(section, ["purpose", "allowed_capabilities", "reusable_items"], path);
    nonEmptyString(section.purpose, `${path}.purpose`, 480);
    const allowedCapabilities = array(section.allowed_capabilities, `${path}.allowed_capabilities`);
    const seenCapabilities = new Set<LessonPlanCapability>();
    allowedCapabilities.forEach((item, capabilityIndex) => {
      const value = capability(item, `${path}.allowed_capabilities[${capabilityIndex}]`);
      if (seenCapabilities.has(value)) fail("LESSON_PLAN_CAPABILITY", `${path}.allowed_capabilities[${capabilityIndex}]`, "capability is duplicated");
      seenCapabilities.add(value);
    });
    const declarations = section.reusable_items === undefined ? [] : array(section.reusable_items, `${path}.reusable_items`);
    if (declarations.length > 32) fail("LESSON_PLAN_REUSABLE", `${path}.reusable_items`, "expected at most 32 reusable items");
    declarationsBySection.push(declarations.map((declarationValue, declarationIndex) => {
      const declarationPath = `${path}.reusable_items[${declarationIndex}]`;
      const declaration = record(declarationValue, declarationPath);
      allowedKeys(declaration, ["kind", "board_kind", "capability"], declarationPath);
      if (!['board_item', 'connection', 'group'].includes(String(declaration.kind))) fail("LESSON_PLAN_REUSABLE", `${declarationPath}.kind`, "unsupported reusable item kind");
      if (declaration.kind === "board_item") {
        if (typeof declaration.board_kind !== "string" || !boardKinds.has(declaration.board_kind as LessonPlanBoardKind)) fail("LESSON_PLAN_REUSABLE", `${declarationPath}.board_kind`, "board_item requires a supported board_kind");
        if (declaration.board_kind === "visual") {
          const declaredCapability = capability(declaration.capability, `${declarationPath}.capability`);
          if (!seenCapabilities.has(declaredCapability)) fail("LESSON_PLAN_CAPABILITY", `${declarationPath}.capability`, "reusable capability is not allowed for this section");
        } else if (declaration.capability !== undefined) {
          fail("LESSON_PLAN_REUSABLE", `${declarationPath}.capability`, "only visual board items declare a capability");
        }
      } else if (declaration.board_kind !== undefined || declaration.capability !== undefined) {
        fail("LESSON_PLAN_REUSABLE", declarationPath, "connection and group declarations do not use board_kind or capability");
      }
      return declaration as unknown as LessonPlanReusableItem;
    }));
  });

  const courseVisuals = outline.course_visuals === undefined
    ? [] : array(outline.course_visuals, "$lessonPlanOutline.course_visuals");
  if (courseVisuals.length > 32) {
    fail("LESSON_PLAN_COURSE_VISUAL", "$lessonPlanOutline.course_visuals", "expected at most 32 course visuals");
  }
  const firstVisualByCapability = new Map<LessonPlanCapability, number>();
  const secondCardsByCapability = new Set<LessonPlanCapability>();
  courseVisuals.forEach((entry, index) => {
    const path = `$lessonPlanOutline.course_visuals[${index}]`;
    const visual = record(entry, path);
    allowedKeys(visual, ["capability", "create_section", "use_sections", "relation", "related_visual", "reusable_item"], path);
    const visualCapability = capability(visual.capability, `${path}.capability`);
    const createSection = positiveIndex(visual.create_section, `${path}.create_section`);
    if (createSection > sections.length) fail("LESSON_PLAN_COURSE_VISUAL", `${path}.create_section`, "creation section is unavailable");
    const reusableItem = positiveIndex(visual.reusable_item, `${path}.reusable_item`);
    const declaration = declarationsBySection[createSection - 1]?.[reusableItem - 1];
    if (declaration?.kind !== "board_item"
      || declaration.board_kind !== "visual"
      || declaration.capability !== visualCapability) {
      fail("LESSON_PLAN_COURSE_VISUAL", `${path}.reusable_item`, "course visual must map to a matching visual reusable item");
    }
    const uses = array(visual.use_sections, `${path}.use_sections`);
    const seenUses = new Set<number>();
    uses.forEach((sectionValue, useIndex) => {
      const section = positiveIndex(sectionValue, `${path}.use_sections[${useIndex}]`);
      if (section < createSection || section > sections.length) {
        fail("LESSON_PLAN_COURSE_VISUAL", `${path}.use_sections[${useIndex}]`, "a visual can only be used from its creation section onward");
      }
      if (seenUses.has(section)) fail("LESSON_PLAN_COURSE_VISUAL", `${path}.use_sections[${useIndex}]`, "use section is duplicated");
      seenUses.add(section);
    });
    if (!seenUses.has(createSection)) fail("LESSON_PLAN_COURSE_VISUAL", `${path}.use_sections`, "use sections must include the creation section");
    if (!['primary', 'supporting', 'comparison'].includes(String(visual.relation))) {
      fail("LESSON_PLAN_COURSE_VISUAL", `${path}.relation`, "unsupported visual relation");
    }
    const firstPosition = firstVisualByCapability.get(visualCapability);
    // A second card of a kind that takes one (`second_card`): another example, in a later section than the first card,
    // one per kind (design note "second example and copies", PR 3).
    const secondCard = firstPosition !== undefined && recipeTakesSecondCard(visualCapability)
      && createSection > Number((courseVisuals[firstPosition - 1] as Record<string, unknown>).create_section)
      && !secondCardsByCapability.has(visualCapability);
    if (secondCard) secondCardsByCapability.add(visualCapability);
    if (firstPosition !== undefined && visual.relation !== "comparison" && !secondCard) {
      fail(
        "LESSON_PLAN_COURSE_VISUAL",
        path,
        `capability '${visualCapability}' already has course visual ${firstPosition}; reuse it or declare an explicit comparison`,
      );
    }
    if (firstPosition === undefined) firstVisualByCapability.set(visualCapability, index + 1);
    if (visual.related_visual !== undefined) {
      const related = positiveIndex(visual.related_visual, `${path}.related_visual`);
      if (related >= index + 1) {
        fail("LESSON_PLAN_COURSE_VISUAL", `${path}.related_visual`, "a related visual must be an earlier course visual");
      }
    } else if (visual.relation !== "primary") {
      fail("LESSON_PLAN_COURSE_VISUAL", `${path}.related_visual`, "supporting and comparison visuals require a related visual position");
    }
  });

  if (expectedRequestParts > 0 || outline.request_coverage !== undefined) {
    const coverage = array(outline.request_coverage, "$lessonPlanOutline.request_coverage");
    if (expectedRequestParts > 0 && coverage.length !== expectedRequestParts) {
      fail("LESSON_PLAN_REQUEST_COVERAGE", "$lessonPlanOutline.request_coverage", `expected exactly ${expectedRequestParts} request coverage entries`);
    }
    const seen = new Set<number>();
    coverage.forEach((entry, index) => {
      const path = `$lessonPlanOutline.request_coverage[${index}]`;
      const item = record(entry, path);
      allowedKeys(item, ["request_part", "treatment", "sections", "reason"], path);
      const requestPart = positiveIndex(item.request_part, `${path}.request_part`);
      if (expectedRequestParts > 0 && requestPart > expectedRequestParts) fail("LESSON_PLAN_REQUEST_COVERAGE", `${path}.request_part`, "request part is unavailable");
      if (seen.has(requestPart)) fail("LESSON_PLAN_REQUEST_COVERAGE", `${path}.request_part`, "request part is duplicated");
      seen.add(requestPart);
      if (item.treatment !== "teach" && item.treatment !== "unsupported") fail("LESSON_PLAN_REQUEST_COVERAGE", `${path}.treatment`, "unsupported treatment");
      const coveredSections = array(item.sections, `${path}.sections`);
      const seenSections = new Set<number>();
      coveredSections.forEach((sectionValue, sectionIndex) => {
        const section = positiveIndex(sectionValue, `${path}.sections[${sectionIndex}]`);
        if (section > sections.length) fail("LESSON_PLAN_REQUEST_COVERAGE", `${path}.sections[${sectionIndex}]`, "section is unavailable");
        if (seenSections.has(section)) fail("LESSON_PLAN_REQUEST_COVERAGE", `${path}.sections[${sectionIndex}]`, "section is duplicated");
        seenSections.add(section);
      });
      if (item.treatment === "teach") {
        if (coveredSections.length === 0) fail("LESSON_PLAN_REQUEST_COVERAGE", `${path}.sections`, "a taught request part must map to at least one section");
        if (item.reason !== undefined) nonEmptyString(item.reason, `${path}.reason`, 480);
      } else {
        if (coveredSections.length !== 0) fail("LESSON_PLAN_REQUEST_COVERAGE", `${path}.sections`, "an unsupported request part cannot map to a lesson section");
        nonEmptyString(item.reason, `${path}.reason`, 480);
      }
    });
    if (expectedRequestParts > 0) {
      for (let requestPart = 1; requestPart <= expectedRequestParts; requestPart += 1) {
        if (!seen.has(requestPart)) fail("LESSON_PLAN_REQUEST_COVERAGE", "$lessonPlanOutline.request_coverage", `request part ${requestPart} is missing`);
      }
    }
  }

  const close = record(outline.close, "$lessonPlanOutline.close");
  allowedKeys(close, ["summary", "focus", "result"], "$lessonPlanOutline.close");
  nonEmptyString(close.summary, "$lessonPlanOutline.close.summary", 1_200);
  validateCloseResult(close, "$lessonPlanOutline.close");
  const closeFocus = array(close.focus, "$lessonPlanOutline.close.focus");
  if (closeFocus.length === 0) fail("LESSON_PLAN_CLOSE", "$lessonPlanOutline.close.focus", "close requires focus references");
  closeFocus.forEach((value, index) => {
    const path = `$lessonPlanOutline.close.focus[${index}]`;
    const reference = validateReference(value, path);
    if (reference.source !== "reusable" && reference.source !== "host") {
      fail("LESSON_PLAN_OUTLINE_REFERENCE", `${path}.source`, "the outline can only focus a declared reusable item or a host reference");
    }
    if (reference.source === "reusable") {
      if (reference.section > sections.length) fail("LESSON_PLAN_REFERENCE", `${path}.section`, "reusable section is unavailable");
      const declaration = declarationsBySection[reference.section - 1]?.[reference.item - 1];
      if (!declaration) fail("LESSON_PLAN_REFERENCE", `${path}.item`, "reusable item is not declared");
      if (reference.part?.kind === "capability") {
        if (!declaration.capability) fail("LESSON_PLAN_PART", `${path}.part`, "capability part requires a visual reusable item");
        const roles: readonly string[] = LESSON_PLAN_CAPABILITIES[declaration.capability];
        if (!roles.includes(reference.part.role)) fail("LESSON_PLAN_PART", `${path}.part.role`, "capability part is unavailable");
      } else if (reference.part) {
        fail("LESSON_PLAN_PART", `${path}.part`, "index parts are only available on host references");
      }
    }
  });
  return structuredClone(value) as LessonPlanOutline;
}

export function assembleLessonPlan(
  outlineValue: unknown,
  draftValues: unknown,
  options: ResolveLessonPlanOptions = {},
): LessonPlan {
  const outline = record(validateLessonPlanOutline(outlineValue), "$lessonPlanOutline");
  allowedKeys(outline, ["version", "title", "goals", "teaching_strategies", ...DIRECTOR_FACT_KEYS, "numbers", "request_coverage", "course_visuals", "sections", "close"], "$lessonPlanOutline");
  if (outline.version !== LESSON_PLAN_VERSION) {
    fail("LESSON_PLAN_VERSION", "$lessonPlanOutline.version", `expected '${LESSON_PLAN_VERSION}'`);
  }
  nonEmptyString(outline.title, "$lessonPlanOutline.title", 160);
  const goals = array(outline.goals, "$lessonPlanOutline.goals");
  const sections = array(outline.sections, "$lessonPlanOutline.sections");
  if (sections.length < 1 || sections.length > 24) {
    fail("LESSON_PLAN_SECTIONS", "$lessonPlanOutline.sections", "expected 1 to 24 sections");
  }
  sections.forEach((entry, index) => {
    const path = `$lessonPlanOutline.sections[${index}]`;
    const section = record(entry, path);
    allowedKeys(section, ["purpose", "allowed_capabilities", "reusable_items"], path);
    nonEmptyString(section.purpose, `${path}.purpose`, 480);
    const allowedCapabilities = array(section.allowed_capabilities, `${path}.allowed_capabilities`);
    const seenCapabilities = new Set<LessonPlanCapability>();
    allowedCapabilities.forEach((item, capabilityIndex) => {
      const value = capability(item, `${path}.allowed_capabilities[${capabilityIndex}]`);
      if (seenCapabilities.has(value)) fail("LESSON_PLAN_CAPABILITY", `${path}.allowed_capabilities[${capabilityIndex}]`, "capability is duplicated");
      seenCapabilities.add(value);
    });
    if (section.reusable_items !== undefined) {
      array(section.reusable_items, `${path}.reusable_items`).forEach((entry, reusableIndex) => {
        const declaration = record(entry, `${path}.reusable_items[${reusableIndex}]`);
        if (declaration.capability !== undefined) {
          const value = capability(declaration.capability, `${path}.reusable_items[${reusableIndex}].capability`);
          if (!seenCapabilities.has(value)) fail("LESSON_PLAN_CAPABILITY", `${path}.reusable_items[${reusableIndex}].capability`, "reusable capability is not allowed for this section");
        }
      });
    }
  });
  const close = record(outline.close, "$lessonPlanOutline.close");
  allowedKeys(close, ["summary", "focus", "result"], "$lessonPlanOutline.close");
  nonEmptyString(close.summary, "$lessonPlanOutline.close.summary", 1_200);
  validateCloseResult(close, "$lessonPlanOutline.close");
  const outlineFocus = array(close.focus, "$lessonPlanOutline.close.focus");
  if (outlineFocus.length === 0) fail("LESSON_PLAN_CLOSE", "$lessonPlanOutline.close.focus", "close requires focus references");
  outlineFocus.forEach((value, index) => {
    const reference = validateReference(value, `$lessonPlanOutline.close.focus[${index}]`);
    if (reference.source !== "reusable" && reference.source !== "host") {
      fail(
        "LESSON_PLAN_OUTLINE_REFERENCE",
        `$lessonPlanOutline.close.focus[${index}].source`,
        "the outline can only focus a declared reusable item or a host reference",
      );
    }
  });

  const drafts = array(draftValues, "$lessonPlanSectionDrafts");
  if (drafts.length !== sections.length) {
    fail("LESSON_PLAN_SECTION_DRAFTS", "$lessonPlanSectionDrafts", "expected exactly one draft for every outline section");
  }
  const bySection = new Map<number, Record<string, unknown>>();
  drafts.forEach((entry, index) => {
    const path = `$lessonPlanSectionDrafts[${index}]`;
    const draft = record(entry, path);
    allowedKeys(draft, ["version", "section", "moments", "student_activities"], path);
    if (draft.version !== LESSON_PLAN_VERSION) fail("LESSON_PLAN_VERSION", `${path}.version`, `expected '${LESSON_PLAN_VERSION}'`);
    const section = positiveIndex(draft.section, `${path}.section`);
    if (section > sections.length) fail("LESSON_PLAN_SECTION_DRAFTS", `${path}.section`, "section is outside the outline");
    if (bySection.has(section)) fail("LESSON_PLAN_SECTION_DRAFTS", `${path}.section`, "section draft is duplicated");
    array(draft.moments, `${path}.moments`);
    if (draft.student_activities !== undefined) array(draft.student_activities, `${path}.student_activities`);
    const outlineSection = sections[section - 1] as Record<string, unknown>;
    const allowedCapabilities = new Set(array(outlineSection.allowed_capabilities, `$lessonPlanOutline.sections[${section - 1}].allowed_capabilities`));
    array(draft.moments, `${path}.moments`).forEach((momentValue, momentIndex) => {
      const moment = record(momentValue, `${path}.moments[${momentIndex}]`);
      array(moment.actions, `${path}.moments[${momentIndex}].actions`).forEach((actionValue, actionIndex) => {
        const action = record(actionValue, `${path}.moments[${momentIndex}].actions[${actionIndex}]`);
        if (action.action !== "create" || action.kind !== "visual") return;
        const content = record(action.content, `${path}.moments[${momentIndex}].actions[${actionIndex}].content`);
        if (!allowedCapabilities.has(content.capability)) {
          fail("LESSON_PLAN_CAPABILITY", `${path}.moments[${momentIndex}].actions[${actionIndex}].content.capability`, "visual capability is not allowed by the course outline");
        }
      });
    });
    bySection.set(section, draft);
  });

  const assembled = {
    version: outline.version,
    title: outline.title,
    goals: structuredClone(goals),
    ...(outline.teaching_strategies === undefined ? {} : { teaching_strategies: structuredClone(outline.teaching_strategies) }),
    ...Object.fromEntries(DIRECTOR_FACT_KEYS.flatMap((key) => (outline[key] === undefined ? [] : [[key, structuredClone(outline[key])]]))),
    ...(outline.numbers === undefined ? {} : { numbers: structuredClone(outline.numbers) }),
    sections: sections.map((entry, index) => {
      const section = entry as Record<string, unknown>;
      const draft = bySection.get(index + 1);
      if (!draft) fail("LESSON_PLAN_SECTION_DRAFTS", `$lessonPlanSectionDrafts`, `section ${index + 1} is missing`);
      return {
        purpose: section.purpose,
        ...(section.reusable_items === undefined ? {} : { reusable_items: structuredClone(section.reusable_items) }),
        moments: structuredClone(draft.moments),
        ...(draft.student_activities === undefined ? {} : { student_activities: structuredClone(draft.student_activities) }),
      };
    }),
    close: structuredClone(close),
  };
  return resolveLessonPlan(assembled, options).plan;
}
