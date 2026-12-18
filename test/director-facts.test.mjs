// North Star M4, the Director's facts (owner rulings 2026-12-17, D1-D5): the outline states 1-3 approaches, then the
// 1-based `lead` it opens with, then the one-sentence `insight`; the program settles what it cannot use (never a
// refusal), forwards the facts to every section written by its own call, and copies the key steps to OLL's
// `adaptation.strategies`. Stubbed runs through the real generation path: no model call.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { identityLessons } from "./route-b-identity.mjs";
import * as scenarios from "./route-b-scenarios.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);

// The owner's own text (2026-12-17), byte for byte.
const OUTLINE_LINE = "- approaches 当存在多种合理解法或讲解思路时，列出 2–3 种实质不同的思路（例如常规计算法与更直接的直观解法，不要把同一解法的不同步骤当成不同思路；若确实只有一种自然思路，可只列一种）。key_step 用一句话写出让问题变简单的那一步；needs_formula 表示是否需要事先记住的公式；uses_picture 表示是否依靠图来理解。lead 是比较这些思路后选作本课最适合学生理解的开讲思路的序号（从 1 开始，不超过实际条数）。insight 是开场用一句话点明的关键。第一节的 purpose 对应 lead 所选的思路。";
const SECTION_LINE = "- course_and_section.approach 是本课先讲的思路，insight 是这道题的关键，other_approaches 是其他备选思路。";
const LAST_LINE = "只返回符合响应 Schema 的 JSON。";
const DIRECTOR_KINDS = ["director_facts_left_out", "approach_removed", "approach_fact_left_out", "insight_left_out"];

// Neutral wording: no question, subject or method of any real lesson.
const A = { key_step: "First approach: picture it", needs_formula: false, uses_picture: true };
const B = { key_step: "Second approach: use a known rule", needs_formula: true, uses_picture: false };
const C = { key_step: "Third approach: try small cases", needs_formula: false, uses_picture: false };
const FACTS = { approaches: [A, B, C], lead: 2, insight: "The key, in one sentence" };

/**
 * One stubbed lesson on a two-section sample plan. `facts` replaces the outline's Director facts (undefined keys are
 * left out); `mode`: normal (outline and section 1 in one reply), section1_retry (the reply's section 1 is refused, so
 * section 1 is asked by its own call), fallback_outline (the first reply is cut off before its outline, so the outline
 * is asked alone). `route`: the input's shape, as scripts/lesson-payload.mjs has it.
 */
const run = (cases) => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
  const api = await import(${here("../lesson-plan.js")});
  const sp = await import(${here("./sample-plans.mjs")});
  const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
  const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
  const ROUTES = { self_contained: {}, text: { input_modality: "text" }, voice: { input_modality: "voice" },
    camera: { input_modality: "text", camera_input: true }, selection: { input_modality: "text", selection_input: true } };
  const envelope = (request, course) => JSON.stringify(request.response_schema.properties?.disposition ? {
    disposition: "generate_lesson", learner_response: "",
    ...(request.response_schema.properties.image_observation ? { image_observation: { readability: "readable", observed_content: "a question", uncertainties: [] } } : {}),
    course,
  } : course);
  const out = [];
  for (const c of ${JSON.stringify(cases)}) {
    const plan = sp.makeSamplePlanModelCompatible(sp.samplePlan(c.plan ?? "figure"));
    const drafts = plan.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }, plan));
    const outline = H.stagedOutline(plan, drafts);
    delete outline.approaches; delete outline.lead; delete outline.insight;
    // The facts as the reply writes them, right after goals (the schema's order).
    const ordered = {};
    for (const [key, value] of Object.entries(outline)) {
      ordered[key] = value;
      if (key === "goals") for (const fact of ["approaches", "lead", "insight"]) if (c.facts[fact] !== undefined) ordered[fact] = c.facts[fact];
    }
    const first = H.bootstrapSectionFromExact(ordered, structuredClone(drafts[0]));
    if (c.out_of_range) first.moments[0].animations.push({ ...first.moments[0].animations[0], end_value: { mantissa: 7 * 10 ** 15, scale: 0 } });
    if (c.create_out_of_range) first.moments.flatMap((moment) => moment.visual_creates ?? [])[0].content.parameters.solids[0].radius = { mantissa: 5 * 10 ** 12, scale: 0 };
    const log = { calls: [], requests: [], adjustments: [] };
    try {
      const result = await api.generateLessonPlanWithModel(async (request) => {
        log.calls.push(request.part === "visual_parameters" ? "visual_parameters" : request.label + (request.section ?? ""));
        log.requests.push({ label: request.label, part: request.part, section: request.section, system: request.system_prompt, prompt: JSON.parse(request.prompt), schema: JSON.stringify(request.response_schema) });
        if (log.calls.length > 12) throw new Error("too many requests");
        if (request.part === "practice") return JSON.stringify({ answer_activities: [] });
        if (request.label === "lesson-plan-bootstrap") {
          if (c.mode === "fallback_outline") {
            throw Object.assign(new Error("truncated"), { code: "LESSON_MODEL_RESPONSE_TRUNCATED",
              partialResponse: '{"disposition":"generate_lesson","learner_response":"","image_observation":{"readability":"readable","observed_content":"a question","uncertainties":[]},"course":{' });
          }
          return H.bootstrapModelResponse(request, ordered, c.mode === "section1_retry" ? { moments: [] } : first);
        }
        if (request.label === "lesson-plan-outline") return envelope(request, ordered);
        return JSON.stringify(drafts[request.section - 1]);
      }, { turn_id: "director-facts", learner_request: "Teach me", request_parts: ["Teach me"], language: "en-US",
        ...ROUTES[c.route ?? "self_contained"], ...(c.offered ? { offered_recipes: c.offered } : {}) }, {
        max_attempts_per_part: 2,
        on_program_adjustment: (adjustment) => log.adjustments.push({ kind: adjustment.kind, section: adjustment.section, reason: adjustment.reason, detail: adjustment.detail }),
      });
      log.adaptation = result.lesson?.lesson?.adaptation ?? null;
    } catch (caught) { log.error = { message: caught.message.slice(0, 300), code: caught.code }; }
    out.push(log);
  }
  console.log(JSON.stringify(out));
`], { env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: "" }, cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));

const sectionCalls = (log) => log.requests.filter((request) => request.label === "lesson-plan-section" && request.part === "section");
const director = (log) => log.adjustments.filter((adjustment) => DIRECTOR_KINDS.includes(adjustment.kind)).map(({ kind, reason, section }) => [kind, reason, section]);
const lines = (system) => system.split("\n");

test("all six outline schemas: goals, then approaches, lead and insight, all required, before the sections; first_section after the outline", () => {
  const builders = [
    ["buildLessonPlanBootstrapJsonSchema", (schema) => schema.properties.outline, (schema) => Object.keys(schema.properties)],
    ["buildLessonPlanAdmissionBootstrapJsonSchema", (schema) => schema.properties.course.properties.outline, (schema) => Object.keys(schema.properties.course.properties)],
    ["buildCameraLessonPlanAdmissionBootstrapJsonSchema", (schema) => schema.properties.course.properties.outline, (schema) => Object.keys(schema.properties.course.properties)],
    ["buildLessonPlanOutlineJsonSchema", (schema) => schema],
    ["buildLessonPlanAdmissionOutlineJsonSchema", (schema) => schema.properties.course],
    ["buildCameraLessonPlanAdmissionOutlineJsonSchema", (schema) => schema.properties.course],
  ];
  for (const offered of [[], ["figure"], ["figure", "solid_3d", "place_value_trade"], ["shared/bar_chart@1"]]) {
    for (const [builder, outlineOf, envelopeKeys] of builders) for (const parts of [0, 1, 3]) {
      const schema = builder.includes("Bootstrap") ? api[builder](parts, offered) : api[builder](parts, [], offered);
      const outline = outlineOf(schema);
      const label = `${builder}(${parts}) ${offered.join("+")}`;
      assert.ok(outline?.properties, label);
      const keys = Object.keys(outline.properties);
      assert.deepEqual(keys.slice(0, 5), ["title", "goals", "approaches", "lead", "insight"], label);
      assert.ok(keys.indexOf("insight") < keys.indexOf("sections"), label);
      assert.equal(keys.includes("teaching_strategies"), false, label);
      for (const fact of ["approaches", "lead", "insight"]) assert.ok(outline.required.includes(fact), `${label} ${fact}`);
      assert.deepEqual(outline.properties.approaches.items.required, ["key_step", "needs_formula", "uses_picture"], label);
      assert.deepEqual(Object.keys(outline.properties.approaches.items.properties), ["key_step", "needs_formula", "uses_picture"], label);
      assert.deepEqual(outline.properties.lead, { type: "integer", minimum: 1, maximum: 3 }, label);
      if (envelopeKeys) {
        const order = envelopeKeys(schema);
        assert.ok(order.indexOf("outline") < order.indexOf("first_section"), label);
      }
    }
  }
});

test("inline bootstrap, every input route: the outline prompt has the owner's line; section 2 is told the lead, the key and the alternatives; OLL gets the key steps", () => {
  const routes = ["self_contained", "text", "voice", "camera", "selection"];
  const logs = run(routes.map((route) => ({ route, facts: FACTS })));
  logs.forEach((log, index) => {
    const label = routes[index];
    assert.equal(log.error, undefined, `${label}: ${JSON.stringify(log.error)}`);
    assert.deepEqual(log.calls, ["lesson-plan-bootstrap", "lesson-plan-section2"], label);
    const bootstrap = log.requests[0];
    assert.equal(lines(bootstrap.system).filter((line) => line === OUTLINE_LINE).length, 1, label);
    assert.equal(bootstrap.system.includes(SECTION_LINE), false, label);
    const [section2] = sectionCalls(log);
    const context = section2.prompt.course_and_section;
    assert.deepEqual(Object.keys(context).slice(0, 5), ["title", "goals", "approach", "insight", "other_approaches"], label);
    assert.deepEqual(context.approach, B, label);
    assert.equal(context.insight, FACTS.insight, label);
    assert.deepEqual(context.other_approaches, [A, C], label);
    // The line sits just before the prompt's last line, once.
    const sectionLines = lines(section2.system);
    assert.equal(sectionLines.filter((line) => line === SECTION_LINE).length, 1, label);
    assert.equal(sectionLines[sectionLines.indexOf(SECTION_LINE) + 1], LAST_LINE, label);
    assert.deepEqual(director(log), [], label);
    assert.deepEqual(log.adaptation.strategies, [A.key_step, B.key_step, C.key_step], label);
  });
});

test("section 1 by its own call (the reply's section 1 refused; the outline cut off; the camera's outline alone) is told the facts too", () => {
  const cases = [
    { mode: "section1_retry", route: "self_contained" },
    { mode: "section1_retry", route: "text" },
    { mode: "section1_retry", route: "camera" },
    { mode: "fallback_outline", route: "self_contained" },
    { mode: "fallback_outline", route: "text" },
    { mode: "fallback_outline", route: "camera" },
    { mode: "fallback_outline", route: "selection" },
  ];
  const logs = run(cases.map((c) => ({ ...c, facts: FACTS })));
  logs.forEach((log, index) => {
    const label = `${cases[index].mode} ${cases[index].route}`;
    assert.equal(log.error, undefined, `${label}: ${JSON.stringify(log.error)}`);
    const expected = cases[index].mode === "fallback_outline"
      ? ["lesson-plan-bootstrap", "lesson-plan-outline", "lesson-plan-section1", "lesson-plan-section2"]
      : ["lesson-plan-bootstrap", "lesson-plan-section1", "lesson-plan-section2"];
    assert.deepEqual(log.calls, expected, label);
    const outlineRequest = log.requests.find((request) => request.label === "lesson-plan-outline");
    if (outlineRequest) {
      assert.equal(lines(outlineRequest.system).filter((line) => line === OUTLINE_LINE).length, 1, label);
      assert.equal(outlineRequest.system.includes(SECTION_LINE), false, label);
    }
    for (const call of sectionCalls(log)) {
      assert.deepEqual(call.prompt.course_and_section.approach, B, `${label} section ${call.section}`);
      assert.equal(call.prompt.course_and_section.insight, FACTS.insight, `${label} section ${call.section}`);
      assert.deepEqual(call.prompt.course_and_section.other_approaches, [A, C], `${label} section ${call.section}`);
      assert.equal(lines(call.system).filter((line) => line === SECTION_LINE).length, 1, `${label} section ${call.section}`);
    }
    assert.deepEqual(director(log), [], label);
    assert.deepEqual(log.adaptation.strategies, [A.key_step, B.key_step, C.key_step], label);
  });
});

test("route B: inline bootstrap, section 1 by its own call, the outline alone, and a middle and last section: each section call is told the facts, with the route B section line", () => {
  const base = identityLessons(scenarios).find((each) => each.name.startsWith("one:"));
  const withFacts = (outline) => {
    const { approaches: _approaches, lead: _lead, insight: _insight, ...rest } = outline;
    return { title: rest.title, goals: rest.goals, ...FACTS, ...rest };
  };
  const written = base.replies.bootstrap[0];
  const feature = written.outline.course_visuals[0].required_features[0];
  const params = written.first_section.moments[0].visual_creates[0].content.parameters;
  // Section 1 written by its own call: it creates the outline's picture itself.
  const section1 = { moments: [scenarios.moment("Again.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: params } } } };
  const lessons = [
    { name: "inline", replies: { bootstrap: [{ ...written, outline: withFacts(written.outline) }] } },
    // The reply's section 1 has no moment: refused, so section 1 is asked by its own call.
    { name: "section1_retry", replies: { bootstrap: [{ outline: withFacts(written.outline), first_section: { moments: [] } }], section_1: [section1] } },
    // The first reply is no JSON: the outline is asked alone, then section 1 by its own call.
    { name: "fallback_outline", replies: { bootstrap: [{ raw: "{\"outline\": {" }], "lesson-plan-outline": [withFacts(written.outline)], section_1: [section1] } },
    // Three sections: section 2 has the middle-section prompt, section 3 the last-section prompt.
    { name: "three_sections", replies: { bootstrap: [{ ...written, outline: withFacts(scenarios.outline([{ feature }], 3)) }], section_3: [{ moments: [scenarios.moment("Done.")] }] } },
  ].map((lesson) => ({ ...structuredClone(base), name: lesson.name, replies: { ...structuredClone(base.replies), ...lesson.replies } }));
  const rows = scenarios.runScenarios(lessons);
  const expected = {
    inline: ["lesson-plan-bootstrap", "section_2"],
    section1_retry: ["lesson-plan-bootstrap", "section_1", "section_2"],
    fallback_outline: ["lesson-plan-bootstrap", "lesson-plan-outline", "section_1", "section_2"],
    three_sections: ["lesson-plan-bootstrap", "section_2", "section_3"],
  };
  for (const [name, calls] of Object.entries(expected)) {
    const row = rows[name];
    assert.equal(row.error ?? null, null, `${name}: ${JSON.stringify(row.error)}`);
    assert.deepEqual(row.calls, calls, name);
    for (const request of row.requests.filter(({ label }) => label !== "lesson-plan-section")) {
      assert.equal(lines(request.system).filter((line) => line === OUTLINE_LINE).length, 1, `${name} ${request.label}`);
      assert.equal(request.system.includes(SECTION_LINE), false, `${name} ${request.label}`);
    }
    const sections = row.requests.filter(({ label }) => label === "lesson-plan-section");
    assert.equal(sections.length, calls.filter((call) => call.startsWith("section_")).length, name);
    for (const request of sections) {
      const label = `${name} section ${request.section}`;
      assert.deepEqual(request.prompt.course_and_section.approach, B, label);
      assert.equal(request.prompt.course_and_section.insight, FACTS.insight, label);
      assert.deepEqual(request.prompt.course_and_section.other_approaches, [A, C], label);
      const sectionLines = lines(request.system);
      assert.equal(sectionLines.filter((line) => line === SECTION_LINE).length, 1, label);
      assert.equal(sectionLines[sectionLines.indexOf(SECTION_LINE) + 1], LAST_LINE, label);
    }
    assert.deepEqual(row.adjustments.filter(({ kind }) => DIRECTOR_KINDS.includes(kind)), [], name);
  }
  // The middle and the last section's prompts differ, and both carry the line.
  const [middle, last] = rows.three_sections.requests.filter(({ label }) => label === "lesson-plan-section");
  assert.notEqual(middle.system, last.system);
});

test("what the program cannot use is settled and recorded, never refused: the lead is read where the reply listed it; another approach is never put in its place", () => {
  const blank = { key_step: "   ", needs_formula: false, uses_picture: true };
  const cases = [
    // [name, facts, expected director notes, expected forwarded (null: none), expected strategies (null: no adaptation)]
    ["nothing stated", {}, [["director_facts_left_out", "no_approaches", 1]], null, null],
    ["approaches not a list", { approaches: "draw it", lead: 1, insight: "x" }, [["director_facts_left_out", "no_approaches", 1]], null, null],
    ["an empty list", { approaches: [], lead: 1, insight: "x" }, [["director_facts_left_out", "no_approaches", 1]], null, null],
    ["a blank approach before the lead: the lead follows its own approach",
      { approaches: [blank, B, C], lead: 2, insight: FACTS.insight },
      [["approach_removed", "no_key_step", 1]], { approach: B, insight: FACTS.insight, other_approaches: [C] }, [B.key_step, C.key_step]],
    ["the lead names a blank approach", { approaches: [A, blank], lead: 2, insight: "x" }, [["director_facts_left_out", "lead_unusable", 1]], null, null],
    ["the lead names an approach that is not an object", { approaches: [A, "B"], lead: 2, insight: "x" }, [["director_facts_left_out", "lead_unusable", 1]], null, null],
    ["the lead past the list", { approaches: [A, B, C], lead: 4, insight: "x" }, [["director_facts_left_out", "lead_unusable", 1]], null, null],
    ["the lead 0", { approaches: [A, B], lead: 0, insight: "x" }, [["director_facts_left_out", "lead_unusable", 1]], null, null],
    ["the lead as text", { approaches: [A, B], lead: "2", insight: "x" }, [["director_facts_left_out", "lead_unusable", 1]], null, null],
    ["the lead not a whole number", { approaches: [A, B], lead: 1.5, insight: "x" }, [["director_facts_left_out", "lead_unusable", 1]], null, null],
    ["no lead", { approaches: [A, B], insight: "x" }, [["director_facts_left_out", "lead_unusable", 1]], null, null],
    ["the lead past the third of five", { approaches: [A, B, C, A, B], lead: 4, insight: "x" }, [["director_facts_left_out", "lead_unusable", 1]], null, null],
    ["five approaches: the first three kept",
      { approaches: [A, B, C, { key_step: "Fourth" }, { key_step: "Fifth" }], lead: 3, insight: FACTS.insight },
      [["approach_removed", "beyond_three", 1], ["approach_removed", "beyond_three", 1]],
      { approach: C, insight: FACTS.insight, other_approaches: [A, B] }, [A.key_step, B.key_step, C.key_step]],
    ["false kept; a fact not true or false left out of its approach",
      { approaches: [{ key_step: "Picture it", needs_formula: false, uses_picture: "yes" }, { key_step: "Use the rule", needs_formula: true }], lead: 1, insight: FACTS.insight },
      [["approach_fact_left_out", "not_true_or_false", 1], ["approach_fact_left_out", "not_true_or_false", 1]],
      { approach: { key_step: "Picture it", needs_formula: false }, insight: FACTS.insight, other_approaches: [{ key_step: "Use the rule", needs_formula: true }] },
      ["Picture it", "Use the rule"]],
    ["a blank insight", { approaches: [A], lead: 1, insight: " " }, [["insight_left_out", "no_insight", 1]], { approach: A }, [A.key_step]],
    ["no insight, one approach", { approaches: [A], lead: 1 }, [["insight_left_out", "no_insight", 1]], { approach: A }, [A.key_step]],
    ["a long key step is kept whole", { approaches: [{ ...A, key_step: "x".repeat(2_000) }], lead: 1, insight: "y".repeat(2_000) }, [],
      { approach: { ...A, key_step: "x".repeat(2_000) }, insight: "y".repeat(2_000) }, ["x".repeat(2_000)]],
  ];
  const logs = run(cases.map(([, facts]) => ({ facts })));
  logs.forEach((log, index) => {
    const [name, , notes, forwarded, strategies] = cases[index];
    assert.equal(log.error, undefined, `${name}: ${JSON.stringify(log.error)}`);
    assert.deepEqual(log.calls, ["lesson-plan-bootstrap", "lesson-plan-section2"], name);
    assert.deepEqual(director(log), notes, name);
    const [section2] = sectionCalls(log);
    const context = section2.prompt.course_and_section;
    const got = Object.fromEntries(["approach", "insight", "other_approaches"].filter((key) => key in context).map((key) => [key, context[key]]));
    assert.deepEqual(got, forwarded ?? {}, name);
    assert.equal(lines(section2.system).includes(SECTION_LINE), forwarded !== null, name);
    assert.deepEqual(log.adaptation?.strategies ?? null, strategies, name);
  });
});

test("a newly relaxed request (three largest components, mantissa range open): a first-section animation's decimal past the range is held by the program, no call more", () => {
  const [log] = run([{ facts: FACTS, route: "text", offered: ["figure", "solid_3d", "place_value_trade"], out_of_range: true }]);
  assert.equal(log.error, undefined, JSON.stringify(log.error));
  const bootstrap = log.requests[0];
  // The request is one of the six M4 relaxes (Step 0: the admission bootstrap with a request part, three largest offered).
  assert.ok(bootstrap.schema.includes("modelDecimalOpenRange"), "the request's first-section decimals are relaxed");
  assert.equal(bootstrap.schema.includes("modelDecimalOpen\""), false, "the scale stays bounded");
  assert.ok(api.inlinedSchemaBytes(JSON.parse(bootstrap.schema)) <= api.PROVIDER_SCHEMA_BUDGET_BYTES);
  assert.deepEqual(log.calls, ["lesson-plan-bootstrap", "lesson-plan-section2"]);
  assert.equal(log.calls.includes("visual_parameters"), false);
  assert.deepEqual(log.adjustments.filter(({ reason }) => reason === "number_out_of_range").map(({ kind, section }) => [kind, section]), [["model_number_removed", 1]]);
  assert.deepEqual(sectionCalls(log)[0].prompt.course_and_section.approach, B);
});

test("a newly relaxed request: a visual create's decimal past the range asks no visual_parameters call, and the lesson completes with the facts", () => {
  // The number goes (it is past what a lesson number holds); without it the solid cannot be drawn, so section 1 is
  // asked by its own call, as on the camera request main already relaxes. That existing path is reported in the PR;
  // here only what M4 must keep is checked: no visual_parameters call, the lesson completes, section calls get the facts.
  for (const route of ["text", "camera"]) {
    const [log] = run([{ plan: "solid_3d", facts: FACTS, route, offered: ["figure", "solid_3d", "place_value_trade"], create_out_of_range: true }]);
    assert.equal(log.error, undefined, `${route}: ${JSON.stringify(log.error)}`);
    assert.ok(log.requests[0].schema.includes("modelDecimalOpenRange"), route);
    assert.equal(log.calls.includes("visual_parameters"), false, route);
    for (const call of sectionCalls(log)) assert.deepEqual(call.prompt.course_and_section.approach, B, `${route} section ${call.section}`);
  }
});

test("the Director's text names no question, subject or method: the prompt lines and the forwarded keys are general", () => {
  // Terms from the north-star questions (Q1-Q4) and from any one subject: none may appear in what M4 adds.
  const specific = /mn|2\^|16|x\s*\+\s*5|斜率|圆|指数|幂|分数|分子|分母|代换|换元|悬念|破译|slope|circle|exponent|fraction|numerator|substitut|triangle|三角|biolog|chemi|physic/iu;
  for (const line of [OUTLINE_LINE, SECTION_LINE]) assert.equal(specific.test(line), false, line);
  const schema = JSON.stringify(api.buildLessonPlanBootstrapJsonSchema(0, []).properties.outline.properties);
  const facts = JSON.stringify(["approaches", "lead", "insight"].map((key) => JSON.parse(schema)[key]));
  assert.equal(specific.test(facts), false, facts);
});

test("OLL's adaptation: a stored plan's own strategies as before; otherwise the Director's key steps; context_refs kept either way; a stored outline still validates", async () => {
  const sp = await import(new URL("./sample-plans.mjs", import.meta.url));
  const compile = (extra, refs) => api.compileLessonPlan({ ...sp.samplePlan("figure"), ...extra }, refs ? { adaptation_context_refs: refs } : {}).lesson.lesson.adaptation ?? null;
  assert.deepEqual(compile({ teaching_strategies: ["Stored strategy"] }, ["ctx:1"]), { strategies: ["Stored strategy"], context_refs: ["ctx:1"] });
  assert.deepEqual(compile({ ...FACTS }, ["ctx:1"]), { strategies: [A.key_step, B.key_step, C.key_step], context_refs: ["ctx:1"] });
  assert.deepEqual(compile({ teaching_strategies: ["Stored strategy"], ...FACTS }), { strategies: ["Stored strategy"] });
  assert.deepEqual(compile({}, ["ctx:1"]), { context_refs: ["ctx:1"] });
  assert.equal(compile({}), null);
  // Strict validation of the kept form: a lead outside the list, or a lead without approaches, is no kept form.
  assert.throws(() => api.validateLessonPlan({ ...sp.samplePlan("figure"), approaches: [A], lead: 2 }), /LESSON_PLAN_DIRECTOR|1-based/u);
  assert.throws(() => api.validateLessonPlan({ ...sp.samplePlan("figure"), lead: 1 }), /approaches they belong to/u);
  assert.throws(() => api.validateLessonPlan({ ...sp.samplePlan("figure"), approaches: [{ ...A, needs_formula: "no" }], lead: 1 }), /true or false/u);
  const outline = { version: "0.1", title: "Stored", goals: ["See it"], teaching_strategies: ["Stored strategy"],
    sections: [{ purpose: "Look", allowed_capabilities: [], reusable_items: [{ kind: "board_item", board_kind: "math" }] }], close: { summary: "Done", focus: [{ source: "reusable", section: 1, item: 1 }] } };
  assert.deepEqual(api.validateLessonPlanOutline(outline).teaching_strategies, ["Stored strategy"]);
});
