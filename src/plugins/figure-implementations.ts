// Implementations on the figure (owner, 2026-12-03): a named component with inputs, whose picture and rules are written
// once, here, in the figure's own words (OLL decision 0030). The model picks one and passes its inputs by name (a leg
// of 3, a hypotenuse of 5); it writes no point, no rule and no lesson number. The program makes the slider from the
// input (`wire*`): a slider only changes an input, and it never depends on how the outline planned its numbers. Each is
// one kind: no modes. They add no drawing code: the picture goes through the figure's builder (`buildModelFigure`).
import type { LessonPlan, LessonPlanNumber } from "../lesson-plan.js";

type FigureJson = Record<string, unknown>;
type Parameters = Record<string, unknown>;
type Wired = { parameters: Parameters; records: Array<{ number?: number; reason: string; detail: string }>; added_numbers?: LessonPlanNumber[]; numbers?: number[] };

/** The most lesson numbers a lesson holds (lesson-plan.ts): past it the picture is drawn still, from the inputs. */
const LESSON_NUMBER_LIMIT = 16;
/** The sizes an input may have: a figure formula takes plain digits, and the player six decimals. */
const INPUT_SIZE = { min: 0.001, max: 1_000_000 } as const;
/** The longest unit the geometry player writes. */
const UNIT_LENGTH = 16;

/** A number as a figure formula takes it: plain digits, at most six decimals, never an exponent. */
function numeral(value: number): string {
  return String(Math.round(value * 1e6) / 1e6);
}
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

/** An input's value: a number, or a plain numeral written as text. */
export function inputNumber(value: unknown): number | undefined {
  const number = typeof value === "number" ? value : typeof value === "string" && /^\s*[-−]?\d+(?:\.\d+)?\s*$/u.test(value) ? Number(value.replace("−", "-")) : Number.NaN;
  return Number.isFinite(number) ? round6(number) : undefined;
}

/** A point's name without a note in brackets: "C(墙脚)" is C. */
function shortName(label: unknown, fallback: string): string {
  const name = typeof label === "string" ? label.replace(/[(（].*$/u, "").trim() : "";
  return name || fallback;
}

/** A unit the player can write, or none. */
function shortUnit(unit: unknown): string | undefined {
  const text = typeof unit === "string" ? unit.trim() : "";
  return text && [...text].length <= UNIT_LENGTH ? text : undefined;
}

/** The most stops a slider is given so that its start sits on a round value. */
const MOST_STOPS = 200;

/**
 * A slider's step, of 1, 0.5, 0.1, 0.05 … times a power of ten: the coarsest that gives `stops` stops over `span` and
 * that the value sits on, so the stops are round values. A value no such step holds within `MOST_STOPS` stops (1/3,
 * 1.234) takes the coarsest step all the same: its stops are then the value plus and minus whole steps.
 */
function roundStep(value: number, span: number, stops: number): number {
  let coarsest = 0;
  for (let power = Math.ceil(Math.log10(span)); power >= -6; power -= 1) for (const lead of [1, 0.5]) {
    const step = round6(lead * 10 ** power);
    if (!(step > 0) || span / step < stops) continue;
    coarsest ||= step;
    if (span / step > MOST_STOPS) return coarsest;
    if (Math.abs(value / step - Math.round(value / step)) < 1e-9) return step;
  }
  return coarsest;
}

/** A slider that starts on the input: whole steps from the input, as far as `low` and `high`. */
function sliderFrom(initial: number, low: number, high: number, stops: number, label: string, unit?: string): LessonPlanNumber {
  const step = roundStep(initial, high - low, stops);
  const min = step ? round6(initial - Math.floor((initial - low) / step + 1e-9) * step) : low;
  const max = step ? round6(initial + Math.floor((high - initial) / step + 1e-9) * step) : high;
  return { initial, min, max, label, ...(unit ? { unit } : {}), ...(step ? { student_control: { kind: "slider", step } } : {}) };
}

/**
 * The lesson numbers for a component's sliders: for each wanted number, the one the lesson already holds with the same
 * label, start and range (a reply read a second time finds its own), else a new one after the lesson's numbers.
 * Returns each wanted number's place (from 1), or undefined when the lesson cannot hold them all: all or none.
 */
function programNumbers(numbers: LessonPlan["numbers"], wanted: readonly LessonPlanNumber[]): { places: number[]; added: LessonPlanNumber[] } | undefined {
  const held = numbers ?? [];
  const added: LessonPlanNumber[] = [];
  const same = (a: LessonPlanNumber, b: LessonPlanNumber) => a.label === b.label && a.initial === b.initial && a.min === b.min && a.max === b.max && (a.unit ?? "") === (b.unit ?? "");
  const taken = new Set<number>();
  const places = wanted.map((number) => {
    const at = held.findIndex((each, index) => !taken.has(index) && same(each, number));
    if (at >= 0) { taken.add(at); return at + 1; }
    added.push(number);
    return held.length + added.length;
  });
  return held.length + added.length <= LESSON_NUMBER_LIMIT ? { places, added } : undefined;
}

const NO_ROOM = (what: string) => [{ reason: "component_input_without_slider", detail: `${what}: the lesson holds no more numbers; the picture is drawn still` }];

/** The share of the hypotenuse the moving leg may take: the triangle stays a triangle at both ends of the slider. */
export const RIGHT_TRIANGLE_LEG_SHARE = { min: 0.2, max: 0.95 } as const;

/** The right triangle's inputs as passed, or undefined when they make no triangle (the compiler says which). */
export function rightTriangleInputs(parameters: Parameters): { leg: number; hypotenuse: number } | undefined {
  const leg = inputNumber(parameters.leg), hypotenuse = inputNumber(parameters.hypotenuse);
  return leg !== undefined && hypotenuse !== undefined && leg >= INPUT_SIZE.min && hypotenuse <= INPUT_SIZE.max && leg < hypotenuse ? { leg, hypotenuse } : undefined;
}

/** The leg's slider: it starts on the leg as passed and stays inside the triangle's share of the hypotenuse. */
export function rightTriangleSlider(parameters: Parameters, inputs: { leg: number; hypotenuse: number }): LessonPlanNumber {
  const label = typeof parameters.leg_name === "string" && parameters.leg_name.trim() ? parameters.leg_name.trim()
    : `${shortName(parameters.corner_label, "C")}${shortName(parameters.leg_end_label, "A")}`;
  const low = Math.min(inputs.leg, inputs.hypotenuse * RIGHT_TRIANGLE_LEG_SHARE.min), high = Math.max(inputs.leg, inputs.hypotenuse * RIGHT_TRIANGLE_LEG_SHARE.max);
  return sliderFrom(inputs.leg, low, high, 15, label, shortUnit(parameters.length_unit));
}

/** As a reply is read: the leg's slider is made from the input, and it is the picture's one lesson number. */
export function wireRightTriangle(parameters: Parameters, numbers: LessonPlan["numbers"]): Wired {
  const inputs = rightTriangleInputs(parameters);
  if (!inputs) return { parameters, records: [], numbers: [] };
  const made = programNumbers(numbers, [rightTriangleSlider(parameters, inputs)]);
  if (!made) return { parameters, records: NO_ROOM("leg"), numbers: [] };
  return { parameters, records: [], numbers: made.places, ...(made.added.length ? { added_numbers: made.added } : {}) };
}

/**
 * A right triangle with a hypotenuse of fixed length: one leg is the input the slider changes, the other leg follows, and
 * the right angle stays right. The leg lies along the bottom from the corner, the other leg stands on the corner. The
 * two known sides show their lengths as the player computes them; the side that follows is the asked one and shows "?"
 * only. With no slider (`legNumber` undefined) the same triangle is drawn still, from the inputs.
 */
export function rightTriangleFigure(input: {
  leg: number; hypotenuse: number; legNumber?: number; unit?: string;
  labels: { corner: string; leg_end: string; other_end: string };
}): FigureJson {
  const leg = input.legNumber ? `n${input.legNumber}` : numeral(input.leg);
  return {
    frame: "plain",
    points: [
      { name: "corner", x: "0", y: "0", label: input.labels.corner },
      { name: "leg_end", x: leg, y: "0", label: input.labels.leg_end },
      { name: "other_end", x: "0", y: `sqrt(${numeral(input.hypotenuse)}^2-${leg}^2)`, label: input.labels.other_end },
    ],
    segments: [
      { from: "corner", to: "leg_end", show_length: true },
      { from: "leg_end", to: "other_end", show_length: true },
      { from: "corner", to: "other_end", label: "?" },
    ],
    polygons: [{ corners: ["corner", "leg_end", "other_end"] }],
    angles: [{ at: "corner", from: "leg_end", to: "other_end", show: "mark" }],
    ...(input.unit ? { unit: input.unit } : {}),
  };
}

/** How far past the point's own coordinate each of its sliders runs, both ways from zero. */
export const POINT_MIRROR_REACH = 3;
const reachOf = (value: number) => Math.ceil(Math.abs(value)) + POINT_MIRROR_REACH;

/** The mirror's inputs as passed, or undefined (the compiler says which is missing). */
export function pointMirrorInputs(parameters: Parameters): { x: number; y: number; axis: "x" | "y" } | undefined {
  const x = inputNumber(parameters.point_x), y = inputNumber(parameters.point_y);
  return x !== undefined && y !== undefined && Math.abs(x) <= INPUT_SIZE.max && Math.abs(y) <= INPUT_SIZE.max
    && (parameters.mirror_axis === "x" || parameters.mirror_axis === "y") ? { x, y, axis: parameters.mirror_axis } : undefined;
}

/** The point's two sliders: each starts on the coordinate as passed and runs the same way both sides of zero. */
export function pointMirrorSliders(parameters: Parameters, inputs: { x: number; y: number }): [LessonPlanNumber, LessonPlanNumber] {
  const name = shortName(parameters.point_label, "P");
  const slider = (value: number, axis: string) => sliderFrom(value, -reachOf(value), reachOf(value), 8, `${name}: ${axis}`);
  return [slider(inputs.x, "x"), slider(inputs.y, "y")];
}

/** As a reply is read: the point's two sliders are made from its coordinates as passed, x then y. */
export function wirePointMirror(parameters: Parameters, numbers: LessonPlan["numbers"]): Wired {
  const inputs = pointMirrorInputs(parameters);
  if (!inputs) return { parameters, records: [], numbers: [] };
  const made = programNumbers(numbers, pointMirrorSliders(parameters, inputs));
  if (!made) return { parameters, records: NO_ROOM("point_x, point_y"), numbers: [] };
  return { parameters, records: [], numbers: made.places, ...(made.added.length ? { added_numbers: made.added } : {}) };
}

/**
 * A point on the coordinate plane and its mirror image in the x axis or the y axis: the point's coordinates are the
 * inputs its two sliders change, the image follows, and both show their coordinates. The plane holds every place the
 * sliders reach. A coordinate with no slider stays as passed.
 */
export function pointMirrorFigure(input: {
  x: number; y: number; axis: "x" | "y"; xNumber?: number; yNumber?: number;
  labels: { point: string; image: string };
}): FigureJson {
  const x = input.xNumber ? `n${input.xNumber}` : numeral(input.x), y = input.yNumber ? `n${input.yNumber}` : numeral(input.y);
  const minus = (value: string) => (/^n\d+$/u.test(value) ? `-${value}` : numeral(-Number(value)));
  const plane = (value: number) => ({ min: numeral(-reachOf(value) - 1), max: numeral(reachOf(value) + 1) });
  return {
    frame: "coordinates",
    points: [
      { name: "point", x, y, label: input.labels.point, show_coordinates: true },
      { name: "image", x: input.axis === "y" ? minus(x) : x, y: input.axis === "x" ? minus(y) : y, label: input.labels.image, show_coordinates: true },
    ],
    segments: [{ from: "point", to: "image" }],
    x: { ...plane(input.x), label: "x" },
    y: { ...plane(input.y), label: "y" },
  };
}
