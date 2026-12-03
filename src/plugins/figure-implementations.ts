// Implementations on the figure (owner, 2026-12-03): a named component with inputs, whose picture and rules are written
// once, here, in the figure's own words (OLL decision 0030). The model picks one and passes numbers; it writes no point
// and no rule, and a slider only changes an input. Each is one kind: no modes. They add no drawing code: the picture
// goes through the figure's builder like any figure (`buildModelFigure`).
import type { LessonPlan, LessonPlanVisualContent } from "../lesson-plan.js";

type FigureJson = Record<string, unknown>;
type NumberDefinition = NonNullable<LessonPlan["numbers"]>[number];

/** A number as a figure formula takes it: plain digits, at most six decimals, never an exponent. */
function numeral(value: number): string {
  return String(Math.round(value * 1e6) / 1e6);
}

/** The share of the hypotenuse the moving leg may take: the triangle stays a triangle at both ends of the slider. */
export const RIGHT_TRIANGLE_LEG_SHARE = { min: 0.1, max: 0.95 } as const;

/**
 * A right triangle with a hypotenuse of fixed length: one leg is the lesson number, the other leg follows, and the right
 * angle stays right. The leg lies along the bottom from the corner, the other leg stands on the corner. The two known
 * sides show their lengths as the player computes them; the side that follows is the asked one and shows "?" only.
 */
export function rightTriangleFigure(input: {
  leg: number; hypotenuse: number; unit?: string;
  labels: { corner: string; leg_end: string; other_end: string };
}): FigureJson {
  const n = `n${input.leg}`;
  return {
    frame: "plain",
    points: [
      { name: "corner", x: "0", y: "0", label: input.labels.corner },
      { name: "leg_end", x: n, y: "0", label: input.labels.leg_end },
      { name: "other_end", x: "0", y: `sqrt(${numeral(input.hypotenuse * input.hypotenuse)}-${n}^2)`, label: input.labels.other_end },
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

/** The leg's range the triangle allows: inside the hypotenuse's share, keeping what the lesson planned where it fits. */
export function fitRightTriangleLeg(definition: NumberDefinition, hypotenuse: number): void {
  if (!(hypotenuse > 0)) return;
  const allowed = { min: hypotenuse * RIGHT_TRIANGLE_LEG_SHARE.min, max: hypotenuse * RIGHT_TRIANGLE_LEG_SHARE.max };
  // A starting value the triangle cannot have is left as written: the compiler says so (it is the question's own number).
  if (!(definition.initial > 0 && definition.initial < hypotenuse)) return;
  let min = Math.max(definition.min, allowed.min);
  let max = Math.min(definition.max, allowed.max);
  if (!(min < max)) { min = allowed.min; max = allowed.max; }
  definition.min = Math.min(min, definition.initial);
  definition.max = Math.max(max, definition.initial);
}

/**
 * A point on the coordinate plane and its mirror image in the x axis or the y axis: the point's coordinates are the two
 * lesson numbers, the image follows, and both show their coordinates. The plane holds every place the sliders reach.
 */
export function pointMirrorFigure(input: {
  x: number; y: number; axis: "x" | "y";
  labels: { point: string; image: string };
  ranges: { x: { min: number; max: number }; y: { min: number; max: number } };
}): FigureJson {
  const x = `n${input.x}`, y = `n${input.y}`;
  // The mirrored coordinate runs both ways from the axis; the other one keeps the axis in view.
  const both = (range: { min: number; max: number }) => { const reach = Math.ceil(Math.max(Math.abs(range.min), Math.abs(range.max))) + 1; return { min: -reach, max: reach }; };
  const withAxis = (range: { min: number; max: number }) => ({ min: Math.floor(Math.min(range.min, 0)) - 1, max: Math.ceil(Math.max(range.max, 0)) + 1 });
  const xs = input.axis === "y" ? both(input.ranges.x) : withAxis(input.ranges.x);
  const ys = input.axis === "x" ? both(input.ranges.y) : withAxis(input.ranges.y);
  return {
    frame: "coordinates",
    points: [
      { name: "point", x, y, label: input.labels.point, show_coordinates: true },
      { name: "image", x: input.axis === "y" ? `-${x}` : x, y: input.axis === "x" ? `-${y}` : y, label: input.labels.image, show_coordinates: true },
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

/** The right triangle's hypotenuse as the model passed it, or undefined. */
export function hypotenuseOf(content: LessonPlanVisualContent): number | undefined {
  const value = (content.parameters as Record<string, unknown> | undefined)?.hypotenuse;
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}
