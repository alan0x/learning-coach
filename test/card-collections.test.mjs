// A card's targets and practice as its recipe declares them (owner, 2026-11-28; the shared step before the trade,
// make-ten and compare cards take explicit inputs): a move is checked against the card's own targets
// (`card_moves.targets`), the card's own restart target (`card_moves.restart`) replays it, and a practice carries the
// card's own fields (`card_practice.properties`), each field's kind checked from its property. Nothing names the
// times-ten card's targets or fields outside its recipe.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const TRIALS = ["constant_speed_motion", "fraction_model", "place_value_trade", "make_ten", "place_value_times_ten", "place_value_compare"];

/** Runs a script in its own process with the given trials on. */
function withTrials(script, trials = TRIALS) {
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: trials.join(",") },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
  }));
}

test("every card that moves by targets names its restart among its targets; every practice field is a kind the plan checks", () => {
  const { cards } = withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    const cards = Object.entries(api.LESSON_PLAN_CAPABILITY_REGISTRY).flatMap(([name, entry]) => entry.card_moves || entry.card_practice
      ? [{ name, moves: entry.card_moves, practice: entry.card_practice }] : []);
    console.log(JSON.stringify({ cards }));
  `);
  assert.ok(cards.length >= 1, "the times-ten card declares its collections");
  for (const { name, moves, practice } of cards) {
    if (moves) {
      assert.ok(moves.targets.length >= 2, `${name}: targets`);
      assert.ok(moves.targets.includes(moves.restart), `${name}: its restart target ${moves.restart} is one of its targets`);
    }
    for (const [field, property] of Object.entries(practice?.properties ?? {})) {
      assert.ok(["integer", "number", "string"].includes(property.type) || Array.isArray(property.enum), `${name}.${field}: a whole number, a number or a word`);
    }
  }
});

test("no generic file names the times-ten card's targets or practice fields; its recipe does", () => {
  for (const file of ["lesson-plan.ts", "lesson-plan-compiler.ts", "lesson-plan-generation.ts", "plugins/section-facts.ts"]) {
    const code = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8")
      .split("\n").filter((line) => !/^\s*(\/\/|\*|\/\*\*)/u.test(line)).join("\n");
    for (const name of ['"next_unit"', '"unit_asked"', '"start_unit"', "amount: activity.amount", '"card", "amount", "unit"', "built.amount", "built.unit", "amount: number; unit: string"]) {
      assert.equal(code.includes(name), false, `${file} names ${name}`);
    }
  }
});

test("a move is checked against its card's own targets; a practice carries its card's own fields, each kind checked from its property", () => {
  const result = withTrials(`
    const api = await import(${here("../lesson-plan.js")});
    const { samplePlan, makeSamplePlanModelCompatible } = await import(${here("./sample-plans.mjs")});
    const plan = () => makeSamplePlanModelCompatible(samplePlan("place_value_times_ten"));
    const attempt = (change) => {
      const written = plan();
      change(written);
      try {
        const compiled = api.compileAndValidateLessonPlan(written, { language: "en-US" });
        return { ok: true, practices: compiled.card_practices, moves: compiled.card_moves, adjustments: compiled.view_adjustments.map((each) => each.reason) };
      } catch (error) { return { code: error.code, path: error.path, message: error.message }; }
    };
    const move = (written) => written.sections[0].moments[0].actions.find((action) => action.action === "card_move");
    const practice = (written) => written.sections[0].student_activities[0];
    console.log(JSON.stringify({
      as_written: attempt(() => {}),
      fields_reordered: attempt((written) => { const { amount, unit, ...rest } = practice(written); written.sections[0].student_activities[0] = { ...rest, unit, amount }; }),
      other_target: attempt((written) => { move(written).to = "next_column"; }),
      move_on_empty_slot: attempt((written) => { Object.assign(move(written), { card: { section: 1, item: 9 }, to: "next_column" }); }),
      restart: attempt((written) => { written.sections[0].moments.push({ narration: "Once more from the start.", delivery: "neutral", actions: [{ action: "card_move", card: { section: 1, item: 1 }, to: "start_unit" }] }); }),
      other_field: attempt((written) => { practice(written).first_number = 3; }),
      amount_zero: attempt((written) => { practice(written).amount = 0; }),
      unit_missing: attempt((written) => { delete practice(written).unit; }),
    }));
  `, ["place_value_times_ten"]);
  // The card's own fields, in the order its recipe declares them, whatever order the plan writes them in.
  assert.deepEqual(result.as_written.practices, [{ section: 1, card: { section: 1, item: 1 }, fields: { amount: 5, unit: "ones" } }]);
  assert.deepEqual(result.fields_reordered.practices, result.as_written.practices);
  assert.equal(JSON.stringify(result.fields_reordered.practices[0].fields), '{"amount":5,"unit":"ones"}');
  // Another card's target is not this card's.
  assert.equal(result.other_target.code, "LESSON_PLAN_ANIMATION");
  assert.match(result.other_target.message, /a card's target is next_unit, unit_asked or start_unit/u);
  // A slot no card fills: the compiler leaves the move out, recorded, never a failure.
  assert.equal(result.move_on_empty_slot.ok, true, JSON.stringify(result.move_on_empty_slot));
  assert.ok(result.move_on_empty_slot.adjustments.includes("card_move_left_out"));
  // The card's own restart target replays it (the registry's `card_moves.restart`).
  assert.equal(result.restart.ok, true, JSON.stringify(result.restart));
  assert.deepEqual(result.restart.moves.map((each) => each.target), ["unit_asked", "start_unit"]);
  assert.equal(result.restart.moves[1].step, 0);
  // A field the card does not declare, and each declared field's kind.
  assert.equal(result.other_field.code, "LESSON_PLAN_UNKNOWN_FIELD");
  assert.match(result.other_field.path, /student_activities\[0\]\.first_number$/u);
  assert.equal(result.amount_zero.code, "LESSON_PLAN_ACTIVITY");
  assert.match(result.amount_zero.message, /a practice amount is a whole number, 1 or more/u);
  assert.match(result.unit_missing.path, /student_activities\[0\]\.unit$/u);
});
