import { MATH_PLUGIN } from "./math.js";
import { PHYSICS_PLUGIN } from "./physics.js";
import { SHARED_PLUGIN } from "./shared.js";
import { CHEMISTRY_PLUGIN } from "./chemistry.js";
import { BIOLOGY_PLUGIN } from "./biology.js";
import { EARTH_SPACE_PLUGIN } from "./earth-space.js";
import type { CoachSubjectPlugin, PromptSlot } from "./types.js";
import { ROUTE_B_COMPONENTS, routeBEnabled, routeBPlugin, routeBRecipe, routeBSchemaProperties, type RouteBComponent } from "./route-b.js";

export type { CoachSubjectPlugin, PromptSlot } from "./types.js";
export { MATH_PLUGIN, PHYSICS_PLUGIN, CHEMISTRY_PLUGIN, BIOLOGY_PLUGIN, EARTH_SPACE_PLUGIN, SHARED_PLUGIN };

/** Installed plugins, in the order their prompt sentences are joined. */
export const INSTALLED_PLUGINS: readonly CoachSubjectPlugin[] = [
  MATH_PLUGIN, PHYSICS_PLUGIN, CHEMISTRY_PLUGIN, BIOLOGY_PLUGIN, EARTH_SPACE_PLUGIN, SHARED_PLUGIN,
];

const ALL_RECIPES = { ...MATH_PLUGIN.recipes, ...PHYSICS_PLUGIN.recipes, ...SHARED_PLUGIN.recipes };
type AllRecipes = typeof ALL_RECIPES;

/**
 * The order recipes appear in provider schemas and in the model's recipe
 * catalog. It is the order before plugins existed, so every request stays
 * byte-identical (test/request-hashes.test.mjs). Changing it changes requests.
 */
export const RECIPE_CATALOG_ORDER = [
  "function_plot",
  "unit_circle_projection",
  "circle_polygon_bounds",
  "circle_and_arc",
  "spring_and_mass",
  "function_surface_with_section",
  "implicit_surface_with_section",
  "coordinate_circle",
  "rectangle_unit_square_array",
  "geometric_rearrangement",
  "circle_area_rearrangement",
  "process_diagram",
  // Number line (OLL decision 0013) and its question types (0016): adopted 2026-11-12 after the gate on
  // the rewritten cards passed (Coach docs/TRIAL_RECIPE_SPEED_NUMBER_LINE_2026-11-11.md, runs 11 and 11b).
  // They stay last, where the gate measured them.
  "number_line",
  "number_line_compare",
  "number_line_solution",
  "number_line_rounding",
  // Number line in steps (OLL decision 0017 §2): adopted by the owner on 2026-11-15 after the reduced trial
  // (Coach docs/PLOT_TRIAL_2026-11-15.md), ahead of the combined speed gate. Last, where the trial put it.
  "number_line_steps",
  // 3D solids (OLL decision 0019, as amended by 0020): adopted 2026-11-18 after the revised speed gate passed
  // at 80 pairs (Coach docs/SOLIDS_PROBE_2026-11-17.md, gates 1–1e). Last, where the gate measured it. It
  // retired cube_with_section (owner, 2026-11-17): that recipe stays defined, so old lessons keep their
  // meaning, but it is no longer offered.
  "solid_3d",
  // The trading mat (OLL decision 0023): adopted by the owner on 2026-11-25 after three objective checks of
  // the 33 development cases and the fix that withdraws a picture instead of losing the lesson (Coach #170),
  // ahead of a speed gate. Last, where the checks offered it.
  "base_ten_trade",
  // The place-value chart (OLL decision 0025): adopted by the owner on 2026-11-26 after objective check 1 of
  // the 21 development cases and the pull-apart fix (Coach #177). Last, where the check offered it.
  "place_value_chart",
  // The four place-value cards (OLL decisions 0026 to 0029): adopted by the owner on 2026-11-29 after the explicit-input
  // redesign (three-cards-explicit-contract.md), the paid run and its rerun (review-4, review-5) and review 6. Last,
  // in the order the trial offered them. A lesson is offered them only when Jev's scores pick them (COMPONENT_PICK_MAX).
  "place_value_trade",
  "make_ten",
  "place_value_times_ten",
  "place_value_compare",
  // The figure, the geometry drawing component (OLL decision 0030; Learn docs/INSTRUMENT_PLAN.md phase 1): adopted by the
  // owner on 2026-12-03 after five paid runs on its 8 example questions and the owner's reviews ("I approve enabling the
  // geometry drawing component by default"). Last, where the runs offered it.
  "figure",
  // The two components built on the figure (the third track: a named component with inputs; figure-implementations.ts):
  // adopted by the owner on 2026-12-04 ("Enable both components by default"), after paid run 6 and the owner's reply to
  // its result (2026-12-03: its two open problems left unresolved for now). Last, after the figure, in the order the trial offered them. A lesson is offered them only when Jev's scores pick
  // them (their Jev lines: OLL 7b9da49).
  "right_triangle_leg",
  "point_mirror_in_axis",
] as const satisfies readonly (keyof AllRecipes)[];

/**
 * Recipes no longer offered: a newer recipe covers what they showed. They stay defined so their code and
 * tests remain readable; nothing offers or compiles them. cube_with_section: retired when solid_3d switched
 * on (owner, 2026-11-17; switch-on 2026-11-18).
 */
export const RETIRED_RECIPES = ["cube_with_section"] as const satisfies readonly (keyof AllRecipes)[];

/**
 * Recipes that are built and tested but not yet offered in AI lessons. A new
 * recipe changes every provider request, so it joins the catalog only after
 * it passes the speed gate (decision E5). Until then a measurement run
 * offers it by naming it in LEARNING_COACH_TRIAL_RECIPES (comma-separated);
 * a trial recipe goes after the catalog.
 */
export const TRIAL_RECIPES = ["constant_speed_motion", "fraction_model"] as const satisfies readonly (keyof AllRecipes)[];

/** The trial recipes a comma-separated list names, in TRIAL_RECIPES order. */
export function enabledTrialRecipes(list: string | undefined): Array<typeof TRIAL_RECIPES[number]> {
  const named = new Set((list ?? "").split(",").map((name) => name.trim()).filter(Boolean));
  return TRIAL_RECIPES.filter((name) => named.has(name));
}

const processEnvironment = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;

/**
 * Catalog recipes a trial recipe retires while it is offered, so a measurement run sees the catalog as it
 * will be at switch-on. (solid_3d retired cube_with_section this way until it switched on, 2026-11-18.)
 */
export const TRIAL_RETIRES: Readonly<Partial<Record<typeof TRIAL_RECIPES[number], readonly (typeof RECIPE_CATALOG_ORDER[number])[]>>> = {};

/** The catalog with the named trial recipes offered, and what they retire left out. */
export function offeredRecipes(trials: ReadonlyArray<typeof TRIAL_RECIPES[number]>): Array<typeof RECIPE_CATALOG_ORDER[number] | typeof TRIAL_RECIPES[number]> {
  const retired = new Set<string>(trials.flatMap((name) => TRIAL_RETIRES[name] ?? []));
  return [...RECIPE_CATALOG_ORDER.filter((name) => !retired.has(name)), ...trials];
}

/**
 * Route B (OLL decision 0032) is on by default since Phase 2A (owner, 2026-12-06): its components are offered beside the
 * legacy catalog, and each lesson uses one protocol (pickComponentsByProtocol), so the old and new protocols never meet
 * in one request (the owner's question 4). LEARNING_COACH_ROUTE_B=0 is the kill switch: no route B component is offered
 * and every request and offer is as before Phase 2A.
 */
export const ROUTE_B_ON = routeBEnabled(processEnvironment?.LEARNING_COACH_ROUTE_B);

/**
 * Legacy recipes route B retires while it is on (Phase 2B-5, OLL decision 0039 §1, owner 2026-12-09 decision 2(a)): their
 * questions go to number_line_steps, number_line_skips and number_line_points. Jev is no longer asked about them (OLL's
 * question drops their lines), and a score for one (an old recorded score set) is not offered: componentScopeFor leaves
 * them out of the legacy family. They stay in the registry and compile, so lessons that use them keep their meaning; with
 * the kill switch (LEARNING_COACH_ROUTE_B=0) they are offered as before.
 */
export const ROUTE_B_RETIRES = ["number_line", "number_line_compare"] as const satisfies readonly (keyof AllRecipes)[];

type RegistryName = typeof RECIPE_CATALOG_ORDER[number] | typeof TRIAL_RECIPES[number];

/**
 * The legacy recipes offered, in catalog order: the catalog, and the trial recipes LEARNING_COACH_TRIAL_RECIPES names.
 * A lesson of the legacy protocol is offered the few of these Jev picks.
 */
export const OFFERED_RECIPES: ReadonlyArray<RegistryName> = offeredRecipes(enabledTrialRecipes(processEnvironment?.LEARNING_COACH_TRIAL_RECIPES));

/** The route B components offered: both pilots unless the kill switch is set. A route B lesson is offered the few Jev picks. */
export const ROUTE_B_OFFERED: readonly RouteBComponent[] = ROUTE_B_ON ? [...ROUTE_B_COMPONENTS] : [];

/** Both families in one registry: the legacy recipes, then the route B components. A request offers one family. */
export const PLUGIN_RECIPE_REGISTRY = Object.fromEntries(
  [...OFFERED_RECIPES, ...ROUTE_B_OFFERED].map((name) => [name, (ROUTE_B_COMPONENTS as readonly string[]).includes(name) ? routeBRecipe(name as RouteBComponent) : ALL_RECIPES[name as RegistryName]]),
) as { readonly [Name in RegistryName]: AllRecipes[Name] } & { readonly [Name in RouteBComponent]: ReturnType<typeof routeBRecipe> };

/** The plugin that owns each recipe; a route B component's is the OLL plugin that ships it. */
export const RECIPE_PLUGIN = Object.fromEntries([
  ...INSTALLED_PLUGINS.flatMap((plugin) => Object.keys(plugin.recipes).map((name) => [name, plugin.manifest.id])),
  ...(ROUTE_B_ON ? ROUTE_B_COMPONENTS.map((name) => [name, routeBPlugin(name)]) : []),
]) as Record<typeof RECIPE_CATALOG_ORDER[number] | RouteBComponent, string>;

/** Provider-schema properties per recipe, from the plugin that owns it; a route B component's from its signature. */
export const RECIPE_SCHEMA_PROPERTIES: Readonly<Record<string, Readonly<Record<string, unknown>>>> = Object.assign(
  {}, ...INSTALLED_PLUGINS.map((plugin) => plugin.schema_properties),
  ...(ROUTE_B_ON ? ROUTE_B_COMPONENTS.map((name) => ({ [name]: routeBSchemaProperties(name) })) : []),
);

/**
 * The order of visual parameter properties in provider schemas: the order
 * before plugins existed, so every schema stays byte-identical. A property no
 * entry lists goes after these, in the order the recipes declare it.
 */
export const SCHEMA_PROPERTY_ORDER = [
  "title", "projection", "x_label", "y_label", "formulas", "sample_x_numbers", "points",
  "expression", "section_axis", "section_value", "level", "radius", "angle",
  "radius_expression", "center_x", "center_y", "construction", "leg_a", "leg_b", "steps", "speed", "label_style", "relation", "place",
  "marks", "pieces",
  // The 3D solids trial recipe (decision 0019); last, so requests without it keep their order.
  "solids", "join", "show", "interaction",
  // The fraction model trial recipe (decision 0021); last, so requests without it keep their order.
  "fractions", "fraction_shape", "fraction_view", "split_each_part",
  // The place-value chart trial recipe (decision 0025); last, so requests without it keep their order.
  "given",
  // The place-value trade card's question (decision 0026; owner, 2026-11-28); last, so requests without it keep their order.
  "place_value_trade_question",
  // The times-ten card's question (owner, 2026-11-28); last, so requests without it keep their order.
  "times_ten_question",
  // The make-ten card's question (owner, 2026-11-28); last, so requests without it keep their order.
  "make_ten_question",
  // The compare card's question (owner, 2026-11-28); last, so requests without it keep their order.
  "place_value_compare_question",
  // The figure recipe (OLL decision 0030; instrument plan phase 1; a trial until 2026-12-03); last, so requests without it keep their order.
  "figure",
  // The implementations on the figure (owner, 2026-12-03; trials until 2026-12-04); last, so requests without them keep their order.
  "leg", "hypotenuse", "length_unit", "corner_label", "leg_end_label", "other_end_label", "point_x", "point_y", "mirror_axis", "point_label", "image_label",
] as const;

/** One prompt bullet: its core text and the installed plugins' sentences, or "" when empty. */
export function promptSlot(slot: PromptSlot, core = "", plugins: readonly CoachSubjectPlugin[] = INSTALLED_PLUGINS): string {
  const text = core + plugins.map((plugin) => plugin.prompt_rules[slot] ?? "").join("");
  return text ? `- ${text}` : "";
}
