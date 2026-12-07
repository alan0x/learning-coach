// Route B (OLL decision 0032; Phase 1 trial, default-on since Phase 2A, owner 2026-12-06): the model writes component
// calls and sets, Coach checks them against each component's signature (OLL's own, the one source) and passes them to
// OLL unchanged. A lesson whose Jev top scorer is a route B component uses this protocol; LEARNING_COACH_ROUTE_B=0 offers
// none of it, and every request is as before.
import { FIRST_PARTY_COMPONENTS, componentSignature, parameterLimits, type ComponentCardState, type ComponentDefinition, type ComponentParameter } from "octos-lesson-language";

/** The route B components the trial offers, by OLL id and major version. */
export const ROUTE_B_COMPONENTS = ["shared/bar_chart@1", "math/number_line_solution@1"] as const;
export type RouteBComponent = typeof ROUTE_B_COMPONENTS[number];

/**
 * Jev's line for each component (the id Jev scores) and the feature the outline names it by: one per component, its
 * own short name, so the outline tells offered components apart (owner's question 10; decision 0032 §Coach).
 */
export const ROUTE_B_NAMES: Readonly<Record<RouteBComponent, string>> = {
  "shared/bar_chart@1": "bar_chart",
  "math/number_line_solution@1": "number_line_solution",
};

/**
 * What the component is for, in the request's language (Coach's own text, counted against the pilot): when it fits,
 * never which control the learner uses. The parameters' meanings come from OLL's signature (`routeBGuidance`).
 */
const GUIDES: Readonly<Record<RouteBComponent, string>> = {
  "shared/bar_chart@1": "条形图：课给出各类别和它们的值，每类一根条；可以先画出前几根再画出其余，可以显示每根条的数、平均数和中位数；课中可以改变一根条的值、画出的条数，或显示哪些标记。",
  "math/number_line_solution@1": "数轴上的不等式解集：relation 是解集的形式，a、b 是它边界上的数；只有一个边界的形式只用 a。课中可以改变形式和边界。",
};

/**
 * Route B is on unless LEARNING_COACH_ROUTE_B=0, the kill switch (Phase 2A, owner 2026-12-06). Read once, at load, as
 * the trial recipes are.
 */
export function routeBEnabled(value: string | undefined): boolean {
  return value?.trim() !== "0";
}

export function isRouteBCapability(capability: unknown): capability is RouteBComponent {
  return typeof capability === "string" && (ROUTE_B_COMPONENTS as readonly string[]).includes(capability);
}

export function routeBDefinition(capability: RouteBComponent): ComponentDefinition {
  const found = FIRST_PARTY_COMPONENTS.find((definition) => `${definition.id}@${definition.major}` === capability);
  if (!found) throw new Error(`OLL has no component ${capability}`);
  return found;
}

/** The component a Jev line names, when it is a route B component's. */
export function routeBComponentOfJevLine(line: string): RouteBComponent | undefined {
  return ROUTE_B_COMPONENTS.find((component) => ROUTE_B_NAMES[component] === line);
}

function parameterText(parameter: ComponentParameter): string {
  const allowed = parameter.allowed ?? {};
  const facts = [
    parameter.type === "choice" ? `one of ${(allowed.choices ?? []).join(", ")}` : parameter.type === "rows" ? "a list" : parameter.type === "integer" ? "a whole number" : parameter.type === "boolean" ? "true or false" : parameter.type,
    parameter.required ? "required" : "optional",
    parameter.access === "adjustable" ? "the lesson can change it" : "",
  ].filter(Boolean).join(", ");
  const fields = parameter.rows ? `; each: ${parameter.rows.fields.map((field) => `${field.name} (${parameterText(field)})`).join("; ")}` : "";
  return `${parameter.meaning} [${facts}]${fields}`;
}

/** The component's guide, then each parameter with its meaning, from OLL's signature (question 10: option 16(a)). */
export function routeBGuidance(capability: RouteBComponent): string {
  const signature = componentSignature(routeBDefinition(capability)) as { meaning: string; parameters: ComponentParameter[] };
  const parameters = signature.parameters.map((parameter) => `${parameter.name}: ${parameterText(parameter)}`).join(" | ");
  return `${GUIDES[capability]} Parameters: ${parameters}`;
}

/** A parameter's provider schema, from its signature: types only; ranges and lengths are OLL's to check. */
function parameterSchema(parameter: ComponentParameter): Record<string, unknown> {
  switch (parameter.type) {
    case "number": return { type: "number" };
    case "integer": return { type: "integer" };
    case "boolean": return { type: "boolean" };
    case "choice": return { enum: [...(parameter.allowed?.choices ?? [])] };
    case "text": return { type: "string" };
    case "rows": {
      // A row's name is OLL's to give by place (r1, r2 …): the model writes the fields only.
      const fields = parameter.rows?.fields ?? [];
      return {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: Object.fromEntries(fields.map((field) => [field.name, parameterSchema(field)])),
          required: fields.filter((field) => field.required).map((field) => field.name),
        },
      };
    }
  }
}

/** The provider-schema properties of each route B component's arguments. */
export function routeBSchemaProperties(capability: RouteBComponent): Record<string, Record<string, unknown>> {
  return Object.fromEntries(routeBDefinition(capability).signature.map((parameter) => [parameter.name, parameterSchema(parameter)]));
}

/** A route B component as a Coach registry entry: no lesson numbers, no features but its name, no hooks. */
export function routeBRecipe(capability: RouteBComponent) {
  const signature = routeBDefinition(capability).signature;
  const names = signature.map((parameter) => parameter.name);
  return {
    parts: [] as readonly string[],
    number_inputs: [] as readonly string[],
    number_input_policies: [] as readonly never[],
    parameter_names: names,
    model_parameter_names: names,
    required_model_schema_parameters: signature.filter((parameter) => parameter.required).map((parameter) => parameter.name),
    // Every argument is the picture's content: two calls with different rows are two charts.
    semantic_parameters: names,
    output_kinds: ["component"] as readonly string[],
    student_controls: [] as readonly string[],
    required_features: [ROUTE_B_NAMES[capability]] as readonly string[],
    model_guidance: routeBGuidance(capability),
    route_b: true as const,
  };
}

/** The plugin that ships each component (a compiled lesson records its version). */
export function routeBPlugin(capability: RouteBComponent): string {
  return routeBDefinition(capability).plugin.id;
}

/** The model's collection of sets in a moment, and the field each parameter type's value is written in. */
export const ROUTE_B_SETS = "sets";
/** A section's practice targets on its component cards (Phase 2A; OLL decision 0032 amendment 3). */
export const ROUTE_B_PRACTICE = "component_activities";
export const ROUTE_B_VALUE_FIELDS = { number: "number", integer: "number", boolean: "on", choice: "choice" } as const;

/**
 * The type of the parameter a set names (`shown`, `rows.r2.value`), from the signature: only what decides which value
 * field the set is read from. Whether the card has that row and can take the value is OLL's check, at compile.
 */
export function routeBParameterType(capability: RouteBComponent, address: string): keyof typeof ROUTE_B_VALUE_FIELDS | undefined {
  const [name, row, field, ...rest] = address.split(".");
  const parameter = routeBDefinition(capability).signature.find((each) => each.name === name);
  if (!parameter) return undefined;
  const target = parameter.type === "rows"
    ? (row && field && !rest.length ? parameter.rows?.fields.find((each) => each.name === field) : undefined)
    : (row === undefined ? parameter : undefined);
  return target && target.type in ROUTE_B_VALUE_FIELDS ? target.type as keyof typeof ROUTE_B_VALUE_FIELDS : undefined;
}

/**
 * Jev's scores with each route B component's line read as the component's score (the trial's offer rule): a legacy
 * line keeps its id, which the trial does not offer, so it picks nothing.
 */
export function routeBScores<Score>(scores: Readonly<Record<string, Score>>): Record<string, Score> {
  return Object.fromEntries(Object.entries(scores).map(([id, score]) => [routeBComponentOfJevLine(id) ?? id, score]));
}

/**
 * What the learner can set each adjustable parameter of a card to now (OLL's own limits, the one source; Phase 2A): a
 * number's span and step, an integer's span, a choice's options. A switch is left out (on or off); a parameter the
 * learner cannot change now is absent. A later section is told it beside the card's parameters now.
 */
export function routeBLearnerRange(capability: RouteBComponent, card: ComponentCardState): Record<string, unknown> {
  const definition = routeBDefinition(capability);
  const paths: string[] = [];
  for (const parameter of definition.signature) {
    if (parameter.type === "rows") {
      const rows = Array.isArray(card.args[parameter.name]) ? card.args[parameter.name] as Array<{ name?: string }> : [];
      for (const row of rows) for (const field of parameter.rows?.fields ?? []) {
        if (field.access === "adjustable" && row.name) paths.push(`${parameter.name}.${row.name}.${field.name}`);
      }
    } else if (parameter.access === "adjustable") paths.push(parameter.name);
  }
  const range: Record<string, unknown> = {};
  for (const path of paths) {
    let limits;
    try { limits = parameterLimits(definition, card, path); } catch { continue; }
    if (!limits || limits.type === "boolean") continue;
    range[path] = limits.type === "number" ? { from: limits.min, to: limits.max, step: limits.step }
      : limits.type === "integer" ? { from: limits.min, to: limits.max, step: 1 } : { choices: [...limits.choices] };
  }
  return range;
}
