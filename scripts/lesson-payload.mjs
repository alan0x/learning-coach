// Offline measurement of every model request Coach makes while generating a
// lesson, without calling a model. Each course fixture is generated through
// every input route (text, voice, camera, selection, self-contained) and every
// request path (combined first request, fallback outline, section, repair,
// single-section practice), answering the model with the fixture's own
// responses. Bytes are an offline guard; provider tokens and latency come from
// live traces (prompt_tokens, cached_content_tokens, first playable).
//
// The camera and selection image is not part of these bytes.

import { createHash } from "node:crypto";

const ROUTES = {
  self_contained: {},
  text: { input_modality: "text" },
  voice: { input_modality: "voice" },
  camera: { input_modality: "text", camera_input: true },
  selection: { input_modality: "text", selection_input: true },
};
const MODES = ["normal", "fallback_outline", "section_repair", "single_section_practice"];

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function admissionEnvelope(request, course) {
  if (!request.response_schema.properties?.disposition) return JSON.stringify(course);
  return JSON.stringify({
    disposition: "generate_lesson",
    learner_response: "",
    ...(request.response_schema.properties.image_observation ? {
      image_observation: { readability: "readable", observed_content: "测试画面中的学习内容", uncertainties: [] },
    } : {}),
    course,
  });
}

function entryPoint(request) {
  if (request.label === "lesson-plan-bootstrap") return "first_request";
  if (request.label === "lesson-plan-outline") return "fallback_outline";
  if (request.part === "practice") return "practice";
  if (request.prompt.includes("previous_validation_error")) return "section_repair";
  return request.section === 1 ? "first_section_retry" : "later_section";
}

function measure(request) {
  const schema = JSON.stringify(request.response_schema);
  const bytes = {
    system_prompt: Buffer.byteLength(request.system_prompt),
    prompt: Buffer.byteLength(request.prompt),
    schema: Buffer.byteLength(schema),
  };
  bytes.total = bytes.system_prompt + bytes.prompt + bytes.schema;
  return {
    bytes,
    schema_sha256: sha256(schema),
    // Whether the camera frame or selection image is attached is part of the
    // request too; it is added only when set, so other digests are unchanged.
    request_sha256: sha256(JSON.stringify([request.system_prompt, request.prompt, schema,
      ...(request.include_camera_media ? [{ include_camera_media: true }] : [])])),
  };
}

function fixtureDrafts(plan, helpers) {
  const drafts = plan.sections.map(({ moments, student_activities }, index) => helpers.toModelSectionDraft({
    version: plan.version,
    section: index + 1,
    moments,
    ...(student_activities ? { student_activities } : {}),
  }));
  const outline = helpers.stagedOutline(plan, drafts);
  return { drafts, outline, firstSection: helpers.bootstrapSectionFromExact(outline, drafts[0]) };
}

// Optional host context. Each field appends its own rule to the system prompt,
// so the request-hash check runs once without context and once with all of it.
export const FULL_CONTEXT = {
  learner_context: "Grade 8 learner.",
  tutor_context: "Tutor note: keep it short.",
  teacher_profile: "A patient teacher who compares changes step by step.",
  learner_background: "From the learning app: last week the learner practised slopes.",
  current_lesson: "Lesson: Slope of a line. y = 2x + 1 on a graph.",
  teacher_experiences: "Watches the stars from the observatory tower at night.",
};

async function runOnce(api, helpers, name, plan, route, mode, extraInput = {}) {
  const source = mode === "single_section_practice"
    ? { ...plan, sections: plan.sections.slice(0, 1) }
    : plan;
  const { drafts, outline, firstSection } = fixtureDrafts(structuredClone(source), helpers);
  const requests = [];
  let repaired = false;
  const model = async (request) => {
    requests.push({ ...measure(request), entry_point: entryPoint(request), section: request.section, attempt: request.attempt });
    if (request.label === "lesson-plan-bootstrap") {
      if (mode === "fallback_outline") {
        // A truncated combined response. Camera and selection fall back to the
        // outline request only when the image observation was already complete.
        throw Object.assign(new Error("truncated"), {
          code: "LESSON_MODEL_RESPONSE_TRUNCATED",
          partialResponse: '{"disposition":"generate_lesson","learner_response":"","image_observation":'
            + '{"readability":"readable","observed_content":"测试画面中的学习内容","uncertainties":[]},"course":{',
        });
      }
      return helpers.bootstrapModelResponse(request, outline, firstSection);
    }
    if (request.label === "lesson-plan-outline") return admissionEnvelope(request, outline);
    if (request.part === "practice") return JSON.stringify({ answer_activities: [] });
    if (mode === "section_repair" && request.section === 2 && !repaired) {
      repaired = true;
      return "{}";
    }
    return helpers.sectionModelResponse(request, drafts);
  };
  let error;
  let result;
  try {
    result = await api.generateLessonPlanWithModel(model, {
      turn_id: `payload-${name}-${route}-${mode}`,
      learner_request: plan.title,
      request_parts: [plan.title],
      language: "zh-CN",
      ...ROUTES[route],
      ...extraInput,
    }, { max_attempts_per_part: 2 });
  } catch (cause) {
    error = cause instanceof Error ? cause.message : String(cause);
  }
  return {
    fixture: name, route, mode, requests,
    ...(result ? { result_sha256: sha256(JSON.stringify(result.lesson ?? result)) } : {}),
    ...(error ? { error } : {}),
  };
}

function summarize(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return { min: sorted[0], median: sorted[Math.floor((sorted.length - 1) / 2)], max: sorted.at(-1) };
}

/** Every request for every fixture, route and path, plus per-entry-point summaries. */
export async function measureLessonPayload(api, fixtures, helpers) {
  const runs = [];
  for (const [name, plan] of Object.entries(fixtures)) {
    for (const route of Object.keys(ROUTES)) {
      for (const mode of MODES) runs.push(await runOnce(api, helpers, name, plan, route, mode));
    }
  }
  const groups = new Map();
  for (const run of runs) for (const request of run.requests) {
    const key = `${run.route}/${request.entry_point}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(request);
  }
  const entryPoints = Object.fromEntries([...groups.entries()].sort().map(([key, requests]) => [key, {
    requests: requests.length,
    total_bytes: summarize(requests.map((r) => r.bytes.total)),
    system_prompt_bytes: summarize(requests.map((r) => r.bytes.system_prompt)),
    prompt_bytes: summarize(requests.map((r) => r.bytes.prompt)),
    schema_bytes: summarize(requests.map((r) => r.bytes.schema)),
    distinct_schemas: new Set(requests.map((r) => r.schema_sha256)).size,
  }]));
  return { fixtures: Object.keys(fixtures), routes: Object.keys(ROUTES), modes: MODES, entry_points: entryPoints, runs };
}

/** Requests above their entry point's ceiling, entry points without a ceiling, and failed runs. */
export function checkPayloadCeilings(report, ceilings) {
  const problems = [];
  for (const run of report.runs) {
    if (run.error) problems.push(`${run.fixture} ${run.route} ${run.mode}: generation failed: ${run.error}`);
    for (const request of run.requests) {
      const key = `${run.route}/${request.entry_point}`;
      const limit = ceilings.entry_points[key];
      if (!limit) {
        problems.push(`${key}: no ceiling recorded`);
        continue;
      }
      for (const field of ["total", "schema"]) {
        if (request.bytes[field] > limit[`${field}_bytes`]) {
          problems.push(`${run.fixture} ${run.mode} ${key}: ${field} ${request.bytes[field]} B exceeds ceiling ${limit[`${field}_bytes`]} B`);
        }
      }
    }
  }
  return [...new Set(problems)];
}

/**
 * The exact requests Coach sends, as hashes: for every fixture, route, path,
 * language and context, the ordered list of request hashes (system prompt,
 * prompt and response schema), reduced to a 16-hex digest per run, and the
 * digest of the lesson each run produced. Moving recipes into plugins must
 * leave every digest unchanged (plan P1 exit).
 */
/**
 * The recipes the recorded digests offer: every default recipe but the four place-value cards adopted on 2026-11-29,
 * the figure adopted on 2026-12-03 and the two components built on it adopted on 2026-12-04. Since 2026-11-29 every
 * request offers the components Jev picked (none without scores), and a request offering every recipe is past the
 * provider's schema budget, so the digests hold the requests as they were before those adoptions, byte for byte; the
 * adopted recipes' own tests and the schema budget guard hold theirs. Since a create names its component when several are
 * offered (decision 1A, 2026-12-04), these first requests are past the budget too (15.1 to 15.7 KB, both decimal steps
 * opened): the offer stays the digests' own, a request no entry point sends.
 */
export const ADOPTED_2026_11_29 = ["place_value_trade", "make_ten", "place_value_times_ten", "place_value_compare"];
export const ADOPTED_2026_12_03 = ["figure"];
export const ADOPTED_2026_12_04 = ["right_triangle_leg", "point_mirror_in_axis"];
const ADOPTED_SINCE_THE_DIGESTS = [...ADOPTED_2026_11_29, ...ADOPTED_2026_12_03, ...ADOPTED_2026_12_04];
export const hashedOffer = (api) => api.LESSON_PLAN_CAPABILITY_NAMES.filter((name) => !ADOPTED_SINCE_THE_DIGESTS.includes(name));

/** Hash fixtures for the recipes the digests offer (hashedOffer). */
export function hashedFixtures(api, fixtures) {
  return Object.fromEntries(Object.entries(fixtures).filter(([name]) => !ADOPTED_SINCE_THE_DIGESTS.some((card) => name === `sample_${card}`)));
}

export async function measureRequestHashes(api, fixtures, helpers) {
  const offered = { offered_recipes: hashedOffer(api) };
  const hashes = {};
  const lessons = {};
  for (const language of ["zh-CN", "en-US"]) {
    for (const [context, fields] of Object.entries({ none: {}, full: FULL_CONTEXT })) {
      for (const [name, plan] of Object.entries(fixtures)) {
        for (const route of Object.keys(ROUTES)) {
          for (const mode of MODES) {
            const run = await runOnce(api, helpers, name, plan, route, mode, { language, ...fields, ...offered });
            if (run.error) throw new Error(`${name} ${route} ${mode} ${language} ${context}: generation failed: ${run.error}`);
            const key = `${route}/${mode}/${language}/${context}`;
            hashes[name] ??= {};
            hashes[name][key] = sha256(run.requests.map((request) => `${request.entry_point}:${request.request_sha256}`).join("\n")).slice(0, 16);
            lessons[name] ??= {};
            lessons[name][key] = run.result_sha256.slice(0, 16);
          }
        }
      }
    }
  }
  return { hashes, lessons };
}

/**
 * Bytes a plugin adds to a broad request: its recipes' model guidance and
 * model parameter names, its prompt rules and its schema fragments
 * (decision S14 budgets in eval/payload-ceilings.json).
 */
export function pluginFootprint(plugin) {
  const bytes = (value) => Buffer.byteLength(typeof value === "string" ? value : JSON.stringify(value));
  const guidance = Object.values(plugin.recipes).reduce((sum, recipe) =>
    sum + bytes(recipe.model_guidance ?? "") + bytes(recipe.model_parameter_names ?? []), 0);
  const rules = Object.values(plugin.prompt_rules ?? {}).reduce((sum, text) => sum + bytes(text), 0);
  return guidance + rules + bytes(plugin.schema_properties ?? {});
}

/** Plugins over their budget, and installed plugins without one. */
export function checkPluginBudgets(plugins, ceilings) {
  const budgets = ceilings.plugin_budgets?.budgets ?? {};
  return plugins.flatMap((plugin) => {
    const id = plugin.manifest.id;
    if (budgets[id] === undefined) return [`${id}: no plugin budget recorded`];
    const footprint = pluginFootprint(plugin);
    return footprint > budgets[id] ? [`${id}: ${footprint} B exceeds its budget ${budgets[id]} B`] : [];
  });
}
