// The figure's fixed words (OLL decision 0030), on their own so the recipe table can use them without loading the
// figure's compiler (figure.ts imports the lesson plan, which imports the recipe table).
export const FIGURE_FRAMES = ["coordinates", "grid", "plain"] as const;
export const FIGURE_MOVES = ["slide", "turn", "reflect", "scale"] as const;
// What a lesson number is in the figure (decision 0030 amendment 3, step A; owner, 2026-12-02): each fills a field the
// figure already has, and Coach writes the number there (figure.ts, `wireFigureNumbers`). `angle` (step B) is the angle at
// the point given from: from the ray toward `angle_from` when written; it fills the same field as `direction`.
export const FIGURE_NUMBER_MEANINGS = ["x", "y", "distance", "direction", "angle", "slide_x", "slide_y", "turn", "scale", "step"] as const;
