/**
 * Translation layer for OpenAI Chat Completions-compatible endpoints (vLLM, llama.cpp, DashScope compatible mode, …).
 *
 * Coach builds every structured request in Gemini's terms (system instruction, user parts, responseJsonSchema). This
 * module carries the same request to a Chat Completions endpoint and brings the reply back in Gemini's shape, so the
 * rest of Coach (validation, retries, traces) is provider-blind. It changes no prompt and no schema meaning:
 *
 * - Dialect. Coach's schema is written in Gemini's dialect: `nullable: true` and `propertyOrdering`. Standard JSON
 *   Schema has neither; a standard decoder ignores `nullable`, so a field Coach allows to be null could never be null
 *   (Qwen test 2026-12-11: the image lesson's clarify reply was impossible until `nullable` was written as
 *   `anyOf [.., {type: null}]`). The same meaning is written in the standard form.
 * - Visibility. Gemini gives the response schema to the model as input. A Chat Completions server may only use it to
 *   mask tokens (vLLM does), so the model writes into a structure it cannot see (Qwen test: 42–56 structural rejections
 *   with the schema hidden, 1 with the same schema shown). When asked, the same schema is also stated in the system
 *   prompt.
 * - Transport. The reply is streamed, so a long generation (a reasoning model, a loaded server) is not cut by the HTTP
 *   client's 300 s wait for response headers; the stream is folded back into one Gemini-shaped payload.
 */

import { clipped } from "./secrets.js";

export const OPENAI_COMPATIBLE_SCHEMA_LEAD = "The reply is one JSON value that conforms to this JSON Schema (field order as listed):";

type Json = unknown;

/** Gemini-dialect schema → standard JSON Schema with the same meaning. */
export function standardJsonSchema(node: Json): Json {
  if (Array.isArray(node)) return node.map(standardJsonSchema);
  if (!node || typeof node !== "object") return node;
  const source = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (key === "propertyOrdering" || key === "nullable") continue;
    // Property names and $defs names are data, not keywords: translate their values only.
    out[key] = key === "properties" || key === "$defs" || key === "definitions"
      ? mapValues(value, standardJsonSchema)
      : standardJsonSchema(value);
  }
  return source.nullable === true ? { anyOf: [out, { type: "null" }] } : out;
}

function mapValues(value: unknown, map: (child: unknown) => unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return map(value);
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, child]) => [key, map(child)]));
}

/** Request fields the operator may set for a model (sampling, a chat template's thinking switch, …). */
const RESERVED_REQUEST_FIELDS = new Set(["model", "messages", "response_format", "stream", "stream_options", "max_tokens", "max_completion_tokens"]);

export function parseOpenAiCompatibleRequestOptions(raw: string | undefined, label = "OLL_OPENAI_REQUEST_OPTIONS"): Record<string, unknown> {
  if (!raw?.trim()) return {};
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    throw new Error(`${label} must be a JSON object: ${(error as Error).message}`);
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be a JSON object`);
  const reserved = Object.keys(value).filter((key) => RESERVED_REQUEST_FIELDS.has(key));
  if (reserved.length) throw new Error(`${label} may not set ${reserved.join(", ")}: Coach writes them`);
  return value as Record<string, unknown>;
}

/**
 * OpenAI's strict mode accepts a subset of JSON Schema (OpenAI Structured Outputs guide, read 2026-12-11): every
 * property is listed in `required`, and every object sets `additionalProperties: false`. An optional field is written as
 * a required one that may be null. This turns a standard schema (from `standardJsonSchema`) into that form; Coach's
 * schema itself is unchanged. `withoutAddedNulls` removes the nulls this lets the model write, so Coach reads the reply
 * as it would read Gemini's. Nesting is not changed: Coach's deepest path is 10 objects (0.48.0, the figure's point labels), at OpenAI's limit of 10;
 * 13 levels when arrays count, which OpenAI's guide does not settle.
 */
export function openAiStrictSchema(node: Json): Json {
  if (Array.isArray(node)) return node.map(openAiStrictSchema);
  if (!node || typeof node !== "object") return node;
  const source = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    out[key] = key === "properties" || key === "$defs" || key === "definitions"
      ? mapValues(value, openAiStrictSchema)
      : openAiStrictSchema(value);
  }
  if (source.properties && typeof source.properties === "object") {
    const required = new Set(Array.isArray(source.required) ? source.required as string[] : []);
    const properties = out.properties as Record<string, Json>;
    for (const [name, property] of Object.entries(properties)) {
      if (!required.has(name) && !admitsNull(property)) properties[name] = { anyOf: [property, { type: "null" }] };
    }
    out.required = Object.keys(properties);
    if (out.additionalProperties === undefined) out.additionalProperties = false;
  }
  return out;
}

function admitsNull(schema: Json): boolean {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return false;
  const node = schema as Record<string, unknown>;
  if (node.type === "null" || (Array.isArray(node.type) && node.type.includes("null"))) return true;
  if (Array.isArray(node.enum) && node.enum.includes(null)) return true;
  if ("const" in node && node.const === null) return true;
  return Array.isArray(node.anyOf) && node.anyOf.some((branch) => admitsNull(branch as Json));
}

/**
 * Takes back the nulls `openAiStrictSchema` allowed: a null whose property is optional in `schema` (a standard schema)
 * and could not be null there is removed. Everything else is kept as written.
 */
export function withoutAddedNulls(value: unknown, schema: Json, defs?: Record<string, Json>): unknown {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return value;
  const node = schema as Record<string, unknown>;
  const localDefs = (node.$defs ?? node.definitions) as Record<string, Json> | undefined;
  const scope = localDefs ? { ...defs, ...localDefs } : defs;
  if (typeof node.$ref === "string") {
    const target = scope?.[node.$ref.replace(/^#\/(?:\$defs|definitions)\//u, "")];
    return target === undefined ? value : withoutAddedNulls(value, target, scope);
  }
  if (Array.isArray(node.anyOf)) {
    if (value === null) return value;
    // The branch the value was written to: one that admits it (`branchAdmits`). When none does, or several do and
    // would take back different nulls, the value is left as written for Coach's validator to judge.
    const results = (node.anyOf as Json[])
      .filter((candidate) => branchAdmits(value, candidate, scope))
      .map((candidate) => withoutAddedNulls(value, candidate, scope));
    if (!results.length) return value;
    const first = JSON.stringify(results[0]);
    return results.every((result) => JSON.stringify(result) === first) ? results[0] : value;
  }
  if (Array.isArray(value)) return node.items === undefined ? value : value.map((item) => withoutAddedNulls(item, node.items as Json, scope));
  if (!value || typeof value !== "object" || !node.properties || typeof node.properties !== "object") return value;
  const properties = node.properties as Record<string, Json>;
  const required = new Set(Array.isArray(node.required) ? node.required as string[] : []);
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    const property = properties[key];
    if (item === null && property !== undefined && !required.has(key) && !admitsNull(resolveRef(property, scope))) continue;
    out[key] = property === undefined ? item : withoutAddedNulls(item, property, scope);
  }
  return out;
}

function resolveRef(schema: Json, defs?: Record<string, Json>): Json {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return schema;
  const ref = (schema as Record<string, unknown>).$ref;
  return typeof ref === "string" ? defs?.[ref.replace(/^#\/(?:\$defs|definitions)\//u, "")] ?? schema : schema;
}

/** Whether `value` has the schema's kind, and its enum or const value when it names one (not looking inside). */
function kindMatches(value: unknown, schema: Json, defs?: Record<string, Json>): boolean {
  const node = resolveRef(schema, defs);
  if (!node || typeof node !== "object" || Array.isArray(node)) return true;
  const { type, properties, items, enum: choices, anyOf } = node as Record<string, unknown>;
  if (Array.isArray(anyOf)) return (anyOf as Json[]).some((branch) => kindMatches(value, branch, defs));
  if (Array.isArray(choices)) return choices.some((choice) => choice === value);
  if ("const" in node) return (node as Record<string, unknown>).const === value;
  const kind = value === null ? "null" : Array.isArray(value) ? "array" : Number.isInteger(value) ? "integer" : typeof value;
  const types = Array.isArray(type) ? type as string[] : typeof type === "string" ? [type] : properties ? ["object"] : items ? ["array"] : [];
  return !types.length || types.includes(kind) || (kind === "integer" && types.includes("number"));
}

/**
 * Whether `value` can have been written to this branch of an `anyOf`: its kind; and for an object, every property the
 * branch requires (present, and not null unless the branch allows it), no property a closed branch does not list, and
 * each present value's kind, enum and const. A null in an optional property is what the strict schema added, so it
 * decides nothing. Object branches told apart only by deeper content are not separated here: `withoutAddedNulls` then
 * keeps the value as written unless every such branch takes back the same nulls.
 */
function branchAdmits(value: unknown, schema: Json, defs?: Record<string, Json>): boolean {
  const node = resolveRef(schema, defs);
  if (!node || typeof node !== "object" || Array.isArray(node)) return true;
  if (!kindMatches(value, node, defs)) return false;
  const { properties, required, additionalProperties } = node as Record<string, unknown>;
  if (!value || typeof value !== "object" || Array.isArray(value) || !properties || typeof properties !== "object") return true;
  const fields = value as Record<string, unknown>;
  const listed = properties as Record<string, Json>;
  for (const name of Array.isArray(required) ? required as string[] : []) {
    if (!(name in fields)) return false;
    if (fields[name] === null && !admitsNull(resolveRef(listed[name], defs))) return false;
  }
  for (const [key, item] of Object.entries(fields)) {
    if (listed[key] === undefined) {
      if (additionalProperties === false) return false;
      continue;
    }
    if (item !== null && !kindMatches(item, listed[key], defs)) return false;
  }
  return true;
}

/** A reply's text with `withoutAddedNulls` applied; text that does not parse is returned as it is, for Coach to judge. */
export function openAiStrictReplyText(text: string, responseSchema: Record<string, unknown>): string {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return text;
  }
  return JSON.stringify(withoutAddedNulls(value, standardJsonSchema(responseSchema)));
}

export interface OpenAiCompatiblePreset {
  requestOptions: Record<string, unknown>;
  strictSchema: boolean;
  maxTokensField: "max_tokens" | "max_completion_tokens";
}

/**
 * Request settings for a user's own model (the profile route), by provider family and model. A family's own rule comes
 * from the provider qualification runs (docs/PROVIDER_QUALIFICATION.md) or the provider's documentation; a model with
 * no rule is asked with the route's defaults.
 * - dashscope: Qwen thinks by default; `enable_thinking: false` (qwen3.8-flash 90/91, Qwen4-35B-A3B 77/91, 2026-12-11).
 * - openai: strict mode needs the strict schema; the API wants `max_completion_tokens`; its reasoning models (GPT-5,
 *   o-series) refuse `temperature`. Not run yet.
 * - openrouter: only providers that accept `response_format`; OpenAI models get the strict schema. Not run yet.
 */
export function profileModelPreset(family: string, model: string): OpenAiCompatiblePreset {
  const preset: OpenAiCompatiblePreset = { requestOptions: {}, strictSchema: false, maxTokensField: "max_tokens" };
  const id = model.toLowerCase();
  if (family === "dashscope") preset.requestOptions = { enable_thinking: false };
  if (family === "openai") {
    preset.strictSchema = true;
    preset.maxTokensField = "max_completion_tokens";
    if (/^(?:gpt-5|o\d)/u.test(id)) preset.requestOptions = { temperature: null };
  }
  if (family === "openrouter") {
    preset.requestOptions = { provider: { require_parameters: true } };
    preset.strictSchema = id.startsWith("openai/");
  }
  return preset;
}

export interface OpenAiCompatibleRequestInput {
  model: string;
  systemTexts: readonly string[];
  prompt: string;
  media?: { mimeType: string; data: string };
  responseSchema?: Record<string, unknown>;
  maxTokens: number;
  schemaInPrompt: boolean;
  requestOptions: Record<string, unknown>;
  /** Translate the schema for OpenAI's strict mode (`openAiStrictSchema`). */
  strictSchema?: boolean;
  /** The field that carries the token limit: `max_tokens`, or `max_completion_tokens` for OpenAI's own API. */
  maxTokensField?: "max_tokens" | "max_completion_tokens";
}

export function openAiCompatibleRequestBody(input: OpenAiCompatibleRequestInput): string {
  const standard = input.responseSchema ? standardJsonSchema(input.responseSchema) : undefined;
  const schema = (standard && input.strictSchema ? openAiStrictSchema(standard) : standard) as Record<string, unknown> | undefined;
  const system = [
    ...input.systemTexts,
    ...(schema && input.schemaInPrompt ? [`${OPENAI_COMPATIBLE_SCHEMA_LEAD}\n${JSON.stringify(schema)}`] : []),
  ].join("\n\n");
  const user = input.media
    ? [
        { type: "text", text: input.prompt },
        { type: "image_url", image_url: { url: `data:${input.media.mimeType};base64,${input.media.data}` } },
      ]
    : input.prompt;
  // An option set to null removes a field Coach would send (OpenAI's reasoning models refuse `temperature`).
  const options = Object.entries({ temperature: 0, ...input.requestOptions });
  return JSON.stringify({
    model: input.model,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    ...Object.fromEntries(options.filter(([, value]) => value !== null)),
    [input.maxTokensField ?? "max_tokens"]: input.maxTokens,
    // `strict: true` is OpenAI's promise that the schema is in its strict form: sent only when it is.
    response_format: schema
      ? { type: "json_schema", json_schema: { name: "reply", ...(input.strictSchema ? { strict: true } : {}), schema } }
      : { type: "json_object" },
    stream: true,
    stream_options: { include_usage: true },
  });
}

interface ChatUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  completion_tokens_details?: { reasoning_tokens?: number };
}

const FINISH_REASONS: Record<string, string> = { stop: "STOP", length: "MAX_TOKENS", content_filter: "SAFETY", aborted: "OTHER" };

/** One Chat Completions reply (text, finish reason, usage) in the shape Coach reads from Gemini. */
export function geminiShapedPayload(text: string, finishReason: string | undefined, usage: ChatUsage | undefined): Record<string, unknown> {
  const reasoning = usage?.completion_tokens_details?.reasoning_tokens;
  const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
  return {
    candidates: [{
      ...(finishReason ? { finishReason: FINISH_REASONS[finishReason] ?? finishReason.toUpperCase() } : {}),
      content: { role: "model", parts: [{ text }] },
    }],
    usageMetadata: {
      ...(number(usage?.prompt_tokens) ? { promptTokenCount: usage.prompt_tokens } : {}),
      ...(number(usage?.completion_tokens)
        ? { candidatesTokenCount: usage.completion_tokens - (number(reasoning) ? reasoning : 0) } : {}),
      ...(number(reasoning) && reasoning > 0 ? { thoughtsTokenCount: reasoning } : {}),
      ...(number(usage?.total_tokens) ? { totalTokenCount: usage.total_tokens } : {}),
    },
  };
}

export class OpenAiCompatibleStreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenAiCompatibleStreamError";
  }
}

/**
 * Reads a successful response: a server-sent event stream, or one JSON completion from a server that ignored
 * `stream`. Reasoning deltas (`reasoning_content`, `reasoning`) are not part of the reply and are only counted.
 *
 * A server may end the stream with an error event after the reply has begun (Alibaba Model Studio: "Model output became
 * abnormal while generating a JSON response for response_format", qwen4-35b-a3b, 2026-12-11). That is Gemini's reply
 * that stops for another reason: the text so far with finish reason OTHER, which Coach treats as it treats Gemini's (an
 * empty reply, or text that does not parse, is a fault of the reply and is asked for again). `abortMessage` keeps the
 * server's words for the trace.
 */
export async function readOpenAiCompatibleResponse(response: Response): Promise<Record<string, unknown>> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream")) {
    const payload = JSON.parse(await response.text()) as {
      choices?: Array<{ finish_reason?: string; message?: { content?: unknown } }>;
      usage?: ChatUsage;
    };
    const choice = payload.choices?.[0];
    const content = typeof choice?.message?.content === "string" ? choice.message.content : "";
    return geminiShapedPayload(content, choice?.finish_reason ?? undefined, payload.usage);
  }
  if (!response.body) throw new OpenAiCompatibleStreamError("stream response has no body");
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let finishReason: string | undefined;
  let usage: ChatUsage | undefined;
  let abortMessage: string | undefined;
  const takeEvent = (event: string): void => {
    const data = event.split(/\r?\n/u)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data || data === "[DONE]") return;
    const chunk = JSON.parse(data) as {
      error?: { message?: string } | string;
      usage?: ChatUsage | null;
      choices?: Array<{ finish_reason?: string | null; delta?: { content?: string | null } }>;
    };
    if (chunk.error) {
      abortMessage = typeof chunk.error === "string" ? chunk.error : chunk.error.message ?? JSON.stringify(chunk.error);
      return;
    }
    if (chunk.usage) usage = chunk.usage;
    const choice = chunk.choices?.[0];
    if (!choice) return;
    if (choice.finish_reason) finishReason = choice.finish_reason;
    if (typeof choice.delta?.content === "string") text += choice.delta.content;
  };
  reading: for await (const part of response.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(part, { stream: true });
    let boundary: RegExpExecArray | null;
    while ((boundary = /\r?\n\r?\n/u.exec(buffer))) {
      takeEvent(buffer.slice(0, boundary.index));
      buffer = buffer.slice(boundary.index + boundary[0].length);
      if (abortMessage !== undefined) break reading;
    }
  }
  if (abortMessage === undefined) {
    buffer += decoder.decode();
    if (buffer.trim()) takeEvent(buffer);
  }
  if (abortMessage !== undefined) {
    return { ...geminiShapedPayload(text, "aborted", usage), abortMessage: clipped(abortMessage, 500) };
  }
  return geminiShapedPayload(text, finishReason, usage);
}
