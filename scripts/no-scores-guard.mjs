// Since Coach 0.30.0 (2026-11-29, the four place-value cards on by default) a lesson whose input carries neither
// `component_scores` nor `component_scores_unavailable` is offered no component (plain board writing), and a library
// call without `offered_recipes` offers every recipe, a first request past the provider's schema budget (about 16 KB).
// A script that measures lessons without Jev scores would pay for board-only lessons or refused requests, so it stops
// before any model call. eval-math-expressiveness.mjs --jev-profile is the measurement path with scores; give a script
// its own scores (or an explicit offer) before running it again.
import { pathToFileURL } from "node:url";

/** Stops when `moduleUrl` is the script being run (a module that only imports it is not stopped). */
export function refuseWithoutScores(moduleUrl, script) {
  if (!process.argv[1] || moduleUrl !== pathToFileURL(process.argv[1]).href) return;
  // A run against a stub build (the harness's own tests) calls no model: it says so explicitly.
  if (process.argv.includes("--stub-build-no-scores")) return;
  console.error(`${script}: not run. It sends no component scores, so since Coach 0.30.0 (2026-11-29) its lessons would be `
    + "board writing (tool runs) or past the provider's schema budget (library runs). See scripts/no-scores-guard.mjs.");
  process.exit(2);
}
