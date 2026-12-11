// The clock, the time line and the coins as route B components (Phase 2B-6a; OLL decision 0040). Free table, as the number
// line family's (test/route-b-number-line.test.mjs): for each new component, the argument combinations its signature allows
// (test/route-b-signature-table.mjs) and the design's named rows are written by a stubbed reply and run through the real
// generation path to a compiled lesson, with no model call. Combinations OLL refuses (a time or a number it cannot read)
// are refused by name and asked once more. Then: the request schemas (one branch per question or unknown); times as text
// in sets and practice targets, said only where a clock or a time line is offered; Jev's lines as OLL writes them; Ajv.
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

const CL = "math/clock@1", TL = "math/time_line@1", CO = "math/coins@1";
const NEW = [CL, TL, CO];
const ST = "math/number_line_steps@1";
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const featureOf = (component) => api.ROUTE_B_NAMES[component];
const PRACTICE = { answer_activities: [] };
const keyed = (position, component, parameters) => keyedCreate(position, featureOf(component), parameters);
const written = (component, args) => providerArgs(definitionOf(component), args);
const plain = (value) => JSON.parse(JSON.stringify(value));

// --- The table ---------------------------------------------------------------------------------------------------
// The required arguments of a set where a mid value would not do: a time the clock can read; coins of the currency.
const BASE = {
  [CL]: (set) => ({ time: "3:45", ...(set.given.question === "set" ? { hands: "12:00" } : set.given.question === "turn" ? { duration: "20 min", hand: "minute" } : {}) }),
  [TL]: (set) => (set.given.unknown === "end" ? { start: "2:45", duration: "35 min" } : set.given.unknown === "start" ? { end: "3:20", duration: "35 min" } : { start: "2:45", end: "3:20", end_day: "same" }),
  // Coins every currency has (10¢, 1角, 10p; $1, 1元, £1), so each currency of the table takes them.
  [CO]: (set) => (set.given.question === "exchange" ? { currency: "USD", coin: 100, into: 10 } : set.given.question === "change" ? { currency: "USD", price: 72, paid: 100 } : { currency: "USD", coins: [{ value: 100, count: 1 }, { value: 10, count: 2 }], ...(set.given.question === "make" ? { amount: 120 } : {}) }),
};
/** The design's named rows (decision 0040 §3–§6), beside the generated ones. */
const NAMED = {
  [CL]: {
    read_pm_words: { question: "read", time: "3:45 pm", display: "words" },
    read_24: { question: "read", time: "15:05", format: "24", numerals: "roman" },
    read_hidden: { question: "read", time: "8:20", reveal: false },
    set_five_minutes: { question: "set", time: "8:20", hands: "12:00", marks: "five_minutes", halves: true },
    set_hands_at_time: { question: "set", time: "4:15", hands: "4:15" },
    chinese_time: { question: "read", time: "下午3:45", display: "words" },
    // The forms a question writes (the forms check, 2026-12-10): each read, none refused into a retry.
    chinese_hour_form: { question: "read", time: "下午3点45分" },
    chinese_half: { question: "set", time: "3点半", hands: "12:00" },
    english_words: { question: "set", time: "quarter to four", hands: "12:00" },
    english_hour: { question: "read", time: "3 pm", display: "digital" },
    british_dot: { question: "read", time: "3.45 pm" },
    noon: { question: "read", time: "noon" },
    // The angle between the hands (owner, 2026-12-11).
    angle_three: { question: "angle", time: "3:00" },
    angle_hidden_words: { question: "angle", time: "3:15", display: "words", reveal: false },
    angle_chinese: { question: "angle", time: "下午4:20" },
    // How far a hand turns (owner, 2026-12-11): the Jev check's AN-03 and AN-04, the hour hand, past a full turn, Chinese.
    turn_twenty_minutes: { question: "turn", time: "12:00", duration: "20 min", hand: "minute" },
    turn_twelve_to_three: { question: "turn", time: "12:00", duration: "15 min", hand: "minute", reveal: false },
    turn_hour_hand: { question: "turn", time: "3:00", duration: "2 h", hand: "hour" },
    turn_past_a_turn: { question: "turn", time: "9:00", duration: "1 h 30 min", hand: "minute" },
    turn_chinese: { question: "turn", time: "下午2:10", duration: "25分钟", hand: "minute", display: "words" },
    // 凌晨0:30 and 中午12:30 as a Chinese card writes them, read back (owner, 2026-12-11).
    early_chinese: { question: "read", time: "凌晨0:30" },
    noon_hour_chinese: { question: "read", time: "中午12:30" },
  },
  [TL]: {
    overnight: { unknown: "duration", start: "11:30 pm", end: "1:15 am", end_day: "next" },
    whole_day: { unknown: "duration", start: "上午7:15", end: "下午8:15", end_day: "same" },
    end_hidden: { unknown: "end", start: "2:45", duration: "35 min", reveal: false },
    start_of: { unknown: "start", end: "4:10 pm", duration: "1 h 45 min" },
    direct: { unknown: "end", start: "9:50", duration: "25 min", route: "direct" },
    day_span: { unknown: "duration", start: "6:00", end: "18:30", end_day: "same", span: "day", format: "24" },
    half_hour: { unknown: "end", start: "2点45分", duration: "半小时" },
    quarter_hour: { unknown: "start", end: "4:10 pm", duration: "一刻钟" },
    decimal_hours: { unknown: "end", start: "9:15 am", duration: "1.5 h" },
  },
  [CO]: {
    usd_total: { question: "total", currency: "USD", coins: [{ value: 25, count: 3 }, { value: 10, count: 23 }, { value: 100, count: 1 }] },
    cny_make: { question: "make", currency: "CNY", amount: 125, coins: [{ value: 100, count: 0 }, { value: 10, count: 0 }, { value: 5, count: 0 }] },
    gbp_exchange: { question: "exchange", currency: "GBP", coin: 100, into: 20, reveal: false },
    eight_columns: { question: "total", currency: "USD", coins: [1, 5, 10, 25, 50, 100, 500, 10000].map((value) => ({ value, count: 0 })) },
    make_unreachable: { question: "make", currency: "USD", amount: 7, coins: [{ value: 5, count: 0 }] },
    one_column: { question: "total", currency: "GBP", coins: [{ value: 200, count: 3 }] },
    // The change (owner, 2026-12-11): the price and the amount paid; a short payment is settled, not refused.
    big_change: { question: "change", currency: "CNY", price: 3650, paid: 100000 },
    usd_change: { question: "change", currency: "USD", price: 72, paid: 100, reveal: false },
    cny_change: { question: "change", currency: "CNY", price: 365, paid: 1000 },
    gbp_change_most: { question: "change", currency: "GBP", price: 1112, paid: 10000 },
    change_exact: { question: "change", currency: "USD", price: 100, paid: 100 },
    change_short: { question: "change", currency: "USD", price: 72, paid: 50 },
  },
};
const SINGLE = [];
for (const component of NEW) {
  for (const [name, args] of Object.entries(combinations(definitionOf(component), { base: BASE[component] }))) SINGLE.push({ name: `${featureOf(component)}:${name}`, component, args });
  for (const [name, args] of Object.entries(NAMED[component])) SINGLE.push({ name: `${featureOf(component)}:named:${name}`, component, args });
}
const takes = ({ component, args }) => { try { callComponent({ component, args }); return true; } catch { return false; } };

const FIXED = {
  [CL]: { question: "read", time: "3:45" },
  [TL]: { unknown: "end", start: "2:45", duration: "35 min" },
  [CO]: { question: "total", currency: "USD", coins: [{ value: 25, count: 3 }] },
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

/** A time written as text, in a set or a target: the model writes it in `number_text`. */
const T = (text) => ({ text });
const tset = (position, parameter, value) => (value && typeof value === "object" && "text" in value
  ? { course_visual: position, parameter, number_text: value.text } : set(position, parameter, value));
const LATER = [
  { name: "clock", component: CL, args: { question: "set", time: "8:20", hands: "12:00" }, first: [["hands", T("8:00")]], later: [["time", T("4:15")], ["hands", T("4:10")], ["reveal", false]] },
  { name: "time_line", component: TL, args: { unknown: "duration", start: "2:45", end: "3:20", end_day: "same" }, first: [["end", T("3:35")]], later: [["start", T("2:30")], ["reveal", false]] },
  { name: "coins", component: CO, args: { question: "total", currency: "USD", coins: [{ value: 25, count: 3 }, { value: 10, count: 2 }] }, first: [["coins.r1.count", 4]], later: [["coins.r2.count", 5], ["reveal", false]] },
  // Times with a period across midnight: the card's marks ({am}, {pm}, {next_day}) are the board's, never in a request.
  // The clock's turn (owner, 2026-12-11): a later section sets the time taken as text and the start.
  { name: "clock_turn", component: CL, args: { question: "turn", time: "12:00", duration: "20 min", hand: "minute" }, first: [["duration", T("15 min")]], later: [["duration", T("half an hour")], ["time", T("3:00")], ["reveal", false]] },
  { name: "time_line_overnight", component: TL, args: { unknown: "duration", start: "11:30 pm", end: "1:15 am", end_day: "next" }, first: [["start", T("11:00 pm")]], later: [["end", T("1:45 am")], ["reveal", false]] },
];
const PRACTICE_TARGETS = [
  { name: "clock", component: CL, args: { question: "set", time: "8:20", hands: "12:00" }, target: ["hands", T("8:20")] },
  { name: "time_line", component: TL, args: { unknown: "end", start: "2:45", duration: "35 min" }, target: ["duration", T("50 min")] },
  { name: "clock_turn", component: CL, args: { question: "turn", time: "12:00", duration: "20 min", hand: "minute" }, target: ["duration", T("45 min")] },
  { name: "coins", component: CO, args: { question: "make", currency: "CNY", amount: 125, coins: [{ value: 100, count: 0 }, { value: 10, count: 0 }, { value: 5, count: 0 }] }, target: ["coins.r2.count", 2] },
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
  // Mixed offers: the three together; the time line beside the number line steps (both text lines said).
  { name: "mixed:clock+time_line+coins", keep_requests: true, offered: NEW, replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "clock" }, { feature: "clock_duration", relation: "supporting", related: 1 }, { feature: "coins", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Three pictures.", { visual_creates: NEW.map((component, index) => keyed(index + 1, component, written(component, FIXED[component]))) })] },
  }] } },
  { name: "mixed:time_line+steps", keep_requests: true, offered: [TL, ST], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "clock_duration" }, { feature: "number_line_steps", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Two lines.", { visual_creates: [keyed(1, TL, written(TL, FIXED[TL])), keyed(2, ST, written(ST, { unknown: "end", start: "8", moves: [{ by: "5" }] }))] })] },
  }] } },
]);

// Combinations OLL refuses by name, asked once more: a time or an amount written in a number's form it cannot read.
const REFUSED = new Set(SINGLE.filter((row) => !takes(row)).map(({ name }) => name));

// --- Tests ---------------------------------------------------------------------------------------------------------
test("clocks, time lines and coins: three components joined to route B after the number line family, each with a guide naming no control", () => {
  assert.deepEqual(api.ROUTE_B_COMPONENTS.slice(20, 23), NEW);
  assert.equal(api.ROUTE_B_COMPONENTS.length, 30);
  assert.deepEqual(NEW.map(featureOf), ["clock", "clock_duration", "coins"]);
  for (const component of NEW) {
    assert.ok(definitionOf(component), component);
    assert.equal(api.RECIPE_PLUGIN[component], "math");
    const guidance = api.routeBGuidance(component);
    for (const parameter of definitionOf(component).signature.filter((each) => !each.program)) assert.ok(guidance.includes(`${parameter.name}: ${parameter.meaning}`), `${component} ${parameter.name}`);
    // The program's fields (decision 0040 §17) are never asked of the model.
    for (const parameter of definitionOf(component).signature.filter((each) => each.program)) assert.doesNotMatch(guidance, new RegExp(`\\b${parameter.name}: `, "u"), `${component} ${parameter.name}`);
    assert.doesNotMatch(guidance.split(" Parameters: ")[0], /滑块|滑杆|按钮|拖|点击|点按|轻触|勾选|开关|控件|slider|button|drag|click|tap|checkbox|toggle|switch/iu, component);
  }
  // The guides say what each question gives, and that amounts are integers of the smallest unit.
  const guide = (component) => api.routeBGuidance(component).split(" Parameters: ")[0];
  assert.match(guide(CL), /hands 只属于 set/u);
  assert.match(guide(TL), /start 属于 end 和 duration，end 属于 start 和 duration，duration 属于 end 和 start，end_day 只属于 duration/u);
  assert.match(guide(CO), /coins 属于 total 和 make，amount 只属于 make，coin 和 into 只属于 exchange/u);
  assert.match(guide(CO), /面值都用最小单位的整数写/u);
  // A time is written as text: the clock's and the time line's times say so in their parameter text.
  assert.match(api.routeBGuidance(CL), /time: [^|]*a time written as text/u);
  assert.match(api.routeBGuidance(TL), /duration: [^|]*35 min/u);
});

test("Jev's lines are OLL's own, after every earlier line, and no longer than 200 characters", async () => {
  const trialLines = JSON.parse(await readFile(new URL("../eval/jev-component-lines-trial.json", import.meta.url), "utf8"));
  const production = JSON.parse(await readFile(new URL("../eval/jev-component-lines.json", import.meta.url), "utf8"));
  for (const component of NEW) {
    assert.equal(trialLines[featureOf(component)], MATH_COMPONENT_LINES[featureOf(component)], component);
    assert.ok(trialLines[featureOf(component)].length <= 200, component);
    assert.equal(featureOf(component) in production, false, component);
  }
  assert.deepEqual(Object.keys(trialLines).slice(18, 21), NEW.map(featureOf));
  assert.deepEqual([...ROUTE_B_JEV_LINES], Object.keys(trialLines));
});

test("the request schemas: one branch per question (clock, coins) or unknown (time line); times as strings, coin values as integers", () => {
  const parameters = (component) => api.buildLessonPlanBootstrapJsonSchema(1, [component]).properties.first_section.properties.moments.items.properties.visual_creates.items.properties.content.properties.parameters;
  const clock = parameters(CL);
  assert.deepEqual(clock.anyOf.map((branch) => branch.properties.question.enum), [["read"], ["set"], ["angle"], ["turn"]]);
  assert.deepEqual(clock.anyOf.map((branch) => branch.required), [["question", "time"], ["question", "time", "hands"], ["question", "time"], ["question", "time", "duration", "hand"]]);
  assert.deepEqual([clock.anyOf[3].properties.duration, clock.anyOf[3].properties.hand.enum, "duration" in clock.anyOf[0].properties], [{ type: "string" }, ["minute", "hour"], false]);
  assert.equal("hands" in clock.anyOf[0].properties, false);
  assert.equal("hands" in clock.anyOf[2].properties, false);
  assert.deepEqual(clock.anyOf[0].properties.time, { type: "string" });
  const line = parameters(TL);
  assert.deepEqual(line.anyOf.map((branch) => branch.properties.unknown.enum), [["end"], ["start"], ["duration"]]);
  assert.deepEqual(line.anyOf.map((branch) => branch.required), [["unknown", "start", "duration"], ["unknown", "end", "duration"], ["unknown", "start", "end", "end_day"]]);
  assert.equal("end_day" in line.anyOf[0].properties, false);
  const coins = parameters(CO);
  assert.deepEqual(coins.anyOf.map((branch) => branch.properties.question.enum), [["total"], ["make"], ["exchange"], ["change"]]);
  assert.deepEqual(coins.anyOf.map((branch) => branch.required), [["question", "currency", "coins"], ["question", "currency", "coins", "amount"], ["question", "currency", "coin", "into"], ["question", "currency", "price", "paid"]]);
  // The change's price and amount paid are amounts, not coins: integers with no list (owner, 2026-12-11).
  assert.deepEqual([coins.anyOf[3].properties.price, coins.anyOf[3].properties.paid], [{ type: "integer" }, { type: "integer" }]);
  assert.equal("coins" in coins.anyOf[3].properties, false);
  // One branch per question, not per currency (owner note, decision 0040): an amount is one integer of the smallest unit.
  assert.deepEqual(coins.anyOf[0].properties.currency.enum, ["USD", "CNY", "GBP"]);
  assert.deepEqual(coins.anyOf[1].properties.amount, { type: "integer" });
  // A coin's value is one of the 14 the three currencies have (owner 2026-12-10, option (a)): value, coin and into.
  const COIN_VALUES = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
  for (const branch of [0, 1]) assert.deepEqual(coins.anyOf[branch].properties.coins.items.properties.value, { type: "integer", enum: COIN_VALUES });
  assert.deepEqual([coins.anyOf[2].properties.coin, coins.anyOf[2].properties.into], [{ type: "integer", enum: COIN_VALUES }, { type: "integer", enum: COIN_VALUES }]);
  assert.deepEqual(coins.anyOf[0].properties.coins.items.properties.count, { type: "integer" });
  // The program's fields are in no schema.
  for (const component of NEW) for (const parameter of definitionOf(component).signature.filter((each) => each.program)) {
    assert.doesNotMatch(JSON.stringify(parameters(component)), new RegExp(`"${parameter.name}"`, "u"), `${component} ${parameter.name}`);
  }
});

test("a time written as text: the request says how, only where a clock or a time line is offered; the coins and a bar chart are told nothing new", () => {
  const TIME = /（a time written as text）/u, NUMBER = /（a number written as text）/u;
  const systems = (name) => TABLE[name].requests.map((request) => request.system ?? "").join("\n");
  for (const name of ["later:clock", "later:time_line"]) {
    assert.match(systems(name), TIME, name);
    // A clock's and a time line's texts are times, never numbers: the number line's line is not said.
    assert.doesNotMatch(systems(name), NUMBER, name);
  }
  assert.doesNotMatch(systems("later:coins"), TIME);
  assert.doesNotMatch(systems("later:coins"), NUMBER);
  // Beside a number line, both lines are said.
  assert.match(systems("mixed:time_line+steps"), TIME);
  assert.match(systems("mixed:time_line+steps"), NUMBER);
  // A bar chart lesson's requests are as they were.
  const bar = runScenarios([{ name: "bar", keep_requests: true, offered: [BAR], replies: {
    bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [moment("A", { visual_creates: [create(1, barArgs())] })] } }],
    section_2: [{ moments: [moment("B")] }],
  } }]).bar;
  for (const request of bar.requests) {
    assert.doesNotMatch(JSON.stringify(request), TIME);
    assert.doesNotMatch(JSON.stringify(request), /number_text/u);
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
    assert.deepEqual(row.adjustments, [], name);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "practice_1"], name);
    assert.deepEqual(row.writes, [{ component, args: plain(args) }], name);
  }
  // Every named row of the design compiles; what is refused is a time or a number written in a form OLL cannot read.
  assert.deepEqual([...REFUSED].filter((name) => name.includes(":named:")), []);
  // Refused, and only these: a time written in a number's form (3/4, -1.5, or a bare number at the signature's ends: the
  // generated forms are a number's; the forms a question writes a time in are the named rows), and the generated coin
  // rows with a value that is a coin of another currency (2 and 20 are no US coins; the schema allows only the 14 real
  // values, so a value that is no coin at all is never written).
  for (const name of REFUSED) assert.match(name, /^(clock|clock_duration):\w+:(time|hands|start|end|duration)_(at_min|at_max|as_\w+)$|^coins:(total|make):coins_8_rows$/u, name);
  // (0.37 written for a time reads as 0:37, the British dot form, and compiles; as a duration it is refused.)
  for (const name of REFUSED) assert.doesNotMatch(name, /^(clock|clock_duration):\w+:(time|hands|start|end)_as_decimal$/u, name);
  // The clock's angle (owner, 2026-12-11) adds a set whose time is refused in a number's form as read's is (7), and the
  // coins' change a set that compiles throughout. The clock's turn (owner, 2026-12-11, second set) adds one whose time
  // and time taken are refused in a number's form as a time line's are (15).
  assert.equal(REFUSED.size, 89);
  assert.equal(SINGLE.length, 290);
  assert.ok(SINGLE.length - REFUSED.size >= 100, `${SINGLE.length - REFUSED.size} combinations compile`);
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

test("later sections set every adjustable parameter: times as text in number_text, coin counts as integers; practice targets the same", () => {
  for (const { name, component } of LATER) {
    const row = TABLE[`later:${name}`];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    assert.deepEqual(row.rejected, [], name);
    assert.deepEqual(row.adjustments ?? [], [], name);
    assert.equal(row.writes[0].component, component, name);
  }
  // The clock's set lesson: the hands moved twice, the time once; a later section is told the card's times as text.
  // The turn's later section is told its time taken as text.
  const turn = TABLE["later:clock_turn"].requests[1].prompt.visuals_for_section[0];
  assert.deepEqual([turn.now.duration, turn.now.time], ["15 min", "12:00"]);
  const clock = TABLE["later:clock"].requests[1].prompt.visuals_for_section[0];
  assert.equal(clock.now.time, "8:20");
  assert.equal(clock.now.hands, "8:00");
  // The overnight line's later section is told its times as plain text (am, pm, next day), no board marks.
  const overnight = TABLE["later:time_line_overnight"];
  for (const request of overnight.requests) assert.doesNotMatch(JSON.stringify(request), /\{(am|pm|next_day|day_before)\}/u);
  const told = overnight.requests[1].prompt.visuals_for_section[0].now;
  assert.equal(told.start, "11:00 pm");
  assert.match(told.end, /^1:15 am/u);
  for (const { name } of PRACTICE_TARGETS) {
    const row = TABLE[`practice:${name}`];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    assert.deepEqual(row.rejected, [], name);
  }
});

test("mixed offers compile: the three together, and the time line beside the number line steps", () => {
  for (const name of ["mixed:clock+time_line+coins", "mixed:time_line+steps"]) {
    const row = TABLE[name];
    assert.ok(!row.error, `${name}: ${row.error?.message}`);
    assert.deepEqual(row.rejected, [], name);
    assert.deepEqual(row.calls, ["lesson-plan-bootstrap", "practice_1"], name);
  }
});
