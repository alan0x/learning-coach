// A second card of a kind (design note "second example and copies", PR 3; owner direction and lead, 2026-11-27; pilot 1:
// section 2 kept working the practice over the first card). The outline plans a second course visual of the kind in a
// later section, one per kind; that section's card shows another example, a demonstration only, and the practice and its
// row stay on the first card. Since 2026-11-28 every card that takes a second card states each card's own question (the
// times-ten, trade and make-ten cards: their recipes' `second_card`), so its second card is tested in its recipe test;
// the second card the program gave a lesson number to (`SECOND_CARDS`) has no kind left, and its machinery goes with the
// slot machinery in one clean-up (three-cards-explicit-contract.md, 6). What is left here is what every kind shares.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const run = (body) => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
  const api = await import(${here("../lesson-plan.js")});
  ${body}
`], {
  env: { ...process.env, LEARNING_COACH_TRIAL_RECIPES: "make_ten,place_value_trade,place_value_times_ten" }, cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8",
}));

test("the outline takes one second card per kind, in a later section than the first", () => {
  const result = run(`
    const outline = (sections) => ({ version: "0.1", title: "Two examples", goals: ["one"], numbers: [],
      course_visuals: sections.map((section) => ({ capability: "make_ten", create_section: section, use_sections: [section], relation: "primary", reusable_item: 1 })),
      sections: [1, 2, 3].map(() => ({ purpose: "Teach", allowed_capabilities: ["make_ten"], reusable_items: [{ kind: "board_item", board_kind: "visual", capability: "make_ten" }] })),
      close: { summary: "Review.", focus: [{ source: "reusable", section: 1, item: 1 }] } });
    const check = (sections) => { try { api.validateLessonPlanOutline(outline(sections)); return "ok"; } catch (error) { return error.message.slice(0, 120); } };
    console.log(JSON.stringify({ second: check([1, 2]), same: check([1, 1]), third: check([1, 2, 3]), cards: api.SECOND_CARDS ? Object.keys(api.SECOND_CARDS) : null }));
  `);
  assert.equal(result.second, "ok");
  assert.match(result.same, /already has course visual 1/u);
  assert.match(result.third, /already has course visual 1/u);
});

test("the guidance the outline call reads plans a second card for another example (times-ten: or the next step), never the practice", () => {
  const result = run(`
    let first;
    await api.generateLessonPlanWithModel(async (request) => { first = request; throw new Error("capture"); },
      { turn_id: "guidance", learner_request: "8 + 6 怎么凑十？", language: "zh-CN" }, { max_attempts_per_part: 1 }).catch(() => {});
    const rows = JSON.parse(first.prompt).visual_recipes.filter((row) => ["make_ten_to_add", "column_add_subtract_trades", "count_in_another_unit"].some((feature) => row[0].includes(feature)));
    console.log(JSON.stringify(rows.map((row) => [row[0].includes("count_in_another_unit"), row[2]])));
  `);
  assert.equal(result.length, 3);
  assert.equal(result.filter(([timesTen]) => timesTen).length, 1);
  for (const [timesTen, guidance] of result) {
    // The times-ten card's second card may also show the next step, never the first card's question again (owner
    // review of PF-07, 2026-11-29).
    if (timesTen) assert.match(guidance, /要在后面的节讲下一步或另一个例子，outline 在那一节再规划一张.*不写第一张卡片的问题，那是重复；也不写练习的.*不用练习的数，练习仍在第一张上。/u);
    else assert.match(guidance, /要在后面的节再讲另一个例子，outline 在那一节再规划一张.*另一个例子画在第二张卡片上，不用练习的数，练习仍在第一张上。/u);
  }
});
