// OpenAI's strict mode makes every optional property required and nullable, so the model writes null for each one it
// leaves out; `withoutAddedNulls` takes those nulls back before Coach reads the reply. Inside an `anyOf` it must take
// them back against the branch the value was written to, not the first object branch: a practice task's target and
// its held-back answer (`ask`), a component's question variants, a set's parameter kinds.
//
// For every schema below, values are written to each branch in turn (an independent oracle: the writer knows the
// branch), with each optional property left out or present; the same value is then written as strict mode lets the
// model write it, every left-out optional property as null. Taking the added nulls back must give the value again.
import assert from "node:assert/strict";
import test from "node:test";
import { openAiStrictSchema, standardJsonSchema, withoutAddedNulls } from "../main";

process.env.LEARNING_COACH_ROUTE_B = "1";
const api = await import(new URL("../lesson-plan.js", import.meta.url));

function admitsNull(node) {
  if (!node || typeof node !== "object") return false;
  if (node.type === "null" || (Array.isArray(node.type) && node.type.includes("null"))) return true;
  if (Array.isArray(node.enum) && node.enum.includes(null)) return true;
  return Array.isArray(node.anyOf) && node.anyOf.some(admitsNull);
}

/** A deterministic choice: branch, enum value, whether an optional property is written. */
function chooser(seed) {
  let state = seed * 2654435761 % 4294967296;
  return (n) => { state = (state * 1664525 + 1013904223) % 4294967296; return Math.floor((state / 4294967296) * n); };
}

/** `{ value, strict }`: a value of this (standard) schema, and the same value as strict mode writes it. */
function write(schema, defs, choose, depth = 0) {
  assert.ok(depth < 60, "schema too deep to write");
  const node = typeof schema?.$ref === "string" ? defs[schema.$ref.replace(/^#\/\$defs\//u, "")] : schema;
  if (Array.isArray(node.anyOf)) {
    const branches = node.anyOf.filter((branch) => branch.type !== "null");
    return write(branches[choose(branches.length)], defs, choose, depth + 1);
  }
  if (Array.isArray(node.enum)) { const value = node.enum[choose(node.enum.length)]; return { value, strict: value }; }
  if ("const" in node) return { value: node.const, strict: node.const };
  const type = Array.isArray(node.type) ? node.type.find((each) => each !== "null") : node.type ?? (node.properties ? "object" : node.items ? "array" : "string");
  if (type === "object") {
    const value = {}, strict = {};
    const required = new Set(node.required ?? []);
    for (const [name, child] of Object.entries(node.properties ?? {})) {
      if (required.has(name) || choose(2) === 0) {
        const written = write(child, defs, choose, depth + 1);
        value[name] = written.value; strict[name] = written.strict;
      } else {
        strict[name] = null;
        // A null the schema itself allows is the model's to write; it stays.
        if (admitsNull(typeof child?.$ref === "string" ? defs[child.$ref.replace(/^#\/\$defs\//u, "")] : child)) value[name] = null;
      }
    }
    return { value, strict };
  }
  if (type === "array") {
    const written = Array.from({ length: Math.max(1, node.minItems ?? 1) }, () => write(node.items ?? {}, defs, choose, depth + 1));
    return { value: written.map((each) => each.value), strict: written.map((each) => each.strict) };
  }
  if (type === "integer" || type === "number") { const value = node.minimum ?? 0; return { value, strict: value }; }
  if (type === "boolean") return { value: true, strict: true };
  const value = "s".repeat(Math.min(3, node.maxLength ?? 3));
  return { value, strict: value };
}

const legacy = api.OFFERED_RECIPES.filter((component) => !api.ROUTE_B_RETIRES.includes(component));
const schemas = [];
for (const component of [...legacy, ...api.ROUTE_B_OFFERED]) {
  for (const camera of [false, true]) {
    schemas.push([`first request, ${component}${camera ? ", camera" : ""}`, api.lessonPlanFirstRequestSchema({
      learner_request: "Teach this", request_parts: ["Teach this"], input_modality: camera ? "camera" : "text", offered_recipes: [component], ...(camera ? { camera_input: true } : {}),
    })]);
  }
}
for (const capability of api.ROUTE_B_OFFERED) {
  schemas.push([`visual parameters, ${capability}`, api.buildLessonPlanVisualParametersJsonSchema(capability)]);
  schemas.push([`practice, ${capability}`, api.buildLessonPlanPracticeJsonSchema([1], true, {}, false, [capability])]);
}
// Track C's mixed practice: a plain card beside each pilot, and both pilots together.
schemas.push(["practice, ten_frame beside bar_chart", api.buildLessonPlanPracticeJsonSchema([1, 2], true, {}, false, ["math/ten_frame@1", "shared/bar_chart@1"])]);
schemas.push(["practice, fraction_parts beside ten_frame", api.buildLessonPlanPracticeJsonSchema([1, 2], true, {}, false, ["math/fraction_parts@1", "math/ten_frame@1"])]);

test("strict mode's added nulls are taken back against the branch each value was written to, in every lesson schema", () => {
  const failures = [];
  let values = 0;
  for (const [name, schema] of schemas) {
    const standard = standardJsonSchema(schema);
    const defs = standard.$defs ?? {};
    for (let seed = 1; seed <= 24; seed += 1) {
      const { value, strict } = write(standard, defs, chooser(seed));
      values += 1;
      const back = withoutAddedNulls(strict, standard);
      if (JSON.stringify(back) !== JSON.stringify(value)) failures.push(`${name} (seed ${seed})`);
    }
    // The strict schema the request carries is what the writer's strict value conforms to: every property required.
    assert.ok(openAiStrictSchema(standard));
  }
  assert.ok(values > 2_000, `${values} values`);
  assert.deepEqual(failures.slice(0, 10), [], `${failures.length} of ${values} values keep an added null or lose a value`);
});

test("Track C practice: a held-back answer's and a target's added nulls are taken back, each in its own branch", () => {
  const schema = standardJsonSchema(api.buildLessonPlanPracticeJsonSchema([1, 2], true, {}, false, ["math/ten_frame@1", "shared/bar_chart@1"]));
  const branches = schema.properties.component_activities.items.anyOf.map((branch) => branch.anyOf?.[0] ?? branch);
  const ask = branches.find((branch) => branch.properties.ask);
  const askName = ask.properties.ask.enum[0];
  const reply = { answer_activities: [], component_activities: [
    { course_visual: 1, ask: askName, opens_with: [{ parameter: "first", number: { mantissa: 7, scale: 0 } }], goal: "Find how many more make ten", success_message: null },
    { course_visual: 2, parameter: "rows.r1.value", number: { mantissa: 4, scale: 0 }, on: null, choice: null, goal: "Make the bar 4", success_message: null },
  ] };
  const back = withoutAddedNulls(reply, schema);
  assert.deepEqual(back.component_activities[0], { course_visual: 1, ask: askName, opens_with: [{ parameter: "first", number: { mantissa: 7, scale: 0 } }], goal: "Find how many more make ten" });
  assert.deepEqual(back.component_activities[1], { course_visual: 2, parameter: "rows.r1.value", number: { mantissa: 4, scale: 0 }, goal: "Make the bar 4" });
});

test("a value no branch admits, or one two branches would read differently, is left as the model wrote it", () => {
  const schema = { type: "object", properties: { item: { anyOf: [
    { type: "object", additionalProperties: false, required: ["kind"], properties: { kind: { enum: ["a"] }, note: { type: "string" } } },
    { type: "object", additionalProperties: false, required: ["kind"], properties: { kind: { enum: ["a"] }, size: { type: "number" }, note: { type: "string", nullable: true } } },
  ] } } };
  const standard = standardJsonSchema(schema);
  // Both branches admit it; the first would drop the null note, the second keeps it (its note may be null).
  assert.deepEqual(withoutAddedNulls({ item: { kind: "a", note: null } }, standard), { item: { kind: "a", note: null } });
  // No branch admits kind "b".
  assert.deepEqual(withoutAddedNulls({ item: { kind: "b", note: null } }, standard), { item: { kind: "b", note: null } });
  // Only the second admits size; its null-allowed note stays, nothing else was added.
  assert.deepEqual(withoutAddedNulls({ item: { kind: "a", size: 2, note: null } }, standard), { item: { kind: "a", size: 2, note: null } });
});
