#!/usr/bin/env node
// Usage:
//   node scripts/measure-lesson-payload.mjs [--out report.json]   measure and print the per-entry-point summary
//   node scripts/measure-lesson-payload.mjs --record-ceilings     record this build's sizes in eval/payload-ceilings.json (tracked, not enforced)
//   node scripts/measure-lesson-payload.mjs --record-hashes       write eval/request-hashes.json from this build
// Run `npm run build` first; this reads the built lesson-plan.js.
import { readFile, writeFile } from "node:fs/promises";

import { completeLessonPlanFixtures } from "../test/lesson-plan-course-fixtures.mjs";
import { modelResponseHelpers } from "../test/model-responses.mjs";
import { requestHashFixtures } from "../test/sample-plans.mjs";
import { checkPayloadCeilings, hashedFixtures, measureLessonPayload, measureRequestHashes } from "./lesson-payload.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const helpers = modelResponseHelpers(api.LESSON_PLAN_CAPABILITY_REGISTRY);
const report = await measureLessonPayload(api, completeLessonPlanFixtures, helpers);
const args = process.argv.slice(2);
const ceilingsUrl = new URL("../eval/payload-ceilings.json", import.meta.url);

const failed = report.runs.filter((run) => run.error);
if (failed.length) {
  for (const run of failed) console.error(`generation failed: ${run.fixture} ${run.route} ${run.mode}: ${run.error}`);
  process.exitCode = 1;
}

if (args.includes("--record-ceilings")) {
  if (failed.length) throw new Error("Refusing to record ceilings while some runs fail");
  const ceilings = {
    note: "Recorded request sizes per input route and request path: bytes of system prompt + prompt + response schema, excluding images. Tracked, not enforced (owner, 2026-11-24): the measurement reports growth since this record; speed is measured in live runs. Supersedes the ceilings of decisions S6 and S14.",
    recorded_from: "learning-coach main baseline",
    entry_points: Object.fromEntries(Object.entries(report.entry_points).map(([key, summary]) => [key, {
      total_bytes: summary.total_bytes.max,
      schema_bytes: summary.schema_bytes.max,
    }])),
  };
  await writeFile(ceilingsUrl, `${JSON.stringify(ceilings, null, 2)}\n`);
  console.log(`Recorded ${Object.keys(ceilings.entry_points).length} entry-point ceilings.`);
}

if (args.includes("--record-hashes")) {
  const { hashes, lessons } = await measureRequestHashes(api, hashedFixtures(api, requestHashFixtures(api.LESSON_PLAN_CAPABILITY_REGISTRY, completeLessonPlanFixtures)), helpers);
  await writeFile(new URL("../eval/request-hashes.json", import.meta.url), `${JSON.stringify({
    note: "Digest of every model request (hashes) and of the lesson produced (lessons) per fixture, route/path/language/context (subject plugin plan, P1 exit). Moving code into plugins must not change any digest. Re-record only for an intended prompt, schema or compiler change.",
    hashes,
    lessons,
  }, null, 1)}\n`);
  console.log(`Recorded ${Object.values(hashes).reduce((sum, runs) => sum + Object.keys(runs).length, 0)} request digests.`);
}

const outIndex = args.indexOf("--out");
if (outIndex >= 0) await writeFile(args[outIndex + 1], `${JSON.stringify(report, null, 2)}\n`);

let problems = [];
try {
  problems = checkPayloadCeilings(report, JSON.parse(await readFile(ceilingsUrl, "utf8")));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
// Growth since the recorded sizes is reported, never a failure (owner, 2026-11-24).
console.log(JSON.stringify({ fixtures: report.fixtures.length, entry_points: report.entry_points, grown_since_record: problems }, null, 2));
