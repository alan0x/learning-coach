// Runs route B trial scenarios through the real generation path from stubbed replies (no model call), with
// LEARNING_COACH_ROUTE_B=1 set by the caller (the switch is read once, when the module loads). Each scenario's replies
// are written as the provider sends them: decimals as { mantissa, scale }. Prints one JSON object, by scenario name.
const api = await import(new URL("../lesson-plan.js", import.meta.url));
const { echo } = await import(new URL("./route-b-scenarios.mjs", import.meta.url));


async function run(scenario) {
  const requests = [];
  const rejected = [];
  const adjustments = [];
  const prefixes = [];
  const replies = structuredClone(scenario.replies);
  const written_by = {};
  let generated;
  let error;
  try {
    generated = await api.generateLessonPlanWithModel(async (request) => {
      requests.push(request);
      // A practice request takes `practice_<n>` when the scenario gives one, else its section's replies (as before).
      // A chart-first words request takes `words_<n>` when the scenario gives one; else the words its section's last
      // stubbed reply wrote (`echo`), so a row whose subject is not the words is written as before.
      if (request.part === "words" && !replies[`words_${request.section}`]) {
        const written = written_by[request.section];
        if (!written) throw new Error(`no stubbed reply for words_${request.section}`);
        return JSON.stringify(echo(written.section, written.first));
      }
      const key = request.label === "lesson-plan-bootstrap" ? "bootstrap"
        : request.part === "visual_parameters" ? "visual_parameters"
        : request.part === "words" ? `words_${request.section}`
        : request.part === "practice" && replies[`practice_${request.section}`] ? `practice_${request.section}`
        : request.label === "lesson-plan-section" ? `section_${request.section}`
          : request.label;
      const queue = replies[key];
      if (!Array.isArray(queue) || !queue.length) throw new Error(`no stubbed reply for ${key}`);
      const reply = queue.length > 1 ? queue.shift() : queue[0];
      if (key === "bootstrap" && reply?.first_section) written_by[1] = { section: reply.first_section, first: true };
      else if (request.part === "section" && reply && Array.isArray(reply.moments)) written_by[request.section] = { section: reply, first: false };
      // { raw: "…" } is sent as written: a reply that is no JSON.
      return reply && typeof reply === "object" && typeof reply.raw === "string" ? reply.raw : JSON.stringify(reply);
    }, { turn_id: `rb-${scenario.name}`, learner_request: scenario.request ?? "Teach me", language: "en-US", offered_recipes: scenario.offered }, {
      max_attempts_per_part: scenario.attempts ?? 2,
      on_rejected_part: (part) => { rejected.push(part.error); },
      on_program_adjustment: (adjustment) => { adjustments.push(adjustment); },
      on_playable_prefix: (prefix) => { prefixes.push({ sections: prefix.completed_sections, writes: writesOf(prefix.compiled?.lesson), tasks: (prefix.compiled?.lesson?.lesson?.tasks ?? []).map((task) => task.as), task_objects: prefix.compiled?.lesson?.lesson?.tasks ?? [], steps: prefix.compiled?.lesson?.steps ?? [], component_steps: prefix.compiled?.component_steps ?? [] }); },
    });
  } catch (caught) {
    error = { code: caught.code, path: caught.path, message: caught.message };
  }
  const actions = generated ? generated.lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions) : [];
  return {
    calls: requests.map((request) => request.part === "visual_parameters" ? "visual_parameters" : request.part === "words" ? `words_${request.section}` : request.part === "practice" ? `practice_${request.section}` : request.label === "lesson-plan-section" ? `section_${request.section}` : request.label),
    sections: generated?.lesson.steps.length,
    writes: writesOf(generated?.lesson),
    sets: actions.filter((action) => action.do === "set").map(({ target, value }) => ({ target: target.replace(/^.*?\./u, ""), value })),
    variables: generated?.lesson.lesson.variables?.length ?? 0,
    tasks: (generated?.lesson.lesson.tasks ?? []).map(({ as, prompt, hints, allowed_operations, completion }) => ({ as, prompt, hints, allowed_operations, completion })),
    rejected,
    adjustments: adjustments.map(({ kind, reason, detail }) => ({ kind, reason, ...(detail ? { detail } : {}) })),
    prefixes,
    final_steps: generated?.lesson.steps,
    final_tasks: generated?.lesson.lesson.tasks ?? [],
    error,
    requests: scenario.keep_requests ? requests.map((request) => ({ label: request.label, part: request.part, section: request.section, system: request.system_prompt, prompt: JSON.parse(request.prompt), schema: request.response_schema })) : undefined,
  };
}

function writesOf(lesson) {
  if (!lesson) return [];
  return lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.kind === "component").map((action) => action.content);
}

const scenarios = JSON.parse(process.argv[2]);
const out = {};
for (const scenario of scenarios) out[scenario.name] = await run(scenario);
console.log(JSON.stringify(out));
