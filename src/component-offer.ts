// The components a lesson is offered from Jev's scores (Phase 2A, owner 2026-12-06): one protocol per lesson, chosen by
// Jev's highest-scored line (pickComponentsByProtocol). The legacy catalog and the route B components are the two
// families; with the kill switch (LEARNING_COACH_ROUTE_B=0) there is no route B family and the offer is pickComponents's
// over the legacy catalog, as before Phase 2A.
import { pickComponents, pickComponentsByProtocol, type ComponentScope, type ComponentScores, type ProtocolScope } from "./component-scope.js";
import { OFFERED_RECIPES, ROUTE_B_OFFERED } from "./plugins/index.js";
import { ROUTE_B_NAMES } from "./plugins/route-b.js";

export function componentScopeFor(scores: ComponentScores): ComponentScope | ProtocolScope {
  if (!ROUTE_B_OFFERED.length) return pickComponents(scores, OFFERED_RECIPES);
  return pickComponentsByProtocol(
    scores,
    { name: "legacy", components: OFFERED_RECIPES.map((component) => ({ component, line: component })) },
    { name: "route_b", components: ROUTE_B_OFFERED.map((component) => ({ component, line: ROUTE_B_NAMES[component] })) },
  );
}
