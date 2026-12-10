import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { MOTION_CASES, NUMBER_LINE_CASES, OTHER_CASE_IDS, TRIAL_CASES, casesFromFile, numberLineInPart, numberLineLesson, lessonShownStates, pairPlan, recipesInPart, summarize } from "../scripts/eval-trial-recipe-speed.mjs";

test("trial-recipe cases pair motion requests with held-out requests from other subjects", async () => {
  const heldOut = new Set(JSON.parse(await readFile(new URL("../eval/subject-routing-heldout.json", import.meta.url), "utf8")).cases.map((item) => item.id));
  assert.equal(MOTION_CASES.length, OTHER_CASE_IDS.length);
  for (const id of OTHER_CASE_IDS) assert.ok(heldOut.has(id), id);
  assert.equal(new Set(MOTION_CASES.map((item) => item.id)).size, MOTION_CASES.length);
});

test("a cases file is read in file order, without expectations, near misses marked", async () => {
  const cases = casesFromFile(await readFile(new URL("../testsuite/fraction-dev-cases.json", import.meta.url), "utf8"));
  assert.equal(cases.length, 24);
  assert.deepEqual(cases.filter((item) => item.nearMiss).map((item) => item.id), ["FD-23", "FD-24"]);
  assert.ok(cases.every((item) => !("expect" in item) && /^(en-US|zh-CN)$/u.test(item.language)));
  assert.equal(cases.filter((item) => item.language === "zh-CN").length, 5);
  assert.throws(() => casesFromFile(JSON.stringify({ cases: [{ id: "A", prompt: "x" }, { id: "A", prompt: "y" }] })), /appears twice/);
  assert.throws(() => casesFromFile(JSON.stringify({ cases: [{ id: "A" }] })), /needs an id and a prompt/);
  assert.throws(() => casesFromFile(JSON.stringify({ cases: [] })), /no cases/);
});

test("a first part built by the motion builder is recognised", () => {
  const part = (writes) => ({ steps: [{ beats: [{ actions: writes }] }] });
  assert.deepEqual(recipesInPart(part([{ do: "write", as: "v1-track", kind: "geometry", content: { points: [{ as: "start" }, { as: "object" }] } }])), ["constant_speed_motion"]);
  assert.deepEqual(recipesInPart(part([{ do: "write", as: "v1", kind: "plot", content: {} }])), []);
});

test("the summary splits motion and other requests", () => {
  const row = (pair, kind, arm, ms, recipes = []) => ({ pair, kind, arm, outcome: "first_playable", first_playable_ms: ms, prompt_tokens: 100, recipes });
  const summary = summarize([row(0, "motion", "baseline", 9000), row(0, "motion", "candidate", 9200, ["constant_speed_motion"]), row(1, "other", "baseline", 8000), row(1, "other", "candidate", 7900)]);
  assert.equal(summary.motion.paired_difference_ms.median, 200);
  assert.equal(summary.other.paired_difference_ms.median, -100);
  assert.equal(summary.all.candidate_used_trial_recipe, 1);
});

test("the number line trial has its own fitting requests, and its card is recognised", () => {
  assert.equal(NUMBER_LINE_CASES.length, OTHER_CASE_IDS.length);
  assert.deepEqual(Object.keys(TRIAL_CASES), ["constant_speed_motion", "number_line", "extensions_switch_on", "solid_3d"]);
  assert.deepEqual(MOTION_CASES, TRIAL_CASES.constant_speed_motion);
  const part = { steps: [{ beats: [{ actions: [{ do: "write", as: "v1", kind: "number_line", content: { range: { min: 0, max: 1 } } }] }] }] };
  assert.deepEqual(recipesInPart(part), ["number_line"]);
  // OLL's buildSolid objects (no colour, no label) are the solids recipe; cube_with_section's teal cube is not.
  const scene = (object) => ({ steps: [{ beats: [{ actions: [{ do: "write", as: "v1", kind: "scene3d", content: { objects: [object] } }] }] }] });
  assert.deepEqual(recipesInPart(scene({ as: "solid", kind: "cone", radius: 1, height: 2 })), ["solid_3d"]);
  assert.deepEqual(recipesInPart(scene({ as: "solid", kind: "box", label: "正方体", color: "teal" })), []);
});

test("a first part's number line is summarised for judging quality", () => {
  const part = { lesson: { variables: [{ as: "number_02", min: 0, max: 1, initial: 0.75, control: { kind: "slider", step: 0.25 } }] },
    steps: [{ beats: [{ actions: [{ do: "write", as: "v1", kind: "number_line", content: {
      range: { min: -1, max: 3 }, ticks: { step: 1, subdivisions: 4 },
      points: [{ as: "start", value: 0 }, { as: "end", value: 0.75 }], jumps: [{ as: "move", from: "start", by: 0.75, hops: true }],
      bindings: [{ target: "move.by", expression: "number_02" }],
    } }] }] }] };
  assert.deepEqual(numberLineInPart(part), {
    span: 4, range: { min: -1, max: 3 }, subdivisions: 4, step: 1, hops: true, by: 0.75, start: 0, end: 0.75,
    start_slider: null, change_slider: { min: 0, max: 1, initial: 0.75, step: 0.25 },
  });
  assert.equal(numberLineInPart({ steps: [] }), undefined);
});

// The number line judge (hard and soft checks, set before run 5).
const { judgeNumberLine, numberLineStates, slipVerdict, NUMBER_LINE_QUALITY_CASES, TRIAL_QUALITY_CASES } = await import("../scripts/eval-trial-recipe-speed.mjs");
const lineLesson = ({ range = { min: -4, max: 4 }, ticks = { step: 1 }, start = 3, change = -5, changeRange = [-5, 0], animations = [], tasks = [], latentEnd = false } = {}) => ({
  content: {
    range, ticks,
    points: [{ as: "start", value: start, label: "起点" }, { as: "end", value: start + change, label: "终点", ...(latentEnd ? { shown: "when_emphasized" } : {}) }],
    jumps: [{ as: "move", from: "start", by: change, hops: true }],
    bindings: [{ target: "start.value", expression: "number_01" }, { target: "end.value", expression: "(number_01)+(number_02)" }, { target: "move.by", expression: "number_02" }],
  },
  variables: [{ as: "number_01", initial: start, min: start - 1, max: start + 1 }, { as: "number_02", initial: change, min: changeRange[0], max: changeRange[1] }],
  tasks, animations,
});

test("number line states combine each variable's starting, animated and target values", () => {
  const states = numberLineStates(lineLesson({ animations: [["number_02", -4]], tasks: [{ completion: { kind: "expression_target", expression: "number_01", value: 2 } }] }));
  assert.deepEqual(states.map((state) => [state.start, state.end]), [[3, -2], [3, -1], [2, -3], [2, -2]]);
});

test("the judge passes a correct line and names each hard miss", () => {
  const item = { expect: { values: [3, -2], change: -5, integer: true } };
  assert.deepEqual(judgeNumberLine(item, lineLesson()), { hard: [], soft: [] });
  // The numerator mistake of run 4: 3/4 drawn as 3.
  assert.match(judgeNumberLine({ expect: { values: [0.75], parts: 4 } }, lineLesson({ range: { min: -1, max: 5 }, ticks: { step: 1, subdivisions: 4 }, start: 0, change: 3, changeRange: [0, 3] })).hard.join(), /wrong value: 0\.75 is never shown/);
  assert.match(judgeNumberLine(item, lineLesson({ changeRange: [-5, -4], change: -4 })).hard.join(), /cannot reach -5|wrong value/);
  // A point stopped between ticks has no number under it.
  assert.match(judgeNumberLine({ expect: {} }, lineLesson({ animations: [["number_02", -4.5]] })).hard.join(), /unreadable: end at -1\.5/);
  // A fourth under "major" labels is unlabelled: a point there is unreadable, as the learner sees it.
  assert.match(judgeNumberLine({ expect: {} }, lineLesson({ ticks: { step: 1, subdivisions: 4 }, start: 0, change: 0.75, changeRange: [0, 1] })).hard.join(), /unreadable: end at 0\.75/);
  // A hidden end is not judged for readability; it is kept back on purpose.
  assert.deepEqual(judgeNumberLine({ expect: {} }, lineLesson({ ticks: { step: 1, subdivisions: 4 }, start: 0, change: 0.75, changeRange: [0, 1], latentEnd: true })).hard, []);
  // In range but off the slider's grid: a slider from −5 stepping by 2 reaches −5, −3, −1 … never −4.
  const offGrid = lineLesson({ changeRange: [-5, 5] });
  offGrid.variables[1].control = { step: 2 };
  assert.match(judgeNumberLine({ expect: { change: -4 } }, offGrid).hard.join(), /cannot reach -4/);
  assert.deepEqual(judgeNumberLine({ expect: { change: -5 } }, offGrid).hard, []);
  assert.match(judgeNumberLine(item, { error: "boom" }).hard.join(), /compile error/);
  assert.deepEqual(judgeNumberLine(item, undefined).hard, ["no number line"]);
});

test("width, hops and parts are soft", () => {
  const { hard, soft } = judgeNumberLine({ expect: { values: [3, -2], change: -5, integer: true, parts: 2 } }, lineLesson({ range: { min: -20, max: 20 } }));
  assert.deepEqual(hard, []);
  assert.deepEqual(soft, ["1 parts, not 2", "40 units wide"]);
});

test("quality cases are written before the run: every held-out case expects values, near misses are read by hand", () => {
  assert.equal(TRIAL_QUALITY_CASES.number_line, NUMBER_LINE_QUALITY_CASES);
  for (const item of NUMBER_LINE_QUALITY_CASES) assert.ok(item.nearMiss || item.expect?.values?.length, item.id);
  for (const item of NUMBER_LINE_CASES) assert.ok(item.expect?.values?.length, item.id);
  assert.equal(new Set([...NUMBER_LINE_CASES, ...NUMBER_LINE_QUALITY_CASES].map((item) => item.id)).size, 24);
});

test("speed is summarized over the pairs only; quality rows are summarized apart", () => {
  const row = (pair, arm, kind, ms, extra = {}) => ({ pair, arm, kind, case: `C-${pair}`, outcome: "first_playable", first_playable_ms: ms, prompt_tokens: 1, ...extra });
  const summary = summarize([
    row(0, "baseline", "motion", 1000), row(0, "candidate", "motion", 1100, { quality: { hard: [], soft: [] } }),
    row(1, "candidate", "quality", 99999, { quality: { hard: ["wrong value: 0.75 is never shown"], soft: [] } }),
    row(2, "candidate", "near_miss", 5000, { recipes: ["number_line"] }),
  ]);
  assert.equal(summary.all.p50_first_playable_ms.candidate, 1100);
  assert.equal(summary.quality.judged, 2);
  assert.equal(summary.quality.hard_pass, 1);
  assert.deepEqual(summary.quality.hard_misses, [{ case: "C-1", hard: ["wrong value: 0.75 is never shown"] }]);
  assert.deepEqual(summary.quality.near_misses_for_review, [{ case: "C-2", recipes: ["number_line"] }]);
});

test("a decimal question labelled in fractions is a hard miss; decimal labels pass", () => {
  const lesson = lineLesson({ range: { min: -1, max: 2 }, ticks: { step: 1, subdivisions: 10, labels: "all" }, start: 0.5, change: 0.3, changeRange: [0, 1] });
  const item = { expect: { values: [0.5, 0.8], parts: 10, format: "decimal" } };
  assert.deepEqual(judgeNumberLine(item, lesson).hard, ["labels as fractions, the question writes decimals"]);
  lesson.content.ticks.format = "decimal";
  assert.deepEqual(judgeNumberLine(item, lesson), { hard: [], soft: [] });
});

test("the slip rule: no miss passes, one miss is read by hand, two misses or a repeated request fail", () => {
  const row = (id, hard = []) => ({ case: id, quality: { hard, soft: [] } });
  assert.equal(slipVerdict([row("NL-01"), row("NL-02")]).result, "pass");
  assert.equal(slipVerdict([row("NL-01", ["x"]), row("NL-02")]).result, "review");
  assert.equal(slipVerdict([row("NL-01", ["x"]), row("NL-02", ["y"])]).result, "fail");
  assert.match(slipVerdict([row("NL-11", ["x"]), row("NL-11", ["x"])]).reason, /same request missed more than once: NL-11/);
});

// The harness end to end, against a stub build that talks like Coach: one model call, one raw reply,
// an outline of two sections, the first part (a compiled number line), then first playable.
test("the harness runs pairs and quality cases, keeps raw replies, judges each case, and reports what did not run", async () => {
  const { mkdtemp, writeFile, mkdir, readdir } = await import("node:fs/promises");
  const { execFile } = await import("node:child_process");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const dir = await mkdtemp(join(tmpdir(), "harness-smoke-"));
  const part = {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "zh-CN", title: "数轴", goals: ["看"], variables: [
      { as: "number_01", initial: 35, min: 30, max: 40, label: "起点" }, { as: "number_02", initial: 40, min: 0, max: 100, label: "移动" },
    ] },
    steps: [{ key: "s", purpose: "看", beats: [{ key: "b", say: "看。", actions: [{ do: "write", as: "line", kind: "number_line", role: "main_visual", place: { relation: "new_region" }, content: {
      range: { min: 0, max: 141 }, ticks: { step: 5, subdivisions: 1, labels: "major" },
      points: [{ as: "start", value: 35, label: "起点" }, { as: "end", value: 75, label: "终点" }],
      jumps: [{ as: "move", from: "start", by: 40, hops: true }],
      bindings: [{ target: "start.value", expression: "number_01" }, { target: "end.value", expression: "(number_01)+(number_02)" }, { target: "move.by", expression: "number_02" }],
    } }] }] }],
    close: { summary: "完。", focus: ["line"] },
  };
  await writeFile(join(dir, "part.json"), JSON.stringify(part));
  await writeFile(join(dir, "main"), `
    const { mkdirSync, copyFileSync, appendFileSync } = await import("node:fs");
    let input = ""; process.stdin.on("data", (chunk) => { input += chunk; });
    process.stdin.on("end", () => {
      const { turn_id } = JSON.parse(input);
      appendFileSync(${JSON.stringify(join(dir, "inputs.jsonl"))}, input.trim() + "\\n");
      const dir = process.env.OCTOS_WORK_DIR + "/study/oll"; mkdirSync(dir, { recursive: true });
      const path = dir + "/" + turn_id + ".part-001.octos-lesson.json"; copyFileSync(${JSON.stringify(join(dir, "part.json"))}, path);
      const say = (line) => process.stderr.write(line + "\\n");
      say('learning-coach: {"stage":"model-call","status":"started"}');
      say('learning-coach: raw stub lesson-plan-bootstrap content: {"numbers":[35,40]}');
      say('learning-coach: {"stage":"lesson-plan-outline-ready","status":"completed","sections":2}');
      say(JSON.stringify({ type: "artifact", path }));
      say('learning-coach: {"stage":"lesson-prefix-published","status":"completed"}');
      setInterval(() => {}, 1000);
    });
  `);
  await writeFile(join(dir, "profile.json"), JSON.stringify({ config: { llm: { primary: { family_id: "stub", model_id: "stub-1", route: { api_key_env: "STUB_KEY" } } }, env_vars: { STUB_KEY: "x" } } }));
  const script = fileURLToPath(new URL("../scripts/eval-trial-recipe-speed.mjs", import.meta.url));
  const run = (calls, out) => new Promise((done, fail) => execFile(process.execPath, [script, "--stub-build-no-scores", "--build", dir, "--recipes", "number_line", "--octos-profile", join(dir, "profile.json"), "--pairs", "2", "--max-calls", String(calls), "--out", out],
    { timeout: 60000 }, (error) => (error ? fail(error) : done())));
  await run(100, join(dir, "full.json"));
  const full = JSON.parse(await readFile(join(dir, "full.json"), "utf8"));
  assert.equal(full.rows.length, 4 + NUMBER_LINE_QUALITY_CASES.length + 4, "2 pairs, every quality case once, and near misses on the baseline arm too");
  assert.equal(full.summary.all.complete_pairs, 2);
  assert.equal(full.summary.not_run, undefined);
  const raw = (await readdir(full.work_dir)).filter((name) => name.endsWith(".raw-model.txt"));
  assert.equal(raw.length, full.rows.length, "every run keeps its raw reply");
  assert.match(await readFile(join(full.work_dir, raw[0]), "utf8"), /lesson-plan-bootstrap content/);
  const nl15 = full.rows.find((row) => row.case === "NL-15");
  assert.deepEqual(nl15.quality, { hard: [], soft: [] });
  assert.equal(nl15.sections, 2);
  const nl11 = full.rows.find((row) => row.case === "NL-11");
  assert.match(nl11.quality.hard.join(), /wrong value: 0\.3 is never shown/);
  assert.equal(nl11.quality.review, "later sections not judged: read by hand");
  assert.equal(full.summary.quality.near_misses_for_review.length, 4);
  // Near misses run on both arms; a candidate one that draws a number line is checked and read by hand.
  const nearMisses = full.rows.filter((row) => row.kind === "near_miss");
  assert.equal(nearMisses.filter((row) => row.arm === "baseline").length, 4);
  assert.ok(nearMisses.filter((row) => row.arm === "candidate").every((row) => row.quality?.review === "near miss drew the trial's visual: read by hand"));
  // A probe: only the named cases, candidate arm only, no speed pairs.
  await new Promise((done, fail) => execFile(process.execPath, [script, "--stub-build-no-scores", "--build", dir, "--recipes", "number_line", "--octos-profile", join(dir, "profile.json"), "--pairs", "0", "--cases", "NL-03,NM-01", "--quality-repeats", "2", "--max-calls", "20", "--out", join(dir, "probe.json")],
    { timeout: 60000 }, (error) => (error ? fail(error) : done())));
  const probe = JSON.parse(await readFile(join(dir, "probe.json"), "utf8"));
  assert.deepEqual(probe.rows.map((row) => [row.case, row.arm]), [["NL-03", "candidate"], ["NM-01", "candidate"], ["NL-03", "candidate"], ["NM-01", "candidate"]]);
  // A diagnostic: a file's cases in file order, both arms, the near miss marked, nothing judged.
  await writeFile(join(dir, "cases.json"), JSON.stringify({ cases: [{ id: "D-01", language: "en-US", kind: "question", prompt: "Where is 3/4?" }, { id: "D-02", language: "zh-CN", near_miss: true, prompt: "比一比" }] }));
  await new Promise((done, fail) => execFile(process.execPath, [script, "--stub-build-no-scores", "--build", dir, "--recipes", "number_line", "--octos-profile", join(dir, "profile.json"), "--pairs", "0", "--cases-file", join(dir, "cases.json"), "--both-arms", "--max-calls", "20", "--out", join(dir, "file.json")],
    { timeout: 60000 }, (error) => (error ? fail(error) : done())));
  const fromFile = JSON.parse(await readFile(join(dir, "file.json"), "utf8"));
  assert.deepEqual(fromFile.rows.map((row) => [row.case, row.kind, row.arm]), [["D-01", "quality", "baseline"], ["D-01", "quality", "candidate"], ["D-02", "near_miss", "candidate"], ["D-02", "near_miss", "baseline"]]);
  assert.ok(fromFile.rows.every((row) => !row.quality?.hard.length), "no expectations, so nothing is judged");
  assert.equal(fromFile.rows.find((row) => row.case === "D-02" && row.arm === "candidate").quality.review, "near miss drew the trial's visual: read by hand");
  assert.equal(fromFile.trial_recipes, "number_line");
  // An empty or missing path is refused, never a run of the recipes' own cases.
  for (const tail of [["--cases-file", ""], ["--cases-file"], ["--cases-file", "--both-arms"]]) {
    await assert.rejects(new Promise((done, fail) => execFile(process.execPath, [script, "--stub-build-no-scores", "--build", dir, "--recipes", "number_line", "--octos-profile", join(dir, "profile.json"), "--pairs", "0", "--max-calls", "20", ...tail],
      { timeout: 60000 }, (error, _stdout, stderr) => (error ? fail(new Error(stderr)) : done()))), /--cases-file needs a path/);
  }
  // Jev scores (Phase 2A): asked once per case, and both arms of the case get the same answer. Stub scores here: no call.
  await writeFile(join(dir, "pairs.json"), JSON.stringify({ cases: [{ id: "G-01", language: "en-US", prompt: "Votes: 7, 5, 8. Which won?" }, { id: "G-02", language: "en-US", prompt: "Solve x > 4 on a line." }] }));
  await writeFile(join(dir, "scores.json"), JSON.stringify({ "G-01": { bar_chart: 0.9, none: 0.1 }, "*": { number_line_solution: 1 } }));
  await writeFile(join(dir, "inputs.jsonl"), "");
  await new Promise((done, fail) => execFile(process.execPath, [script, "--baseline-build", dir, "--build", dir, "--recipes", "number_line", "--octos-profile", join(dir, "profile.json"), "--pair-cases-file", join(dir, "pairs.json"), "--jev-stub-scores", join(dir, "scores.json"), "--pairs", "4", "--quality-repeats", "0", "--max-calls", "20", "--out", join(dir, "jev.json")],
    { timeout: 60000 }, (error, _stdout, stderr) => (error ? fail(new Error(stderr)) : done())));
  const withJev = JSON.parse(await readFile(join(dir, "jev.json"), "utf8"));
  assert.deepEqual([withJev.jev_model, withJev.jev_calls], ["stub", 2], "one Jev answer per case");
  assert.deepEqual(withJev.rows.map((row) => [row.case, row.arm]), [["G-01", "baseline"], ["G-01", "candidate"], ["G-02", "baseline"], ["G-02", "candidate"], ["G-01", "candidate"], ["G-01", "baseline"], ["G-02", "candidate"], ["G-02", "baseline"]]);
  const sent = (await readFile(join(dir, "inputs.jsonl"), "utf8")).trim().split("\n").map((line) => JSON.parse(line));
  assert.equal(sent.length, 8);
  for (const input of sent) {
    assert.deepEqual(input.component_scores, input.learner_request.startsWith("Votes") ? { bar_chart: 0.9, none: 0.1 } : { number_line_solution: 1 });
  }
  assert.deepEqual(withJev.rows.find((row) => row.case === "G-01").jev, { scores: { bar_chart: 0.9, none: 0.1 } });
  // A budget too small for the plan is reported, never passed over.
  await run(3, join(dir, "short.json"));
  const short = JSON.parse(await readFile(join(dir, "short.json"), "utf8"));
  assert.match(short.summary.not_run.join(), /did not run \(budget 3 calls\)/);
});

// Review of #63: which actions reveal a point shown only when emphasized is the runtime's choice, and the
// judge must follow it. Both lessons below are valid OLL (they normalize), with a visible start at 0 and an
// end at 0.75 shown only when emphasized: pointing at the end leaves it hidden in playback; emphasizing
// it shows it; emphasis "none" hides it again.
const hiddenEndLesson = (extra) => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "zh-CN", title: "3/4", goals: ["找 3/4"], variables: [{ as: "n1", initial: 0, min: 0, max: 1, label: "起点" }, { as: "n2", initial: 0.75, min: 0, max: 1, label: "移动" }] },
  steps: [{ key: "s", purpose: "看", beats: [
    { key: "b", say: "看数轴。", actions: [{ do: "write", as: "line", kind: "number_line", role: "main_visual", place: { relation: "new_region" }, content: {
      range: { min: -1, max: 2 }, ticks: { step: 1, subdivisions: 4, labels: "all" },
      points: [{ as: "start", value: 0, label: "起点" }, { as: "end", value: 0.75, label: "终点", shown: "when_emphasized" }],
      jumps: [{ as: "move", from: "start", by: 0.75, hops: true }],
      bindings: [{ target: "start.value", expression: "n1" }, { target: "end.value", expression: "n1 + n2" }, { target: "move.by", expression: "n2" }],
    } }] },
    { key: "c", say: "终点在这里。", actions: extra },
  ] }],
  close: { summary: "完。", focus: ["line"] },
});
const hiddenEndCase = { expect: { values: [0.75], parts: 4 } };

test("the lessons used for reveals are valid OLL", async () => {
  const { normalizeAuthoringLesson } = await import("octos-lesson-language");
  for (const extra of [[{ do: "point", target: "line#end" }], [{ do: "emphasize", target: "line#end", emphasis: "focus" }]]) {
    assert.ok(normalizeAuthoringLesson(hiddenEndLesson(extra), { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" }).length > 0);
  }
});

test("pointing at a hidden end leaves it hidden: 3/4 is never shown", () => {
  assert.match(judgeNumberLine(hiddenEndCase, numberLineLesson(hiddenEndLesson([{ do: "point", target: "line#end" }]))).hard.join(), /wrong value: 0\.75 is never shown/);
  assert.match(judgeNumberLine(hiddenEndCase, numberLineLesson(hiddenEndLesson([{ do: "focus", targets: ["line#end"], intent: "看终点" }]))).hard.join(), /0\.75 is never shown/);
});

test("emphasizing a hidden end shows it; emphasis none hides it again", () => {
  assert.deepEqual(judgeNumberLine(hiddenEndCase, numberLineLesson(hiddenEndLesson([{ do: "emphasize", target: "line#end", emphasis: "focus" }]))).hard, []);
  const line = numberLineLesson(hiddenEndLesson([{ do: "emphasize", target: "line#end", emphasis: "focus" }, { do: "emphasize", target: "line#end", emphasis: "none" }]));
  assert.deepEqual(line.sequence, [{ kind: "reveal", part: "end" }, { kind: "hide", part: "end" }]);
  assert.deepEqual(lessonShownStates(line).map((state) => Object.keys(state).sort().join(",")), ["start", "end,start", "start"]);
});

test("the recipes a part used tell a comparison from a start plus a move (decision 0016)", () => {
  const part = (points) => ({ steps: [{ beats: [{ actions: [{ do: "write", kind: "number_line", content: { points: points.map((as) => ({ as })) } }] }] }] });
  assert.deepEqual(recipesInPart(part(["first", "second"])), ["number_line_compare"]);
  assert.deepEqual(recipesInPart(part(["start", "end"])), ["number_line"]);
  const solution = part([]);
  solution.steps[0].beats[0].actions[0].content.intervals = [{ as: "set", from: -2, to: null }];
  assert.deepEqual(recipesInPart(solution), ["number_line_solution"]);
  assert.deepEqual(recipesInPart(part(["lower", "middle", "upper", "number"])), ["number_line_rounding"]);
  // Decision 0017: a start and end with two or more jumps is the line in steps; one jump is the number line.
  const withJumps = (count) => {
    const line = part(["start", "end"]);
    line.steps[0].beats[0].actions[0].content.jumps = ["move", "move2", "move3"].slice(0, count).map((as) => ({ as, from: 0, by: 1 }));
    return line;
  };
  assert.deepEqual(recipesInPart(withJumps(1)), ["number_line"]);
  assert.deepEqual(recipesInPart(withJumps(2)), ["number_line_steps"]);
  assert.deepEqual(recipesInPart(withJumps(3)), ["number_line_steps"]);
  // Phase 2B-5: once `number_line` is retired, the one-move line is the line in steps with one move.
  assert.deepEqual(recipesInPart(withJumps(1), { oneMove: "number_line_steps" }), ["number_line_steps"]);
  assert.deepEqual(recipesInPart(part(["start"]), { oneMove: "number_line_steps" }), ["number_line"]);
});

test("this build draws a one-move line with the steps line; the kill switch brings back the number line (Phase 2B-5)", async () => {
  const { oneMoveRecipe } = await import("../scripts/eval-trial-recipe-speed.mjs");
  const root = new URL("..", import.meta.url).pathname;
  assert.equal(await oneMoveRecipe(root, {}), "number_line_steps");
  assert.equal(await oneMoveRecipe(root, { LEARNING_COACH_ROUTE_B: "0" }), "number_line");
  assert.equal(await oneMoveRecipe("/nonexistent-build", {}), "number_line");
});


test("a run offering several recipes runs every recipe's quality cases (run 9 ran only the first recipe's)", async () => {
  const { qualityCasesFor } = await import("../scripts/eval-trial-recipe-speed.mjs");
  const ids = qualityCasesFor("number_line, number_line_compare,number_line_solution,number_line_rounding").map((item) => item.id);
  for (const prefix of ["NL-", "NM-", "CMP-", "SOL-", "RND-"]) assert.ok(ids.some((id) => id.startsWith(prefix)), prefix);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(qualityCasesFor("constant_speed_motion"), []);
});

test("speed is judged separately for requests the recipe fits and requests it does not (owner, 2026-11-12)", async () => {
  const { summarize, speedVerdict, firstCallThoughts } = await import("../scripts/eval-trial-recipe-speed.mjs");
  const row = (pair, kind, arm, ms, thoughts) => ({ pair, kind, arm, case: "x", outcome: "first_playable", first_playable_ms: ms, prompt_tokens: 1, first_call_thoughts: thoughts });
  // Fitting requests 3 s faster, other requests 2 s slower: one median over both would pass at -0.5 s.
  const rows = [
    row(0, "motion", "baseline", 10000, 0), row(0, "motion", "candidate", 7000, 0),
    row(1, "other", "baseline", 8000, 0), row(1, "other", "candidate", 10000, 500),
  ];
  const summary = summarize(rows);
  assert.equal(summary.speed_wall_clock.result, "fail");
  assert.match(summary.speed_wall_clock.reason, /other requests \+2000 ms/);
  assert.deepEqual(summary.other.thinking_turns, { baseline: "0/1", candidate: "1/1" });
  // A group the run leaves out is not judged; a planned group with no complete pairs makes it incomplete.
  assert.equal(speedVerdict({ motion: summary.motion, other: { complete_pairs: 0 } }, ["fitting"]).result, "pass");
  assert.equal(speedVerdict({ motion: summary.motion, other: { complete_pairs: 0 } }).result, "incomplete");
  // A quality-only run (no speed pairs, like run 11b) gives no speed verdict, never a pass.
  assert.equal(summarize([]).speed.result, "not judged");
  assert.equal(summarize([{ pair: 0, kind: "solution", arm: "candidate", case: "SOL-01", outcome: "first_playable", first_playable_ms: 1, quality: { hard: [], soft: [] } }]).speed.result, "not judged");
  // A third arm is summarised against the same baseline.
  const three = summarize([...rows, { ...row(1, "other", "previous", 12000, 900) }]);
  assert.equal(three.previous.other.paired_difference_ms.median, 4000);
  assert.equal(firstCallThoughts('x "label":"lesson-plan-bootstrap" "usageMetadata":{"thoughtsTokenCount":12}\nx "label":"lesson-plan-bootstrap" "usageMetadata":{"thoughtsTokenCount":690}\n'), 690);
});

test("a planned group whose candidate runs failed makes the speed verdict incomplete, never a pass (review of #73)", async () => {
  const { summarize } = await import("../scripts/eval-trial-recipe-speed.mjs");
  const ok = (pair, kind, arm, ms) => ({ pair, kind, arm, case: "x", outcome: "first_playable", first_playable_ms: ms, prompt_tokens: 1 });
  const summary = summarize([
    ok(0, "motion", "baseline", 10000), ok(0, "motion", "candidate", 7000),
    ok(1, "other", "baseline", 8000), { pair: 1, kind: "other", arm: "candidate", case: "x", outcome: "call_cap", first_playable_ms: null },
  ]);
  assert.deepEqual(summary.speed_wall_clock, { result: "incomplete", reason: "no complete other pairs" });
  // The revised gate (generated tokens) keeps the rule: a planned group with no complete pair is incomplete.
  assert.equal(summarize([
    { ...ok(0, "motion", "baseline", 10000), generated_tokens: 900 }, { ...ok(0, "motion", "candidate", 7000), generated_tokens: 800 },
    { ...ok(1, "other", "baseline", 8000), generated_tokens: 900 }, { pair: 1, kind: "other", arm: "candidate", case: "x", outcome: "call_cap", first_playable_ms: null },
  ]).speed.result, "incomplete");
  // An other-only run plans only the other group.
  assert.equal(summarize([ok(0, "other", "baseline", 8000), ok(0, "other", "candidate", 8200)]).speed_wall_clock.result, "pass");
});

test("other-only runs skip the quality cases unless asked (review of #73)", async () => {
  const { qualityRepeats } = await import("../scripts/eval-trial-recipe-speed.mjs");
  assert.equal(qualityRepeats(undefined, true), 0);
  assert.equal(qualityRepeats(undefined, false), 1);
  assert.equal(qualityRepeats("2", true), 2);
});

test("the function-plot options: plot cases are judged by the plot judge, and the options used are reported", async () => {
  const { PLOT_CASES, TRIAL_QUALITY_CASES, qualityCasesFor, recipesInPart, summarize } = await import("../scripts/eval-trial-recipe-speed.mjs");
  assert.equal(TRIAL_QUALITY_CASES.function_plot_extensions, PLOT_CASES);
  assert.deepEqual(PLOT_CASES.map((item) => item.id), Array.from({ length: 17 }, (_, index) => `PJ-${String(index + 1).padStart(2, "0")}`));
  assert.ok(PLOT_CASES.every((item) => item.judge === "plot" && item.prompt && item.expect));
  assert.deepEqual(PLOT_CASES.filter((item) => item.nearMiss).map((item) => item.id), ["PJ-15", "PJ-16"]);
  const ids = qualityCasesFor("number_line_steps,function_plot_extensions").map((item) => item.id);
  assert.equal(ids.length, 24);
  assert.deepEqual([ids[0], ids[6], ids[7], ids[23]], ["ST-01", "ST-07", "PJ-01", "PJ-17"]);
  const plot = (content) => ({ steps: [{ beats: [{ actions: [{ do: "write", as: "v1", kind: "plot", content }] }] }] });
  assert.deepEqual(recipesInPart(plot({ points: [{ as: "mark-vertex" }], guides: [{ as: "mark-axis" }] })), ["plot_marks"]);
  assert.deepEqual(recipesInPart(plot({ curves: [{ as: "piece-1", series: "f" }, { as: "piece-2", series: "f" }] })), ["plot_pieces"]);
  assert.deepEqual(recipesInPart(plot({ intervals: [{ as: "domain-1", axis: "x" }, { as: "range-1", axis: "y" }] })), ["plot_domain_range"]);
  assert.deepEqual(recipesInPart(plot({ points: [{ as: "A" }], curves: [{ as: "f" }] })), []);
  // Near misses judged on the baseline arm are reported beside the candidate's, never counted in the verdict.
  const row = (arm, hard) => ({ pair: 0, case: "PJ-15", kind: "near_miss", arm, outcome: "first_playable", recipes: [], quality: { hard, soft: [] } });
  const summary = summarize([row("baseline", ["no plot"]), row("candidate", [])]);
  assert.equal(summary.quality.judged, 1);
  assert.deepEqual(summary.quality.near_miss_baseline, [{ case: "PJ-15", recipes: [], hard: ["no plot"] }]);
});

test("the harness keeps each rejected part's reason and stops a lesson at the calls it is given", async () => {
  const { mkdtemp, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { runTool } = await import("../scripts/eval-shadow-speed.mjs");
  const build = await mkdtemp(join(tmpdir(), "fake-coach-"));
  // A fake Coach: two calls, one rejection between them, then a published prefix (or a third call).
  const line = (entry) => `process.stderr.write(${JSON.stringify(`learning-coach: ${JSON.stringify(entry)}\n`)});`;
  const script = (calls) => [
    ...Array.from({ length: calls }, (_, index) => [
      line({ stage: "model-call", status: "started" }),
      ...(index === 0 ? [line({ stage: "lesson-plan-local-rejection", label: "lesson-plan-section", error: { code: "LESSON_PLAN_EXPRESSION", message: "unsupported formula name 'a'" } })] : []),
    ]).flat(),
    line({ stage: "lesson-prefix-published" }),
    "process.stdin.resume(); setTimeout(() => process.exit(0), 50);",
  ].join("\n");
  await writeFile(join(build, "main"), script(2));
  const two = await runTool({ build, input: {}, env: process.env, maxCalls: 3 });
  assert.equal(two.outcome, "first_playable");
  assert.deepEqual(two.rejections, ["lesson-plan-section: LESSON_PLAN_EXPRESSION unsupported formula name 'a'"]);
  await writeFile(join(build, "main"), script(4));
  assert.equal((await runTool({ build, input: {}, env: process.env, maxCalls: 3 })).outcome, "call_cap");
  assert.equal((await runTool({ build, input: {}, env: process.env, maxCalls: 4 })).outcome, "first_playable");
});

test("a both-arms run reports lessons, judge passes, calls and seconds per arm", async () => {
  const { summarize } = await import("../scripts/eval-trial-recipe-speed.mjs");
  const row = (arm, calls, ms, hard, rejections) => ({ pair: 0, case: "PJ-01", kind: "quality", arm, outcome: "first_playable", calls, first_playable_ms: ms, recipes: [], quality: { hard, soft: [] }, ...(rejections ? { rejections } : {}) });
  const { arms } = summarize([row("candidate", 2, 8000, []), row("baseline", 3, 15000, ["no plot"], ["section: X y"]), row("candidate", 1, 6000, [])]).quality;
  assert.deepEqual(arms.candidate, { lessons: 2, playable: 2, judge_pass: 2, calls: 3, with_rejections: 0, median_first_playable_ms: 7000 });
  assert.deepEqual(arms.baseline, { lessons: 1, playable: 1, judge_pass: 0, calls: 3, with_rejections: 1, median_first_playable_ms: 15000 });
});

test("the switch-on gate pairs ten requests that use the new parts with the ten other cases (plan §7 step 3.2)", async () => {
  const { EXTENSIONS_SWITCH_ON_CASES, TRIAL_CASES: cases, OTHER_CASE_IDS: others, qualityCasesFor } = await import("../scripts/eval-trial-recipe-speed.mjs");
  assert.deepEqual(EXTENSIONS_SWITCH_ON_CASES.map((item) => item.id), ["ST-01", "ST-02", "ST-03", "ST-04", "ST-05", "PJ-01", "PJ-02", "PJ-04", "PJ-07", "PJ-10"]);
  assert.equal(cases.extensions_switch_on, EXTENSIONS_SWITCH_ON_CASES);
  assert.equal(EXTENSIONS_SWITCH_ON_CASES.length, others.length);
  assert.ok(EXTENSIONS_SWITCH_ON_CASES.every((item) => item.prompt && item.expect && !item.nearMiss));
  assert.deepEqual(qualityCasesFor("extensions_switch_on"), [], "a speed gate: no quality cases");
});

test("the retry-narrowing check runs nine plot cases, slips and clean ones (plan §7 step 3)", async () => {
  const { RETRY_NARROWING_CASES, qualityCasesFor } = await import("../scripts/eval-trial-recipe-speed.mjs");
  assert.deepEqual(RETRY_NARROWING_CASES.map((item) => item.id), ["PJ-01", "PJ-02", "PJ-04", "PJ-07", "PJ-15", "PJ-05", "PJ-08", "PJ-11", "PJ-17"]);
  assert.equal(qualityCasesFor("retry_narrowing").length, 9);
});

test("the plot points probe runs seven judge cases and two dragged-point cases (decision 0020)", async () => {
  const { POINTS_PROBE_CASES, qualityCasesFor } = await import("../scripts/eval-trial-recipe-speed.mjs");
  assert.deepEqual(POINTS_PROBE_CASES.map((item) => item.id), ["PJ-01", "PJ-02", "PJ-04", "PJ-07", "PJ-10", "PJ-05", "PJ-17", "DP-01", "DP-02"]);
  assert.equal(qualityCasesFor("plot_points").length, 9);
});

test("the trading mat probe runs the 33 development cases, both languages, near misses marked (decision 0023)", async () => {
  const { BASE_TEN_CASES, TRIAL_QUALITY_CASES, judgeBaseTen, qualityCasesFor } = await import("../scripts/eval-trial-recipe-speed.mjs");
  // A part that draws the mat names the recipe, so a near miss that drew it is flagged for reading (review of #158).
  assert.deepEqual(recipesInPart({ steps: [{ beats: [{ actions: [{ do: "write", kind: "base_ten_trade", content: { columns: 2, places: [] } }] }] }] }), ["base_ten_trade"]);
  assert.equal(TRIAL_QUALITY_CASES.base_ten_trade, BASE_TEN_CASES);
  assert.equal(qualityCasesFor("base_ten_trade").length, 33);
  assert.deepEqual(BASE_TEN_CASES.filter((item) => item.nearMiss).map((item) => item.id), ["BT-17", "BT-18", "BT-19", "BT-20", "BT-31", "BT-32", "BT-33"]);
  assert.equal(BASE_TEN_CASES.filter((item) => item.language === "zh-CN").length, 13);
  assert.ok(BASE_TEN_CASES.every((item) => item.judge === "base_ten" && (item.nearMiss ? item.expect.forbid : item.expect.lesson_pile)));
  // A failed check of the judge is a hard miss and a note a soft one, each named with its detail (owner,
  // 2026-11-24: objective checks only; what the lesson chose is for the owner).
  const unplayable = judgeBaseTen(BASE_TEN_CASES[0], { lesson: { tasks: [], variables: [] }, steps: [] });
  assert.equal(unplayable.hard.length, 1);
  assert.match(unplayable.hard[0], /^the lesson plays: /);
  assert.deepEqual(unplayable.soft, ["one trading mat: 0 mats"]);
});

test("speed pairs: an extension continues through the cases, and a case asked again runs with the other arm first", () => {
  // The route B gate: 24 questions, a first run of 20 pairs, then extensions of 20 with --pair-offset.
  const first = Array.from({ length: 20 }, (_, pair) => pairPlan(pair, 24));
  const extension = Array.from({ length: 20 }, (_, step) => pairPlan(20 + step, 24));
  assert.deepEqual(first.map((plan) => plan.index), Array.from({ length: 20 }, (_, index) => index));
  assert.deepEqual(extension.slice(0, 4).map((plan) => plan.index), [20, 21, 22, 23], "the extension asks the cases the first run left");
  assert.deepEqual(extension.slice(4).map((plan) => plan.index), Array.from({ length: 16 }, (_, index) => index));
  // Within a pass the two arms alternate which goes first, two pairs at a time (unchanged from earlier runs).
  assert.deepEqual(first.slice(0, 4).map((plan) => plan.order[0]), ["baseline", "baseline", "candidate", "candidate"]);
  // Each case's second and third asking flips its first one.
  for (let index = 0; index < 24; index += 1) {
    const orders = [index, index + 24, index + 48].map((pair) => pairPlan(pair, 24).order[0]);
    assert.notEqual(orders[0], orders[1], `case ${index}`);
    assert.equal(orders[0], orders[2], `case ${index}`);
  }
  // Three arms keep their six-order cycle.
  assert.deepEqual(pairPlan(7, 24, true).order, ["candidate", "previous", "baseline"]);
});

test("--jev-per-arm: each arm asks once per case, both arms share one Jev cap (Phase 2B-5)", async () => {
  const { caseJev } = await import("../scripts/eval-trial-recipe-speed.mjs");
  const asked = [];
  const client = (arm) => ({ async ask(prompt) { asked.push(`${arm}:${prompt}`); return { scores: { [arm]: 1 } }; } });
  const shared = { calls: 0 };
  const candidate = caseJev(client("candidate"), 3, shared), baseline = caseJev(client("baseline"), 3, shared);
  assert.deepEqual(await candidate.forCase({ id: "A", prompt: "a" }), { component_scores: { candidate: 1 } });
  assert.deepEqual(await baseline.forCase({ id: "A", prompt: "a" }), { component_scores: { baseline: 1 } });
  assert.deepEqual(await candidate.forCase({ id: "A", prompt: "a" }), { component_scores: { candidate: 1 } }, "asked once per arm and case");
  assert.ok(await candidate.forCase({ id: "B", prompt: "b" }));
  assert.equal(await baseline.forCase({ id: "B", prompt: "b" }), undefined, "past the shared cap: no answer, not run");
  assert.deepEqual([shared.calls, candidate.calls, baseline.calls], [3, 2, 1]);
  assert.deepEqual(asked, ["candidate:a", "baseline:a", "candidate:b"]);
  // Without a shared counter each case is still asked once and capped on its own (the single-question gate).
  const single = caseJev(client("x"), 1);
  assert.ok(await single.forCase({ id: "C", prompt: "c" }));
  assert.equal(await single.forCase({ id: "D", prompt: "d" }), undefined);
});

test("--jev-per-arm: the baseline's question comes from the baseline build's own lines", async () => {
  const { mkdtemp, mkdir, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { armJevClients } = await import("../scripts/eval-trial-recipe-speed.mjs");
  const dir = await mkdtemp(join(tmpdir(), "baseline-build-"));
  await mkdir(join(dir, "scripts"));
  await writeFile(join(dir, "scripts", "eval-math-expressiveness.mjs"), `export const ROUTE_B_JEV_LINES = ["old_line"];
export function jevComponents(options) { return { model: options.model, from: "baseline", trials: options.trials, key: options.key }; }\n`);
  const clients = await armJevClients({ key: "k", model: "m" }, dir);
  assert.deepEqual({ ...clients.baseline }, { model: "m", from: "baseline", trials: ["old_line"], key: "k" });
  assert.equal(clients.candidate.model, "m");
  assert.equal(typeof clients.candidate.ask, "function");
});
