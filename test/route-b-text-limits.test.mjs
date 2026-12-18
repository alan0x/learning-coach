// OLL's text lengths stated (owner, 2026-12-11): every route B text input with a length in its OLL signature carries it
// as maxLength in its provider schema and as "text of at most N characters" in its guide, so a longer label is not
// written and then refused by name. The typed answer's schema field says what it reads.
import assert from "node:assert/strict";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS } from "octos-lesson-language";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);

/** Every model-written text input of a component, as [path, field definition, schema]. */
function textInputs(component) {
  const schema = api.routeBSchemaProperties(component);
  return definitionOf(component).signature.filter((parameter) => !parameter.program).flatMap((parameter) => parameter.type === "rows"
    ? parameter.rows.fields.filter((field) => field.type === "text" && !field.program).map((field) => [`${parameter.name}[].${field.name}`, field, schema[parameter.name].items.properties[field.name]])
    : parameter.type === "text" ? [[parameter.name, parameter, schema[parameter.name]]] : []);
}

test("every route B text input with an OLL length states it in its schema and its guide", () => {
  let stated = 0;
  for (const component of api.ROUTE_B_COMPONENTS) {
    const guide = api.routeBGuidance(component);
    for (const [path, field, schema] of textInputs(component)) {
      const length = field.allowed?.max_length;
      assert.ok(length, `${component} ${path} has a length in OLL`);
      // A text the schema requires though OLL keeps it optional (area_model's stated factors) is required non-empty too.
      const nonEmpty = component === "math/area_model@1" && ["first_whole", "second_whole"].includes(path);
      assert.deepEqual(schema, { type: "string", maxLength: length, ...(nonEmpty ? { minLength: 1 } : {}) }, `${component} ${path}`);
      assert.ok(guide.includes(`${field.meaning} [text of at most ${length} characters`), `${component} ${path}: guide`);
      stated += 1;
    }
  }
  // The free list (handoff text-limits-2026-12-11/LIST.md) counted 45 such inputs in 22 components; Phase 2B-6b's
  // measuring tools add 6 (the ruler's label, second_label and title, the scale's title, the protractor's name and title).
  // The balance's compare_named adds 2 (left_thing, right_thing; OLL decision 0042 §20).
  // Probability and sets add 12 (OLL decision 0043): chance's outcome label and title; sample_space's three stages'
  // labels and title; venn's set label, item label and title; two_way's row label, column label and title.
  // The area model's stated factors add 2 (first_whole, second_whole; OLL decision 0045 §2).
  assert.equal(stated, 75);
});

test("a component's other parameters keep their schema: no length on a number, choice or written number", () => {
  for (const component of api.ROUTE_B_COMPONENTS) {
    const text = JSON.stringify(api.routeBSchemaProperties(component));
    const lengths = (text.match(/"maxLength"/gu) ?? []).length;
    assert.equal(lengths, textInputs(component).length, component);
  }
});

test("the typed answer's schema field says it reads one number, and a time or words are not one", () => {
  const schema = JSON.stringify(api.buildLessonPlanPracticeJsonSchema(1));
  const field = schema.match(/"answer":(\{[^}]*\})/u)?.[1];
  assert.ok(field, "the practice schema has a typed answer");
  const answer = JSON.parse(field);
  assert.equal(answer.type, "string");
  assert.match(answer.description, /一个数/u);
  assert.match(answer.description, /时间（如 7:25）/u);
  // The check itself is unchanged: a time is refused by name, as before.
  assert.throws(() => api.validateNumericAnswerActivity({ answer: "7:25", check: "7+25/60" }, "$a"), /answer must be a whole number, decimal, fraction or mixed number/u);
});
