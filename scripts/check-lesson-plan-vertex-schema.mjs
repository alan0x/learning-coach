import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";
import assert from "node:assert/strict";
import Ajv from "ajv";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// The default contract is offline, even on a machine with provider credentials.
// The historical provider experiments below require an explicit --live.
const live = process.argv.includes("--live");
if (live && !process.env.VERTEX_SA_JSON) throw new Error("VERTEX_SA_JSON is required for the live probe");

const entry = `
  export * from "./src/lesson-plan-schema.ts";
  export { vertexBootstrapSchema } from "./src/provider-schema-budget.ts";
  ${live ? 'export { createVertexClient, probeVertexSchema } from "./src/main.ts";' : ""}
`;
const bundle = await build({
  stdin: { contents: entry, resolveDir: root, sourcefile: "lesson-plan-schema-contract-entry.ts" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  write: false,
  logLevel: "silent",
});
const api = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`
);

function clone(value) {
  return structuredClone(value);
}

function removeKeywords(value, keys) {
  if (!value || typeof value !== "object") return;
  for (const key of keys) delete value[key];
  for (const child of Object.values(value)) removeKeywords(child, keys);
}

function addEnumTypes(value) {
  if (!value || typeof value !== "object") return;
  if (!value.type && Array.isArray(value.enum) && value.enum.length > 0) {
    if (value.enum.every((item) => typeof item === "string")) value.type = "string";
    if (value.enum.every((item) => typeof item === "number")) value.type = "number";
  }
  for (const child of Object.values(value)) addEnumTypes(child);
}

const current = api.buildLessonPlanOutlineJsonSchema(3);
const admissionOutline = api.buildLessonPlanAdmissionOutlineJsonSchema(3);
const bootstrap = api.buildLessonPlanBootstrapJsonSchema(3);
const admissionBootstrap = api.buildLessonPlanAdmissionBootstrapJsonSchema(3);
const cameraAdmissionBootstrap = api.buildCameraLessonPlanAdmissionBootstrapJsonSchema(3);
const noNumericBounds = clone(current);
removeKeywords(noNumericBounds, new Set(["minimum", "maximum"]));
const noArrayBounds = clone(current);
removeKeywords(noArrayBounds, new Set(["minItems", "maxItems"]));
const noBounds = clone(current);
removeKeywords(noBounds, new Set(["minimum", "maximum", "minItems", "maxItems"]));
const typedEnums = clone(current);
addEnumTypes(typedEnums);
const lean = clone(current);
delete lean.properties.teaching_strategies;
delete lean.properties.numbers;
delete lean.properties.sections.items.properties.reusable_items;
if (lean.properties.close.properties.focus) {
  delete lean.properties.close.properties.focus.items.properties.part;
}
const core = {
  type: "object",
  additionalProperties: false,
  required: ["version", "title", "goals", "request_coverage", "sections", "close"],
  properties: {
    version: { type: "string", enum: ["0.1"] },
    title: { type: "string" },
    goals: { type: "array", items: { type: "string" } },
    request_coverage: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["request_part", "treatment", "sections"],
        properties: {
          request_part: { type: "integer" },
          treatment: { type: "string", enum: ["teach", "unsupported"] },
          sections: { type: "array", items: { type: "integer" } },
          reason: { type: "string" },
        },
      },
    },
    sections: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["purpose", "allowed_capabilities"],
        properties: {
          purpose: { type: "string" },
          allowed_capabilities: { type: "array", items: { type: "string" } },
        },
      },
    },
    close: {
      type: "object",
      additionalProperties: false,
      required: ["summary"],
      properties: { summary: { type: "string" } },
    },
  },
};

const decimalShape = {
  type: "object",
  additionalProperties: false,
  required: ["mantissa", "scale"],
  properties: {
    mantissa: { type: "integer", minimum: -1_000_000_000_000, maximum: 1_000_000_000_000 },
    scale: { enum: [0, 1, 2, 3, 4, 5, 6] },
  },
};
const decimalInline = {
  type: "object",
  additionalProperties: false,
  required: ["value"],
  properties: { value: decimalShape },
};
const decimalRef = {
  type: "object",
  additionalProperties: false,
  required: ["value"],
  properties: { value: { $ref: "#/$defs/modelDecimal" } },
  $defs: { modelDecimal: decimalShape },
};

const unitCircleSectionOutline = {
  numbers: [{ initial: 0, min: 0, max: 6.283, label: "旋转角度" }],
  course_visuals: [{
    capability: "unit_circle_projection",
    create_section: 1,
    use_sections: [1],
    relation: "primary",
    reusable_item: 1,
  }],
  sections: [{
    purpose: "用单位圆和正弦图解释旋转与周期波动",
    allowed_capabilities: ["unit_circle_projection"],
    reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "unit_circle_projection" }],
  }],
};
const unitCircleSection = api.buildLessonPlanSectionDraftJsonSchema(unitCircleSectionOutline, 1);
// The 3D section: solid_3d since cube_with_section was retired (2026-11-18). It takes no outline numbers.
const cubeSection = api.buildLessonPlanSectionDraftJsonSchema({
  course_visuals: [{
    capability: "solid_3d",
    create_section: 1,
    use_sections: [1],
    relation: "primary",
    reusable_item: 1,
  }],
  sections: [{
    purpose: "用可旋转的长方体观察顶点、棱、面和水平截面",
    allowed_capabilities: ["solid_3d"],
    reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "solid_3d" }],
  }],
}, 1);
const reusableBoardSection = api.buildLessonPlanSectionDraftJsonSchema({
  numbers: [{ initial: 0, min: 0, max: 1, label: "重排进度" }],
  course_visuals: [{
    capability: "geometric_rearrangement",
    create_section: 2,
    use_sections: [2, 3],
    relation: "primary",
    reusable_item: 3,
  }],
  sections: [
    { purpose: "提出问题", allowed_capabilities: [], reusable_items: [] },
    {
      purpose: "用几何重排说明面积关系",
      allowed_capabilities: ["geometric_rearrangement"],
      reusable_items: [
        { kind: "board_item", board_kind: "math" },
        { kind: "board_item", board_kind: "note" },
        { kind: "board_item", board_kind: "visual", capability: "geometric_rearrangement" },
      ],
    },
    { purpose: "总结", allowed_capabilities: [], reusable_items: [] },
  ],
}, 2);
function checkOffline(name, schema, budget = api.VERTEX_SCHEMA_BUDGET_BYTES) {
  const keywords = new Set(["properties", "propertyOrdering", "required", "additionalProperties", "type", "items", "enum",
    "anyOf", "description", "minimum", "maximum", "nullable", "$defs", "$ref"]);
  const visit = (node, depth) => {
    assert.ok(depth <= 15, `${name}: excessive nesting or recursive reference`);
    for (const key of Object.keys(node)) {
      // Some recipe text fields carry their declared length into Vertex.
      if (key === "maxLength" && node.type === "string") assert.ok(Number.isInteger(node.maxLength) && node.maxLength > 0, name);
      else assert.ok(keywords.has(key), `${name}: unexpected keyword ${key}`);
    }
    if (node.$ref) {
      assert.match(node.$ref, /^#\/\$defs\/[^/]+$/u);
      return visit(schema.$defs[node.$ref.split("/").at(-1)], depth + 1);
    }
    if (node.type === "object") {
      if (node.propertyOrdering) assert.deepEqual(node.propertyOrdering, Object.keys(node.properties), name);
      if (node.additionalProperties !== undefined) assert.equal(node.additionalProperties, false, name);
      for (const key of node.required ?? []) assert.ok(Object.hasOwn(node.properties, key), `${name}: unknown required field ${key}`);
      for (const field of Object.values(node.properties)) visit(field, depth + 1);
    }
    if (node.type === "array") visit(node.items, depth + 1);
    for (const branch of node.anyOf ?? []) visit(branch, depth + 1);
  };
  visit(schema, 1);
  new Ajv({ strict: false }).compile(schema);
  const bytes = api.inlinedSchemaBytes(schema);
  assert.ok(bytes <= budget, `${name}: ${bytes} inlined bytes`);
  console.log(`OK ${name} (${bytes} inlined bytes)`);
}

if (!live) {
  const picked = ["unit_circle_projection"];
  const widgetStream = schema => api.vertexBootstrapSchema(schema, api.VERTEX_SCHEMA_BUDGET_BYTES);
  const cases = [
    ["outline", api.buildLessonPlanOutlineJsonSchema(3, [], picked)],
    ["admission-outline", api.buildLessonPlanAdmissionOutlineJsonSchema(3, [], picked)],
    ["unit-circle-section", unitCircleSection], ["solid-section", cubeSection],
    ["reusable-board-section", reusableBoardSection],
  ];
  for (const widgets of [false, true]) {
    const suffix = widgets ? "-widget" : "";
    const budget = widgets ? api.VERTEX_SCHEMA_BUDGET_BYTES : api.PROVIDER_SCHEMA_BUDGET_BYTES;
    for (const [name, schema] of [
      ["bootstrap", api.buildLessonPlanBootstrapJsonSchema(3, [], widgets)],
      ["admission", api.buildLessonPlanAdmissionBootstrapJsonSchema(3, picked, widgets)],
      ["camera", api.buildCameraLessonPlanAdmissionBootstrapJsonSchema(3, picked, widgets)],
      ["section", api.buildLessonPlanSectionDraftJsonSchema(unitCircleSectionOutline, 1, undefined, undefined, undefined, widgets)],
    ]) {
      assert.equal(JSON.stringify(schema).includes('"sandbox_widget":'), widgets, name);
      cases.push([name + suffix, name === "section" ? schema : api.vertexBootstrapSchema(schema, budget), budget]);
    }
  }
  const figure = api.buildCameraLessonPlanAdmissionBootstrapJsonSchema(1, ["figure"], true);
  assert.equal(api.widgetOffered(figure), false);
  cases.push(["camera-figure-stream", widgetStream(figure)]);
  const large = api.buildCameraLessonPlanAdmissionBootstrapJsonSchema(1, ["figure", "solid_3d", "function_plot"], true);
  const compact = widgetStream(large);
  assert.deepEqual(compact.properties.course.propertyOrdering, ["outline", "first_section"]);
  const native = clone(compact);
  removeKeywords(native, ["propertyOrdering"]);
  assert.deepEqual(native, large);
  cases.push(["camera-large-native-stream", compact]);
  const orderingOffer = ["figure", "place_value_trade", "place_value_times_ten"];
  const disabled = api.vertexBootstrapSchema(api.buildCameraLessonPlanAdmissionBootstrapJsonSchema(1, orderingOffer, false));
  assert.deepEqual(disabled.properties.course.propertyOrdering, ["outline", "first_section"]);
  assert.equal(api.inlinedSchemaBytes(disabled), 13_912);
  // Serialized Vertex schema at e7495ca0, including all property ordering.
  assert.equal(createHash("sha256").update(JSON.stringify(disabled)).digest("hex"),
    "708e1cc89ef735562870c7dffdfaba700641ddd5dbf944cc8ccf55738e8510b5");
  cases.push(["camera-disabled-stream", disabled, api.PROVIDER_SCHEMA_BUDGET_BYTES]);
  for (const offered of [orderingOffer, ["figure", "solid_3d", "place_value_trade"],
    ["function_plot", "place_value_trade"], ["solid_3d", "place_value_times_ten"]]) {
    const camera = api.buildCameraLessonPlanAdmissionBootstrapJsonSchema(1, offered, true);
    cases.push([`camera-${offered.join("-")}-stream`, widgetStream(camera)]);
  }
  // Library callers may omit the host picker and carry the entire catalog.
  const catalog = api.buildCameraLessonPlanAdmissionBootstrapJsonSchema(1, undefined, true);
  cases.push(["camera-full-catalog-stream", widgetStream(catalog)]);
  const components = ["math/unit_bars@1", "math/clock@1", "math/balance@1"];
  cases.push(["camera-component-stream", widgetStream(api.buildCameraLessonPlanAdmissionBootstrapJsonSchema(1, components, true))]);
  const oversized = ["figure", "function_plot", "solid_3d", "place_value_trade", "place_value_times_ten"];
  const oversizedStream = widgetStream(api.buildCameraLessonPlanAdmissionBootstrapJsonSchema(1, oversized, true));
  for (const schema of [catalog, oversizedStream]) {
    const fields = schema.properties.course.properties.first_section.properties.moments.items.properties;
    const parameters = fields.visual_creates.items.properties.content.properties.parameters;
    assert.equal(parameters.properties.formulas.items.type, "string");
    assert.deepEqual(parameters.properties.figure.required, ["frame", "points"]);
    assert.ok(parameters.properties.solids && parameters.properties.show);
  }
  cases.push(["camera-oversized-stream", oversizedStream]);
  const stateOnly = api.buildLessonPlanSectionDraftJsonSchema({
    sections: [{ allowed_capabilities: [] }, { allowed_capabilities: [],
      reusable_items: Array.from({ length: 26 }, (_, i) => ({ kind: "board_item", board_kind: i < 23 ? "note" : "math" })),
    }],
  }, 2, undefined, undefined, undefined, true, true);
  assert.ok(api.widgetOffered(stateOnly, "widget_state") && !api.widgetOffered(stateOnly));
  cases.push(["section-widget-state-only", stateOnly]);
  for (const count of [26, 32]) {
    const reusable_items = Array.from({ length: count }, () => ({ kind: "board_item", board_kind: "note" }));
    const outline = { sections: [{ allowed_capabilities: [] }, { allowed_capabilities: [], reusable_items }] };
    for (const inherited of [false, true]) {
      const schema = api.buildLessonPlanSectionDraftJsonSchema(outline, 2, undefined, undefined, undefined, true, inherited);
      const slots = schema.properties.reusable_board_creates;
      assert.deepEqual(slots.required, reusable_items.map((_, index) => `item_${index + 1}`));
      for (const slot of Object.values(slots.properties)) {
        assert.deepEqual(slot.required, ["moment", "content"]);
        assert.deepEqual(slot.properties.content.required, ["title", "items"]);
      }
      if (inherited) assert.ok(api.widgetOffered(schema, "widget_state"));
      cases.push([`section-${count}-notes${inherited ? "-inherited" : ""}`, schema]);
    }
  }
  const mixed = api.buildLessonPlanSectionDraftJsonSchema({
    sections: [{ allowed_capabilities: [] }, { allowed_capabilities: ["figure"],
      reusable_items: Array.from({ length: 32 }, (_, i) => i < 3
        ? { kind: "board_item", board_kind: "visual", capability: "figure" } : { kind: "board_item", board_kind: "note" }),
    }],
    course_visuals: [1, 2, 3].map(reusable_item => ({ capability: "figure", create_section: 2, use_sections: [2], relation: "primary", reusable_item })),
  }, 2, undefined, undefined, undefined, false, false, true);
  assert.equal(mixed.properties.course_visual_creates.required.length, 3);
  assert.equal(mixed.properties.reusable_board_creates.required.length, 29);
  assert.ok(!api.widgetOffered(mixed) && !api.widgetOffered(mixed, "widget_state"));
  cases.push(["section-at-capacity-mixed", mixed]);
  for (const [name, schema, budget] of cases) checkOffline(name, schema, budget);
  console.log(`Offline Vertex schema contract passed (${cases.length} schemas)`);
  process.exit(0);
}

const sectionNoActivities = clone(unitCircleSection);
delete sectionNoActivities.properties.card_activities;
delete sectionNoActivities.properties.number_activities;
delete sectionNoActivities.properties.scene3d_activities;
sectionNoActivities.required = sectionNoActivities.required.filter((key) => !["card_activities", "number_activities", "scene3d_activities"].includes(key));
const sectionStringDecimals = clone(unitCircleSection);
const replaceDecimalRefs = (value) => {
  if (!value || typeof value !== "object") return;
  if (value.$ref === "#/$defs/modelDecimal") {
    for (const key of Object.keys(value)) delete value[key];
    value.type = "string";
    return;
  }
  for (const child of Object.values(value)) replaceDecimalRefs(child);
};
replaceDecimalRefs(sectionStringDecimals);
delete sectionStringDecimals.$defs.modelDecimal;
const sectionInlineReferences = clone(unitCircleSection);
const referenceDefinition = clone(sectionInlineReferences.$defs.modelReference);
const replaceReferenceRefs = (value) => {
  if (!value || typeof value !== "object") return;
  if (value.$ref === "#/$defs/modelReference") {
    for (const key of Object.keys(value)) delete value[key];
    Object.assign(value, clone(referenceDefinition));
    return;
  }
  for (const child of Object.values(value)) replaceReferenceRefs(child);
};
replaceReferenceRefs(sectionInlineReferences);
delete sectionInlineReferences.$defs.modelReference;

const variants = process.argv.includes("--bootstrap-only") ? [
  ["bootstrap", bootstrap],
  ["admission-bootstrap", admissionBootstrap],
  ["camera-admission-bootstrap", cameraAdmissionBootstrap],
] : process.argv.includes("--admission-outline-only") ? [[
  "admission-outline",
  admissionOutline,
]] : process.argv.includes("--decimal-contract") ? [
  ["decimal-inline", decimalInline],
  ["decimal-ref", decimalRef],
] : process.argv.includes("--section-differential") ? [
  ["section-current", unitCircleSection],
  ["section-no-activities", sectionNoActivities],
  ["section-string-decimals", sectionStringDecimals],
  ["section-inline-references", sectionInlineReferences],
] : process.argv.includes("--section-only") ? [[
  "unit-circle-section",
  unitCircleSection,
]] : process.argv.includes("--section-3d-only") ? [[
  "cube-section",
  cubeSection,
]] : process.argv.includes("--section-reusable-only") ? [[
  "reusable-board-section",
  reusableBoardSection,
]] : [
  ["current", current],
  ["typed-enums", typedEnums],
  ["no-numeric-bounds", noNumericBounds],
  ["no-array-bounds", noArrayBounds],
  ["no-bounds", noBounds],
  ["lean", lean],
  ["core", core],
];
const client = await api.createVertexClient();
for (const [name, schema] of variants) {
  const result = await api.probeVertexSchema(client, schema);
  process.stdout.write(`${JSON.stringify({
    name,
    bytes: Buffer.byteLength(JSON.stringify(schema)),
    ...result,
  })}\n`);
}
