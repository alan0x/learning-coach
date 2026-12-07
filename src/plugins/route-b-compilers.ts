// Route B trial (OLL decision 0032, Phase 1): a component call passes to OLL unchanged. Coach checks it first with
// OLL's own check, so a fault names its picture and the picture can be withdrawn with the lesson kept.
import { checkComponentArgs, type JsonObject } from "octos-lesson-language";
import type { CompiledVisual } from "../compiled-visual-reuse.js";
import type { LessonPlan, LessonPlanVisualContent } from "../lesson-plan.js";
import { fail, type place } from "../recipe-kit.js";
import { ROUTE_B_COMPONENTS, routeBDefinition, type RouteBComponent } from "./route-b.js";

/** The fault code of a call OLL's signature check refuses. */
export const ROUTE_B_ARGS_FAULT = "LESSON_PLAN_COMPONENT_ARGS";

/** A call's arguments, checked against the component's signature; a fault names the picture (`capability`). */
export function checkRouteBArgs(capability: RouteBComponent, args: unknown, path: string): JsonObject {
  return checkComponentArgs(routeBDefinition(capability), args, "", (at, message) => fail(ROUTE_B_ARGS_FAULT, `${path}${at.replaceAll("/", ".")}`, message, capability));
}

function compileRouteB(capability: RouteBComponent) {
  return (base: string, content: LessonPlanVisualContent, role: string, placement: ReturnType<typeof place>, _plan: LessonPlan, path: string): CompiledVisual => {
    const args = (content.parameters ?? {}) as JsonObject;
    checkRouteBArgs(capability, args, path);
    // The model's arguments as written: nothing filled in, renamed or settled here (the body settles, in OLL).
    return {
      actions: [{ do: "write", as: base, kind: "component", role, place: placement, content: { component: capability, args: structuredClone(args) } } as never],
      whole: base,
      parts: new Map(),
    };
  };
}

export const ROUTE_B_COMPILERS = Object.fromEntries(ROUTE_B_COMPONENTS.map((capability) => [capability, compileRouteB(capability)])) as {
  readonly [Name in RouteBComponent]: ReturnType<typeof compileRouteB>;
};
