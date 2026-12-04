// The data chart (OLL decision 0031; Learn docs/instrument-plan/data-charts-scope.md, approved by the owner 2026-12-03),
// a trial recipe of the shared plugin: the model names the chart type and passes the data; the program draws it, chooses
// the scale and computes what it shows. A value written as a lesson number follows its slider; data appears one item
// per step by targets a later moment writes on the card. The questions here are written for the tests, not taken from
// the example questions or the question set.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);

function withTrials(script, trials = "data_chart") {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: trials },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  }));
}

// A three-section lesson written as the model writes it: the chart created in section 1, then each later section's one
// moment writes the targets given for it on the card (`moves`: [section 2's, section 3's]), read through the real
// generation path from stubbed replies; then played in OLL across its sliders.
const generate = (cases) => withTrials(`
  const api = await import(${here("../lesson-plan.js")});
  const oll = await import("octos-lesson-language");
  const { retiredCubeCourse } = await import(${here("./lesson-plan-course-fixtures.mjs")});
  const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
  const { bootstrapModelResponse, bootstrapSectionFromExact, stagedOutline, toModelSectionDraft } = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
  const out = {};
  for (const [id, example] of ${JSON.stringify(Object.entries(cases))}) {
    const plan = structuredClone(retiredCubeCourse);
    if (example.planned?.length) plan.numbers = example.planned; else delete plan.numbers;
    const [one, two, three] = plan.sections;
    const look = { action: "focus", references: [{ source: "reusable", section: 1, item: 1 }], intent: "look", timing: "after_speech" };
    const content = { capability: "data_chart", parameters: example.noStart ? example.parameters : { chart_start: "all", ...example.parameters } };
    const visual = { action: "create", kind: "visual", role: "diagram", content, reusable_item: 1, placement: { relation: "new_region" } };
    two.moments = two.moments.slice(0, 1); three.moments = three.moments.slice(0, 1);
    delete one.student_activities; delete two.student_activities; delete three.student_activities;
    one.reusable_items = [{ kind: "board_item", board_kind: "visual", capability: "data_chart" }];
    // Targets section 1 writes on the card after drawing it, in the same moment (\`firstMoves\`).
    one.moments[0].actions = [visual, ...(example.firstMoves ?? []).map((to) => ({ action: "card_move", card: { section: 1, item: 1 }, to }))];
    // A note beside the chart, which the close also looks at: a lesson whose chart goes still has its note.
    if (example.note) {
      one.reusable_items.push({ kind: "board_item", board_kind: "note" });
      one.moments[0].actions.push({ action: "create", kind: "note", role: "explanation", content: { title: "t", items: ["a"] }, placement: { relation: "new_region" }, reusable_item: 2 });
      plan.close.focus = [{ source: "reusable", section: 1, item: 1 }, { source: "reusable", section: 1, item: 2 }];
    }
    const moves = example.moves ?? [[], []];
    two.moments[0].actions = [look, ...moves[0].map((to) => ({ action: "card_move", card: { section: 1, item: 1 }, to }))];
    three.moments[0].actions = [look, ...moves[1].map((to) => ({ action: "card_move", card: { section: 1, item: 1 }, to }))];
    try {
      const drafts = plan.sections.map(({ moments, student_activities }, index) => toModelSectionDraft({ section: index + 1, version: plan.version, moments, student_activities }, plan));
      const outline = stagedOutline(plan, drafts);
      let calls = 0;
      const records = [];
      // What each published prefix drew: section 1's chart must not change once it is published (review of #242).
      const prefixes = [];
      const generated = await api.generateLessonPlanWithModel(async (request) => {
        calls += 1;
        if (calls > 3) throw new Error("unexpected extra model request");
        if (request.label === "lesson-plan-bootstrap") return bootstrapModelResponse(request, outline, bootstrapSectionFromExact(outline, drafts[0]));
        return JSON.stringify(drafts[request.section - 1]);
      }, { turn_id: "chart", learner_request: "q", language: "zh-CN" },
        { max_attempts_per_part: 1, on_program_adjustment: (adjustment) => records.push(adjustment.reason),
          on_playable_prefix: ({ completed_sections, compiled }) => {
            const drawn = compiled.lesson.steps.flatMap((step) => step.beats.flatMap((beat) => beat.actions)).find((action) => action.do === "write" && (action.kind === "data_chart" || action.kind === "plot"));
            prefixes.push({ completed_sections, content: drawn?.content ?? null });
          } });
      const steps = generated.lesson.steps;
      const actions = steps.map((step) => step.beats.flatMap((beat) => beat.actions));
      const write = actions.flat().find((action) => action.do === "write" && (action.kind === "data_chart" || action.kind === "plot"));
      if (!write) { out[id] = { visuals: 0, calls, records: [...new Set(records)] }; continue; }
      const variables = generated.lesson.lesson.variables ?? [];
      // Played across each slider's range: what the card shows at each end.
      let board = oll.reduceCanonicalEvents(oll.normalizeAuthoringLesson(generated.lesson, { lessonId: "t", boardId: "b", baseRevision: 0, regionIntent: "new_topic" }));
      const ends = variables.map((variable) => {
        const drawn = [variable.min, variable.max].map((value) => {
          board = oll.setLessonVariables(board, { [variable.as]: value });
          return Object.values(board.nodes).find((node) => node.kind === write.kind).content;
        });
        board = oll.setLessonVariables(board, { [variable.as]: variable.initial });
        return drawn;
      });
      out[id] = {
        kind: write?.kind, content: write?.content, calls, records: [...new Set(records)], ends, prefixes,
        bindings: (write?.content?.bindings ?? []).map((binding) => [binding.target, binding.expression]),
        variables: variables.map((variable) => ({ as: variable.as, initial: variable.initial, min: variable.min, max: variable.max, slider: variable.control?.kind === "slider" })),
        // Each section's revisions of the card: how many items it shows after each.
        revisions: actions.map((list) => list.filter((action) => action.do === "revise").map((action) => action.content.shown)),
        // A plot's revisions (scatter, line graph): the points and curves each one draws.
        plotted: actions.map((list) => list.filter((action) => action.do === "revise" && action.kind !== "data_chart" && Array.isArray(action.content.points)).map((action) => ({ points: action.content.points.length, curves: (action.content.curves ?? []).map((curve) => curve.as) }))),
        visuals: actions.flat().filter((action) => action.do === "write" && (action.kind === "data_chart" || action.kind === "plot")).length,
      };
    } catch (error) {
      out[id] = { error: error.code ?? "error", path: error.path, message: error.message };
    }
  }
  console.log(JSON.stringify(out));
`);

const planned = (initial, min, max, label) => ({ initial, min, max, label });
const ok = (result) => { for (const [id, each] of Object.entries(result)) assert.equal(each.error, undefined, `${id}: ${each.path} ${each.message}`); };

const BAR = { chart_type: "bar", chart_rows: [{ label: "红", value: "3" }, { label: "蓝", value: "8" }, { label: "绿", value: "5" }, { label: "黄", value: "2" }], x_label: "颜色", y_label: "人数" };
const DOT = { chart_type: "dot", chart_rows: ["1", "1 1/2", "2", "2", "5/2", "3"].map((value) => ({ value })), x_label: "长度", chart_unit: "cm" };
const SCATTER = { chart_type: "scatter", chart_rows: [[1, 3], [2, 5], [3, 6], [4, 9], [5, 10]].map(([x, y]) => ({ x: String(x), y: String(y) })), x_label: "x", y_label: "y" };
const LINE = { chart_type: "line", chart_rows: [[0, 4], [1, 7], [2, 9], [3, 10]].map(([x, y]) => ({ x: String(x), y: String(y) })), x_label: "天", y_label: "高度" };

test("the data chart is a trial of the shared plugin: offered only when named, last", () => {
  assert.equal(api.TRIAL_RECIPES.at(-1), "data_chart");
  assert.equal(api.RECIPE_CATALOG_ORDER.includes("data_chart"), false);
  assert.equal(api.OFFERED_RECIPES.includes("data_chart"), false);
  assert.equal(api.RECIPE_PLUGIN.data_chart, "shared");
  assert.deepEqual(api.SCHEMA_PROPERTY_ORDER.slice(-10), ["chart_type", "chart_rows", "chart_unit", "icon_value", "chart_show", "chart_line_kind", "chart_line", "chart_line_label", "chart_start", "chart_slider"]);
  const offered = withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    console.log(JSON.stringify({ offered: api.OFFERED_RECIPES.at(-1), registry: api.LESSON_PLAN_CAPABILITY_REGISTRY.data_chart.required_model_schema_parameters }));
  `);
  assert.deepEqual(offered, { offered: "data_chart", registry: ["chart_type", "chart_rows", "chart_line_kind", "chart_start", "chart_slider"] });
});

test("a bar chart built up step by step: drawn empty, then as many bars as each moment names, then all of them", () => {
  const result = generate({
    // The section that draws the chart moves it, so it is drawn empty; later sections go on from where it stands.
    bar: { parameters: { ...BAR, chart_show: ["values"], chart_start: "empty" }, firstMoves: ["1"], moves: [["3"], ["all"]] },
    // A count at or below what is shown: recorded as reached, nothing played.
    done: { parameters: { ...BAR, chart_start: "empty" }, firstMoves: ["all"], moves: [["2"], []] },
    // Drawn empty, as stated, and moved only by later sections: it shows what each states.
    later: { parameters: { ...BAR, chart_start: "empty" }, moves: [["1"], ["all"]] },
  });
  ok(result);
  const { bar, done, later } = result;
  assert.equal(bar.calls, 3);
  assert.equal(bar.kind, "data_chart");
  assert.equal(bar.content.shown, 0);
  assert.deepEqual(bar.content.categories.map((category) => [category.label, category.value]), [["红", 3], ["蓝", 8], ["绿", 5], ["黄", 2]]);
  assert.equal(bar.content.show_values, true);
  // The program's scale: counted in ones up to the largest value, with room on top.
  assert.deepEqual(bar.content.axis, { min: 0, max: 9, step: 1 });
  assert.deepEqual(bar.revisions, [[1], [3], [4]]);
  assert.deepEqual(done.revisions, [[4], [], []]);
  assert.ok(done.records.includes("card_target_reached"), done.records.join(","));
  assert.equal(later.content.shown, 0);
  assert.deepEqual(later.revisions, [[], [1], [4]]);
  assert.equal(later.records.includes("card_target_reached"), false);
  // Every published prefix draws section 1's chart as the whole lesson does.
  for (const each of [bar, done, later]) {
    assert.deepEqual(each.prefixes.map((prefix) => prefix.completed_sections), [1, 2, 3]);
    for (const prefix of each.prefixes) assert.deepEqual(prefix.content, each.content);
  }
});

test("a value written as a lesson number follows its slider: the dot plot's mean moves and its median stays", () => {
  const result = generate({
    dot: { parameters: { ...DOT, chart_rows: [...DOT.chart_rows.slice(0, 5), { value: "n1" }], chart_show: ["mean", "median"], chart_slider: ["n1"] }, planned: [planned(3, 3, 8, "最长的")] },
    // An empty start on a chart with a slider: drawn with every item (it is never rewritten), recorded, no extra call.
    both: { parameters: { ...DOT, chart_rows: [...DOT.chart_rows.slice(0, 5), { value: "n1" }], chart_start: "empty", chart_slider: ["n1"] }, planned: [planned(3, 3, 8, "最长的")], moves: [["1"], []] },
  });
  ok(result);
  const { dot, both } = result;
  assert.equal(dot.kind, "data_chart");
  assert.deepEqual(dot.variables, [{ as: "number_01", initial: 3, min: 3, max: 8, slider: true }]);
  assert.equal(dot.bindings.length, 1);
  assert.equal(dot.bindings[0][0], "v6.value");
  assert.match(dot.bindings[0][1], /number_01/u);
  // The axis holds every place the slider takes the value: it never rescales.
  assert.ok(dot.content.axis.max >= 8, JSON.stringify(dot.content.axis));
  const [[low, high]] = dot.ends;
  assert.deepEqual([low.values.at(-1).value, high.values.at(-1).value], [3, 8]);
  assert.equal(both.calls, 3);
  assert.equal(both.content.shown, undefined);
  assert.ok(both.records.includes("chart_start_drawn_whole"), both.records.join(","));
  assert.deepEqual(both.revisions, [[], [], []]);
});

test("a scatter plot with a line the learner tilts and lifts: the two lesson numbers are its slope and height", () => {
  const result = generate({
    tilt: { parameters: { ...SCATTER, chart_line: { slope: "n1", height: "n2" }, chart_line_label: "你画的直线" }, planned: [planned(1, 0, 3, "斜率"), planned(2, 0, 5, "截距")] },
    fit: { parameters: { ...SCATTER, chart_show: ["best_fit", "values"], chart_start: "best_fit" } },
    // A still line from plain numbers, named by the program in the lesson's language.
    still: { parameters: { ...SCATTER, chart_line: { slope: "2", height: "1" } } },
  });
  ok(result);
  const { tilt, fit, still } = result;
  assert.equal(tilt.kind, "plot");
  assert.deepEqual(tilt.variables.map((variable) => [variable.as, variable.slider]), [["number_01", true], ["number_02", true]]);
  const line = tilt.content.curves.find((curve) => /number_01/u.test(curve.expression));
  assert.ok(line, JSON.stringify(tilt.content.curves));
  assert.match(line.expression, /number_02/u);
  assert.equal(line.label, "你画的直线");
  // No slope triangle (review of OLL #147).
  assert.equal(tilt.content.measurement, undefined);
  // The program's line of best fit, as a still curve: 1.8x + 1.2 through these five points, its legend giving the equation.
  assert.equal(fit.kind, "plot");
  const best = fit.content.curves.find((curve) => /^最佳拟合线/u.test(curve.label ?? ""));
  assert.ok(best, JSON.stringify(fit.content.curves));
  assert.match(best.label, /y = 1\.8x \+ 1\.2/u);
  assert.equal(fit.variables.length, 0);
  const drawn = still.content.curves.find((curve) => /^直线/u.test(curve.label ?? ""));
  assert.ok(drawn, JSON.stringify(still.content.curves));
  assert.equal(still.variables.length, 0);
});

test("chart_line_kind says whether the learner moves a line; the line of best fit comes where chart_start or a move says best_fit; what cannot be drawn is settled, recorded, with no extra call", () => {
  const result = generate({
    fit: { parameters: { ...SCATTER, chart_line_kind: "none", chart_start: "best_fit" } },
    // Stated with its line but started with every point and never moved to best_fit: no line (the chart shows what was stated).
    unstated: { parameters: { ...SCATTER, chart_line_kind: "none" } },
    // The removed best_fit kind (a reply recorded before 2026-12-04): read as none; the line still comes where stated.
    oldKind: { parameters: { ...SCATTER, chart_line_kind: "best_fit", chart_start: "best_fit" } },
    // A line the learner moves, with no slope and height: left out, recorded.
    tilt_bare: { parameters: { ...SCATTER, chart_line_kind: "tilt", chart_start: "best_fit" } },
    // None: a chart_line written anyway is left out.
    none: { parameters: { ...SCATTER, chart_line_kind: "none", chart_line: { slope: "2", height: "1" } } },
    // Only a scatter plot has a line across its points.
    bar: { parameters: { ...BAR, chart_line_kind: "tilt", chart_line: { slope: "2", height: "1" } } },
    // Built up: the line of best fit is its own last step; all is every point, best_fit is every point and the line
    // (paid run 6, CH-08: the line came with the last points, before the speech drew it).
    built: { parameters: { ...SCATTER, chart_line_kind: "none", chart_start: "empty" }, firstMoves: ["2"], moves: [["all"], ["best_fit"]] },
    // Drawn whole, its section moving it to all and a later one to best_fit (paid run 8, CH-08b): the line comes then.
    wholeMoved: { parameters: { ...SCATTER, chart_line_kind: "none" }, firstMoves: ["all"], moves: [["best_fit"], []] },
    // Built up and never moved to best_fit: no line.
    unmoved: { parameters: { ...SCATTER, chart_line_kind: "none", chart_start: "empty" }, firstMoves: ["2"], moves: [["all"], []] },
  });
  ok(result);
  const { fit, unstated, oldKind, tilt_bare, none, bar, built, unmoved, wholeMoved } = result;
  assert.ok((oldKind.content.curves ?? []).length, JSON.stringify(oldKind.content));
  assert.deepEqual(unstated.content.curves ?? [], []);
  assert.equal(wholeMoved.content.points.length, 5);
  assert.deepEqual(wholeMoved.content.curves ?? [], []);
  assert.deepEqual(wholeMoved.plotted.map((list) => list.map((each) => [each.points, each.curves.length])), [[], [[5, 1]], []]);
  const bestFit = (content) => (content.curves ?? []).find((curve) => /^最佳拟合线/u.test(curve.label ?? ""));
  assert.match(bestFit(fit.content).label, /y = 1\.8x \+ 1\.2/u);
  assert.equal(fit.records.includes("chart_line_kind_read_from_show"), false);
  // A moved line with no slope and height is left out; the line of best fit is there because chart_start says so.
  assert.ok(bestFit(tilt_bare.content), JSON.stringify(tilt_bare.content.curves));
  assert.ok(tilt_bare.records.includes("chart_line_left_out"), tilt_bare.records.join(","));
  assert.equal(tilt_bare.variables.length, 0);
  assert.deepEqual(none.content.curves ?? [], []);
  assert.ok(none.records.includes("chart_line_left_out"), none.records.join(","));
  assert.equal(bar.kind, "data_chart");
  assert.ok(bar.records.includes("chart_line_left_out"), bar.records.join(","));
  for (const each of [fit, tilt_bare, none, bar, built]) assert.equal(each.calls, 3);
  // Drawn empty with no line; 2 points with no line; all 5 with no line; then the line of best fit.
  assert.deepEqual(built.content.points ?? [], []);
  assert.deepEqual(built.content.curves ?? [], []);
  assert.deepEqual(built.plotted[0], [{ points: 2, curves: [] }]);
  assert.deepEqual(built.plotted[1], [{ points: 5, curves: [] }]);
  assert.equal(built.plotted[2].length, 1);
  assert.equal(built.plotted[2][0].points, 5);
  assert.equal(built.plotted[2][0].curves.length, 1);
  assert.deepEqual(unmoved.plotted.map((list) => list.map((each) => [each.points, each.curves.length])), [[[2, 0]], [[5, 0]], []]);
});

test("a move to best_fit draws every point and the line of best fit from that moment, on a scatter plot drawn with no line", () => {
  const result = generate({
    // Built up with no line, as paid run 3's lessons: points, then all of them, then the line in a later section.
    built: { parameters: { ...SCATTER, chart_line_kind: "none", chart_start: "empty" }, firstMoves: ["2"], moves: [["all"], ["best_fit"]] },
    // Straight from 2 points to the line: every point and the line at once.
    jump: { parameters: { ...SCATTER, chart_line_kind: "none", chart_start: "empty" }, firstMoves: ["2"], moves: [["best_fit"], []] },
    // Drawn whole with no line: the move draws the line.
    whole: { parameters: { ...SCATTER, chart_line_kind: "none" }, moves: [["best_fit"], []] },
    // Started with the line: the move is reached.
    fit: { parameters: { ...SCATTER, chart_line_kind: "none", chart_start: "best_fit" }, moves: [["best_fit"], []] },
    // Another chart has no line across its points: the move is all.
    bar: { parameters: { ...BAR, chart_start: "empty", chart_line_kind: "none" }, firstMoves: ["1"], moves: [["best_fit"], []] },
  });
  ok(result);
  const { built, jump, whole, fit, bar } = result;
  const fitCurves = (list) => list.map((each) => each.curves.length);
  assert.deepEqual(built.plotted.map((list) => list.map((each) => each.points)), [[2], [5], [5]]);
  assert.deepEqual(built.plotted.map(fitCurves), [[0], [0], [1]]);
  assert.deepEqual(jump.plotted.map((list) => list.map((each) => [each.points, each.curves.length])), [[[2, 0]], [[5, 1]], []]);
  assert.deepEqual(whole.content.curves ?? [], []);
  assert.deepEqual(whole.plotted.map((list) => list.map((each) => [each.points, each.curves.length])), [[], [[5, 1]], []]);
  assert.equal(fit.plotted.flat().length, 0);
  assert.ok(fit.records.includes("card_target_reached"), fit.records.join(","));
  assert.deepEqual(bar.revisions, [[1], [4], []]);
  for (const each of [built, jump, whole, fit, bar]) assert.equal(each.calls, 3);
});

test("a slider only where chart_slider names the value: a value written as a lesson number with no slider asked is drawn as its number, and the data still appears step by step", () => {
  const result = generate({
    // As paid run 4's CH-01 and CH-09: two values written as lesson numbers, built up, no slider named.
    unnamed: { parameters: { ...BAR, chart_rows: [{ label: "红", value: "n1" }, { label: "蓝", value: "n2" }, { label: "绿", value: "5" }], chart_start: "empty", chart_slider: [] }, planned: [planned(3, 0, 9, "红"), planned(8, 0, 9, "蓝")], firstMoves: ["1"], moves: [["all"], []] },
    // As CH-03: the one value the learner changes is named, and it follows its slider.
    named: { parameters: { ...DOT, chart_rows: [...DOT.chart_rows.slice(0, 5), { value: "n1" }], chart_slider: ["n1"] }, planned: [planned(3, 3, 8, "最长的")] },
    // A name no value uses: no slider, recorded.
    stray: { parameters: { ...BAR, chart_slider: ["n1"] }, planned: [planned(3, 0, 9, "k")] },
    // Not written (a reply read before the input existed): no slider.
    absent: { parameters: { ...BAR, chart_rows: [{ label: "红", value: "n1" }, { label: "蓝", value: "8" }] }, planned: [planned(3, 0, 9, "红")] },
  });
  ok(result);
  const { unnamed, named, stray, absent } = result;
  assert.equal(unnamed.variables.length, 0);
  assert.deepEqual(unnamed.bindings, []);
  assert.ok(unnamed.records.includes("chart_number_drawn_as_value"), unnamed.records.join(","));
  assert.equal(unnamed.records.includes("chart_start_drawn_whole"), false);
  assert.deepEqual(unnamed.revisions, [[1], [3], []]);
  assert.deepEqual(named.variables.map((variable) => variable.slider), [true]);
  assert.equal(named.bindings.length, 1);
  assert.equal(stray.variables.length, 0);
  assert.ok(stray.records.includes("chart_slider_left_out"), stray.records.join(","));
  assert.equal(absent.variables.length, 0);
  assert.ok(absent.records.includes("chart_number_drawn_as_value"), absent.records.join(","));
  for (const each of [unnamed, named, stray, absent]) assert.equal(each.calls, 3);
});

test("what a chart type does not show, a line or icon on the wrong chart, and a third lesson number are left out, recorded, with no extra call", () => {
  const result = generate({
    show: { parameters: { ...LINE, chart_show: ["values", "mean", "best_fit"], chart_line: { slope: "1", height: "2" }, icon_value: 5 } },
    third: { parameters: { ...BAR, chart_rows: [{ label: "a", value: "n1" }, { label: "b", value: "n2" }, { label: "c", value: "n3" }], chart_slider: ["n1", "n2", "n3"] }, planned: [planned(2, 0, 9, "a"), planned(3, 0, 9, "b"), planned(4, 0, 9, "c")] },
    moveless: { parameters: { ...LINE, chart_start: "empty" } },
    // No chart_start (a reply recorded before it existed): drawn with every item, recorded.
    startless: { parameters: { ...LINE }, noStart: true },
    // A line graph's x on a lesson number, and its rows out of order: drawn at the starting value, in order of x.
    line_x: { parameters: { ...LINE, chart_rows: [{ x: "2", y: "9" }, { x: "0", y: "4" }, { x: "n1", y: "7" }, { x: "3", y: "10" }], chart_slider: ["n1"] }, planned: [planned(1, 0, 3, "天")] },
    // Half a line; icons of 1 for a column of 36; a title past the card's 120 characters; a bar's x names a number it
    // does not draw.
    half: { parameters: { ...SCATTER, chart_line: { slope: "2" } } },
    icons: { parameters: { chart_type: "picture", chart_rows: [{ label: "a", value: "36" }, { label: "b", value: "12" }], icon_value: 1 } },
    words: { parameters: { ...BAR, title: "长".repeat(130), chart_rows: [{ label: "a", value: "3", x: "n1" }] }, planned: [planned(1, 0, 3, "k")] },
    // A line with an empty input is left out as the reply is read; the chart stays.
    empty_line: { parameters: { ...SCATTER, chart_line: { slope: "", height: "" }, chart_line_label: "" } },
  });
  ok(result);
  for (const each of Object.values(result)) assert.equal(each.calls, 3);
  assert.deepEqual(["chart_show_left_out", "chart_line_left_out", "chart_icon_value_left_out"].filter((reason) => !result.show.records.includes(reason)), []);
  assert.equal(result.show.kind, "plot");
  assert.ok(result.third.records.includes("chart_number_written_as_value"), result.third.records.join(","));
  assert.equal(result.third.bindings.length, 2);
  assert.equal(result.third.content.categories[2].value, 4);
  // Stated empty with no moment that moves it: empty, as stated (the lesson's own statement; nothing settled).
  assert.equal((result.moveless.content.points ?? []).length, 0);
  assert.ok(result.startless.records.includes("chart_start_missing"), result.startless.records.join(","));
  assert.equal(result.startless.content.points.length, 4);
  assert.deepEqual(["chart_x_written_as_value", "chart_rows_sorted"].filter((reason) => !result.line_x.records.includes(reason)), []);
  assert.deepEqual(result.line_x.content.points.map((point) => [point.x, point.y]), [[0, 4], [1, 7], [2, 9], [3, 10]]);
  assert.equal(result.line_x.variables.length, 0);
  assert.ok(result.half.records.includes("chart_line_left_out"), result.half.records.join(","));
  assert.equal(result.half.content.curves.length, 0);
  assert.ok(result.icons.records.includes("chart_icon_value_left_out"), result.icons.records.join(","));
  // The program's icon: the smallest that keeps the column to 10 icons (8 of 5).
  assert.equal(result.icons.content.icon_value, 5);
  assert.ok(result.words.records.includes("chart_words_left_out"), result.words.records.join(","));
  assert.equal(result.words.content.title, undefined);
  assert.equal(result.words.variables.length, 0);
  assert.ok(result.empty_line.records.includes("chart_line_left_out"), result.empty_line.records.join(","));
  assert.equal(result.empty_line.kind, "plot");
});


test("a chart that cannot be drawn names itself when compiled: data it cannot show withdraws it, a missing type or rows are asked for", () => {
  const fault = (parameters, numbers) => compileFault(parameters, numbers);
  const rows = (count) => Array.from({ length: count }, (_, index) => ({ label: `m${index + 1}`, value: String(index + 1) }));
  assert.equal(api.RECIPE_HOOKS.data_chart.removal_reason, undefined, "never removed as the reply is read: a lesson whose only picture it is would be lost");
  assert.equal(fault({ ...BAR }), undefined);
  assert.equal(fault({ ...BAR, chart_rows: rows(12) }), undefined);
  // Never cut down: a chart of more rows than its type holds goes whole.
  assert.equal(fault({ ...BAR, chart_rows: rows(13) }), "LESSON_PLAN_CARD_LIMIT chart_rows");
  assert.equal(fault({ ...DOT, chart_rows: rows(31) }), "LESSON_PLAN_CARD_LIMIT chart_rows");
  assert.equal(fault({ ...SCATTER, chart_rows: rows(17).map(({ value }) => ({ x: value, y: value })) }), "LESSON_PLAN_CARD_LIMIT chart_rows");
  assert.equal(fault({ ...BAR, chart_rows: [{ label: "a", value: "about six" }] }), "LESSON_PLAN_CARD_LIMIT chart_rows[0].value");
  assert.equal(fault({ ...SCATTER, chart_rows: [{ x: "1" }] }), "LESSON_PLAN_CARD_LIMIT chart_rows[0].y");
  assert.equal(fault({ ...BAR, chart_rows: [{ label: "长".repeat(41), value: "3" }] }), "LESSON_PLAN_CARD_LIMIT chart_rows[0].label");
  assert.equal(fault({ ...BAR, chart_type: "pie" }), "LESSON_PLAN_CAPABILITY_PARAMETER chart_type");
  assert.equal(fault({ chart_type: "bar", chart_rows: [] }), "LESSON_PLAN_CAPABILITY_PARAMETER chart_rows");
  // A line graph's y may be written as value; fractions, mixed numbers and lesson numbers are values.
  assert.equal(fault({ ...LINE, chart_rows: [{ x: "1", value: "2" }, { x: "2", y: "n1" }], chart_slider: ["n1"] }, [planned(3, 0, 9, "k")]), undefined);
  assert.equal(fault({ ...DOT, chart_rows: [{ value: "2 1/4" }, { value: "9/4" }, { value: "-1.5" }] }), undefined);
  assert.equal(fault({ ...BAR, chart_rows: [{ label: "a", value: "1,200" }] }), undefined);
  // What OLL itself cannot draw: quarters out to 1,200 need more than 100 ticks; a line graph with one x twice; a picture
  // column of 250 needs more than 20 icons of 10; a value past a million (OLL's check of the card, not its builder).
  assert.equal(fault({ ...DOT, chart_rows: [{ value: "2 1/4" }, { value: "1,200" }] }), "LESSON_PLAN_CARD_LIMIT ");
  assert.equal(fault({ ...LINE, chart_rows: [{ x: "1", y: "2" }, { x: "1", y: "3" }] }), "LESSON_PLAN_CARD_LIMIT ");
  assert.equal(fault({ chart_type: "picture", chart_rows: [{ label: "a", value: "250" }] }), "LESSON_PLAN_CARD_LIMIT ");
  assert.equal(fault({ ...BAR, chart_rows: [{ label: "a", value: "2,000,000" }] }), "LESSON_PLAN_CARD_LIMIT ");
  // With its lesson numbers' ranges: a column that can grow to 500.
  assert.equal(fault({ chart_type: "picture", chart_rows: [{ label: "a", value: "n1" }], chart_slider: ["n1"] }, [planned(5, 0, 500, "k")]), "LESSON_PLAN_CARD_LIMIT ");
});

// The chart compiled alone: the code and where, or undefined when it is drawn. Every fault names the chart.
function compileFault(parameters, numbers = []) {
  const at = "$lessonPlan.sections[0].moments[0].actions[0].content.parameters";
  try {
    api.PLUGIN_COMPILERS.shared.data_chart("chart", { capability: "data_chart", parameters }, "diagram", { relation: "new_region" }, { numbers, sections: [] }, at);
    return undefined;
  } catch (error) {
    assert.equal(error.capability, "data_chart", error.message);
    return `${error.code} ${error.path.slice(at.length + 1)}`;
  }
}

// A lesson read through the real generation path from stubbed replies (as the times-ten card's tests do): `reply` may
// answer a request otherwise, such as a section asked again without a withdrawn picture.
const withdrawal = (body) => withTrials(`
  const api = await import(${here("../lesson-plan.js")});
  const sp = await import(${here("./sample-plans.mjs")});
  const { modelResponseHelpers } = await import(${here("./model-responses.mjs")});
  const H = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
  const chartPlan = (parameters) => {
    const plan = sp.samplePlan("data_chart");
    delete plan.numbers;
    const first = plan.sections[0];
    delete first.student_activities;
    first.moments[0].actions = first.moments[0].actions.filter((action) => action.action !== "animate");
    first.moments[0].actions[0].content = { capability: "data_chart", parameters };
    return plan;
  };
  const run = async (plan, reply, outlineHabit) => {
    const compatible = sp.makeSamplePlanModelCompatible(plan);
    const drafts = compatible.sections.map(({ moments, student_activities }, index) => H.toModelSectionDraft({ section: index + 1, version: compatible.version, moments, student_activities }, compatible));
    const outline = H.stagedOutline(compatible, drafts);
    outlineHabit?.(outline);
    const log = { requests: [], rejected: [], adjustments: [] };
    try {
      const generated = await api.generateLessonPlanWithModel(async (next) => {
        log.requests.push(next.label + (next.section ?? "") + (next.part === "practice" ? "-practice" : ""));
        if (log.requests.length > 8) throw new Error("too many requests");
        if (next.part === "practice") return JSON.stringify({ answer_activities: [] });
        if (next.label === "lesson-plan-bootstrap") return H.bootstrapModelResponse(next, outline, H.bootstrapSectionFromExact(outline, structuredClone(reply?.(next, drafts[0]) ?? drafts[0])));
        const draft = structuredClone(drafts[next.section - 1]);
        return JSON.stringify(reply?.(next, draft) ?? draft);
      }, { turn_id: "chart", learner_request: "q", language: "en-US" }, {
        max_attempts_per_part: 3,
        on_rejected_part: (part) => log.rejected.push([part.label + (part.section ?? ""), part.error.code]),
        on_program_adjustment: (adjustment) => log.adjustments.push([adjustment.kind, adjustment.section, adjustment.capability ?? null, adjustment.reason]),
      });
      const actions = generated.lesson.steps.flatMap((step) => step.beats.flatMap((beat) => beat.actions));
      const charts = actions.filter((action) => action.do === "write" && (action.kind === "data_chart" || action.kind === "plot"));
      log.charts = charts.length;
      log.chart = charts[0]?.content;
      log.sections = generated.lesson.steps.length;
    } catch (caught) { log.error = caught.message.slice(0, 300); }
    return log;
  };
  ${body}
`);

test("a lesson whose only picture is a chart that cannot be drawn: the chart is withdrawn, section 1 written once more with a note slot, the lesson kept", () => {
  const result = withdrawal(`
    const out = {};
    for (const [name, parameters] of ${JSON.stringify(Object.entries({
      rows: { chart_type: "bar", chart_rows: Array.from({ length: 13 }, (_, index) => ({ label: `m${index + 1}`, value: String(index + 1) })) },
      million: { chart_type: "bar", chart_rows: [{ label: "a", value: "2,000,000" }, { label: "b", value: "40" }] },
    }))}) {
      const plan = chartPlan(parameters);
      plan.sections = [plan.sections[0]];
      // Written again without the chart, section 1 fills the note slot it is given.
      out[name] = await run(plan, (request, draft) => (request.label === "lesson-plan-section" && request.section === 1 && JSON.parse(request.prompt).removed_picture
        ? { moments: [{ narration: "The data.", delivery: "neutral" }], reusable_board_creates: { item_1: { moment: 1, content: { title: "Data", items: ["40"] } } } }
        : draft));
    }
    console.log(JSON.stringify(out));
  `);
  for (const [name, each] of Object.entries(result)) {
    assert.equal(each.error, undefined, `${name}: ${each.error}`);
    // One section call more; never a request to write the chart again.
    assert.deepEqual(each.requests, ["lesson-plan-bootstrap", "lesson-plan-section1", "lesson-plan-section1-practice"], `${name}: ${JSON.stringify(each.rejected)}`);
    assert.deepEqual(each.rejected, [["lesson-plan-section1", "LESSON_PLAN_CARD_LIMIT"]], name);
    assert.deepEqual(each.adjustments.filter(([kind]) => kind === "visual_removed" || kind === "reusable_item_added"), [
      ["visual_removed", 1, "data_chart", "card_cannot_show_question"],
      ["reusable_item_added", 1, null, "section_lost_its_only_item"],
    ], name);
    assert.equal(each.charts, 0, name);
  }
});

test("a later section's chart that cannot be drawn: that section is written once more without it, the first chart kept", () => {
  const result = withdrawal(`
    const plan = chartPlan(${JSON.stringify(BAR)});
    plan.sections[1] = { purpose: "Another chart", reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "data_chart" }], moments: [
      { narration: "Another chart.", actions: [{ action: "create", kind: "visual", role: "main_visual", content: { capability: "data_chart", parameters: { chart_type: "picture", chart_rows: [{ label: "a", value: "250" }] } }, placement: { relation: "new_region" }, reusable_item: 1 }] },
    ] };
    plan.close = { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] };
    console.log(JSON.stringify(await run(plan, (request, draft) => (request.section === 2 && JSON.parse(request.prompt).removed_picture
      ? { moments: [{ narration: "Back to the first chart.", delivery: "neutral" }] } : draft),
      // A second chart, planned as a comparison with the first (as an outline plans a second example).
      (outline) => { outline.course_visuals[1] = { ...outline.course_visuals[1], relation: "comparison", related_visual: 1 }; })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section2", "lesson-plan-section2"], JSON.stringify(result.rejected));
  assert.deepEqual(result.adjustments.filter(([kind]) => kind === "visual_removed"), [["visual_removed", 2, "data_chart", "card_cannot_show_question"]]);
  assert.equal(result.charts, 1);
});

test("a later section cannot widen the range of a number a published chart follows: its animation is kept within it, as the function plot's", () => {
  const result = withdrawal(`
    const plan = chartPlan(${JSON.stringify({ ...DOT, chart_rows: [{ value: "1" }, { value: "2" }, { value: "n1" }], chart_slider: ["n1"] })});
    plan.numbers = [{ initial: 3, min: 0, max: 8, label: "k", student_control: { kind: "slider", step: 1 } }];
    plan.sections[1].moments[0].actions.push({ action: "animate", number: 1, end_value: 20, easing: "linear", duration_intent: "brief", timing: "during_speech" });
    let asked = 0;
    // Told the range, the section is written again within it.
    console.log(JSON.stringify(await run(plan, (request, draft) => {
      if (request.section !== 2 || (asked += 1) === 1) return draft;
      draft.moments[0].animations = draft.moments[0].animations.map((animation) => ({ ...animation, end_value: 6 }));
      return draft;
    })));
  `);
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.requests, ["lesson-plan-bootstrap", "lesson-plan-section2", "lesson-plan-section2"], JSON.stringify(result.rejected));
  assert.deepEqual(result.rejected, [["lesson-plan-section2", "LESSON_PLAN_INTERACTION_MISMATCH"]]);
  // Section 1's chart keeps the axis it was published with: 0 to 8, never stretched to 20.
  assert.equal(result.charts, 1);
  assert.ok(result.chart.axis.max < 20, JSON.stringify(result.chart.axis));
});

test("a later section is told the numbers the program computed for a chart on the board: a scatter plot's line of best fit as the chart writes it, a bar chart's or dot plot's mean and median", () => {
  const facts = (parameters, mode = "reuse", numbers = [], state = new Map(), card) => api.SECTION_FACTS.data_chart({ section: 2, mode, established: { capability: "data_chart", parameters }, numbers, state, ...(card ? { card } : {}) });
  assert.deepEqual(facts({ ...SCATTER, chart_line_kind: "none", chart_start: "all" }), { facts: { chart_shown_now: "all", computed_by_program: { chart_line_of_best_fit: "y = 1.8x + 1.2", chart_line_of_best_fit_at: { "x = 1": "y = 3", "x = 5": "y = 10.2" } } } });
  assert.deepEqual(facts({ ...BAR, chart_start: "all" }), { facts: { chart_shown_now: "all", computed_by_program: { chart_mean: "4.5", chart_median: "4" } } });
  // What the chart shows now, in chart_start's and shown's words: the start, then the steps the moves played.
  assert.equal(facts({ ...SCATTER, chart_start: "empty" }, "reuse", [], new Map(), { step: 0 }).facts.chart_shown_now, "empty");
  assert.equal(facts({ ...SCATTER, chart_start: "empty" }, "reuse", [], new Map(), { step: 3 }).facts.chart_shown_now, "3");
  assert.equal(facts({ ...SCATTER, chart_start: "empty" }, "reuse", [], new Map(), { step: 5 }).facts.chart_shown_now, "all");
  assert.equal(facts({ ...SCATTER, chart_start: "all" }, "reuse", [], new Map(), { step: 1 }).facts.chart_shown_now, "best_fit");
  assert.equal(facts({ ...BAR, chart_start: "all" }, "reuse", [], new Map(), { step: 1 }).facts.chart_shown_now, "all");
  // A value on a slider: at the number's value as the section starts; the chart never moves from its start.
  const sliding = facts({ ...BAR, chart_rows: [...BAR.chart_rows.slice(0, 3), { label: "黄", value: "n1" }], chart_slider: ["n1"], chart_start: "empty" }, "reuse", [{ initial: 2, min: 0, max: 9, label: "k" }], new Map([[1, 6]]), { step: 2 }).facts;
  assert.equal(sliding.computed_by_program.chart_mean, "5.5");
  assert.equal(sliding.chart_shown_now, "all");
  // The line graph and a line the learner tilts have no line of best fit; a chart created in this section is not told.
  assert.deepEqual(facts({ ...LINE, chart_start: "all" }), { facts: { chart_shown_now: "all" } });
  assert.deepEqual(facts({ ...SCATTER, chart_line_kind: "tilt", chart_line: { slope: "n1", height: "n2" }, chart_start: "all" }, "reuse", [{ initial: 1, min: 0, max: 3, label: "a" }, { initial: 2, min: 0, max: 5, label: "b" }]), { facts: { chart_shown_now: "all" } });
  assert.deepEqual(facts({ ...SCATTER }, "create"), {});
  // Only the chart's hook is new: every other recipe's facts are the math plugin's, as before.
  assert.deepEqual(Object.keys(api.SECTION_FACTS).filter((name) => name !== "data_chart").sort(), ["base_ten_trade","circle_polygon_bounds","figure","function_plot","geometric_rearrangement","make_ten","place_value_chart","place_value_compare","place_value_times_ten","place_value_trade"]);
});

test("the chart shows exactly what was stated: chart_start, then each move's shown, never back (every combination)", () => {
  // Owner, 2026-12-04, after paid runs 6 to 8. Every combination of chart type, line kind, start and the moves of three
  // sections; after each section the chart is the furthest state stated so far (items shown, and whether the line is).
  const cases = {};
  for (const type of ["scatter", "bar"]) for (const kind of ["none"])
    for (const start of ["empty", "all", "best_fit"]) for (const first of [null, "2", "all", "best_fit"])
      for (const two of [null, "3", "all", "best_fit"]) for (const three of [null, "all", "best_fit"]) {
        cases[[type, kind, start, first, two, three].join("|")] = {
          parameters: { ...(type === "scatter" ? SCATTER : BAR), chart_line_kind: kind, chart_start: start },
          firstMoves: first ? [first] : [], moves: [two ? [two] : [], three ? [three] : []],
        };
      }
  // In batches: one script with every case is past Linux's limit on one argument (E2BIG in CI).
  const ids = Object.keys(cases);
  const result = {};
  for (let at = 0; at < ids.length; at += 48) Object.assign(result, generate(Object.fromEntries(ids.slice(at, at + 48).map((id) => [id, cases[id]]))));
  ok(result);
  const differs = [];
  for (const [id, r] of Object.entries(result)) {
    const [type, , start, ...moves] = id.split("|");
    const items = type === "scatter" ? SCATTER.chart_rows.length : BAR.chart_rows.length;
    const rank = (t) => (t === "best_fit" ? (type === "scatter" ? items + 1 : items) : t === "all" ? items : t === "empty" ? 0 : Number(t));
    const state = (n) => [Math.min(n, items), n > items ? 1 : 0];
    let now = type === "scatter" ? [r.content.points?.length ?? 0, (r.content.curves ?? []).length ? 1 : 0] : [r.content.shown ?? items, 0];
    let stated = rank(start);
    moves.forEach((move, section) => {
      if (move !== "") stated = Math.max(stated, rank(move));
      const list = type === "scatter" ? r.plotted[section] : r.revisions[section];
      if (list?.length) { const last = list.at(-1); now = type === "scatter" ? [last.points, last.curves.length ? 1 : 0] : [last ?? items, 0]; }
      if (JSON.stringify(now) !== JSON.stringify(state(stated))) differs.push(`${id} section ${section + 1}: shows ${now}, stated ${state(stated)}`);
    });
  }
  assert.equal(Object.keys(result).length, 288);
  assert.deepEqual(differs, []);
});
