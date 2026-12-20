import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { resolveLessonModelRoute, createStructuredModelClient, createStructuredModelRouter, callStructuredModel, openAiStrictSchema, profileModelPreset, standardJsonSchema, withoutAddedNulls } from "../main";
// Fixture servers listen on 127.0.0.1, which Coach refuses unless the service enables local endpoints.
process.env.OLL_ALLOW_LOCAL_LESSON_ENDPOINTS = "1";

const names = ["OLL_PROVIDER", "OLL_MODEL", "OLL_FALLBACK_PROVIDER", "OPENAI_API_KEY", "OPENAI_BASE_URL", "OLL_OPENAI_SCHEMA_IN_PROMPT", "OLL_OPENAI_REQUEST_OPTIONS", "OLL_OPENAI_STRICT_SCHEMA", "OLL_OPENAI_MAX_TOKENS_FIELD", "OLL_MODEL_REQUEST_ATTEMPTS", "OCTOS_PROFILE_LLM_PROVIDER", "OCTOS_PROFILE_LLM_MODEL", "OCTOS_PROFILE_LLM_API_TYPE", "OCTOS_PROFILE_LLM_BASE_URL", "OCTOS_PROFILE_LLM_API_KEY"];
async function withEnv(values, run) {
  const saved = Object.fromEntries(names.map((k) => [k, process.env[k]]));
  try {
    for (const k of names) delete process.env[k];
    Object.assign(process.env, values);
    return await run();
  } finally { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
}
const route = (base, extra = {}) => ({ OLL_PROVIDER: "openai-compatible", OLL_MODEL: "local-model", OPENAI_API_KEY: "fixture-key", OPENAI_BASE_URL: `${base}/v1/`, OLL_MODEL_REQUEST_ATTEMPTS: "2", ...extra });

// Coach's Gemini dialect: `nullable` and `propertyOrdering`; a property may itself be called "nullable".
const schema = {
  type: "object",
  propertyOrdering: ["course", "nullable"],
  properties: {
    course: { type: "object", nullable: true, properties: { title: { type: "string", maxLength: 40 } }, required: ["title"] },
    nullable: { type: "boolean" },
  },
  required: ["course", "nullable"],
};
const request = (extra = {}) => ({ label: "lesson-plan-section", turnId: "openai-test", systemPrompt: "Write the lesson.", prompt: "Teach fractions", responseSchema: schema, ...extra });

const sse = (events) => events.map((e) => `data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`).join("");
const delta = (content, extra = {}) => ({ choices: [{ index: 0, delta: { content }, finish_reason: null, ...extra }] });
const streamOf = (text, finish = "stop") => sse([
  { choices: [{ index: 0, delta: { reasoning_content: "thinking about it" }, finish_reason: null }] },
  delta(text.slice(0, 5)), delta(text.slice(5)),
  { choices: [{ index: 0, delta: {}, finish_reason: finish }] },
  { choices: [], usage: { prompt_tokens: 100, completion_tokens: 40, total_tokens: 140, completion_tokens_details: { reasoning_tokens: 10 } } },
  "[DONE]",
]);

async function fixture(responses, run) {
  const received = [];
  const server = createServer(async (req, res) => {
    let body = ""; for await (const chunk of req) body += chunk;
    received.push({ url: req.url, body: JSON.parse(body), auth: req.headers.authorization });
    const reply = responses[Math.min(received.length - 1, responses.length - 1)];
    res.writeHead(reply.status ?? 200, { "content-type": reply.type ?? "text/event-stream", "retry-after": "0.001" });
    res.end(reply.body);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try { await run(`http://127.0.0.1:${server.address().port}`, received); }
  finally { await new Promise((r) => server.close(r)); }
}

test("the server names the route openai-compatible; a profile reaches it with its own family", () => {
  assert.equal(resolveLessonModelRoute({ OLL_PROVIDER: "openai-compatible", OLL_MODEL: "m" }).provider, "openai-compatible");
  assert.throws(() => resolveLessonModelRoute({ OLL_PROVIDER: "openai" }), { code: "LESSON_MODEL_UNSUPPORTED" });
  for (const family of ["dashscope", "deepseek", "openai", "openrouter", "ollama", "moonshot", "my-gateway"]) {
    const route = resolveLessonModelRoute({ OCTOS_PROFILE_LLM_PROVIDER: family, OCTOS_PROFILE_LLM_MODEL: "m" });
    assert.equal(route.provider, "openai-compatible"); assert.equal(route.source, "profile"); assert.equal(route.family, family);
  }
  assert.throws(() => resolveLessonModelRoute({ OCTOS_PROFILE_LLM_PROVIDER: "anthropic", OCTOS_PROFILE_LLM_MODEL: "claude" }), { code: "LESSON_MODEL_UNSUPPORTED" });
  assert.throws(() => resolveLessonModelRoute({ OCTOS_PROFILE_LLM_PROVIDER: "my-gateway", OCTOS_PROFILE_LLM_API_TYPE: "anthropic", OCTOS_PROFILE_LLM_MODEL: "c" }), { code: "LESSON_MODEL_UNSUPPORTED" });
});

test("missing endpoint, key and malformed options have specific errors", async () => {
  await withEnv({ OLL_PROVIDER: "openai-compatible", OPENAI_API_KEY: "k" }, () => assert.rejects(createStructuredModelClient(), { code: "LESSON_MODEL_NOT_CONFIGURED" }));
  await withEnv({ OLL_PROVIDER: "openai-compatible", OPENAI_BASE_URL: "http://x" }, () => assert.rejects(createStructuredModelClient(), { code: "LESSON_CREDENTIAL_MISSING" }));
  await withEnv(route("http://x", { OLL_OPENAI_REQUEST_OPTIONS: "[1]" }), () => assert.rejects(createStructuredModelClient(), /JSON object/u));
  await withEnv(route("http://x", { OLL_OPENAI_REQUEST_OPTIONS: '{"messages":[]}' }), () => assert.rejects(createStructuredModelClient(), /may not set messages/u));
  await withEnv(route("http://x", { OLL_OPENAI_SCHEMA_IN_PROMPT: "yes" }), () => assert.rejects(createStructuredModelClient(), /0 or 1/u));
  await withEnv(route("http://x", { OLL_FALLBACK_PROVIDER: "gemini" }), () => assert.rejects(createStructuredModelRouter(), /not supported with openai-compatible/u));
});

test("the request carries Coach's prompt and schema in standard JSON Schema, shown and enforced", async () => {
  await fixture([{ body: streamOf('{"course":null,"nullable":true}') }], (base, received) => withEnv(route(base, {
    OLL_OPENAI_REQUEST_OPTIONS: JSON.stringify({ temperature: 0.7, top_p: 0.8, chat_template_kwargs: { enable_thinking: false } }),
  }), async () => {
    const text = await callStructuredModel(await createStructuredModelClient(), request());
    assert.equal(text, '{"course":null,"nullable":true}');
    const [{ url, body, auth }] = received;
    assert.equal(url, "/v1/chat/completions");
    assert.equal(auth, "Bearer fixture-key");
    assert.equal(body.model, "local-model");
    assert.equal(body.stream, true);
    assert.deepEqual(body.stream_options, { include_usage: true });
    assert.equal(body.temperature, 0.7);
    assert.equal(body.top_p, 0.8);
    assert.deepEqual(body.chat_template_kwargs, { enable_thinking: false });
    const standard = {
      type: "object",
      properties: {
        course: { anyOf: [{ type: "object", properties: { title: { type: "string", maxLength: 40 } }, required: ["title"] }, { type: "null" }] },
        nullable: { type: "boolean" },
      },
      required: ["course", "nullable"],
    };
    // Not OpenAI's strict form, so not marked strict.
    assert.deepEqual(body.response_format, { type: "json_schema", json_schema: { name: "reply", schema: standard } });
    const [system, user] = body.messages;
    assert.equal(system.role, "system");
    assert.ok(system.content.startsWith("Write the lesson.\n\nWrite the JSON reply compactly"));
    assert.ok(system.content.endsWith(`(field order as listed):\n${JSON.stringify(standard)}`));
    assert.deepEqual(user, { role: "user", content: "Teach fractions" });
  }));
});

test("the schema can be left out of the prompt; an image goes as a data URL; no schema asks for a JSON object", async () => {
  await fixture([{ body: streamOf('{"course":null,"nullable":false}') }], (base, received) => withEnv(route(base, { OLL_OPENAI_SCHEMA_IN_PROMPT: "0" }), async () => {
    const client = await createStructuredModelClient();
    await callStructuredModel(client, request({ media: { mimeType: "image/png", data: "aW1hZ2U=" } }));
    await callStructuredModel(client, request({ responseSchema: undefined }));
    assert.ok(!received[0].body.messages[0].content.includes("JSON Schema"));
    assert.deepEqual(received[0].body.messages[1].content, [
      { type: "text", text: "Teach fractions" },
      { type: "image_url", image_url: { url: "data:image/png;base64,aW1hZ2U=" } },
    ]);
    assert.deepEqual(received[1].body.response_format, { type: "json_object" });
    assert.equal(received[1].body.temperature, 0);
  }));
});

test("usage and reasoning tokens reach the trace; reasoning text is not part of the reply", async (t) => {
  const logs = []; t.mock.method(process.stderr, "write", (chunk) => { logs.push(String(chunk)); return true; });
  await fixture([{ body: streamOf('{"course":null,"nullable":true}') }], (base) => withEnv(route(base), async () => {
    const text = await callStructuredModel(await createStructuredModelClient(), request());
    assert.ok(!text.includes("thinking"));
  }));
  const done = logs.filter((x) => x.startsWith("learning-coach: ")).map((x) => JSON.parse(x.slice(16)))
    .find((e) => e.stage === "model-call" && e.status === "completed");
  assert.equal(done.provider, "openai-compatible");
  assert.equal(done.finish_reason, "STOP");
  assert.equal(done.prompt_tokens, 100);
  assert.equal(done.candidate_tokens, 30);
  assert.equal(done.thought_tokens, 10);
  assert.ok(!logs.join("").includes("fixture-key"));
});

test("a server that ignores stream may answer with one JSON completion", async () => {
  const body = JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: '{"course":null,"nullable":true}' } }], usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 } });
  await fixture([{ body, type: "application/json" }], (base) => withEnv(route(base), async () => {
    assert.equal(await callStructuredModel(await createStructuredModelClient(), request()), '{"course":null,"nullable":true}');
  }));
});

for (const [name, reply, code, attempts] of [
  ["a reply cut at max_tokens", { body: streamOf('{"course":', "length") }, "OPENAI_COMPATIBLE_RESPONSE_TRUNCATED", 1],
  ["a reply with no text", { body: streamOf("") }, "OPENAI_COMPATIBLE_RESPONSE_EMPTY", 1],
  ["a stream the server aborts before any text", { body: sse([{ error: { message: "Model output became abnormal" } }]) }, "OPENAI_COMPATIBLE_RESPONSE_EMPTY", 1],
  ["HTTP 401", { status: 401, type: "application/json", body: '{"error":{"message":"bad key"}}' }, "OPENAI_COMPATIBLE_AUTH_FAILED", 1],
  ["HTTP 404", { status: 404, type: "application/json", body: '{"error":{"message":"no model"}}' }, "OPENAI_COMPATIBLE_MODEL_NOT_FOUND", 1],
  ["HTTP 400", { status: 400, type: "application/json", body: '{"error":{"message":"bad schema"}}' }, "OPENAI_COMPATIBLE_SCHEMA_REJECTED", 1],
  ["HTTP 429 twice", { status: 429, type: "application/json", body: '{"error":{"message":"Server is currently at capacity"}}' }, "OPENAI_COMPATIBLE_RATE_LIMITED", 2],
  ["HTTP 502 twice", { status: 502, type: "text/html", body: "<html>Bad Gateway</html>" }, "OPENAI_COMPATIBLE_REQUEST_FAILED", 2],
]) {
  test(`${name}: ${code} after ${attempts} request(s)`, async () => {
    await fixture([reply], (base, received) => withEnv(route(base), async () => {
      await assert.rejects(callStructuredModel(await createStructuredModelClient(), request()), { code });
      assert.equal(received.length, attempts);
    }));
  });
}

test("a server at capacity is retried like Gemini's 429, then answers", async () => {
  await fixture([{ status: 429, type: "application/json", body: "{}" }, { body: streamOf('{"course":null,"nullable":true}') }], (base, received) => withEnv(route(base), async () => {
    assert.equal(await callStructuredModel(await createStructuredModelClient(), request()), '{"course":null,"nullable":true}');
    assert.equal(received.length, 2);
  }));
});

test("a stream the server aborts mid-reply ends as Gemini's reply that stops for another reason", async (t) => {
  // Alibaba Model Studio aborts a JSON reply it judges abnormal; Coach treats the partial text as it treats Gemini's
  // (text that does not parse is a fault of the reply, asked for again), not as a failed request.
  const logs = []; t.mock.method(process.stderr, "write", (chunk) => { logs.push(String(chunk)); return true; });
  const body = sse([delta('{"course":'), { error: { message: "Model output became abnormal while generating a JSON response" } }, delta("never read")]);
  await fixture([{ body }], (base, received) => withEnv(route(base), async () => {
    assert.equal(await callStructuredModel(await createStructuredModelClient(), request()), '{"course":');
    assert.equal(received.length, 1);
  }));
  const done = logs.filter((x) => x.startsWith("learning-coach: ")).map((x) => JSON.parse(x.slice(16)))
    .find((e) => e.stage === "model-call" && e.status === "completed");
  assert.equal(done.finish_reason, "OTHER");
  assert.match(done.provider_abort, /abnormal/u);
});

test("OpenRouter's documented stream shape: keep-alive comments, a usage chunk that repeats finish_reason, routing options", async () => {
  // From OpenRouter's streaming and reasoning docs (2026-12-11): `: OPENROUTER PROCESSING` comment lines, reasoning in
  // `delta.reasoning_details`, and a last chunk with an empty delta, the finish reason again, and the usage.
  const body = ": OPENROUTER PROCESSING\n\n" + sse([
    { choices: [{ index: 0, delta: { reasoning_details: [{ type: "reasoning.text", text: "hmm", id: "r1", index: 0 }] }, finish_reason: null }] },
    delta('{"course":{"title":"Fractions"},'),
  ]) + ": OPENROUTER PROCESSING\n\n" + sse([
    delta('"nullable":null}'),
    { choices: [{ index: 0, delta: {}, finish_reason: "stop", native_finish_reason: "stop" }] },
    { choices: [{ index: 0, delta: {}, finish_reason: "stop", native_finish_reason: "stop" }], usage: { prompt_tokens: 50, completion_tokens: 20, total_tokens: 70, completion_tokens_details: { reasoning_tokens: 0 } } },
    "[DONE]",
  ]);
  const options = '{"reasoning":{"effort":"none"},"provider":{"require_parameters":true}}';
  await fixture([{ body }], (base, received) => withEnv(route(base, { OLL_OPENAI_REQUEST_OPTIONS: options }), async () => {
    assert.equal(await callStructuredModel(await createStructuredModelClient(), request()), '{"course":{"title":"Fractions"},"nullable":null}');
    assert.deepEqual(received[0].body.reasoning, { effort: "none" });
    assert.deepEqual(received[0].body.provider, { require_parameters: true });
    assert.equal(received[0].body.response_format.type, "json_schema");
  }));
});

test("OpenRouter's documented mid-stream error ends the reply as one that stopped, not as a failed request", async () => {
  const failed = sse([delta('{"course":'), { error: { code: 502, message: "Provider disconnected", metadata: { error_type: "provider_unavailable" } }, choices: [{ index: 0, delta: { content: "" }, finish_reason: "error" }] }]);
  await fixture([{ body: failed }], (base) => withEnv(route(base), async () => {
    assert.equal(await callStructuredModel(await createStructuredModelClient(), request()), '{"course":');
  }));
});

// OpenAI's strict-mode rules (Structured Outputs guide, read 2026-12-11), as far as a schema can be checked offline.
const STRICT_KEYWORDS = new Set(["type", "properties", "required", "additionalProperties", "items", "enum", "const", "anyOf", "$ref", "$defs", "description",
  "minLength", "maxLength", "pattern", "format", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minItems", "maxItems"]);
function strictViolations(schema) {
  const found = [];
  let objects = 0;
  const walk = (node, path, depth) => {
    if (!node || typeof node !== "object" || Array.isArray(node)) return;
    for (const key of Object.keys(node)) if (!STRICT_KEYWORDS.has(key)) found.push(`${path}: keyword ${key}`);
    const isObject = node.type === "object" || node.properties;
    if (isObject) {
      objects += Object.keys(node.properties ?? {}).length;
      if (depth + 1 > 10) found.push(`${path}: more than 10 levels of objects`);
      if (node.additionalProperties !== false) found.push(`${path}: additionalProperties is not false`);
      const required = new Set(node.required ?? []);
      for (const name of Object.keys(node.properties ?? {})) if (!required.has(name)) found.push(`${path}.${name}: not required`);
      for (const [name, value] of Object.entries(node.properties ?? {})) walk(value, `${path}.${name}`, depth + 1);
    }
    if (node.items) walk(node.items, `${path}[]`, isObject ? depth + 1 : depth);
    for (const branch of node.anyOf ?? []) walk(branch, path, depth);
    for (const [name, value] of Object.entries(node.$defs ?? {})) walk(value, `#/$defs/${name}`, 1);
  };
  if (schema.type !== "object" || schema.anyOf) found.push("$: the root is not an object");
  walk(schema, "$", 0);
  if (objects > 5000) found.push(`${objects} properties, more than 5000`);
  return found;
}

const optionalSchema = {
  type: "object",
  propertyOrdering: ["title", "note", "hint", "parts", "size"],
  required: ["title", "parts"],
  properties: {
    title: { type: "string" },
    note: { type: "string" },
    hint: { type: "string", nullable: true },
    parts: { type: "array", items: { type: "object", required: ["label"], properties: { label: { type: "string" }, weight: { type: "number" } } } },
    size: { $ref: "#/$defs/decimal" },
  },
  $defs: { decimal: { type: "object", required: ["mantissa"], properties: { mantissa: { type: "integer" }, scale: { type: "integer" } } } },
};

test("OpenAI strict schema: every property required, an optional one nullable, every object closed", () => {
  const strict = openAiStrictSchema(standardJsonSchema(optionalSchema));
  assert.deepEqual(strictViolations(strict), []);
  assert.deepEqual(strict.required, ["title", "note", "hint", "parts", "size"]);
  assert.deepEqual(strict.properties.note, { anyOf: [{ type: "string" }, { type: "null" }] });
  // Already nullable: not wrapped twice.
  assert.deepEqual(strict.properties.hint, { anyOf: [{ type: "string" }, { type: "null" }] });
  assert.deepEqual(strict.properties.parts.items.properties.weight, { anyOf: [{ type: "number" }, { type: "null" }] });
  assert.deepEqual(strict.properties.size, { anyOf: [{ $ref: "#/$defs/decimal" }, { type: "null" }] });
  assert.deepEqual(strict.$defs.decimal.required, ["mantissa", "scale"]);
  assert.equal(strict.$defs.decimal.additionalProperties, false);
  // The standard schema, which other servers get, is unchanged.
  assert.deepEqual(strictViolations(standardJsonSchema(optionalSchema)).filter((x) => x.includes("not required")).length, 5);
});

test("OpenAI strict schema: the nulls it allows are taken back, a null the schema allowed is kept", () => {
  const standard = standardJsonSchema(optionalSchema);
  const reply = { title: "Fractions", note: null, hint: null, parts: [{ label: "a", weight: null }, { label: "b", weight: 2 }], size: { mantissa: 5, scale: null } };
  assert.deepEqual(withoutAddedNulls(reply, standard),
    { title: "Fractions", hint: null, parts: [{ label: "a" }, { label: "b", weight: 2 }], size: { mantissa: 5 } });
  assert.deepEqual(withoutAddedNulls({ title: "x", parts: [], size: null }, standard), { title: "x", parts: [] });
});

test("Coach's lesson schema meets OpenAI's strict rules once translated", async () => {
  const api = await import(new URL("../lesson-plan.js", import.meta.url));
  const schema = api.lessonPlanFirstRequestSchema({ learner_request: "Plot y = x^2 and compare it with y = 2x", request_parts: ["Plot y = x^2"], input_modality: "text", offered_recipes: ["number_line", "function_plot"] });
  assert.ok(strictViolations(standardJsonSchema(schema)).some((x) => x.endsWith("not required")), "the untranslated schema has optional properties");
  assert.deepEqual(strictViolations(openAiStrictSchema(standardJsonSchema(schema))), []);
});

test("OpenAI's own API: strict schema, max_completion_tokens, no temperature; the reply reaches Coach without added nulls", async () => {
  const reply = '{"course":{"title":"Fractions","subtitle":null},"nullable":null}';
  const strictRequestSchema = { type: "object", required: ["course"], properties: { course: { type: "object", required: ["title"], properties: { title: { type: "string" }, subtitle: { type: "string" } } }, nullable: { type: "string", nullable: true } } };
  const env = { OLL_OPENAI_STRICT_SCHEMA: "1", OLL_OPENAI_MAX_TOKENS_FIELD: "max_completion_tokens", OLL_OPENAI_REQUEST_OPTIONS: '{"temperature":null,"reasoning_effort":"low"}' };
  await fixture([{ body: streamOf(reply) }], (base, received) => withEnv(route(base, env), async () => {
    const text = await callStructuredModel(await createStructuredModelClient(), request({ responseSchema: strictRequestSchema }));
    assert.deepEqual(JSON.parse(text), { course: { title: "Fractions" }, nullable: null });
    const body = received[0].body;
    assert.equal(body.temperature, undefined);
    assert.equal(body.max_tokens, undefined);
    assert.equal(typeof body.max_completion_tokens, "number");
    assert.equal(body.reasoning_effort, "low");
    assert.equal(body.response_format.json_schema.strict, true);
    assert.deepEqual(body.response_format.json_schema.schema.required, ["course", "nullable"]);
    assert.deepEqual(strictViolations(body.response_format.json_schema.schema), []);
    assert.match(body.messages[0].content, /"required":\["title","subtitle"\]/u);
  }));
});

test("the strict schema is off by default, and its settings are checked", async () => {
  await fixture([{ body: streamOf('{"course":{"title":"x"}}') }], (base, received) => withEnv(route(base), async () => {
    await callStructuredModel(await createStructuredModelClient(), request());
    assert.equal(received[0].body.temperature, 0);
    assert.equal(typeof received[0].body.max_tokens, "number");
    assert.ok(strictViolations(received[0].body.response_format.json_schema.schema).length > 0);
  }));
  await withEnv(route("http://127.0.0.1:9", { OLL_OPENAI_STRICT_SCHEMA: "yes" }), () => assert.rejects(createStructuredModelClient(), /OLL_OPENAI_STRICT_SCHEMA must be 0 or 1/u));
  await withEnv(route("http://127.0.0.1:9", { OLL_OPENAI_MAX_TOKENS_FIELD: "max_output_tokens" }), () => assert.rejects(createStructuredModelClient(), /OLL_OPENAI_MAX_TOKENS_FIELD/u));
  await withEnv(route("http://127.0.0.1:9", { OLL_OPENAI_REQUEST_OPTIONS: '{"max_completion_tokens":5}' }), () => assert.rejects(createStructuredModelClient(), /may not set max_completion_tokens/u));
});

// The user's own model: the profile's family, model, base URL and key, as Octos resolves them for chat.
const profileRoute = (base, family, model, extra = {}) => ({ OCTOS_PROFILE_LLM_PROVIDER: family, OCTOS_PROFILE_LLM_MODEL: model,
  OCTOS_PROFILE_LLM_BASE_URL: `${base}/compatible-mode/v1/`, OCTOS_PROFILE_LLM_API_KEY: "profile-key", ...extra });

test("a profile's own model: its base URL and key, its tested settings; the server's settings do not apply", async (t) => {
  const logs = []; t.mock.method(process.stderr, "write", (chunk) => { logs.push(String(chunk)); return true; });
  const server = { OPENAI_BASE_URL: "http://server.invalid/v1", OPENAI_API_KEY: "server-key", OLL_OPENAI_REQUEST_OPTIONS: '{"top_k":20}' };
  await fixture([{ body: streamOf('{"course":{"title":"x"},"nullable":null}') }], (base, received) => withEnv({ ...server, ...profileRoute(base, "dashscope", "qwen3.8-flash") }, async () => {
    await callStructuredModel(await createStructuredModelClient(), request());
    assert.equal(received[0].url, "/compatible-mode/v1/chat/completions");
    assert.equal(received[0].auth, "Bearer profile-key");
    assert.equal(received[0].body.model, "qwen3.8-flash");
    assert.equal(received[0].body.enable_thinking, false);
    assert.equal(received[0].body.top_k, undefined);
  }));
  const event = logs.map((x) => x.replace("learning-coach: ", "")).filter((x) => x.startsWith("{")).map((x) => JSON.parse(x))
    .find((e) => e.status === "ignored_server_override");
  assert.deepEqual(event.variables, ["OPENAI_BASE_URL", "OLL_OPENAI_REQUEST_OPTIONS"]);
  assert.ok(!logs.join("").includes("profile-key") && !logs.join("").includes("server-key"));
});

test("a profile's own model: a missing key or base URL has a specific error; a local server needs no key", async () => {
  await withEnv(profileRoute("http://x", "deepseek", "deepseek-chat", { OCTOS_PROFILE_LLM_API_KEY: "" }), () => assert.rejects(createStructuredModelClient(), { code: "LESSON_CREDENTIAL_MISSING" }));
  await withEnv(profileRoute("http://x", "deepseek", "deepseek-chat", { OCTOS_PROFILE_LLM_BASE_URL: "" }), () => assert.rejects(createStructuredModelClient(), { code: "LESSON_MODEL_NOT_CONFIGURED" }));
  await fixture([{ body: streamOf('{"course":{"title":"x"},"nullable":null}') }], (base, received) => withEnv(profileRoute(base, "ollama", "qwen3:8b", { OCTOS_PROFILE_LLM_API_KEY: "" }), async () => {
    await callStructuredModel(await createStructuredModelClient(), request());
    assert.equal(received[0].auth, undefined);
  }));
});

test("profile presets: Qwen on DashScope without thinking; OpenAI strict, with its token field; OpenRouter pinned", () => {
  assert.deepEqual(profileModelPreset("dashscope", "qwen3.8-flash"), { requestOptions: { enable_thinking: false }, strictSchema: false, maxTokensField: "max_tokens" });
  assert.deepEqual(profileModelPreset("openai", "gpt-4o"), { requestOptions: {}, strictSchema: true, maxTokensField: "max_completion_tokens" });
  assert.deepEqual(profileModelPreset("openai", "gpt-5").requestOptions, { temperature: null });
  assert.deepEqual(profileModelPreset("openrouter", "openai/gpt-5"), { requestOptions: { provider: { require_parameters: true } }, strictSchema: true, maxTokensField: "max_tokens" });
  assert.equal(profileModelPreset("openrouter", "qwen/qwen3.8-flash").strictSchema, false);
  assert.deepEqual(profileModelPreset("deepseek", "deepseek-chat"), { requestOptions: {}, strictSchema: false, maxTokensField: "max_tokens" });
});
