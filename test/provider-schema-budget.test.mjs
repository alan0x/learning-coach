// The provider's schema budget (2026-11-28): Gemini refuses a response schema whose text, with every $ref written out
// where it is used, passes about 14.3 KB ("The specified schema produces a constraint that has too many states for
// serving", HTTP 400). With the times-ten trial beside the trade or make-ten trial the first request crossed it and the
// lesson was lost. The first request stays within PROVIDER_SCHEMA_BUDGET_BYTES: section 1 is not offered a second card's
// example (it never draws one), and a first request still past the budget leaves the range of the decimals its first
// section writes to Coach, which leaves out a number outside it (or the entry that holds it), recorded, never a repair.
// The first request is the schema the trial recipes grow (it offers every recipe); within the budget it is sent byte for
// byte as before, and every first request with the trial recipes off is. Later sections' schemas are built as before.
//
// The guard's contract (2026-11-29, the four place-value cards adopted): every request Coach can send is within it.
// Coach sends a lesson's requests offering only the components Jev's scores picked, or none: a host with no scores
// (component_scores_unavailable, or neither field) gets plain board writing (owner, 2026-11-28). So:
// - no component offered (no scores, or `none` certain), trials off and on: every first request is within the budget;
// - with every trial on, any COMPONENT_PICK_MAX components are (the k largest, each measured alone);
// - a later section drawing one picture of any recipe is, trials off and on.
// A request offering every recipe at once (about 16 KB) is never sent: a library caller that leaves offered_recipes out
// gets it, and the decimals open as below, but no Coach entry point does.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { callStructuredModel, createStructuredModelClient, createVertexClient } from "../main";

const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const api = await import(new URL("../lesson-plan.js", import.meta.url));

/** Runs a script in its own process with the given trial recipes offered. */
function withTrials(script, trials) {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: trials.join(",") },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  }));
}

const BUILDERS = [
  "buildLessonPlanBootstrapJsonSchema",
  "buildLessonPlanAdmissionBootstrapJsonSchema",
  "buildCameraLessonPlanAdmissionBootstrapJsonSchema",
  "buildLessonPlanOutlineJsonSchema",
  "buildLessonPlanAdmissionOutlineJsonSchema",
  "buildCameraLessonPlanAdmissionOutlineJsonSchema",
];
const PART_COUNTS = [0, 1, 2, 3, 8, 64];

test("the guard: with no component offered every first request is within the provider's budget, and a later section drawing any one recipe is, trials off and on", () => {
  const over = [];
  for (const offered of [[], api.TRIAL_RECIPES]) {
    const sizes = withTrials(`
      const api = await import(${here("../lesson-plan.js")});
      const out = {};
      // No component offered (no scores, or \`none\` certain): plain board writing.
      for (const builder of ${JSON.stringify(BUILDERS)}) for (const parts of ${JSON.stringify(PART_COUNTS)}) {
        const schema = builder.includes("Bootstrap") ? api[builder](parts, []) : api[builder](parts, [], []);
        out[builder + "(" + parts + ", none offered)"] = api.inlinedSchemaBytes(schema);
      }
      // A later section that draws one picture of each offered recipe in turn (16 numbers, the card's own collections).
      for (const capability of api.LESSON_PLAN_CAPABILITY_NAMES) {
        const outline = {
          version: "0.1", title: "t", goals: ["g"],
          numbers: Array.from({ length: 16 }, () => ({ initial: 1, min: 0, max: 10, label: "n" })),
          course_visuals: [{ capability, create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 }],
          sections: [
            { purpose: "p", allowed_capabilities: [], reusable_items: [{ kind: "board_item", board_kind: "note" }] },
            { purpose: "p", allowed_capabilities: [capability], reusable_items: [{ kind: "board_item", board_kind: "visual", capability }] },
          ],
          close: { summary: "s", focus: [{ source: "reusable", section: 1, item: 1 }] },
        };
        out["buildLessonPlanSectionDraftJsonSchema(section 2 drawing " + capability + ")"] = api.inlinedSchemaBytes(api.buildLessonPlanSectionDraftJsonSchema(outline, 2));
      }
      console.log(JSON.stringify(out));
    `, offered);
    for (const [schema, bytes] of Object.entries(sizes)) {
      if (bytes > api.PROVIDER_SCHEMA_BUDGET_BYTES) over.push(`${schema} with trials [${offered.join(", ") || "off"}]: ${bytes} B`);
    }
  }
  assert.deepEqual(over, [], [
    `A request schema is past the provider's budget (PROVIDER_SCHEMA_BUDGET_BYTES, ${api.PROVIDER_SCHEMA_BUDGET_BYTES} B of text with every $ref written out;`,
    "Gemini refused 14,333 B on 2026-11-28 with \"too many states for serving\" and the lesson was lost).",
    "A recipe or schema change has crossed it. Do not raise the budget: make the schema smaller (a board-only first request",
    "is every lesson without scores; a later section drawing one picture is past it on its own).",
    ...over,
  ].join("\n"));
});

// A host-picked lesson (owner, 2026-11-28): Jev scores the components and every request offers at most
// COMPONENT_PICK_MAX of them. With every trial recipe on, the largest that many (each measured alone, on its largest
// first request) keep every first request, in all its variants, within the budget as sent. A set past it before Coach's
// fallback (the first section's decimals opened, \`withinProviderBudget\`) passes when the fallback brings it within: after
// paid run 4 (2026-12-02), figure + solid_3d + place_value_trade, a set Jev has never picked in 94 scored questions, is
// 14,098 B before the fallback and at most 13,785 B as sent (every request variant); Gemini accepted that set's opened
// request (13,479 B) and a 13,996 B one (probes, 2026-12-02). Past the budget even opened, the guard fails.
// Since the figure was adopted (2026-12-03) the same check runs on the default catalog too, production's own offer. The
// two components built on it (adopted 2026-12-04) are smaller than the three largest, which stay figure, solid_3d and
// place_value_trade (at most 13,811 B as sent, before and after). Since a create names its component when several are
// offered (decision 1A, 2026-12-04: one branch of parameters per component), those three are at most 13,953 B as sent,
// their decimals opened in 11 of the 18 variants (5 before); two of them are at most 12,523 B (12,282 before), unopened.
test("the guard: any COMPONENT_PICK_MAX of the offered recipes keeps every first request within the budget, with the trials off and with every trial on", () => {
  for (const trials of [[], api.TRIAL_RECIPES]) {
  const result = withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    const bootstraps = ["buildLessonPlanBootstrapJsonSchema", "buildLessonPlanAdmissionBootstrapJsonSchema", "buildCameraLessonPlanAdmissionBootstrapJsonSchema"];
    const outlines = ["buildLessonPlanOutlineJsonSchema", "buildLessonPlanAdmissionOutlineJsonSchema", "buildCameraLessonPlanAdmissionOutlineJsonSchema"];
    const build = (builder, parts, offered) => bootstraps.includes(builder) ? api[builder](parts, offered) : api[builder](parts, [], offered);
    const alone = Object.fromEntries(api.OFFERED_RECIPES.map((name) => [name, Math.max(...[...bootstraps, ...outlines].map((builder) => api.inlinedSchemaBytes(build(builder, 2, [name]))))]));
    const largest = Object.keys(alone).sort((left, right) => alone[right] - alone[left] || left.localeCompare(right));
    const sets = {};
    for (let k = 1; k <= api.COMPONENT_PICK_MAX; k += 1) {
      const offered = largest.slice(0, k);
      for (const builder of [...bootstraps, ...outlines]) for (const parts of ${JSON.stringify(PART_COUNTS)}) {
        const schema = build(builder, parts, offered);
        sets[k + " " + builder + "(" + parts + ")"] = { bytes: api.inlinedSchemaBytes(schema), opened: /modelDecimalOpen/u.test(JSON.stringify(schema)) };
      }
    }
    console.log(JSON.stringify({ offered: api.OFFERED_RECIPES.length, catalog: api.RECIPE_CATALOG_ORDER.length, trials: api.TRIAL_RECIPES, max: api.COMPONENT_PICK_MAX, largest, sets }));
  `, trials);
  assert.equal(result.offered, result.catalog + trials.length, trials.length ? "every trial recipe is offered" : "no trial recipe is offered");
  assert.equal(Object.keys(result.sets).length, result.max * 6 * PART_COUNTS.length);
  const over = Object.entries(result.sets).filter(([, { bytes }]) => bytes > api.PROVIDER_SCHEMA_BUDGET_BYTES)
    .map(([schema, { bytes, opened }]) => `${schema} with [${result.largest.slice(0, Number(schema.split(" ")[0])).join(", ")}]: ${bytes} B${opened ? ", decimals opened" : ""}`);
  assert.deepEqual(over, [], [
    `A first request offering COMPONENT_PICK_MAX (${result.max}) components is past the provider's budget (${api.PROVIDER_SCHEMA_BUDGET_BYTES} B)`,
    "even with its first section's decimals opened. Lower COMPONENT_PICK_MAX or make the largest components' schemas smaller.",
    ...over,
  ].join("\n"));
  // Which sets need the fallback, so a change that adds one is seen (2026-12-02: only the three largest, with three offered).
  const opened = Object.entries(result.sets).filter(([, { opened }]) => opened).map(([schema]) => schema);
  assert.ok(opened.every((schema) => schema.startsWith(`${result.max} `)), `the fallback is needed only with ${result.max} offered: ${opened.join(", ")}`);
  }
});

test("within the budget nothing changes; past it, the first section's decimals open a step at a time, the outline's keep their range", () => {
  // \`offered\`: the recipes the request offers (absent: every offered recipe, which no Coach entry point sends since
  // 2026-11-29, but a library caller may). "before" is the catalog before the four place-value cards (2026-11-29), the
  // figure (2026-12-03) and the two components built on it (2026-12-04) were adopted.
  const shape = (trials, builder, offered) => withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    const cards = ["place_value_trade", "make_ten", "place_value_times_ten", "place_value_compare", "figure", "right_triangle_leg", "point_mirror_in_axis"];
    const before = api.RECIPE_CATALOG_ORDER.filter((name) => !cards.includes(name));
    const offered = ${offered ?? "undefined"};
    const schema = api[${JSON.stringify(builder)}](2, offered);
    // The text request has no admission envelope: its outline and first section are at the top.
    const course = schema.properties.course?.properties ?? schema.properties;
    const refs = (value) => JSON.stringify(value).match(/#\\/\\$defs\\/modelDecimal\\w*/gu) ?? [];
    const task = course.first_section.properties.number_activities.items.properties;
    console.log(JSON.stringify({
      bytes: api.inlinedSchemaBytes(schema),
      defs: Object.keys(schema.$defs),
      outline: [...new Set(refs(course.outline))],
      section: [...new Set(refs(course.first_section))],
      task: [task.value_mantissa, task.value_scale],
      open: Object.fromEntries(Object.entries(schema.$defs).filter(([name]) => name !== "modelDecimal").map(([name, definition]) => [name, definition.properties])),
    }));
  `, trials);
  const bounded = { type: "integer", minimum: -1_000_000_000_000, maximum: 1_000_000_000_000 };
  const scales = { enum: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
  // Within the budget: as built, byte for byte. Since a create names its component when several are offered (decision
  // 1A, 2026-12-04: one branch of parameters per offered component), the three largest components on the text request
  // (13,953 B) are the largest request that still fits; the catalog before the adoptions, every recipe at once, no
  // longer does (it opens both steps, below).
  const off = shape([], "buildLessonPlanBootstrapJsonSchema", `["figure", "solid_3d", "place_value_trade"]`);
  assert.deepEqual([off.defs, off.outline, off.section, off.task], [["modelDecimal"], ["#/$defs/modelDecimal"], ["#/$defs/modelDecimal"], [bounded, scales]]);
  // The same three on the admission request: the mantissa's range goes, the scale keeps 0 to 12.
  const one = shape([], "buildLessonPlanAdmissionBootstrapJsonSchema", `["figure", "solid_3d", "place_value_trade"]`);
  assert.deepEqual([one.outline, one.section, one.task], [["#/$defs/modelDecimal"], ["#/$defs/modelDecimalOpenRange"], [{ type: "integer" }, scales]]);
  assert.deepEqual(one.open, { modelDecimalOpenRange: { mantissa: { type: "integer" }, scale: scales } });
  // The catalog before the adoptions, every recipe at once on the camera request: the scale opens too. (How the decimals
  // open, not a guard: no Coach entry point sends a request this large, see the top of this file.)
  const before = shape([], "buildCameraLessonPlanAdmissionBootstrapJsonSchema", "before");
  assert.deepEqual([before.outline, before.section, before.task], [["#/$defs/modelDecimal"], ["#/$defs/modelDecimalOpen"], [{ type: "integer" }, { type: "integer" }]]);
  // Every recipe and every trial on the camera request: the scale opens too.
  const all = shape(api.TRIAL_RECIPES, "buildCameraLessonPlanAdmissionBootstrapJsonSchema");
  assert.deepEqual([all.outline, all.section, all.task], [["#/$defs/modelDecimal"], ["#/$defs/modelDecimalOpen"], [{ type: "integer" }, { type: "integer" }]]);
  assert.deepEqual(all.open, { modelDecimalOpen: { mantissa: { type: "integer" }, scale: { type: "integer" } } });
  // The budget's measure: the text with every $ref written out where it is used.
  assert.equal(api.inlinedSchemaBytes({ $defs: { d: { enum: ["abc"] } }, properties: { a: { $ref: "#/$defs/d" }, b: { $ref: "#/$defs/d" } } }),
    Buffer.byteLength(JSON.stringify({ properties: { a: { enum: ["abc"] }, b: { enum: ["abc"] } } })));
});

test("no request is offered a second card's example: every card that takes a second card states each card's own question", () => {
  const result = withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    const first = api.buildLessonPlanAdmissionBootstrapJsonSchema(2).properties.course.properties.first_section;
    // Every recipe offered: one branch of parameters per component (decision 1A), so every branch's fields.
    const parameters = Object.assign({}, ...first.properties.moments.items.properties.visual_creates.items.properties.content.properties.parameters.anyOf.map((branch) => branch.properties));
    const outline = {
      version: "0.1", title: "t", goals: ["g"], numbers: [],
      course_visuals: [
        { capability: "make_ten", create_section: 1, use_sections: [1], relation: "primary", reusable_item: 1 },
        { capability: "make_ten", create_section: 2, use_sections: [2], relation: "primary", reusable_item: 1 },
      ],
      sections: [
        { purpose: "p", allowed_capabilities: ["make_ten"], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "make_ten" }] },
        { purpose: "p", allowed_capabilities: ["make_ten"], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "make_ten" }] },
      ],
      close: { summary: "s", focus: [{ source: "reusable", section: 2, item: 1 }] },
    };
    const created = (section) => Object.keys(api.buildLessonPlanSectionDraftJsonSchema(outline, section).properties.course_visual_creates.properties[\`visual_\${section}\`].properties.content.properties.parameters.properties ?? {});
    console.log(JSON.stringify({ first: Object.keys(parameters), section1: created(1), section2: created(2) }));
  `, ["place_value_trade", "make_ten"]);
  // No card offers a second card's example since 2026-11-28 (the trade and make-ten cards, as the times-ten card, state
  // each card's own question): the first request has no example parameters, and each card's create states its question.
  for (const name of ["example_first_addend", "example_second_addend", "example_first_number", "example_second_number"]) {
    assert.equal(result.first.includes(name), false, `first request: ${name}`);
  }
  assert.ok(result.first.includes("make_ten_question"));
  assert.deepEqual(result.section1, ["make_ten_question"]);
  assert.deepEqual(result.section2, ["make_ten_question"]);
});

test("a decimal written past the range is held as a lesson number holds it; one the range cannot hold leaves out that number or its entry, recorded", () => {
  // Held: the same value within the range, or the same value to as many places as fit.
  const held = (mantissa, scale) => {
    const drops = [];
    const coerced = api.coerceLessonPlanBootstrapSectionModelNumbers({ moments: [{ narration: "n", delivery: "neutral", animations: [{ number: 1, end_value: { mantissa, scale } }] }] }, drops);
    return [coerced.moments[0].animations[0]?.end_value, drops.length];
  };
  assert.deepEqual(held(7 * 10 ** 13, 13), [7, 0]);
  assert.deepEqual(held(6666666666666667, 16), [0.666666666667, 0]);
  assert.deepEqual(held(66666666666666, 13), [6.66666666667, 0]);
  assert.deepEqual(held(5, -1), [50, 0]);
  assert.deepEqual(held(7 * 10 ** 15, 0), [undefined, 1]);
  assert.deepEqual(api.modelDecimalWithinRange(6666666666666667, 16), { mantissa: 666666666667, scale: 12 });
  assert.deepEqual(api.modelDecimalWithinRange(7 * 10 ** 13, 13), { mantissa: 7, scale: 0 });
  // Past what the range holds (a whole part past 10^12): that number goes, or the entry that holds it.
  const huge = { mantissa: 7 * 10 ** 15, scale: 0 };
  const reply = {
    moments: [{
      narration: "n", delivery: "neutral",
      animations: [{ number: 1, end_value: { mantissa: 7, scale: 0 } }, { number: 1, end_value: huge }],
      visual_creates: [{ content: { parameters: { radius: huge, angle: { mantissa: 30, scale: 0 }, points: [{ x: { mantissa: 1, scale: 0 }, y: { mantissa: 2, scale: 0 } }, { x: huge, y: { mantissa: 2, scale: 0 } }] } } }],
    }],
  };
  const drops = [];
  const coerced = api.coerceLessonPlanBootstrapSectionModelNumbers(structuredClone(reply), drops);
  const moment = coerced.moments[0];
  assert.deepEqual(moment.animations, [{ number: 1, end_value: 7 }]);
  assert.deepEqual(moment.visual_creates[0].content.parameters, { angle: 30, points: [{ x: 1, y: 2 }] });
  assert.deepEqual(drops.map(({ path, detail }) => [path, /left out$/u.test(detail) ? detail.slice(detail.lastIndexOf(";") + 2) : detail]), [
    ["$lessonPlanModelSection.moments[0].animations[1]", "the entry is left out"],
    ["$lessonPlanModelSection.moments[0].visual_creates[0].content.parameters.radius", "the number is left out"],
    ["$lessonPlanModelSection.moments[0].visual_creates[0].content.parameters.points[1]", "the entry is left out"],
  ]);
  assert.match(drops[0].detail, /\{ mantissa: 7000000000000000, scale: 0 \} is outside a lesson number/u);
  assert.throws(() => api.coerceLessonPlanBootstrapSectionModelNumbers(structuredClone(reply)), { code: "LESSON_PLAN_MODEL_NUMBER" });
});

test("a first section whose animation and number task fall outside a lesson number keeps the lesson: each left out, recorded, no call more", () => {
  const result = withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    const sp = await import(${here("./sample-plans.mjs")});
    const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
    const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
    const plan = sp.makeSamplePlanModelCompatible(sp.samplePlan("number_line_steps"));
    const drafts = plan.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }, plan));
    const outline = H.stagedOutline(plan, drafts);
    const requests = [];
    const adjustments = [];
    let error;
    try {
      await api.generateLessonPlanWithModel(async (next) => {
        requests.push(next.label + (next.section ?? ""));
        if (next.part === "practice") return JSON.stringify({ answer_activities: [] });
        if (next.label === "lesson-plan-bootstrap") {
          const first = H.bootstrapSectionFromExact(outline, structuredClone(drafts[0]));
          first.moments[0].animations.push({ ...first.moments[0].animations[0], end_value: { mantissa: 7 * 10 ** 15, scale: 0 } });
          first.number_activities[0].value_mantissa = 5 * 10 ** 18;
          first.number_activities[0].value_scale = 0;
          return H.bootstrapModelResponse(next, outline, first);
        }
        return JSON.stringify(drafts[next.section - 1]);
      }, { turn_id: "budget", learner_request: "steps on a number line", language: "en-US" }, {
        max_attempts_per_part: 3,
        on_program_adjustment: (adjustment) => adjustments.push([adjustment.kind, adjustment.section, adjustment.reason]),
      });
    } catch (caught) { error = caught.message; }
    console.log(JSON.stringify({ requests, adjustments, error }));
  `, []);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section2"]);
  assert.deepEqual(result.adjustments.filter(([, , reason]) => reason === "number_out_of_range").sort(), [
    ["model_number_removed", 1, "number_out_of_range"],
    ["number_interaction_removed", 1, "number_out_of_range"],
  ]);
});

const ENV = ["OLL_PROVIDER", "OLL_MODEL", "GEMINI_API_KEY", "GEMINI_BASE_URL", "OCTOS_PROFILE_LLM_PROVIDER", "OCTOS_PROFILE_LLM_MODEL", "OLL_MODEL_REQUEST_ATTEMPTS",
  "VERTEX_SA_JSON", "VERTEX_ACCESS_TOKEN", "GOOGLE_CLOUD_PROJECT", "VERTEX_BASE_URL"];
async function refusing(run) {
  const message = "The specified schema produces a constraint that has too many states for serving. Typical causes of this error are schemas with lots of text";
  const server = createServer(async (request, response) => {
    for await (const _chunk of request) { /* drain */ }
    response.writeHead(400, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { code: 400, message, status: "INVALID_ARGUMENT" } }));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const saved = Object.fromEntries(ENV.map((name) => [name, process.env[name]]));
  try {
    for (const name of ENV) delete process.env[name];
    return { message, ...(await run(`http://127.0.0.1:${server.address().port}`)) };
  } finally {
    for (const [name, value] of Object.entries(saved)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
    await new Promise((done) => server.close(done));
  }
}
const schemaRequest = (label) => ({ label, turnId: "budget-trace", prompt: "Return ok", systemPrompt: "JSON only", responseSchema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] } });
const failedCall = (logs) => logs.filter((line) => line.startsWith("learning-coach: ")).map((line) => JSON.parse(line.slice(16)))
  .find((event) => event.stage === "model-call" && event.status === "failed");

test("the trace records the provider's own message on a refused schema (Gemini API), not only the status", async (t) => {
  const logs = [];
  t.mock.method(process.stderr, "write", (chunk) => { logs.push(String(chunk)); return true; });
  const { message } = await refusing(async (base) => {
    Object.assign(process.env, { OLL_PROVIDER: "gemini", OLL_MODEL: "gemini-test", GEMINI_API_KEY: "fixture-key", GEMINI_BASE_URL: base, OLL_MODEL_REQUEST_ATTEMPTS: "1" });
    await assert.rejects(callStructuredModel(await createStructuredModelClient(), schemaRequest("lesson-plan-bootstrap")), { code: "GEMINI_SCHEMA_REJECTED" });
    return {};
  });
  const event = failedCall(logs);
  assert.deepEqual([event.error_code, event.http_status, event.provider_error_message], ["GEMINI_SCHEMA_REJECTED", 400, message]);
  assert.ok(!logs.join("").includes("fixture-key"));
});

test("the trace records the provider's own message on a refused schema (Vertex, the streamed first request)", async (t) => {
  const logs = [];
  t.mock.method(process.stderr, "write", (chunk) => { logs.push(String(chunk)); return true; });
  const { message } = await refusing(async (base) => {
    Object.assign(process.env, { VERTEX_ACCESS_TOKEN: "host-token", GOOGLE_CLOUD_PROJECT: "test-project", VERTEX_BASE_URL: `${base}/v1`, OLL_MODEL: "test-model", OLL_MODEL_REQUEST_ATTEMPTS: "1" });
    await assert.rejects(callStructuredModel(await createVertexClient(), schemaRequest("lesson-plan-bootstrap")), { code: "VERTEX_SCHEMA_REJECTED" });
    return {};
  });
  const event = failedCall(logs);
  assert.deepEqual([event.error_code, event.transport, event.provider_error_message], ["VERTEX_SCHEMA_REJECTED", "stream", message]);
});
