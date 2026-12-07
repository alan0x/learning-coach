// Route B through the tool process (OLL decision 0032; default-on since Phase 2A, owner 2026-12-06): the host's Jev
// scores name the bar chart by its Jev line; scored highest, it makes the lesson route B, the legacy line below it is
// traced as dropped by protocol, and the lesson carries the call to OLL as the model wrote it. A local server stands in
// for the provider: no model call.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { barArgs, create, moment, outline } from "./route-b-scenarios.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function runTool({ baseUrl, serviceAccount, workDirectory, input }) {
  const child = spawn(resolve(root, "main"), ["oll_generate_lesson"], {
    cwd: root,
    env: {
      ...process.env,
      VERTEX_SA_JSON: JSON.stringify(serviceAccount),
      VERTEX_BASE_URL: `${baseUrl}/v1`,
      OLL_MODEL: "gemini-3.6-flash",
      OCTOS_WORK_DIR: workDirectory,
    },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stderr = "";
  child.stdout.resume();
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.stdin.end(JSON.stringify({ turn_id: "route-b-001", learner_request: "Show the fruit votes", request_source: "self_contained", language: "en-US", ...input }));
  const exitCode = await new Promise((done, reject) => { child.once("error", reject); child.once("close", done); });
  return { exitCode, stderr };
}

test("through the tool: Jev's bar_chart line, scored first, makes the lesson route B, and the lesson writes the call unchanged", async () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const bootstrap = {
    disposition: "generate_lesson", learner_response: "",
    course: { outline: outline([{ feature: "bar_chart" }], 1), first_section: { moments: [moment("Here are the votes.", { visual_creates: [create(1, barArgs())] })] } },
  };
  const bodies = [];
  const unexpected = [];
  const server = createServer(async (request, response) => {
    if (request.url === "/token") {
      for await (const _chunk of request) { /* consume OAuth request */ }
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ access_token: "test-token", expires_in: 3600 }));
      return;
    }
    let body = "";
    request.setEncoding("utf8");
    for await (const chunk of request) body += chunk;
    bodies.push(body);
    const schema = JSON.parse(body).generationConfig.responseJsonSchema;
    // Chart first (owner, 2026-12-07): the bar chart computes its mean and median, so section 1's words are asked next.
    const content = schema.properties?.course ? bootstrap : schema.properties?.answer_activities ? { answer_activities: [] }
      : schema.properties?.moments ? { moments: [moment("Here are the votes.")] } : undefined;
    if (!content) unexpected.push(Object.keys(schema.properties ?? {}));
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(content ?? {}) }] } }] }));
  });
  let trace;
  let lesson;
  const workDirectory = await mkdtemp(join(tmpdir(), "learning-coach-route-b-"));
  try {
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address();
    const serviceAccount = {
      project_id: "test-project", client_email: "lesson@test-project.iam.gserviceaccount.com",
      private_key: privateKey.export({ type: "pkcs8", format: "pem" }), token_uri: `http://127.0.0.1:${port}/token`,
    };
    // A legacy line scored below it: the lesson's protocol is route B, so it is traced as dropped by protocol.
    const result = await runTool({ baseUrl: `http://127.0.0.1:${port}`, serviceAccount, workDirectory,
      input: { component_scores: { bar_chart: 0.9, function_plot: 0.4, none: 0.1 } } });
    assert.equal(result.exitCode, 0, result.stderr);
    trace = (await readFile(join(workDirectory, "study", "oll", "route-b-001.generation-trace.jsonl"), "utf8"))
      .trim().split("\n").map((line) => JSON.parse(line));
    lesson = JSON.parse(await readFile(join(workDirectory, "study", "oll", "route-b-001.octos-lesson.json"), "utf8"));
  } finally {
    await new Promise((done) => server.close(done));
    await rm(workDirectory, { recursive: true, force: true });
  }
  assert.deepEqual(unexpected, []);
  const scope = trace.find((event) => event.stage === "lesson-plan-generation" && event.status === "started").component_scope;
  // The trace keeps Jev's scores as the host sent them; `picked` names the component (review of #246).
  assert.deepEqual(scope.scores, { bar_chart: 0.9, function_plot: 0.4, none: 0.1 });
  assert.deepEqual(scope.picked, [{ component: "shared/bar_chart@1", score: 0.9, rank: 1 }]);
  assert.deepEqual(scope.ignored_not_offered, []);
  assert.deepEqual([scope.protocol, scope.dropped_by_protocol], ["route_b", [{ line: "function_plot", score: 0.4, rank: 2 }]]);
  const prompt = JSON.parse(JSON.parse(bodies[0]).contents[0].parts.find((part) => part.text).text);
  assert.deepEqual(prompt.visual_recipes.map(([features]) => features), [["bar_chart"]]);
  const writes = lesson.steps.flatMap((step) => step.beats).flatMap((beat) => beat.actions).filter((action) => action.kind === "component");
  assert.deepEqual(writes.map((action) => action.content), [{ component: "shared/bar_chart@1", args: {
    rows: [{ label: "Apple", value: 3 }, { label: "Pear", value: 5 }, { label: "Plum", value: 2 }], value_label: "Votes" } }]);
});
