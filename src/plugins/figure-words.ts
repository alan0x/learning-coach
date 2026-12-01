// The figure's fixed words (OLL decision 0030), on their own so the recipe table can use them without loading the
// figure's compiler (figure.ts imports the lesson plan, which imports the recipe table).
export const FIGURE_FRAMES = ["coordinates", "grid", "plain"] as const;
export const FIGURE_MOVES = ["slide", "turn", "reflect", "scale"] as const;
