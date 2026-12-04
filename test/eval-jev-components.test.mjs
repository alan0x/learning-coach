// Evaluation asks Jev (eval-math-expressiveness --jev-profile): the component probe's question, its probabilities sent
// to Coach as component_scores. Offline, against a stub server; no paid call.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { jevComponentLines, jevComponentQuestion, jevComponentRequest, jevComponents } from "../scripts/eval-math-expressiveness.mjs";
import { profileJev } from "../scripts/eval-subject-routing.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));
const KEY = "jev-fixture-key-0123456789";

async function stub(handler, run) {
  const seen = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    seen.push({ authorization: request.headers.authorization, body: JSON.parse(body) });
    await handler(response);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    return { seen, result: await run(`http://127.0.0.1:${server.address().port}/v1/systemone`) };
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
}
const json = (status, value) => (response) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(value)); };

test("the question is the component probe's: one choice over the lines and none, no gate questions", async () => {
  const lines = JSON.parse(await readFile(new URL("../eval/jev-component-lines.json", import.meta.url), "utf8"));
  const question = jevComponentQuestion();
  assert.equal(question.type, "choice");
  assert.equal(question.instructions, "Which interactive component best helps teach this request? Choose none when no component fits.");
  assert.deepEqual(Object.keys(question.criteria), [...Object.keys(lines), "none"]);
  assert.equal(question.criteria.none, "No interactive component fits this request: it needs a plain explanation, or a picture none of the other choices draws.");
  // Every line is a component Coach knows (offered, on trial or not).
  for (const id of Object.keys(lines)) assert.ok([...api.RECIPE_CATALOG_ORDER, ...api.TRIAL_RECIPES].includes(id), id);
  const request = jevComponentRequest("What is 3 + 5?", "jev-latest");
  assert.deepEqual(Object.keys(request.questions), ["component"]);
  assert.deepEqual(request.state, { learner_request: "What is 3 + 5?", input_modality: "text", has_camera_frame: false, has_selection: false });
  assert.equal(request.model, "jev-latest");
});

// The two components built on the figure were trials with their lines kept apart (run 6 asked Jev with them) until the
// owner adopted both on 2026-12-04: their lines are standing lines now, in OLL 7b9da49's words (MATH_COMPONENT_LINES),
// where the triangle's no longer names a control ("on a slider" became "that changes").
const ADOPTED_LINES = {
  right_triangle_leg: "A right triangle with a hypotenuse of fixed length and one known leg that changes, the other leg following: finding a missing leg with the Pythagorean theorem.",
  point_mirror_in_axis: "A point on x-y coordinate axes and its mirror image in the x-axis or the y-axis, moving together with both coordinates shown: reflection in an axis and how the coordinates change.",
};

test("a trial's line is kept apart; the two components built on the figure are standing lines since 2026-12-04, after the figure", async () => {
  const lines = JSON.parse(await readFile(new URL("../eval/jev-component-lines.json", import.meta.url), "utf8"));
  const trialLines = JSON.parse(await readFile(new URL("../eval/jev-component-lines-trial.json", import.meta.url), "utf8"));
  for (const id of Object.keys(trialLines)) { assert.ok(api.TRIAL_RECIPES.includes(id), id); assert.equal(id in lines, false, id); }
  assert.deepEqual(Object.keys(lines).slice(-3), ["figure", "right_triangle_leg", "point_mirror_in_axis"]);
  for (const [id, line] of Object.entries(ADOPTED_LINES)) {
    assert.equal(lines[id], line, id);
    assert.equal(id in trialLines, false, id);
    assert.ok(api.RECIPE_CATALOG_ORDER.includes(id), id);
  }
  assert.deepEqual(jevComponentLines(), lines);
  // Naming an adopted component, as a trial run once did, changes nothing.
  assert.deepEqual(jevComponentLines(["figure"]), lines);
  assert.deepEqual(jevComponentLines(["figure", "right_triangle_leg", "point_mirror_in_axis"]), lines);
  // Described by the object, never by a test question's story, and naming no control (owner, 2026-11-24).
  for (const line of [...Object.values(ADOPTED_LINES), ...Object.values(trialLines)]) assert.doesNotMatch(line, /ladder|wall|slider|\(\s*-?\d/u);
});

test("the request asked carries every standing line, the two adopted components' included, whether or not they are named", async () => {
  const lines = JSON.parse(await readFile(new URL("../eval/jev-component-lines.json", import.meta.url), "utf8"));
  const none = jevComponentQuestion().criteria.none;
  const { seen } = await stub(json(200, { model: "jev-7", answers: { component: { choice: "none", probabilities: { none: 1 } } } }), async (url) => {
    await jevComponents({ key: KEY, model: "jev-latest", url, trials: ["figure", "right_triangle_leg"] }).ask("q");
    await jevComponents({ key: KEY, model: "jev-latest", url, trials: ["right_triangle_leg", "point_mirror_in_axis"] }).ask("q");
    await jevComponents({ key: KEY, model: "jev-latest", url }).ask("q");
    await jevComponents({ key: KEY, model: "jev-latest", url, trials: ["data_chart"] }).ask("q");
  });
  const [figureNamed, both, plain, chart] = seen.map((call) => call.body.questions.component.criteria);
  for (const criteria of [figureNamed, both, plain]) assert.deepEqual(criteria, { ...lines, none });
  for (const [id, line] of Object.entries(ADOPTED_LINES)) assert.equal(plain[id], line, id);
  for (const line of Object.values(ADOPTED_LINES)) assert.ok(line.length > 40);
  // A named trial's kept-apart line joins after every standing line, before none; unnamed, it stays out (review of #243).
  const trialLines = JSON.parse(await readFile(new URL("../eval/jev-component-lines-trial.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(chart), [...Object.keys(lines), "data_chart", "none"]);
  assert.equal(chart.data_chart, trialLines.data_chart);
  assert.equal("data_chart" in plain, false);
});

test("an answer's probabilities become component_scores Coach accepts; the key is sent, never returned", async () => {
  const probabilities = { place_value_chart: 0.86, base_ten_trade: 0.09, none: 0.03, number_line: 0.02 };
  const { seen, result } = await stub(json(200, { model: "jev-7", answers: { component: { choice: "place_value_chart", probabilities } } }), async (url) => {
    const jev = jevComponents({ key: KEY, model: "jev-latest", url });
    const answer = await jev.ask("What is the value of the 4 in 345?");
    return { answer, calls: jev.calls };
  });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].authorization, `Bearer ${KEY}`);
  assert.deepEqual(seen[0].body, jevComponentRequest("What is the value of the 4 in 345?", "jev-latest"));
  assert.equal(result.calls, 1);
  assert.deepEqual(result.answer.scores, probabilities);
  assert.equal(result.answer.choice, "place_value_chart");
  assert.equal(result.answer.model, "jev-7");
  assert.ok(Number.isInteger(result.answer.latency_ms));
  assert.ok(!JSON.stringify(result).includes(KEY));
  // What Coach does with them.
  const scope = api.pickComponents(api.parseComponentScores(result.answer.scores), api.OFFERED_RECIPES);
  assert.deepEqual(scope.picked.map((pick) => pick.component), ["place_value_chart", "base_ten_trade", "number_line"]);
});

test("a failed Jev call gives an error and no scores, never a throw or the key", async () => {
  const cases = [
    [json(500, { error: "upstream" }), /^Jev HTTP 500$/u],
    [json(200, { answers: { component: { choice: "none" } } }), /no component probabilities/u],
    [json(200, { answers: { component: { probabilities: { number_line: 1.4 } } } }), /no component probabilities/u],
    [() => { /* never answers */ }, /^Jev timed out after 200 ms$/u],
  ];
  for (const [handler, message] of cases) {
    const { result } = await stub(handler, async (url) => {
      const jev = jevComponents({ key: KEY, model: "jev-latest", url, timeoutMs: 200 });
      return { answer: await jev.ask("Why is a negative times a negative positive?"), calls: jev.calls };
    });
    assert.equal(result.answer.scores, undefined);
    assert.match(result.answer.error, message);
    assert.equal(result.calls, 1);
    assert.ok(!JSON.stringify(result).includes(KEY));
  }
  // Nothing listening.
  const jev = jevComponents({ key: KEY, model: "jev-latest", url: "http://127.0.0.1:9/v1/systemone", timeoutMs: 500 });
  const answer = await jev.ask("x");
  assert.equal(answer.scores, undefined);
  assert.match(answer.error, /^Jev (call failed|timed out)/u);
});

test("the profile gives the Jev key and model (OCTOS_LEARN_JEV_PARAMS, else jev-latest)", async () => {
  const directory = await mkdtemp(join(tmpdir(), "jev-profile-"));
  try {
    const write = async (name, env_vars) => { const path = join(directory, name); await writeFile(path, JSON.stringify({ config: { env_vars } })); return path; };
    assert.deepEqual(await profileJev(await write("a.json", { OCTOS_LEARN_JEV_API_KEY: ` ${KEY} ` })), { key: KEY, model: "jev-latest" });
    assert.deepEqual(await profileJev(await write("b.json", { OCTOS_LEARN_JEV_API_KEY: KEY, OCTOS_LEARN_JEV_PARAMS: JSON.stringify({ provider: "typesafe", params: { model: "jev-7" } }) })),
      { key: KEY, model: "jev-7" });
    await assert.rejects(profileJev(await write("c.json", {})), /no Jev key/u);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
