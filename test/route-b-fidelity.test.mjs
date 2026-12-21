// Phase 3 whiteboard fidelity, fixes 3, 4a, 5 and 6 (owner-approved 2026-12-20; handoff
// north-star-phase3-fidelity-investigation/REPORT.md). Offline: hand-written replies through the generation path.
// - Fix 3: a set OLL puts back (its own check settles the parameter to another value), or one after which the card
//   draws as before, is recorded, never refused; a later section is told which of a card's parameters a set changes
//   now, when that is fewer than its list.
// - Fix 5: the balance may take a second card in a later section, one per lesson.
// - Fix 6: a stepped card's step may be written at create; left out, the card opens as before (its last step).
import assert from "node:assert/strict";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, callComponent, componentParameterValue, parameterLimits } from "octos-lesson-language";
import { create, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";
import { providerArgs } from "./route-b-signature-table.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const BA = "math/balance@1", AT = "math/algebra_tiles@1";
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const written = (component, args) => providerArgs(definitionOf(component), args);
// C21's shapes: 3 + 4 = □ + 5 as `missing` (what the retry outline's card was) and as `solve`, and the trial 7 as `compare`.
const MISSING = { question: "missing", left_boxes: 0, left_units: 7, left_groups: 1, right_boxes: 1, right_units: 5, right_groups: 1, letter: "□", reveal: false };
const SOLVE = { ...MISSING, question: "solve" };
const TRIAL = { question: "compare", left_boxes: 0, left_units: 7, left_groups: 1, right_boxes: 0, right_units: 12, right_groups: 1 };
// 3x + 2 − x − 5, C22's kind of card (collect: three steps).
const TILES = { question: "collect", first: [{ coefficient: 3, x: 1 }, { coefficient: 2 }, { coefficient: -1, x: 1 }, { coefficient: -5 }] };

const later = (args, sets) => ({
  offered: [BA], keep_requests: true,
  replies: {
    bootstrap: [{ outline: outline([{ feature: api.ROUTE_B_NAMES[BA] }]), first_section: { moments: [moment("The balance.", { visual_creates: [create(1, written(BA, args))] })] } }],
    section_2: [{ moments: [moment("Take 5 off both pans.", { sets: sets.map(([parameter, value]) => set(1, parameter, value)) })] }],
  },
});
const tiles = (args, sets) => ({
  offered: [AT], keep_requests: true,
  replies: {
    bootstrap: [{ outline: outline([{ feature: api.ROUTE_B_NAMES[AT] }], 1), first_section: { moments: [
      moment("The tiles.", { visual_creates: [create(1, written(AT, args))] }),
      ...sets.map(([parameter, value], index) => moment(`Step ${index + 1}.`, { sets: [set(1, parameter, value)] })),
    ] } }],
    section_1: [{ answer_activities: [] }],
  },
});
const twoBalances = (sections, second) => ({
  offered: [BA],
  replies: {
    bootstrap: [{ outline: { ...outline([{ feature: api.ROUTE_B_NAMES[BA] }], sections), course_visuals: [
      ...outline([{ feature: api.ROUTE_B_NAMES[BA] }], sections).course_visuals,
      ...second.map((create) => outline([{ feature: api.ROUTE_B_NAMES[BA], create, relation: "supporting", related: 1 }], sections).course_visuals[0]),
    ] }, first_section: { moments: [moment("Put 7 in: is it level?", { visual_creates: [create(1, written(BA, TRIAL))] })] } }],
    section_2: [{ moments: [moment("Now solve it.", { sets: [set(2, "step", 1)] })], course_visual_creates: { visual_2: { moment: 1, content: { parameters: written(BA, SOLVE) } } } }],
  },
});

// C22 reply 1's area model: (x − 1)(x + 1), created with cells unset (every cell filled), then `cells` 4 in a later moment.
const AM = "math/area_model@1";
const AREA = { question: "product", first: [{ coefficient: "1", x: 1 }, { coefficient: "-1" }], second: [{ coefficient: "1", x: 1 }, { coefficient: "1" }], first_whole: "x - 1", second_whole: "x + 1" };
const area = (args) => ({
  offered: [AM],
  replies: {
    bootstrap: [{ outline: outline([{ feature: api.ROUTE_B_NAMES[AM] }], 1), first_section: { moments: [
      moment("The four cells.", { visual_creates: [create(1, written(AM, args))] }),
      moment("Fill them in.", { sets: [set(1, "cells", 4)] }),
    ] } }],
    section_1: [{ answer_activities: [] }],
  },
});

const ROWS = runScenarios([
  { name: "area_unset_cells_4", ...area(AREA) },
  { name: "area_open_0_cells_4", ...area({ ...AREA, cells: 0 }) },
  { name: "missing_step", ...later(MISSING, [["step", 1], ["reveal", true]]) },
  { name: "solve_step", ...later(SOLVE, [["step", 1], ["reveal", true]]) },
  { name: "tiles_open_0", ...tiles({ ...TILES, step: 0 }, [["step", 1], ["step", 2]]) },
  { name: "tiles_unset", ...tiles(TILES, []) },
  { name: "two_balances", ...twoBalances(2, [2]) },
  { name: "three_balances", ...twoBalances(3, [2, 3]) },
  { name: "second_same_section", ...twoBalances(2, [1]) },
]);

test("fix 3: a step set on a balance with no steps compiles as written and is recorded as put back; a solve's is not", () => {
  const row = ROWS.missing_step;
  assert.ok(!row.error, row.error?.message);
  assert.deepEqual(row.rejected, []);
  // The set reaches the lesson unchanged (OLL draws step 0 there, as before): nothing refused, nothing removed.
  assert.deepEqual(row.sets.map(({ target, value }) => [target, value]), [["step", 1], ["reveal", true]]);
  const settled = row.adjustments.filter((each) => each.kind === "component_set_settled");
  assert.equal(settled.length, 1, JSON.stringify(row.adjustments));
  assert.match(settled[0].detail, /^\$lessonPlan\.sections\[1\]\.moments\[0\]\.actions\[0\]: step = 1 on the card of section 1, item 1 is drawn as \{"step":0\} \(this solve has 0 steps: the last is drawn\)$/u);
  const solve = ROWS.solve_step;
  assert.ok(!solve.error, solve.error?.message);
  assert.deepEqual(solve.adjustments.filter((each) => each.kind === "component_set_settled"), []);
});

test("fix 3: a set after which the card draws as before is recorded, never refused (C22: cells 4 on an area model already full)", () => {
  const row = ROWS.area_unset_cells_4;
  assert.ok(!row.error, row.error?.message);
  assert.deepEqual(row.rejected, []);
  assert.deepEqual(row.sets.map(({ target, value }) => [target, value]), [["cells", 4]]);
  assert.deepEqual(row.adjustments.map(({ kind, detail }) => [kind, detail]), [["component_set_no_change", "$lessonPlan.sections[0].moments[1].actions[0]: cells = 4 on the card of section 1, item 1: the card draws as before"]]);
  // Opened at 0 (fix 6), the same set fills the cells: nothing recorded.
  assert.ok(!ROWS.area_open_0_cells_4.error, ROWS.area_open_0_cells_4.error?.message);
  assert.deepEqual(ROWS.area_open_0_cells_4.adjustments, []);
});

test("fix 3: a later section is told what a set changes on a card only where OLL gives fewer controls than its list", () => {
  const visual = (name) => ROWS[name].requests.find((request) => request.section === 2).prompt.visuals_for_section[0];
  assert.deepEqual(visual("missing_step").sets_change, ["reveal"]);
  assert.equal("sets_change" in visual("solve_step"), false);
  // As OLL's limits say (the one source): no step control on a balance that is not solve.
  assert.equal(parameterLimits(definitionOf(BA), callComponent({ component: BA, args: MISSING }), "step"), undefined);
  assert.deepEqual(api.routeBLiveSets(BA, callComponent({ component: BA, args: MISSING })), ["reveal"]);
  assert.equal(api.routeBLiveSets(BA, callComponent({ component: BA, args: SOLVE })), undefined);
  // The sets line says what the field means.
  assert.match(ROWS.missing_step.requests.find((request) => request.section === 2).system, /有 sets_change 时，sets 此刻只能改变这张卡片的这几项/u);
});

test("fix 4a: the balance guide says which questions have steps, that solve takes □, and that a trial is a compare", () => {
  const guide = api.routeBGuidance(BA);
  assert.match(guide, /只有 solve 有解方程的步骤/u);
  assert.match(guide, /compare、compare_named 和 missing 没有步骤，step 不改变它们的秤盘/u);
  assert.match(guide, /solve 的字母可以是 □（3 \+ 4 = □ \+ 2 写成 solve 时，step 1 两边各拿走 2）/u);
  assert.match(guide, /试填一个数（把 □ 换成这个数，两边还一样重吗）是 compare/u);
  assert.match(guide, /课中可以改变 step（只有 solve）和是否写出答案/u);
  // The practice-target-only value is unchanged (OLL decision 0042 §20.6): never a set.
  assert.match(guide, /Practice targets only, never a set: value: /u);
});

test("fix 5: a second balance in a later section is accepted, one per lesson; in the same section it is not", () => {
  const row = ROWS.two_balances;
  assert.ok(!row.error, row.error?.message);
  assert.deepEqual(row.rejected, []);
  assert.deepEqual(row.writes.filter((each) => each.component === BA).map((each) => each.args.question), ["compare", "solve"]);
  assert.deepEqual(row.adjustments.filter((each) => each.kind === "component_set_settled"), []);
  for (const name of ["three_balances", "second_same_section"]) {
    const messages = [ROWS[name].error?.message ?? "", ...ROWS[name].rejected.map((each) => each.message)].join(" ");
    assert.match(messages, /already has course visual 1; reuse it or declare an explicit comparison/u, name);
  }
  assert.deepEqual([...api.ROUTE_B_SECOND_CARD], [BA]);
  assert.match(api.routeBGuidance(BA), /outline 在那一节再规划一张天平卡片（一课最多两张）/u);
});

test("fix 6: a stepped card's step at create opens it there; left out, the card opens on its last step as before", () => {
  const open = ROWS.tiles_open_0;
  assert.ok(!open.error, open.error?.message);
  assert.deepEqual(open.rejected, []);
  assert.deepEqual(open.adjustments, []);
  const card = open.writes.find((each) => each.component === AT);
  assert.equal(card.args.step, 0);
  assert.deepEqual(open.sets.map(({ target, value }) => [target, value]), [["step", 1], ["step", 2]]);
  const unset = ROWS.tiles_unset.writes.find((each) => each.component === AT);
  assert.equal("step" in unset.args, false);
  // The schema offers it, optional; the guide names the steps as OLL does and says what each opening shows.
  const schema = JSON.stringify(api.buildLessonPlanBootstrapJsonSchema(1, [AT]));
  assert.match(schema, /"step":\{"type":"integer"\}/u);
  const guide = api.routeBGuidance(AT);
  assert.match(guide, /collect 是 0 散着、1 同类放在一起、2 去掉零对/u);
  assert.match(guide, /subtract 是 0 两个式子、1 先加零对、2 拿走第二个式子、3 同类放在一起、4 去掉零对/u);
  assert.match(guide, /不写 step 时卡片一出来就是最后一步（化简好的块），写 step 0 时从第一步开始/u);
  assert.match(guide, /课中可以改变 step 和是否写出答案/u);
});

test("fix 6: the opening steps are exactly OLL's stepped program parameters that open on their last step, but the area model's split", () => {
  // OLL's metadata, the one source: a program parameter a lesson changes, a whole number, with no default and a rule
  // for unset. The area model's first_split is such a parameter but no step (how the first factor is split), so it stays
  // the program's. A new OLL parameter of this kind fails here until it is reviewed.
  const candidates = FIRST_PARTY_COMPONENTS.flatMap((definition) => definition.signature
    .filter((parameter) => parameter.program && parameter.access === "adjustable" && parameter.model !== "none" && parameter.model !== "target"
      && parameter.type === "integer" && parameter.default === undefined && typeof definition.unset === "function")
    .map((parameter) => `${definition.id}@${definition.major} ${parameter.name}`)).sort();
  assert.deepEqual(candidates, [...Object.entries(api.ROUTE_B_OPENING_STEP).map(([component, name]) => `${component} ${name}`), "math/area_model@1 first_split"].sort());
  const samples = {
    "math/area_model@1": { question: "product", first: [{ coefficient: "40" }, { coefficient: "7" }], second: [{ coefficient: "20" }, { coefficient: "3" }], first_whole: "47", second_whole: "23" },
    "math/algebra_tiles@1": TILES,
    "math/sample_space@1": { question: "count", first: [{ label: "H" }, { label: "T" }], second: [{ label: "1" }, { label: "2" }, { label: "3" }] },
    "math/venn@1": { question: "sort", sets: [{ label: "even", rule: "even" }, { label: "multiple of 3", rule: "multiple_of", number: 3 }], items: [{ label: "2", number: 2 }, { label: "3", number: 3 }, { label: "6", number: 6 }, { label: "7", number: 7 }] },
  };
  for (const [component, name] of Object.entries(api.ROUTE_B_OPENING_STEP)) {
    const definition = definitionOf(component);
    const unset = callComponent({ component, args: samples[component] });
    const limits = parameterLimits(definition, unset, name);
    assert.ok(limits.max > 0, `${component} ${name}`);
    // Left out: the last step (the answer in sight). Written 0: the start.
    assert.equal(componentParameterValue(unset, name), limits.max, `${component} ${name} unset`);
    assert.equal(componentParameterValue(callComponent({ component, args: { ...samples[component], [name]: 0 } }), name), 0, `${component} ${name} 0`);
    // Offered to the create as an optional whole number, never required.
    const properties = api.routeBSchemaProperties(component);
    assert.deepEqual(properties[name], { type: "integer" }, `${component} ${name}`);
    assert.equal(api.routeBRequiredParameters(component, samples[component]).includes(name), false, `${component} ${name}`);
  }
});
