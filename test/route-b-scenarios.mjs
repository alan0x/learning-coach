// The route B trial's free table (OLL decision 0032, Phase 1 step 5): request and reply combinations, each run through
// the real generation path from stubbed replies with the trial on. No model call.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const d = (value) => {
  const text = String(value);
  const places = text.includes(".") ? text.split(".")[1].length : 0;
  return { mantissa: Math.round(value * 10 ** places), scale: places };
};

export const BAR = "shared/bar_chart@1";
export const SOLUTION = "math/number_line_solution@1";

const fruit = () => [{ label: "Apple", value: d(3) }, { label: "Pear", value: d(5) }, { label: "Plum", value: d(2) }];
export const barArgs = (extra = {}) => ({ rows: fruit(), value_label: "Votes", ...extra });
export const solutionArgs = (extra = {}) => ({ relation: "a<x<b", a: d(1), b: d(5), ...extra });

/** An outline for the named components, one course visual each, in the sections given. */
export function outline(visuals, sections = 2) {
  return {
    title: "Route B", goals: ["See the picture change"],
    request_coverage: [{ treatment: "teach", sections: Array.from({ length: sections }, (_unused, index) => index + 1) }],
    course_visuals: visuals.map(({ feature, create = 1, relation = "primary", related }) => ({
      required_features: [feature], use_sections: Array.from({ length: sections - create + 1 }, (_unused, index) => create + index),
      first_drawn_section: create, relation,
      ...(related ? { related_visual: related } : {}),
    })),
    sections: Array.from({ length: sections }, (_unused, index) => ({ purpose: `Section ${index + 1}` })),
    close: { summary: "Done." },
  };
}

export const moment = (narration, extra = {}) => ({ narration, delivery: "neutral", ...extra });
export const create = (position, parameters) => ({ course_visual: position, content: { parameters } });
/** A first-section create when two or more components are offered: its parameters under its component's name (decision A). */
export const keyed = (position, feature, parameters) => ({ course_visual: position, content: { [feature]: parameters } });
/**
 * The words a section wrote, as a chart-first words reply writes them (owner, 2026-12-07): each moment's narration,
 * delivery, focuses, points, formulas and notes, in a list (no card actions); section 1 written in the first request's
 * shape (`first`) has its reusable formulas and notes under reusable_board_creates, a later section keeps its own board
 * items and practice. For a row whose subject is not the words, the runner answers a words request with the words its
 * section's stubbed reply wrote.
 */
export function echo(section, first = true) {
  const board = { ...(section.reusable_board_creates ?? {}) };
  const moments = section.moments.map((written, index) => {
    const { visual_creates: _drawn, sets: _sets, ...out } = written;
    if (!first) return out;
    for (const key of ["math_creates", "note_creates"]) {
      const own = (written[key] ?? []).filter((entry) => entry.reusable_item === undefined);
      if (own.length) out[key] = own; else delete out[key];
      for (const { reusable_item: item, ...entry } of (written[key] ?? []).filter((each) => each.reusable_item !== undefined)) board[`item_${item}`] = { moment: index + 1, ...entry };
    }
    return out;
  });
  const { moments: _moments, course_visual_creates: _creates, reusable_board_creates: _board, ...rest } = section;
  return { ...(first ? {} : rest), moments, ...(Object.keys(board).length ? { reusable_board_creates: board } : {}) };
}
/** A section's card actions only, as a chart-first actions reply writes them. */
export function actionsOf(section, first = true) {
  const moments = section.moments.map((written) => Object.fromEntries(Object.entries(written).filter(([key]) => (first ? ["visual_creates", "sets"] : ["sets"]).includes(key))));
  return { moments, ...(!first && section.course_visual_creates ? { course_visual_creates: section.course_visual_creates } : {}) };
}
export const set = (position, parameter, value) => ({
  course_visual: position, parameter,
  ...(typeof value === "boolean" ? { on: value } : typeof value === "string" ? { choice: value } : { number: d(value) }),
});

/** Runs scenarios in one process with the trial on; returns each one's outcome by name. */
export function runScenarios(scenarios, env = { LEARNING_COACH_ROUTE_B: "1" }) {
  const runner = fileURLToPath(new URL("./route-b-runner.mjs", import.meta.url));
  return JSON.parse(execFileSync(process.execPath, [runner, JSON.stringify(scenarios)], {
    env: { ...process.env, ...env },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  }));
}
