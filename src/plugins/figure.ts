// The figure (OLL decision 0030; Learn docs/INSTRUMENT_PLAN.md phase 1, scope note docs/instrument-plan/figure-scope.md):
// points, segments, rays, lines, polygons, circles, arcs and angle marks from typed values, on a numbered plane, a plain
// grid or a plain page. The model writes the figure in `parameters.figure`; OLL's figure builder draws it. Every length
// and angle shown is computed by the player, never written by the model (scope note, decision 2). Since amendment 1
// (owner, 2026-12-01) a later moment adds parts to it (`figureAdder`): the figure is revised with every part and its
// bindings.
//
// The model writes each value as text: a number ("3", "-1.5") or a short formula in the lesson numbers ("n1", "180-n1").
// The program reads which lesson numbers a figure uses from those formulas (`numbers_in_parameters`) and hands the
// builder the formulas as the model wrote them, so the builder's 32-character limit is the model's own text. The lesson's
// variables (number_01) replace n1 in what the builder wrote (review of #226: renamed first, "360-n1-n2-n3" was refused).
import { buildFigure, FIGURE_LIMITS, type FigureArc, type FigureInput, type FigureMove, type FigurePoint, type FigureValue } from "octos-lesson-language/plugin-math";
import type { AuthoringAction } from "octos-lesson-language";
import type { LessonPlan, LessonPlanVisualContent } from "../lesson-plan.js";
import { fail, variableAlias } from "../recipe-kit.js";

import { FIGURE_FRAMES, FIGURE_MOVES, FIGURE_NUMBER_MEANINGS } from "./figure-words.js";

/** A lesson number as the model writes it in a figure: n1, n2, ... */
const NUMBER_NAME = /\bn(\d{1,2})\b/gu;
const NUMERAL = /^\s*[-+]?(?:\d+(?:\.\d*)?|\.\d+)\s*$/u;

type Json = unknown;
type FigureRecord = Record<string, Json>;

/** A field the model wrote: an empty text or null is a field left out (review of #226). */
const present = (value: Json): boolean => value !== undefined && value !== null && value !== "";

/** A number written as a number or as its numeral ("2", "-1.5"); undefined for anything else. */
function numeral(value: Json): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  return typeof value === "string" && NUMERAL.test(value) ? Number(value) : undefined;
}

const isRecord = (value: Json): value is FigureRecord => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: Json): FigureRecord[] => (Array.isArray(value) ? value.filter(isRecord) : []);

/** Every text the figure reads as a value (a number or a formula), with whether it is an angle in degrees. */
function figureValues(figure: FigureRecord): Array<{ value: Json; angle: boolean }> {
  const values: Array<{ value: Json; angle: boolean }> = [];
  for (const point of list(figure.points)) {
    values.push({ value: point.x, angle: false }, { value: point.y, angle: false });
    values.push({ value: point.distance, angle: false }, { value: point.angle, angle: true });
    const by = Array.isArray(point.by) ? point.by : [];
    if (point.move === "slide") values.push({ value: by[0], angle: false }, { value: by[1], angle: false });
    if (point.move === "turn") values.push({ value: by[0], angle: true });
    if (point.move === "scale") values.push({ value: by[0], angle: false });
    // Radii mean something only for a crossing of circles (review of #228: a leftover one on lines declared a dead slider).
    if (point.crossing === "circles") for (const radius of Array.isArray(point.radii) ? point.radii : []) values.push({ value: radius, angle: false });
    // A line through one point in a direction (after paid run 4): the direction means something only there.
    if (wayOf(point) === "from" && point.on === "line" && Array.isArray(point.of) && point.of.length === 1) values.push({ value: point.line_angle, angle: true });
  }
  for (const circle of list(figure.circles)) values.push({ value: circle.radius, angle: false });
  for (const arc of list(figure.arcs)) values.push({ value: arc.radius, angle: false }, { value: arc.from, angle: true }, { value: arc.to, angle: true });
  return values.filter((entry) => entry.value !== undefined && entry.value !== null);
}

/** Every part's `appears` (a lesson number the part waits for). */
function figureAppears(figure: FigureRecord): FigureRecord[] {
  return ["points", "segments", "polygons", "circles", "arcs", "angles"].flatMap((field) => list(figure[field]))
    .flatMap((part) => (isRecord(part.appears) ? [part.appears] : []));
}

function referencedNumbers(text: string): number[] {
  return [...text.matchAll(NUMBER_NAME)].map((match) => Number(match[1]));
}

/** The lesson numbers a figure reads, in order: from its formulas and from what its parts wait for. */
export function figureNumbers(parameters: Record<string, unknown> | undefined): number[] {
  const figure = parameters?.figure;
  if (!isRecord(figure)) return [];
  const found = new Set<number>();
  for (const { value } of figureValues(figure)) if (typeof value === "string") for (const number of referencedNumbers(value)) found.add(number);
  for (const appears of figureAppears(figure)) if (typeof appears.number === "string") for (const number of referencedNumbers(appears.number)) found.add(number);
  return [...found].filter((number) => number >= 1).sort((a, b) => a - b);
}

/** The field each meaning fills, on a point given the way it names (amendment 3, step A). */
const MEANING_FIELDS: Record<Exclude<(typeof FIGURE_NUMBER_MEANINGS)[number], "step">, { way: string; field: "x" | "y" | "distance" | "angle" | "by"; index?: number }> = {
  x: { way: "x and y", field: "x" }, y: { way: "x and y", field: "y" },
  distance: { way: "from", field: "distance" }, direction: { way: "from", field: "angle" }, angle: { way: "from", field: "angle" },
  slide_x: { way: "slide", field: "by", index: 0 }, slide_y: { way: "slide", field: "by", index: 1 },
  turn: { way: "turn", field: "by", index: 0 }, scale: { way: "scale", field: "by", index: 0 },
};

/** How a point is given: "x and y", "from", its move ("slide", "turn", "reflect", "scale") or "crossing". */
function wayOf(point: FigureRecord): string {
  if (present(point.crossing)) return "crossing";
  if (present(point.image_of)) return typeof point.move === "string" ? point.move : "image_of";
  if (present(point.from)) return "from";
  return "x and y";
}

/** What Coach did with one entry of a figure's `lesson_numbers`. */
export interface FigureWiring {
  number?: number;
  /**
   * - rescued: the field held a number or nothing, now the lesson number (the slider run 3 lost);
   * - already: it held the number's name;
   * - overridden: it held another formula, and the declaration wins;
   * - step: a construction step, which parts name in `appears`;
   * - skipped: the entry fits no field, and the number is recorded as unused if nothing else uses it.
   */
  outcome: "rescued" | "already" | "overridden" | "step" | "skipped";
  detail: string;
}

/**
 * Amendment 3, step A (owner, 2026-12-02): the figure says what each of its lesson numbers is (`lesson_numbers`: a
 * point's x or y, its distance or direction from the point it is given from, a move's amount, or a construction step),
 * and Coach writes the number's name into that field. The model states the meaning; the program wires it, so a number
 * declared cannot lose its slider to a starting value written in its place (paid run 3: FIG-01 wrote 2, 5, 7, 1).
 * - The declaration wins over what the field says: a starting value ("2") or a formula in other numbers there is
 *   replaced. A formula that already uses the number ("180-n1") is the model's own relation, and stays (review of #233).
 * `leaveOut`: entries, by their index, read as if absent (the fallback below); the others keep their own index.
 * - An entry that fits no field is skipped and recorded; nothing is refused: the number names no lesson number, a point
 *   is missing or given another way, the field is declared twice (the first entry stands), an angle's number is not in
 *   degrees or states no unit (A3: the program writes a number into an angle only when its unit says degrees), or the
 *   figure would use more lesson numbers than it may.
 * Returns a new figure; the model's `lesson_numbers` stay in it as written.
 */
export function wireFigureNumbers(figure: Json, numbers: ReadonlyArray<{ unit?: string; label?: string } | undefined> = [], leaveOut: ReadonlySet<number> = new Set()): { figure: Json; wiring: FigureWiring[] } {
  if (!isRecord(figure) || !Array.isArray(figure.lesson_numbers)) return { figure, wiring: [] };
  const wired: FigureRecord = structuredClone(figure);
  const points = list(wired.points);
  const seen = new Set<string>();
  const wiring: FigureWiring[] = [];
  (Array.isArray(wired.lesson_numbers) ? wired.lesson_numbers : []).forEach((raw, index) => {
    if (leaveOut.has(index) || !isRecord(raw)) return;
    const entry = raw;
    const at = `lesson_numbers[${index}]`;
    const skip = (detail: string, number?: number) => wiring.push({ ...(number ? { number } : {}), outcome: "skipped", detail: `${at}: ${detail}` });
    const name = typeof entry.number === "string" ? entry.number.trim() : "";
    const match = /^n([1-9]\d?)$/u.exec(name);
    if (!match) return skip(`'${String(entry.number)}' is not a lesson number's name (n1, n2…)`);
    const number = Number(match[1]);
    const definition = numbers[number - 1];
    if (!definition) return skip(`${name} is not one of the lesson's numbers`, number);
    if (entry.is === "step") return wiring.push({ number, outcome: "step", detail: `${at}: ${name} is a construction step` });
    const meaning = typeof entry.is === "string" && entry.is in MEANING_FIELDS ? MEANING_FIELDS[entry.is as keyof typeof MEANING_FIELDS] : undefined;
    if (!meaning) return skip(`is '${String(entry.is)}' is not one of ${FIGURE_NUMBER_MEANINGS.join(", ")}`, number);
    const angular = entry.is === "direction" || entry.is === "angle" || entry.is === "turn";
    const unit = definition.unit?.trim().toLowerCase() ?? "";
    if (angular && unit && !isDegreeUnit(unit)) return skip(`${name} is an angle of the figure, in degrees; its unit is '${definition.unit}'`, number);
    if (angular && !unit && namesNoAngle(definition.label)) return skip(`${name} is an angle of the figure, in degrees; it is '${definition.label}', not an angle`, number);
    const names = Array.isArray(entry.points) ? entry.points.filter((each): each is string => typeof each === "string" && each.trim() !== "") : [];
    if (names.length === 0) return skip(`${name} names no point`, number);
    // The entry's fields are written together, and the limit is counted once they all are: one number replacing two
    // others across points fits where each write alone would not (Codex review of #233).
    const undo: Array<() => void> = [];
    const writes: Array<{ key?: string; record: FigureWiring }> = [];
    const pointSkip = (detail: string) => writes.push({ record: { number, outcome: "skipped", detail: `${at}: ${detail}` } });
    for (const pointName of names) {
      const point = points.find((candidate) => typeof candidate.name === "string" && candidate.name.trim() === pointName.trim());
      if (!point) { pointSkip(`no point is named '${pointName}'`); continue; }
      const way = wayOf(point);
      if (way !== meaning.way) { pointSkip(`${pointName} is given by ${way}, so it has no ${String(entry.is)}`); continue; }
      // A point that lies on a line or circle keeps one of its distance and angle; where it lies gives the other (step B).
      // A declaration fills the one it has, or either when it has neither.
      if (way === "from" && present(point.on)) {
        const other = meaning.field === "distance" ? "angle" : "distance";
        if (present(point[other]) && !present(point[meaning.field])) { pointSkip(`${pointName} lies on a ${String(point.on)} and keeps its ${other === "angle" ? "angle" : "distance"}; where it lies gives its ${String(entry.is)}`); continue; }
      }
      const key = `${pointName.trim()}.${meaning.field}.${meaning.index ?? ""}`;
      if (seen.has(key)) { pointSkip(`${pointName}'s ${String(entry.is)} is declared twice; the first entry stands`); continue; }
      const before = meaning.index === undefined ? point[meaning.field]
        : Array.isArray(point.by) ? point.by[meaning.index] : undefined;
      const written = typeof before === "string" ? before.trim() : before;
      // A formula that already uses the number stays: it is the model's relation (180-n1), not a starting value.
      if (typeof written === "string" && written !== name && referencedNumbers(written).includes(number)) {
        seen.add(key);
        writes.push({ record: { number, outcome: "already", detail: `${at}: ${pointName}'s ${String(entry.is)} keeps its formula ${JSON.stringify(written)}, which uses ${name}` } });
        continue;
      }
      if (writes.some((each) => each.key === key)) continue;
      // The program writes a number into an angle only when the number says it is an angle: its unit is degrees (A3,
      // owner 2026-12-18: Q3's "斜率 k", -2 to 2 with no unit, was written over P's angle 30 and given "°", so the slope
      // turned P around A). With no unit the field keeps what the model wrote, recorded; a field the model itself wrote
      // as the number's name is its own, and stays.
      if (angular && !unit && written !== name) {
        pointSkip(`${pointName}'s ${String(entry.is)} is an angle, in degrees; ${name} states no unit, so it is not written there, and ${pointName} keeps ${JSON.stringify(before ?? null)}`);
        continue;
      }
      const previousBy = point.by;
      const hadField = Object.hasOwn(point, meaning.field);
      if (meaning.index === undefined) point[meaning.field] = name;
      else {
        const by = Array.isArray(point.by) ? [...point.by] : [];
        by[meaning.index] = name;
        point.by = by;
      }
      undo.push(() => {
        if (meaning.index !== undefined) { if (previousBy === undefined) delete point.by; else point.by = previousBy; }
        else if (hadField) point[meaning.field] = before as Json; else delete point[meaning.field];
      });
      const outcome = written === name ? "already" : !present(written) || numeral(written) !== undefined ? "rescued" : "overridden";
      writes.push({ key, record: { number, outcome, detail: `${at}: ${pointName}'s ${String(entry.is)} is ${name}${outcome === "already" ? "" : `, was ${JSON.stringify(before ?? null)}`}` } });
    }
    // The limit counts the figure as written now, so a number these fields held and no longer do is not counted.
    if (undo.length && figureNumbers({ figure: wired }).length > FIGURE_LIMITS.numbers) {
      for (const restore of undo.reverse()) restore();
      wiring.push(...writes.filter(({ key }) => key === undefined).map(({ record }) => record));
      return skip(`a figure uses at most ${FIGURE_LIMITS.numbers} lesson numbers`, number);
    }
    for (const { key, record } of writes) { if (key !== undefined) seen.add(key); wiring.push(record); }
    return undefined;
  });
  return { figure: wired, wiring };
}

/**
 * The figure's parameters with its declared numbers wired (`wireFigureNumbers`), as the reply is read. A declaration that
 * stops the figure from building, where the model's own figure builds (a range the starting value never met, a formula
 * undefined at the number's end), is left out and recorded: a slider the program adds must never cost the lesson its
 * figure (amendment 3; never a refusal).
 */
export function wireFigureParameters(parameters: Record<string, unknown>, numbers: LessonPlan["numbers"]): { parameters: Record<string, unknown>; wiring: FigureWiring[] } {
  const figure = parameters.figure;
  const first = wireFigureNumbers(figure, numbers ?? []);
  if (!first.wiring.some(({ outcome }) => outcome === "rescued" || outcome === "overridden")) return { parameters: { ...parameters, figure: first.figure }, wiring: first.wiring };
  const plan = { numbers: numbers ?? [] } as unknown as LessonPlan;
  const fails = (candidate: Json): string | undefined => {
    try {
      buildModelFigure({ as: "figure_check", role: "figure", place: {}, title: undefined, figure: candidate, plan, path: "figure_check" });
      return undefined;
    } catch (error) {
      return (error as Error).message;
    }
  };
  if (fails(first.figure) === undefined || fails(figure) !== undefined) return { parameters: { ...parameters, figure: first.figure }, wiring: first.wiring };
  // The wired figure fails where the model's builds. Entries are left out by index, so every record names the entry as
  // the model wrote it (review of #233).
  const entries = Array.isArray((figure as FigureRecord).lesson_numbers) ? (figure as FigureRecord).lesson_numbers as Json[] : [];
  const numberOf = (entry: Json) => {
    const name = isRecord(entry) && typeof entry.number === "string" ? /^n([1-9]\d?)$/u.exec(entry.number.trim()) : null;
    return name ? { number: Number(name[1]) } : {};
  };
  // First, one entry left out: entries that hold only together (two points moved by one number along an arc) all stay
  // when a single other entry is the fault (Codex review of #233).
  const wiredFailure = fails(first.figure)!;
  for (const index of entries.keys()) {
    const kept = wireFigureNumbers(figure, numbers ?? [], new Set([index]));
    if (fails(kept.figure) !== undefined) continue;
    return { parameters: { ...parameters, figure: kept.figure }, wiring: [...kept.wiring, { ...numberOf(entries[index]!), outcome: "skipped", detail: `lesson_numbers[${index}]: left out, the figure does not build with it: ${wiredFailure}` }] };
  }
  // Otherwise keep the entries one at a time, in order, while it still builds.
  const leaveOut = new Set<number>();
  const dropped: FigureWiring[] = [];
  entries.forEach((entry, index) => {
    const later = new Set([...leaveOut, ...entries.keys()].filter((each) => leaveOut.has(each) || each > index));
    const failure = fails(wireFigureNumbers(figure, numbers ?? [], later).figure);
    if (failure === undefined) return;
    leaveOut.add(index);
    dropped.push({ ...numberOf(entry), outcome: "skipped", detail: `lesson_numbers[${index}]: left out, the figure does not build with it: ${failure}` });
  });
  const final = wireFigureNumbers(figure, numbers ?? [], leaveOut);
  return { parameters: { ...parameters, figure: final.figure }, wiring: [...final.wiring, ...dropped] };
}

/** The lesson numbers a figure declares in `lesson_numbers` (by name, n1…), whether or not they fit a field. */
export function figureDeclaredNumbers(parameters: Record<string, unknown> | undefined): number[] {
  const figure = parameters?.figure;
  if (!isRecord(figure)) return [];
  return [...new Set(list(figure.lesson_numbers).flatMap((entry) => {
    const match = typeof entry.number === "string" ? /^n([1-9]\d?)$/u.exec(entry.number.trim()) : null;
    return match ? [Number(match[1])] : [];
  }))].sort((a, b) => a - b);
}

/**
 * Whether a lesson number's unit is degrees, written as one (A3 review): °, 度, deg, degree or degrees, alone (any case,
 * full-width forms read as their ASCII). "°C", "°F", "摄氏度", "速度", "deg/s" and "rad" are not.
 */
function isDegreeUnit(unit: string): boolean {
  return DEGREE_UNITS.includes(unit.normalize("NFKC").trim().toLowerCase());
}

/**
 * Whether a number with no unit is named as a quantity that is not an angle (A3 review): a slope or gradient (Q3's
 * "斜率 k", -2 to 2, was wired as P's angle). Such a number is never a figure's angle; an unnamed one may be.
 */
function namesNoAngle(label: string | undefined): boolean {
  return /斜率|坡度|slope|gradient/iu.test(label ?? "");
}

/**
 * A lesson number the figure uses as an angle on its own ("n1" as a point's angle, a turn or an arc's end) is in degrees:
 * the figure's angles are degrees, and the player turns a point by drag in the unit its number declares. A number with
 * no unit is given "°"; one declared in radians cannot also be a figure's degrees.
 */
export function figureDegreeUnits(content: LessonPlanVisualContent, plan: LessonPlan, path: string): void {
  const figure = content.parameters?.figure;
  if (!isRecord(figure)) return;
  for (const { value, angle } of figureValues(figure)) {
    if (!angle || typeof value !== "string") continue;
    const match = /^\s*n(\d{1,2})\s*$/u.exec(value);
    if (!match) continue;
    const definition = plan.numbers?.[Number(match[1]) - 1];
    if (!definition) continue;
    const unit = definition.unit?.trim() ?? "";
    // A number that says it is something else (a unit that is not degrees, or a slope's name) is not written as an angle
    // (A3 review): the reply's own angle field "n1" is refused here as a wrong unit always was.
    if (!unit && namesNoAngle(definition.label)) {
      fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${path}.parameters.figure`, `n${match[1]} is an angle of the figure, in degrees; it is '${definition.label}', not an angle`);
    }
    if (!unit) definition.unit = "°";
    else if (!isDegreeUnit(unit)) {
      fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${path}.parameters.figure`, `n${match[1]} is an angle of the figure, in degrees; its unit is '${unit}'`);
    }
  }
}

/**
 * Amendment 3, step B: a point given `from` another that lies on a line or a circle (`on`, and `of` its points) keeps one
 * of its distance and angle; where it lies gives the other. The model's reply is settled to what OLL takes, by program:
 * - both written: the declared one stays (`lesson_numbers`: distance; direction or angle); else the one that names a
 *   lesson number, else the angle when it is measured from `angle_from`, else the distance. The other is left out;
 * - a `side` means something only for an angle measured from `angle_from` or a distance on a circle: dropped elsewhere,
 *   as before step B;
 * - a written side where the figure does not build, and builds with the side unwritten (OLL then takes the side where the
 *   point has a place): the written side is left out.
 * Every change is recorded. `buildModelFigure` settles every figure it builds (later additions too); the hook settles the
 * reply as it is read, to record what changed.
 */
export function settleFigure(figure: Json, plan: LessonPlan): { figure: Json; settled: string[] } {
  if (!isRecord(figure)) return { figure, settled: [] };
  if (!Array.isArray(figure.points)) return settleAskedParts(figure);
  // A declaration counts where it took effect: its field reads its number, and an angle's number is in degrees (reviews
  // of #234: an entry wiring skipped, a number the lesson does not have or one in metres, never decides which field
  // stays). A point declared both ways is settled as if neither were declared: never by the entries' order.
  const declared = new Map<string, Set<"distance" | "angle">>();
  const byName = new Map(list(figure.points).flatMap((point) => (typeof point.name === "string" ? [[point.name.trim(), point] as const] : [])));
  for (const entry of list(figure.lesson_numbers)) {
    const field = entry.is === "distance" ? "distance" : entry.is === "direction" || entry.is === "angle" ? "angle" : undefined;
    const number = typeof entry.number === "string" ? /^n([1-9]\d?)$/u.exec(entry.number.trim()) : null;
    const definition = number ? plan.numbers?.[Number(number[1]) - 1] : undefined;
    if (!field || !number || !definition || !Array.isArray(entry.points)) continue;
    const unit = definition.unit?.trim().toLowerCase() ?? "";
    if (field === "angle" && ((unit && !isDegreeUnit(unit)) || (!unit && namesNoAngle(definition.label)))) continue;
    for (const each of entry.points) {
      const target = typeof each === "string" ? byName.get(each.trim()) : undefined;
      if (!(target && typeof target[field] === "string" && referencedNumbers(target[field] as string).includes(Number(number[1])))) continue;
      const fields = declared.get((each as string).trim()) ?? new Set();
      fields.add(field);
      declared.set((each as string).trim(), fields);
    }
  }
  const builds = (candidate: Json): string | undefined => {
    try {
      buildSettledFigure({ as: "figure_check", role: "figure", place: {}, title: undefined, figure: candidate, plan, path: "figure_check" });
      return undefined;
    } catch (error) {
      return (error as Error).message;
    }
  };
  const original = figure.points as Json[];
  // A point that lies on something keeps one of its distance and angle (`keep`, by point index).
  const both = new Map<number, "distance" | "angle">();
  original.forEach((point, index) => {
    if (!isRecord(point) || wayOf(point) !== "from" || !present(point.on) || !present(point.distance) || !present(point.angle)) return;
    const reads = (field: "distance" | "angle") => typeof point[field] === "string" && referencedNumbers(point[field] as string).length > 0;
    const fields = declared.get(typeof point.name === "string" ? point.name.trim() : "");
    both.set(index, fields?.size === 1 ? [...fields][0]!
      : reads("distance") !== reads("angle") ? (reads("distance") ? "distance" : "angle") : present(point.angle_from) ? "angle" : "distance");
  });
  /** The figure with each point settled as `keep` says, and what changed. */
  const settle = (keep: Map<number, "distance" | "angle">, why: Map<number, string>) => {
    const candidate: FigureRecord = structuredClone(figure);
    const notes: string[] = [];
    (candidate.points as Json[]).forEach((point, index) => {
      if (!isRecord(point)) return;
      const pointName = typeof point.name === "string" ? point.name.trim() : "";
      const at = `points[${index}]`;
      // A line's direction means something only for a point placed from another on a line through one point (after paid
      // run 4): left out elsewhere, also on a point given by x and y (Codex review of #235: kept there, read as an angle).
      if (present(point.line_angle) && !(wayOf(point) === "from" && point.on === "line" && Array.isArray(point.of) && point.of.length === 1)) {
        notes.push(`${at}: ${pointName}'s line_angle ${JSON.stringify(point.line_angle)} means nothing ${wayOf(point) !== "from" ? `for a point given ${point.crossing !== undefined ? "as a crossing" : point.move !== undefined ? "by a move" : "by x and y"}` : point.on === "line" ? "with two points on its line" : "where it lies on no line"} and is left out`);
        delete point.line_angle;
      }
      if (wayOf(point) !== "from") return;
      const kept = keep.get(index);
      if (kept) {
        const other = kept === "distance" ? "angle" : "distance";
        // Kept as a distance, the angle's own ray (angle_from) goes with the angle (review of #234).
        const from = kept === "distance" && present(point.angle_from) ? ` and its angle_from ${JSON.stringify(point.angle_from)}` : "";
        notes.push(`${at}: ${pointName} lies on a ${String(point.on)}: keeps its ${kept} ${JSON.stringify(point[kept])}${why.get(index) ?? ""}; its ${other} ${JSON.stringify(point[other])}${from} ${from ? "are" : "is"} left out, where it lies gives it`);
        delete point[other];
        if (from) delete point.angle_from;
      }
      // An angle measured from a point needs the angle (Codex review of #234: a stray angle_from on a distance).
      if (present(point.angle_from) && !present(point.angle)) {
        notes.push(`${at}: ${pointName} has no angle: its angle_from ${JSON.stringify(point.angle_from)} is left out`);
        delete point.angle_from;
      }
      const sideMeans = (present(point.angle_from) && present(point.angle)) || (point.on === "circle" && present(point.distance) && !present(point.angle));
      if (present(point.side) && !sideMeans) {
        notes.push(`${at}: ${pointName}'s side ${JSON.stringify(point.side)} means nothing for it and is left out`);
        delete point.side;
      }
    });
    return { candidate, notes };
  };
  let { candidate, notes } = settle(both, new Map());
  if (both.size && builds(candidate) !== undefined) {
    // The field kept by the rules leaves the figure unbuilt where the other builds (Codex review of #234: a distance
    // that never reaches the line, where its angle does): the other is kept, one point at a time.
    for (const [index, kept] of both) {
      const flipped = new Map(both).set(index, kept === "distance" ? "angle" : "distance");
      const tried = settle(flipped, new Map([[index, ", the figure building only with it"]]));
      if (builds(tried.candidate) === undefined) { ({ candidate, notes } = tried); break; }
    }
  }
  // A written side where the point has no place: the side the figure names in its refusal is left out, one at a time,
  // so a side that holds is never dropped with one that does not (reviews of #234).
  const sides = () => (candidate.points as Json[]).flatMap((point, index) => (isRecord(point) && wayOf(point) === "from" && present(point.side) ? [index] : []));
  for (let round = sides().length; round > 0; round -= 1) {
    const failure = builds(candidate);
    if (failure === undefined) break;
    const named = Number(/points\[(\d+)\]/u.exec(failure)?.[1] ?? -1);
    const index = sides().includes(named) ? named : sides().find((each) => {
      const without: FigureRecord = structuredClone(candidate);
      delete (without.points as FigureRecord[])[each]!.side;
      return builds(without) === undefined;
    });
    if (index === undefined || index < 0) break;
    const without: FigureRecord = structuredClone(candidate);
    const point = (without.points as FigureRecord[])[index]!;
    const note = `points[${index}]: ${String(point.name)}'s side ${JSON.stringify(point.side)} is left out: the figure builds with the side where it has a place`;
    delete point.side;
    // Left out only where that point's refusal goes away: a side named in a refusal that stays is kept.
    const after = builds(without);
    if (after !== undefined && Number(/points\[(\d+)\]/u.exec(after)?.[1] ?? -1) === index) break;
    candidate = without;
    notes.push(note);
  }
  // The asked quantity on a figure no number moves (paid run 5: "? = 4 m" on the side the lesson goes on to work out).
  // A part labelled "?" is what the question asks (the card's text says so for segments); the player writes a shown
  // size after the label, and where nothing moves that size is only the answer, on the figure from its first moment.
  // It is left out: a segment's `show_length`, and an angle's `show: size` becomes its mark. A figure a number moves
  // keeps the size: there it is a reading that changes, and the lessons tell the learner to watch it (4 of 4 recorded).
  const asked = settleAskedParts(candidate);
  return { figure: asked.figure, settled: [...notes, ...asked.settled] };
}

/** A label that marks the asked quantity: "?" alone, or a name set equal to it ("d = ?", "BC＝？"; not "AB >= ?"). */
function marksAsked(label: Json): boolean {
  return typeof label === "string" && /^(?:.*[^<>≤≥≠!＜＞！=＝\s]\s*[=＝]\s*)?[?？]$/u.test(label.trim());
}

/** A figure no number moves, with no size written on a part labelled "?", and what changed (see `settleFigure`). */
function settleAskedParts(figure: FigureRecord): { figure: FigureRecord; settled: string[] } {
  // A number the figure reads in a formula, or one it declares (a plan compiled without the wiring step still has
  // its declarations, not yet written into the points).
  if (figureNumbers({ figure }).length || figureDeclaredNumbers({ figure }).length) return { figure, settled: [] };
  // By each part's own place in its list: an entry that is no object is skipped, and shifts nothing.
  const asked = (field: "segments" | "angles", shows: (part: FigureRecord) => boolean): number[] =>
    (Array.isArray(figure[field]) ? figure[field] : []).flatMap((part, index) => (isRecord(part) && marksAsked(part.label) && shows(part) ? [index] : []));
  const shownSegments = asked("segments", (segment) => segment.show_length === true);
  const shownAngles = asked("angles", (angle) => angle.show === "size");
  if (!shownSegments.length && !shownAngles.length) return { figure, settled: [] };
  const settled: FigureRecord = structuredClone(figure);
  const part = (field: "segments" | "angles", index: number) => (settled[field] as FigureRecord[])[index]!;
  const why = "marks what the question asks and no number moves the figure: its size is not written on it";
  const notes: string[] = [];
  for (const index of shownSegments) {
    delete part("segments", index).show_length;
    notes.push(`segments[${index}]: the label ${JSON.stringify(part("segments", index).label)} ${why} (show_length left out)`);
  }
  for (const index of shownAngles) {
    part("angles", index).show = "mark";
    notes.push(`angles[${index}]: the label ${JSON.stringify(part("angles", index).label)} ${why} (show: size becomes mark)`);
  }
  return { figure: settled, settled: notes };
}

/** Builds the figure's geometry card from the model's `parameters.figure`, settled first (`settleFigure`). */
export function buildModelFigure(options: Parameters<typeof buildSettledFigure>[0]): ReturnType<typeof buildSettledFigure> & { settled: string[] } {
  const { figure, settled } = settleFigure(options.figure, options.plan);
  return { ...buildSettledFigure({ ...options, figure }), settled };
}

function buildSettledFigure(options: {
  as: string; role: string; place: FigureInput["place"]; title: string | undefined; figure: Json; plan: LessonPlan; path: string;
  /** A revision's frame: the axes the figure is on the board with (amendment 1, OLL review of #139). */
  keep_axes?: FigureInput["keep_axes"];
}): ReturnType<typeof buildFigure> {
  const { figure, plan } = options;
  const path = `${options.path}.figure`;
  if (!isRecord(figure)) fail("LESSON_PLAN_CAPABILITY_PARAMETER", path, "write the figure as an object with frame and points");
  const used = figureNumbers({ figure });
  if (used.length > FIGURE_LIMITS.numbers) fail("LESSON_PLAN_CAPABILITY_PARAMETER", path, `a figure uses at most ${FIGURE_LIMITS.numbers} lesson numbers`);
  const numbers = used.map((number) => {
    const definition = plan.numbers?.[number - 1];
    if (!definition) fail("LESSON_PLAN_NUMBER_REFERENCE", path, `n${number} is not one of the lesson's numbers`);
    return { name: `n${number}`, initial: definition.initial, min: definition.min, max: definition.max };
  });
  const value = (raw: Json, at: string): FigureValue => {
    if (typeof raw === "number") return raw;
    if (typeof raw !== "string" || !raw.trim()) fail("LESSON_PLAN_CAPABILITY_PARAMETER", at, "write a number or a formula in the lesson numbers");
    return NUMERAL.test(raw) ? Number(raw) : raw.trim();
  };
  const optionalValue = (raw: Json, at: string): FigureValue | undefined => (present(raw) ? value(raw, at) : undefined);
  const name = (raw: Json, at: string): string => {
    if (typeof raw !== "string" || !raw.trim()) fail("LESSON_PLAN_CAPABILITY_PARAMETER", at, "name a point written in points");
    return raw.trim();
  };
  const label = (raw: Json): { label?: string } => (typeof raw === "string" ? { label: raw } : {});
  const appears = (raw: Json, at: string): { appears?: { number: string; from: number } } => {
    if (!present(raw)) return {};
    const from = isRecord(raw) ? numeral(raw.from) : undefined;
    if (!isRecord(raw) || typeof raw.number !== "string" || from === undefined) {
      fail("LESSON_PLAN_CAPABILITY_PARAMETER", at, "appears names a lesson number (n1) and the value it shows the part from");
    }
    // The number by its name, never its position or its value: "1" is not read as n1 (paid run 2, FIG-01).
    const number = raw.number.trim();
    const index = /^n([1-9]\d?)$/u.exec(number);
    if (!index || !plan.numbers?.[Number(index[1]) - 1]) {
      fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.number`, `appears.number names one of the lesson's numbers as n1, n2…; '${number}' is not one`);
    }
    return { appears: { number, from } };
  };
  const axis = (raw: Json, at: string) => {
    if (!present(raw)) return undefined;
    const [min, max] = isRecord(raw) ? [numeral(raw.min), numeral(raw.max)] : [];
    if (!isRecord(raw) || min === undefined || max === undefined) fail("LESSON_PLAN_CAPABILITY_PARAMETER", at, "an axis has min and max, as numbers");
    return { min, max, ...label(raw.label) };
  };

  const points: FigurePoint[] = list(figure.points).map((point, index) => {
    const at = `${path}.points[${index}]`;
    const common = {
      name: name(point.name, `${at}.name`), ...label(point.show_coordinates === true ? shownLabel(point) : point.label),
      ...(point.hidden === true ? { hidden: true } : {}), ...(point.show_coordinates === true ? { show_coordinates: true } : {}),
      ...appears(point.appears, `${at}.appears`),
    };
    const ways = [present(point.x) || present(point.y), present(point.from), present(point.image_of), present(point.crossing)].filter(Boolean).length;
    if (ways !== 1) fail("LESSON_PLAN_CAPABILITY_PARAMETER", at, "give a point one way: x and y; from, distance and angle; image_of and move; or crossing");
    if (present(point.crossing)) {
      // Where two circles or two lines cross: computed by the builder when nothing moves them (amendment 1), by the player
      // as a slider moves them (amendment 2).
      if (!Array.isArray(point.of)) fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.of`, "of is a list of point names");
      const of = point.of.map((each, index) => name(each, `${at}.of[${index}]`));
      if (point.crossing === "circles") {
        if (!Array.isArray(point.radii)) fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.radii`, "radii is a list of two radii");
        const radii = point.radii;
        if (of.length !== 2 || radii.length !== 2) fail("LESSON_PLAN_CAPABILITY_PARAMETER", at, "a crossing of circles: of is the two centers, radii their two radii");
        if (present(point.side) && point.side !== "left" && point.side !== "right") fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.side`, "side is left or right");
        const side = point.side === "left" || point.side === "right" ? { side: point.side } : {};
        return { ...common, crossing: { circles: [{ center: of[0]!, radius: value(radii[0], `${at}.radii[0]`) }, { center: of[1]!, radius: value(radii[1], `${at}.radii[1]`) }], ...side } };
      }
      if (point.crossing === "lines") {
        if (of.length !== 4) fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.of`, "a crossing of lines: of is four points, two on each line");
        return { ...common, crossing: { lines: [[of[0]!, of[1]!], [of[2]!, of[3]!]] } };
      }
      fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.crossing`, "crossing is circles or lines");
    }
    if (present(point.x) || present(point.y)) return { ...common, x: value(point.x, `${at}.x`), y: value(point.y, `${at}.y`) };
    if (present(point.from)) {
      const from = name(point.from, `${at}.from`);
      // Step B: an angle measured from the ray toward another point, and on which side of it.
      const relation = {
        ...(present(point.angle_from) ? { angle_from: name(point.angle_from, `${at}.angle_from`) } : {}),
        ...(point.side === "left" || point.side === "right" ? { side: point.side } : {}),
      };
      if (!present(point.on)) return { ...common, from, distance: value(point.distance, `${at}.distance`), angle: value(point.angle, `${at}.angle`), ...relation };
      // Where the point lies: `on` a line (`of` its two points) or a circle (`of` its center).
      if (point.on !== "line" && point.on !== "circle") fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.on`, "on is line or circle");
      if (!Array.isArray(point.of)) fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.of`, "of names what the point lies on: a line's two points, or a circle's center");
      const of = point.of.map((each, k) => name(each, `${at}.of[${k}]`));
      // A line is two points on it, or one point and its direction (`line_angle`; owner, 2026-12-02, after paid run 4).
      if (point.on === "line" ? of.length !== 2 && !(of.length === 1 && present(point.line_angle)) : of.length !== 1) {
        fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.of`, point.on === "line"
          ? "a point on a line: of is two points on the line, or one point with line_angle, the line's direction" : "a point on a circle: of is the circle's center");
      }
      const kept = {
        ...(present(point.distance) ? { distance: value(point.distance, `${at}.distance`) } : {}),
        ...(present(point.angle) ? { angle: value(point.angle, `${at}.angle`) } : {}),
      };
      const lies = point.on === "circle" ? { on_circle: of[0]! }
        : of.length === 1 ? { on_line: [of[0]!] as [string], line_angle: value(point.line_angle, `${at}.line_angle`) }
          : { on_line: [of[0]!, of[1]!] as [string, string] };
      return { ...common, from, ...kept, ...relation, ...lies };
    }
    const by = Array.isArray(point.by) ? point.by : [];
    const move = ((): FigureMove => {
      switch (point.move) {
        case "slide": return { slide: [value(by[0], `${at}.by[0]`), value(by[1], `${at}.by[1]`)] };
        case "turn": return { turn: value(by[0], `${at}.by[0]`), about: name(by[1], `${at}.by[1]`) };
        case "reflect": return { reflect: [name(by[0], `${at}.by[0]`), name(by[1], `${at}.by[1]`)] };
        case "scale": return { scale: value(by[0], `${at}.by[0]`), about: name(by[1], `${at}.by[1]`) };
        default: return fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.move`, `move is one of ${FIGURE_MOVES.join(", ")}`);
      }
    })();
    return { ...common, image_of: name(point.image_of, `${at}.image_of`), move };
  });

  const input: FigureInput = {
    as: options.as, role: options.role, place: options.place,
    ...(options.title ? { title: options.title } : {}),
    frame: (FIGURE_FRAMES as readonly Json[]).includes(figure.frame) ? figure.frame as FigureInput["frame"]
      : fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${path}.frame`, `frame is one of ${FIGURE_FRAMES.join(", ")}`),
    ...(axis(figure.x, `${path}.x`) ? { x: axis(figure.x, `${path}.x`) } : {}),
    ...(axis(figure.y, `${path}.y`) ? { y: axis(figure.y, `${path}.y`) } : {}),
    ...(typeof figure.unit === "string" && figure.unit.trim() ? { length_unit: figure.unit.trim() } : {}),
    ...(options.keep_axes ? { keep_axes: options.keep_axes } : {}),
    numbers,
    points,
    segments: list(figure.segments).map((segment, index) => {
      const at = `${path}.segments[${index}]`;
      const kind = !present(segment.kind) ? undefined : (["segment", "ray", "line"] as Json[]).includes(segment.kind) ? segment.kind as "segment" | "ray" | "line"
        : fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.kind`, "kind is segment, ray or line");
      return {
        from: name(segment.from, `${at}.from`), to: name(segment.to, `${at}.to`), ...(kind ? { kind } : {}),
        ...(segment.dashed === true ? { dashed: true } : {}), ...(segment.show_length === true ? { show_length: true } : {}),
        ...label(segment.show_length === true ? withoutWrittenMeasure(segment.label, lengthUnits(figure.unit)) : segment.label), ...appears(segment.appears, `${at}.appears`),
      };
    }),
    polygons: list(figure.polygons).map((polygon, index) => {
      const at = `${path}.polygons[${index}]`;
      const corners = Array.isArray(polygon.corners) ? polygon.corners.map((corner, cornerIndex) => name(corner, `${at}.corners[${cornerIndex}]`)) : [];
      return { corners, ...label(polygon.label), ...appears(polygon.appears, `${at}.appears`) };
    }),
    circles: list(figure.circles).map((circle, index) => {
      const at = `${path}.circles[${index}]`;
      const radius = optionalValue(circle.radius, `${at}.radius`);
      return {
        center: name(circle.center, `${at}.center`), ...(radius !== undefined ? { radius } : {}),
        ...(present(circle.through) ? { through: name(circle.through, `${at}.through`) } : {}),
        ...label(circle.label), ...appears(circle.appears, `${at}.appears`),
      };
    }),
    arcs: list(figure.arcs).map((arc, index): FigureArc => {
      const at = `${path}.arcs[${index}]`;
      const common = { center: name(arc.center, `${at}.center`), ...label(arc.label), ...appears(arc.appears, `${at}.appears`) };
      // A compass arc through one or two points; its radius and ends are computed (amendment 1), by the player when the
      // points move (amendment 2).
      if (present(arc.through)) {
        if (!Array.isArray(arc.through)) fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.through`, "through is a list of one or two point names");
        const through = arc.through.map((each, k) => name(each, `${at}.through[${k}]`));
        return { ...common, through };
      }
      return { ...common, radius: value(arc.radius, `${at}.radius`), from: value(arc.from, `${at}.from`), to: value(arc.to, `${at}.to`) };
    }),
    angles: list(figure.angles).map((angle, index) => {
      const at = `${path}.angles[${index}]`;
      const show = angle.show === "mark" || angle.show === "size" ? angle.show : fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${at}.show`, "show is mark or size");
      return {
        at: name(angle.at, `${at}.at`), from: name(angle.from, `${at}.from`), to: name(angle.to, `${at}.to`), show,
        ...label(show === "size" ? withoutWrittenMeasure(angle.label, DEGREE_UNITS) : angle.label), ...appears(angle.appears, `${at}.appears`),
      };
    }),
  };
  let built: ReturnType<typeof buildFigure>;
  try {
    built = buildFigure(input);
  } catch (error) {
    return fail("LESSON_PLAN_CAPABILITY_PARAMETER", path, modelWords((error as Error).message));
  }
  const alias = (name: string) => name.replace(NUMBER_NAME, (_match, digits: string) => variableAlias(Number(digits)));
  for (const action of built.actions) renameNumbers(action.content, alias);
  const bindings = built.actions.flatMap((action) => ((action.content as FigureRecord | undefined)?.bindings ?? []) as Array<{ expression: string }>);
  if (bindings.some((binding) => binding.expression.length > BINDING_LENGTH)) {
    fail("LESSON_PLAN_CAPABILITY_PARAMETER", path, "the figure's formulas are too long once written out: use shorter formulas or fewer lesson numbers in one formula");
  }
  return { ...built, degree_numbers: built.degree_numbers.map(alias) };
}

/**
 * The label without a coordinate pair written at its end: the bracketed group that closes the label (punctuation may
 * follow), found by matching its brackets at any depth, holding two values with one comma between them at its own level
 * ("(2, 5)", "（2，5）", ": (-1.5, 3)", "= (n1, 5)", "(sqrt((n1+1)*2), 0)", "(x1, y1)", "(√2, 1)"). With
 * show_coordinates the player writes the coordinates, so a pair written at the end is coordinates (review of #229: a
 * pattern of the shapes a formula takes always missed one). Words in brackets stay ("Home (start, 8 am)", "公园（东门、西门）":
 * its confirmation review).
 */
function stripWrittenCoordinates(label: string): string {
  const text = label.replace(/[\s.。;；!！?？…]*$/u, "");
  if (!/[)）]$/u.test(text)) return label;
  let depth = 0;
  const commas: number[] = [];
  for (let index = text.length - 1; index >= 0; index -= 1) {
    const char = text[index]!;
    if (char === ")" || char === "）") depth += 1;
    else if (char === "(" || char === "（") {
      depth -= 1;
      if (depth > 0) continue;
      if (commas.length !== 1) return label;
      const sides = [text.slice(index + 1, commas[0]), text.slice(commas[0]! + 1, text.length - 1)];
      return sides.every(isWrittenValue) ? text.slice(0, index).replace(/\s*[:：=＝]?\s*$/u, "") : label;
    } else if (depth === 1 && /[,，]/u.test(char)) commas.push(index);
  }
  return label;
}

/** A number or formula as the lesson writes one: digits, n1…, x and y, sqrt, pi, √, π and operators. */
function isWrittenValue(side: string): boolean {
  const value = side.trim();
  return /[\dxyn√π]/u.test(value) && /^(?:\d|\.|\s|[-+−*/×÷^()（）√π]|sqrt|pi|n\d+|[xy]\d*)+$/u.test(value);
}

/**
 * A point's label when the player writes its coordinates after it (`show_coordinates`): the label's words without the
 * coordinates the model also wrote at its end, which the player already shows and keeps up to date as the point moves
 * (paid run 2: FIG-06's "A(1,1)" showed as "A(1,1)(1, 1)", and FIG-01's moving "School (2, 5)" kept its first
 * position beside the new one). A label of only coordinates shows the coordinates alone (review of #229: not the
 * point's name, which the model did not ask to show). With no label written (an empty one is none, as `present` reads
 * it), the name when coordinates are written into it ("B(2,1)" shows "B"); the name stays the point's reference
 * (review of #229, Codex).
 */
function shownLabel(point: Record<string, Json>): Json {
  if (typeof point.label === "string" && point.label.trim() !== "") return withoutCoordinates(point.label);
  if (typeof point.name !== "string") return point.label;
  const stripped = withoutCoordinates(point.name);
  return stripped !== point.name.trim() ? stripped : point.label;
}

function withoutCoordinates(label: Json): Json {
  if (typeof label !== "string") return label;
  return stripWrittenCoordinates(label).trim();
}

/**
 * A segment's or an angle's label when the player writes its measure after it (`show_length`, `show: size`): without a
 * measure the model also wrote at its end, which the player shows and keeps up to date as the parts move (paid run 3:
 * "底边3m" showed as "底边3m = 3", "65°" as "65° = 65°"; with a slider the written number goes stale).
 * - A measure is a number after "=" or ":", a number with one of `units` ("底边3m", "Right 5 blocks"), or a label that
 *   is only a number. A connecting word left in front of it goes too ("底边长为3米", "AB is 5 cm").
 * - Kept as written, because the number is not the measure the player shows (code review of #231):
 *   - a name ending in a digit ("∠1", "l2", "l1 m"): the number must not follow a Latin or Greek letter, a digit or an
 *     operator ("AB=1/2 m", "3+2 cm"), and a colon must not follow a digit (a ratio, "比例 1:2");
 *   - an angle labelled only "1" to "9", a common way to name angles in Chinese textbooks;
 *   - a number with another unit than the figure's, as on a scale drawing ("实际 300 米" on a grid of 格);
 *   - a number with no unit and no "=" after a word ("底边3"), which could be a name ("线段1").
 * A label of only a measure is empty, so the player shows the measure alone.
 */
function withoutWrittenMeasure(label: Json, units: readonly string[]): Json {
  if (typeof label !== "string") return label;
  const unit = `(?:${[...units].sort((a, b) => b.length - a.length).map(escapeRegExp).join("|")})`;
  // A thousands separator is part of the number ("1,000 m"; Codex review of #231).
  const number = "(?:\\d{1,3}(?:[,，]\\d{3})+(?:\\.\\d*)?|\\d+(?:\\.\\d*)?|\\.\\d+)";
  const free = "(?<![\\p{Script=Latin}\\p{Script=Greek}\\p{N}_/.^*×÷+\\-−′'])";
  const only = units === DEGREE_UNITS ? "(?:\\d{2,}(?:\\.\\d*)?|\\d*\\.\\d+)" : number;
  const text = label.replace(/[\s.。;；!！?？…]*$/u, "");
  for (const pattern of [
    new RegExp(`\\s*(?:[=＝≈]|(?<!\\p{N}\\s*)[:：])\\s*${number}\\s*${unit}?$`, "iu"),
    new RegExp(`\\s*${free}${number}\\s*${unit}$`, "iu"),
    new RegExp(`^\\s*${only}$`, "u"),
  ]) {
    if (pattern.test(text)) return text.replace(pattern, "").replace(/(?:\s*(?:约为|大约|约|为|是|等于)|\s+(?:is|equals|about))$/iu, "").trim();
  }
  return label;
}

/** Degrees, the only unit an angle's size is written in. */
const DEGREE_UNITS: readonly string[] = ["°", "度", "degrees", "degree", "deg"];

/** Ways of writing one length unit; a figure's `unit` stands for every way of writing it. */
const LENGTH_UNIT_NAMES: readonly (readonly string[])[] = [
  ["mm", "毫米"], ["cm", "厘米", "㎝"], ["dm", "分米"], ["m", "米", "metre", "metres", "meter", "meters"], ["km", "千米", "公里"],
  ["in", "inch", "inches"], ["ft", "foot", "feet"], ["yd", "yard", "yards"], ["unit", "units", "单位", "个单位"],
  ["block", "blocks"], ["格"],
];

/**
 * The units a segment's written length may carry to count as the length the player shows: the figure's own unit (in any
 * of its spellings), or any length unit when the figure names none, because the player then shows a bare number
 * (paid run 3's FIG-03: "底边3m" with no unit). A unit with no letter in it ("1") is no unit.
 */
function lengthUnits(figureUnit: Json): readonly string[] {
  const own = typeof figureUnit === "string" ? figureUnit.trim() : "";
  // A unit written as one symbol ("㎝") is read as its letters (Codex review of #231).
  const spelled = (name: string) => name.normalize("NFKC").toLowerCase();
  if (!/\p{L}/u.test(spelled(own))) return LENGTH_UNIT_NAMES.flat();
  return LENGTH_UNIT_NAMES.find((names) => names.some((name) => spelled(name) === spelled(own))) ?? [own];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

/** OLL's longest binding formula. */
const BINDING_LENGTH = 256;

/** The lesson's variables in place of n1, n2 in what the builder wrote: binding formulas and the variables parts name. */
function renameNumbers(value: Json, alias: (name: string) => string): void {
  if (Array.isArray(value)) { for (const item of value) renameNumbers(item, alias); return; }
  if (!isRecord(value)) return;
  for (const [key, field] of Object.entries(value)) {
    if (key === "expression" && typeof field === "string") value[key] = alias(field);
    else if (key === "variable" && typeof field === "string" && /^n\d{1,2}$/u.test(field)) value[key] = alias(field);
    else renameNumbers(field, alias);
  }
}

/** A builder message in the model's words: its move fields are the model's `by` (review of #226). */
function modelWords(message: string): string {
  return message
    .replace(/\.move\.(?:slide|reflect)\[(\d)\]/gu, ".by[$1]")
    .replace(/\.move\.(?:turn|scale)\b/gu, ".by[0]")
    .replace(/\.move\.about\b/gu, ".by[1]")
    .replace(/\.move\.(?:slide|reflect)\b/gu, ".by")
    .replace(/\.crossing\.circles\[(\d)\]\.radius/gu, ".radii[$1]")
    .replace(/\.crossing\.circles\[(\d)\]\.center/gu, ".of[$1]")
    .replace(/\.crossing\.lines\[(\d)\]\[(\d)\]/gu, (_match, line: string, point: string) => `.of[${Number(line) * 2 + Number(point)}]`)
    .replace(/\.crossing\.(?:circles|lines)\b/gu, ".of")
    // Step B: where a point lies is the model's `on` and `of`.
    .replace(/\bon_line or on_circle\b/gu, "on and of")
    .replace(/\.on_(?:line|circle)\b/gu, ".of")
    .replace(/\bon_(line|circle)\b/gu, "on: $1");
}

const FIGURE_PART_FIELDS = ["points", "segments", "polygons", "circles", "arcs", "angles"] as const;

/** A geometry card's axes, as a revision keeps them. */
export function frameOf(content: Record<string, unknown> | undefined): FigureInput["keep_axes"] | undefined {
  const axes = content?.axes as { x?: { min?: unknown; max?: unknown }; y?: { min?: unknown; max?: unknown } } | undefined;
  const [xMin, xMax, yMin, yMax] = [axes?.x?.min, axes?.x?.max, axes?.y?.min, axes?.y?.max];
  return [xMin, xMax, yMin, yMax].every((value) => typeof value === "number")
    ? { x: { min: xMin as number, max: xMax as number }, y: { min: yMin as number, max: yMax as number } } : undefined;
}

/**
 * A figure's later parts (decision 0030 amendment 1; owner, 2026-12-01): each call adds a moment's parts to the figure as
 * it now stands and returns the revision that draws it, rebuilt with every part and its bindings, so the sliders keep
 * driving every part. Added parts use only the figure's own lesson numbers: the lesson declares no others for it.
 */
export function figureAdder(options: {
  as: string; role: string; place: FigureInput["place"]; title: string | undefined; figure: Json; plan: LessonPlan; reason: string;
  /** The axes the figure was written with: a revision keeps them, growing only where new parts need room. */
  axes?: FigureInput["keep_axes"];
}): (parts: Record<string, unknown>, path: string) => { actions: AuthoringAction[]; left_out: string[]; settled: string[]; kept: Record<string, FigureRecord[]> } {
  let current = isRecord(options.figure) ? structuredClone(options.figure) : {};
  let axes = options.axes;
  const own = new Set(figureNumbers({ figure: current }));
  return (parts, path) => {
    const unknown = Object.keys(parts).find((field) => !(FIGURE_PART_FIELDS as readonly string[]).includes(field));
    if (unknown !== undefined) fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${path}.${unknown}`, `a figure takes added ${FIGURE_PART_FIELDS.join(", ")}`);
    let next: FigureRecord = structuredClone(current);
    for (const field of FIGURE_PART_FIELDS) {
      const written = parts[field];
      if (written === undefined || written === null) continue;
      if (!Array.isArray(written)) fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${path}.${field}`, "a list of parts");
      // An added part appears at the moment that adds it; a step number would hide it then (review of #229, Codex).
      written.forEach((part, index) => {
        if (part && typeof part === "object" && present((part as Record<string, Json>).appears)) {
          fail("LESSON_PLAN_CAPABILITY_PARAMETER", `${path}.${field}[${index}].appears`, "an added part appears at the moment that adds it: it takes no appears");
        }
      });
    }
    const leftOut: string[] = [];
    // Each added part with the moment's own index (Codex review of #235: a record named a part's place after non-parts
    // were dropped). An added segment from a point to itself draws nothing: left out and recorded, never refused.
    // A point the figure has, by its trimmed name, as the builder reads names (round 2: " A " is A; an unknown name is
    // left to the builder, which refuses it).
    const pointNames = new Set([...list(current.points), ...list(parts.points)].flatMap((point) => (typeof point.name === "string" ? [point.name.trim()] : [])));
    const addedParts = (field: string) => (Array.isArray(parts[field]) ? parts[field] as Json[] : []).flatMap((part, index) => {
      if (!isRecord(part)) return [];
      const end = (side: Json) => (typeof side === "string" ? side.trim() : undefined);
      if (field === "segments" && end(part.from) !== undefined && end(part.from) === end(part.to) && pointNames.has(end(part.from)!)) {
        leftOut.push(`${path}.segments[${index}]: left out, its two ends are the one point ${JSON.stringify(end(part.from))}: it would draw nothing`);
        return [];
      }
      return [{ part, index }];
    });
    const added = Object.fromEntries(FIGURE_PART_FIELDS.map((field) => [field, addedParts(field)]));
    for (const field of FIGURE_PART_FIELDS) if (added[field]!.length) next[field] = [...list(next[field]), ...added[field]!.map(({ part }) => part)];
    // Step B: the added points settled before anything reads them (Codex review of #234: an angle left out by settling
    // was checked for degrees first and refused).
    const settledNext = settleFigure(next, options.plan);
    next = settledNext.figure as FigureRecord;
    const other = figureNumbers({ figure: next }).find((number) => !own.has(number));
    if (other !== undefined) fail("LESSON_PLAN_NUMBER_REFERENCE", path, `added parts use the figure's own lesson numbers only; n${other} is not one of them`);
    // An added part's angle is in degrees as the figure's own are (review of #228).
    figureDegreeUnits({ parameters: { figure: next } } as unknown as LessonPlanVisualContent, options.plan, path);
    // A refusal names the added part as the moment wrote it (review of #228): its own index, not its place in the figure.
    const drawn = Object.fromEntries(FIGURE_PART_FIELDS.map((field) => [field, list(current[field]).length]));
    const ownPath = (text: string) => text.replace(new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}\\.figure\\.(${FIGURE_PART_FIELDS.join("|")})\\[(\\d+)\\]`, "gu"),
      (_match, field: string, index: string) => Number(index) >= drawn[field]! ? `${path}.${field}[${Number(index) - drawn[field]!}]` : `${path} (the figure's ${field}[${index}], already drawn)`);
    const build = (figure: FigureRecord, plan = options.plan) =>
      buildModelFigure({ as: options.as, role: options.role, place: options.place, title: options.title, figure, plan, path, ...(axes ? { keep_axes: axes } : {}) });
    // The moment's own index of each added segment in `next`, after the figure's own (the kept ones, where some are left out).
    let addedSegments = added.segments!.map(({ index }) => index);
    let built: ReturnType<typeof buildModelFigure>;
    try {
      built = build(next);
    } catch (error) {
      const failure = error as Error & { path?: string };
      // A figure whose numbers the program wired from its declarations (amendment 3) moves where the model may not have
      // drawn it to: an added part that holds with the numbers at their starts, and not as they move (an arc through a
      // point the slider moves and one it does not), is left out and recorded, never refused (Codex review of #233).
      const held = { ...options.plan, numbers: options.plan.numbers?.map((number) => ({ ...number, min: number.initial, max: number.initial })) } as LessonPlan;
      const holdsAtStart = (figure: FigureRecord) => { try { build(figure, held); return true; } catch { return false; } };
      if (!(list(current.lesson_numbers).length > 0 && holdsAtStart(next))) {
        if (typeof failure.path === "string") failure.path = ownPath(failure.path);
        failure.message = ownPath(failure.message);
        throw failure;
      }
      // Each added part in order, as settled (Codex review of #235, round 2: the parts as written were kept, a settled
      // field among them), kept while the figure still builds with it.
      let kept: FigureRecord = structuredClone(current);
      addedSegments = [];
      for (const field of FIGURE_PART_FIELDS) {
        const settledParts = list(next[field]).slice(drawn[field]!);
        added[field]!.forEach(({ index }, k) => {
          const part = settledParts[k]!;
          const candidate: FigureRecord = { ...kept, [field]: [...list(kept[field]), part] };
          try { build(candidate); kept = candidate; if (field === "segments") addedSegments.push(index); } catch (partError) {
            leftOut.push(`${path}.${field}[${index}]: left out, it does not hold as the lesson numbers move: ${ownPath((partError as Error).message)}`);
          }
        });
      }
      next = kept;
      built = build(next);
    }
    // An added segment whose two ends stay at one place draws nothing but its label (owner, 2026-12-02, paid run 4's
    // FIG-08: a diameter PD with D written where P was): left out and recorded, never refused.
    const coincident = new Set((built.coincident_segments ?? []).filter((index) => index >= drawn.segments!));
    if (coincident.size) {
      const segments = list(next.segments);
      for (const index of coincident) {
        const part = segments[index]!;
        leftOut.push(`${path}.segments[${addedSegments[index - drawn.segments!]}]: left out, its two ends ${JSON.stringify(part.from)} and ${JSON.stringify(part.to)} are at one place: it would draw nothing`);
      }
      next = { ...next, segments: segments.filter((_part, index) => !coincident.has(index)) };
      built = build(next);
    }
    // An added point that stays at an earlier point's place, used by nothing kept, only writes its name over the
    // other's (paid run 4's FIG-08: D written where P was, its diameter PD already left out): kept as a hidden point and
    // recorded, so a later moment that names it still finds it (Codex review of #236, round 2).
    const sitting = (built.coincident_points ?? []).filter(({ point }) => point >= drawn.points!);
    if (sitting.length) {
      const points = list(next.points);
      const named = (point: FigureRecord) => (typeof point.name === "string" ? point.name.trim() : "");
      // Until nothing more goes: a point used only by another one left out goes too (review of #236).
      const unused: typeof sitting = [];
      for (let changed = true; changed;) {
        changed = false;
        for (const candidate of sitting) {
          if (unused.includes(candidate)) continue;
          const name = named(points[candidate.point]!);
          const refs = new Set<string>();
          const walk = (value: Json, key?: string): void => {
            if (typeof value === "string") { if (!["label", "name", "title"].includes(key ?? "")) refs.add(value.trim()); return; }
            if (Array.isArray(value)) { for (const each of value) walk(each, key); return; }
            if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v as Json, k);
          };
          for (const field of FIGURE_PART_FIELDS) list(next[field]).forEach((part, index) => {
            if (!(field === "points" && (index === candidate.point || unused.some(({ point }) => point === index)))) walk(part as Json);
          });
          walk((next.lesson_numbers ?? []) as Json);
          if (name !== "" && !refs.has(name)) { unused.push(candidate); changed = true; }
        }
      }
      if (unused.length) {
        const out = new Set(unused.map(({ point }) => point));
        // The moment's own index, by name (round 2: an added point left out before it shifted the places).
        const written = Array.isArray(parts.points) ? parts.points as Json[] : [];
        for (const { point, with: other } of unused) {
          const index = written.findIndex((part) => isRecord(part) && typeof part.name === "string" && part.name.trim() === named(points[point]!));
          leftOut.push(`${path}.points[${index >= 0 ? index : point - drawn.points!}]: left out, ${JSON.stringify(named(points[point]!))} stays where ${JSON.stringify(named(points[other]!))} is and nothing added uses it: its name would sit on the other's (kept hidden, for a later moment that names it)`);
        }
        next = { ...next, points: points.map((part, index) => (out.has(index) ? { ...part, hidden: true } : part)) };
        built = build(next);
      }
    }
    if (FIGURE_PART_FIELDS.every((field) => list(next[field]).length === list(current[field]).length)) return { actions: [], left_out: leftOut, settled: [], kept: {} };
    // The added parts settled (step B's points; a part labelled "?"), named as the moment wrote them; the figure's own
    // were recorded when it was drawn.
    const settled = settledNext.settled.flatMap((note) => {
      const [, field, at] = /^(points|segments|angles)\[(\d+)\]/u.exec(note) ?? [];
      const index = Number(at ?? -1);
      if (!field || index < drawn[field]!) return [];
      return [note.replace(/^[a-z]+\[\d+\]/u, `${path}.${field}[${added[field]![index - drawn[field]!]?.index ?? index - drawn[field]!}]`)];
    });
    // The parts this moment added, as kept (Codex review of #235: a later section was told of a part left out).
    const kept = Object.fromEntries(FIGURE_PART_FIELDS.flatMap((field) => {
      const more = list(next[field]).slice(list(current[field]).length);
      return more.length ? [[field, more]] : [];
    }));
    current = next;
    const write = built.actions[0] as { content: Record<string, unknown> };
    axes = frameOf(write.content) ?? axes;
    return { actions: [{ do: "revise", target: options.as, content: write.content, reason: options.reason } as unknown as AuthoringAction], left_out: leftOut, settled, kept };
  };
}
