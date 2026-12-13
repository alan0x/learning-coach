#!/usr/bin/env node
/**
 * M2/M3 run over the fixed regression sample (Learn docs/MATH_EXPRESSIVENESS_PLAN.md §4).
 *
 * Each sampled question becomes one whole lesson through the real Coach tool process, as Octos starts
 * it (no Jev; the broad request). The run records which recipes the lesson's plan used and keeps the
 * compiled lesson, its parts and the raw model replies for hand reading. M2 (chosen and correct) and
 * M3 (never misleads) are read by hand from these files; nothing here judges them.
 *
 * Uses the owner's model key; run only with the owner's approval. Only the provider and model are
 * printed or written.
 *
 *   node scripts/eval-math-expressiveness.mjs --octos-profile ~/.octos/profiles/<id>.json --out <dir>
 *     [--ids K2-01,G35-03] [--max-calls 400] [--lesson-calls 12] [--build <dir with main>]
 *     [--cases-file <cases.json>] [--trial <recipes>] [--route-b-off]
 *     [--jev-profile <octos profile path>] [--max-jev-calls 100]
 *   --trial names trial recipes to switch on (LEARNING_COACH_TRIAL_RECIPES) for a probe of a recipe that is
 *   not on yet; without it the run is the default build's, as before.
 *   Route B (OLL decision 0032) is on by default since Phase 2A (owner, 2026-12-06): each lesson uses the protocol of
 *   Jev's top-scored component, and Jev's question gains the route B lines not yet in eval/jev-component-lines.json
 *   (`ROUTE_B_JEV_LINES`: the bar chart's, the data-chart family's since Phase 2B-1, counters and groups' since Phase 2B-2,
 *   tape diagrams, bar models and ratio tables' since Phase 2B-3, fraction models' since Phase 2B-4, the number line family's since Phase 2B-5, the clocks, time lines and coins' since Phase 2B-6a, the measuring tools' since Phase 2B-6b, algebra and area's since Phase 2B-7a, probability and sets' since Phase 2B-7b). --route-b-off sets the kill switch (LEARNING_COACH_ROUTE_B=0): legacy components only, and Jev's
 *   question as before. (--route-b, the Phase 1 trial's switch, is the default now and changes nothing.)
 *   --jev-profile asks Jev, before each case, which component best helps teach it (the component probe's question,
 *   2026-11-28: one choice over eval/jev-component-lines.json and `none`), and passes the answer's probabilities to
 *   Coach as `component_scores`, so the lesson is offered only the components Coach picks from them. The Jev key is
 *   read from the profile's OCTOS_LEARN_JEV_API_KEY inside this process and never printed or written; the model is
 *   OCTOS_LEARN_JEV_PARAMS's, else jev-latest. A case Jev fails for is sent `jev_failed` (board writing), and the row
 *   says so. Without --jev-profile every lesson is board writing: Coach offers no component without scores (2026-11-29).
 *   The run stops before a Jev call past --max-jev-calls. Uses the owner's Jev key: run only with approval.
 *   Re-running with the same --out skips questions that already have a row.
 */
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, writeFile, copyFile, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { profileRouteEnvironment } from "./eval-payload-padding.mjs";
import { profileJev } from "./eval-subject-routing.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const JEV_URL = "https://api.typesafe.ai/v1/systemone";
const JEV_NONE = "No interactive component fits this request: it needs a plain explanation, or a picture none of the other choices draws.";

/**
 * The component lines Jev chooses from: eval/jev-component-lines.json, and after them the lines of the named trial
 * recipes that are kept apart in eval/jev-component-lines-trial.json (a trial's line joins every run's question only
 * when it is in the first file; these join only the runs that switch the trial on, so other runs ask what they asked).
 */
export function jevComponentLines(trials = []) {
  const lines = JSON.parse(readFileSync(join(root, "eval", "jev-component-lines.json"), "utf8"));
  if (!trials.length) return lines;
  const trialLines = JSON.parse(readFileSync(join(root, "eval", "jev-component-lines-trial.json"), "utf8"));
  return { ...lines, ...Object.fromEntries(Object.entries(trialLines).filter(([id]) => trials.includes(id) && !(id in lines))) };
}

/**
 * Route B's Jev lines kept apart (eval/jev-component-lines-trial.json, OLL's own words) until the production lines hold
 * them: the bar chart's (Phase 2A, decision 5), the data-chart family's (Phase 2B-1, OLL decision 0034), counters and
 * groups (Phase 2B-2, OLL decision 0035), tape diagrams, bar models and ratio tables (Phase 2B-3, OLL decision 0036),
 * fraction models (Phase 2B-4, OLL decision 0037), then the number line family (Phase 2B-5, OLL decision 0039). The retired
 * fraction model's line (OLL 0021) is out of eval/jev-component-lines.json since Phase 2B-4, and number_line's and
 * number_line_compare's since Phase 2B-5, as they are out of OLL's question (decisions 0037 §10, 0039 §12); the
 * number_line_steps line there is OLL's widened one (0039 §12), shared by the legacy recipe and route B.
 */
export const ROUTE_B_JEV_LINES = Object.freeze(["bar_chart", "dot_plot", "line_graph", "scatter_plot", "picture_graph", "ten_frame", "part_whole", "equal_groups", "share", "compare_bars", "unit_bars", "ratio_table", "fraction_parts", "fraction_strips", "hundred_grid", "number_line_skips", "number_line_points", "number_line_names", "clock", "clock_duration", "coins", "ruler", "scale_reading", "protractor", "area_model", "fraction_product", "algebra_tiles", "balance", "chance", "sample_space", "venn", "two_way"]);

/** The component question, exactly as the Jev component probe asked it (2026-11-28): one choice, the lines and `none`. */
export function jevComponentQuestion(lines = jevComponentLines()) {
  return {
    type: "choice",
    instructions: "Which interactive component best helps teach this request? Choose none when no component fits.",
    criteria: { ...lines, none: JEV_NONE },
  };
}

/** The Jev request for one typed lesson request: the component question alone, no gate questions. */
export function jevComponentRequest(prompt, model, question = jevComponentQuestion()) {
  return {
    state: { learner_request: prompt, input_modality: "text", has_camera_frame: false, has_selection: false },
    model,
    questions: { component: question },
  };
}

/**
 * Asks Jev the component question, counting calls. A call never throws: a failed one (HTTP error, timeout, an answer
 * without probabilities from 0 to 1) gives `error` and no `scores`. Nothing it returns holds the key.
 */
export function jevComponents({ key, model, url = JEV_URL, timeoutMs = 10_000, trials = [] }) {
  const question = jevComponentQuestion(jevComponentLines(trials));
  let calls = 0;
  return {
    model,
    get calls() { return calls; },
    async ask(prompt) {
      calls += 1;
      const startedAt = Date.now();
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify(jevComponentRequest(prompt, model, question)),
          signal: AbortSignal.timeout(timeoutMs),
        });
        const latency_ms = Date.now() - startedAt;
        if (!response.ok) return { latency_ms, error: `Jev HTTP ${response.status}` };
        const body = await response.json();
        const answer = body?.answers?.component;
        const scores = answer?.probabilities;
        if (!scores || typeof scores !== "object" || Array.isArray(scores) || !Object.keys(scores).length
          || Object.values(scores).some((score) => typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 1)) {
          return { latency_ms, error: "Jev answer has no component probabilities from 0 to 1" };
        }
        return { latency_ms, ...(typeof body.model === "string" ? { model: body.model } : {}), ...(typeof answer.choice === "string" ? { choice: answer.choice } : {}), scores };
      } catch (error) {
        const latency_ms = Date.now() - startedAt;
        return { latency_ms, error: error?.name === "TimeoutError" ? `Jev timed out after ${timeoutMs} ms` : `Jev call failed: ${String(error?.message ?? error).slice(0, 120)}` };
      }
    },
  };
}

/** Each recipe's required features, read from the math plugin's source (the program picks a recipe by them). */
export function recipeFeatures(sources = ["math.ts", "shared.ts"].map((file) => readFileSync(join(root, "src", "plugins", file), "utf8"))) {
  const out = {};
  for (const source of sources) {
    // Only the recipe table itself (… _RECIPES = { … } as const;), never the schema tables after it.
    const start = source.search(/_RECIPES = \{/u);
    if (start < 0) continue;
    const table = source.slice(start, source.indexOf("} as const;", start));
    for (const match of table.matchAll(/^  ([a-z_]+): \{[\s\S]*?required_features: \[([^\]]*)\]/gmu)) {
      out[match[1]] = [...match[2].matchAll(/"([a-z_0-9]+)"/gu)].map((feature) => feature[1]);
    }
  }
  return out;
}

/** The feature sets the model asked for, from its raw replies (each reply is JSON-escaped on one line). */
export function requestedFeatures(rawLines) {
  const sets = [];
  for (const line of rawLines) {
    const text = JSON.stringify(JSON.parse(line.slice("learning-coach: raw ".length)).body).replace(/\\+"/gu, '"');
    for (const match of text.matchAll(/"required_features"\s*:\s*\[([^\]]*)\]/gu)) {
      sets.push([...match[1].matchAll(/"([a-z_0-9]+)"/gu)].map((feature) => feature[1]).sort());
    }
  }
  return [...new Map(sets.map((set) => [set.join(","), set])).values()];
}

/** For each requested set, the most specific recipes whose required features it all holds. */
export function recipesFor(requested, features) {
  const found = new Set();
  for (const set of requested) {
    const fits = Object.entries(features).filter(([, needs]) => needs.length && needs.every((need) => set.includes(need)));
    const most = Math.max(0, ...fits.map(([, needs]) => needs.length));
    for (const [name, needs] of fits) if (needs.length === most) found.add(name);
  }
  return [...found].sort();
}

/** What the compiled lesson actually draws: the kinds of its visual writes. */
export function drawnKinds(lesson) {
  const kinds = new Set();
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    if (node.do === "write" && typeof node.kind === "string" && !["text", "math", "note", "table", "shape"].includes(node.kind)) kinds.add(node.kind);
    Object.values(node).forEach(visit);
  };
  visit(lesson);
  return [...kinds].sort();
}

/** Runs the Coach tool to the end of the lesson (or the call cap), as Octos starts it. */
export function runLesson({ build, input, env, maxCalls, onRaw = () => {} }) {
  return new Promise((done) => {
    const startedAt = Date.now();
    const child = spawn(process.execPath, [join(build, "main"), "oll_generate_lesson"], { env, stdio: ["pipe", "pipe", "pipe"] });
    const row = { outcome: "error", first_playable_ms: null, total_ms: null, calls: 0, prompt_tokens: 0, candidate_tokens: 0, thought_tokens: 0, sections: null, parts: [], rejections: 0 };
    let stdout = "";
    let buffer = "";
    child.stdout.on("data", (chunk) => { stdout += chunk.toString("utf8"); });
    child.stderr.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let newline;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        if (line.startsWith('{"type":"artifact"')) {
          try { row.parts.push(JSON.parse(line).path); } catch { /* not an artifact line */ }
          continue;
        }
        if (line.startsWith("learning-coach: raw ")) { onRaw(line); continue; }
        const json = line.startsWith("learning-coach: {") ? line.slice("learning-coach: ".length) : undefined;
        if (!json) continue;
        let entry;
        try { entry = JSON.parse(json); } catch { continue; }
        if (entry.stage === "lesson-plan-outline-ready" && typeof entry.sections === "number") row.sections = entry.sections;
        if (entry.stage === "lesson-plan-local-rejection") row.rejections += 1;
        // What Coach picked from the scores it was sent (component_scores), as its trace records it.
        if (entry.stage === "lesson-plan-generation" && entry.status === "started" && entry.component_scope) {
          const { picked, none_first, ignored_not_offered, first_request_inlined_schema_bytes } = entry.component_scope;
          row.component_scope = { picked, none_first, ignored_not_offered, first_request_inlined_schema_bytes };
        }
        if (entry.stage === "lesson-prefix-published" && row.first_playable_ms === null) row.first_playable_ms = Date.now() - startedAt;
        if (entry.stage === "model-call" && entry.status === "started") {
          row.calls += 1;
          if (row.calls > maxCalls) { row.outcome = "call_cap"; child.kill("SIGTERM"); }
        }
        if (entry.stage === "model-call" && entry.status === "completed") {
          row.prompt_tokens += entry.prompt_tokens ?? 0;
          row.candidate_tokens += entry.candidate_tokens ?? 0;
          row.thought_tokens += entry.thought_tokens ?? 0;
        }
      }
    });
    child.on("close", (code) => {
      row.total_ms = Date.now() - startedAt;
      if (row.outcome !== "call_cap") {
        try {
          const result = JSON.parse(stdout.trim().split("\n").at(-1));
          row.outcome = result.success ? (result.structured_metadata?.lesson_disposition ? `no lesson: ${result.structured_metadata.lesson_disposition}` : "lesson") : "failed";
          if (!result.success) row.error = String(result.error ?? result.output ?? "").slice(0, 300);
        } catch { row.outcome = `exit ${code}`; }
      }
      done(row);
    });
    child.stdin.end(JSON.stringify(input));
  });
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
  const profilePath = option("--octos-profile");
  const out = option("--out");
  if (!profilePath || !out) throw new Error("--octos-profile and --out are required");
  const build = resolve(option("--build", root));
  const maxCalls = Number(option("--max-calls", "400"));
  const lessonCalls = Number(option("--lesson-calls", "12"));
  const trial = option("--trial");
  if (args.includes("--trial") && (!trial || trial.startsWith("--"))) throw new Error("--trial needs the recipes to switch on");
  const jevProfile = option("--jev-profile");
  if (args.includes("--jev-profile") && (!jevProfile || jevProfile.startsWith("--"))) throw new Error("--jev-profile needs an Octos profile path");
  const maxJevCalls = Number(option("--max-jev-calls", "100"));
  if (!Number.isInteger(maxJevCalls) || maxJevCalls < 0) throw new Error("--max-jev-calls must be a whole number");
  const routeB = !args.includes("--route-b-off");
  // Route B's components whose Jev lines are kept apart (eval/jev-component-lines-trial.json) until the production lines
  // hold them (Phase 2A, decision 5).
  const routeBLines = routeB ? ROUTE_B_JEV_LINES : [];
  const jev = jevProfile ? jevComponents({ ...(await profileJev(resolve(jevProfile))), trials: [...(trial ?? "").split(",").map((name) => name.trim()).filter(Boolean), ...routeBLines] }) : undefined;
  const read = (name) => JSON.parse(readFileSync(join(root, "testsuite", name), "utf8"));
  const set = read("math-expressiveness-question-set.json");
  const m1 = read("math-expressiveness-m1-baseline.json");
  const byId = new Map(set.questions.map((q) => [q.id, q]));
  // The stored sample is the source of truth: it was chosen once and is kept (plan §4).
  const sample = read("math-expressiveness-regression-sample.json").questions;
  // --cases-file <json>: probe cases written for a change, never from the question set (plan §5).
  // { "cases": [{ "id": "PA-01", "prompt": "…", "language": "en", "expected_component": "…" | null }] }
  const casesFile = option("--cases-file");
  const probeCases = casesFile ? JSON.parse(readFileSync(resolve(casesFile), "utf8")).cases : null;
  if (probeCases) for (const item of probeCases) {
    if (byId.has(item.id)) throw new Error(`probe case '${item.id}' reuses a question-set id`);
    byId.set(item.id, { id: item.id, prompt: item.prompt, language: item.language, band: item.band ?? null, held_out: false, probe: true, expected_component: item.expected_component ?? null });
  }
  const ids = option("--ids")?.split(",").map((id) => id.trim()) ?? (probeCases ? probeCases.map((item) => item.id) : sample.map((entry) => entry.id));
  const features = recipeFeatures();
  const strata = new Map(sample.map((entry) => [entry.id, entry.stratum]));
  const routeEnv = await profileRouteEnvironment(profilePath);
  const route = { provider: routeEnv.OCTOS_PROFILE_LLM_PROVIDER, model: routeEnv.OCTOS_PROFILE_LLM_MODEL };
  await mkdir(resolve(out), { recursive: true });
  const reportPath = join(resolve(out), "report.json");
  const report = existsSync(reportPath) ? JSON.parse(readFileSync(reportPath, "utf8"))
    : { ...route, build, ...(trial ? { trial_recipes: trial } : {}), ...(routeB ? { route_b: true } : {}), ...(jev ? { jev_model: jev.model, jev_calls: 0 } : {}), rows: [] };
  // A run directory holds one arm: resuming it with other trial recipes, or with Jev on or off, would mix two arms.
  if ((report.trial_recipes ?? null) !== (trial ?? null)) throw new Error(`${reportPath} was made with trial recipes ${JSON.stringify(report.trial_recipes ?? null)}; use another --out`);
  if ((report.route_b ?? false) !== routeB) throw new Error(`${reportPath} was made ${report.route_b ? "with" : "without"} --route-b; use another --out`);
  if ((report.jev_model ?? null) !== (jev?.model ?? null)) throw new Error(`${reportPath} was made with Jev ${JSON.stringify(report.jev_model ?? null)}; use another --out`);
  const done = new Set(report.rows.map((row) => row.id));
  let spent = report.rows.reduce((sum, row) => sum + row.calls, 0);
  let jevSpent = report.jev_calls ?? 0;
  console.error(JSON.stringify({ stage: "math-expressiveness", ...route, questions: ids.length, already: done.size, max_calls: maxCalls,
    ...(jev ? { jev_model: jev.model, max_jev_calls: maxJevCalls, jev_calls: jevSpent } : {}) }));
  for (const id of ids) {
    if (done.has(id)) continue;
    const q = byId.get(id);
    if (!q) throw new Error(`no question '${id}'`);
    if (spent + lessonCalls > maxCalls) { console.error(JSON.stringify({ stage: "stopped", reason: "call budget", spent })); break; }
    if (jev && jevSpent + 1 > maxJevCalls) { console.error(JSON.stringify({ stage: "stopped", reason: "Jev call budget", jev_calls: jevSpent })); break; }
    const dir = join(resolve(out), id);
    await mkdir(dir, { recursive: true });
    // A case that is run again starts clean: a lesson saved by an attempt that never reached the report
    // must not be judged as this one's (review of #161).
    await rm(join(dir, "lesson.json"), { force: true });
    const workDir = join(dir, "work");
    const turn = `m2-${id}-${Date.now()}`;
    const env = { ...process.env, ...routeEnv, OCTOS_WORK_DIR: workDir, OLL_DEBUG_GENERATION: "1" };
    // Only what --trial names is on: a variable left in the shell never changes a run.
    delete env.LEARNING_COACH_TRIAL_RECIPES;
    if (trial) env.LEARNING_COACH_TRIAL_RECIPES = trial;
    delete env.LEARNING_COACH_ROUTE_B;
    if (!routeB) env.LEARNING_COACH_ROUTE_B = "0";
    const input = { turn_id: turn, learner_request: q.prompt, request_source: "self_contained", language: q.language === "zh-CN" ? "zh-CN" : "en", input_modality: "text" };
    // Jev's answer before generation, as Learn's gate gives it: its probabilities are the case's component_scores.
    // A failed call sends `jev_failed`, as Learn's gate does: the lesson is board writing, recorded in the row. Without
    // --jev-profile no field is sent, and Coach offers no component either (since 2026-11-29).
    let jevRow;
    if (jev) {
      const answer = await jev.ask(q.prompt);
      jevSpent += 1;
      if (answer.scores) input.component_scores = answer.scores;
      else input.component_scores_unavailable = "jev_failed";
      // `jev_calls`: the run's Jev calls up to and including this case's.
      jevRow = { ...answer, sent_scores: answer.scores !== undefined, jev_calls: jevSpent };
    }
    const raw = [];
    // Coach writes each raw reply as one stderr line with OLL_DEBUG_GENERATION; kept for reading and replay.
    const run = await runLesson({ build, input, env, maxCalls: lessonCalls, onRaw: (line) => raw.push(line) });
    spent += run.calls;
    await writeFile(join(dir, "raw-replies.txt"), raw.length ? `${raw.join("\n")}\n` : "");
    const oll = join(workDir, "study", "oll");
    const files = existsSync(oll) ? readdirSync(oll) : [];
    // Only this turn's whole lesson: Coach also writes each part as <turn>.part-NNN.octos-lesson.json, and a
    // resumed case leaves an earlier attempt's parts in the same folder. A lesson that failed after its first
    // part has no whole file, so nothing is saved and the judge reports it missing (review of #161).
    const lesson = files.find((file) => file === `${turn}.octos-lesson.json`);
    if (lesson) await copyFile(join(oll, lesson), join(dir, "lesson.json"));
    const { parts, component_scope: componentScope, ...kept } = run;
    const row = {
      id, band: q.band, stratum: strata.get(id) ?? (q.probe ? "probe" : null), held_out: q.held_out, m1: q.probe ? null : m1.tags[id].coverage,
      expected_component: q.probe ? q.expected_component : m1.tags[id].component ?? null, ...kept, parts: parts.length,
      requested_features: requestedFeatures(raw), recipes: recipesFor(requestedFeatures(raw), features),
      drawn: lesson ? drawnKinds(JSON.parse(readFileSync(join(oll, lesson), "utf8"))) : [], review: "pending",
      ...(jevRow ? { jev: { ...jevRow, ...(componentScope ? { coach: componentScope } : {}) } } : {}),
    };
    report.rows.push(row);
    report.measured_at = new Date().toISOString();
    report.calls = spent;
    if (jev) report.jev_calls = jevSpent;
    await writeFile(reportPath, `${JSON.stringify(report, null, 1)}\n`);
    console.error(JSON.stringify({ id, outcome: row.outcome, calls: row.calls, recipes: row.recipes, drawn: row.drawn, ms: row.total_ms,
      ...(jevRow ? { jev_choice: jevRow.choice ?? null, picked: componentScope?.picked?.map((pick) => pick.component) ?? null, jev_ms: jevRow.latency_ms, ...(jevRow.error ? { jev_error: jevRow.error } : {}) } : {}) }));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
