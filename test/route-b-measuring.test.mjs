// The ruler, the scale and the protractor as route B components (Phase 2B-6b; OLL decision 0041). Free table, as the
// clocks and coins' (test/route-b-clocks-coins.test.mjs): for each new component, the argument combinations its signature
// allows (test/route-b-signature-table.mjs) and the decision's named rows are written by a stubbed reply and run through
// the real generation path to a compiled lesson, with no model call. Combinations OLL refuses (a number it cannot read)
// are refused by name and asked once more. Then: the request schemas (one branch per question; measures as text; names
// with their length); the number line's "number written as text" line said where they are offered; Jev's lines as OLL
// writes them; Ajv; the program's fields (the ruler's shift) never asked of the model.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, callComponent } from "octos-lesson-language";
import { MATH_COMPONENT_LINES } from "octos-lesson-language/plugin-math";
import { BAR, barArgs, create, keyed as keyedCreate, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";
import { combinations, providerArgs } from "./route-b-signature-table.mjs";
import { ROUTE_B_JEV_LINES } from "../scripts/eval-math-expressiveness.mjs";
import Ajv from "ajv";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

const RU = "math/ruler@1", SC = "math/scale_reading@1", PR = "math/protractor@1";
const NEW = [RU, SC, PR];
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const featureOf = (component) => api.ROUTE_B_NAMES[component];
const PRACTICE = { answer_activities: [] };
const keyed = (position, component, parameters) => keyedCreate(position, featureOf(component), parameters);
const written = (component, args) => providerArgs(definitionOf(component), args);
const plain = (value) => JSON.parse(JSON.stringify(value));

// --- The table ---------------------------------------------------------------------------------------------------
// The required arguments of a set where a mid value would not do: an object on the ruler; a reading on the scale.
const BASE = {
  [RU]: (set) => ({ ruler: "cm", start: "3", end: "10.5", ...(set.given.question === "length" ? {} : { second_start: "1", second_end: "6" }) }),
  [SC]: (set) => ({ scale: "jug_ml", reading: "250", ...(set.given.question === "change" ? { second: "400" } : {}) }),
  [PR]: () => ({ angle: "35" }),
};
/** The decision's named rows (0041 §3–§5, §8), beside the generated ones. */
const NAMED = {
  [RU]: {
    broken_from_three: { question: "length", ruler: "cm", start: "3", end: "10.5", broken: true, label: "pencil" },
    inches_sixteenths: { question: "length", ruler: "in_16", start: "0", end: "2 3/8", second_scale: true },
    difference: { question: "difference", ruler: "cm_mm", start: "0", end: "7.4", second_start: "0", second_end: "5.9", label: "red", second_label: "blue" },
    joined_hidden: { question: "joined", ruler: "in_4", start: "0", end: "4 1/4", second_start: "1", second_end: "3 1/2", reveal: false },
    with_marks: { question: "length", ruler: "cm", start: "3 cm", end: "10.5 cm" },
    chinese_marks: { question: "length", ruler: "cm", start: "2厘米", end: "9厘米" },
    foreign_mark: { question: "length", ruler: "cm", start: "1", end: "3 in" },
    swapped: { question: "length", ruler: "cm", start: "10", end: "3" },
    negative_start: { question: "length", ruler: "cm", start: "-2", end: "5" },
    zero_length: { question: "length", ruler: "cm", start: "4", end: "4" },
    long: { question: "length", ruler: "cm", start: "0", end: "250" },
  },
  [SC]: {
    jug: { question: "reading", scale: "jug_ml", reading: "730 ml" },
    dial: { question: "reading", scale: "dial_kg", reading: "1.5" },
    thermometer_below: { question: "reading", scale: "thermometer_c", reading: "-5 °C" },
    straight_newtons: { question: "reading", scale: "straight_n", reading: "3.5 N" },
    change_down: { question: "change", scale: "jug_ml", reading: "800", second: "550", reveal: false },
    stated_interval: { question: "reading", scale: "jug_ml", reading: "140", from: "0", to: "200", interval: "20" },
    us_cups: { question: "reading", scale: "jug_cup", reading: "1 1/2", second_scale: true },
    fahrenheit: { question: "reading", scale: "thermometer_f", reading: "98.6" },
    past_range: { question: "reading", scale: "jug_ml", reading: "900", from: "0", to: "500" },
    swapped_range: { question: "reading", scale: "dial_g", reading: "300", from: "1000", to: "0" },
    newtons_second_scale: { question: "reading", scale: "straight_n", reading: "4", second_scale: true },
  },
  [PR]: {
    inner: { question: "measure", angle: "35", first_arm: "right" },
    outer: { question: "measure", angle: "35°", first_arm: "left" },
    reflex_half: { question: "measure", angle: "250", reveal: false },
    reflex_full: { question: "measure", angle: "250", full_circle: true, first_arm: "left" },
    straight: { question: "measure", angle: "180" },
    draw: { question: "draw", angle: "135", name: "∠PQR" },
    draw_arm_at_answer: { question: "draw", angle: "60", arm: "60" },
    past_a_turn: { question: "measure", angle: "400" },
    negative: { question: "measure", angle: "-30" },
    half_degree: { question: "measure", angle: "37.5", scale: "one" },
    chinese_degrees: { question: "measure", angle: "45度", scale: "none" },
  },
};
const SINGLE = [];
for (const component of NEW) {
  for (const [name, args] of Object.entries(combinations(definitionOf(component), { base: BASE[component] }))) SINGLE.push({ name: `${featureOf(component)}:${name}`, component, args });
  for (const [name, args] of Object.entries(NAMED[component])) SINGLE.push({ name: `${featureOf(component)}:named:${name}`, component, args });
}
const takes = ({ component, args }) => { try { callComponent({ component, args }); return true; } catch { return false; } };

const FIXED = {
  [RU]: { question: "length", ruler: "cm", start: "3", end: "10.5" },
  [SC]: { question: "reading", scale: "jug_ml", reading: "250" },
  [PR]: { question: "measure", angle: "35" },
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

/** A measure written as text, in a set or a target: the model writes it in `number_text`. */
const T = (text) => ({ text });
const tset = (position, parameter, value) => (value && typeof value === "object" && "text" in value
  ? { course_visual: position, parameter, number_text: value.text } : set(position, parameter, value));
const LATER = [
  // The ruler's only adjustable parameter the lesson writes is reveal (its shift is the program's, decision 0041 §0.3).
  { name: "ruler", component: RU, args: { question: "length", ruler: "cm", start: "3", end: "10.5", reveal: false }, first: [["reveal", true]], later: [["reveal", false]] },
  { name: "scale", component: SC, args: { question: "reading", scale: "jug_ml", reading: "250" }, first: [["reading", T("300")]], later: [["reading", T("450 ml")], ["reveal", false]] },
  { name: "scale_change", component: SC, args: { question: "change", scale: "thermometer_c", reading: "-5", second: "12" }, first: [["second", T("15")]], later: [["reading", T("-2")], ["reveal", false]] },
  { name: "protractor", component: PR, args: { question: "measure", angle: "35" }, first: [["angle", T("40")]], later: [["angle", T("125°")], ["reveal", false]] },
  { name: "protractor_draw", component: PR, args: { question: "draw", angle: "135" }, first: [["arm", T("90")]], later: [["arm", T("135")]] },
];
const PRACTICE_TARGETS = [
  { name: "scale", component: SC, args: { question: "reading", scale: "jug_ml", reading: "250" }, target: ["reading", T("450")] },
  { name: "protractor_draw", component: PR, args: { question: "draw", angle: "135" }, target: ["arm", T("135")] },
];

const TABLE = runScenarios([
  ...SINGLE.map(({ name, component, args }) => ({ name, keep_requests: true, ...(takes({ component, args }) ? oneSection(component, args) : refusedSection(component, args)) })),
  ...NEW.map((component) => ({ name: `keyed_schema:${featureOf(component)}`, keep_requests: true, offered: [BAR, component], replies: { section_1: [PRACTICE],
    bootstrap: [keyedReply(component, FIXED[component])] } })),
  ...LATER.map(({ name, component, args, first, later }) => ({
    name: `later:${name}`, keep_requests: true, offered: [component],
    replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [
        moment("The first one.", { visual_creates: [create(1, written(component, args))] }),
        moment("A change.", { sets: first.map(([parameter, value]) => tset(1, parameter, value)) }),
      ] } }],
      section_2: [{ moments: [moment("Now the rest.", { sets: later.map(([parameter, value]) => tset(1, parameter, value)) })] }],
    },
  })),
  ...PRACTICE_TARGETS.map(({ name, component, args, target: [parameter, value] }) => ({
    name: `practice:${name}`, keep_requests: true, offered: [component], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(component, args))] })] } }],
      section_2: [{ moments: [moment("Look again.")], component_activities: [{ ...tset(1, parameter, value), goal: "Change it." }] }],
    },
  })),
  // Mixed offers: the three together.
  { name: "mixed:ruler+scale+protractor", keep_requests: true, offered: NEW, replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "ruler" }, { feature: "scale_reading", relation: "supporting", related: 1 }, { feature: "protractor", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Three pictures.", { visual_creates: NEW.map((component, index) => keyed(index + 1, component, written(component, FIXED[component]))) })] },
  }] } },
]);

// Combinations OLL refuses by name, asked once more: a number written in a form it cannot read, or past its range.
const REFUSED = new Set(SINGLE.filter((row) => !takes(row)).map(({ name }) => name));

// --- Tests ---------------------------------------------------------------------------------------------------------
test("the ruler, the scale and the protractor: three components joined to route B after the clocks and coins, each with a guide naming no control", () => {
  assert.deepEqual(api.ROUTE_B_COMPONENTS.slice(23, 26), NEW);
  assert.equal(api.ROUTE_B_COMPONENTS.length, 30);
  assert.deepEqual(NEW.map(featureOf), ["ruler", "scale_reading", "protractor"]);
  for (const component of NEW) {
    assert.ok(definitionOf(component), component);
    assert.equal(api.RECIPE_PLUGIN[component], "math");
    const guidance = api.routeBGuidance(component);
    for (const parameter of definitionOf(component).signature.filter((each) => !each.program)) assert.ok(guidance.includes(`${parameter.name}: ${parameter.meaning}`), `${component} ${parameter.name}`);
    // The program's fields (the ruler's shift, the read-time notes) are never asked of the model.
    // Owner 2026-12-12, sets (A): a program's field is never in Parameters (the call never writes it); one the lesson
    // can change is in the sets line with its meaning, kind and field, and nothing else of the program's is.
    const [inParameters, setsLine = ""] = guidance.split(" What a lesson's sets can change: ");
    for (const parameter of definitionOf(component).signature.filter((each) => each.program)) {
      assert.doesNotMatch(inParameters, new RegExp(`(^|[^_a-z])${parameter.name}: `, "u"), `${component} ${parameter.name}`);
      if (parameter.access === "adjustable") assert.ok(setsLine.includes(`${parameter.name}: ${parameter.meaning.replace(/^the program's: /u, "")} [`), `${component} ${parameter.name} in the sets line`);
      else assert.doesNotMatch(setsLine, new RegExp(`(^|[^_a-z.])${parameter.name}: `, "u"), `${component} ${parameter.name} not settable`);
    }
    assert.doesNotMatch(guidance.split(" Parameters: ")[0], /滑块|滑杆|按钮|拖|点击|点按|轻触|勾选|开关|控件|slider|button|drag|click|tap|checkbox|toggle|switch/iu, component);
  }
  const guide = (component) => api.routeBGuidance(component).split(" Parameters: ")[0];
  assert.match(guide(RU), /second_start 和 second_end 只属于 difference 和 joined/u);
  assert.match(guide(SC), /second 只属于 change/u);
  assert.match(guide(PR), /first_arm/u);
  // A measure is written as text: each one's parameter text says so.
  assert.match(api.routeBGuidance(RU), /start: [^|]*a number written as text/u);
  assert.match(api.routeBGuidance(SC), /reading: [^|]*a number written as text/u);
  assert.match(api.routeBGuidance(PR), /angle: [^|]*a number written as text/u);
});

test("Jev's lines are OLL's own, after every earlier line, and no longer than 200 characters", async () => {
  const trialLines = JSON.parse(await readFile(new URL("../eval/jev-component-lines-trial.json", import.meta.url), "utf8"));
  const production = JSON.parse(await readFile(new URL("../eval/jev-component-lines.json", import.meta.url), "utf8"));
  for (const component of NEW) {
    assert.equal(trialLines[featureOf(component)], MATH_COMPONENT_LINES[featureOf(component)], component);
    assert.ok(trialLines[featureOf(component)].length <= 200, component);
    assert.doesNotMatch(trialLines[featureOf(component)], /\d/u, component);
    assert.equal(featureOf(component) in production, false, component);
  }
  assert.deepEqual(Object.keys(trialLines).slice(21, 24), NEW.map(featureOf));
  assert.deepEqual([...ROUTE_B_JEV_LINES], Object.keys(trialLines));
});

test("the request schemas: one branch per question; measures as strings; names with their length; the program's fields in none", () => {
  const parameters = (component) => api.buildLessonPlanBootstrapJsonSchema(1, [component]).properties.first_section.properties.moments.items.properties.visual_creates.items.properties.content.properties.parameters;
  const ruler = parameters(RU);
  assert.deepEqual(ruler.anyOf.map((branch) => branch.properties.question.enum), [["length"], ["difference"], ["joined"]]);
  assert.deepEqual(ruler.anyOf.map((branch) => branch.required), [["question", "ruler", "start", "end"], ["question", "ruler", "start", "end", "second_start", "second_end"], ["question", "ruler", "start", "end", "second_start", "second_end"]]);
  assert.equal("second_start" in ruler.anyOf[0].properties, false);
  assert.deepEqual(ruler.anyOf[0].properties.ruler.enum, ["cm", "cm_mm", "in", "in_2", "in_4", "in_8", "in_16"]);
  assert.deepEqual([ruler.anyOf[0].properties.start, ruler.anyOf[0].properties.label], [{ type: "string" }, { type: "string", maxLength: 24 }]);
  const scale = parameters(SC);
  assert.deepEqual(scale.anyOf.map((branch) => branch.properties.question.enum), [["reading"], ["change"]]);
  assert.deepEqual(scale.anyOf.map((branch) => branch.required), [["question", "scale", "reading"], ["question", "scale", "reading", "second"]]);
  assert.equal(scale.anyOf[0].properties.scale.enum.length, 15);
  assert.deepEqual(scale.anyOf[0].properties.reading, { type: "string" });
  const protractor = parameters(PR);
  // No field belongs to one question only: one object, no branches.
  assert.equal("anyOf" in protractor, false);
  assert.deepEqual(protractor.required, ["question", "angle"]);
  assert.deepEqual([protractor.properties.angle, protractor.properties.name], [{ type: "string" }, { type: "string", maxLength: 24 }]);
  for (const component of NEW) for (const parameter of definitionOf(component).signature.filter((each) => each.program)) {
    assert.doesNotMatch(JSON.stringify(parameters(component)), new RegExp(`"${parameter.name}"`, "u"), `${component} ${parameter.name}`);
  }
});

test("a measure written as text: the number line's line is said where a measuring card is offered, and no time line", () => {
  const TIME = /（a time written as text）/u, NUMBER = /（a number written as text）/u;
  const systems = (name) => TABLE[name].requests.map((request) => request.system ?? "").join("\n");
  for (const name of ["later:scale", "later:protractor", "later:ruler"]) {
    assert.match(systems(name), NUMBER, name);
    assert.doesNotMatch(systems(name), TIME, name);
  }
});

test("every argument combination of each signature compiles as written, or is refused by name and asked once more", () => {
  for (const { name, component, args } of SINGLE) {
    const row = TABLE[name];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    if (REFUSED.has(name)) {
      assert.equal(row.rejected.length, 1, name);
      assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "section_1", "practice_1"], name);
      assert.deepEqual(row.writes, [{ component, args: plain(FIXED[component]) }], name);
      continue;
    }
    assert.deepEqual(row.rejected, [], `${name}: ${JSON.stringify(row.rejected[0])}`);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "practice_1"], name);
    assert.deepEqual(row.writes, [{ component, args: plain(args) }], name);
  }
  // Every named row of the decision compiles: settled with a record, never refused (0041 §8).
  assert.deepEqual([...REFUSED].filter((name) => name.includes(":named:")), []);
  // None refused: a negative scale interval is settled as an interval of 0 is (owner, 2026-12-11; 0041 §18.5), with a
  // record, so every generated combination compiles as written.
  assert.deepEqual([...REFUSED], []);
  const negative = TABLE["scale_reading:reading:interval_as_negative"];
  assert.ok(negative && negative.writes.length === 1 && negative.rejected.length === 0);
  assert.equal(SINGLE.length, SINGLE_COUNT);
});
const SINGLE_COUNT = 298;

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

test("later sections set every adjustable parameter the lesson writes: measures as text in number_text; practice targets the same", () => {
  for (const { name, component } of LATER) {
    const row = TABLE[`later:${name}`];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    assert.deepEqual(row.rejected, [], name);
    assert.equal(row.writes[0].component, component, name);
  }
  // A later section is told the card as the lesson left it: the scale's reading as text, the protractor's angle.
  const scale = TABLE["later:scale"].requests[1].prompt.visuals_for_section[0];
  assert.match(String(scale.now.reading), /^300( ml)?$/u);
  const protractor = TABLE["later:protractor"].requests[1].prompt.visuals_for_section[0];
  assert.match(String(protractor.now.angle), /^40°?$/u);
  // The ruler's shift is the program's: never told, never set by the lesson.
  const ruler = TABLE["later:ruler"].requests[1].prompt.visuals_for_section[0];
  assert.equal("shift" in (ruler.now ?? {}), false);
  for (const { name } of PRACTICE_TARGETS) {
    const row = TABLE[`practice:${name}`];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    assert.deepEqual(row.rejected, [], name);
  }
});

test("mixed offers compile: the three together", () => {
  const row = TABLE["mixed:ruler+scale+protractor"];
  assert.ok(!row.error, row.error?.message);
  assert.deepEqual(row.rejected, []);
  assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "practice_1"]);
  assert.deepEqual(row.writes.map(({ component }) => component), NEW);
});
