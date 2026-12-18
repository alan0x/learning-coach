// A2 (OLL decision 0045 §1, owner 2026-12-17): a board formula KaTeX cannot parse is settled as the board will show it,
// never asked for again and never dropped. Only an array's spacing-only column separators (@{\quad}, @{}) are taken out,
// and only when the formula then parses; anything else (an unclosed brace: a guessed brace could change what the formula
// says) is written as plain text. Both are recorded as view adjustments. The cut into lines, the inline `$…$` rule and
// the parse are OLL's own (web-runtime/math-text), so Coach checks what the learner would see.
import assert from "node:assert/strict";
import test from "node:test";
import * as sp from "./sample-plans.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

test("a formula that typesets is kept byte for byte", () => {
  for (const latex of ["36 \\times 25 = 900", "A = \\frac{A_0}{\\sin(\\theta)}", "\\begin{array}{rl} & 3.45 \\\\ + & 2.80 \\end{array}", "x = 1 \\Rightarrow y = 2"]) {
    assert.deepEqual(api.settleBoardMath(latex, "p"), { content: { latex } }, latex);
  }
});

test("spacing-only array column separators are taken out when that alone makes the formula typeset (11 of the 15 recorded)", () => {
  const cases = [
    ["\\begin{array}{r@{\\quad}l} & 3.45 \\\\ + & 2.80 \\\\ \\hline & 6.25 \\end{array}", "\\begin{array}{rl} & 3.45 \\\\ + & 2.80 \\\\ \\hline & 6.25 \\end{array}"],
    ["\\begin{array}{r@{}l} 1 & 2 \\end{array}", "\\begin{array}{rl} 1 & 2 \\end{array}"],
    ["\\begin{array}{r@{\\,}c@{\\hspace{1em}}l} 1 & 2 & 3 \\end{array}", "\\begin{array}{rcl} 1 & 2 & 3 \\end{array}"],
    // Nested arrays: each spec is repaired.
    ["\\begin{array}{r@{\\quad}l} & \\begin{array}{r@{\\quad}c@{\\quad}r@{}l} 3&.&6&8 \\end{array} \\end{array}", "\\begin{array}{rl} & \\begin{array}{rcrl} 3&.&6&8 \\end{array} \\end{array}"],
  ];
  for (const [from, to] of cases) {
    const settled = api.settleBoardMath(from, "p.latex");
    assert.deepEqual(settled.content, { latex: to }, from);
    assert.equal(settled.adjustment.reason, "math_repaired");
    assert.match(settled.adjustment.detail, /^p\.latex: an array's spacing-only column separators/u);
  }
});

test("anything else is written as plain text, recorded: no brace is guessed, a separator with content is not dropped", () => {
  for (const latex of [
    "A = \\frac{A_0}{\\sin(\\theta)", // U1-m4: an unclosed brace (\frac{a}{b+c could mean several things)
    "V = 30 \\text{ cm} \\times 20 \\text{ cm} \\times 12 \\text{ cm",
    "\\begin{rarray}{r} 3.75 \\\\ - 2.40 \\end{rarray}",
    "6.\\text{___}",
    "\\begin{array}{r@{.}l} 3 & 14 \\end{array}", // a decimal point as the separator: content, kept, so not repaired
  ]) {
    const settled = api.settleBoardMath(latex, "p.latex");
    assert.deepEqual(settled.content, { text: latex }, latex);
    assert.equal(settled.adjustment.reason, "math_as_text", latex);
  }
  // \hspace is spacing only with a length (a number and a unit); anything else in it is content: kept, so plain text.
  for (const latex of ["\\begin{array}{r@{\\hspace{1em+2}}l} 1 & 2 \\end{array}", "\\begin{array}{r@{\\hspace{abc}}l} 1 & 2 \\end{array}"]) {
    assert.equal(api.withoutSpacingSeparators(latex), latex, latex);
    const settled = api.settleBoardMath(latex, "p.latex");
    assert.deepEqual(settled.content, { text: latex }, latex);
    assert.equal(settled.adjustment.reason, "math_as_text", latex);
  }
  assert.equal(api.withoutSpacingSeparators("\\begin{array}{r@{\\hspace{-0.5pt}}c@{\\hspace*{ 2 mu }}l} \\end{array}"), "\\begin{array}{rcl} \\end{array}");
  // The board's own wrapper is not part of the text shown.
  assert.deepEqual(api.settleBoardMath("$A = \\frac{1}{2$", "p").content, { text: "A = \\frac{1}{2" });
});

test("inline math in board text: unchanged when it typesets; else each formula repaired or written as its text", () => {
  assert.deepEqual(api.settleInlineMath("Area is $A = l w$ and $36 \\times 25$.", "p"), { value: "Area is $A = l w$ and $36 \\times 25$.", adjustments: [] });
  assert.deepEqual(api.settleInlineMath("It costs $5 and $3.", "p").adjustments, []);
  const broken = api.settleInlineMath("So $A = \\frac{A_0}{\\sin\\theta$ and $x^2$.", "p.text");
  assert.equal(broken.value, "So A = \\frac{A_0}{\\sin\\theta and $x^2$.");
  assert.deepEqual(broken.adjustments.map((each) => each.reason), ["math_as_text"]);
  const spec = api.settleInlineMath("Line up: $\\begin{array}{r@{\\quad}l} 1 & 2 \\end{array}$", "p.text");
  assert.equal(spec.value, "Line up: $\\begin{array}{rl} 1 & 2 \\end{array}$");
  assert.deepEqual(spec.adjustments.map((each) => each.reason), ["math_repaired"]);
  // Only the formula that fails changes: its neighbours keep their own delimiters, adjacent ones included (owner review
  // 2026-12-17: they were rewritten as $…$ and ran together as $x+1$$x-1$).
  const adjacent = api.settleInlineMath("\\(x+1\\)\\(x-1\\) and $\\frac{1$", "p.text");
  assert.equal(adjacent.value, "\\(x+1\\)\\(x-1\\) and \\frac{1");
  assert.deepEqual(adjacent.adjustments.map((each) => each.reason), ["math_as_text"]);
  const repairedInDelimiters = api.settleInlineMath("\\(a\\) then $$\\begin{array}{r@{\\quad}l} 1 & 2 \\end{array}$$", "p.text");
  assert.equal(repairedInDelimiters.value, "\\(a\\) then $$\\begin{array}{rl} 1 & 2 \\end{array}$$");
  // Settled once is settled: the result settles to itself (no text run together into a new formula).
  for (const once of [adjacent.value, repairedInDelimiters.value, broken.value, spec.value]) assert.deepEqual(api.settleInlineMath(once, "p"), { value: once, adjustments: [] }, once);
});

test("through the compiler: the math card and a note are settled, and each change is a view adjustment of its section (1-based)", () => {
  const plan = sp.samplePlan("figure");
  const section = plan.sections[0];
  plan.sections[0] = {
    ...section,
    reusable_items: [...section.reusable_items, { kind: "board_item", board_kind: "math" }, { kind: "board_item", board_kind: "note" }],
    moments: [...section.moments, {
      narration: "The formulas.", delivery: "neutral",
      actions: [
        { action: "create", kind: "math", role: "derivation", content: { latex: "A = \\frac{A_0}{\\sin(\\theta)" }, placement: { relation: "new_region" }, reusable_item: 2 },
        { action: "create", kind: "note", role: "explanation", content: { title: "Columns", items: ["$\\begin{array}{r@{\\quad}l} 1 & 2 \\end{array}$", "plain"] }, placement: { relation: "new_region" }, reusable_item: 3 },
      ],
    }],
  };
  const compiled = api.compileLessonPlan(plan);
  const writes = compiled.lesson.steps.flatMap((step) => step.beats.flatMap((beat) => beat.actions)).filter((action) => action.do === "write");
  assert.deepEqual(writes.find((action) => action.kind === "math").content, { text: "A = \\frac{A_0}{\\sin(\\theta)" });
  assert.deepEqual(writes.find((action) => action.kind === "note").content.items, ["$\\begin{array}{rl} 1 & 2 \\end{array}$", "plain"]);
  assert.deepEqual(compiled.view_adjustments.map(({ section: at, reason }) => [at, reason]), [[1, "math_as_text"], [1, "math_repaired"]]);
});
