import { withJsonPropertyOrdering } from "./json-stream.js";

export type LessonPlanJsonSchema = Record<string, unknown>;

/**
 * Gemini's structured-output budget (gemini-3.6-flash through the Gemini API, probed 2026-11-28 through Coach's own
 * provider code): a response schema past it is refused with HTTP 400 "The specified schema produces a constraint that
 * has too many states for serving". What counts is the schema's text with every `$ref` written out where it is used
 * (`inlinedSchemaBytes`): on the admission bootstrap, last accepted 14,249 B, first rejected 14,333 B. Neither the raw
 * size nor the property count separates them: a schema with its place enum moved into `$defs` and used more often was
 * refused below an accepted raw size, and one with the same 145 properties and shorter names was accepted. The budget
 * keeps a margin below the last accepted size. The first request, which carries every offered recipe, is kept within
 * it (`withinProviderBudget`); the guard in test/provider-schema-budget.test.mjs checks the first request and the
 * outline under every combination of the trial recipes, and a later section drawing one picture of each recipe. The
 * longer-term fix is to send each request only the components it can use (owner, 2026-11-24).
 */
export const PROVIDER_SCHEMA_BUDGET_BYTES = 14_000;
// A schema padded to 14,015 B was accepted (2026-11-28), so the budget itself is within what the provider takes.

// Widget-enabled requests keep this limit even when the optional fields do not fit.
export const VERTEX_SCHEMA_BUDGET_BYTES = 13_827;

/** A schema's size as the provider counts it: minified JSON with every `$ref` written out where it is used. */
export function inlinedSchemaBytes(schema: LessonPlanJsonSchema): number {
  const definitions = (schema.$defs && typeof schema.$defs === "object" ? schema.$defs : {}) as Record<string, unknown>;
  const expand = (value: unknown, depth: number): unknown => {
    if (Array.isArray(value)) return value.map((item) => expand(item, depth));
    if (!value || typeof value !== "object") return value;
    const record = value as Record<string, unknown>;
    if (typeof record.$ref === "string" && depth < 32) return expand(definitions[record.$ref.split("/").at(-1)!], depth + 1);
    return Object.fromEntries(Object.entries(record).filter(([key]) => key !== "$defs").map(([key, child]) => [key, expand(child, depth)]));
  };
  return Buffer.byteLength(JSON.stringify(expand(schema, 0)));
}

// Reserve streaming order before spending space on optional bootstrap fields.
export function withBootstrapOrdering(schema: LessonPlanJsonSchema): LessonPlanJsonSchema {
  const properties = schema.properties as Record<string, LessonPlanJsonSchema> | undefined;
  if (!properties) return schema;
  const course = properties.course;
  const compact: LessonPlanJsonSchema = { ...schema, propertyOrdering: Object.keys(properties) };
  if (course?.properties) {
    compact.properties = { ...properties, course: { ...course, propertyOrdering: Object.keys(course.properties as LessonPlanJsonSchema) } };
  }
  return compact;
}

// Only the envelope and course order are necessary for recovering a partial stream.
// If the native schema alone is large, drop nested ordering before sacrificing either.
// Keep the course order (outline before first_section) in preference to the envelope.
export function vertexBootstrapSchema(schema: LessonPlanJsonSchema, budget = PROVIDER_SCHEMA_BUDGET_BYTES): LessonPlanJsonSchema {
  const ordered = withJsonPropertyOrdering(schema) as LessonPlanJsonSchema;
  if (inlinedSchemaBytes(ordered) <= budget) return ordered;
  // Widget builders compact the native fields before the transport adds order.
  // Reject a missed fallback before sending an oversized request.
  if (budget < PROVIDER_SCHEMA_BUDGET_BYTES && inlinedSchemaBytes(schema) > budget) {
    throw new RangeError(`Bootstrap schema exceeds the ${budget}-byte Vertex budget before ordering`);
  }
  const compact = withBootstrapOrdering(schema);
  if (inlinedSchemaBytes(compact) <= budget) return compact;
  if (compact.properties !== schema.properties) {
    const courseOnly = { ...schema, properties: compact.properties };
    if (inlinedSchemaBytes(courseOnly) <= budget) return courseOnly;
  }
  return schema;
}
