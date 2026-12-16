#!/usr/bin/env node
// Provider qualification: runs Coach's real `main` on eval/provider-qualification-cases.json against the lesson model the
// environment names, and reports how it did. The model route is Coach's own (OLL_PROVIDER, OLL_MODEL and that route's
// credentials, or the OCTOS_PROFILE_LLM_* names); this script reads no key and writes none.
//
//   node scripts/eval-provider.mjs run    --out DIR [--tier core|full] [--only ID_OR_GROUP,...] [--concurrency N]
//   node scripts/eval-provider.mjs report DIR [--baseline DIR]
//   node scripts/eval-provider.mjs rescore DIR     (recompute rows from the saved outputs after a change to the checks)
//
// A run is resumable: cases already in DIR/results.jsonl are skipped. Each case keeps its tool output, Coach's trace and
// the lesson in DIR/cases/<id>/. A case passes when the tool succeeds and its expectations (a disposition, a
// classification, review statuses, recognized LaTeX) hold; Coach's own validator decides whether a lesson is valid.
// The report adds what the validator cannot see: narration that stops mid-sentence (the bare-quote failure of the Qwen
// test, 2026-12-11), and whether the case's component was offered at all (when it was not, the case, not the model,
// is wrong).
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Coach names a route B component by its OLL id (shared/bar_chart@1); a case names the line Jev scores (bar_chart).
const { ROUTE_B_NAMES } = await import(new URL("../lesson-plan.js", import.meta.url));
const lineOf = (component) => ROUTE_B_NAMES[component] ?? component;
const CASES = join(ROOT, "eval", "provider-qualification-cases.json");
const IMAGES = join(ROOT, "eval", "provider-qualification", "images");

function options(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith("--")) out[argv[i].slice(2)] = argv[i + 1]?.startsWith("--") || argv[i + 1] === undefined ? true : argv[++i];
    else out._.push(argv[i]);
  }
  return out;
}

export function loadCases() {
  return JSON.parse(readFileSync(CASES, "utf8")).cases;
}

export function selectCases(cases, { tier = "full", only } = {}) {
  const prefixes = typeof only === "string" ? only.split(",").map((each) => each.trim()).filter(Boolean) : [];
  return cases.filter((each) => (tier === "full" || each.tier === tier)
    && (!prefixes.length || prefixes.some((prefix) => each.id.startsWith(prefix) || each.group === prefix)));
}

const traceEvents = (text) => text.split("\n").filter((line) => line.startsWith("learning-coach: {")).flatMap((line) => {
  try { return [JSON.parse(line.slice("learning-coach: ".length))]; } catch { return []; }
});

/** Spoken text that stops mid-sentence: a narration line whose last character ends no sentence. */
const SENTENCE_END = new Set([..."。！？…”’\"'）)」』.!?:：;；~～"]);
const SPOKEN = /(?:^|\.)(?:say|narration|summary|answer|learner_response|invitation)$/u;
export function cutNarration(value, path = "") {
  if (Array.isArray(value)) return value.flatMap((each) => cutNarration(each, `${path}[]`));
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, child]) => cutNarration(child, path ? `${path}.${key}` : key));
  if (typeof value !== "string" || !SPOKEN.test(path)) return [];
  const text = value.trim();
  const words = (text.match(/[\p{Script=Han}]/gu)?.length ?? 0) + text.split(/\s+/u).filter((each) => /[A-Za-z]/u.test(each)).length;
  if (words < 8 || SENTENCE_END.has(text.at(-1))) return [];
  return [{ path, tail: text.slice(-60) }];
}

/**
 * The same written math in either form: a/b or \frac{a}{b}, with or without the question's trailing "= ?" (the ink
 * says "3/4 + 1/6 = ?"; Gemini's faithful "3/4 + 1/6 = ?" and a converted "\frac{3}{4}+\frac{1}{6}" are both right).
 */
const normalizeLatex = (text) => String(text ?? "")
  .replace(/\\left|\\right|\s+/gu, "")
  .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/gu, "$1/$2")
  .replace(/=\?$/u, "");

/** Each expectation the case states, checked against the tool's structured output. */
/** A case's checkable results; `lesson` is the compiled lesson, when the case asks about its tasks. */
export function checkExpectations(expect, result, lesson) {
  if (!expect) return [];
  const meta = result?.structured_metadata ?? {};
  const failures = [];
  if (expect.lesson_disposition && (meta.lesson_disposition ?? "lesson") !== expect.lesson_disposition) {
    failures.push(`lesson_disposition ${meta.lesson_disposition ?? "lesson"} (expected ${expect.lesson_disposition})`);
  }
  if (expect.selection_kind && meta.selection_classification?.kind !== expect.selection_kind) {
    failures.push(`selection kind ${meta.selection_classification?.kind} (expected ${expect.selection_kind})`);
  }
  for (const [key, status] of Object.entries(expect.review_statuses ?? {})) {
    const found = meta.teach_review?.cards?.find((card) => card.key === key)?.status;
    if (found !== status) failures.push(`review ${key} ${found} (expected ${status})`);
  }
  if (expect.ink_latex && normalizeLatex(meta.teach_ink_to_math?.latex) !== normalizeLatex(expect.ink_latex)) {
    failures.push(`ink latex ${meta.teach_ink_to_math?.latex} (expected ${expect.ink_latex})`);
  }
  // Track C (OLL decision 0044): a practice task that asks for the card's own answer, typed after the card opens.
  if (expect.component_answer_task && !lesson?.lesson?.tasks?.some((task) => task.completion?.kind === "component_answer")) {
    failures.push("no practice task asks for the card's own answer (component_answer)");
  }
  return failures;
}

async function lessonFile(dir) {
  const oll = join(dir, "study", "oll");
  if (!existsSync(oll)) return undefined;
  const name = (await readdir(oll)).find((each) => each.endsWith(".octos-lesson.json") && !each.includes(".part-"));
  return name ? join(oll, name) : undefined;
}

/** One case's row from its saved output (also used to re-read a finished run). */
export async function caseRow(testCase, dir, elapsedMs, exitCode) {
  const stdout = existsSync(join(dir, "stdout.txt")) ? await readFile(join(dir, "stdout.txt"), "utf8") : "";
  const stderr = existsSync(join(dir, "stderr.txt")) ? await readFile(join(dir, "stderr.txt"), "utf8") : "";
  let result;
  try { result = JSON.parse(stdout.trim().split("\n").at(-1)); } catch { result = undefined; }
  const events = traceEvents(stderr);
  const calls = events.filter((each) => each.stage === "model-call" && each.status !== "started");
  const sum = (name) => calls.reduce((total, each) => total + (typeof each[name] === "number" ? each[name] : 0), 0);
  const scope = events.find((each) => each.stage === "lesson-plan-generation" && each.status === "started")?.component_scope;
  const offered = testCase.component ? scope?.picked?.some((each) => lineOf(each.component) === testCase.component) ?? false : undefined;
  const lesson = await lessonFile(dir);
  const lessonValue = lesson ? JSON.parse(await readFile(lesson, "utf8")) : undefined;
  const cut = [
    ...(lessonValue ? cutNarration(lessonValue) : []),
    ...(typeof result?.structured_metadata?.learner_response === "string" ? cutNarration({ learner_response: result.structured_metadata.learner_response }) : []),
  ];
  // A lesson request expects a lesson unless its case says otherwise: Coach may answer a failed reading with its own
  // clarify (IM-08 in the first Qwen run), which is a success of the tool but no lesson for the learner.
  const expect = testCase.tool === "oll_generate_lesson" ? { lesson_disposition: "lesson", ...testCase.expect } : testCase.expect;
  const expectationFailures = result?.success ? checkExpectations(expect, result, lessonValue) : [];
  return {
    id: testCase.id,
    group: testCase.group,
    tier: testCase.tier,
    tool: testCase.tool,
    ...(testCase.component ? { component: testCase.component, component_offered: offered, protocol: scope?.protocol ?? null } : {}),
    pass: result?.success === true && expectationFailures.length === 0,
    success: result?.success === true,
    error_code: result?.success ? null : result?.error_code ?? result?.structured_metadata?.error_code ?? (exitCode === 0 ? "NO_RESULT" : `EXIT_${exitCode}`),
    expectation_failures: expectationFailures,
    disposition: result?.structured_metadata?.lesson_disposition ?? null,
    elapsed_ms: elapsedMs,
    model_calls: calls.length,
    failed_calls: calls.filter((each) => each.status !== "completed").map((each) => `${each.label}:${each.error_code ?? each.status}`),
    finish_reasons: [...new Set(calls.map((each) => each.finish_reason).filter(Boolean))],
    prompt_tokens: sum("prompt_tokens"),
    output_tokens: sum("candidate_tokens"),
    thought_tokens: sum("thought_tokens"),
    rejections: events.filter((each) => each.stage === "lesson-plan-local-rejection")
      .map((each) => (typeof each.error === "object" && each.error ? `${each.error.code}: ${String(each.error.message ?? "").slice(0, 160)}` : String(each.error ?? "")).slice(0, 200)),
    cut_narration: cut,
  };
}

async function runCase(testCase, out) {
  const dir = join(out, "cases", testCase.id);
  await mkdir(dir, { recursive: true });
  const input = { turn_id: `pq-${testCase.id}`.replace(/[^A-Za-z0-9._-]/gu, "-"), ...testCase.input };
  if (testCase.image) {
    await copyFile(join(IMAGES, testCase.image), join(dir, "input.png"));
    input[testCase.media_field] = "input.png";
  }
  const env = { ...process.env, OCTOS_WORK_DIR: dir, OCTOS_SESSION_WORKSPACE: dir };
  const started = Date.now();
  const child = spawn(join(ROOT, "main"), [testCase.tool], { cwd: dir, env, stdio: ["pipe", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => { stdout += chunk; });
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.stdin.end(JSON.stringify(input));
  const exitCode = await new Promise((resolveExit, reject) => { child.on("close", resolveExit); child.on("error", reject); });
  const elapsed = Date.now() - started;
  await writeFile(join(dir, "stdout.txt"), stdout);
  await writeFile(join(dir, "stderr.txt"), stderr);
  return caseRow(testCase, dir, elapsed, exitCode);
}

async function run(opts) {
  if (typeof opts.out !== "string") throw new Error("run needs --out DIR");
  if (!existsSync(join(ROOT, "main"))) throw new Error("build Coach first (npm run build)");
  const out = resolve(opts.out);
  await mkdir(out, { recursive: true });
  const resultsPath = join(out, "results.jsonl");
  const done = new Set(existsSync(resultsPath)
    ? (await readFile(resultsPath, "utf8")).split("\n").filter(Boolean).map((line) => JSON.parse(line).id) : []);
  const selected = selectCases(loadCases(), { tier: opts.tier ?? "full", only: opts.only });
  const route = {
    provider: process.env.OCTOS_PROFILE_LLM_PROVIDER || process.env.OLL_PROVIDER || "vertex",
    model: process.env.OCTOS_PROFILE_LLM_MODEL || process.env.OLL_MODEL || "(Coach default)",
    started_at: new Date().toISOString(),
    tier: opts.tier ?? "full",
    ...(opts.only ? { only: opts.only } : {}),
    coach_version: JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version,
    // Non-secret request settings only: these change what the model is asked.
    settings: Object.fromEntries(["OLL_OPENAI_SCHEMA_IN_PROMPT", "OLL_OPENAI_REQUEST_OPTIONS", "OLL_THINKING_LEVEL", "OLL_TIMEOUT_MS", "OLL_TOTAL_TIMEOUT_MS", "OLL_MAX_TOKENS"]
      .filter((name) => process.env[name]).map((name) => [name, process.env[name]])),
  };
  if (!existsSync(join(out, "run.json"))) await writeFile(join(out, "run.json"), `${JSON.stringify(route, null, 2)}\n`);
  const queue = selected.filter((each) => !done.has(each.id));
  console.log(`${route.provider} ${route.model}: ${queue.length} of ${selected.length} cases to run`);
  const workers = Math.max(1, Number(opts.concurrency ?? 3));
  await Promise.all(Array.from({ length: workers }, async () => {
    while (queue.length) {
      const testCase = queue.shift();
      const row = await runCase(testCase, out);
      await writeFile(resultsPath, `${JSON.stringify(row)}\n`, { flag: "a" });
      const marks = [row.error_code, ...row.expectation_failures, row.cut_narration.length ? `${row.cut_narration.length} cut` : "", row.component_offered === false ? "component not offered" : ""].filter(Boolean);
      console.log(`${row.pass ? "pass" : "FAIL"} ${row.id} ${Math.round(row.elapsed_ms / 1000)}s ${row.model_calls} calls ${marks.join("; ")}`);
    }
  }));
  console.log(report(out));
}

const median = (values) => {
  if (!values.length) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const seconds = (ms) => (ms === undefined ? "-" : `${(ms / 1000).toFixed(0)} s`);

export function summarize(rows) {
  const valid = rows.filter((each) => each.component_offered !== false);
  const groups = {};
  for (const row of valid) {
    const group = groups[row.group] ??= { cases: 0, pass: 0, cut_lessons: 0, elapsed: [] };
    group.cases += 1;
    if (row.pass) group.pass += 1;
    if (row.pass && row.cut_narration.length) group.cut_lessons += 1;
    if (row.pass) group.elapsed.push(row.elapsed_ms);
  }
  const count = (values) => Object.entries(values.reduce((tally, value) => ({ ...tally, [value]: (tally[value] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  const passed = valid.filter((each) => each.pass);
  return {
    cases: rows.length,
    invalid_cases: rows.filter((each) => each.component_offered === false).map((each) => each.id),
    pass: passed.length,
    pass_rate: valid.length ? passed.length / valid.length : 0,
    clean_pass: passed.filter((each) => !each.cut_narration.length).length,
    lessons_with_cut_narration: passed.filter((each) => each.cut_narration.length).map((each) => each.id),
    median_pass_ms: median(passed.map((each) => each.elapsed_ms)),
    max_pass_ms: passed.length ? Math.max(...passed.map((each) => each.elapsed_ms)) : undefined,
    groups: Object.fromEntries(Object.entries(groups).map(([name, group]) => [name, { cases: group.cases, pass: group.pass, cut_lessons: group.cut_lessons, median_ms: median(group.elapsed) }])),
    error_codes: count(valid.filter((each) => !each.pass && each.error_code).map((each) => each.error_code)),
    expectation_failures: valid.filter((each) => each.expectation_failures.length).map((each) => `${each.id}: ${each.expectation_failures.join("; ")}`),
    rejections: count(valid.flatMap((each) => each.rejections.map((text) => text.split(":")[0]))),
    // A reply cut at the token limit is refused before its finish reason is logged: count it from the failed calls.
    truncated_calls: valid.filter((each) => each.finish_reasons.includes("MAX_TOKENS") || each.failed_calls.some((call) => call.endsWith("RESPONSE_TRUNCATED"))).length,
    tokens: { prompt: valid.reduce((t, e) => t + e.prompt_tokens, 0), output: valid.reduce((t, e) => t + e.output_tokens, 0), thought: valid.reduce((t, e) => t + e.thought_tokens, 0) },
    failed: valid.filter((each) => !each.pass).map((each) => `${each.id} (${each.error_code ?? each.expectation_failures.join("; ")})`),
  };
}

function readRows(dir) {
  const path = join(resolve(dir), "results.jsonl");
  return readFileSync(path, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
}

export function report(dir, baselineDir) {
  const rows = readRows(dir);
  const summary = summarize(rows);
  const runInfo = existsSync(join(dir, "run.json")) ? JSON.parse(readFileSync(join(dir, "run.json"), "utf8")) : {};
  const baseline = baselineDir ? summarize(readRows(baselineDir).filter((each) => rows.some((row) => row.id === each.id))) : undefined;
  const pct = (value) => `${(value * 100).toFixed(0)}%`;
  const lines = [
    `# Provider qualification: ${runInfo.provider ?? "?"} ${runInfo.model ?? ""}`,
    "",
    `Coach ${runInfo.coach_version ?? "?"}, tier ${runInfo.tier ?? "?"}, started ${runInfo.started_at ?? "?"}.${Object.keys(runInfo.settings ?? {}).length ? ` Settings: ${JSON.stringify(runInfo.settings)}.` : ""}`,
    "",
    "| | this run | baseline |",
    "|---|---|---|",
    `| passed | ${summary.pass}/${summary.cases - summary.invalid_cases.length} (${pct(summary.pass_rate)}) | ${baseline ? `${baseline.pass}/${baseline.cases - baseline.invalid_cases.length} (${pct(baseline.pass_rate)})` : "-"} |`,
    `| passed with no narration flagged as cut | ${summary.clean_pass} | ${baseline ? baseline.clean_pass : "-"} |`,
    `| median time of a passing case | ${seconds(summary.median_pass_ms)} | ${baseline ? seconds(baseline.median_pass_ms) : "-"} |`,
    `| calls cut at the token limit (cases) | ${summary.truncated_calls} | ${baseline ? baseline.truncated_calls : "-"} |`,
    "",
    "| group | cases | passed | flagged narration | median time |",
    "|---|---|---|---|---|",
    ...Object.entries(summary.groups).map(([name, group]) => `| ${name} | ${group.cases} | ${group.pass} | ${group.cut_lessons} | ${seconds(group.median_ms)} |`),
    "",
    `Failed: ${summary.failed.join(", ") || "none"}`,
    "",
    `Final error codes: ${summary.error_codes.map(([code, n]) => `${code} ×${n}`).join(", ") || "none"}`,
    "",
    `Validator rejections over all attempts (Coach retries after each): ${summary.rejections.map(([code, n]) => `${code} ×${n}`).join(", ") || "none"}`,
    "",
    // A heuristic: a cut sentence and a summary written as a phrase without a full stop look alike (qwen3.8-flash's
    // three flagged summaries were whole phrases). Read each flagged line before counting it as cut.
    `Narration flagged as stopping mid-sentence (read each before counting it as cut): ${summary.lessons_with_cut_narration.map((id) => { const row = rows.find((each) => each.id === id); return `${id} (${row.cut_narration.map((cut) => `…${cut.tail.slice(-24)}`).join(" | ")})`; }).join(", ") || "none"}`,
    "",
    `Expectations not met: ${summary.expectation_failures.join("; ") || "none"}`,
    ...(summary.invalid_cases.length ? ["", `Cases whose component Coach did not offer (fix the case file): ${summary.invalid_cases.join(", ")}`] : []),
  ];
  return lines.join("\n");
}

/** Recomputes every row of a run from its saved case outputs (after a change to these checks); keeps each case's time. */
async function rescore(dir) {
  const out = resolve(dir);
  const byId = new Map(loadCases().map((each) => [each.id, each]));
  const rows = [];
  for (const old of readRows(out)) {
    const testCase = byId.get(old.id);
    if (!testCase) throw new Error(`${old.id} is no longer in the case file`);
    rows.push(await caseRow(testCase, join(out, "cases", old.id), old.elapsed_ms, 0));
  }
  await writeFile(join(out, "results.jsonl"), rows.map((row) => `${JSON.stringify(row)}\n`).join(""));
  console.log(`rescored ${rows.length} cases`);
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const opts = options(rest);
  if (command === "run") return run(opts);
  if (command === "rescore") return rescore(opts._[0]);
  if (command === "report") {
    const dir = opts._[0];
    if (!dir) throw new Error("report needs a run directory");
    const text = report(resolve(dir), typeof opts.baseline === "string" ? resolve(opts.baseline) : undefined);
    await writeFile(join(resolve(dir), "REPORT.md"), `${text}\n`);
    await writeFile(join(resolve(dir), "summary.json"), `${JSON.stringify(summarize(readRows(dir)), null, 2)}\n`);
    console.log(text);
    return undefined;
  }
  console.error("usage: eval-provider.mjs run --out DIR [--tier core|full] [--only IDS] [--concurrency N] | report DIR [--baseline DIR]");
  process.exitCode = 2;
  return undefined;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
}
