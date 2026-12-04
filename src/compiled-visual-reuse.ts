import type { AuthoringAction, AuthoringLesson } from "octos-lesson-language";

export interface CompiledVisual {
  actions: AuthoringAction[];
  whole: string;
  primaryScene?: string;
  parts: Map<string, string>;
  /** Program decisions worth logging, such as a replaced model viewport. */
  adjustments?: Array<{ reason: string; detail: string }>;
  /**
   * Lesson variables the visual creates itself, for a slider whose range only the geometry decides
   * (a solid's cut or net, decision 0019 as amended by 0020). They follow the plan's numbers.
   */
  variables?: Array<{ as: string; initial: number; min: number; max: number; label: string; control?: { kind: "slider"; step: number } }>;
  /**
   * A figure's later parts (decision 0030 amendment 1): the revision that adds a moment's `parts` to it, with every part
   * added before, keeping its bindings. Each call adds to the figure as it now stands.
   */
  /** Parts a later moment adds; `left_out` names each added part the figure could not hold, recorded (amendment 3). */
  adder?: (parts: Record<string, unknown>, path: string) => { actions: AuthoringAction[]; left_out: string[]; settled?: string[]; kept?: Record<string, unknown[]> };
  /**
   * For a visual whose numbers change only by its own rules (hook `number_moves`; the trading mat): how the
   * card plays a change as actions, and how "bring this number to a value" becomes the learner's task on it.
   */
  mover?: {
    /**
     * The card binds none of its lesson numbers: it reads them and binds variables of its own (the place-value
     * chart, whose number is in thousandths). Such numbers are not declared in the lesson, which holds at most
     * 16 variables (OLL), so a chart's own variables have the room.
     */
    unbound?: boolean;
    /** The visual's lesson numbers, in its number order. */
    numbers: number[];
    /**
     * Actions the card plays right after it is written, and again after a replay resets its variables, so it shows
     * the state the mover starts from (a place-value chart to build that its own section never builds: OLL refuses a
     * build chart written already holding its number, so it is written empty and filled at once).
     */
    opening?: AuthoringAction[];
    /** `room` is how many actions the moment can still hold (OLL allows 24 in a beat). */
    play(steps: ReadonlyArray<{ position: number; from: number[]; to: number[] }>, room: number): AuthoringAction[];
    /** `end` is the card's state when the lesson ends (a task whose value the lesson's start already shows starts there). */
    /** `words` are the task's prompt and hints, as the model wrote them (a card whose task must not write its answer reads them). */
    /** `drop` removes only this task (recorded with `reason`, default nothing_to_do_on_card); `refuse` asks again. */
    /** `then` are tasks the card adds after it (the place-value chart's row of parts), each with its own prompt. */
    task(position: number, value: number, end: readonly number[], words?: readonly string[]):
      { task: Record<string, unknown>; then?: Array<Record<string, unknown>> } | { drop: string; reason?: string } | { refuse: string };
  };
  /**
   * A card moved by targets on it, never by lesson numbers (`card_move`; the times-ten card, owner 2026-11-28): its
   * demonstration's steps (0 is the start), the actions that move it forward from one step to another, the variables
   * a replay of it resets, and its practice from the stated fields (absent on a card that takes none: a second card).
   */
  card?: {
    steps: number;
    /** The step a target reaches from step `at` (never back; a replay is the start again). */
    stepOf(at: number, target: string): number;
    play(from: number, to: number): AuthoringAction[];
    replay: string[];
    /**
     * A target the card has reached by the lesson's end (the data chart's line of best fit, held back for its own move):
     * a lesson that never moves it there plays it after the last moment's speech, recorded. Absent on every other card.
     */
    finish?: string;
    /**
     * `words` are the goal and hints (never the praise, which shows on the practice's last step). `praiseFault` reads the
     * model's praise in the card's own terms: why it states something false (the praise alone goes), or undefined.
     */
    practice?(fields: Record<string, unknown>, words: readonly string[]):
      { task: Record<string, unknown>; then?: Array<Record<string, unknown>>; praiseFault?(praise: string): string | undefined } | { drop: string; reason?: string };
  };
}


interface RenderedVisual {
  node: string;
  content: Record<string, unknown>;
  signature?: ReturnType<typeof cardIdentity>;
}

/** Stable, conservative identity of program-produced cards, independent of component names. */
function cardIdentity(kind: string, content: Record<string, unknown>) {
  const fragments = new Map<string, string>();
  const collect = (value: unknown) => {
    if (Array.isArray(value)) { value.forEach(collect); return; }
    if (!value || typeof value !== "object") return;
    const record = value as Record<string, unknown>;
    if (typeof record.as === "string" && !fragments.has(record.as)) fragments.set(record.as, `part-${fragments.size}`);
    Object.values(record).forEach(collect);
  };
  collect(content);
  const localReference = (value: string) => {
    const [head, ...tail] = value.split(".");
    return [fragments.get(head) ?? head, ...tail].join(".");
  };
  const normalize = (value: unknown, key = "", path = ""): unknown => {
    if (typeof value === "string") {
      if (key === "expression") return value.replace(/\s+/gu, "");
      if (["as", "target", "from", "to", "center"].includes(key)) return localReference(value);
      // Coordinate names are notation; dimensional axis labels are retained.
      if (kind === "plot" && path.startsWith("axes.") && key === "label" && ["x", "y", "θ"].includes(value)) return "coordinate";
      return value;
    }
    if (Array.isArray(value)) return value.map(child => normalize(child, key, path));
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .filter(([name]) => {
        if (!path && name === "title") return false;
        // View ranges/styles are presentation. Keep all extra curves, points,
        // measurements, units, bindings and interaction settings in the identity.
        if (kind === "plot") {
          if (path.startsWith("axes.") && ["min", "max", "ticks"].includes(name)) return false;
          if (path === "axes" && ["equal_scale", "layout", "follow_samples"].includes(name)) return false;
          if (path === "curves" && name === "holes") return false;
          if ((path === "curves" || path === "points") && ["label", "color"].includes(name)) return false;
        }
        // Hiding a value while it is undefined changes only where the earlier card, already on the board, has
        // no value either (a sample point at a pole); a composite's own moving point does not set it (plan 6e).
        if (path === "bindings" && name === "hide_when_undefined") return false;
        return true;
      })
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, child]) => [name, normalize(child, name, path ? `${path}.${name}` : name)]));
  };
  return { identity: JSON.stringify([kind, normalize(content)]), fragments };
}

/** Course-local registry. Reuse does not erase the surrounding composite or its relationships. */
export class CompiledVisualRegistry {
  private readonly cards = new Map<string, RenderedVisual[]>();

  reuse(visual: CompiledVisual): CompiledVisual {
    // A figure that later moments add parts to (`adder`) is always its own card (review of #228): drawn as a focus on an
    // earlier identical card it would lose its additions, and the earlier card would be revised under it.
    if (visual.adder) return visual;
    if (this.cards.size === 0) {
      for (const action of visual.actions) {
        if (action.do !== "write" || !["plot", "geometry", "scene3d", "diagram"].includes(action.kind)) continue;
        const cards = this.cards.get(action.kind) ?? [];
        cards.push({ node: action.as, content: action.content as Record<string, unknown> });
        this.cards.set(action.kind, cards);
      }
      return visual;
    }
    const aliases = new Map<string, string>();
    const reused = new Set<string>();
    const pending: Array<[string, RenderedVisual]> = [];
    for (const action of visual.actions) {
      if (action.do !== "write" || !["plot", "geometry", "scene3d", "diagram"].includes(action.kind)) continue;
      const priorCards = this.cards.get(action.kind) ?? [];
      const content = action.content as Record<string, unknown>;
      // The first card of a kind has nothing to match. Defer its identity work
      // until another component produces that kind, keeping first playback fast.
      const signature = priorCards.length ? cardIdentity(action.kind, content) : undefined;
      const existing = signature ? priorCards.find(card => {
        card.signature ??= cardIdentity(action.kind, card.content);
        return card.signature.identity === signature.identity;
      }) : undefined;
      if (existing && signature) {
        reused.add(action.as);
        aliases.set(action.as, existing.node);
        const oldFragments = new Map([...existing.signature!.fragments].map(([name, canonical]) => [canonical, name]));
        for (const [name, canonical] of signature.fragments) aliases.set(`${action.as}#${name}`, `${existing.node}#${oldFragments.get(canonical)!}`);
      } else pending.push([action.kind, { node: action.as, content, signature }]);
    }
    for (const [kind, card] of pending) {
      const cards = this.cards.get(kind) ?? [];
      cards.push(card);
      this.cards.set(kind, cards);
    }
    if (!reused.size) return visual;
    const reference = (value: string) => aliases.get(value) ?? value;
    const remap = (value: unknown, key = ""): unknown => {
      if (typeof value === "string") return ["target", "targets", "from", "to", "anchor", "members"].includes(key) ? reference(value) : value;
      if (Array.isArray(value)) return value.map(child => remap(child, key));
      if (!value || typeof value !== "object") return value;
      return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([name, child]) => [name, remap(child, name)]));
    };
    return {
      actions: visual.actions.map(action => action.do === "write" && reused.has(action.as)
        ? { do: "focus" as const, targets: [reference(action.as)], intent: "继续观察已有的同一画面" }
        : remap(action) as AuthoringAction),
      whole: reference(visual.whole),
      ...(visual.primaryScene ? { primaryScene: reference(visual.primaryScene) } : {}),
      parts: new Map([...visual.parts].map(([name, target]) => [name, reference(target)])),
      // A visual's own slider goes with its card: kept when the card is written, dropped when an earlier
      // identical card is shown instead (that card's slider is already in the lesson).
      ...(visual.variables && !visual.actions.some(action => action.do === "write" && reused.has(action.as)) ? { variables: visual.variables } : {}),
      ...(visual.mover ? { mover: visual.mover } : {}),
    };
  }
}
