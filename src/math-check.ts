/**
 * A lesson's board formulas checked as the board will show them (OLL decision 0045 §1, owner 2026-12-17: A2 (b1)
 * restricted + (b2)). The cut into lines, the inline `$…$` rule and the parse are OLL's own (`mathSource`,
 * `mathDisplayLines`, `inlineMathSpans`, `mathRenders`), so what Coach checks is exactly what the learner would see.
 *
 * A formula KaTeX cannot parse is settled, never asked for again and never dropped:
 * 1. an `array`'s column separators that only space the columns (`@{\quad}`, `@{}`), which KaTeX does not support, are
 *    taken out, kept only when the formula then parses (11 of the 15 failing formulas in 1,971 recorded ones);
 * 2. anything else (an unclosed brace: a guessed brace could change what the formula says) is written as plain text.
 * Each is recorded as a view adjustment. OLL's board shows any formula it cannot parse as plain text too, for lessons
 * written before.
 */
import { inlineMathSpans } from "octos-lesson-language";
import { mathDisplayLines, mathRenders, mathSource } from "octos-lesson-language/web-runtime/math-text";

export interface MathAdjustment { reason: "math_repaired" | "math_as_text"; detail: string }

/** A TeX length: a signed number and one of KaTeX's units (1em, -0.5pt, 2 mu), nothing else (owner review 2026-12-17). */
const LENGTH = String.raw`\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)\s*(?:pt|mm|cm|in|bp|pc|dd|cc|nd|nc|sp|px|ex|em|mu)\s*`;
/** A column separator's content that only spaces the columns: nothing, spaces, `~`, the spacing commands, `\hspace{length}`. */
const SPACING_ONLY = new RegExp(String.raw`^(?:\s|~|\\(?:quad|qquad|enspace|thinspace|medspace|thickspace|negthinspace|negmedspace|negthickspace|[,;:! ])|\\hspace\*?\{${LENGTH}\})*$`, "u");

/** The index just past the brace group that opens at `open` (source[open] is "{"), or -1 when it never closes. */
function groupEnd(source: string, open: number): number {
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    const char = source[index];
    if (char === "\\") { index += 1; continue; }
    if (char === "{") depth += 1;
    else if (char === "}" && --depth === 0) return index + 1;
  }
  return -1;
}

/** The source with every `array` column spec's spacing-only `@{…}` separators taken out; other separators are kept. */
export function withoutSpacingSeparators(source: string): string {
  const opening = "\\begin{array}";
  let out = "", cursor = 0;
  for (let at = source.indexOf(opening); at >= 0; at = source.indexOf(opening, cursor)) {
    const specOpen = at + opening.length;
    const specEnd = source[specOpen] === "{" ? groupEnd(source, specOpen) : -1;
    if (specEnd < 0) break;
    const spec = source.slice(specOpen + 1, specEnd - 1);
    let kept = "";
    for (let index = 0; index < spec.length; index += 1) {
      if (spec[index] === "@" && spec[index + 1] === "{") {
        const end = groupEnd(spec, index + 1);
        if (end > 0) {
          const separator = spec.slice(index, end);
          if (!SPACING_ONLY.test(spec.slice(index + 2, end - 1))) kept += separator;
          index = end - 1;
          continue;
        }
      }
      kept += spec[index];
    }
    out += `${source.slice(cursor, specOpen)}{${kept}}`;
    cursor = specEnd;
  }
  return out + source.slice(cursor);
}

/** Whether the board typesets a math card's source: every line it is cut into, in display mode. */
const displays = (latex: string) => mathDisplayLines(mathSource({ latex })).every((line) => mathRenders(line, true));

/**
 * A math card's content as the board will show it: as written when it typesets; with spacing-only column separators
 * taken out when that alone makes it typeset; else its source as plain text (`{ text }`, which the board shows as
 * readable text in the math card).
 */
export function settleBoardMath(latex: string, path: string): { content: { latex: string } | { text: string }; adjustment?: MathAdjustment } {
  if (displays(latex)) return { content: { latex } };
  const repaired = withoutSpacingSeparators(latex);
  if (repaired !== latex && displays(repaired)) {
    return { content: { latex: repaired }, adjustment: { reason: "math_repaired", detail: `${path}: an array's spacing-only column separators (@{…}), which KaTeX does not support, were taken out` } };
  }
  return { content: { text: mathSource({ latex }) }, adjustment: { reason: "math_as_text", detail: `${path}: KaTeX cannot parse the formula; written as plain text` } };
}

/**
 * Text with inline math (`$…$`, `$$…$$`, `\(…\)`) as the board will show it: unchanged when every formula in it
 * typesets; else only each formula that does not is changed (repaired as a math card's is, in its own delimiters, or
 * written as its plain text). The text and every other formula stay exactly as written, delimiters included.
 */
export function settleInlineMath(value: string, path: string): { value: string; adjustments: MathAdjustment[] } {
  if (!value.includes("$") && !value.includes("\\(")) return { value, adjustments: [] };
  const spans = inlineMathSpans(value);
  if (spans.every((span) => span.kind === "text" || mathRenders(span.value, false))) return { value, adjustments: [] };
  const adjustments: MathAdjustment[] = [];
  const rebuilt = spans.map((span) => {
    const raw = value.slice(span.start, span.end);
    if (span.kind === "text" || mathRenders(span.value, false)) return raw;
    const repaired = withoutSpacingSeparators(span.value);
    if (repaired !== span.value && mathRenders(repaired, false)) {
      adjustments.push({ reason: "math_repaired", detail: `${path}: an array's spacing-only column separators (@{…}), which KaTeX does not support, were taken out` });
      return raw.replace(span.value, () => repaired);
    }
    adjustments.push({ reason: "math_as_text", detail: `${path}: KaTeX cannot parse the inline formula; written as plain text` });
    return span.value;
  }).join("");
  return { value: rebuilt, adjustments };
}
