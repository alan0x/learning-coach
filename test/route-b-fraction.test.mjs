// Fraction models as route B components (Phase 2B-4; OLL decision 0037): fraction_parts, fraction_strips and
// hundred_grid. Free table, as the tape family's (test/route-b-tape.test.mjs): for each new component, the argument
// combinations its signature allows (test/route-b-signature-table.mjs, generated from OLL's signatures) and the design's
// named rows are written by a stubbed reply and run through the real generation path to a compiled lesson, with no model
// call. Combinations OLL refuses (`valid`: decision 0037 §7) are refused by name and asked once more. Then: the request
// schemas, every adjustable parameter set in a later section, told each card's facts as OLL computes them and the
// learner's range with the card's size locked to what the lesson drew (0037 §5, owner); practice targets; mixed offers;
// Jev's lines as OLL writes them; Jev's top 3; the retired fraction model kept an off trial.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, callComponent, componentCardFacts, planLessonSet } from "octos-lesson-language";
import { MATH_COMPONENT_LINES } from "octos-lesson-language/plugin-math";
import { BAR, barArgs, create, keyed as keyedCreate, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";
import { combinations, parameterSets, providerArgs } from "./route-b-signature-table.mjs";
import { ROUTE_B_JEV_LINES } from "../scripts/eval-math-expressiveness.mjs";
import Ajv from "ajv";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

const FP = "math/fraction_parts@1", FS = "math/fraction_strips@1", HG = "math/hundred_grid@1";
const NEW = [FP, FS, HG];
const SH = "math/share@1", UB = "math/unit_bars@1";
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const featureOf = (component) => api.ROUTE_B_NAMES[component];
const PRACTICE = { answer_activities: [] };
const keyed = (position, component, parameters) => keyedCreate(position, featureOf(component), parameters);
/** As the provider writes them, and as OLL receives them (the three take whole numbers only). */
const written = (component, args) => providerArgs(definitionOf(component), args);
const plain = (value) => JSON.parse(JSON.stringify(value));

// --- The table ---------------------------------------------------------------------------------------------------
const BASE = { [FP]: () => ({}), [FS]: () => ({}), [HG]: () => ({}) };
const VALUES = { [FP]: {}, [FS]: {}, [HG]: {} };
/** The design's named rows, beside the generated ones. */
const NAMED = {
  [FP]: {
    three_quarters: { numerator: 3, denominator: 4, label: "Pizza" },
    unit_fraction_circle: { numerator: 1, denominator: 8, shape: "circle" },
    improper_mixed: { numerator: 7, denominator: 4, shape: "circle", as_mixed: true },
    whole_number: { numerator: 8, denominator: 4, as_mixed: true },
    recut: { numerator: 3, denominator: 4, split: 2 },
    rectangle_twelfths: { numerator: 5, denominator: 12, shape: "rectangle" },
    six_wholes_recut: { numerator: 36, denominator: 6, shape: "rectangle", split: 4 },
    hidden: { numerator: 2, denominator: 3, reveal: false },
  },
  [FS]: {
    wall: { strips: [{ numerator: 1, denominator: 2 }, { numerator: 1, denominator: 3 }, { numerator: 1, denominator: 4 }, { numerator: 1, denominator: 6 }] },
    equivalent: { strips: [{ numerator: 2, denominator: 3, label: "Ana" }, { numerator: 4, denominator: 6, label: "Ben" }], common_unit: true },
    common_unit_twelfths: { strips: [{ numerator: 3, denominator: 4 }, { numerator: 5, denominator: 6 }], common_unit: true, reveal: false },
    zero_and_one: { strips: [{ numerator: 0, denominator: 5 }, { numerator: 5, denominator: 5 }] },
  },
  [HG]: {
    hundredths: { shaded: 35 },
    percent: { shaded: 35, show_percent: true },
    second_grid: { shaded: 135, show_percent: true },
    tenths: { shaded: 7, unit: "tenths" },
    tenths_two: { shaded: 20, unit: "tenths", show_fraction: false },
    none: { shaded: 0 },
  },
};
const SINGLE = [];
for (const component of NEW) {
  const definition = definitionOf(component);
  for (const [name, args] of Object.entries(combinations(definition, { values: VALUES[component], base: BASE[component] }))) SINGLE.push({ name: `${featureOf(component)}:${name}`, component, args });
  for (const [name, args] of Object.entries(NAMED[component])) SINGLE.push({ name: `${featureOf(component)}:named:${name}`, component, args });
}
/** Whether OLL takes a combination at the call (the stubbed lesson compiles it, or refuses it by name). */
const takes = ({ component, args }) => { try { callComponent({ component, args }); return true; } catch { return false; } };

/** A create OLL takes, for a section asked once more. */
const FIXED = {
  [FP]: { numerator: 3, denominator: 4 },
  [FS]: { strips: [{ numerator: 1, denominator: 2 }, { numerator: 1, denominator: 3 }] },
  [HG]: { shaded: 35 },
};
const oneSection = (component, args) => ({
  offered: [component],
  replies: { bootstrap: [{ outline: outline([{ feature: featureOf(component) }], 1), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(component, args))] })] } }], section_1: [PRACTICE] },
});
const refusedSection = (component, args) => ({
  offered: [component],
  replies: {
    ...oneSection(component, args).replies,
    section_1: [{ moments: [moment("Again.")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: written(component, FIXED[component]) } } } }, PRACTICE],
  },
});
const keyedReply = (component, args) => ({
  outline: outline([{ feature: "bar_chart" }, { feature: featureOf(component), relation: "supporting", related: 1 }], 1),
  first_section: { moments: [moment("Two pictures.", { visual_creates: [keyedCreate(1, "bar_chart", barArgs()), keyed(2, component, written(component, args))] })] },
});

// --- Later sections: every adjustable parameter of each component -------------------------------------------------------
const LATER = [
  { name: "fraction_parts", component: FP, args: { numerator: 3, denominator: 4 }, first: [["split", 2]], later: [["numerator", 2], ["denominator", 6], ["as_mixed", true], ["reveal", false]] },
  { name: "fraction_strips", component: FS, args: { strips: [{ numerator: 1, denominator: 2 }, { numerator: 1, denominator: 3 }] }, first: [["common_unit", true]], later: [["strips.r1.numerator", 2], ["strips.r1.denominator", 4], ["strips.r2.numerator", 2], ["strips.r2.denominator", 6], ["reveal", false], ["aligned", true]] },
  { name: "hundred_grid", component: HG, args: { shaded: 3, unit: "tenths" }, first: [["show_percent", true], ["unit", "hundredths"]], later: [["shaded", 60], ["show_fraction", false], ["show_decimal", false], ["reveal", false]] },
  // The area card (OLL decision 0049): 1 dm² filled by columns, its answer held back, then the larger units.
  { name: "hundred_grid_area", component: HG, args: { shaded: 0, area: "square_decimeter" }, first: [["shaded", 30]], later: [["reveal", false], ["shaded", 100], ["area", "square_meter"]] },
];
const adjustable = (component) => parameterSets(definitionOf(component))[0].parameters
  .flatMap((parameter) => parameter.type === "rows"
    ? parameter.rows.fields.filter((field) => field.access === "adjustable").map((field) => `${parameter.name}.${field.name}`)
    : parameter.access === "adjustable" ? [parameter.name] : []);

const PRACTICE_TARGETS = [
  { name: "fraction_parts", component: FP, args: { numerator: 3, denominator: 4 }, target: ["numerator", 2] },
  { name: "fraction_strips", component: FS, args: FIXED[FS], target: ["strips.r2.numerator", 2] },
  { name: "hundred_grid", component: HG, args: { shaded: 35 }, target: ["shaded", 70], term: { unit: "hundredths" } },
];

/** The lesson draws one whole (3/4); a later lesson set to 7/4 widens the card to two, recorded by OLL as the lesson's own. */
const WIDENED = { component: FP, args: { numerator: 3, denominator: 4 }, set: ["numerator", 7] };

/** The unit switch's rows: the card drawn, the sets of one moment as written, then what OLL is given and what it ends at. */
const UNIT_SWITCH = [
  { name: "fm07", args: { shaded: 6, unit: "tenths" }, sets: [["unit", "hundredths"], ["shaded", 60]], given: ["unit", "shaded"], end: 60, reordered: false },
  { name: "shaded_first", args: { shaded: 6, unit: "tenths" }, sets: [["shaded", 60], ["unit", "hundredths"]], given: ["unit", "shaded"], end: 60, reordered: true },
  { name: "small_shaded_first", args: { shaded: 6, unit: "tenths" }, sets: [["shaded", 3], ["unit", "hundredths"]], given: ["unit", "shaded"], end: 3, reordered: true },
  { name: "timed_apart", args: { shaded: 6, unit: "tenths" }, sets: [["shaded", 3, "before_speech"], ["unit", "hundredths"]], given: ["shaded", "unit"], end: 30, reordered: false },
  { name: "timed_unit_after", args: { shaded: 6, unit: "tenths" }, sets: [["unit", "hundredths", "after_speech"], ["shaded", 60, "before_speech"]], given: ["unit"], end: 60, reordered: false, left_out: true },
  { name: "timed_unit_before", args: { shaded: 6, unit: "tenths" }, sets: [["shaded", 60, "after_speech"], ["unit", "hundredths", "before_speech"]], given: ["unit", "shaded"], end: 60, reordered: false },
  { name: "alone", args: { shaded: 6, unit: "tenths" }, sets: [["unit", "hundredths"]], given: ["unit"], end: 60, reordered: false },
  { name: "to_tenths", args: { shaded: 130 }, sets: [["unit", "tenths"], ["show_percent", true]], given: ["unit", "show_percent"], end: 13, reordered: false },
  { name: "to_tenths_not_whole", args: { shaded: 35 }, sets: [["unit", "tenths"], ["show_percent", true]], given: ["show_percent"], end: 35, reordered: false, left_out: true },
  // Owner 2026-12-09 (FR-06, final rerun): a switch with its new count always plays, and a count is never kept in the old
  // unit. 35 hundredths has no whole form in tenths, so the count goes first in hundredths (30), then the switch: 3 tenths.
  { name: "to_tenths_with_count", args: { shaded: 35 }, sets: [["unit", "tenths"], ["shaded", 3]], given: ["shaded", "unit"], values: [30, "tenths"], end: 3, kinds: ["component_set_reordered"], count_first: true },
  { name: "to_tenths_with_count_after_speech", args: { shaded: 35 }, sets: [["unit", "tenths", "after_speech"], ["show_percent", true], ["shaded", 4, "after_speech"]], given: ["show_percent", "shaded", "unit"], values: [true, 40, "tenths"], end: 4, kinds: ["component_set_reordered"], count_first: true },
  // The count written first is in the new unit too (unit first): 30 tenths is past the card, so both stay out; 0.35 stays.
  { name: "to_tenths_count_written_first", args: { shaded: 35 }, sets: [["shaded", 30], ["unit", "tenths"]], given: [], end: 35, kinds: ["component_set_left_out", "component_set_left_out"] },
  { name: "to_tenths_count_past_card", args: { shaded: 35 }, sets: [["unit", "tenths"], ["shaded", 25]], given: [], end: 35, kinds: ["component_set_left_out", "component_set_left_out"] },
  // A count in another phase is not written with the switch: it stays, in the unit the card has then.
  { name: "to_tenths_count_other_phase", args: { shaded: 35 }, sets: [["unit", "tenths", "after_speech"], ["shaded", 30, "before_speech"]], given: ["shaded", "unit"], end: 3, reordered: false },
  // Another set of the section refused (all its sets come out and go back one by one): the pair still goes back together.
  { name: "to_tenths_with_count_and_refused", args: { shaded: 35 }, sets: [["unit", "tenths"], ["shaded", 3], ["shaded", 500, "after_speech"]], given: ["shaded", "unit"], values: [30, "tenths"], end: 3, kinds: ["component_set_left_out", "component_set_reordered"], count_first: true },
  // The count written before its switch: the switch moves ahead (unit first), then the count goes first in hundredths.
  { name: "to_tenths_count_before_switch", args: { shaded: 35 }, sets: [["shaded", 3], ["unit", "tenths"]], given: ["shaded", "unit"], values: [30, "tenths"], end: 3, kinds: ["component_set_reordered", "component_set_reordered"] },
  { name: "to_hundredths_with_count", args: { shaded: 6, unit: "tenths" }, sets: [["unit", "hundredths"], ["shaded", 65]], given: ["unit", "shaded"], end: 65, reordered: false },
  { name: "other_switches_stay", args: { shaded: 6, unit: "tenths" }, sets: [["show_percent", true], ["unit", "hundredths"], ["shaded", 70]], given: ["show_percent", "unit", "shaded"], end: 70, reordered: false },
  { name: "only_ahead_of_shaded", args: { shaded: 6, unit: "tenths" }, sets: [["show_percent", true], ["shaded", 7], ["unit", "hundredths"]], given: ["show_percent", "unit", "shaded"], end: 7, reordered: true, before: 1 },
];

/**
 * Option A (owner 2026-12-08): a practice target on a hundred grid's shaded states the unit its number counts; the
 * program converts it to the card's unit where the task opens. [name, card, section 2's sets, target, its unit, then
 * the task's value (or the reason it is left out), converted?]
 */
const PRACTICE_UNIT = [
  ["switched_tenths_target", { shaded: 6, unit: "tenths" }, [["unit", "hundredths"], ["shaded", 60]], 4, "tenths", 40, true],
  ["switched_hundredths_target", { shaded: 6, unit: "tenths" }, [["unit", "hundredths"], ["shaded", 60]], 40, "hundredths", 40, false],
  ["tenths_card_tenths_target", { shaded: 6, unit: "tenths" }, [], 4, "tenths", 4, false],
  ["tenths_card_hundredths_target", { shaded: 6, unit: "tenths" }, [], 40, "hundredths", 4, true],
  ["tenths_card_not_whole_tenths", { shaded: 6, unit: "tenths" }, [], 45, "hundredths", "component_target_term", false],
  ["no_unit_stated", { shaded: 6, unit: "tenths" }, [], 4, undefined, "component_target_term", false],
  ["switched_past_one_square", { shaded: 6, unit: "tenths" }, [["unit", "hundredths"]], 15, "tenths", "component_target_range", true],
  ["hundredths_card_tenths_target", { shaded: 60 }, [], 7, "tenths", 70, true],
  ["default_unit_card_hundredths_target", { shaded: 60 }, [], 70, "hundredths", 70, false],
];

const TABLE = runScenarios([
  ...SINGLE.map(({ name, component, args }) => ({ name, keep_requests: true, ...(takes({ component, args }) ? oneSection(component, args) : refusedSection(component, args)) })),
  ...NEW.map((component) => ({ name: `keyed_schema:${featureOf(component)}`, keep_requests: true, offered: [BAR, component], replies: { section_1: [PRACTICE],
    bootstrap: [keyedReply(component, FIXED[component])] } })),
  // Refused by name (decision 0037 §7), asked once more.
  { name: "refused:seven_wholes", keep_requests: true, ...refusedSection(FP, { numerator: 13, denominator: 2 }) },
  { name: "refused:too_many_pieces", keep_requests: true, ...refusedSection(FP, { numerator: 1, denominator: 12, split: 3 }) },
  { name: "refused:common_unit_past_24", keep_requests: true, ...refusedSection(FS, { strips: [{ numerator: 1, denominator: 4 }, { numerator: 2, denominator: 7 }], common_unit: true }) },
  { name: "refused:tenths_past_two", keep_requests: true, ...refusedSection(HG, { shaded: 21, unit: "tenths" }) },
  ...LATER.map(({ name, component, args, first, later }) => ({
    name: `later:${name}`, keep_requests: true, offered: [component],
    replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [
        moment("The first one.", { visual_creates: [create(1, written(component, args))] }),
        moment("A change.", { sets: first.map(([parameter, value]) => set(1, parameter, value)) }),
      ] } }],
      section_2: [{ moments: [moment("Now the rest.", { sets: later.map(([parameter, value]) => set(1, parameter, value)) })] }],
    },
  })),
  {
    name: "later:widened", keep_requests: true, offered: [FP],
    replies: {
      bootstrap: [{ outline: outline([{ feature: "fraction_parts" }]), first_section: { moments: [
        moment("Three quarters.", { visual_creates: [create(1, written(FP, WIDENED.args))] }),
        moment("Seven quarters.", { sets: [set(1, ...WIDENED.set)] }),
      ] } }],
      section_2: [{ moments: [moment("Look again.")] }],
    },
  },
  ...PRACTICE_TARGETS.map(({ name, component, args, target: [parameter, value], term }) => ({
    name: `practice:${name}`, offered: [component], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(component, args))] })] } }],
      section_2: [{ moments: [moment("Look again.")], component_activities: [{ ...set(1, parameter, value), ...(term ?? {}), goal: "Change it." }] }],
    },
  })),
  // A practice target the learner cannot reach on the card the lesson drew: 7/4 on a card of one whole (the card's size
  // is locked to what the lesson draws, 0037 §5), a second square on a card of one.
  ...[["parts_past_lock", FP, { numerator: 3, denominator: 4 }, ["numerator", 7]], ["grid_past_lock", HG, { shaded: 35 }, ["shaded", 135], { unit: "hundredths" }]]
    .map(([name, component, args, [parameter, value], term]) => ({
      name: `practice:${name}`, offered: [component], replies: {
        bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(component, args))] })] } }],
        section_2: [{ moments: [moment("Look again.")], component_activities: [{ ...set(1, parameter, value), ...(term ?? {}), goal: "Change it." }] }],
      },
    })),
  // A set on a hidden choice or name: fixed once the component is called (OLL), left out and recorded.
  ...[[FP, FIXED[FP], "shape", "circle", "reveal"]]
    .map(([component, args, parameter, value, other]) => ({
      name: `later:hidden:${featureOf(component)}:${parameter}`, offered: [component], replies: {
        bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("A", { visual_creates: [create(1, written(component, args))] })] } }],
        section_2: [{ moments: [moment("B", { sets: [set(1, parameter, value), set(1, other, true)] })] }],
      },
    })),
  // OLL decision 0037 amendment 1: the lesson switches a hundred grid's unit; Coach compiles the switch ahead of the
  // moment's other sets on that card at the same time, so a shaded written with it is in the new unit.
  ...UNIT_SWITCH.map(({ name, args, sets }) => ({
    name: `unit:${name}`, offered: [HG], replies: {
      bootstrap: [{ outline: outline([{ feature: "hundred_grid" }]), first_section: { moments: [moment("Six tenths.", { visual_creates: [create(1, written(HG, args))] })] } }],
      section_2: [{ moments: [moment("Now in hundredths.", { sets: sets.map(([parameter, value, timing]) => ({ ...set(1, parameter, value), ...(timing ? { timing } : {}) })) })] }],
    },
  })),
  ...PRACTICE_UNIT.map(([name, args, sets, value, unit]) => ({
    name: `practice_unit:${name}`, offered: [HG], replies: {
      bootstrap: [{ outline: outline([{ feature: "hundred_grid" }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(HG, args))] })] } }],
      section_2: [{ moments: [moment("Look again.", { sets: sets.map(([parameter, each]) => set(1, parameter, each)) })],
        component_activities: [{ ...set(1, "shaded", value), ...(unit ? { unit } : {}), goal: "Change it." }, { ...set(1, "show_percent", true), goal: "Show the percent." }] }],
    },
  })),
  // A one-section lesson: its card practice comes from the practice request after the lesson, which offers the term too.
  ...[["one_section_tenths_target", { shaded: 60 }, 4, "tenths", 40], ["one_section_no_unit", { shaded: 60 }, 40, undefined, null]].map(([name, args, value, unit]) => ({
    name: `practice_unit:${name}`, keep_requests: true, offered: [HG], replies: {
      bootstrap: [{ outline: outline([{ feature: "hundred_grid" }], 1), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(HG, args))] })] } }],
      section_1: [{ answer_activities: [], component_activities: [{ ...set(1, "shaded", value), ...(unit ? { unit } : {}), goal: "Change it." }] }],
    },
  })),
  // Mixed offers: the three together; fraction_parts beside share (a fraction of a set) and beside unit_bars (of an amount).
  { name: "mixed:three_fraction", keep_requests: true, offered: NEW, replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "fraction_parts" }, { feature: "fraction_strips", relation: "supporting", related: 1 }, { feature: "hundred_grid", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Three pictures.", { visual_creates: NEW.map((component, index) => keyed(index + 1, component, written(component, FIXED[component]))) })] },
  }] } },
  { name: "mixed:parts+share+unit_bars", keep_requests: true, offered: [FP, SH, UB], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "fraction_parts" }, { feature: "share", relation: "supporting", related: 1 }, { feature: "unit_bars", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Three pictures.", { visual_creates: [
      keyed(1, FP, written(FP, { numerator: 2, denominator: 3 })),
      keyed(2, SH, { total: 12, by: "groups", count: 3 }),
      keyed(3, UB, providerArgs(definitionOf(UB), { bars: [{ units: 3 }], given: "total", value: 12, shaded: 2 })),
    ] })] },
  }] } },
]);

// --- Tests ---------------------------------------------------------------------------------------------------------
test("fraction models: three components joined to route B after the tape family, each read from its Jev line, each with a guide naming no control", () => {
  assert.deepEqual(api.ROUTE_B_COMPONENTS.slice(13, 16), NEW);
  // The number line family follows them (Phase 2B-5; test/route-b-number-line.test.mjs).
  assert.equal(api.ROUTE_B_COMPONENTS.length, 34);
  assert.deepEqual(NEW.map(featureOf), ["fraction_parts", "fraction_strips", "hundred_grid"]);
  for (const component of NEW) {
    assert.ok(definitionOf(component), component);
    assert.equal(api.RECIPE_PLUGIN[component], "math");
    const guidance = api.routeBGuidance(component);
    for (const parameter of definitionOf(component).signature) assert.ok(guidance.includes(`${parameter.name}: ${parameter.meaning}`), `${component} ${parameter.name}`);
    assert.doesNotMatch(guidance.split(" Parameters: ")[0], /滑块|滑杆|按钮|拖|点击|点按|轻触|勾选|开关|控件|slider|button|drag|click|tap|checkbox|toggle|switch/iu, component);
  }
  // What each guide must state: how many wholes; when another component fits better; the recut; the common unit's cap.
  const guide = (component) => api.routeBGuidance(component).split(" Parameters: ")[0];
  assert.match(guide(FP), /最多 6 个/u);
  assert.match(guide(FP), /一个整体最多 24 份/u);
  assert.match(guide(FP), /用 share/u);
  assert.match(guide(FP), /用 unit_bars/u);
  assert.match(guide(FS), /每条最多一个整体/u);
  assert.match(guide(FS), /最小公倍数不能大于 24/u);
  assert.match(guide(HG), /超过 100 画第二个方块/u);
  assert.match(guide(HG), /tenths 时[^；]*0 到 20/u);
});

test("Jev's lines of the three are OLL's own, after every earlier line; the retired fraction model's line is out of the standing lines", async () => {
  const trialLines = JSON.parse(await readFile(new URL("../eval/jev-component-lines-trial.json", import.meta.url), "utf8"));
  for (const component of NEW) assert.equal(trialLines[featureOf(component)], MATH_COMPONENT_LINES[featureOf(component)], component);
  assert.deepEqual(Object.keys(trialLines).slice(12, 15), NEW.map(featureOf));
  assert.deepEqual([...ROUTE_B_JEV_LINES], Object.keys(trialLines));
  for (const line of NEW.map(featureOf)) assert.ok(trialLines[line].length <= 200, line);
  const production = JSON.parse(await readFile(new URL("../eval/jev-component-lines.json", import.meta.url), "utf8"));
  for (const component of NEW) assert.equal(featureOf(component) in production, false, component);
  // Decision 0037 §1 and §10: the five-view fraction model is no longer asked for; OLL's question has no line for it.
  assert.equal("fraction_model" in production, false);
  assert.equal("fraction_model" in MATH_COMPONENT_LINES, false);
});

test("the retired fraction model is gone from Coach since the cleanup after Phase 2B-4 (0037 §1): no trial, no recipe", () => {
  // Its OLL card and player stay, so saved lessons play; Coach no longer offers, compiles or names it.
  assert.equal(api.TRIAL_RECIPES.includes("fraction_model"), false);
  assert.equal(api.OFFERED_RECIPES.includes("fraction_model"), false);
  assert.equal(api.RETIRED_RECIPES.includes("fraction_model"), false);
  assert.equal("fraction_model" in api.RECIPE_PLUGIN, false);
});

test("the request schemas: one object per component, every number a whole number (no decimals opened)", () => {
  const parameters = (component) => api.buildLessonPlanBootstrapJsonSchema(1, [component]).properties.first_section.properties.moments.items.properties.visual_creates.items.properties.content.properties.parameters;
  for (const component of NEW) {
    const schema = parameters(component);
    assert.equal(schema.type, "object", component);
    assert.equal("anyOf" in schema, false, component);
  }
  assert.deepEqual(parameters(FP).required, ["numerator", "denominator"]);
  assert.deepEqual(Object.keys(parameters(FP).properties), ["numerator", "denominator", "shape", "split", "as_mixed", "reveal", "label"]);
  assert.deepEqual(parameters(FS).required, ["strips"]);
  assert.deepEqual(parameters(FS).properties.strips.items.required, ["numerator", "denominator"]);
  assert.deepEqual(parameters(HG).required, ["shaded"]);
  // No decimal in any of the three (a set's number is always one, as for every card).
  for (const component of NEW) assert.doesNotMatch(JSON.stringify(parameters(component)), /modelDecimal|"number"/u, component);
});

test("every argument combination of each signature compiles as written, or is refused by name and asked once more (decision 0037 §7)", () => {
  const refused = SINGLE.filter((row) => !takes(row)).map(({ name }) => name);
  for (const { name, component, args } of SINGLE) {
    const row = TABLE[name];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    if (refused.includes(name)) {
      assert.equal(row.rejected.length, 1, name);
      assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], name);
      assert.deepEqual(row.writes, [{ component, args: plain(FIXED[component]) }], name);
      continue;
    }
    assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    assert.deepEqual(row.adjustments, [], name);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "practice_1"], name);
    // Passed to OLL as written: nothing filled in, renamed or settled by Coach.
    assert.deepEqual(row.writes, [{ component, args: plain(args) }], name);
  }
  // Exactly the generated combinations decision 0037 §7 refuses: a numerator past six wholes, a strip past one whole,
  // more than 20 tenths.
  assert.deepEqual(refused, ["fraction_parts:numerator_at_max", "fraction_strips:strips.numerator_at_max", "hundred_grid:unit_tenths"]);
  assert.match(TABLE["fraction_parts:numerator_at_max"].rejected[0].message, /72\/4 needs 18 wholes: the card draws at most 6/u);
  assert.match(TABLE["fraction_strips:strips.numerator_at_max"].rejected[0].message, /each strip is one whole/u);
  assert.match(TABLE["hundred_grid:unit_tenths"].rejected[0].message, /at most 20 \(two wholes\)/u);
  // The table's size, per component: a change to a signature changes it, and this line says so.
  assert.deepEqual(Object.fromEntries(NEW.map((component) => [featureOf(component), SINGLE.filter((row) => row.component === component).length])),
    { fraction_parts: 23, fraction_strips: 17, hundred_grid: 21 });
});

test("every combination of the table under Ajv, against its own request's schema and the keyed one beside the bar chart", () => {
  const ajv = new (Ajv.default ?? Ajv)({ strict: false });
  const keyedValidate = Object.fromEntries(NEW.map((component) => [component, ajv.compile(TABLE[`keyed_schema:${featureOf(component)}`].requests[0].schema)]));
  const invalid = [];
  for (const { name, component, args } of SINGLE) {
    const single = ajv.compile(TABLE[name].requests[0].schema);
    if (!single(oneSection(component, args).replies.bootstrap[0])) invalid.push(`single ${name}: ${JSON.stringify(single.errors?.slice(0, 1))}`);
    if (!keyedValidate[component](keyedReply(component, args))) invalid.push(`keyed ${name}: ${JSON.stringify(keyedValidate[component].errors?.slice(0, 1))}`);
  }
  assert.deepEqual(invalid, []);
  for (const component of NEW) assert.deepEqual(TABLE[`keyed_schema:${featureOf(component)}`].rejected, [], component);
});

test("refused by name and asked once more: seven wholes, more than 24 pieces, a common unit past 24, more than 20 tenths", () => {
  const expected = {
    "refused:seven_wholes": /13\/2 needs 7 wholes: the card draws at most 6/u,
    "refused:too_many_pieces": /24/u,
    "refused:common_unit_past_24": /28/u,
    "refused:tenths_past_two": /'shaded' is 21 tenths: at most 20 \(two wholes\)/u,
  };
  for (const [name, message] of Object.entries(expected)) {
    const row = TABLE[name];
    assert.equal(row.rejected.length, 1, name);
    assert.match(row.rejected[0].message, message, `${name}: ${row.rejected[0].message}`);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], name);
  }
});

test("a later section sets every adjustable parameter, and is told each card's computed facts as OLL computes them", () => {
  for (const { name, component, args, first, later } of LATER) {
    const row = TABLE[`later:${name}`];
    assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    // A set after which the card draws as before is recorded (Phase 3 fidelity fix 3), as OLL draws it: as_mixed on
    // 2/6, a proper fraction, has no mixed form to show.
    let replayed = callComponent({ component, args });
    const noChange = [...first, ...later].flatMap(([parameter, value]) => {
      const next = planLessonSet(definitionOf(component), replayed, parameter, value).card;
      const same = JSON.stringify(next.derived) === JSON.stringify(replayed.derived) && JSON.stringify(next.frame) === JSON.stringify(replayed.frame);
      replayed = next;
      return same ? [parameter] : [];
    });
    assert.deepEqual(row.adjustments.map(({ kind, detail }) => [kind, detail.match(/: ([a-z_.0-9]+) = /u)?.[1]]), noChange.map((parameter) => ["component_set_no_change", parameter]), name);
    assert.deepEqual(row.sets.map(({ target }) => target), [...first, ...later].map(([parameter]) => parameter), name);
    // Every row of the component counts: an area card and one of tenths are two cards.
    const targets = new Set(LATER.filter((other) => other.component === component).flatMap((other) => [...other.first, ...other.later]).map(([parameter]) => parameter.replace(/\.r\d+\./u, ".")));
    assert.deepEqual(adjustable(component).filter((parameter) => !targets.has(parameter)), [], name);
    let card = callComponent({ component, args });
    for (const [parameter, value] of first) card = planLessonSet(definitionOf(component), card, parameter, value).card;
    const expected = componentCardFacts(card).map((fact) => (fact.text ? `${fact.meaning}: ${fact.text}` : fact.meaning));
    const visual = row.requests[1].prompt.visuals_for_section[0];
    assert.equal(visual.mode, "reuse", name);
    assert.deepEqual(visual.computed, expected, name);
    assert.ok(expected.length > 0, name);
  }
  const computed = (name) => TABLE[`later:${name}`].requests[1].prompt.visuals_for_section[0].computed;
  assert.ok(computed("fraction_parts").some((fact) => /cut into 2: an equal fraction: 6\/8$/u.test(fact)), JSON.stringify(computed("fraction_parts")));
  assert.ok(computed("fraction_strips").some((fact) => /1\/3 < 1\/2/u.test(fact)), JSON.stringify(computed("fraction_strips")));
  assert.ok(computed("fraction_strips").some((fact) => /: 6$/u.test(fact)), JSON.stringify(computed("fraction_strips")));
  // 3 tenths switched to hundredths by the first section (amendment 1): section 2 is told 30/100, 30%.
  assert.ok(computed("hundred_grid").some((fact) => /: 30\/100$/u.test(fact)) && computed("hundred_grid").some((fact) => /30%/u.test(fact)), JSON.stringify(computed("hundred_grid")));
});

test("the learner's range keeps the card the size the lesson drew (0037 §5): a lesson set widens it, a learner's never does", () => {
  const range = (name) => TABLE[name].requests[1].prompt.visuals_for_section[0].learner_range;
  // One whole of quarters, cut again in two: the numerator to 4, the denominator from 3 (3 shaded in one whole) to 12,
  // each part cut again at most into 4 (24 pieces a whole at most).
  const parts = range("later:fraction_parts");
  assert.deepEqual(parts.numerator, { from: 0, to: 4, step: 1 });
  assert.deepEqual(parts.denominator, { from: 3, to: 12, step: 1 });
  assert.deepEqual(parts.split, { from: 1, to: 4, step: 1 });
  // The lesson's own set to 7/4 drew a second whole, recorded nowhere as a fault; the learner may then reach 8/4.
  const widened = TABLE["later:widened"];
  assert.deepEqual(widened.rejected, [], JSON.stringify(widened.rejected[0]));
  assert.deepEqual(widened.adjustments, []);
  assert.deepEqual(range("later:widened").numerator, { from: 0, to: 8, step: 1 });
  const card = planLessonSet(definitionOf(FP), callComponent({ component: FP, args: WIDENED.args }), ...WIDENED.set).card;
  assert.deepEqual(card.frame, { wholes: 2 });
  assert.deepEqual(widened.requests[1].prompt.visuals_for_section[0].computed, componentCardFacts(card).map((fact) => `${fact.meaning}: ${fact.text}`));
  // One hundred square: shading stops at 100; the strips' numerators stop at their denominators.
  assert.deepEqual(range("later:hundred_grid").shaded, { from: 0, to: 100, step: 1 });
  assert.deepEqual(range("later:fraction_strips")["strips.r1.numerator"], { from: 0, to: 2, step: 1 });
});

test("a set on a hidden choice is refused by name (fixed once the component is called), left out and recorded", () => {
  for (const [feature, parameter, other] of [["fraction_parts", "shape", "reveal"]]) {
    const row = TABLE[`later:hidden:${feature}:${parameter}`];
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_2"], feature);
    assert.ok(row.rejected.some((each) => new RegExp(`'${parameter}' is fixed once the component is called`, "u").test(each.message)), `${feature}: ${JSON.stringify(row.rejected)}`);
    // The other set writes reveal on, which the card already shows: recorded as drawing as before (fix 3).
    assert.deepEqual(row.adjustments.map(({ kind }) => kind), ["component_set_left_out", "component_set_no_change"], feature);
    assert.deepEqual(row.sets.map(({ target }) => target), [other], feature);
  }
});

test("a hundred grid's unit switched by the lesson: compiled ahead of the moment's other sets on the card at the same time, recorded; shaded converted once", () => {
  for (const row of UNIT_SWITCH) {
    const outcome = TABLE[`unit:${row.name}`];
    assert.equal(outcome.error, undefined, `${row.name}: ${JSON.stringify(outcome.error)}`);
    assert.deepEqual(outcome.sets.map(({ target }) => target), row.given, row.name);
    if (row.values) assert.deepEqual(outcome.sets.map(({ value }) => value), row.values, row.name);
    const kinds = outcome.adjustments.map(({ kind }) => kind);
    assert.deepEqual(kinds, row.kinds ?? [...(row.reordered ? ["component_set_reordered"] : []), ...(row.left_out ? ["component_set_left_out"] : [])], `${row.name}: ${JSON.stringify(outcome.adjustments)}`);
    if (row.count_first) assert.match(outcome.adjustments.find(({ kind }) => kind === "component_set_reordered").detail, /35 shaded \(hundredths\) on the card of section 1, item 1 has no whole form in tenths, so the shaded of .* applies first as \d+ hundredths, then the set of unit/u, row.name);
    if (row.kinds?.includes("component_set_left_out") && !row.count_first) assert.ok(outcome.adjustments.some(({ detail }) => /set of shaded is written in the terms of a switch in this moment that is left out/u.test(detail)), `${row.name}: ${JSON.stringify(outcome.adjustments)}`);
    if (row.reordered) assert.ok(outcome.adjustments[0].detail.includes(`the set of unit on the card of section 1, item 1 applies before actions[${row.before ?? 0}]`), outcome.adjustments[0].detail);
    // What the card ends at: OLL's own lesson sets, replayed in the order Coach gave them.
    let card = callComponent({ component: HG, args: row.args });
    for (const { target, value } of outcome.sets) card = planLessonSet(definitionOf(HG), card, target, value).card;
    assert.equal(card.args.shaded, row.end, row.name);
  }
});

test("the guides state what share, unit_bars, fraction_parts, fraction_strips and hundred_grid compute (owner 2026-12-08)", () => {
  const guide = (component) => api.routeBGuidance(component);
  assert.match(guide(SH), /涂色的组占全部组的几分之几/u);
  assert.match(guide(UB), /它不算一个部分是整体的几分之几/u);
  assert.match(guide(FP), /连续的一个东西，不是一组分开的物体；每个整体平均分成 denominator 份（denominator 最大 12）/u);
  assert.match(guide(FS), /只是一个分数的 label 不画/u);
  assert.match(guide(HG), /程序把 shaded 换成新单位里的同一个量/u);
  // Owner 2026-12-08: share's groups-of-one route (any k of n as written); a grid target names its number and unit together.
  assert.match(guide(SH), /by 写 group_size、count 写 1，每组一个（最多 144 个）/u);
  assert.match(guide(HG), /这个目标由 number 和 unit 一起写出/u);
  // OLL decision 0049: the area units and the held-back answer, the strips pushed together, two strips in the lesson's order.
  assert.match(guide(HG), /area 只在讲面积单位的课里写.*square_decimeter 时整个正方形是 1 平方分米、每个小格是 1 平方厘米/u);
  assert.match(guide(HG), /先写 reveal 关上，再写新的 shaded/u);
  assert.match(guide(HG), /area .*shaded .*unit: "hundredths"/u);
  assert.match(guide(FS), /两条时照课的顺序（如 1\/2 > 1\/4）.*aligned 时各条贴在一起/u);
  assert.match(guide(HG), /只换 unit 时量不变，所以量在新单位里不是整数时不能只换 unit（35 小格是 3.5 列，不能只换成十分之一），同一时刻写出新单位里的 shaded 就能换/u);
});

test("a practice target on each component becomes a task on its card", () => {
  for (const { name, target: [parameter] } of PRACTICE_TARGETS) {
    const row = TABLE[`practice:${name}`];
    assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    assert.deepEqual(row.adjustments, [], name);
    assert.equal(row.final_tasks.length, 1, name);
    assert.equal(row.final_tasks[0].completion.kind, "component_target", name);
    assert.ok(JSON.stringify(row.final_tasks[0].completion).includes(parameter), name);
  }
});

test("option A: a target on a hundred grid's shaded states its unit; the program converts it to the card's unit where the task opens", () => {
  for (const [name, , , value, unit, expected, converted] of PRACTICE_UNIT) {
    const row = TABLE[`practice_unit:${name}`];
    assert.equal(row.error, undefined, `${name}: ${JSON.stringify(row.error)}`);
    assert.deepEqual(row.rejected, [], name);
    const shaded = row.final_tasks.filter((task) => task.completion.parameter === "shaded");
    // A target on another parameter states no unit and is kept.
    assert.ok(row.final_tasks.some((task) => task.completion.parameter === "show_percent"), `${name}: ${JSON.stringify(row.final_tasks)}`);
    const kinds = row.adjustments.map(({ kind, reason }) => `${kind}:${reason}`);
    if (typeof expected === "number") {
      assert.deepEqual(shaded.map((task) => task.completion.value), [expected], name);
      assert.deepEqual(kinds, converted ? ["component_target_converted:component_target_converted"] : [], `${name}: ${JSON.stringify(row.adjustments)}`);
      if (converted) assert.match(row.adjustments[0].detail, new RegExp(`'shaded' ${value} in ${unit} is ${expected} in (tenths|hundredths)`, "u"));
    } else {
      assert.deepEqual(shaded, [], name);
      // Converted first (recorded), then left out where the card cannot take it.
      assert.deepEqual(kinds, [...(converted ? ["component_target_converted:component_target_converted"] : []), `activity_removed:${expected}`], `${name}: ${JSON.stringify(row.adjustments)}`);
    }
  }
  // The term is offered only where a hundred grid is a stated card: its own schema, never another component's.
  // A card that holds answers back (OLL decision 0044: fraction_parts) has its own branches: none offers the unit.
  const branches = (name) => { const items = TABLE[`later:${name}`].requests[1].schema.properties.component_activities.items; return items.anyOf ?? [items]; };
  assert.deepEqual(branches("hundred_grid").map((branch) => branch.properties.unit), [{ type: "string", enum: ["hundredths", "tenths"] }]);
  for (const name of ["fraction_parts", "fraction_strips"]) for (const branch of branches(name)) assert.equal(branch.properties.unit, undefined, name);
});

test("option A in a one-section lesson: the practice request after the lesson offers the unit, and the target converts", () => {
  const kept = TABLE["practice_unit:one_section_tenths_target"];
  assert.equal(kept.error, undefined, JSON.stringify(kept.error));
  assert.deepEqual(kept.calls, ["lesson-plan-bootstrap", "practice_1"]);
  assert.deepEqual(kept.requests[1].schema.properties.component_activities.items.properties.unit, { type: "string", enum: ["hundredths", "tenths"] });
  assert.deepEqual(kept.final_tasks.map((task) => [task.completion.parameter, task.completion.value]), [["shaded", 40]]);
  assert.deepEqual(kept.adjustments.map(({ kind }) => kind), ["component_target_converted"]);
  const none = TABLE["practice_unit:one_section_no_unit"];
  assert.deepEqual(none.final_tasks, []);
  assert.deepEqual(none.adjustments.map(({ kind, reason }) => `${kind}:${reason}`), ["activity_removed:component_target_term"]);
});

test("area grids count shaded cells in hundredths even when both practice targets omit unit", () => {
  const rows = runScenarios(["square_decimeter", "square_meter"].map((area) => ({
    name: area, keep_requests: true, offered: [HG], replies: {
      bootstrap: [{ outline: outline([{ feature: "hundred_grid" }], 1), first_section: {
        moments: [moment("Count the squares.", { visual_creates: [create(1, written(HG, { shaded: 0, area }))] })],
      } }],
      section_1: [{ answer_activities: [], component_activities: [30, 70].map((n) => ({ ...set(1, "shaded", n), goal: `Shade ${n} cells.` })) }],
    },
  })));
  for (const row of Object.values(rows)) {
    assert.deepEqual(row.final_tasks.map(({ completion }) => [completion.parameter, completion.value]), [["shaded", 30], ["shaded", 70]]);
    assert.deepEqual(row.adjustments, []);
    assert.match(row.requests[1].prompt.component_cards[0].practice_guide, /shaded .*unit: "hundredths"/u);
  }
});

test("a practice target past the card's locked size is no task: the learner could never reach it", () => {
  for (const [name, detail] of [["parts_past_lock", /'numerator' can be set to 0 to 4 here, not 7/u], ["grid_past_lock", /'shaded' can be set to 0 to 100 here, not 135/u]]) {
    const row = TABLE[`practice:${name}`];
    assert.equal(row.final_tasks.length, 0, `${name}: ${JSON.stringify(row.final_tasks)}`);
    assert.deepEqual(row.rejected, [], name);
    // Left out alone and recorded, never a section repair.
    assert.deepEqual(row.adjustments.map(({ kind, reason }) => [kind, reason]), [["activity_removed", "component_target_range"]], name);
    assert.match(row.adjustments[0].detail, detail, name);
  }
});

test("mixed offers: the three together; fraction_parts beside share and unit_bars", () => {
  for (const name of ["mixed:three_fraction", "mixed:parts+share+unit_bars"]) {
    assert.deepEqual(TABLE[name].rejected, [], `${name}: ${JSON.stringify(TABLE[name].rejected[0])}`);
    assert.deepEqual(TABLE[name].calls, ["lesson-plan-bootstrap", "practice_1"], name);
  }
  assert.deepEqual(TABLE["mixed:three_fraction"].writes.map(({ component }) => component), NEW);
  assert.deepEqual(TABLE["mixed:parts+share+unit_bars"].writes.map(({ component }) => component), [FP, SH, UB]);
});

test("Jev's top 3, by score: a fraction line first is route B; one below the floor is left out; the retired line is never picked", () => {
  const scope = (scores) => {
    const each = api.componentScopeFor(scores);
    return { protocol: each.protocol, picked: each.picked.map(({ component }) => component), below: each.below_route_b_floor.map(({ line }) => line) };
  };
  assert.deepEqual(scope({ fraction_parts: 0.6, fraction_strips: 0.3, hundred_grid: 0.1 }), { protocol: "route_b", picked: [FP, FS], below: ["hundred_grid"] });
  assert.deepEqual(scope({ hundred_grid: 0.5, unit_bars: 0.3, function_plot: 0.2 }).picked, [HG, UB]);
  // A tie within route B goes to the earlier component (the tape family before the fraction models).
  assert.deepEqual(scope({ fraction_parts: 0.5, unit_bars: 0.5 }).picked, [UB, FP]);
  assert.equal(scope({ fraction_model: 0.9, fraction_parts: 0.1 }).picked.some((component) => /fraction_model/u.test(component)), false);
});
