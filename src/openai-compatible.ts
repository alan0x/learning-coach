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
const RESERVED_REQUEST_FIELDS = new Set(["model", "messages", "response_format", "stream", "stream_options", "max_tokens"]);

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

export interface OpenAiCompatibleRequestInput {
  model: string;
  systemTexts: readonly string[];
  prompt: string;
  media?: { mimeType: string; data: string };
  responseSchema?: Record<string, unknown>;
  maxTokens: number;
  schemaInPrompt: boolean;
  requestOptions: Record<string, unknown>;
}

export function openAiCompatibleRequestBody(input: OpenAiCompatibleRequestInput): string {
  const schema = input.responseSchema ? standardJsonSchema(input.responseSchema) as Record<string, unknown> : undefined;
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
  return JSON.stringify({
    model: input.model,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    temperature: 0,
    ...input.requestOptions,
    max_tokens: input.maxTokens,
    response_format: schema
      ? { type: "json_schema", json_schema: { name: "reply", strict: true, schema } }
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
    return { ...geminiShapedPayload(text, "aborted", usage), abortMessage: abortMessage.slice(0, 500) };
  }
  return geminiShapedPayload(text, finishReason, usage);
}
