// Implementations on the figure (owner, 2026-12-03): a named component with inputs, whose picture and rules are written
// once, here, in the figure's own words (OLL decision 0030). The model picks one and passes its inputs; it writes no
// point and no rule. An input takes a lesson number the way the other slider components do (circle_and_arc's angle and
// radius): the component lists its numbers by name, the lesson plans one for each, and that number is the slider. The
// same input is also a parameter of the same name: with a number bound the picture moves from the number's start, and
// with none it is drawn still from the parameter. Each is one kind: no modes. They add no drawing code: the picture goes
// through the figure's builder like any figure (`buildModelFigure`).
import type { LessonPlan } from "../lesson-plan.js";

type FigureJson = Record<string, unknown>;
type NumberDefinition = NonNullable<LessonPlan["numbers"]>[number];

/**
 * The sizes an input may have: a figure formula takes plain digits, read to six decimals. A value outside is refused
 * with the fact, as no school picture has one.
 */
export const INPUT_SIZE = { min: 0.001, max: 1_000_000 } as const;
/** The longest unit the geometry player writes. */
const UNIT_LENGTH = 16;

/** A value as a figure formula reads it: to six decimals. What is checked is what is drawn. */
export function sixDecimals(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/** A number as a figure formula takes it: plain digits, at most six decimals, never an exponent. */
function numeral(value: number): string {
  return String(sixDecimals(value));
}

/** A unit the player can write (its limit counts UTF-16 units), or none. */
export function shortUnit(unit: unknown): string | undefined {
  const text = typeof unit === "string" ? unit.trim() : "";
  return text && text.length <= UNIT_LENGTH ? text : undefined;
}

/**
 * The share of the hypotenuse the moving leg may take: the triangle stays a triangle at both ends of the slider. Below
 * a fifth it is a sliver: the "?" on the asked leg touches the hypotenuse (measured in a browser at a tenth).
 */
export const RIGHT_TRIANGLE_LEG_SHARE = { min: 0.2, max: 0.95 } as const;

/**
 * A right triangle with a hypotenuse of fixed length: one leg is the input, the other leg follows, and the right angle
 * stays right. The leg lies along the bottom from the corner, the other leg stands on the corner. The two known sides
 * show their lengths as the player computes them; the side that follows is the asked one and shows "?" only. With a
 * lesson number (`legNumber`) the leg is that number; with none the same triangle is drawn still, from `leg`.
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
      // The hypotenuse is squared by the player, not here: a rounded square would change its length.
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

/**
 * The leg's range the triangle allows: inside the hypotenuse's share, keeping what the lesson planned where it fits and
 * never leaving out the leg's own start; none when the number is left as written. Taking it twice changes nothing.
 */
export function rightTriangleLegRange(definition: Pick<NumberDefinition, "initial" | "min" | "max">, hypotenuse: number): { min: number; max: number } | undefined {
  if (!(hypotenuse > 0)) return undefined;
  // A start the triangle cannot have is left as written (it is the question's own number): the compiler refuses one at
  // or past the hypotenuse; one at or below zero is raised by the rule every positive number has, as a radius is.
  if (!(definition.initial > 0 && definition.initial < hypotenuse)) return undefined;
  const allowed = { min: hypotenuse * RIGHT_TRIANGLE_LEG_SHARE.min, max: hypotenuse * RIGHT_TRIANGLE_LEG_SHARE.max };
  let min = Math.max(definition.min, allowed.min);
  let max = Math.min(definition.max, allowed.max);
  if (!(min < max)) { min = allowed.min; max = allowed.max; }
  return { min: Math.min(min, definition.initial), max: Math.max(max, definition.initial) };
}

/** The least share of its hypotenuse a later triangle's leg may have on a slider it did not set. */
export const LATER_TRIANGLE_LEG_SHARE_MIN = 0.1;

/**
 * Whether a triangle may move with a slider whose range is already set (an earlier triangle fitted it, or an earlier
 * section shows it): every value of the range is a triangle of this hypotenuse, up to the same top share as a
 * triangle's own range (or the slider's start, which is never left out). Its low floor is a tenth of the hypotenuse,
 * not a triangle's own fifth: between the two the triangle is thin and its "?" touches the hypotenuse, which the owner
 * accepted for a comparison over a lesson that stops; under a tenth it is a needle with crowded labels, and the owner
 * chose to draw it still (2026-12-03, seen at a thirtieth). The tenth is met within a millionth, the picture's own
 * precision: a slider from 0.3 keeps a hypotenuse of 3 (3 * 0.1 is not 0.3 in floats), and one from 1.0000025 keeps a
 * hypotenuse of 10.000025 (Codex review of #240, round 2: rounding each side had drawn that one still).
 * The slider must also be one the rule for every positive number leaves as it is (its least value at least a
 * thousandth of its greatest, its step the range over 200): that rule runs on every bound triangle, and a slider it
 * would change is one this triangle cannot keep.
 */
export function keepsShownRange(definition: Pick<NumberDefinition, "initial" | "min" | "max" | "student_control">, hypotenuse: number): boolean {
  // A control with no step written gets one from that rule, which is a change too.
  const control = definition.student_control;
  return definition.min > 0 && definition.initial < hypotenuse
    && definition.min >= hypotenuse * LATER_TRIANGLE_LEG_SHARE_MIN - 1e-6
    && definition.max <= Math.max(hypotenuse * RIGHT_TRIANGLE_LEG_SHARE.max, definition.initial)
    && definition.min >= Math.max(1e-6, definition.max / 1_000)
    && (!control || control.step === (definition.max - definition.min) / 200);
}

/**
 * What the range step decided for a later triangle on a slider that is already set (math-hooks `fit_numbers`), kept
 * for the compile step's record: it kept the shown range where its own would differ, or it is drawn still.
 */
export const LATER_TRIANGLE = new WeakMap<object, { reason: "triangle_keeps_shown_range" | "triangle_drawn_still"; detail: string }>();

/** One coordinate of the mirrored point: a lesson number with its range, or the value passed. */
export type MirrorCoordinate = { number: number; min: number; max: number } | { value: number };

/**
 * A point on the coordinate plane and its mirror image in the x axis or the y axis: the point's coordinates are the
 * inputs, the image follows, and both show their coordinates. A coordinate with a lesson number moves with it; one with
 * none stays as passed. The plane holds every place the sliders reach.
 */
export function pointMirrorFigure(input: {
  x: MirrorCoordinate; y: MirrorCoordinate; axis: "x" | "y";
  labels: { point: string; image: string };
}): FigureJson {
  const written = (coordinate: MirrorCoordinate) => ("number" in coordinate ? `n${coordinate.number}` : numeral(coordinate.value));
  // The image's fixed coordinate is the written one with its sign changed: rounded once, so 0.0000005 does not become
  // 0.000001 on one side and 0 on the other.
  const minus = (coordinate: MirrorCoordinate) => ("number" in coordinate ? `-n${coordinate.number}` : numeral(-sixDecimals(coordinate.value)));
  const reach = (coordinate: MirrorCoordinate) => ("number" in coordinate ? { min: coordinate.min, max: coordinate.max } : { min: coordinate.value, max: coordinate.value });
  // The mirrored coordinate runs both ways from the axis; the other one keeps the axis in view.
  const both = (range: { min: number; max: number }) => { const far = Math.ceil(Math.max(Math.abs(range.min), Math.abs(range.max))) + 1; return { min: -far, max: far }; };
  const withAxis = (range: { min: number; max: number }) => ({ min: Math.floor(Math.min(range.min, 0)) - 1, max: Math.ceil(Math.max(range.max, 0)) + 1 });
  const xs = input.axis === "y" ? both(reach(input.x)) : withAxis(reach(input.x));
  const ys = input.axis === "x" ? both(reach(input.y)) : withAxis(reach(input.y));
  return {
    frame: "coordinates",
    points: [
      { name: "point", x: written(input.x), y: written(input.y), label: input.labels.point, show_coordinates: true },
      { name: "image", x: input.axis === "y" ? minus(input.x) : written(input.x), y: input.axis === "x" ? minus(input.y) : written(input.y), label: input.labels.image, show_coordinates: true },
    ],
    segments: [{ from: "point", to: "image" }],
    x: { min: numeral(xs.min), max: numeral(xs.max), label: "x" },
    y: { min: numeral(ys.min), max: numeral(ys.max), label: "y" },
  };
}

/**
 * The lesson numbers an implementation takes when the lesson planned exactly as many as it has inputs: they are its
 * inputs, in the order the outline request gives (`visual_recipes` numbers). Any other count leaves the model's own list.
 */
export function inputsInOrder(inputs: number, numberCount: number): number[] {
  return numberCount === inputs ? Array.from({ length: inputs }, (_, index) => index + 1) : [];
}

/** A parameter's value when it is a number a figure formula can write. */
export function inputValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
