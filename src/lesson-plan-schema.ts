import { withJsonPropertyOrdering } from "./json-stream.js";
import {
  ALL_CAPABILITY_NAMES,
  LEGACY_CAPABILITY_NAMES,
  LESSON_PLAN_CAPABILITY_NUMBER_LIMITS,
  LESSON_PLAN_CAPABILITY_REGISTRY,
  ALL_VISUAL_FEATURES,
  LESSON_PLAN_VISUAL_FEATURES,
  LessonPlanError,
  outlinePracticeCards,
  recipeBuildsOwnPractice,
  recipeDeclares,
  type LessonPlanCapability,
  type LessonPlanOutline,
} from "./lesson-plan.js";
import { RECIPE_SCHEMA_PROPERTIES, SCHEMA_PROPERTY_ORDER } from "./plugins/index.js";
import { ROUTE_B_NAMES, ROUTE_B_NO_CARD_ANSWER, ROUTE_B_PRACTICE, ROUTE_B_SETS, isRouteBCapability, routeBAnswerFacts, routeBAnswerOpeningAddresses, routeBAnswerSwitches, routeBCardAnswerValue, routeBParameterSets, routeBSetAddresses, routeBSetAddressesByField, ROUTE_B_VALUE_FIELD_NAMES, routeBTakesNumberText, routeBTargetTerms, type RouteBComponent } from "./plugins/route-b.js";
import { LESSON_NUMBER_NAME_MARK } from "./schema-marks.js";
import { MATH_LINE_HANDLES } from "./math-annotations.js";

import { inlinedSchemaBytes, PROVIDER_SCHEMA_BUDGET_BYTES, VERTEX_SCHEMA_BUDGET_BYTES, withBootstrapOrdering, type LessonPlanJsonSchema } from "./provider-schema-budget.js";
export { inlinedSchemaBytes, PROVIDER_SCHEMA_BUDGET_BYTES, VERTEX_SCHEMA_BUDGET_BYTES, type LessonPlanJsonSchema };

const capabilityNames = ALL_CAPABILITY_NAMES;
/** A request's offer when none is given: the legacy catalog (Phase 2A: a request offers one family). */
const defaultOffer = LEGACY_CAPABILITY_NAMES;
const timingNames = ["before_speech", "during_speech", "after_speech"];
const deliveryNames = ["neutral", "patient", "encouraging", "careful", "emphatic"];
const boardKinds = ["text", "math", "shape", "note", "table", "image", "visual"];

export const LESSON_PLAN_VISUAL_PARAMETER_NAMES = Object.fromEntries(
  capabilityNames.map((name) => [name, LESSON_PLAN_CAPABILITY_REGISTRY[name].parameter_names]),
) as Record<LessonPlanCapability, readonly string[]>;

export const LESSON_PLAN_MODEL_VISUAL_PARAMETER_NAMES = Object.fromEntries(
  capabilityNames.map((name) => [name, LESSON_PLAN_CAPABILITY_REGISTRY[name].model_parameter_names]),
) as Record<LessonPlanCapability, readonly string[]>;

function object(properties: Record<string, unknown>, required: string[] = []): LessonPlanJsonSchema {
  return {
    type: "object",
    additionalProperties: false,
    ...(required.length ? { required } : {}),
    properties,
  };
}

/**
 * A schema as the provider takes it (array-length keywords out, decimals as { mantissa, scale }). It visits every value
 * of every object and every entry of every list, so an `anyOf`'s branches (a route B component with `required_when`,
 * OLL decision 0035 §2) are rewritten as any other object is. Exported for its tests.
 */
export function vertexCompatible(value: LessonPlanJsonSchema): LessonPlanJsonSchema {
  const result = structuredClone(value);
  let usesDecimal = false;
  const visit = (candidate: unknown): void => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return;
    const record = candidate as Record<string, unknown>;
    // The v1beta1 responseJsonSchema endpoint used by gemini-3.6-flash rejects
    // array-length keywords with a generic INVALID_ARGUMENT response. Exact
    // collection sizes are still enforced immediately after generation by the
    // Lesson Plan validators.
    delete record.minItems;
    delete record.maxItems;
    // Coach's own mark (schema-marks.ts), never a provider keyword: a field the section schema did not fill in is text.
    delete record[LESSON_NUMBER_NAME_MARK];
    // gemini-3.6-flash can serialize an ordinary decimal such as -1.5 as an
    // unbounded decimal expansion while following responseJsonSchema, even
    // when the value is transported as a string. The provider contract uses
    // two bounded integers instead: -1.5 is { mantissa: -15, scale: 1 }.
    // Local code converts that representation back to a finite number and the
    // original Lesson Plan validators still enforce the semantic range.
    if (record.type === "number") {
      usesDecimal = true;
      for (const key of Object.keys(record)) delete record[key];
      record.$ref = "#/$defs/modelDecimal";
      return;
    }
    for (const child of Object.values(record)) {
      if (Array.isArray(child)) child.forEach(visit);
      else visit(child);
    }
  };
  visit(result);
  if (usesDecimal) {
    const definitions = result.$defs && typeof result.$defs === "object" && !Array.isArray(result.$defs)
      ? result.$defs as Record<string, unknown>
      : {};
    result.$defs = {
      ...definitions,
      modelDecimal: object({
        mantissa: { type: "integer", minimum: -1_000_000_000_000, maximum: 1_000_000_000_000 },
        // Up to 12 places, as many as the mantissa's 12 digits: 2/3 is { mantissa: 666666666667, scale: 12 }.
        // With 6 the model, writing 2/3 to 12 places, had no valid scale and picked a wrong one (37% of thirds).
        scale: { enum: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
      }, ["mantissa", "scale"]),
    };
  }
  return result;
}

/**
 * The first request's schema within the provider's budget (`PROVIDER_SCHEMA_BUDGET_BYTES`; the first request carries
 * every offered recipe, so the trial recipes grow it). One within the budget is returned as built, byte for byte: every
 * first request with the trial recipes off is. Past it, the decimals its first section writes are opened, in two steps,
 * each only while the schema is still past the budget:
 * 1. the mantissa's range goes (a decimal's, and a number task's `value_mantissa`);
 * 2. the scale's 0 to 12 goes too (only the camera request with five or six trial recipes needs it, 2026-11-28).
 * The range is then Coach's: a value written past it is held as the range holds a lesson number
 * (`modelDecimalWithinRange`), and one the range cannot hold (a whole part past 10^12) leaves out that number or the
 * entry that holds it, recorded (`coerceModelNumbers` with its drops; a number task in lowering), never a repair. The
 * outline's numbers keep their range. Widget hosts also guard the final native fallback in fitNativeSchema.
 */
function withinProviderBudget(schema: LessonPlanJsonSchema, budget: number): LessonPlanJsonSchema {
  if (inlinedSchemaBytes(schema) <= budget) return schema;
  const properties = schema.properties as Record<string, Record<string, unknown>> | undefined;
  const course = properties?.course?.properties as Record<string, unknown> | undefined;
  const section = course?.first_section ?? properties?.first_section;
  if (!section || typeof section !== "object") return schema;
  for (const step of ["mantissa", "scale"] as const) {
    let opened = false;
    const visit = (candidate: unknown, key?: string): void => {
      if (Array.isArray(candidate)) { candidate.forEach((item) => visit(item)); return; }
      if (!candidate || typeof candidate !== "object") return;
      const record = candidate as Record<string, unknown>;
      if (typeof record.$ref === "string" && record.$ref.startsWith("#/$defs/modelDecimal")) {
        record.$ref = step === "mantissa" ? "#/$defs/modelDecimalOpenRange" : "#/$defs/modelDecimalOpen";
        opened = true;
        return;
      }
      if (key === `value_${step}`) {
        for (const field of Object.keys(record)) delete record[field];
        record.type = "integer";
        return;
      }
      for (const [childKey, child] of Object.entries(record)) {
        if (childKey === "properties" && child && typeof child === "object" && !Array.isArray(child)) {
          for (const [name, property] of Object.entries(child as Record<string, unknown>)) visit(property, name);
        } else visit(child);
      }
    };
    visit(section);
    if (opened) {
      const definitions = { ...(schema.$defs as Record<string, unknown>) };
      delete definitions.modelDecimalOpenRange;
      schema.$defs = {
        ...definitions,
        ...(step === "mantissa"
          ? { modelDecimalOpenRange: object({ mantissa: { type: "integer" }, scale: { enum: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] } }, ["mantissa", "scale"]) }
          : { modelDecimalOpen: object({ mantissa: { type: "integer" }, scale: { type: "integer" } }, ["mantissa", "scale"]) }),
      };
    }
    if (inlinedSchemaBytes(schema) <= budget) break;
  }
  return schema;
}

/** The path of a decimal the model wrote outside what a lesson number holds, and why, as a fact. */
export interface ModelNumberDrop { path: string; detail: string }

/**
 * The value of { mantissa, scale } written outside the range, held as the range holds a lesson number: exactly when it
 * can be (trailing zeros dropped: 7 as { 70000000000000, 13 }), else to as many places as fit (two thirds as
 * { 6666666666666667, 16 } is 0.666666666667), as the range would have had the model write it. Undefined when the
 * range holds no such value: a whole part past 10^12, or no finite value.
 */
export function modelDecimalWithinRange(mantissa: number, scale: number): { mantissa: number; scale: number } | undefined {
  const value = mantissa / 10 ** scale;
  if (!Number.isFinite(value)) return undefined;
  for (let places = 12; places >= 0; places -= 1) {
    const digits = Math.round(value * 10 ** places);
    if (Math.abs(digits) <= 1_000_000_000_000) {
      let held = { mantissa: digits, scale: places };
      while (held.scale > 0 && held.mantissa % 10 === 0) held = { mantissa: held.mantissa / 10, scale: held.scale - 1 };
      return held;
    }
  }
  return undefined;
}

/** A decimal outside the range, on its way up to the number or the entry that goes with it (`coerceModelNumbers`). */
class OutOfRange {
  constructor(readonly detail: string) {}
}

/** A reply's decimals ({ mantissa, scale }) read as numbers, by the schema it was asked with. Exported for its tests. */
export function coerceModelNumbers(value: unknown, schema: unknown, path: string, drops?: ModelNumberDrop[], arrayItem = false): unknown {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return value;
  const shape = schema as Record<string, unknown>;
  if (shape.type === "number") {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string"
      && value.length > 0
      && value.length <= 64
      && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u.test(value)) {
      const legacyNumber = Number(value);
      if (Number.isFinite(legacyNumber)) return legacyNumber;
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new LessonPlanError("LESSON_PLAN_MODEL_NUMBER", path, "expected { mantissa, scale } for a decimal number");
    }
    const decimal = value as Record<string, unknown>;
    // Two whole numbers outside the range (a schema past the provider's budget leaves the range to Coach,
    // `withinProviderBudget`). With drops: the value is held as the range holds a lesson number (`modelDecimalWithinRange`);
    // one the range cannot hold (a whole part past 10^12) goes, that number alone, never the section.
    if (drops && Object.keys(decimal).every((key) => key === "mantissa" || key === "scale")
      && Number.isInteger(decimal.mantissa) && Number.isInteger(decimal.scale)
      && (Math.abs(Number(decimal.mantissa)) > 1_000_000_000_000 || Number(decimal.scale) < 0 || Number(decimal.scale) > 12)) {
      const within = modelDecimalWithinRange(Number(decimal.mantissa), Number(decimal.scale));
      if (within !== undefined) return within.mantissa / 10 ** within.scale;
      return new OutOfRange(`{ mantissa: ${String(decimal.mantissa)}, scale: ${String(decimal.scale)} } is outside a lesson number (mantissa at most 10^12 in size, scale 0 to 12)`);
    }
    if (Object.keys(decimal).some((key) => key !== "mantissa" && key !== "scale")
      || !Number.isInteger(decimal.mantissa)
      || Math.abs(Number(decimal.mantissa)) > 1_000_000_000_000
      || !Number.isInteger(decimal.scale)
      || Number(decimal.scale) < 0
      || Number(decimal.scale) > 12) {
      throw new LessonPlanError("LESSON_PLAN_MODEL_NUMBER", path, "expected bounded integer mantissa and scale from 0 to 12");
    }
    const number = Number(decimal.mantissa) / 10 ** Number(decimal.scale);
    if (!Number.isFinite(number)) {
      throw new LessonPlanError("LESSON_PLAN_MODEL_NUMBER", path, "expected a finite decimal number");
    }
    return number;
  }
  // One branch per value of a choice (`required_when`; part_whole's `given`): the branch whose one-value enums the value
  // writes. A choice with `at_least_one` (the balance, OLL decision 0042 §18) has branches that share the choice's values
  // and differ in a count's values: first the branch every enum of which holds what is written, then the one-value rule.
  // None: the value as written (OLL's check, at compile, names what is wrong).
  if (Array.isArray(shape.anyOf)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    const written = value as Record<string, unknown>;
    const enumsOf = (candidate: unknown) => Object.entries(((candidate as Record<string, unknown>)?.properties ?? {}) as Record<string, Record<string, unknown>>)
      .filter(([, property]) => Array.isArray(property?.enum)) as Array<[string, { enum: unknown[] }]>;
    const requiredOf = (candidate: unknown) => ((candidate as Record<string, unknown>)?.required ?? []) as string[];
    // A required enum field must be written and one of its values; an optional one, when written.
    const branch = shape.anyOf.find((candidate) => enumsOf(candidate).every(([name, property]) => (written[name] === undefined ? !requiredOf(candidate).includes(name) : property.enum.includes(written[name]))))
      ?? shape.anyOf.find((candidate) => enumsOf(candidate).every(([name, property]) => property.enum.length !== 1 || written[name] === property.enum[0]));
    if (!branch) return value;
    // Only a set (its branches each have a `parameter`; typed sets, owner 2026-12-12): a value field the branch does
    // not have but another branch does (a `number` beside an address of a number written as text) is read as that
    // branch reads it, so the program's reading of the set (route-b.ts, routeBWrittenAt) is as before the branches;
    // OLL then checks the value on the card. Every other anyOf (a create's branches) is coerced as before.
    const own = (branch as Record<string, unknown>).properties as Record<string, unknown> | undefined ?? {};
    const isSet = shape.anyOf.every((candidate) => "parameter" in (((candidate as Record<string, unknown>).properties as Record<string, unknown> | undefined) ?? {}));
    const elsewhere = !isSet ? [] : Object.keys(written).filter((name) => !(name in own))
      .map((name) => [name, shape.anyOf!.map((candidate) => ((candidate as Record<string, unknown>).properties as Record<string, unknown> | undefined)?.[name]).find(Boolean)] as const)
      .filter(([, schema]) => schema);
    const widened = elsewhere.length ? { ...branch, properties: { ...own, ...Object.fromEntries(elsewhere) } } : branch;
    return coerceModelNumbers(value, widened, path, drops, arrayItem);
  }
  if (shape.type === "array") {
    if (!Array.isArray(value)) return value;
    // An entry that holds a number outside the range goes alone (an animation, a point, a solid).
    return value.flatMap((item, index) => {
      const coerced = coerceModelNumbers(item, shape.items, `${path}[${index}]`, drops, true);
      if (!(coerced instanceof OutOfRange)) return [coerced];
      drops!.push({ path: `${path}[${index}]`, detail: `${coerced.detail}; the entry is left out` });
      return [];
    });
  }
  if (shape.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    const properties = shape.properties && typeof shape.properties === "object" && !Array.isArray(shape.properties)
      ? shape.properties as Record<string, unknown>
      : {};
    const entries: Array<[string, unknown]> = [];
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const coerced = coerceModelNumbers(child, properties[key], `${path}.${key}`, drops);
      if (!(coerced instanceof OutOfRange)) { entries.push([key, coerced]); continue; }
      // In an entry of a list, the entry goes with it; elsewhere (a card's parameters) only that number goes.
      if (arrayItem) return new OutOfRange(`${key}: ${coerced.detail}`);
      drops!.push({ path: `${path}.${key}`, detail: `${coerced.detail}; the number is left out` });
    }
    return Object.fromEntries(entries);
  }
  return value;
}

function string(_maximumLength = 1_200): LessonPlanJsonSchema {
  // The Vertex response-schema endpoint used by this skill has rejected
  // string-length keywords. The local Lesson Plan validator still enforces
  // non-empty strings and exact limits after generation.
  return { type: "string" };
}

function integer(minimum = 1, maximum?: number): LessonPlanJsonSchema {
  return { type: "integer", minimum, ...(maximum === undefined ? {} : { maximum }) };
}

function numberSchema(): LessonPlanJsonSchema {
  return object({
    initial: { type: "number" },
    min: { type: "number" },
    max: { type: "number" },
    label: { type: "string" },
    unit: { type: "string" },
  }, ["initial", "min", "max"]);
}

function modelReusableBoardSchema(): LessonPlanJsonSchema {
  // The staged model path currently exposes ordinary reusable math and note
  // cards. The complete Lesson Plan contract supports more kinds, but they
  // must not be advertised by this provider schema until their model-facing
  // create shapes are implemented.
  return object({
    kind: { enum: ["board_item"] },
    board_kind: { enum: ["math", "note"] },
  }, ["kind", "board_kind"]);
}

/** A create's parameters: the offered recipes' own, in the provider's property order. */
function visualParametersSchema(allowedCapabilities: LessonPlanCapability[]): LessonPlanJsonSchema {
  const modelParameters = new Set(allowedCapabilities.flatMap(
    (capability) => [...LESSON_PLAN_CAPABILITY_REGISTRY[capability].model_parameter_names],
  ));
  const declared: Record<string, unknown> = {};
  if (modelParameters.has("title")) declared.title = string(240);
  for (const capability of allowedCapabilities) Object.assign(declared, RECIPE_SCHEMA_PROPERTIES[capability]);
  const order: readonly string[] = SCHEMA_PROPERTY_ORDER;
  const properties = Object.fromEntries([
    ...order.filter((name) => name in declared),
    ...Object.keys(declared).filter((name) => !order.includes(name)),
  ].map((name) => [name, declared[name]]));
  const required = allowedCapabilities.length === 1
    ? [...LESSON_PLAN_CAPABILITY_REGISTRY[allowedCapabilities[0]].required_model_schema_parameters]
    : [];
  // A route B component whose fields belong to one value of a choice (`required_when`, OLL decision 0035 §2): one branch
  // per value, its choice a one-value enum, that value's own fields required, and the common fields; no other field
  // (the shape the provider check passed, 2026-12-08). Every other component's schema is the one object, as before.
  const parameterSets = allowedCapabilities.length === 1 && isRouteBCapability(allowedCapabilities[0]) ? routeBParameterSets(allowedCapabilities[0]) : undefined;
  if (parameterSets) {
    return {
      anyOf: parameterSets.sets.map(({ values, parameters, required: branchRequired, counts }) => object(
        Object.fromEntries(Object.entries(properties).filter(([name]) => parameters.includes(name))
          .map(([name, schema]) => [name, name === parameterSets.choice ? { enum: values }
            : counts?.[name] ? { ...(schema as Record<string, unknown>), enum: counts[name] } : schema])),
        branchRequired,
      )),
    };
  }
  return object(properties, required);
}

/**
 * One visual's parameters, as its component takes them, its own fields required: what Coach asks for when the first
 * section created the visual without them (owner, 2026-12-02, after paid run 4's FIG-07).
 */
export function buildLessonPlanVisualParametersJsonSchema(capability: LessonPlanCapability, missing: readonly string[] = []): LessonPlanJsonSchema {
  // As every request schema: provider-compatible (no array-length keywords, decimals as mantissa and scale; review of #236).
  const schema = vertexCompatible(object({ parameters: visualParametersSchema([capability]) }, ["parameters"]));
  // The fields the create was asked for are required in the answer too (OLL decision 0043 §20: a sample space's or a
  // two-way table's join where it decides the event, which its own schema leaves optional). Only this request changes.
  if (!missing.length) return schema;
  const parameters = (schema.properties as Record<string, LessonPlanJsonSchema>).parameters as LessonPlanJsonSchema & { anyOf?: LessonPlanJsonSchema[] };
  const requireIn = (branch: LessonPlanJsonSchema) => {
    const properties = (branch.properties ?? {}) as Record<string, unknown>;
    const required = new Set([...((branch.required as string[] | undefined) ?? []), ...missing.filter((name) => name in properties)]);
    branch.required = [...required];
  };
  for (const branch of parameters.anyOf ?? [parameters]) requireIn(branch);
  return schema;
}

/** The parameters-only reply with its decimals ({ mantissa, scale }) read as numbers (Codex review of #236, round 2). */
export function coerceLessonPlanVisualParametersModelNumbers(value: unknown, capability: LessonPlanCapability): unknown {
  return coerceModelNumbers(value, object({ parameters: visualParametersSchema([capability]) }, ["parameters"]), "$lessonPlanVisualParameters");
}

/**
 * Whether a request's visual creates write each component's parameters under the component's name: two or more route B
 * components offered (owner, 2026-12-07, decision A). A picture graph's counts are then whole numbers in the request
 * itself, whatever else is offered beside it.
 */
export function routeBParametersKeyed(offered: readonly LessonPlanCapability[]): boolean {
  return offered.length > 1 && offered.every(isRouteBCapability);
}

/** Each offered component's parameters, its own types and required fields, under its name (`ROUTE_B_NAMES`). */
function routeBKeyedParameters(offered: readonly RouteBComponent[]): Record<string, LessonPlanJsonSchema> {
  return Object.fromEntries(offered.map((capability) => [ROUTE_B_NAMES[capability], visualParametersSchema([capability])]));
}

function contentSchema(allowedCapabilities: LessonPlanCapability[]): LessonPlanJsonSchema {
  return object({
    text: string(),
    latex: string(),
    title: string(240),
    items: { type: "array", minItems: 1, maxItems: 24, items: string(480) },
    columns: { type: "array", minItems: 1, maxItems: 24, items: string(160) },
    rows: { type: "array", maxItems: 100, items: { type: "array", maxItems: 24 } },
    resource: integer(1, 24),
    alt: string(480),
    ...(allowedCapabilities.length ? {
      capability: { enum: allowedCapabilities },
      parameters: visualParametersSchema(allowedCapabilities),
      numbers: {
        type: "array",
        maxItems: Math.max(...allowedCapabilities.map((capability) => LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[capability])),
        items: integer(1, 16),
      },
    } : {}),
  });
}

function modelAction(
  properties: Record<string, unknown>,
  required: string[],
): LessonPlanJsonSchema {
  return object(properties, required);
}

/** What a request offers of Living Math lite (OLL 0046): `continues` on a math create; marks and links (section 2 on). */
interface MathSurface { continues: boolean; marks: boolean }
const NO_MATH_SURFACE: MathSurface = { continues: false, marks: false };

/** The player drives progress and Coach owns the active stage's widget alias. */
function widgetFields() {
  const timing = { enum: timingNames };
  return {
    sandbox_widget: object({
      timing,
      content: object({
        title: string(), html: string(),
        states: { type: "array", items: object({ name: string(), shows: string() }, ["name", "shows"]) },
        state: string(), progress: { type: "number" },
      }, ["title", "html", "states", "state"]),
    }, ["content"]),
    widget_state: object({
      timing, state: string(), duration_intent: { enum: ["brief", "normal", "extended"] },
    }, ["state"]),
  };
}

function sectionFields(schema: LessonPlanJsonSchema): Record<string, LessonPlanJsonSchema> {
  const properties = schema.properties as Record<string, LessonPlanJsonSchema>;
  const course = properties.course?.properties as Record<string, LessonPlanJsonSchema> | undefined;
  const section = course?.first_section ?? properties.first_section ?? schema;
  return section.properties as Record<string, LessonPlanJsonSchema>;
}

function momentFields(schema: LessonPlanJsonSchema): Record<string, LessonPlanJsonSchema> {
  const moments = sectionFields(schema).moments;
  return (moments.items as LessonPlanJsonSchema).properties as Record<string, LessonPlanJsonSchema>;
}

export function widgetOffered(schema: LessonPlanJsonSchema, field: keyof ReturnType<typeof widgetFields> = "sandbox_widget"): boolean {
  return Object.hasOwn(momentFields(schema), field);
}

function fixedCreateFields(schema: LessonPlanJsonSchema) {
  const section = sectionFields(schema);
  return [section.reusable_board_creates, section.course_visual_creates].flatMap(collection =>
    Object.values((collection?.properties ?? {}) as Record<string, LessonPlanJsonSchema>)
      .map(slot => slot.properties as Record<string, LessonPlanJsonSchema>));
}

function compactMomentRanges(schema: LessonPlanJsonSchema): void {
  // Equivalent to integer(1, 12), six bytes less per fixed create.
  for (const fields of fixedCreateFields(schema)) fields.moment = { enum: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
}

// Only compact a native schema that exceeds the widget host's limit on its own.
// Keep every outline-owned slot and its moment. Omitted timing defaults to during_speech.
function fitNativeSchema(schema: LessonPlanJsonSchema): void {
  const fits = () => inlinedSchemaBytes(schema) <= VERTEX_SCHEMA_BUDGET_BYTES;
  if (fits()) return;
  compactMomentRanges(schema);
  if (fits()) return;
  const fixed = fixedCreateFields(schema);
  for (const fields of fixed) delete fields.timing;
  if (fits()) return;

  // A merged bootstrap has no common required list. Keep each recipe's
  // required inputs available without making them mandatory for other recipes.
  const moments = momentFields(schema);
  const visual = moments.visual_creates?.items as LessonPlanJsonSchema | undefined;
  const creates = visual ? [...fixed, visual.properties as Record<string, LessonPlanJsonSchema>] : fixed;
  const mergedInputs = new Set(defaultOffer.flatMap(name => [...LESSON_PLAN_CAPABILITY_REGISTRY[name].required_model_schema_parameters]));
  for (const { content } of creates) {
    const { parameters } = content.properties as Record<string, LessonPlanJsonSchema>;
    if (!parameters?.properties) continue;
    const properties = parameters.properties as Record<string, LessonPlanJsonSchema>;
    const keep = Array.isArray(parameters.required) ? new Set(parameters.required) : mergedInputs;
    if (!Object.keys(properties).some(key => keep.has(key))) continue;
    for (const key of Object.keys(properties)) if (!keep.has(key)) delete properties[key];
  }
  if (fits()) return;

  // With both long slot lists and many activities, keep the required collections
  // and ordinary board writing. Local validation still checks each slot's content.
  const section = sectionFields(schema);
  for (const key of Object.keys(section)) {
    if (!["moments", "course_visual_creates", "reusable_board_creates"].includes(key)) delete section[key];
  }
  for (const key of Object.keys(moments)) {
    if (!["narration", "delivery", "math_creates", "note_creates", "visual_creates"].includes(key)) delete moments[key];
  }
  if (fits()) return;

  // Several detailed pictures alongside many fixed notes can still overflow.
  // Keep required nested fields and simple text inputs such as point coordinates.
  const trimNested = (node: LessonPlanJsonSchema): void => {
    if (node.items) trimNested(node.items as LessonPlanJsonSchema);
    if (!node.properties || !Array.isArray(node.required) || !node.required.length) return;
    const properties = node.properties as Record<string, LessonPlanJsonSchema>;
    for (const [key, field] of Object.entries(properties)) {
      if (node.required.includes(key)) trimNested(field);
      else if (field.type !== "string") delete properties[key];
    }
  };
  for (const { content } of fixed) trimNested(content);
  if (!fits()) throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", "$section", "required creates exceed the Vertex schema budget");
}

// Creation is optional. Preserve inherited state ahead of optional math annotations.
function offerWidget(schema: LessonPlanJsonSchema, allowCreate: boolean, streamingBootstrap = false, inherited = false): LessonPlanJsonSchema {
  if (!allowCreate && !inherited) return schema;
  if (streamingBootstrap) fitNativeSchema(schema);
  const candidate = structuredClone(schema);
  const fields = widgetFields();
  Object.assign(momentFields(candidate), allowCreate ? fields : { widget_state: fields.widget_state });
  const compatible = vertexCompatible(candidate);
  // A bootstrap can be routed to Vertex, including as a fallback. Measure its
  // wire form without sending Vertex-only keywords to other providers.
  const outgoing = streamingBootstrap ? withJsonPropertyOrdering(compatible) as LessonPlanJsonSchema : compatible;
  if (inlinedSchemaBytes(outgoing) <= VERTEX_SCHEMA_BUDGET_BYTES) return compatible;
  if (!inherited) return schema;
  if (allowCreate) return offerWidget(schema, false, false, true);
  compactMomentRanges(compatible);
  if (inlinedSchemaBytes(compatible) <= VERTEX_SCHEMA_BUDGET_BYTES) return compatible;
  const moments = momentFields(compatible);
  delete moments.math_marks;
  delete moments.math_links;
  return inlinedSchemaBytes(compatible) <= VERTEX_SCHEMA_BUDGET_BYTES ? compatible : schema;
}

export function coerceWidgetCreate(value: unknown, path: string): unknown {
  return coerceModelNumbers(value, widgetFields().sandbox_widget, path);
}

/** A moment's marks and links on math lines named by handle (`MATH_LINE_HANDLES`, or "last"). */
function mathMarkCollections(): Record<string, LessonPlanJsonSchema> {
  const target = { line: { enum: ["last", ...MATH_LINE_HANDLES] }, text: { type: "string" }, nth: integer(1, 9) };
  return {
    math_marks: { type: "array", items: object({ ...target, style: { enum: ["loop", "underline", "box"] }, label: { type: "string" } }, ["line", "text", "style"]) },
    math_links: { type: "array", items: object({ from: object(target, ["line", "text"]), to: object(target, ["line", "text"]), label: { type: "string" } }, ["from", "to"]) },
  };
}

function actionCollectionSchemas(
  allowedCapabilities: LessonPlanCapability[],
  reusableCount: number,
  numberCount: number,
  allowedNumberIndexes: number[] = Array.from({ length: numberCount }, (_unused, index) => index + 1),
  courseVisualPositions: number[] = [],
  includeVisualCreates = true,
  includeVisualCapability = true,
  surface: MathSurface = NO_MATH_SURFACE,
): Record<string, LessonPlanJsonSchema> {
  const timing = { enum: timingNames };
  const collection = (items: LessonPlanJsonSchema): LessonPlanJsonSchema => ({ type: "array", items });
  const createCommon = {
    timing,
    ...(reusableCount > 0 ? { reusable_item: integer(1, reusableCount) } : {}),
  };
  // A create writes its parameters whenever an offered component needs some (owner, 2026-12-02, after paid run 4's
  // FIG-07: with two offered, a figure was created with none). With one offered its own fields are required too
  // (`visualParametersSchema`); with more, the create names no component, so Coach asks for a missing component's
  // fields on their own (`buildLessonPlanVisualParametersJsonSchema`). Route B components, two or more: each one's own
  // required fields, under its name.
  const keyed = routeBParametersKeyed(allowedCapabilities);
  const requireVisualParameters = allowedCapabilities.some((capability) => LESSON_PLAN_CAPABILITY_REGISTRY[capability].required_model_schema_parameters.length > 0);
  return {
    ...(allowedCapabilities.length && includeVisualCreates ? {
      visual_creates: collection(modelAction({
        ...createCommon,
        ...(courseVisualPositions.length > 0
          ? { course_visual: { enum: courseVisualPositions } }
          : {}),
        content: object({
          ...(includeVisualCapability ? { capability: { enum: allowedCapabilities } } : {}),
          // Two or more route B components offered (owner, 2026-12-07, decision A): each component's parameters, its own
          // types, under its name (`routeBKeyedParameters`); one offered, or legacy recipes, as before.
          ...(keyed ? routeBKeyedParameters(allowedCapabilities as RouteBComponent[]) : { parameters: visualParametersSchema(allowedCapabilities) }),
          ...(numberCount > 0 ? {
            numbers: {
              type: "array",
              maxItems: Math.max(...allowedCapabilities.map(
                (capability) => LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[capability],
              )),
              items: { enum: allowedNumberIndexes },
            },
          } : {}),
        }, [
          ...(includeVisualCapability ? ["capability"] : []),
          ...(requireVisualParameters && !keyed ? ["parameters"] : []),
        ]),
      }, [...(courseVisualPositions.length > 0 ? ["course_visual"] : []), "content"])),
    } : {}),
    math_creates: collection(modelAction({
      ...createCommon,
      content: object({ latex: string() }, ["latex"]),
      ...(surface.continues ? { continues: { type: "boolean" } } : {}),
    }, ["content"])),
    ...(surface.marks ? mathMarkCollections() : {}),
    note_creates: collection(modelAction({
      ...createCommon,
      content: object({
        title: string(240),
        items: { type: "array", minItems: 1, maxItems: 24, items: string(480) },
      }, ["title", "items"]),
    }, ["content"])),
    focuses: collection(modelAction({
      timing,
      intent: string(160),
    }, ["intent"])),
    points: collection(modelAction({ timing }, [])),
    ...(allowedNumberIndexes.length > 0 ? {
      animations: collection(modelAction({
        timing,
        number: { enum: allowedNumberIndexes },
        end_value: { type: "number" },
        duration_intent: { enum: ["brief", "normal", "extended"] },
      }, ["number", "end_value"])),
    } : {}),
  };
}

/**
 * The card collections offered with a recipe that declares them (`card_moves`, `card_practice`; the times-ten card,
 * owner 2026-11-28): a moment's targets on a card and a section's practice on one, each naming the card by its course
 * visual. The bootstrap offers them while the recipe is (its outline is not yet accepted: any of 16 positions); a
 * later section names only the cards of the kind already planned up to it, and the practice only the lesson's first.
 * A section's practice on a card is one object, never a list: more than one per card cannot be written (the paid run on
 * d1e16fd, 2026-11-28: PC-10's section 2 repeated its practice entries until the reply was cut off at MAX_TOKENS, and
 * Gemini drops `maxItems`). Without such a recipe nothing is added, so requests without it are unchanged.
 */
function cardCollectionSchemas(
  outline: LessonPlanOutline,
  sectionIndex: number,
  bootstrapPermissive: boolean,
  allowedCapabilities: readonly LessonPlanCapability[],
): { moves: Record<string, LessonPlanJsonSchema>; practice: Record<string, LessonPlanJsonSchema> } {
  const moves: Record<string, LessonPlanJsonSchema> = {};
  const practice: Record<string, LessonPlanJsonSchema> = {};
  for (const capability of capabilityNames) {
    const entry = LESSON_PLAN_CAPABILITY_REGISTRY[capability] as {
      card_moves?: { collection: string; target: string; targets: readonly string[] };
      card_practice?: { collection: string; properties: Record<string, unknown> };
      card_additions?: { collection: string; properties: Record<string, unknown> };
    };
    if (!entry.card_moves && !entry.card_practice && !entry.card_additions) continue;
    const planned = (outline.course_visuals ?? []).map((visual, index) => ({ visual, position: index + 1 }))
      .filter(({ visual }) => visual.capability === capability && visual.create_section <= sectionIndex);
    const positions = bootstrapPermissive
      ? (allowedCapabilities.includes(capability) ? Array.from({ length: 16 }, (_unused, index) => index + 1) : [])
      : planned.map(({ position }) => position);
    const first = bootstrapPermissive ? positions : (outline.course_visuals ?? []).flatMap((visual, index) => (visual.capability === capability ? [index + 1] : [])).slice(0, 1)
      .filter((position) => positions.includes(position));
    if (entry.card_moves && positions.length) {
      moves[entry.card_moves.collection] = {
        type: "array",
        items: object({
          timing: { enum: timingNames },
          course_visual: { enum: positions },
          [entry.card_moves.target]: { enum: [...entry.card_moves.targets] },
        }, ["course_visual", entry.card_moves.target]),
      };
    }
    // Parts a later moment adds to a figure on the board (decision 0030 amendment 1): offered from the second section
    // on, where the figure is planned up to it; the first request stays as before (its size, the provider's budget).
    if (entry.card_additions && positions.length && !bootstrapPermissive) {
      moves[entry.card_additions.collection] = {
        type: "array",
        items: object({
          timing: { enum: timingNames },
          course_visual: { enum: positions },
          ...entry.card_additions.properties,
        }, ["course_visual"]),
      };
    }
    if (entry.card_practice && first.length) {
      // One practice, an object: its words are a learner task's (#205), the goal, never a control.
      practice[entry.card_practice.collection] = object({
        course_visual: { enum: first },
        ...entry.card_practice.properties,
        ...goalActivitySchema(),
      }, ["course_visual", ...Object.keys(entry.card_practice.properties), "goal", "hints"]);
    }
  }
  // Sets of component cards (route B trial, OLL decision 0032): one collection for every component card this section
  // uses (in the first request, any course visual, as its creates are): the cards its request lists, each with its
  // parameters now (review of #246). The value goes in the field its parameter's type names; the parameter is its
  // address in the call (`shown`, `rows.r2.value`).
  const componentPositions = bootstrapPermissive
    ? (allowedCapabilities.some(isRouteBCapability) ? Array.from({ length: 16 }, (_unused, index) => index + 1) : [])
    : (outline.course_visuals ?? []).flatMap((visual, index) => (isRouteBCapability(visual.capability) && visual.create_section <= sectionIndex
      && visual.use_sections.includes(sectionIndex) ? [index + 1] : []));
  // A number written as text (a number line's, OLL decision 0039 §2) has its own field, only where such a card is in
  // play: every other request is as it was.
  const numberText = (capabilities: readonly unknown[]) => (capabilities.some(routeBTakesNumberText) ? { number_text: { type: "string" } } : {});
  if (componentPositions.length) {
    const inPlay = bootstrapPermissive ? allowedCapabilities : componentPositions.map((position) => outline.course_visuals![position - 1]!.capability);
    // Only what the lesson can change after the call (owner 2026-12-09, T5 (a)): the cards' addresses, never a
    // parameter fixed at the call. One branch per value field (owner 2026-12-12, sets (B)): each names only the
    // addresses whose type writes that field, and requires it; no other value field can be written beside it.
    const byField = routeBSetAddressesByField(inPlay);
    const valueSchema = { number: { type: "number" }, on: { type: "boolean" }, choice: { type: "string" }, number_text: { type: "string" } } as const;
    const branches = ROUTE_B_VALUE_FIELD_NAMES.filter((field) => byField[field]?.length).map((field) => object({
      timing: { enum: timingNames },
      course_visual: { enum: componentPositions },
      parameter: { enum: byField[field]! },
      [field]: valueSchema[field],
    }, ["course_visual", "parameter", field]));
    if (branches.length) moves[ROUTE_B_SETS] = { type: "array", items: branches.length === 1 ? branches[0]! : { anyOf: branches } };
  }
  // Practice on a component card's parameter (Phase 2A; OLL decision 0032 amendment 3): a section's targets on the
  // component cards drawn before it, the parameter written as a set writes it, the value in its type's field, and the
  // task's words. Whether the card takes the target where the task opens is OLL's own check, at compile.
  // Only where the request states each card's parameters now and what the learner can set them to: a later section,
  // never the first request (the card is drawn in the same reply), and only the cards the section uses.
  const drawnComponents = statedComponentCards(outline, sectionIndex, bootstrapPermissive);
  if (drawnComponents.length) {
    // The lesson's last section: its targets are settled when it is first delivered, so a kept one's spoken invitation
    // (`invitation`) can join the section's last narration. An earlier section's targets are settled only with the
    // whole lesson, after the section is delivered, and a delivered section never changes: no invitation there.
    const last = sectionIndex === (outline.sections?.length ?? 0);
    const capabilities = drawnComponents.map((position) => outline.course_visuals![position - 1]!.capability);
    practice[ROUTE_B_PRACTICE] = {
      type: "array",
      maxItems: 4,
      items: componentPracticeItems(drawnComponents, capabilities, {
        parameter: { type: "string" },
        number: { type: "number" },
        on: { type: "boolean" },
        choice: { type: "string" },
        ...numberText(capabilities),
        ...targetTermsSchema(routeBTargetTerms(capabilities)),
        ...componentTargetWordsSchema(),
        ...(last ? { invitation: { type: "string" } } : {}),
      }),
    };
  }
  return { moves, practice };
}

/**
 * The component cards a later section's request states (their parameters now and the learner's range): drawn before this
 * section and used in it; none in the first request (the card is drawn in the same reply). Its practice and its typed
 * questions (owner 2026-12-15, A) name only these.
 */
function statedComponentCards(outline: LessonPlanOutline, sectionIndex: number, bootstrapPermissive: boolean): number[] {
  return bootstrapPermissive ? []
    : (outline.course_visuals ?? []).flatMap((visual, index) => (isRouteBCapability(visual.capability) && visual.create_section < sectionIndex
      && visual.use_sections.includes(sectionIndex) ? [index + 1] : []));
}

function courseVisualCreatesSchema(
  outline: LessonPlanOutline,
  sectionIndex: number,
  allowedNumberIndexes: number[],
): LessonPlanJsonSchema | undefined {
  const numberCount = outline.numbers?.length ?? 0;
  const entries = (outline.course_visuals ?? [])
    .map((visual, index) => ({ visual, position: index + 1 }))
    .filter(({ visual }) => visual.create_section === sectionIndex);
  if (entries.length === 0) return undefined;
  const properties = Object.fromEntries(entries.map(({ visual, position }) => {
    const capability = visual.capability;
    const numberLimit = LESSON_PLAN_CAPABILITY_NUMBER_LIMITS[capability];
    return [`visual_${position}`, object({
      moment: integer(1, 12),
      timing: { enum: timingNames },
      content: object({
        parameters: visualParametersSchema([capability]),
        ...(numberCount > 0 && numberLimit > 0 && !recipeDeclares(capability, "numbers_in_parameters") ? {
          numbers: {
            type: "array",
            maxItems: numberLimit,
            items: { enum: allowedNumberIndexes },
          },
        } : {}),
      }, ["parameters"]),
    }, ["moment", "content"])];
  }));
  return object(properties, Object.keys(properties));
}

function reusableBoardCreatesSchema(
  outline: LessonPlanOutline,
  sectionIndex: number,
): LessonPlanJsonSchema | undefined {
  const entries = (outline.sections[sectionIndex - 1]?.reusable_items ?? [])
    .map((item, index) => ({ item, position: index + 1 }))
    .filter(({ item }) => item.kind === "board_item" && item.board_kind !== "visual");
  if (entries.length === 0) return undefined;
  const properties = Object.fromEntries(entries.map(({ item, position }) => {
    let content: LessonPlanJsonSchema;
    if (item.board_kind === "math") {
      content = object({ latex: string() }, ["latex"]);
    } else if (item.board_kind === "note") {
      content = object({
        title: string(240),
        items: { type: "array", minItems: 1, maxItems: 24, items: string(480) },
      }, ["title", "items"]);
    } else {
      throw new LessonPlanError(
        "LESSON_PLAN_REUSABLE",
        `$lessonPlanOutline.sections[${sectionIndex - 1}].reusable_items[${position - 1}]`,
        `the staged model path cannot create a reusable ${String(item.board_kind)} board item`,
      );
    }
    return [`item_${position}`, object({
      moment: integer(1, 12),
      timing: { enum: timingNames },
      content,
    }, ["moment", "content"])];
  }));
  return object(properties, Object.keys(properties));
}

function decimalIntegerFields(prefix: string): Record<string, unknown> {
  return {
    [`${prefix}_mantissa`]: integer(-1_000_000_000_000, 1_000_000_000_000),
    [`${prefix}_scale`]: { enum: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  };
}

function activityCommonSchema(): Record<string, unknown> {
  return {
    prompt: string(480),
    hints: { type: "array", minItems: 1, maxItems: 8, items: string(480) },
    success_message: string(480),
  };
}

/**
 * A learner task the model writes as its mathematical goal ("find where 6 + 7 lands"), never the control or how to
 * work it: the picture's own fixed text says that (owner, 2026-11-28; "Set the jump distance to 7" in review set 2).
 * Lowering reads `goal` as the task's prompt, and still takes `prompt` from a reply written before.
 */
function goalActivitySchema(): Record<string, unknown> {
  const { prompt, ...rest } = activityCommonSchema();
  return { goal: prompt, ...rest };
}

/**
 * A practice target on a component card: its goal and praise. It has no hints (owner, 2026-12-08, A: hints on card
 * tasks told the learner how to work the card, by the parameter's name); the program marks the control it changes.
 */
function componentTargetWordsSchema(): Record<string, unknown> {
  const { hints, ...rest } = goalActivitySchema();
  void hints;
  return rest;
}

function numberActivitySchema(allowedNumberIndexes: number[]): LessonPlanJsonSchema {
  return object({
    ...goalActivitySchema(),
    number: { enum: allowedNumberIndexes },
    ...decimalIntegerFields("value"),
  }, [
    "goal", "number", "value_mantissa", "value_scale", "hints",
  ]);
}

/**
 * The practice on a tap card whose practice the program builds (`recipeBuildsOwnPractice`): the model names the card
 * (`course_visual`, one of `cardPositions`) and writes the problem as an invitation, the hints and the praise, never a
 * number or a value; the program builds the task, its start and its target from the card's practice numbers (owner,
 * 2026-11-28: "move number 5 to 0.001" was said as "set the current unit to thousandths", a control the card does not
 * have). The card is named, never inferred (review of #205).
 */
function cardActivitySchema(cardPositions: number[]): LessonPlanJsonSchema {
  return object({ course_visual: { enum: cardPositions }, ...goalActivitySchema() }, ["course_visual", "goal", "hints"]);
}

function scene3dActivitySchema(sectionCount: number): LessonPlanJsonSchema {
  void sectionCount;
  return object({
    ...activityCommonSchema(),
    controls: { type: "array", minItems: 1, items: { enum: ["orbit", "zoom", "preset", "reset"] } },
    view_preset: { enum: ["top", "front", "right", "left", "isometric"] },
  }, [
    "prompt", "controls", "view_preset", "hints",
  ]);
}

function outlineShape(value: unknown): LessonPlanOutline {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new LessonPlanError("LESSON_PLAN_OUTLINE", "$lessonPlanOutline", "expected an object");
  }
  const outline = value as Partial<LessonPlanOutline>;
  if (!Array.isArray(outline.sections) || outline.sections.length === 0) {
    throw new LessonPlanError("LESSON_PLAN_OUTLINE", "$lessonPlanOutline.sections", "outline requires sections");
  }
  return outline as LessonPlanOutline;
}

/** The first request's section 1, offering `offered` (every recipe unless a host picked the lesson's components). */
function bootstrapPermissiveOutline(offered: readonly LessonPlanCapability[] = defaultOffer): LessonPlanOutline {
  return {
    sections: [{
      purpose: "combined first response",
      allowed_capabilities: [...offered],
      reusable_items: [],
    }],
    // Route B components take no lesson numbers (owner's question 4: outline numbers are dropped).
    numbers: offered.some(isRouteBCapability) ? [] : Array.from({ length: 16 }, () => ({ initial: 0, min: 0, max: 1 })),
  } as LessonPlanOutline;
}

/**
 * The request schemas below take the recipes the lesson offers (`offered`): every offered recipe unless a host picked
 * the lesson's components (`pickComponents`, owner 2026-11-28), and then only those. Without it each schema is built as
 * before, byte for byte.
 */
export function buildLessonPlanOutlineJsonSchema(
  requestPartCount = 0,
  excluded: readonly string[] = [],
  offered: readonly LessonPlanCapability[] = defaultOffer,
): LessonPlanJsonSchema {
  if (!Number.isInteger(requestPartCount) || requestPartCount < 0 || requestPartCount > 64) {
    throw new LessonPlanError("LESSON_PLAN_REQUEST_COVERAGE", "$requestPartCount", "expected an integer from 0 to 64");
  }
  return vertexCompatible(lessonPlanOutlineShapeJsonSchema(requestPartCount, excluded, offered));
}

/**
 * Fallback schema used when the combined outline + first-section response is
 * malformed or truncated. It keeps admission and the outline in one call;
 * section 1 is then requested separately against the accepted outline.
 */
export function buildLessonPlanAdmissionOutlineJsonSchema(
  requestPartCount = 0,
  excluded: readonly string[] = [],
  offered: readonly LessonPlanCapability[] = defaultOffer,
): LessonPlanJsonSchema {
  if (!Number.isInteger(requestPartCount) || requestPartCount < 0 || requestPartCount > 64) {
    throw new LessonPlanError("LESSON_PLAN_REQUEST_COVERAGE", "$requestPartCount", "expected an integer from 0 to 64");
  }
  const course = lessonPlanOutlineShapeJsonSchema(requestPartCount, excluded, offered);
  course.nullable = true;
  return vertexCompatible({
    ...object({
      disposition: { enum: ["generate_lesson", "clarify", "ignore"] },
      learner_response: string(480),
      course,
    }, ["disposition", "learner_response", "course"]),
  });
}

/** The decimal relaxation `withinProviderBudget` applied: 0 none, 1 the mantissa's range, 2 the scale's too. */
function relaxationLevel(schema: LessonPlanJsonSchema): number {
  const definitions = (schema.$defs ?? {}) as Record<string, unknown>;
  return definitions.modelDecimalOpen ? 2 : definitions.modelDecimalOpenRange ? 1 : 0;
}

/**
 * What a first request may add for a one-section lesson's after-class extension: section 1's thinking question
 * (`first_section.thinking_question`) and the outline's fact whether the learner asked for practice
 * (`outline.practice_requested`).
 */
interface FirstRequestExtras { thinking: boolean; practice: boolean }
const NO_FIRST_REQUEST_EXTRAS: FirstRequestExtras = { thinking: false, practice: false };

/**
 * The first request with `continues` on its math creates only when that costs nothing (owner's gate F1-D, 2026-12-18):
 * no relaxation the same request without it does not have, and within the budget. Otherwise the request as without it.
 * Then, on the request so decided, the extras by the same rule: both, else the thinking question alone, else neither;
 * they never change the `continues` decision or add a relaxation.
 */
function firstRequestContinues(widgets: boolean, shape: (surface: MathSurface, extras: FirstRequestExtras) => LessonPlanJsonSchema): LessonPlanJsonSchema {
  const budget = widgets ? VERTEX_SCHEMA_BUDGET_BYTES : PROVIDER_SCHEMA_BUDGET_BYTES;
  const build = (surface: MathSurface, extras: FirstRequestExtras) => withinProviderBudget(vertexCompatible(shape(surface, extras)), budget);
  const fits = (schema: LessonPlanJsonSchema, than: LessonPlanJsonSchema) => relaxationLevel(schema) <= relaxationLevel(than)
    && inlinedSchemaBytes(widgets ? withBootstrapOrdering(schema) : schema) <= budget;
  const without = build(NO_MATH_SURFACE, NO_FIRST_REQUEST_EXTRAS), withIt = build({ continues: true, marks: false }, NO_FIRST_REQUEST_EXTRAS);
  const surface: MathSurface = fits(withIt, without) ? { continues: true, marks: false } : NO_MATH_SURFACE;
  const decided = surface.continues ? withIt : without;
  for (const extras of [{ thinking: true, practice: true }, { thinking: true, practice: false }]) {
    const schema = build(surface, extras);
    if (fits(schema, decided)) return schema;
  }
  return decided;
}

/**
 * Latency-critical first response. The model writes the complete outline and
 * section 1 together, but the section is intentionally accepted through a
 * broad provider schema. After the response arrives, the program validates
 * the outline first and narrows the section against that accepted outline.
 */
export function buildLessonPlanBootstrapJsonSchema(requestPartCount = 0, offered: readonly LessonPlanCapability[] = defaultOffer, sandboxWidgets = false): LessonPlanJsonSchema {
  if (!Number.isInteger(requestPartCount) || requestPartCount < 0 || requestPartCount > 64) {
    throw new LessonPlanError("LESSON_PLAN_REQUEST_COVERAGE", "$requestPartCount", "expected an integer from 0 to 64");
  }
  return offerWidget(firstRequestContinues(sandboxWidgets, (surface, extras) => {
    return object({
      outline: lessonPlanOutlineShapeJsonSchema(requestPartCount, [], offered, extras.practice),
      first_section: lessonPlanSectionDraftShapeJsonSchema(bootstrapPermissiveOutline(offered), 1, true, undefined, undefined, undefined, surface, extras.thinking),
    }, ["outline", "first_section"]);
  }), sandboxWidgets, true);
}

export function buildLessonPlanAdmissionBootstrapJsonSchema(requestPartCount = 0, offered: readonly LessonPlanCapability[] = defaultOffer, sandboxWidgets = false): LessonPlanJsonSchema {
  if (!Number.isInteger(requestPartCount) || requestPartCount < 0 || requestPartCount > 64) {
    throw new LessonPlanError("LESSON_PLAN_REQUEST_COVERAGE", "$requestPartCount", "expected an integer from 0 to 64");
  }
  return offerWidget(firstRequestContinues(sandboxWidgets, (surface, extras) => {
    const course = object({
      outline: lessonPlanOutlineShapeJsonSchema(requestPartCount, [], offered, extras.practice),
      first_section: lessonPlanSectionDraftShapeJsonSchema(bootstrapPermissiveOutline(offered), 1, true, undefined, undefined, undefined, surface, extras.thinking),
    }, ["outline", "first_section"]);
    course.nullable = true;
    return object({
      disposition: { enum: ["generate_lesson", "clarify", "ignore"] },
      learner_response: string(480),
      course,
    }, ["disposition", "learner_response", "course"]);
  }), sandboxWidgets, true);
}

export function buildCameraLessonPlanAdmissionBootstrapJsonSchema(requestPartCount = 0, offered: readonly LessonPlanCapability[] = defaultOffer, sandboxWidgets = false): LessonPlanJsonSchema {
  if (!Number.isInteger(requestPartCount) || requestPartCount < 0 || requestPartCount > 64) {
    throw new LessonPlanError("LESSON_PLAN_REQUEST_COVERAGE", "$requestPartCount", "expected an integer from 0 to 64");
  }
  return offerWidget(firstRequestContinues(sandboxWidgets, (surface, extras) => {
    const course = object({
      outline: lessonPlanOutlineShapeJsonSchema(requestPartCount, [], offered, extras.practice),
      first_section: lessonPlanSectionDraftShapeJsonSchema(bootstrapPermissiveOutline(offered), 1, true, undefined, undefined, undefined, surface, extras.thinking),
    }, ["outline", "first_section"]);
    course.nullable = true;
    return object({
      disposition: { enum: ["generate_lesson", "clarify", "ignore"] },
      learner_response: string(480),
      image_observation: object({
        readability: { enum: ["readable", "partially_readable", "unreadable"] },
        observed_content: string(4_000),
        uncertainties: { type: "array", maxItems: 12, items: string(480) },
      }, ["readability", "observed_content", "uncertainties"]),
      course,
    }, ["disposition", "learner_response", "image_observation", "course"]);
  }), sandboxWidgets, true);
}

/**
 * The camera path keeps the ordinary course outline unchanged, but asks the
 * first model response to make its reading of the submitted frame explicit.
 * If outline validation needs a retry, the program keeps this observation and
 * uses the ordinary admission schema without sending the image again.
 */
export function buildCameraLessonPlanAdmissionOutlineJsonSchema(
  requestPartCount = 0,
  excluded: readonly string[] = [],
  offered: readonly LessonPlanCapability[] = defaultOffer,
): LessonPlanJsonSchema {
  if (!Number.isInteger(requestPartCount) || requestPartCount < 0 || requestPartCount > 64) {
    throw new LessonPlanError("LESSON_PLAN_REQUEST_COVERAGE", "$requestPartCount", "expected an integer from 0 to 64");
  }
  const course = lessonPlanOutlineShapeJsonSchema(requestPartCount, excluded, offered);
  course.nullable = true;
  return vertexCompatible({
    ...object({
      disposition: { enum: ["generate_lesson", "clarify", "ignore"] },
      learner_response: string(480),
      image_observation: object({
        readability: { enum: ["readable", "partially_readable", "unreadable"] },
        observed_content: string(4_000),
        uncertainties: { type: "array", maxItems: 12, items: string(480) },
      }, ["readability", "observed_content", "uncertainties"]),
      course,
    }, ["disposition", "learner_response", "image_observation", "course"]),
  });
}

/** The visual features an outline may ask for: every feature some offered capability not excluded requires. */
function outlineFeatures(excluded: readonly string[], offered: readonly LessonPlanCapability[] = defaultOffer): readonly string[] {
  const kept = offered.filter((name) => !excluded.includes(name));
  if (kept.length === defaultOffer.length && kept.every((name) => defaultOffer.includes(name))) return LESSON_PLAN_VISUAL_FEATURES;
  return ALL_VISUAL_FEATURES.filter((feature) => kept.some((name) => (LESSON_PLAN_CAPABILITY_REGISTRY[name].required_features as readonly string[]).includes(feature)));
}

/**
 * The outline. With no feature left to ask for (a host that picked no component; a lesson whose only picked component
 * was taken out), it has no `course_visuals` at all, never a list of an empty choice: the lesson uses formulas and
 * notes only, and lowering reads the absent list as empty (`lowerModelOutline`).
 */
function lessonPlanOutlineShapeJsonSchema(
  requestPartCount: number,
  excluded: readonly string[] = [],
  offered: readonly LessonPlanCapability[] = defaultOffer,
  practiceFact = false,
): LessonPlanJsonSchema {
  const features = outlineFeatures(excluded, offered);
  return object({
    title: string(160),
    goals: { type: "array", minItems: 1, maxItems: 8, items: string(480) },
    // The Director's facts (North Star M4; owner rulings 2026-12-17): the ways to see the question, then which one the
    // lesson opens with and the one-sentence key. `lead` follows the list, so a reply states every approach before it
    // picks one. Coach settles any approach or lead it cannot use (`settleDirectorFacts`); nothing here is refused.
    approaches: {
      type: "array", minItems: 1, maxItems: 3,
      items: object({ key_step: string(), needs_formula: { type: "boolean" }, uses_picture: { type: "boolean" } }, ["key_step", "needs_formula", "uses_picture"]),
    },
    lead: integer(1, 3),
    insight: string(),
    // A first request's fact, where it fits (`firstRequestContinues`): whether the learner asked for practice.
    ...(practiceFact ? { practice_requested: { type: "boolean" } } : {}),
    // Route B trial (owner's question 4): no outline numbers; each component call holds its own parameters.
    ...(offered.some(isRouteBCapability) ? {} : { numbers: { type: "array", maxItems: 16, items: numberSchema() } }),
    ...(requestPartCount > 0 ? {
      request_coverage: {
        type: "array",
        minItems: requestPartCount,
        maxItems: requestPartCount,
        items: object({
          treatment: { enum: ["teach", "unsupported"] },
          sections: { type: "array", maxItems: 24, items: integer(1, 24) },
          reason: string(480),
        }, ["treatment", "sections"]),
      },
    } : {}),
    ...(features.length ? {
      course_visuals: {
        type: "array",
        maxItems: 32,
        items: object({
          required_features: {
            type: "array",
            minItems: 1,
            maxItems: features.length,
            items: { enum: features },
          },
          use_sections: { type: "array", maxItems: 24, items: integer(1, 24) },
          // Route B trial: the section that first draws the picture, stated (owner, 2026-12-06, Step 6's RB-06/RB-07).
          ...(offered.some(isRouteBCapability) ? { first_drawn_section: integer(1, 24) } : {}),
          relation: { enum: ["primary", "supporting", "comparison"] },
          related_visual: integer(1, 32),
        }, ["required_features", "use_sections", ...(offered.some(isRouteBCapability) ? ["first_drawn_section"] : []), "relation"]),
      },
    } : {}),
    sections: {
      type: "array",
      minItems: 1,
      maxItems: 24,
      items: object({
        purpose: string(480),
        reusable_items: { type: "array", maxItems: 32, items: modelReusableBoardSchema() },
      }, ["purpose"]),
    },
    // The lesson's result (C1, owner 2026-12-18): stated with the outline, so a lesson whose only section is written with
    // it states it too; the program writes it as the lesson's last card (the takeaway).
    close: object({
      summary: string(),
      // Flat (89 B as sent; an object of kind and line cost 164 B, past the headroom of the fullest legacy first
      // requests): its kind, then its one line. The program reads them as close.result {kind, line}. "none" (owner,
      // 2026-12-18: +7 B) states that the lesson has no single result; its line is empty and no card is written.
      result_kind: { enum: ["math", "text", "none"] },
      result: string(),
    }, ["summary", "result_kind", "result"]),
  }, ["title", "goals", "approaches", "lead", "insight", ...(requestPartCount > 0 ? ["request_coverage"] : []), ...(features.length ? ["course_visuals"] : []), "sections", "close"]);
}

export function coerceLessonPlanOutlineModelNumbers(value: unknown, requestPartCount = 0): unknown {
  if (!Number.isInteger(requestPartCount) || requestPartCount < 0 || requestPartCount > 64) {
    throw new LessonPlanError("LESSON_PLAN_REQUEST_COVERAGE", "$requestPartCount", "expected an integer from 0 to 64");
  }
  return coerceModelNumbers(value, lessonPlanOutlineShapeJsonSchema(requestPartCount), "$lessonPlanOutline");
}

/**
 * A request's typed questions. Where it states a card that holds answers back (owner 2026-12-15, A), each question also
 * says which of those answers it asks, or none (`card_answer`: one flat list of that request's own "<course
 * visual>:<answer>" values and "none", so no question names another card's answer), and may write the numbers the card
 * opens on (`opens_with`, one flat entry over those cards' opening numbers; whose card each number is on is checked when
 * the question is read). Without such a card the schema is as before, so every other request keeps its bytes.
 */
function answerActivitiesSchema(cards: ReadonlyArray<{ position: number; capability: unknown }> = []): LessonPlanJsonSchema {
  const answerCards = cards.filter((card) => routeBAnswerFacts(card.capability).length);
  const selector = answerCards.length ? {
    card_answer: { enum: [...answerCards.flatMap((card) => routeBAnswerFacts(card.capability).map((fact) => routeBCardAnswerValue(card.position, fact))), ROUTE_B_NO_CARD_ANSWER] },
  } : {};
  const openingNumbers = [...new Set(answerCards.flatMap((card) => routeBAnswerOpeningAddresses(card.capability)))];
  const opening = openingNumbers.length ? {
    opens_with: { type: "array", maxItems: 8, items: object({ parameter: { enum: openingNumbers }, number: { type: "number" } }, ["parameter", "number"]) },
  } : {};
  return {
    type: "array",
    maxItems: 2,
    items: object({
      ...selector,
      prompt: string(480),
      // What the field reads, beside it (owner, 2026-12-11): a time or words written here were refused and the activity left out.
      answer: { ...string(64), description: "一个数：整数、小数、分数 3/4 或带分数 2 3/4；时间（如 7:25）、单位和文字都不是数" },
      check: string(256),
      unit: string(16),
      simplest_fraction: { type: "boolean" },
      hints: { type: "array", minItems: 1, maxItems: 3, items: string(480) },
      ...opening,
    }, [...(answerCards.length ? ["card_answer"] : []), "prompt", "answer", "check", "hints"]),
  };
}

/**
 * The practice-only request that follows a one-section lesson; with the component cards it drew (Phase 2A), also
 * practice targets on them, the value in the field its parameter's type names.
 */
export function buildLessonPlanPracticeJsonSchema(componentPositions: readonly number[] = [], withAnswers = true, terms: Record<string, string[]> = {}, numberText = false, capabilities: readonly unknown[] = []): LessonPlanJsonSchema {
  if (!componentPositions.length) return object({ answer_activities: answerActivitiesSchema() }, ["answer_activities"]);
  return vertexCompatible(practiceShape(componentPositions, withAnswers, terms, numberText, capabilities));
}

/** A practice reply's decimals read against the schema its request sent (`{ mantissa, scale }`, as a section's). */
export function coerceLessonPlanPracticeModelNumbers(value: unknown, componentPositions: readonly number[], drops?: ModelNumberDrop[], withAnswers = true, terms: Record<string, string[]> = {}, numberText = false, capabilities: readonly unknown[] = []): unknown {
  return coerceModelNumbers(value, practiceShape(componentPositions, withAnswers, terms, numberText, capabilities), "$lessonPlanPractice", drops);
}

/**
 * A practice target's term (option A, owner 2026-12-08): offered only where a card that takes one is stated, so no
 * other component's request changes; optional in the schema, stated by the guide, checked at compile.
 */
function targetTermsSchema(terms: Record<string, string[]>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(terms).map(([name, choices]) => [name, { type: "string", enum: choices }]));
}

/**
 * `withAnswers`: the request after a one-section lesson also asks typed questions; the one after a longer route B lesson,
 * for the component cards no section's request offered practice on (owner, 2026-12-07, A(a)), asks only targets.
 */
function practiceShape(componentPositions: readonly number[], withAnswers = true, terms: Record<string, string[]> = {}, numberText = false, capabilities: readonly unknown[] = []): LessonPlanJsonSchema {
  return object({
    ...(withAnswers ? { answer_activities: answerActivitiesSchema(componentPositions.map((position, index) => ({ position, capability: capabilities[index] }))) } : {}),
    [ROUTE_B_PRACTICE]: {
      type: "array",
      maxItems: 4,
      items: componentPracticeItems(componentPositions, capabilities, {
        parameter: { type: "string" },
        number: { type: "number" },
        on: { type: "boolean" },
        choice: { type: "string" },
        // A number line's number written as text (OLL decision 0039 §2), only where such a card is stated.
        ...(numberText ? { number_text: { type: "string" } } : {}),
        ...targetTermsSchema(terms),
        ...componentTargetWordsSchema(),
      }),
    },
  }, [withAnswers ? "answer_activities" : ROUTE_B_PRACTICE]);
}

/**
 * A card practice's shape (Phase 2A; OLL decision 0044). A card whose component holds no answer back takes targets as
 * before, in one object, so every request without such a card is unchanged. A card that holds answers back (the Track C
 * pilots: ten_frame, fraction_parts) has its own two branches: a target, and a held-back answer (`ask`, one of that
 * card's own answers), each with the question's numbers it opens on (`opens_with`, that card's own set addresses, each
 * value in its type's field, as a set writes them). The model never names an answer or an address another card has.
 */
function componentPracticeItems(positions: readonly number[], capabilities: readonly unknown[], target: Record<string, unknown>): LessonPlanJsonSchema {
  const answersAt = (index: number) => routeBAnswerFacts(capabilities[index]);
  const plain = positions.filter((_position, index) => !answersAt(index).length);
  const targetOf = (enumerated: readonly number[], opening?: LessonPlanJsonSchema) =>
    object({ course_visual: { enum: [...enumerated] }, ...target, ...(opening ? { opens_with: opening } : {}) }, ["course_visual", "parameter", "goal"]);
  if (plain.length === positions.length) return targetOf(positions);
  const { parameter: _parameter, number: _number, on: _on, choice: _choice, number_text: _numberText, invitation: _invitation, ...words } = target;
  void _parameter; void _number; void _on; void _choice; void _numberText; void _invitation;
  for (const term of Object.keys(words)) if (!["goal", "success_message"].includes(term)) delete words[term];
  const branches: LessonPlanJsonSchema[] = plain.length ? [targetOf(plain)] : [];
  positions.forEach((position, index) => {
    const facts = answersAt(index);
    if (!facts.length) return;
    branches.push(targetOf([position], componentOpeningSchema(capabilities[index])));
    // An answer's opening leaves out the switches the box turns off (writing one changes no number). It is always written
    // (owner 2026-12-15, 1a): [] continues on the card where the target before it left it; a lone [] opens on the lesson's
    // own numbers, and OLL's check at compile leaves it out. No minItems (the provider transform drops it).
    branches.push(object({ course_visual: { enum: [position] }, ask: { enum: facts }, opens_with: componentOpeningSchema(capabilities[index], routeBAnswerSwitches(capabilities[index])), ...words }, ["course_visual", "ask", "opens_with", "goal"]));
  });
  return branches.length === 1 ? branches[0]! : { anyOf: branches } as LessonPlanJsonSchema;
}

/**
 * A card's opening (OLL decision 0044): the question's numbers, its own number addresses as `sets` writes them. A
 * switch or a choice is no number of the question (an opening that changes no fact is refused), so none is offered:
 * each pilot's opening is then one flat branch, never an anyOf inside the practice branch.
 */
function componentOpeningSchema(capability: unknown, without: readonly string[] = []): LessonPlanJsonSchema {
  const all = routeBSetAddressesByField([capability]);
  const byField = Object.fromEntries(Object.entries(all).filter(([field]) => field === "number" || field === "number_text")
    .map(([field, addresses]) => [field, addresses!.filter((address) => !without.includes(address))])) as typeof all;
  const valueSchema = { number: { type: "number" }, on: { type: "boolean" }, choice: { type: "string" }, number_text: { type: "string" } } as const;
  const branches = ROUTE_B_VALUE_FIELD_NAMES.filter((field) => byField[field]?.length).map((field) =>
    object({ parameter: { enum: byField[field]! }, [field]: valueSchema[field] }, ["parameter", field]));
  return { type: "array", maxItems: 8, items: branches.length === 1 ? branches[0]! : { anyOf: branches } } as LessonPlanJsonSchema;
}

/**
 * A3 (owner, 2026-12-18): in a section's own request (and its re-asks), a plot's point is one of the two things it can
 * be, a fixed point {x, y} or a point dragged by a lesson number {slider}, each with its own fields required, so a reply
 * cannot write both in one point (Q1: {x, y, slider} twice, each refused), and the slider is a lesson number by name
 * (n1 to nN, as the lowering takes; Q1 also wrote the label "m"). The first request keeps the one object
 * it has always had, byte for byte: its size is what every offer's budget is measured on. Every function_plot `points`
 * entry in the schema is replaced; nothing else changes.
 */
function strictPlotPoints(schema: LessonPlanJsonSchema, numberNames: readonly string[]): LessonPlanJsonSchema {
  const isPlotPoint = (node: Record<string, unknown>) => {
    const properties = node.properties as Record<string, unknown> | undefined;
    return node.type === "object" && node.additionalProperties === false && properties !== undefined
      && Object.keys(properties).sort().join(",") === "label,slider,x,y";
  };
  const visit = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(visit);
    if (!node || typeof node !== "object") return node;
    const record = node as Record<string, unknown>;
    if (isPlotPoint(record)) {
      const properties = record.properties as Record<string, unknown>;
      const fixed = object({ x: properties.x, y: properties.y, label: properties.label }, ["x", "y"]);
      // A dragged point's slider is a lesson number by name (Q1's third re-ask wrote "m", the number's label). With no
      // lesson numbers, a point can only be fixed.
      if (!numberNames.length) return fixed;
      return { anyOf: [fixed, object({ slider: { enum: [...numberNames] }, label: properties.label }, ["slider"])] };
    }
    return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, visit(value)]));
  };
  return visit(schema) as LessonPlanJsonSchema;
}

export function buildLessonPlanSectionDraftJsonSchema(
  outlineValue: unknown,
  sectionIndex: number,
  allowedNumberIndexes?: number[],
  /** The numbers a learner task may move (`number_activities`); all the allowed numbers when not given. */
  taskNumberIndexes?: number[],
  /** The cards a card practice may name (`card_activities`); the outline's practice cards when not given. */
  cardPositions?: number[],
  allowCreate = false,
  inheritedWidget = false,
  /** A host at capacity still requires the widget budget, even on a new stage. */
  atCapacity = false,
): LessonPlanJsonSchema {
  // A dragged point's slider is a lesson number by name, n1 to nN: what the lowering takes (lowerPoints), whichever
  // section moves it.
  const numberCount = outlineShape(outlineValue).numbers?.length ?? 0;
  const build = (surface: MathSurface) => {
    const shape = lessonPlanSectionDraftShapeJsonSchema(outlineValue, sectionIndex, false, allowedNumberIndexes, taskNumberIndexes, cardPositions, surface);
    return {
      strict: vertexCompatible(strictPlotPoints(shape, Array.from({ length: numberCount }, (_unused, index) => `n${index + 1}`))),
      plain: vertexCompatible(shape),
    };
  };
  // The two point forms only where the section's schema, as sent, stays within the provider's budget (A3 review: a plot
  // beside a figure and a solid with nine numbers went from 13,850 to 14,031 inlined bytes, five plots and a formula
  // from 13,341 to 14,046). Past it, the point is the one object it is in the first request, as before A3.
  // Living Math lite (OLL 0046; owner, 2026-12-18): `continues`, and from section 2 marks and links, only where the
  // schema stays within the budget, the point choice first (a correctness input; marks are optional): point choice
  // with them, point choice alone, them alone, plain.
  const on = build({ continues: true, marks: sectionIndex >= 2 }), off = build(NO_MATH_SURFACE);
  const widgetsEnabled = allowCreate || inheritedWidget || atCapacity;
  const budget = widgetsEnabled ? VERTEX_SCHEMA_BUDGET_BYTES : PROVIDER_SCHEMA_BUDGET_BYTES;
  const schema = [on.strict, off.strict, on.plain].find((candidate) => inlinedSchemaBytes(candidate) <= budget) ?? off.plain;
  if (widgetsEnabled) fitNativeSchema(schema);
  return offerWidget(schema, allowCreate && !atCapacity, false, sectionIndex > 1 && inheritedWidget);
}

function lessonPlanSectionDraftShapeJsonSchema(
  outlineValue: unknown,
  sectionIndex: number,
  bootstrapPermissive = false,
  suppliedNumberIndexes?: number[],
  suppliedTaskNumberIndexes?: number[],
  suppliedCardPositions?: number[],
  surface: MathSurface = NO_MATH_SURFACE,
  thinkingQuestion = false,
): LessonPlanJsonSchema {
  const outline = outlineShape(outlineValue);
  if (!Number.isInteger(sectionIndex) || sectionIndex < 1 || sectionIndex > outline.sections.length) {
    throw new LessonPlanError("LESSON_PLAN_SECTION_DRAFTS", "$section", "section is outside the outline");
  }
  const section = outline.sections[sectionIndex - 1];
  const allowedCapabilities = section.allowed_capabilities;
  if (!Array.isArray(allowedCapabilities) || allowedCapabilities.some((item) => !capabilityNames.includes(item))) {
    throw new LessonPlanError("LESSON_PLAN_CAPABILITY", `$lessonPlanOutline.sections[${sectionIndex - 1}].allowed_capabilities`, "outline has invalid capabilities");
  }
  const reusableCount = section.reusable_items?.length ?? 0;
  const numberCount = outline.numbers?.length ?? 0;
  const allowedNumberIndexes = suppliedNumberIndexes === undefined
    ? Array.from({ length: numberCount }, (_unused, index) => index + 1)
    : [...new Set(suppliedNumberIndexes)].sort((left, right) => left - right);
  if (allowedNumberIndexes.some((index) => !Number.isInteger(index) || index < 1 || index > numberCount)) {
    throw new LessonPlanError(
      "LESSON_PLAN_NUMBER_REFERENCE",
      "$allowedNumberIndexes",
      "allowed number indexes must reference outline numbers",
    );
  }
  const courseVisualCreates = bootstrapPermissive
    ? undefined
    : courseVisualCreatesSchema(outline, sectionIndex, allowedNumberIndexes);
  const reusableBoardCreates = bootstrapPermissive
    ? undefined
    : reusableBoardCreatesSchema(outline, sectionIndex);
  const actionCollections = actionCollectionSchemas(
    allowedCapabilities,
    bootstrapPermissive ? 24 : 0,
    numberCount,
    allowedNumberIndexes,
    bootstrapPermissive
      ? Array.from({ length: 16 }, (_unused, index) => index + 1)
      : (outline.course_visuals ?? [])
        .map((visual, index) => ({ visual, position: index + 1 }))
        .filter(({ visual }) => visual.create_section === sectionIndex)
        .map(({ position }) => position),
    bootstrapPermissive,
    !bootstrapPermissive,
    surface,
  );
  const cards = cardCollectionSchemas(outline, sectionIndex, bootstrapPermissive, allowedCapabilities);
  const allowedNumbers = new Set(allowedNumberIndexes);
  const taskNumberIndexes = suppliedTaskNumberIndexes === undefined
    ? allowedNumberIndexes
    : [...new Set(suppliedTaskNumberIndexes)].filter((index) => allowedNumbers.has(index)).sort((left, right) => left - right);
  const supportsNumberActivity = taskNumberIndexes.length > 0;
  // A card practice names its card (`course_visual`): in the first request any course visual, as its creates do (the
  // outline is written with it), when a tap card that builds its own practice is offered; in a later section only the
  // practice cards on the board by then (`outlinePracticeCards`).
  const cardPositions = bootstrapPermissive
    ? (allowedCapabilities.some((capability) => recipeBuildsOwnPractice(capability)) ? Array.from({ length: 16 }, (_unused, index) => index + 1) : [])
    : suppliedCardPositions ?? outlinePracticeCards(outline, sectionIndex);
  const supportsCardActivity = cardPositions.length > 0;
  const sectionVisualCapabilities = (outline.course_visuals ?? [])
    .filter((visual) => visual.use_sections.includes(sectionIndex))
    .map((visual) => visual.capability);
  const supportsScene3dActivity = [...allowedCapabilities, ...sectionVisualCapabilities].some((capability) => (
    LESSON_PLAN_CAPABILITY_REGISTRY[capability].output_kinds.includes("scene3d" as never)
  ));
  const activityProperties: Record<string, unknown> = {
    // Thinking questions close later sections. The bootstrap request that produces the first playable section offers
    // one flat question where it fits (`firstRequestContinues`), read only when the lesson has one section.
    ...(bootstrapPermissive && thinkingQuestion ? { thinking_question: string() } : {}),
    ...(bootstrapPermissive ? {} : {
      // A thinking question is asked, not graded: the model writes the question only (no reference answer).
      reflection_activities: {
        type: "array",
        maxItems: 2,
        items: object({ prompt: string() }, ["prompt"]),
      },
      answer_activities: answerActivitiesSchema(statedComponentCards(outline, sectionIndex, bootstrapPermissive)
        .map((position) => ({ position, capability: outline.course_visuals![position - 1]!.capability }))),
    }),
    ...(supportsCardActivity ? {
      card_activities: {
        type: "array",
        maxItems: 4,
        items: cardActivitySchema(cardPositions),
      },
    } : {}),
    ...(supportsNumberActivity ? {
      number_activities: {
        type: "array",
        maxItems: 16,
        items: numberActivitySchema(taskNumberIndexes),
      },
    } : {}),
    ...(supportsScene3dActivity ? {
      scene3d_activities: {
        type: "array",
        maxItems: 16,
        items: scene3dActivitySchema(outline.sections.length),
      },
    } : {}),
    ...cards.practice,
  };
  const schema = object({
    moments: {
      type: "array",
      minItems: 1,
      maxItems: 12,
      items: object({
        narration: string(),
        delivery: { enum: deliveryNames },
        ...(allowedNumberIndexes.length ? { restart_numbers: { type: "array", minItems: 1, maxItems: 16, items: { enum: allowedNumberIndexes } } } : {}),
        ...actionCollections,
        ...cards.moves,
      }, ["narration", "delivery"]),
    },
    ...(courseVisualCreates ? { course_visual_creates: courseVisualCreates } : {}),
    ...(reusableBoardCreates ? { reusable_board_creates: reusableBoardCreates } : {}),
    ...activityProperties,
  }, [
    "moments",
    ...(courseVisualCreates ? ["course_visual_creates"] : []),
    ...(reusableBoardCreates ? ["reusable_board_creates"] : []),
  ]);
  return offerLessonNumberNames(schema, allowedNumberIndexes);
}

/**
 * A recipe field that names a lesson number (`LESSON_NUMBER_NAME`) offers the section's numbers by the name its formulas
 * use: n1, n2… (the first request's section, any of the 16 an outline may plan), wherever it sits in the schema. A
 * section with no number to name has no such field, and no object that holds one: that object names a number by it (a
 * figure part's `appears` with only its `from` is always refused; review of #229). A copy is changed: the recipes' schema
 * pieces are shared by every request.
 */
function offerLessonNumberNames(built: LessonPlanJsonSchema, numberIndexes: readonly number[]): LessonPlanJsonSchema {
  const schema = structuredClone(built);
  const names = numberIndexes.map((index) => `n${index}`);
  const marked = (value: unknown): boolean => Boolean(value && typeof value === "object" && (value as Record<string, unknown>)[LESSON_NUMBER_NAME_MARK] === true);
  const holdsMarked = (value: unknown): boolean => {
    const record = value && typeof value === "object" ? value as Record<string, unknown> : undefined;
    const properties = record?.properties;
    // A list of such objects too (the figure's `lesson_numbers`): an entry is its number, so no number, no list.
    return Boolean(properties && typeof properties === "object" && Object.values(properties).some(marked))
      || (record?.type === "array" && holdsMarked(record.items));
  };
  const visit = (candidate: unknown): void => {
    if (Array.isArray(candidate)) {
      candidate.forEach((item, index) => { if (marked(item)) candidate[index] = offered(); else visit(item); });
      return;
    }
    if (!candidate || typeof candidate !== "object") return;
    const record = candidate as Record<string, unknown>;
    const properties = record.properties as Record<string, unknown> | undefined;
    if (names.length === 0 && properties && typeof properties === "object") {
      for (const [key, value] of Object.entries(properties)) {
        if (!marked(value) && !holdsMarked(value)) continue;
        delete properties[key];
        if (Array.isArray(record.required)) record.required = record.required.filter((name) => name !== key);
      }
    }
    // A marked field is replaced where it sits: a property (visiting the properties map), an array's items, a list.
    for (const [key, child] of Object.entries(record)) {
      if (marked(child)) record[key] = offered();
      else visit(child);
    }
  };
  // Where a section has no number to name, a mark left outside an object's properties cannot be offered or left out.
  const offered = () => {
    if (names.length === 0) throw new LessonPlanError("LESSON_PLAN_CAPABILITY_PARAMETER", "schema", "a lesson-number name outside an object's properties needs a number to offer");
    return { enum: names };
  };
  visit(schema);
  return schema;
}

export function coerceLessonPlanSectionModelNumbers(
  value: unknown,
  outlineValue: unknown,
  sectionIndex: number,
  allowedNumberIndexes?: number[],
  /** With it, a decimal outside the range leaves out that number or its entry, recorded here, instead of failing. */
  drops?: ModelNumberDrop[],
): unknown {
  return coerceModelNumbers(
    value,
    lessonPlanSectionDraftShapeJsonSchema(outlineValue, sectionIndex, false, allowedNumberIndexes),
    "$lessonPlanModelSection",
    drops,
  );
}

/** Read against the schema the first request sent: `offered` as it was offered there. */
export function coerceLessonPlanBootstrapSectionModelNumbers(
  value: unknown,
  drops?: ModelNumberDrop[],
  offered: readonly LessonPlanCapability[] = defaultOffer,
): unknown {
  const coerced = coerceModelNumbers(
    value,
    lessonPlanSectionDraftShapeJsonSchema(bootstrapPermissiveOutline(offered), 1, true),
    "$lessonPlanModelSection",
    drops,
  );
  if (!routeBParametersKeyed(offered)) return coerced;
  // Each component's parameters, read as Coach reads them (`content.capability` and `content.parameters`, from the
  // component's name), against that component's own schema.
  const isEntry = (entry: unknown): entry is Record<string, unknown> => !!entry && typeof entry === "object" && !Array.isArray(entry);
  const moments = isEntry(coerced) && Array.isArray(coerced.moments) ? coerced.moments : [];
  moments.forEach((moment, momentIndex) => {
    if (!isEntry(moment) || !Array.isArray(moment.visual_creates)) return;
    moment.visual_creates.forEach((create, createIndex) => {
      const content = isEntry(create) && isEntry(create.content) ? create.content : undefined;
      if (!content || !isRouteBCapability(content.capability) || !offered.includes(content.capability) || !isEntry(content.parameters)) return;
      content.parameters = coerceModelNumbers(
        content.parameters,
        visualParametersSchema([content.capability]),
        `$lessonPlanModelSection.moments[${momentIndex}].visual_creates[${createIndex}].content.parameters`,
        drops,
      );
    });
  });
  return coerced;
}
