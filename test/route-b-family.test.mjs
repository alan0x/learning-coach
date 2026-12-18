// The data-chart family as route B components (Phase 2B-1; OLL decision 0034). Free table: for each new component, the
// argument combinations its signature allows (fewest and most rows, every optional parameter left out and written, shown
// at 0, 1 and all, every switch, every choice, every optional row field, a value at each end of its range, the longest
// text) are written by a stubbed reply and run through the real generation path to a compiled lesson (OLL's own checks
// at compile), with no model call. The rows are generated from OLL's signatures (the one source), so a signature change
// reaches the table. Then: every adjustable parameter set in a later section, each later section told the card's
// computed facts as OLL computes them, mixed offers (a new component beside the bar chart, two new components, three in
// one lesson, Jev's top 3 across families), the Jev lines as OLL writes them, and the provider's schema budget for every
// offer of up to three route B components.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { FIRST_PARTY_COMPONENTS, callComponent, componentCardFacts, planLessonSet } from "octos-lesson-language";
import { SHARED_COMPONENT_LINES } from "octos-lesson-language/plugin-shared";
import { BAR, barArgs, create, d, keyed as keyedCreate, moment, outline, runScenarios, set } from "./route-b-scenarios.mjs";
import { ROUTE_B_JEV_LINES } from "../scripts/eval-math-expressiveness.mjs";
// OLL's own validator (a dependency of octos-lesson-language): the request schema as a provider reads it.
import Ajv from "ajv";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

const NEW = ["shared/dot_plot@1", "shared/line_graph@1", "shared/scatter_plot@1", "shared/picture_graph@1"];
const DOT = NEW[0], LINE = NEW[1], SCATTER = NEW[2], PICTURE = NEW[3];
const definitionOf = (component) => FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
const featureOf = (component) => api.ROUTE_B_NAMES[component];
const PRACTICE = { answer_activities: [] };

// --- Arguments from a signature ------------------------------------------------------------------------------------
/** A field's value in row `index` (in range, distinct x for a scatter plot, increasing x on a line graph). */
function fieldValue(field, index) {
  if (field.type === "text") return `${field.name} ${index + 1}`;
  if (field.type === "integer") return Math.max(field.allowed?.min ?? 0, index + 2);
  if (field.name === "x") return 1990 + 5 * index;
  return Number((index + 1 + (index % 3) * 0.25).toFixed(2));
}
function rowsOf(parameter, count, { optionalFields = false } = {}) {
  return Array.from({ length: count }, (_unused, index) => Object.fromEntries(parameter.rows.fields
    .filter((field) => field.required || optionalFields)
    .map((field) => [field.name, fieldValue(field, index)])));
}
/** A parameter's value when it is written (the most rows; a switch on; the first choice). */
function parameterValue(parameter, rows) {
  switch (parameter.type) {
    case "rows": return rowsOf(parameter, Math.min(parameter.allowed?.max_rows ?? 3, 3));
    case "text": return parameter.name;
    case "boolean": return true;
    case "choice": return parameter.allowed.choices[0];
    case "integer": return parameter.name === "shown" ? rows : Math.min(parameter.allowed?.max ?? 2, 2);
    case "number": return 0.5;
  }
}
const rowsParameter = (definition) => definition.signature.find((parameter) => parameter.type === "rows");
/** The plain arguments: required parameters only, three rows (or the fewest allowed). */
function requiredArgs(definition, count = 3) {
  const list = rowsParameter(definition);
  return Object.fromEntries(definition.signature.filter((parameter) => parameter.required)
    .map((parameter) => [parameter.name, parameter === list ? rowsOf(list, Math.max(count, list.allowed?.min_rows ?? 1)) : parameterValue(parameter, count)]));
}
/** Every argument combination the table runs for one component, by name. */
function combinations(definition) {
  const list = rowsParameter(definition);
  const base = requiredArgs(definition);
  const count = base[list.name].length;
  const out = { required_only: base };
  out.every_optional = Object.fromEntries(definition.signature.map((parameter) => [parameter.name, parameter === list ? base[list.name] : parameter.required ? base[parameter.name] : parameterValue(parameter, count)]));
  out.fewest_rows = { ...base, [list.name]: rowsOf(list, list.allowed.min_rows) };
  out.most_rows = { ...base, [list.name]: rowsOf(list, list.allowed.max_rows) };
  for (const shown of [0, 1, count]) out[`shown_${shown}`] = { ...base, shown };
  const switches = definition.signature.filter((parameter) => parameter.type === "boolean");
  for (const parameter of switches) out[`${parameter.name}_alone`] = { ...base, [parameter.name]: true };
  out.every_switch_off = { ...base, ...Object.fromEntries(switches.map((parameter) => [parameter.name, false])) };
  for (const parameter of definition.signature.filter((each) => each.type === "choice")) {
    for (const choice of parameter.allowed.choices) out[`${parameter.name}_${choice}`] = { ...base, [parameter.name]: choice };
  }
  if (list.rows.fields.some((field) => !field.required)) out.optional_row_fields = { ...base, [list.name]: rowsOf(list, count, { optionalFields: true }) };
  for (const field of list.rows.fields.filter((each) => (each.type === "number" || each.type === "integer") && each.access === "adjustable")) {
    for (const end of ["min", "max"]) {
      const rows = structuredClone(base[list.name]);
      rows[0][field.name] = field.allowed[end];
      out[`${field.name}_at_${end}`] = { ...base, [list.name]: rows };
    }
  }
  for (const parameter of definition.signature.filter((each) => each.type === "number" || (each.type === "integer" && each.name !== "shown"))) {
    for (const end of ["min", "max"]) if (parameter.allowed?.[end] !== undefined) out[`${parameter.name}_at_${end}`] = { ...base, [parameter.name]: parameter.allowed[end] };
  }
  const longest = definition.signature.filter((each) => each.type === "text" && each.allowed?.max_length);
  out.longest_text = { ...base, ...Object.fromEntries(longest.map((parameter) => [parameter.name, "W".repeat(parameter.allowed.max_length)])) };
  return out;
}

/** The arguments as the provider writes them: every number of a number type as { mantissa, scale }. */
function written(definition, args) {
  const typed = (parameter, value) => parameter.type === "number" ? d(value)
    : parameter.type === "rows" ? value.map((row) => Object.fromEntries(Object.entries(row).map(([name, field]) => [name, typed(parameter.rows.fields.find((each) => each.name === name), field)])))
      : value;
  return Object.fromEntries(Object.entries(args).map(([name, value]) => [name, typed(definition.signature.find((parameter) => parameter.name === name), value)]));
}
const oneSection = (component, args) => ({
  offered: [component],
  replies: { bootstrap: [{ outline: outline([{ feature: featureOf(component) }], 1), first_section: { moments: [moment("Here is the chart.", { visual_creates: [create(1, written(definitionOf(component), args))] })] } }], section_1: [PRACTICE] },
});

// --- The table -----------------------------------------------------------------------------------------------------
/** A first-section create when two or more components are offered: its parameters under its component's name. */
const keyed = (position, component, parameters) => keyedCreate(position, featureOf(component), parameters);
/** The bar chart beside the picture graph: a bar of 2.5 (a decimal), pictures of 3 and 5 (whole numbers). */
const PICTURE_ROWS = { rows: [{ label: "A", value: 3 }, { label: "B", value: 5 }], value_label: "Books" };
const BAR_ROWS = barArgs({ rows: [{ label: "A", value: d(2.5) }, { label: "B", value: d(4) }] });
const barAndPictureOutline = () => outline([{ feature: "bar_chart" }, { feature: "picture_graph", relation: "supporting", related: 1 }], 1);
const BAR_AND_PICTURE = { outline: barAndPictureOutline(), first_section: { moments: [moment("Two pictures.", { visual_creates: [keyed(1, BAR, BAR_ROWS), keyed(2, PICTURE, PICTURE_ROWS)] })] } };
/** The bar chart drawn as above, and the picture graph's create with `content` as given. */
const withPictureCreate = (content) => ({ outline: barAndPictureOutline(), first_section: { moments: [moment("Two pictures.", { visual_creates: [keyed(1, BAR, BAR_ROWS), { course_visual: 2, content }] })] } });
const SINGLE = [];
for (const component of NEW) for (const [name, args] of Object.entries(combinations(definitionOf(component)))) SINGLE.push({ name: `${featureOf(component)}:${name}`, component, args });

/** A two-section lesson: section 1 draws the card with one item shown and sets the mean on where it has one; section 2 sets every adjustable parameter. */
function laterSetsLesson(component) {
  const definition = definitionOf(component);
  const list = rowsParameter(definition);
  const args = { ...requiredArgs(definition), shown: 1 };
  const count = args[list.name].length;
  const first = definition.signature.some((parameter) => parameter.name === "show_mean") ? [["show_mean", true]] : [];
  const later = [
    ["shown", count],
    ...definition.signature.filter((parameter) => parameter.type === "boolean" && parameter.name !== "show_mean").map((parameter) => [parameter.name, true]),
    ...list.rows.fields.filter((field) => field.access === "adjustable").map((field) => [`${list.name}.r2.${field.name}`, field.type === "integer" ? 7 : 7.5]),
    ...definition.signature.filter((parameter) => parameter.type === "number" && parameter.access === "adjustable").map((parameter) => [parameter.name, 1]),
  ];
  return { component, args, first, later };
}
const LATER = NEW.map(laterSetsLesson);

const TABLE = runScenarios([
  ...SINGLE.map(({ name, component, args }) => ({ name, ...oneSection(component, args) })),
  ...LATER.map(({ component, args, first, later }) => ({
    name: `later:${featureOf(component)}`, keep_requests: true, offered: [component],
    replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [
        moment("The first one.", { visual_creates: [create(1, written(definitionOf(component), args))] }),
        ...(first.length ? [moment("Its mean.", { sets: first.map(([parameter, value]) => set(1, parameter, value)) })] : []),
      ] } }],
      section_2: [{ moments: [moment("Now the rest.", { sets: later.map(([parameter, value]) => set(1, parameter, value)) })] }],
    },
  })),
  // A practice target on each new list (Phase 2A's component_activities): the first row's adjustable field, one more.
  ...NEW.map((component) => {
    const definition = definitionOf(component);
    const list = rowsParameter(definition);
    const field = list.rows.fields.find((each) => each.access === "adjustable");
    const args = requiredArgs(definition);
    return { name: `practice:${featureOf(component)}`, offered: [component], replies: {
      bootstrap: [{ outline: outline([{ feature: featureOf(component) }]), first_section: { moments: [moment("Here it is.", { visual_creates: [create(1, written(definition, args))] })] } }],
      section_2: [{ moments: [moment("Look again.")], component_activities: [{ ...set(1, `${list.name}.r1.${field.name}`, args[list.name][0][field.name] + 1), goal: "Change the first one.", hints: ["Look at the first one."] }] }],
    } };
  }),
  // Mixed offers. A new component beside the bar chart; two new components; three in one lesson, each drawn. With two
  // or more offered, a create writes its parameters under its component's name (`keyed`).
  { name: "mixed:bar_and_dot", keep_requests: true, offered: [BAR, DOT], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "bar_chart" }, { feature: "dot_plot", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Two pictures.", { visual_creates: [keyed(1, BAR, barArgs({ show_table: true })), keyed(2, DOT, written(definitionOf(DOT), requiredArgs(definitionOf(DOT))))] })] },
  }] } },
  { name: "mixed:line_and_scatter", keep_requests: true, offered: [LINE, SCATTER], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "line_graph" }, { feature: "scatter_plot", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Two pictures.", { visual_creates: [keyed(1, LINE, written(definitionOf(LINE), requiredArgs(definitionOf(LINE)))), keyed(2, SCATTER, written(definitionOf(SCATTER), { ...requiredArgs(definitionOf(SCATTER)), show_best_fit: true }))] })] },
  }] } },
  { name: "mixed:three_new", keep_requests: true, offered: [DOT, LINE, PICTURE], replies: { section_1: [PRACTICE], bootstrap: [{
    outline: outline([{ feature: "dot_plot" }, { feature: "line_graph", relation: "supporting", related: 1 }, { feature: "picture_graph", relation: "supporting", related: 1 }], 1),
    first_section: { moments: [moment("Three pictures.", { visual_creates: NEW.filter((each) => each !== SCATTER).map((component, index) => keyed(index + 1, component, written(definitionOf(component), requiredArgs(definitionOf(component))))) })] },
  }] } },
  // The bar chart and the picture graph both have `rows`: each create's rows are its own component's, so the bar chart's
  // value is any number (2.5) and the picture graph's a whole number, whichever is offered first.
  ...[[BAR, PICTURE], [PICTURE, BAR]].map((offered) => ({ name: `mixed:${offered.map(featureOf).join("+")}`, keep_requests: true, offered, replies: { section_1: [PRACTICE], bootstrap: [BAR_AND_PICTURE] } })),
  // What a create may write under the names (decision A): the outline visual's own component decides. Under both names,
  // its own are read; under the other component's name only, or under none, it has none, and Coach asks for that
  // visual's own parameters once (its own schema), the lesson keeping both pictures.
  { name: "mixed:both_names", offered: [BAR, PICTURE], replies: { section_1: [PRACTICE], bootstrap: [withPictureCreate({ bar_chart: barArgs(), picture_graph: PICTURE_ROWS })] } },
  { name: "mixed:other_name", keep_requests: true, offered: [BAR, PICTURE], replies: { section_1: [PRACTICE], bootstrap: [withPictureCreate({ bar_chart: { rows: [{ label: "A", value: d(2.5) }], value_label: "Books" } })], visual_parameters: [{ parameters: PICTURE_ROWS }] } },
  { name: "mixed:no_name", offered: [BAR, PICTURE], replies: { section_1: [PRACTICE], bootstrap: [withPictureCreate({})], visual_parameters: [{ parameters: PICTURE_ROWS }] } },
  // The line graph's x on some points only is refused by name (OLL), asked for once more.
  { name: "line:x_on_some_points", offered: [LINE], replies: {
    bootstrap: [{ outline: outline([{ feature: "line_graph" }], 1), first_section: { moments: [moment("A", { visual_creates: [create(1, { points: [{ label: "A", value: d(1), x: d(1990) }, { label: "B", value: d(2) }], value_label: "V" })] })] } }],
    section_1: [{ moments: [moment("A")], course_visual_creates: { visual_1: { moment: 1, content: { parameters: { points: [{ label: "A", value: d(1) }, { label: "B", value: d(2) }], value_label: "V" } } } } }, PRACTICE],
  } },
]);

const plain = (value) => JSON.parse(JSON.stringify(value, (_key, each) => (each && typeof each === "object" && "mantissa" in each ? each.mantissa / 10 ** each.scale : each)));

test("the family: four components joined to route B, each read from its Jev line, each with a guide naming no control", () => {
  // Counters and groups follow (Phase 2B-2; test/route-b-counters.test.mjs).
  assert.deepEqual(api.ROUTE_B_COMPONENTS.slice(0, 6), [BAR, "math/number_line_solution@1", ...NEW]);
  assert.deepEqual(NEW.map(featureOf), ["dot_plot", "line_graph", "scatter_plot", "picture_graph"]);
  for (const component of NEW) {
    assert.ok(definitionOf(component), component);
    assert.equal(api.RECIPE_PLUGIN[component], "shared");
    const guidance = api.routeBGuidance(component);
    // The guide, then the signature's parameters as OLL states them; a list's address (r1, r2 …) is the request's own line.
    assert.match(guidance, / Parameters: /u);
    for (const parameter of definitionOf(component).signature) assert.ok(guidance.includes(`${parameter.name}: ${parameter.meaning}`), `${component} ${parameter.name}`);
    assert.doesNotMatch(guidance.split(" Parameters: ")[0], /滑块|按钮|拖动|点击|slider|button|drag|click/iu);
  }
  // The bar chart's table (shared 0.4.0) is in its signature as offered.
  assert.match(api.routeBGuidance(BAR), /show_table: /u);
  assert.deepEqual(Object.keys(api.routeBSchemaProperties(BAR)).at(-1), "show_table");
});

test("Jev's lines of the four are OLL's own, kept apart as route B lines until the production lines hold them", async () => {
  const trialLines = JSON.parse(await readFile(new URL("../eval/jev-component-lines-trial.json", import.meta.url), "utf8"));
  for (const line of ["bar_chart", ...NEW.map(featureOf)]) assert.equal(trialLines[line], SHARED_COMPONENT_LINES[line], line);
  // Counters and groups' lines follow (Phase 2B-2; test/route-b-counters.test.mjs).
  assert.deepEqual(Object.keys(trialLines).slice(0, 5), ["bar_chart", ...NEW.map(featureOf)]);
  // The eval scripts ask Jev with them (eval-math-expressiveness.mjs, eval-trial-recipe-speed.mjs).
  assert.deepEqual([...ROUTE_B_JEV_LINES], Object.keys(trialLines));
});

test("every argument combination of each signature compiles, with no more call and nothing left out", () => {
  const failed = SINGLE.filter(({ name }) => TABLE[name].error || TABLE[name].rejected.length || TABLE[name].adjustments.length || TABLE[name].writes.length !== 1);
  assert.deepEqual(failed.map(({ name }) => [name, TABLE[name].error?.message ?? TABLE[name].rejected[0]?.message ?? TABLE[name].adjustments[0]?.detail ?? `${TABLE[name].writes.length} writes`]), []);
  for (const { name, component, args } of SINGLE) {
    assert.deepEqual(TABLE[name].calls, ["lesson-plan-bootstrap", "practice_1"], name);
    // Passed to OLL as written: nothing filled in, renamed or settled by Coach.
    assert.deepEqual(TABLE[name].writes, [{ component, args: plain(written(definitionOf(component), args)) }], name);
  }
  // The table's size, per component: a change to a signature changes it, and this line says so.
  assert.deepEqual(Object.fromEntries(NEW.map((component) => [featureOf(component), SINGLE.filter((row) => row.component === component).length])),
    { dot_plot: 16, line_graph: 14, scatter_plot: 19, picture_graph: 14 });
});

test("a later section sets every adjustable parameter, and is told each card's computed facts as OLL computes them", () => {
  for (const { component, args, first, later } of LATER) {
    const row = TABLE[`later:${featureOf(component)}`];
    assert.deepEqual(row.rejected, [], component);
    assert.deepEqual(row.adjustments, [], component);
    assert.deepEqual(row.sets.map(({ target }) => target), [...first, ...later].map(([parameter]) => parameter), component);
    // The section that draws the card is told no facts (they do not exist before its call); section 2 is, of the card as
    // section 1 left it, read with OLL's componentCardFacts (fact meaning, then the chart's text).
    const [bootstrap, section2] = row.requests;
    assert.doesNotMatch(bootstrap.prompt.visuals_for_section ? JSON.stringify(bootstrap.prompt.visuals_for_section) : "", /"computed"/u);
    let card = callComponent({ component, args });
    for (const [parameter, value] of first) card = planLessonSet(definitionOf(component), card, parameter, value).card;
    const expected = componentCardFacts(card).map((fact) => (fact.text ? `${fact.meaning}: ${fact.text}` : fact.meaning));
    const visual = section2.prompt.visuals_for_section[0];
    assert.equal(visual.mode, "reuse");
    assert.deepEqual(visual.computed, expected, component);
    assert.ok(expected.length > 0, component);
  }
  // As the chart writes them: one dot drawn, its mean the one value; the scatter plot has no best fit with one point.
  const dot = TABLE["later:dot_plot"].requests[1].prompt.visuals_for_section[0].computed;
  assert.equal(dot[0], "how many values are drawn as dots, the first ones in order, of 3: 1");
  assert.match(dot[1], /^the mean of the 1 values drawn, as the chart computes it and writes it when show_mean is on: 1$/u);
  assert.ok(dot.some((fact) => fact.startsWith("the mean of all 3 values")), JSON.stringify(dot));
  assert.match(TABLE["later:scatter_plot"].requests[1].prompt.visuals_for_section[0].computed[1], /^no line of best fit: /u);
});

test("the bar chart's later section is told its mean and median, used or not; a set in section 1 moves them; the solution line has none", () => {
  const rows = runScenarios([
    { name: "bar", keep_requests: true, offered: [BAR], replies: {
      bootstrap: [{ outline: outline([{ feature: "bar_chart" }]), first_section: { moments: [
        moment("Two bars.", { visual_creates: [create(1, barArgs({ shown: 2 }))] }),
        moment("The second bar grows.", { sets: [set(1, "rows.r2.value", 9)] }),
      ] } }],
      section_2: [{ moments: [moment("The mean.", { sets: [set(1, "show_mean", true)] })] }],
    } },
    // A card section 2 does not use stays on the board: section 2 is told its facts beside the cards it uses.
    { name: "bar_not_used", keep_requests: true, offered: [BAR], replies: {
      bootstrap: [{ outline: { ...outline([{ feature: "bar_chart" }]), course_visuals: [{ required_features: ["bar_chart"], use_sections: [1], first_drawn_section: 1, relation: "primary" }],
        sections: [{ purpose: "S1" }, { purpose: "S2", reusable_items: [{ kind: "board_item", board_kind: "note" }] }] },
        first_section: { moments: [moment("The votes.", { visual_creates: [create(1, barArgs())] })] } }],
      section_2: [{ moments: [moment("What the mean says.")], reusable_board_creates: { item_1: { moment: 1, content: { title: "Mean", items: ["3.33"] } } } }],
    } },
    { name: "solution", keep_requests: true, offered: ["math/number_line_solution@1"], replies: {
      bootstrap: [{ outline: outline([{ feature: "number_line_solution" }]), first_section: { moments: [moment("A", { visual_creates: [create(1, { relation: "x>a", a: d(2) })] })] } }],
      section_2: [{ moments: [moment("B", { sets: [set(1, "a", 3)] })] }],
    } },
  ]);
  assert.deepEqual(rows.bar.requests[1].prompt.visuals_for_section[0].computed, [
    "how many bars are drawn, the first ones in order, of 3: 2",
    "the mean of the 2 bars drawn, as the chart computes it and writes it when show_mean is on: 6",
    "the median of the 2 bars drawn, as the chart computes it and writes it when show_median is on: 6",
    "the mean of all 3 bars, as the chart computes it and writes it once every bar is drawn and show_mean is on: 4.67",
    "the median of all 3 bars, as the chart computes it and writes it once every bar is drawn and show_median is on: 3",
  ]);
  assert.equal("other_cards_computed" in rows.bar.requests[1].prompt, false, "a card the section uses is told in visuals_for_section");
  const notUsed = rows.bar_not_used.requests[1].prompt;
  assert.deepEqual(notUsed.visuals_for_section, []);
  assert.deepEqual(notUsed.other_cards_computed, [{ course_visual: 1, component: "bar_chart", computed: [
    "how many bars are drawn, the first ones in order, of 3: 3",
    "the mean of the 3 bars drawn, as the chart computes it and writes it when show_mean is on: 3.33",
    "the median of the 3 bars drawn, as the chart computes it and writes it when show_median is on: 3",
  ] }]);
  assert.deepEqual(rows.bar_not_used.rejected, []);
  const solution = rows.solution.requests[1].prompt.visuals_for_section[0];
  assert.equal(solution.mode, "reuse");
  assert.equal("computed" in solution, false);
});

test("a practice target on each new list's first row becomes a task on its card", () => {
  for (const component of NEW) {
    const row = TABLE[`practice:${featureOf(component)}`];
    const list = rowsParameter(definitionOf(component));
    assert.deepEqual(row.rejected, [], component);
    assert.deepEqual(row.adjustments, [], component);
    assert.equal(row.final_tasks.length, 1, component);
    assert.equal(row.final_tasks[0].completion.kind, "component_target", component);
    assert.match(JSON.stringify(row.final_tasks[0].completion), new RegExp(`${list.name}\\.r1\\.`, "u"), component);
  }
});

test("mixed offers: a new component beside the bar chart, two new ones, three in one lesson; each create's parameters are its own component's", () => {
  for (const name of ["mixed:bar_and_dot", "mixed:line_and_scatter", "mixed:three_new", "mixed:bar_chart+picture_graph", "mixed:picture_graph+bar_chart", "mixed:both_names"]) {
    assert.deepEqual(TABLE[name].rejected, [], name);
    assert.deepEqual(TABLE[name].calls, ["lesson-plan-bootstrap", "practice_1"], name);
  }
  assert.deepEqual(TABLE["mixed:bar_and_dot"].writes.map(({ component }) => component), [BAR, DOT]);
  assert.equal(TABLE["mixed:bar_and_dot"].writes[0].args.show_table, true);
  assert.deepEqual(TABLE["mixed:three_new"].writes.map(({ component }) => component), [DOT, LINE, PICTURE]);
  for (const name of ["mixed:bar_chart+picture_graph", "mixed:picture_graph+bar_chart", "mixed:both_names"]) {
    assert.deepEqual(TABLE[name].writes.map(({ args }) => args.rows.map((row) => row.value)), [[2.5, 4], [3, 5]], name);
  }
  // A create under the other component's name, or under none: that visual's own parameters are asked for once, with its
  // own schema (whole-number counts), and the lesson keeps both pictures.
  for (const name of ["mixed:other_name", "mixed:no_name"]) {
    assert.deepEqual(TABLE[name].calls, ["lesson-plan-bootstrap", "visual_parameters", "practice_1"], name);
    assert.deepEqual(TABLE[name].writes.map(({ args }) => args.rows.map((row) => row.value)), [[2.5, 4], [3, 5]], name);
  }
  const asked = TABLE["mixed:other_name"].requests[1].schema;
  assert.match(JSON.stringify(asked), /"rows":\{"type":"array","items":\{"type":"object","additionalProperties":false,"properties":\{"label":\{"type":"string","maxLength":40\},"value":\{"type":"integer"[^}]*\}/u);
  const someX = TABLE["line:x_on_some_points"];
  assert.equal(someX.rejected[0].capability, LINE);
  assert.deepEqual(someX.writes.map(({ args }) => args.points.map((point) => point.x)), [[undefined, undefined]]);
});

test("the bar chart and the picture graph offered together: a picture count of 2.5 is outside the request's schema, a bar of 2.5 inside (Ajv)", () => {
  const ajv = new (Ajv.default ?? Ajv)({ strict: false });
  for (const name of ["mixed:bar_chart+picture_graph", "mixed:picture_graph+bar_chart"]) {
    // The schema as the request sent it.
    const validate = ajv.compile(TABLE[name].requests[0].schema);
    const reply = (pictureValue) => withPictureCreate({ picture_graph: { ...PICTURE_ROWS, rows: [{ label: "A", value: pictureValue }, PICTURE_ROWS.rows[1]] } });
    assert.equal(validate(BAR_AND_PICTURE), true, `${name}: ${JSON.stringify(validate.errors)}`);
    assert.equal(validate(reply(3)), true, name);
    for (const pictureValue of [2.5, d(2.5)]) {
      assert.equal(validate(reply(pictureValue)), false, `${name}: picture count ${JSON.stringify(pictureValue)}`);
      assert.ok(validate.errors.some((error) => /picture_graph\/rows\/0\/value$/u.test(error.instancePath)), `${name}: ${JSON.stringify(validate.errors)}`);
    }
    // The bar chart's 2.5, as the provider writes a decimal, is inside it (the first reply above).
    assert.deepEqual(BAR_ROWS.rows[0].value, d(2.5));
    // Each component's own required fields.
    const content = JSON.stringify(TABLE[name].requests[0].schema).match(/"picture_graph":\{"type":"object"[^]*?"required":\[[^\]]*\]\}/u)?.[0];
    assert.match(content ?? "", /"required":\["rows","value_label"\]|"required":\["value_label","rows"\]/u, name);
  }
});

test("one route B component offered, or legacy recipes: a create's content.parameters as before", () => {
  const contentOf = (offered) => {
    const schema = api.buildLessonPlanBootstrapJsonSchema(1, offered);
    return schema.properties.first_section.properties.moments.items.properties.visual_creates.items.properties.content;
  };
  for (const offered of [[BAR], [PICTURE], ["function_plot", "number_line"]]) {
    assert.deepEqual(Object.keys(contentOf(offered).properties).filter((name) => name !== "numbers"), ["parameters"], offered.join(" + "));
  }
  // Two offered: each component's own parameters under its name, nothing else.
  const two = contentOf([BAR, PICTURE]);
  assert.deepEqual(Object.keys(two.properties), ["bar_chart", "picture_graph"]);
  assert.deepEqual(two.properties.picture_graph.properties.rows.items.properties.value, { type: "integer" });
});

test("Jev's top 3 across families: the family of the first line decides; a new line below a legacy first is dropped and recorded", () => {
  const scope = (scores) => {
    const each = api.componentScopeFor(scores);
    return { protocol: each.protocol, picked: each.picked.map(({ component }) => component), dropped: each.dropped_by_protocol.map(({ line }) => line) };
  };
  assert.deepEqual(scope({ dot_plot: 0.5, function_plot: 0.3, scatter_plot: 0.15, picture_graph: 0.13 }),
    { protocol: "route_b", picked: [DOT, SCATTER, PICTURE], dropped: ["function_plot"] });
  assert.deepEqual(scope({ function_plot: 0.6, line_graph: 0.3, number_line_rounding: 0.1 }),
    { protocol: "legacy", picked: ["function_plot", "number_line_rounding"], dropped: ["line_graph"] });
  assert.deepEqual(scope({ scatter_plot: 0.4, bar_chart: 0.3, number_line_solution: 0.2, dot_plot: 0.1 }),
    { protocol: "route_b", picked: [SCATTER, BAR, "math/number_line_solution@1"], dropped: [] });
  // A tie within route B goes to the earlier component; across families, to the legacy catalog.
  assert.deepEqual(scope({ dot_plot: 0.5, bar_chart: 0.5 }).picked, [BAR, DOT]);
  assert.deepEqual(scope({ line_graph: 0.5, function_plot: 0.5 }), { protocol: "legacy", picked: ["function_plot"], dropped: ["line_graph"] });
});

// The provider's schema budget (test/provider-schema-budget.test.mjs): every first request Coach can send is within it.
// A route B lesson is offered at most COMPONENT_PICK_MAX route B components; here every such offer, in every first
// request variant, as sent, and a later section's request drawing each component and drawing three at once.
const BOOTSTRAPS = ["buildLessonPlanBootstrapJsonSchema", "buildLessonPlanAdmissionBootstrapJsonSchema", "buildCameraLessonPlanAdmissionBootstrapJsonSchema"];
const OUTLINES = ["buildLessonPlanOutlineJsonSchema", "buildLessonPlanAdmissionOutlineJsonSchema", "buildCameraLessonPlanAdmissionOutlineJsonSchema"];
const PART_COUNTS = [0, 1, 2, 3, 8, 64];
test("every offer of up to three route B components keeps every first request within the provider's budget", () => {
  const build = (builder, parts, offered) => BOOTSTRAPS.includes(builder) ? api[builder](parts, offered) : api[builder](parts, [], offered);
  const offers = [];
  const all = api.ROUTE_B_COMPONENTS;
  for (let a = 0; a < all.length; a += 1) {
    offers.push([all[a]]);
    for (let b = a + 1; b < all.length; b += 1) {
      offers.push([all[a], all[b]]);
      for (let c = b + 1; c < all.length; c += 1) offers.push([all[a], all[b], all[c]]);
    }
  }
  // Thirty route B components since Phase 2B-7a (the area model, the fraction product, algebra tiles and the balance):
  // 30 alone, 435 pairs, 4,060 triples. The largest with one of them is 11,574 B (the area model with unit_bars and the
  // coins), 257 B over the largest without, 11,317 B (unit_bars, the coins and the clock), and under the budget
  // (handoff phase2b7/2b7a-checks/schema-bytes.txt; Phase 2B-6b's largest with a new card was 11,211 B).
  assert.equal(api.ROUTE_B_COMPONENTS.length, 34);
  // Thirty-four since Phase 2B-7b (chance, sample_space, venn and two_way, OLL decision 0043): 34 alone, 561 pairs, 5,984
  // triples. The largest with one of them is 13,031 B (sample_space with the balance and unit_bars), under the largest without,
  // 13,744 B (unit_bars, the clock and the balance), which is the largest here (handoff phase2b7/2b7b-checks/
  // schema-bytes-v6.txt, every request variant).
  // A2 (owner 2026-12-17): the area model's stated factors (OLL decision 0045 §2) need 124 B; with an integer of listed
  // values sent as a bare enum (as the course visual's number is), the largest offer with the area model is 13,742 B
  // (with unit_bars and the balance; 13,992 B before), and the largest of all 13,836 B (unit_bars, the clock and the
  // balance), none opened (handoff a2-correctness-2026-12-17/budget).
  assert.equal(offers.length, 34 + 561 + 5984);
  assert.equal(api.COMPONENT_PICK_MAX, 3);
  let largest = { bytes: 0 };
  const over = [];
  for (const offered of offers) for (const builder of [...BOOTSTRAPS, ...OUTLINES]) for (const parts of PART_COUNTS) {
    const schema = build(builder, parts, offered);
    const bytes = api.inlinedSchemaBytes(schema);
    if (bytes > largest.bytes) largest = { bytes, offered, builder, parts, opened: /modelDecimalOpen/u.test(JSON.stringify(schema)) };
    if (bytes > api.PROVIDER_SCHEMA_BUDGET_BYTES) over.push(`${offered.join(" + ")} ${builder}(${parts}): ${bytes} B`);
  }
  assert.deepEqual(over, []);
  // The largest: the three largest signatures together, in the camera admission bootstrap (recorded for the report;
  // Coach 0.40.0 and 0.41.0: 10,415 B, the scatter plot, compare_bars and unit_bars, one part (the fraction models'
  // signatures are smaller); 0.39.0: 7,882 B).
  assert.ok(largest.bytes <= api.PROVIDER_SCHEMA_BUDGET_BYTES, JSON.stringify(largest));
  assert.equal(largest.opened, false, "no first section's decimals opened");
  // A later section: each component's own request, and the three-component lesson's first request.
  for (const { component } of LATER) {
    const later = TABLE[`later:${featureOf(component)}`].requests[1];
    assert.ok(api.inlinedSchemaBytes(later.schema) <= api.PROVIDER_SCHEMA_BUDGET_BYTES, component);
  }
  assert.ok(api.inlinedSchemaBytes(TABLE["mixed:three_new"].requests[0].schema) <= api.PROVIDER_SCHEMA_BUDGET_BYTES);
});
