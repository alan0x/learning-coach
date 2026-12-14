// Argument combinations from an OLL component signature (the one source), for the free tables of the route B
// components (test/route-b-counters.test.mjs, Phase 2B-2; test/route-b-tape.test.mjs, Phase 2B-3): required only, every
// optional parameter written, each switch alone and all off, every choice, each whole number and each number at both
// ends of its range, a list at its fewest and most rows and each row field at both ends, the longest text; for a
// signature with `required_when`, each set (one per value of its choice). The combinations are plain values;
// `providerArgs` writes them as the provider does (every number of a number type as { mantissa, scale }).
import { belongsToChoice, belongsToValues, requiredWhenValues } from "octos-lesson-language";
import { d } from "./route-b-scenarios.mjs";

/** The forms a number written as text takes in the table: a fraction, eighths kept, a mixed number, a negative, decimals. */
export const EXACT_FORMS = [["quarter", "1/4"], ["eighths", "6/8"], ["mixed", "1 3/4"], ["negative", "-2"], ["decimal", "0.37"], ["negative_decimal", "-1.5"]];

/** The parameters of each set a component's arguments take: one per value of the `required_when` choice; else one. */
export function parameterSets(definition) {
  // The program's own parameters (a number line's unit, OLL decision 0039 §2) are never the model's to write.
  const signature = definition.signature.filter((parameter) => !parameter.program)
    .map((parameter) => (parameter.rows ? { ...parameter, rows: { ...parameter.rows, fields: parameter.rows.fields.filter((field) => !field.program) } } : parameter));
  // A field written only with some values of a choice: `required_when`, or `optional_when` (OLL decision 0042 §20: the
  // balance's pans' fields with compare, missing and solve; compare_named's own).
  const conditional = signature.filter((parameter) => belongsToChoice(parameter));
  if (!conditional.length) return [{ name: "", parameters: signature, given: {} }];
  const choice = belongsToChoice(conditional[0]);
  const choices = signature.find((parameter) => parameter.name === choice).allowed.choices;
  return choices.map((value) => ({
    name: `${value}:`,
    parameters: signature.filter((parameter) => !belongsToValues(parameter) || belongsToValues(parameter).includes(value)),
    given: { [choice]: value },
  }));
}
/** Whether a parameter is required in a set (its choice's value): `required`, or `required_when` that value. */
export const isRequired = (parameter, value) => parameter.required
  || (!!parameter.required_when && (value === undefined || requiredWhenValues(parameter.required_when).includes(value)));

/** The arguments as the provider writes them: every number of a number type as { mantissa, scale }. */
export function providerArgs(definition, args) {
  // A number written as text (\`exact\`) is a string, as written.
  const typed = (parameter, value) => parameter?.type === "number" ? d(value)
    : parameter?.type === "rows" ? value.map((row) => Object.fromEntries(Object.entries(row).map(([name, field]) => [name, typed(parameter.rows.fields.find((each) => each.name === name), field)])))
      : value;
  return Object.fromEntries(Object.entries(args).map(([name, value]) => [name, typed(definition.signature.find((parameter) => parameter.name === name), value)]));
}

/**
 * A list's row at a place: each required field, a small whole number or number counting up from 3; a field that names
 * another list's row (ratio_table's `of`: which quantity, OLL 0036 amendment 1) the first, which every list has.
 */
function rowAt(parameter, index) {
  // A whole number with only some values (coins' value, OLL 0040 §17.20) takes them in order; others 3, 4, 5 …
  const at = (field) => (field.allowed?.values ? field.allowed.values[index % field.allowed.values.length] : 3 + index);
  // A required text or choice as the schema writes it (OLL decision 0043: outcome, item, set and category labels, a
  // set's rule): a text its name and place, a choice its options in turn. Before 0043 no required row field was either.
  // A required true-or-false (chance's event, OLL 0043 §19, owner 2026-12-14): the first row true, the rest false.
  const value = (field) => (field.name === "of" ? 1 : field.type === "exact" ? String(3 + index)
    : field.type === "boolean" ? index === 0
    : field.type === "text" ? `${field.name} ${index + 1}` : field.type === "choice" ? field.allowed.choices[index % field.allowed.choices.length] : at(field));
  return Object.fromEntries(parameter.rows.fields.filter((field) => field.required).map((field) => [field.name, value(field)]));
}
/** A list's default rows without their names, as the model writes them. */
function defaultRows(parameter) {
  return (parameter.default ?? []).map(({ name: _name, ...row }) => row);
}

/** A required parameter's value: `values[name]` when given, its default where it has one, else a mid value. */
function requiredValue(parameter, values) {
  if (parameter.name in values) return values[parameter.name];
  if (parameter.type === "rows") return defaultRows(parameter);
  if (parameter.default !== undefined) return parameter.default;
  if (parameter.type === "integer" || parameter.type === "number") return Math.min(parameter.allowed?.max ?? 2, 2);
  if (parameter.type === "exact") return String(Math.min(parameter.allowed?.max ?? 2, 2));
  if (parameter.type === "choice") return parameter.allowed.choices[0];
  // A required text (the balance's compare_named things, OLL decision 0042 §20): its name.
  if (parameter.type === "text") return parameter.name;
  throw new Error(`no value for ${parameter.name}`);
}
/** An optional parameter's value when it is written (a switch on, the first choice, a small whole number). */
function optionalValue(parameter) {
  switch (parameter.type) {
    case "boolean": return true;
    case "choice": return parameter.allowed.choices[0];
    case "integer": case "number": return Math.min(parameter.allowed?.max ?? 1, 1);
    case "exact": return String(Math.min(parameter.allowed?.max ?? 1, 1));
    case "text": return parameter.name;
    case "rows": return Array.from({ length: parameter.allowed.min_rows }, (_unused, index) => rowAt(parameter, index));
  }
  throw new Error(`no value for ${parameter.name}`);
}

/**
 * Every argument combination the table runs for one component, by name. `values` gives a required parameter's value
 * where its default or a mid value would not do (part_whole's whole and part); `base(set)` the required arguments of a
 * set where they need more than that (unit_bars' difference needs two bars of different lengths).
 */
export function combinations(definition, { values = {}, base: baseOf = () => ({}) } = {}) {
  const out = {};
  for (const set of parameterSets(definition)) {
    const value = Object.values(set.given)[0];
    const required = (parameter) => isRequired(parameter, value);
    const base = { ...Object.fromEntries(set.parameters.filter(required).map((parameter) => [parameter.name, requiredValue(parameter, values)])), ...set.given, ...baseOf(set) };
    // The set's own choice is written as the set names it (a choice with a default, as the number line's `unknown`, too).
    const optional = set.parameters.filter((parameter) => !required(parameter) && !(parameter.name in set.given));
    out[`${set.name}required_only`] = base;
    out[`${set.name}every_optional`] = { ...base, ...Object.fromEntries(optional.map((parameter) => [parameter.name, optionalValue(parameter)])) };
    const switches = optional.filter((parameter) => parameter.type === "boolean");
    for (const parameter of switches) out[`${set.name}${parameter.name}_alone`] = { ...base, [parameter.name]: true };
    out[`${set.name}every_switch_off`] = { ...base, ...Object.fromEntries(switches.map((parameter) => [parameter.name, false])) };
    for (const parameter of set.parameters.filter((each) => each.type === "choice" && !(each.name in set.given))) {
      for (const choice of parameter.allowed.choices) out[`${set.name}${parameter.name}_${choice}`] = { ...base, [parameter.name]: choice };
    }
    for (const parameter of set.parameters.filter((each) => each.type === "integer" || each.type === "number" || each.type === "exact")) {
      // A required whole number with only some values (the balance's counts, OLL 0042 §18) takes its lowest and highest;
      // an optional one is left out there, as before (its default).
      const endOf = (end) => (parameter.allowed[end] === undefined && required(parameter) && parameter.allowed.values
        ? Math[end](...parameter.allowed.values) : parameter.allowed[end]);
      for (const end of ["min", "max"]) out[`${set.name}${parameter.name}_at_${end}`] = { ...base, [parameter.name]: parameter.type === "exact" ? String(endOf(end)) : endOf(end) };
      // A number written as text, in each form the question may write it (OLL decision 0039 §2).
      if (parameter.type === "exact") for (const [form, text] of EXACT_FORMS) out[`${set.name}${parameter.name}_as_${form}`] = { ...base, [parameter.name]: text };
    }
    for (const parameter of set.parameters.filter((each) => each.type === "rows")) {
      for (const rows of [parameter.allowed.min_rows, parameter.allowed.max_rows]) {
        out[`${set.name}${parameter.name}_${rows}_rows`] = { ...base, [parameter.name]: Array.from({ length: rows }, (_unused, index) => rowAt(parameter, index)) };
      }
      for (const field of parameter.rows.fields.filter((each) => each.type === "integer" || each.type === "number" || each.type === "exact")) {
        // An optional list not in the base: its fewest rows, at least one (the balance's blocks may be none, OLL 0042 §6).
        const rowsWith = (value) => {
          const rows = structuredClone(base[parameter.name] ?? Array.from({ length: Math.max(1, parameter.allowed.min_rows) }, (_unused, index) => rowAt(parameter, index)));
          rows[0][field.name] = value;
          return rows;
        };
        for (const end of ["min", "max"]) out[`${set.name}${parameter.name}.${field.name}_at_${end}`] = { ...base, [parameter.name]: rowsWith(field.type === "exact" ? String(field.allowed[end]) : field.allowed[end]) };
        if (field.type === "exact") for (const [form, text] of EXACT_FORMS) out[`${set.name}${parameter.name}.${field.name}_as_${form}`] = { ...base, [parameter.name]: rowsWith(text) };
      }
    }
    const texts = [...optional, ...set.parameters.filter((each) => each.type === "rows").flatMap((each) => each.rows.fields.map((field) => ({ ...field, list: each.name })))]
      .filter((each) => each.type === "text" && each.allowed?.max_length);
    const longest = structuredClone(base);
    for (const text of texts) {
      // A list the base leaves out stays out (sample_space's third stage, OLL 0043: an empty list is under its fewest rows).
      if (text.list) { if (longest[text.list]) longest[text.list] = longest[text.list].map((row) => ({ ...row, [text.name]: "W".repeat(text.allowed.max_length) })); }
      else longest[text.name] = "W".repeat(text.allowed.max_length);
    }
    out[`${set.name}longest_text`] = longest;
  }
  // What OLL requires of these arguments beyond the schema (decision 0043 §20: join where it decides the event) is
  // written, as a required one is, with its first choice; the free tables name the rows that leave it out.
  for (const [name, args] of Object.entries(out)) {
    for (const need of definition.required?.(args) ?? []) {
      if (args[need.parameter] !== undefined) continue;
      const parameter = definition.signature.find((each) => each.name === need.parameter);
      out[name] = { ...out[name], [need.parameter]: parameter.allowed.choices[0] };
    }
  }
  return out;
}
