/**
 * Living Math lite (OLL decision 0046): line handles, and the marks, links and continued lines a plan states, compiled
 * into the lesson in the order it plays.
 *
 * Every math line the lesson writes gets a handle in write order (section, moment, then the moment's creates): "A",
 * "B", ... up to "P". A section request lists the earlier sections' lines with their handles and the next free one; the
 * section's own lines take the following letters as written. "last" is the latest math line played before the mark.
 *
 * The program settles what the model states: a mark or link whose line is unknown, not written yet when it plays, or
 * does not contain the text (or its nth match) is left out and recorded, never refused or asked again. A label longer
 * than 12 characters is left out and recorded; the mark or link stays. A continued line with no math line before it
 * is written without `continues`, recorded.
 */
import { chunkLatex, resolveLatexTarget } from "octos-lesson-language/core/latex-chunks";
import type { AuthoringAction, AuthoringLesson } from "octos-lesson-language";
import type { LessonPlan, LessonPlanMathTarget } from "./lesson-plan.js";

export const MATH_LINE_HANDLES = "ABCDEFGHIJKLMNOP".split("");
export const MATH_LABEL_MAX = 12;
const PHASES = ["before_speech", "during_speech", "after_speech"] as const;

type PlanSections = ReadonlyArray<Pick<LessonPlan["sections"][number], "moments">>;

/** The handle of every math line the sections write, in write order, with its authoring alias and its LaTeX. */
export function mathLineHandles(sections: PlanSections): Array<{ handle: string; section: number; moment: number; alias: string; latex: string }> {
  const lines: Array<{ handle: string; section: number; moment: number; alias: string; latex: string }> = [];
  const pad = (value: number) => String(value).padStart(2, "0");
  sections.forEach((section, sectionOffset) => section.moments.forEach((moment, momentOffset) => {
    let item = 0;
    for (const action of moment.actions) {
      if (action.action !== "create") continue;
      item += 1;
      if (action.kind !== "math" || lines.length >= MATH_LINE_HANDLES.length) continue;
      lines.push({
        handle: MATH_LINE_HANDLES[lines.length]!,
        section: sectionOffset + 1,
        moment: momentOffset + 1,
        alias: `section-${pad(sectionOffset + 1)}-moment-${pad(momentOffset + 1)}-item-${pad(item)}`,
        latex: String((action.content as { latex?: unknown }).latex ?? ""),
      });
    }
  }));
  return lines;
}

type Adjust = (adjustment: { section: number; reason: string; detail: string }) => void;
type Key = readonly [number, number, number];
const before = (a: Key, b: Key) => (a[0] !== b[0] ? a[0] < b[0] : a[1] !== b[1] ? a[1] < b[1] : a[2] < b[2]);

/**
 * Writes the plan's continued lines, marks and links into the compiled steps (one beat per plan moment), in the order
 * the lesson plays: beat, then before, during and after the speech, then place in the beat. A mark or link plays during
 * its moment's speech, or after it when a line it names is written after the speech in the same moment, and comes after
 * the moment's other actions; so every line written in its moment or earlier is on the board when it plays.
 */
export function compileMathAnnotations(plan: Pick<LessonPlan, "sections">, steps: AuthoringLesson["steps"], adjust: Adjust): void {
  const handles = new Map(mathLineHandles(plan.sections).map((line) => [line.handle, line.alias]));
  // Every math write and whole revise with where it plays; beats are numbered over the lesson.
  const writes: Array<{ alias: string; key: Key; latex?: string; action: Record<string, unknown> }> = [];
  const beats: Array<{ step: number; beat: number; sequence: number }> = [];
  let sequence = 0;
  steps.forEach((step, stepOffset) => step.beats.forEach((beat, beatOffset) => {
    beats.push({ step: stepOffset, beat: beatOffset, sequence });
    beat.actions.forEach((raw, index) => {
      const action = raw as unknown as Record<string, unknown>;
      const key = [sequence, PHASES.indexOf((action.when as typeof PHASES[number] | undefined) ?? "during_speech"), index] as const;
      if (action.do === "write" && action.kind === "math" && typeof action.as === "string") {
        writes.push({ alias: action.as, key, latex: (action.content as { latex?: string } | undefined)?.latex, action });
      } else if (action.do === "revise" && typeof action.target === "string" && !action.target.includes("#")) {
        const written = writes.find((write) => write.alias === action.target);
        if (written) writes.push({ alias: written.alias, key, latex: (action.content as { latex?: string } | undefined)?.latex, action });
      }
    });
    sequence += 1;
  }));
  const isLine = (write: { action: Record<string, unknown> }) => write.action.do === "write";
  // The line as shown just before `at`: its latest write or revise played before.
  const shownBefore = (alias: string, at: Key) => writes.filter((write) => write.alias === alias && before(write.key, at)).at(-1);

  plan.sections.forEach((section, sectionOffset) => section.moments.forEach((moment, momentOffset) => {
    const sectionNumber = sectionOffset + 1;
    const place = `section ${sectionNumber}, moment ${momentOffset + 1}`;
    const beat = steps[sectionOffset]?.beats[momentOffset];
    const sequenceHere = beats.find((entry) => entry.step === sectionOffset && entry.beat === momentOffset)?.sequence;
    if (!beat || sequenceHere === undefined) return;

    // Continued lines: `continues` names the latest math line played before this one.
    let item = 0;
    for (const action of moment.actions) {
      if (action.action !== "create") continue;
      item += 1;
      if (action.kind !== "math" || action.continues !== true) continue;
      const alias = `section-${String(sectionNumber).padStart(2, "0")}-moment-${String(momentOffset + 1).padStart(2, "0")}-item-${String(item).padStart(2, "0")}`;
      const self = writes.find((write) => write.alias === alias && isLine(write));
      if (!self) {
        // Written as text (A2: no formula the board can typeset): there is no formula to highlight.
        adjust({ section: sectionNumber, reason: "continues_left_out", detail: `${place}: ${alias} is written as text, not a formula; written without the highlight` });
        continue;
      }
      const previous = writes.filter((write) => isLine(write) && write.alias !== alias && before(write.key, self.key)).at(-1);
      // OLL names cards in the order its beat lists them: a line played just before this one but listed after it in
      // the same beat (written during the speech, this one after it) cannot be named, so the highlight is left out.
      if (previous && previous.key[0] === self.key[0] && previous.key[2] > self.key[2]) {
        adjust({ section: sectionNumber, reason: "continues_left_out", detail: `${place}: ${alias} plays just after ${previous.alias}, which its moment lists after it; written without the highlight` });
      } else if (previous) self.action.continues = previous.alias;
      else adjust({ section: sectionNumber, reason: "continues_left_out", detail: `${place}: ${alias} continues no math line played before it; written without the highlight` });
    }

    const marks = moment.math_marks ?? [], links = moment.math_links ?? [];
    if (!marks.length && !links.length) return;
    const end: Key = [sequenceHere, PHASES.length, Number.MAX_SAFE_INTEGER];
    /** A target resolved to its line, or the reason it is left out. */
    const resolve = (target: LessonPlanMathTarget): { alias: string; text: string; nth: number; key: Key } | { reason: string; why: string } => {
      const line = String(target.line);
      const alias = line === "last"
        ? writes.filter((write) => isLine(write) && before(write.key, end)).at(-1)?.alias
        : handles.get(line);
      if (!alias || !writes.some((write) => write.alias === alias && isLine(write))) {
        return line === "last" ? { reason: "mark_line_unknown", why: "no math line is written before it" }
          : alias ? { reason: "mark_line_unknown", why: `line ${line} is written as text (no formula the board can typeset)` }
          : { reason: "mark_line_unknown", why: `no math line has handle ${JSON.stringify(line)}` };
      }
      const written = writes.find((write) => write.alias === alias && isLine(write))!;
      if (!before(written.key, end)) return { reason: "mark_line_not_yet_written", why: `line ${line} is written later in the lesson` };
      const shown = shownBefore(alias, end);
      const chunks = shown?.latex === undefined ? undefined : chunkLatex(shown.latex);
      if (!chunks?.ok) return { reason: "mark_text_not_found", why: `line ${line} is not a formula the board can point into` };
      const nth = target.nth ?? 1;
      if (!resolveLatexTarget(chunks.chunks, target.text, nth)) {
        return resolveLatexTarget(chunks.chunks, target.text, 1)
          ? { reason: "mark_nth_beyond", why: `line ${line} has fewer than ${nth} of ${JSON.stringify(target.text)}` }
          : { reason: "mark_text_not_found", why: `line ${line} has no ${JSON.stringify(target.text)}` };
      }
      return { alias, text: target.text, nth, key: written.key };
    };
    const label = (value: unknown, what: string): { label?: string } => {
      if (typeof value !== "string" || !value.trim()) return {};
      if ([...value].length > MATH_LABEL_MAX) {
        adjust({ section: sectionNumber, reason: "mark_label_left_out", detail: `${place}: ${what}'s label ${JSON.stringify(value)} is longer than ${MATH_LABEL_MAX} characters; drawn without it` });
        return {};
      }
      return { label: value };
    };
    // During the speech, or after it when a line it names is written after the speech in this moment.
    const when = (keys: Key[]): AuthoringAction["when"] => (keys.some((key) => key[0] === sequenceHere && key[1] === 2) ? "after_speech" : "during_speech");
    const target = (end: { alias: string; text: string; nth: number }) => ({ node: end.alias, text: end.text, ...(end.nth > 1 ? { nth: end.nth } : {}) });
    marks.forEach((mark, index) => {
      const what = `math_marks[${index}]`;
      const resolved = resolve(mark);
      if ("reason" in resolved) {
        adjust({ section: sectionNumber, reason: resolved.reason, detail: `${place}: ${what} (${JSON.stringify(mark.text)} on ${mark.line}) left out: ${resolved.why}` });
        return;
      }
      beat.actions.push({ do: "mark", target: target(resolved), style: mark.style, ...label(mark.label, what), when: when([resolved.key]) } as unknown as AuthoringAction);
    });
    links.forEach((link, index) => {
      const what = `math_links[${index}]`;
      const from = resolve(link.from), to = resolve(link.to);
      const failed = [["from", from], ["to", to]].find(([, end]) => "reason" in (end as object)) as [string, { reason: string; why: string }] | undefined;
      if (failed || "reason" in from || "reason" in to) {
        const [side, end] = failed!;
        adjust({ section: sectionNumber, reason: end.reason, detail: `${place}: ${what} left out: its ${side} end: ${end.why}` });
        return;
      }
      beat.actions.push({ do: "link", from: target(from), to: target(to), ...label(link.label, what), when: when([from.key, to.key]) } as unknown as AuthoringAction);
    });
  }));
}

type Removal = { reason: string; detail: string };
const MARK_STYLES = ["loop", "underline", "box"];
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

/**
 * A model's marks, links and `continues` as the lesson can use them (OLL 0046), read at lowering: an entry the board
 * cannot draw (no line or text, a style outside loop, underline and box, an nth outside 1 to 9) is left out, a blank
 * or non-string label is dropped with its mark kept, a field the entry does not have is not read, and a `continues`
 * that is not true or false (or is on a card other than a formula) is not read; each recorded, never refused.
 */
export function settleModelMathAnnotations(
  moment: Record<string, unknown>,
  actions: Array<Record<string, unknown>>,
  path: string,
  record: (removal: Removal) => void,
): { math_marks?: unknown[]; math_links?: unknown[] } {
  for (const action of actions) {
    if (action.continues === undefined || (action.kind === "math" && typeof action.continues === "boolean")) continue;
    record({ reason: "continues_left_out", detail: `${path}: continues ${JSON.stringify(action.continues)} on a ${String(action.kind)} card is not true or false on a formula; written without the highlight` });
    delete action.continues;
  }
  const target = (value: unknown, at: string): Record<string, unknown> | undefined => {
    if (!isObject(value)) return void record({ reason: "mark_malformed", detail: `${at}: expected {line, text, nth?}; left out` });
    const { line, text, nth } = value;
    if (typeof line !== "string" || !line.trim()) return void record({ reason: "mark_malformed", detail: `${at}.line: expected a line's handle; left out` });
    if (typeof text !== "string" || !text.trim() || [...text].length > 240) return void record({ reason: "mark_malformed", detail: `${at}.text: expected the run's LaTeX, 1 to 240 characters; left out` });
    if (nth !== undefined && !(Number.isInteger(nth) && Number(nth) >= 1 && Number(nth) <= 9)) return void record({ reason: "mark_malformed", detail: `${at}.nth: ${JSON.stringify(nth)} is no whole number from 1 to 9; left out` });
    const ignored = Object.keys(value).filter((key) => !["line", "text", "nth"].includes(key));
    if (ignored.length) record({ reason: "mark_field_ignored", detail: `${at}: ${ignored.join(", ")} not read` });
    return { line: line.trim(), text, ...(nth === undefined ? {} : { nth }) };
  };
  const label = (entry: Record<string, unknown>, at: string) => {
    if (entry.label === undefined) return {};
    if (typeof entry.label === "string" && entry.label.trim()) return { label: entry.label };
    record({ reason: "mark_label_left_out", detail: `${at}.label: ${JSON.stringify(entry.label)} is no words; drawn without it` });
    return {};
  };
  const read = (key: "math_marks" | "math_links", each: (entry: Record<string, unknown>, at: string) => Record<string, unknown> | undefined) => {
    const value = moment[key];
    if (value === undefined) return undefined;
    if (!Array.isArray(value)) return void record({ reason: "mark_malformed", detail: `${path}.${key}: expected a list; left out` });
    const kept = value.flatMap((entry, index) => {
      const at = `${path}.${key}[${index}]`;
      if (!isObject(entry)) return void record({ reason: "mark_malformed", detail: `${at}: expected an object; left out` }) ?? [];
      const settled = each(entry, at);
      return settled ? [settled] : [];
    });
    return kept.length ? kept : undefined;
  };
  const marks = read("math_marks", (entry, at) => {
    if (!MARK_STYLES.includes(String(entry.style))) return void record({ reason: "mark_malformed", detail: `${at}.style: ${JSON.stringify(entry.style)} is not loop, underline or box; left out` });
    const settled = target({ line: entry.line, text: entry.text, ...(entry.nth === undefined ? {} : { nth: entry.nth }) }, at);
    const ignored = Object.keys(entry).filter((key) => !["line", "text", "nth", "style", "label"].includes(key));
    if (settled && ignored.length) record({ reason: "mark_field_ignored", detail: `${at}: ${ignored.join(", ")} not read` });
    return settled && { ...settled, style: entry.style, ...label(entry, at) };
  });
  const links = read("math_links", (entry, at) => {
    const from = target(entry.from, `${at}.from`);
    const to = from && target(entry.to, `${at}.to`);
    const ignored = Object.keys(entry).filter((key) => !["from", "to", "label"].includes(key));
    if (to && ignored.length) record({ reason: "mark_field_ignored", detail: `${at}: ${ignored.join(", ")} not read` });
    return from && to ? { from, to, ...label(entry, at) } : undefined;
  });
  return { ...(marks ? { math_marks: marks } : {}), ...(links ? { math_links: links } : {}) };
}
