import { appendFileSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { frameRawReply } from "./raw-reply.js";
import { clipped, holdSecret, withoutSecrets } from "./secrets.js";
import { isNetworkError, safeCode, transportFacts, withoutNetworkDetails } from "./transport-facts.js";
import { checkPluginIds, parsePluginSignal, PluginSignalError, pluginsOutsideScope, shadowScope, type PluginSignal } from "./plugin-signal.js";
import { ComponentScoresError, NO_SCORES_SENT, noComponents, parseComponentScores, parseComponentScoresUnavailable, type ComponentScores, type ComponentScoresUnavailable } from "./component-scope.js";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { OpenAiCompatibleStreamError, openAiCompatibleRequestBody, openAiStrictReplyText, parseOpenAiCompatibleRequestOptions, readOpenAiCompatibleResponse } from "./openai-compatible.js";
import { createHash, createSign } from "node:crypto";

import {
  compileMathExpression,
  type AuthoringLesson,
} from "octos-lesson-language";
import {
  buildImplicitSurfaceObject,
  implicitSurfaceDomain,
} from "./scene3d-surfaces.js";
import { routeSelectionPlot } from "./selection-plot-routing.js";
import {
  FAILURE_TEXT,
  WORKSHEET_TRANSCRIPTION_MAX_TOKENS,
  WORKSHEET_TRANSCRIPTION_PROMPT,
  WORKSHEET_TRANSCRIPTION_SCHEMA,
  WORKSHEET_TRANSCRIPTION_SYSTEM_PROMPT,
  WORKSHEET_TRANSCRIPTION_TOOL,
  WorksheetTranscriptionError,
  isRetryable,
  isVisionRefusal,
  parseWorksheetTranscriptionInput,
  parseWorksheetTranscriptionReply,
  type WorksheetTranscription,
} from "./worksheet-transcription.js";
import { TOPIC_ANALYSIS_TOOL_NAME, TopicAnalysisError, analyzeTopics, loadTopicCatalog, parseTopicAnalysisInput, submitTopicAnalysis } from "./topic-analysis.js";

import { PHASE3_HELIUM_MODEL, PHASE3_HELIUM_PRESET_ID, presetSystemTexts, presetThinkingLevel } from "./model-presets.js";
export { PHASE3_HELIUM_MODEL, PHASE3_TEACHING_PARAGRAPH, presetSystemTexts, presetThinkingLevel } from "./model-presets.js";
export { routeSelectionPlot } from "./selection-plot-routing.js";
export { openAiStrictSchema, standardJsonSchema, withoutAddedNulls } from "./openai-compatible.js";
export type { SelectionPlotRoute } from "./selection-plot-routing.js";
import { completedJsonObjectProperty } from "./json-stream.js";
import { inlinedSchemaBytes, vertexBootstrapSchema, VERTEX_SCHEMA_BUDGET_BYTES } from "./provider-schema-budget.js";

const TOOL_NAME = "oll_generate_lesson";
import {
  INK_TO_MATH_SCHEMA,
  OCTO_QUESTION_SCHEMA,
  REVIEW_SCHEMA,
  TEACH_INK_TO_MATH_TOOL,
  TEACH_OCTO_QUESTION_TOOL,
  TEACH_REVIEW_TOOL,
  inkToMathPrompts,
  octoQuestionPrompts,
  parseInkToMath,
  parseInkToMathInput,
  parseOctoQuestion,
  parseOctoQuestionInput,
  parseReview,
  parseReviewInput,
  reviewPrompts,
} from "./learner-teaching.js";
const SELECTION_TOOL_NAME = "oll_enhance_selection";
const SELECTION_CLASSIFICATION_TOOL_NAME = "oll_classify_selection";
const DEFAULT_MODEL = "gemini-3.6-flash";
const DEFAULT_VERTEX_LOCATION = "global";
const DEFAULT_TIMEOUT_MS = 180_000;
const DEFAULT_TOTAL_TIMEOUT_MS = 270_000;
const DEFAULT_MAX_TOKENS = 32_768;
const DEFAULT_VERTEX_REQUEST_ATTEMPTS = 3;
const DEFAULT_MODEL_REQUEST_ATTEMPTS = 3;
const MAX_CONTEXT_LENGTH = 24_000;
const MAX_ERROR_BODY_LENGTH = 4_000;
const LEARN_TRACE_SCHEMA = "octos.learn.trace.v1";

interface ToolInput {
  turn_id: string;
  learner_request: string;
  request_source: "self_contained" | "current_image" | "ink_selection";
  language?: string;
  tutor_context?: string;
  learner_context?: string;
  teacher_profile?: string;
  learner_background?: string;
  current_lesson?: string;
  teacher_experiences?: string;
  input_modality?: "text" | "voice";
  camera_media?: string;
  selection_media?: string;
  client_timing?: ClientTiming;
  /** The host's subject signal (P2 shadow mode); logged, never used to scope requests yet. */
  plugin_signal?: PluginSignal;
  /** The host selector's score for each component (owner, 2026-11-28); the lesson is offered only the picked ones. */
  component_scores?: ComponentScores;
  sandbox_widgets_enabled?: boolean;
  /** Why the host has no scores (owner, 2026-11-28): the lesson is offered no component. */
  component_scores_unavailable?: ComponentScoresUnavailable;
}

interface ClientTiming {
  submitted_at_epoch_ms?: number;
  camera_capture_started_at_epoch_ms?: number;
  camera_capture_completed_at_epoch_ms?: number;
  audio_upload_started_at_epoch_ms?: number;
  audio_upload_completed_at_epoch_ms?: number;
  media_upload_started_at_epoch_ms?: number;
  media_upload_completed_at_epoch_ms?: number;
  voice_admission_started_at_epoch_ms?: number;
  voice_admission_completed_at_epoch_ms?: number;
  skill_invocation_started_at_epoch_ms?: number;
  camera_media_bytes?: number;
}

const CLIENT_TIMING_FIELDS = [
  "submitted_at_epoch_ms",
  "camera_capture_started_at_epoch_ms",
  "camera_capture_completed_at_epoch_ms",
  "audio_upload_started_at_epoch_ms",
  "audio_upload_completed_at_epoch_ms",
  "media_upload_started_at_epoch_ms",
  "media_upload_completed_at_epoch_ms",
  "voice_admission_started_at_epoch_ms",
  "voice_admission_completed_at_epoch_ms",
  "skill_invocation_started_at_epoch_ms",
  "camera_media_bytes",
] as const satisfies readonly (keyof ClientTiming)[];

type SelectionContentKind = "text" | "math" | "geometry" | "data" | "unknown";
type SelectionToolId = "explain" | "check-and-suggest" | "generate-plot" | "custom-question";
type SelectionDeliveryMode = "card" | "board-writing";

interface SelectionBoardTargetRef {
  target_id: string;
  node_id: string;
  element_id?: string;
  kind: string;
  label?: string;
  value?: unknown;
  world_bounds: { x: number; y: number; width: number; height: number };
  overlap: number;
  distance: number;
  z_index: number;
}

interface SelectionToolInput {
  language?: string;
  capabilities?: string[];
  turn_id: string;
  learner_request: string;
  delivery_mode?: SelectionDeliveryMode;
  source: {
    source_id: string;
    document_id: string;
    document_version: number;
    bounds: { x: number; y: number; width: number; height: number };
    checksum: { algorithm: "sha-256"; value: string };
  };
  content_hint: SelectionContentKind;
  tool_id: SelectionToolId;
  board: {
    board_id: string;
    revision: number;
    targets: SelectionBoardTargetRef[];
  };
  selection_media?: string;
  recognized_content?: string;
  recognition_confidence?: "high" | "medium" | "low";
  lesson_title?: string;
  board_summary?: string;
}

interface SelectionClassification {
  kind: SelectionContentKind;
  content: string;
  confidence: "high" | "medium" | "low";
}

interface SelectionEnhancementArtifact {
  profile: "octos.selection-enhancement";
  version: "0.2" | "0.3";
  turn_id: string;
  created_at: string;
  source: SelectionToolInput["source"];
  board: SelectionToolInput["board"];
  tool_id: SelectionToolId;
  interpretation: {
    kind: SelectionContentKind;
    content: string;
    confidence: "high" | "medium" | "low";
  };
  response:
    | { kind: "board_writing"; title: string; text: string; lines: string[] }
    | { kind: "explanation"; title: string; text: string; items?: string[] }
    | {
        kind: "plot";
        title: string;
        text: string;
        expression: string;
        plot_kind?: "explicit" | "implicit";
        level?: number;
        samples?: number;
        x_range: { min: number; max: number };
        y_range: { min: number; max: number };
      }
    | {
        kind: "scene3d";
        title: string;
        text: string;
        content: {
          title: string;
          fallback: string;
          axes: boolean;
          camera: { yaw: number; pitch: number; zoom: number };
          objects: Array<Record<string, unknown>>;
        };
      }
    | {
        kind: "unsupported";
        title: string;
        text: string;
        reason_code:
          | "unreadable_expression"
          | "unsupported_variables"
          | "unsupported_representation"
          | "unsafe_complexity";
        alternatives?: string[];
      };
}

type JsonSchema = Record<string, unknown>;
interface VertexServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

interface RouteTrace {
  routeSource?: "profile" | "env";
  configRevision?: string;
}

export interface VertexClient extends RouteTrace {
  provider?: "vertex";
  endpoint: string;
  model: string;
  accessToken: string;
  paygoMode?: "standard" | "priority";
  timeoutMs: number;
  maxTokens: number;
  requestAttempts: number;
  deadlineAt?: number;
}

export interface ApiKeyModelClient extends RouteTrace {
  provider: "gemini";
  endpoint: string;
  model: string;
  apiKey: string;
  timeoutMs: number;
  maxTokens: number;
  requestAttempts: number;
  deadlineAt?: number;
}

/**
 * An OpenAI Chat Completions-compatible endpoint (operator route only: `OLL_PROVIDER=openai-compatible`). Requests are
 * translated by `openai-compatible.ts`; see there for what the translation does and why.
 */
export interface OpenAiCompatibleClient extends RouteTrace {
  provider: "openai-compatible";
  endpoint: string;
  model: string;
  apiKey: string;
  /** State the response schema in the system prompt too (a server may only use it to mask tokens). */
  schemaInPrompt: boolean;
  /** Operator-set request fields for this model (sampling, a chat template's thinking switch, …). */
  requestOptions: Record<string, unknown>;
  /** OpenAI's strict-mode schema form (`OLL_OPENAI_STRICT_SCHEMA=1`), for OpenAI models directly or through a router. */
  strictSchema: boolean;
  /** `OLL_OPENAI_MAX_TOKENS_FIELD`: OpenAI's own API wants `max_completion_tokens`. */
  maxTokensField: "max_tokens" | "max_completion_tokens";
  timeoutMs: number;
  maxTokens: number;
  requestAttempts: number;
  deadlineAt?: number;
}

export type StructuredModelClient = VertexClient | ApiKeyModelClient | OpenAiCompatibleClient;

type StructuredModelProvider = "vertex" | "gemini" | "openai-compatible";

export interface StructuredModelRouter {
  readonly primaryClient: StructuredModelClient;
  readonly fallbackClient?: StructuredModelClient;
  readonly hedgeDelayMs: number;
  call(request: StructuredModelRequest): Promise<string>;
  rejectLastResponse(): void;
}

type ThinkingLevel = "MINIMAL" | "LOW" | "MEDIUM" | "HIGH";

export interface StructuredModelRequest {
  label:
    | "lesson-plan-bootstrap"
    | "lesson-plan-outline"
    | "lesson-plan-section"
    | "selection-enhancement"
    | "selection-classification"
    | "topic-analysis-search"
    | "topic-analysis-result"
    | "teach-octo-question"
    | "teach-ink-to-math"
    | "teach-review"
    | "worksheet-transcription";
  /**
   * The request holds a child's handwriting. Nothing the provider sends back is logged, traced or put in an error: a
   * refusal can repeat the whole image.
   */
  confidential?: true;
  turnId: string;
  systemPrompt: string;
  prompt: string;
  /**
   * Provider-side JSON grammar. Omit only for controlled evaluation of
   * Vertex JSON mode; all generated values still pass the same local Lesson
   * Plan/OLL validators before they can reach the runtime.
   */
  responseSchema?: JsonSchema;
  /** Applies even when the bootstrap had no room for widget fields. */
  vertexSchemaBudgetBytes?: number;
  maxTokens?: number;
  thinkingLevel?: ThinkingLevel;
  signal?: AbortSignal;
  media?: { mimeType: "image/png" | "image/jpeg" | "image/webp"; data: string };
  lessonPlanPart?: "bootstrap" | "outline" | "section" | "practice" | "visual_parameters";
  lessonPlanSection?: number;
  lessonPlanAttempt?: number;
}

class ToolExecutionError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly partialResponse?: string,
    /** The provider's own message for a refused request (`error.message` of its body), for the trace. */
    readonly providerMessage?: string,
    /** A confidential request keeps the kind of refusal, never the provider's text. */
    readonly refusal?: { status: number; image: boolean; model: boolean; globalAuth: boolean },
  ) {
    super(message);
    this.name = "ToolExecutionError";
  }

  get imageRefused(): boolean { return this.refusal?.image ?? false; }
}

function requireNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label} must be a non-empty string`);
  }
  return value.trim();
}

function parsePositiveInteger(value: string | undefined, fallback: number, label: string): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${label} must be a positive integer`);
  }
  return parsed;
}

function parseThinkingLevel(value: string | undefined, label: string): ThinkingLevel | undefined {
  if (!value?.trim()) return undefined;
  const level = value.trim().toUpperCase();
  if (level !== "MINIMAL" && level !== "LOW" && level !== "MEDIUM" && level !== "HIGH") {
    throw new Error(`${label} must be MINIMAL, LOW, MEDIUM, or HIGH`);
  }
  return level;
}

type ThinkingClient = Pick<StructuredModelClient, "provider" | "model">;

function usesGoogleThinkingLevels(client: ThinkingClient): boolean {
  return client.provider !== "openai-compatible" && !/^(?:models\/)?gemini-2\.5-/u.test(client.model);
}

function thinkingLevelForModel(model: string, level: ThinkingLevel | undefined): ThinkingLevel | undefined {
  return level === "MINIMAL" && !/^(?:models\/)?gemini-3(?:\.\d+)?-flash(?:-|$)/u.test(model) ? "LOW" : level;
}

function configuredThinkingLevel(
  { label, thinkingLevel }: Pick<StructuredModelRequest, "label" | "thinkingLevel">,
  client: ThinkingClient,
): ThinkingLevel | undefined {
  if (!usesGoogleThinkingLevels(client)) return undefined;
  if (thinkingLevel) return thinkingLevelForModel(client.model, thinkingLevel);
  const safeDefault: ThinkingLevel = "LOW";
  if (label === "worksheet-transcription") return worksheetTranscriptionThinkingLevel(client) ?? safeDefault;
  const environmentName = label === "lesson-plan-bootstrap" || label === "lesson-plan-outline"
    ? "OLL_TASK_THINKING_LEVEL"
    : label === "lesson-plan-section"
      ? "OLL_SECTION_THINKING_LEVEL"
      : label === "selection-enhancement"
        ? "OLL_SELECTION_THINKING_LEVEL"
        : label === "topic-analysis-search" || label === "topic-analysis-result"
          ? "OLL_TOPIC_ANALYSIS_THINKING_LEVEL"
          : "OLL_SELECTION_CLASSIFICATION_THINKING_LEVEL";
  const level = parseThinkingLevel(process.env[environmentName], environmentName)
    ?? parseThinkingLevel(process.env.OLL_THINKING_LEVEL, "OLL_THINKING_LEVEL")
    // A model preset (src/model-presets.ts) only where no environment setting decides; none for most models.
    ?? presetThinkingLevel(client.model, label)
    ?? safeDefault;
  return thinkingLevelForModel(client.model, level);
}

function validateTurnId(value: unknown): string {
  const turnId = requireNonEmptyString(value, "turn_id");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(turnId) || turnId.includes("..")) {
    throw new Error("turn_id contains unsupported path characters");
  }
  return turnId;
}

function truncate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return value.length <= MAX_CONTEXT_LENGTH
    ? value
    : `${value.slice(0, MAX_CONTEXT_LENGTH)}\n[context truncated]`;
}

function parseClientTiming(value: unknown): ClientTiming | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ToolExecutionError(
      "LESSON_CLIENT_TIMING_INVALID",
      "client_timing must be an object",
    );
  }
  const candidate = value as Record<string, unknown>;
  const allowedFields = new Set<string>(CLIENT_TIMING_FIELDS);
  for (const field of Object.keys(candidate)) {
    if (!allowedFields.has(field)) {
      throw new ToolExecutionError(
        "LESSON_CLIENT_TIMING_INVALID",
        `client_timing does not accept '${field}'`,
      );
    }
  }
  const timing: ClientTiming = {};
  for (const field of CLIENT_TIMING_FIELDS) {
    const item = candidate[field];
    if (item === undefined) continue;
    if (typeof item !== "number" || !Number.isSafeInteger(item) || item < 0) {
      throw new ToolExecutionError(
        "LESSON_CLIENT_TIMING_INVALID",
        `client_timing.${field} must be a non-negative safe integer`,
      );
    }
    timing[field] = item;
  }
  return timing;
}

function parseCompleteLessonInput(raw: string): ToolInput {
  let candidate: unknown;
  try {
    candidate = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Tool input is not valid JSON: ${(error as Error).message}`);
  }
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    throw new Error("Tool input must be a JSON object");
  }
  const input = candidate as Record<string, unknown>;
  if (input.request_source !== "self_contained"
    && input.request_source !== "current_image"
    && input.request_source !== "ink_selection") {
    throw new ToolExecutionError(
      "LESSON_REQUEST_SOURCE_UNSUPPORTED",
      "Complete lesson generation accepts self_contained, current_image, or ink_selection requests only",
    );
  }
  const allowedFields = new Set([
    "turn_id",
    "learner_request",
    "request_source",
    "language",
    "tutor_context",
    "learner_context",
    "teacher_profile",
    "learner_background",
    "current_lesson",
    "teacher_experiences",
    "input_modality",
    "camera_media",
    "selection_media",
    "client_timing",
    "plugins",
    "plugin_confidence",
    "plugin_source",
    "component_scores",
    "sandbox_widgets_enabled",
    "component_scores_unavailable",
  ]);
  for (const field of Object.keys(input)) {
    if (!allowedFields.has(field)) {
      throw new ToolExecutionError(
        "LESSON_INPUT_FIELD_UNSUPPORTED",
        `Complete lesson input does not accept '${field}'`,
      );
    }
  }
  if (input.input_modality !== undefined
    && input.input_modality !== "text"
    && input.input_modality !== "voice") {
    throw new ToolExecutionError(
      "LESSON_INPUT_MODALITY_UNSUPPORTED",
      "input_modality must be text or voice",
    );
  }
  if (input.request_source === "self_contained"
    && (input.camera_media !== undefined || input.selection_media !== undefined)) {
    throw new ToolExecutionError(
      "LESSON_IMAGE_UNEXPECTED",
      "self_contained lesson input cannot include image media",
    );
  }
  if (input.request_source === "current_image" && input.selection_media !== undefined) {
    throw new ToolExecutionError(
      "LESSON_SELECTION_IMAGE_UNEXPECTED",
      "current_image lesson input cannot include selection_media",
    );
  }
  if (input.request_source === "ink_selection" && input.camera_media !== undefined) {
    throw new ToolExecutionError(
      "LESSON_CAMERA_IMAGE_UNEXPECTED",
      "ink_selection lesson input cannot include camera_media",
    );
  }
  if (input.request_source === "current_image" && input.camera_media === undefined) {
    throw new ToolExecutionError(
      "LESSON_CAMERA_IMAGE_REQUIRED",
      "Camera lesson generation requires one camera image",
    );
  }
  if (input.request_source === "ink_selection" && input.selection_media === undefined) {
    throw new ToolExecutionError(
      "LESSON_SELECTION_IMAGE_REQUIRED",
      "Selection lesson generation requires one selection image",
    );
  }
  let pluginSignal: PluginSignal | undefined;
  try {
    pluginSignal = parsePluginSignal(input);
  } catch (error) {
    if (error instanceof PluginSignalError) throw new ToolExecutionError(error.code, error.message);
    throw error;
  }
  if (input.sandbox_widgets_enabled !== undefined && typeof input.sandbox_widgets_enabled !== "boolean") {
    throw new ToolExecutionError("LESSON_INPUT_INVALID", "sandbox_widgets_enabled must be a boolean");
  }
  let componentScores: ComponentScores | undefined;
  let componentScoresUnavailable: ComponentScoresUnavailable | undefined;
  try {
    componentScores = parseComponentScores(input.component_scores);
    componentScoresUnavailable = parseComponentScoresUnavailable(input.component_scores_unavailable, input.component_scores);
  } catch (error) {
    if (error instanceof ComponentScoresError) throw new ToolExecutionError(error.code, error.message);
    throw error;
  }
  return {
    turn_id: validateTurnId(input.turn_id),
    learner_request: requireNonEmptyString(input.learner_request, "learner_request"),
    request_source: input.request_source,
    ...(typeof input.language === "string" ? { language: truncate(input.language) } : {}),
    ...(typeof input.tutor_context === "string"
      ? { tutor_context: truncate(input.tutor_context) }
      : {}),
    ...(typeof input.learner_context === "string"
      ? { learner_context: truncate(input.learner_context) }
      : {}),
    ...(typeof input.teacher_profile === "string" && input.teacher_profile.trim()
      ? { teacher_profile: truncate(input.teacher_profile) }
      : {}),
    ...(typeof input.learner_background === "string" && input.learner_background.trim()
      ? { learner_background: truncate(input.learner_background) }
      : {}),
    ...(typeof input.current_lesson === "string" && input.current_lesson.trim()
      ? { current_lesson: truncate(input.current_lesson) }
      : {}),
    ...(typeof input.teacher_experiences === "string" && input.teacher_experiences.trim()
      ? { teacher_experiences: truncate(input.teacher_experiences) }
      : {}),
    input_modality: input.input_modality === "voice" ? "voice" : "text",
    ...(typeof input.camera_media === "string"
      ? { camera_media: requireNonEmptyString(input.camera_media, "camera_media") }
      : {}),
    ...(typeof input.selection_media === "string"
      ? { selection_media: requireNonEmptyString(input.selection_media, "selection_media") }
      : {}),
    ...(input.client_timing !== undefined
      ? { client_timing: parseClientTiming(input.client_timing) }
      : {}),
    ...(pluginSignal ? { plugin_signal: pluginSignal } : {}),
    ...(input.sandbox_widgets_enabled === true ? { sandbox_widgets_enabled: true } : {}),
    ...(componentScores ? { component_scores: componentScores } : {}),
    ...(componentScoresUnavailable ? { component_scores_unavailable: componentScoresUnavailable } : {}),
  };
}

export function parseSelectionToolInput(raw: string): SelectionToolInput {
  let candidate: unknown;
  try {
    candidate = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Tool input is not valid JSON: ${(error as Error).message}`);
  }
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    throw new Error("Selection tool input must be a JSON object");
  }
  const input = candidate as Record<string, unknown>;
  const sourceValue = input.source;
  if (!sourceValue || typeof sourceValue !== "object" || Array.isArray(sourceValue)) {
    throw new Error("source must be an object");
  }
  const source = sourceValue as Record<string, unknown>;
  const boundsValue = source.bounds;
  if (!boundsValue || typeof boundsValue !== "object" || Array.isArray(boundsValue)) {
    throw new Error("source.bounds must be an object");
  }
  const bounds = boundsValue as Record<string, unknown>;
  const finite = (value: unknown, label: string): number => {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`${label} must be finite`);
    }
    return value;
  };
  const width = finite(bounds.width, "source.bounds.width");
  const height = finite(bounds.height, "source.bounds.height");
  if (width <= 0 || height <= 0) throw new Error("source bounds must have positive size");
  const checksumValue = source.checksum;
  if (!checksumValue || typeof checksumValue !== "object" || Array.isArray(checksumValue)) {
    throw new Error("source.checksum must be an object");
  }
  const checksum = checksumValue as Record<string, unknown>;
  if (checksum.algorithm !== "sha-256" || typeof checksum.value !== "string"
    || !/^[a-f0-9]{64}$/.test(checksum.value)) {
    throw new Error("source.checksum must be a sha-256 checksum");
  }
  const documentVersion = source.document_version;
  if (!Number.isSafeInteger(documentVersion) || Number(documentVersion) < 0) {
    throw new Error("source.document_version must be a non-negative integer");
  }
  const contentHint = input.content_hint;
  if (!["text", "math", "geometry", "data", "unknown"].includes(String(contentHint))) {
    throw new Error("content_hint is invalid");
  }
  const confidence = input.recognition_confidence;
  if (confidence !== undefined && !["high", "medium", "low"].includes(String(confidence))) {
    throw new Error("recognition_confidence is invalid");
  }
  const selectionMedia = typeof input.selection_media === "string" && input.selection_media.trim()
    ? input.selection_media.trim()
    : undefined;
  const recognizedContent = typeof input.recognized_content === "string" && input.recognized_content.trim()
    ? truncate(input.recognized_content.trim())
    : undefined;
  if (!selectionMedia && !recognizedContent) {
    throw new Error("selection_media or recognized_content is required");
  }
  const toolId = input.tool_id;
  if (!["explain", "check-and-suggest", "generate-plot", "custom-question"].includes(
    String(toolId),
  )) {
    throw new Error("tool_id is invalid");
  }
  if (toolId === "generate-plot" && contentHint !== "math") {
    throw new Error("generate-plot requires content_hint=math");
  }
  const deliveryMode = input.delivery_mode;
  const capabilities = Array.isArray(input.capabilities)
    ? input.capabilities.filter((value): value is string => value === "board_writing")
    : [];
  if (
    deliveryMode !== undefined
    && deliveryMode !== "card"
    && deliveryMode !== "board-writing"
  ) throw new Error("delivery_mode is invalid");
  if (deliveryMode === "board-writing" && !["check-and-suggest", "custom-question"].includes(String(toolId))) {
    throw new Error("delivery_mode=board-writing is invalid for this tool_id");
  }
  if (deliveryMode === "board-writing" && !capabilities.includes("board_writing")) {
    throw new Error("delivery_mode=board-writing requires the board_writing capability");
  }
  if (deliveryMode === "card" && toolId === "check-and-suggest" && capabilities.includes("board_writing")) {
    throw new Error("capable check-and-suggest requests require delivery_mode=board-writing");
  }
  const boardValue = input.board;
  if (!boardValue || typeof boardValue !== "object" || Array.isArray(boardValue)) {
    throw new Error("board must be an object");
  }
  const board = boardValue as Record<string, unknown>;
  const revision = board.revision;
  if (!Number.isSafeInteger(revision) || Number(revision) < 0) {
    throw new Error("board.revision must be a non-negative integer");
  }
  if (!Array.isArray(board.targets) || board.targets.length > 6) {
    throw new Error("board.targets must contain at most 6 targets");
  }
  const targetIds = new Set<string>();
  const targets = board.targets.map((value, index): SelectionBoardTargetRef => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error(`board.targets[${index}] must be an object`);
    }
    const target = value as Record<string, unknown>;
    const targetId = requireNonEmptyString(
      target.target_id,
      `board.targets[${index}].target_id`,
    );
    if (targetIds.has(targetId)) throw new Error("board.targets contains duplicate target_id");
    targetIds.add(targetId);
    if (!target.world_bounds || typeof target.world_bounds !== "object"
      || Array.isArray(target.world_bounds)) {
      throw new Error(`board.targets[${index}].world_bounds must be an object`);
    }
    const worldBounds = target.world_bounds as Record<string, unknown>;
    const worldWidth = finite(worldBounds.width, `board.targets[${index}].world_bounds.width`);
    const worldHeight = finite(worldBounds.height, `board.targets[${index}].world_bounds.height`);
    if (worldWidth <= 0 || worldHeight <= 0) {
      throw new Error(`board.targets[${index}].world_bounds must have positive dimensions`);
    }
    const overlap = finite(target.overlap, `board.targets[${index}].overlap`);
    if (overlap < 0 || overlap > 1) {
      throw new Error(`board.targets[${index}].overlap must be between 0 and 1`);
    }
    const distance = finite(target.distance, `board.targets[${index}].distance`);
    if (distance < 0) throw new Error(`board.targets[${index}].distance must be non-negative`);
    if (!Number.isSafeInteger(target.z_index)) {
      throw new Error(`board.targets[${index}].z_index must be an integer`);
    }
    let structuredValue: unknown;
    if (target.value_json !== undefined) {
      const valueJson = requireNonEmptyString(
        target.value_json,
        `board.targets[${index}].value_json`,
      );
      if (valueJson.length > 2_000) {
        throw new Error(`board.targets[${index}].value_json is too long`);
      }
      try {
        structuredValue = JSON.parse(valueJson);
      } catch {
        throw new Error(`board.targets[${index}].value_json must be valid JSON`);
      }
    }
    return {
      target_id: targetId,
      node_id: requireNonEmptyString(
        target.node_id,
        `board.targets[${index}].node_id`,
      ),
      ...(typeof target.element_id === "string" && target.element_id.trim()
        ? { element_id: target.element_id.trim() }
        : {}),
      kind: requireNonEmptyString(target.kind, `board.targets[${index}].kind`),
      ...(typeof target.label === "string" && target.label.trim()
        ? { label: truncate(target.label)! }
        : {}),
      ...(structuredValue === undefined ? {} : { value: structuredValue }),
      world_bounds: {
        x: finite(worldBounds.x, `board.targets[${index}].world_bounds.x`),
        y: finite(worldBounds.y, `board.targets[${index}].world_bounds.y`),
        width: worldWidth,
        height: worldHeight,
      },
      overlap,
      distance,
      z_index: Number(target.z_index),
    };
  });
  return {
    turn_id: validateTurnId(input.turn_id),
    learner_request: truncate(requireNonEmptyString(input.learner_request, "learner_request"))!,
    ...(typeof input.language === "string" ? { language: truncate(input.language) } : {}),
    ...(deliveryMode ? { delivery_mode: deliveryMode } : {}),
    capabilities,
    source: {
      source_id: requireNonEmptyString(source.source_id, "source.source_id"),
      document_id: requireNonEmptyString(source.document_id, "source.document_id"),
      document_version: Number(documentVersion),
      bounds: {
        x: finite(bounds.x, "source.bounds.x"),
        y: finite(bounds.y, "source.bounds.y"),
        width,
        height,
      },
      checksum: { algorithm: "sha-256", value: checksum.value },
    },
    content_hint: contentHint as SelectionContentKind,
    tool_id: toolId as SelectionToolId,
    board: {
      board_id: requireNonEmptyString(board.board_id, "board.board_id"),
      revision: Number(revision),
      targets,
    },
    ...(selectionMedia ? { selection_media: selectionMedia } : {}),
    ...(recognizedContent ? { recognized_content: recognizedContent } : {}),
    ...(confidence ? { recognition_confidence: confidence as "high" | "medium" | "low" } : {}),
    ...(typeof input.lesson_title === "string"
      ? { lesson_title: truncate(input.lesson_title) }
      : {}),
    ...(typeof input.board_summary === "string"
      ? { board_summary: truncate(input.board_summary) }
      : {}),
  };
}

function parseSelectionClassificationInput(raw: string): SelectionToolInput {
  let candidate: unknown;
  try {
    candidate = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Tool input is not valid JSON: ${(error as Error).message}`);
  }
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    throw new Error("Selection classification input must be a JSON object");
  }
  const input = parseSelectionToolInput(JSON.stringify({
    ...(candidate as Record<string, unknown>),
    learner_request: "Classify only the selected student ink.",
    content_hint: "unknown",
    tool_id: "custom-question",
  }));
  if (!input.selection_media) {
    throw new Error("selection_media is required for selection classification");
  }
  return input;
}

function schemaDiagnostics(schema: JsonSchema): {
  sha256: string;
  bytes: number;
  action_branches: number;
  definitions: number;
} {
  const serialized = JSON.stringify(schema);
  const definitions = isRecord(schema.$defs) ? schema.$defs : {};
  const action = isRecord(definitions.action) ? definitions.action : {};
  const branches = Array.isArray(action.anyOf) ? action.anyOf.length : 0;
  return {
    sha256: createHash("sha256").update(serialized).digest("hex"),
    bytes: Buffer.byteLength(serialized),
    action_branches: branches,
    definitions: Object.keys(definitions).length,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function parseServiceAccount(): VertexServiceAccount {
  const raw = requireNonEmptyString(process.env.VERTEX_SA_JSON, "VERTEX_SA_JSON");
  let candidate: unknown;
  try {
    candidate = JSON.parse(raw);
  } catch (error) {
    throw new Error(`VERTEX_SA_JSON is not valid JSON: ${(error as Error).message}`);
  }
  const value = candidate as Partial<VertexServiceAccount>;
  return {
    project_id: requireNonEmptyString(value.project_id, "VERTEX_SA_JSON.project_id"),
    client_email: requireNonEmptyString(value.client_email, "VERTEX_SA_JSON.client_email"),
    private_key: requireNonEmptyString(value.private_key, "VERTEX_SA_JSON.private_key"),
    ...(typeof value.token_uri === "string" ? { token_uri: value.token_uri } : {}),
  };
}

function base64Url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

async function vertexAccessToken(account: VertexServiceAccount, timeoutMs: number): Promise<string> {
  const tokenUri = account.token_uri || "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/cloud-platform",
    aud: tokenUri,
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = `${header}.${claims}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const assertion = `${unsigned}.${signer.sign(account.private_key, "base64url")}`;
  const response = await fetch(tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Vertex OAuth failed (${response.status}): ${clipped(body, MAX_ERROR_BODY_LENGTH)}`);
  const payload = JSON.parse(body) as { access_token?: unknown };
  return requireNonEmptyString(payload.access_token, "Vertex OAuth access_token");
}

function vertexEndpoint(project: string, location: string, model: string): string {
  const base = (process.env.VERTEX_BASE_URL || "https://aiplatform.googleapis.com/v1beta1").replace(/\/+$/, "");
  return `${base}/projects/${encodeURIComponent(project)}/locations/${encodeURIComponent(location)}`
    + `/publishers/google/models/${encodeURIComponent(model)}:generateContent`;
}

function directGeminiEndpoint(model: string): string {
  const base = (process.env.OCTOS_PROFILE_LLM_BASE_URL?.trim() || process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta")
    .replace(/\/+$/, "");
  const normalizedModel = model.replace(/^models\//u, "");
  return `${base}/models/${encodeURIComponent(normalizedModel)}:generateContent`;
}

function modelProvider(client: StructuredModelClient): StructuredModelProvider {
  return client.provider ?? "vertex";
}

function providerLabel(provider: StructuredModelProvider): string {
  return provider === "vertex" ? "Vertex" : provider === "gemini" ? "Gemini API" : "OpenAI-compatible API";
}

function providerErrorCode(
  provider: StructuredModelProvider,
  suffix: "TRANSPORT_FAILED" | "SCHEMA_REJECTED" | "REQUEST_FAILED" | "REQUEST_TIMEOUT"
    | "RESPONSE_TRUNCATED" | "RESPONSE_EMPTY",
): string {
  return `${provider.toUpperCase().replace(/-/gu, "_")}_${suffix}`;
}

function geminiResponseContent(
  payload: unknown,
  provider: StructuredModelProvider,
): string {
  const root = payload as {
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ text?: unknown }> };
    }>;
  };
  const candidate = root?.candidates?.[0];
  const label = providerLabel(provider);
  if (!candidate) throw new Error(`${label} response contains no candidates`);
  if (candidate.finishReason === "MAX_TOKENS") {
    throw new ToolExecutionError(
      providerErrorCode(provider, "RESPONSE_TRUNCATED"),
      `${label} response was truncated at maxOutputTokens`,
    );
  }
  const text = candidate.content?.parts
    ?.map((part) => typeof part.text === "string" ? part.text : "")
    .join("")
    .trim();
  if (!text) {
    throw new ToolExecutionError(
      providerErrorCode(provider, "RESPONSE_EMPTY"),
      `${label} response contains no JSON text (finishReason=${candidate.finishReason ?? "unknown"})`,
    );
  }
  return text;
}

/**
 * Asked of every structured reply, after the request's own system prompt. Unasked, Gemini pretty-prints the JSON on
 * about 60% of replies, at random (the 2B-1 to 2B-3 speed gates: 84 replies, a median +401 output tokens, about 40% of
 * the reply, about 1.7 s before the first part). The request's own prompt and schema are unchanged.
 */
export const COMPACT_JSON_INSTRUCTION = "Write the JSON reply compactly on a single line: no indentation and no line breaks outside string values.";

function structuredModelRequestBody(
  client: StructuredModelClient,
  request: StructuredModelRequest,
  thinkingLevel: ThinkingLevel | undefined,
): string {
  // Gemini's thinking levels have no common Chat Completions form; an OpenAI-compatible model's reasoning switch is
  // one of its operator-set request options.
  if (client.provider === "openai-compatible") return openAiCompatibleRequestBody({
    model: client.model,
    systemTexts: [request.systemPrompt, COMPACT_JSON_INSTRUCTION],
    prompt: request.prompt,
    ...(request.media ? { media: request.media } : {}),
    ...(request.responseSchema ? { responseSchema: request.responseSchema } : {}),
    maxTokens: request.maxTokens ?? client.maxTokens,
    schemaInPrompt: client.schemaInPrompt,
    requestOptions: client.requestOptions,
    strictSchema: client.strictSchema,
    maxTokensField: client.maxTokensField,
  });
  const userParts: Array<Record<string, unknown>> = [{ text: request.prompt }];
  if (request.media) userParts.push({
    inlineData: { mimeType: request.media.mimeType, data: request.media.data },
  });
  return JSON.stringify({
    systemInstruction: { parts: [
      { text: request.systemPrompt },
      // A model preset's teaching text (src/model-presets.ts); none for most models, so their parts are unchanged.
      ...presetSystemTexts(client.model, request.lessonPlanPart).map((text) => ({ text })),
      { text: COMPACT_JSON_INSTRUCTION },
    ] },
    contents: [{ role: "user", parts: userParts }],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: request.maxTokens ?? client.maxTokens,
      responseMimeType: "application/json",
      ...(request.responseSchema ? { responseJsonSchema: request.responseSchema } : {}),
      ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
    },
  });
}

function writeStderr(text: string): void {
  process.stderr.write(withoutSecrets(text));
}

function structuredModelHeaders(client: StructuredModelClient): Record<string, string> {
  holdSecret("accessToken" in client ? client.accessToken : client.apiKey);
  if ("accessToken" in client) {
    return {
      authorization: `Bearer ${client.accessToken}`,
      "content-type": "application/json",
      ...(client.paygoMode === "priority"
        ? {
            "X-Vertex-AI-LLM-Request-Type": "shared",
            "X-Vertex-AI-LLM-Shared-Request-Type": "priority",
          }
        : {}),
    };
  }
  if (client.provider === "openai-compatible") {
    return { authorization: `Bearer ${client.apiKey}`, "content-type": "application/json", accept: "text/event-stream" };
  }
  return { "x-goog-api-key": client.apiKey, "content-type": "application/json" };
}

function vertexPaygoMode(): "standard" | "priority" {
  const value = process.env.VERTEX_PAYGO_MODE?.trim().toLowerCase() || "standard";
  if (value === "standard" || value === "priority") return value;
  throw new Error(`VERTEX_PAYGO_MODE must be standard or priority; received ${value}`);
}

export async function createVertexClient(route = resolveLessonModelRoute(), deadlineLimit = Infinity): Promise<VertexClient> {
  const hostAccessToken = process.env.VERTEX_ACCESS_TOKEN?.trim();
  const account = hostAccessToken ? undefined : parseServiceAccount();
  const model = route.model;
  const project = requireNonEmptyString(
    process.env.GOOGLE_CLOUD_PROJECT?.trim() || account?.project_id,
    "GOOGLE_CLOUD_PROJECT",
  );
  const location = process.env.GOOGLE_CLOUD_LOCATION?.trim() || DEFAULT_VERTEX_LOCATION;
  const timeoutMs = parsePositiveInteger(process.env.OLL_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, "OLL_TIMEOUT_MS");
  const totalTimeoutMs = parsePositiveInteger(
    process.env.OLL_TOTAL_TIMEOUT_MS,
    DEFAULT_TOTAL_TIMEOUT_MS,
    "OLL_TOTAL_TIMEOUT_MS",
  );
  const maxTokens = parsePositiveInteger(process.env.OLL_MAX_TOKENS, DEFAULT_MAX_TOKENS, "OLL_MAX_TOKENS");
  const deadlineAt = Math.min(Date.now() + totalTimeoutMs, deadlineLimit);
  const authStartedAt = Date.now();
  stageLog({ stage: "vertex-auth", status: "started" });
  let accessToken: string;
  try {
    accessToken = hostAccessToken
      ? hostAccessToken
      : await vertexAccessToken(account!, Math.min(timeoutMs, timeoutUntil(deadlineAt, "vertex-auth")));
    stageLog({
      stage: "vertex-auth",
      status: "completed",
      elapsed_ms: Date.now() - authStartedAt,
      source: hostAccessToken ? "host_token" : "service_account_exchange",
    });
  } catch (error) {
    const timeoutError = error instanceof Error
      && (error.name === "TimeoutError" || error.name === "AbortError");
    stageLog({
      stage: "vertex-auth",
      status: "failed",
      elapsed_ms: Date.now() - authStartedAt,
      error_code: timeoutError ? "VERTEX_AUTH_TIMEOUT" : "VERTEX_AUTH_FAILED",
    });
    if (timeoutError) {
      throw new ToolExecutionError("VERTEX_AUTH_TIMEOUT", "Vertex authentication exceeded its timeout");
    }
    throw error;
  }
  return {
    provider: "vertex",
    routeSource: route.source,
    configRevision: route.configRevision,
    endpoint: vertexEndpoint(project, location, model),
    model,
    accessToken,
    paygoMode: vertexPaygoMode(),
    timeoutMs,
    maxTokens,
    deadlineAt,
    requestAttempts: parsePositiveInteger(
      process.env.VERTEX_REQUEST_ATTEMPTS,
      DEFAULT_VERTEX_REQUEST_ATTEMPTS,
      "VERTEX_REQUEST_ATTEMPTS",
    ),
  };
}

function apiKeyClientLimits(): Pick<
  ApiKeyModelClient,
  "timeoutMs" | "maxTokens" | "requestAttempts" | "deadlineAt"
> {
  const timeoutMs = parsePositiveInteger(process.env.OLL_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, "OLL_TIMEOUT_MS");
  const totalTimeoutMs = parsePositiveInteger(
    process.env.OLL_TOTAL_TIMEOUT_MS,
    DEFAULT_TOTAL_TIMEOUT_MS,
    "OLL_TOTAL_TIMEOUT_MS",
  );
  return {
    timeoutMs,
    maxTokens: parsePositiveInteger(process.env.OLL_MAX_TOKENS, DEFAULT_MAX_TOKENS, "OLL_MAX_TOKENS"),
    requestAttempts: parsePositiveInteger(
      process.env.OLL_MODEL_REQUEST_ATTEMPTS,
      DEFAULT_MODEL_REQUEST_ATTEMPTS,
      "OLL_MODEL_REQUEST_ATTEMPTS",
    ),
    deadlineAt: Date.now() + totalTimeoutMs,
  };
}

export interface LessonModelRoute {
  readonly source: "profile" | "env";
  readonly provider: StructuredModelProvider;
  readonly model: string;
  readonly configRevision?: string;
}

export function resolveLessonModelRoute(env: NodeJS.ProcessEnv = process.env): LessonModelRoute {
  const profileFamily = env.OCTOS_PROFILE_LLM_PROVIDER?.trim();
  const source = profileFamily ? "profile" : "env";
  const family = profileFamily || env.OLL_PROVIDER?.trim() || "vertex";
  const normalized = family.toLowerCase();
  const provider: StructuredModelProvider | undefined = normalized === "google" || normalized === "gemini" ? "gemini"
    : ["vertex", "vertex-ai", "vertexai"].includes(normalized) ? "vertex"
    // Operator route only: a profile (BYOK) family reaches it after the model has passed the provider qualification
    // suite (eval/provider-qualification-cases.json).
    : normalized === "openai-compatible" && source === "env" ? "openai-compatible" : undefined;
  if (!provider) {
    throw new ToolExecutionError("LESSON_MODEL_UNSUPPORTED", `Unsupported lesson model family: ${family}`);
  }
  const model = source === "profile"
    ? env.OCTOS_PROFILE_LLM_MODEL?.trim()
    : env.OLL_MODEL?.trim() || DEFAULT_MODEL;
  if (!model) {
    throw new ToolExecutionError("LESSON_MODEL_NOT_CONFIGURED", "A profile lesson model must be selected");
  }
  if (source === "profile") {
    const ignored = [
      ...(env.OLL_PROVIDER?.trim() && env.OLL_PROVIDER.trim().toLowerCase() !== provider ? ["OLL_PROVIDER"] : []),
      ...(env.OLL_MODEL?.trim() && env.OLL_MODEL.trim() !== model ? ["OLL_MODEL"] : []),
    ];
    if (ignored.length) stageLog({ stage: "model-route", status: "ignored_server_override", variables: ignored });
  }
  return Object.freeze({ source, provider, model,
    ...(source === "profile" && env.OCTOS_PROFILE_LLM_CONFIG_REVISION?.trim()
      ? { configRevision: env.OCTOS_PROFILE_LLM_CONFIG_REVISION.trim() } : {}),
  });
}

export async function createGeminiApiClient(route = resolveLessonModelRoute()): Promise<ApiKeyModelClient> {
  const apiType = process.env.OCTOS_PROFILE_LLM_API_TYPE?.trim().toLowerCase();
  if (apiType && apiType !== "gemini") {
    throw new ToolExecutionError("LESSON_MODEL_UNSUPPORTED", `Unsupported Gemini lesson protocol: ${apiType}`);
  }
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new ToolExecutionError("LESSON_CREDENTIAL_MISSING", "Gemini API key is not configured");
  return {
    provider: "gemini",
    routeSource: route.source,
    configRevision: route.configRevision,
    endpoint: directGeminiEndpoint(route.model),
    model: route.model,
    apiKey,
    ...apiKeyClientLimits(),
  };
}

export async function createOpenAiCompatibleClient(route = resolveLessonModelRoute()): Promise<OpenAiCompatibleClient> {
  const base = process.env.OPENAI_BASE_URL?.trim().replace(/\/+$/u, "");
  if (!base) {
    throw new ToolExecutionError("LESSON_MODEL_NOT_CONFIGURED", "OPENAI_BASE_URL must name the OpenAI-compatible endpoint");
  }
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new ToolExecutionError("LESSON_CREDENTIAL_MISSING", "OpenAI-compatible API key is not configured");
  const schemaInPrompt = process.env.OLL_OPENAI_SCHEMA_IN_PROMPT?.trim() || "1";
  if (schemaInPrompt !== "0" && schemaInPrompt !== "1") throw new Error("OLL_OPENAI_SCHEMA_IN_PROMPT must be 0 or 1");
  const strictSchema = process.env.OLL_OPENAI_STRICT_SCHEMA?.trim() || "0";
  if (strictSchema !== "0" && strictSchema !== "1") throw new Error("OLL_OPENAI_STRICT_SCHEMA must be 0 or 1");
  const maxTokensField = process.env.OLL_OPENAI_MAX_TOKENS_FIELD?.trim() || "max_tokens";
  if (maxTokensField !== "max_tokens" && maxTokensField !== "max_completion_tokens") {
    throw new Error("OLL_OPENAI_MAX_TOKENS_FIELD must be max_tokens or max_completion_tokens");
  }
  return {
    provider: "openai-compatible",
    routeSource: route.source,
    configRevision: route.configRevision,
    endpoint: `${base}/chat/completions`,
    model: route.model,
    apiKey,
    schemaInPrompt: schemaInPrompt === "1",
    requestOptions: parseOpenAiCompatibleRequestOptions(process.env.OLL_OPENAI_REQUEST_OPTIONS),
    strictSchema: strictSchema === "1",
    maxTokensField,
    ...apiKeyClientLimits(),
  };
}

export async function createStructuredModelClient(route = resolveLessonModelRoute(), deadlineLimit = Infinity): Promise<StructuredModelClient> {
  if (route.provider === "vertex") return createVertexClient(route, deadlineLimit);
  const client = route.provider === "openai-compatible" ? await createOpenAiCompatibleClient(route) : await createGeminiApiClient(route);
  client.deadlineAt = Math.min(client.deadlineAt ?? Infinity, deadlineLimit);
  return client;
}

function configuredFallbackProvider(route: LessonModelRoute): StructuredModelProvider | undefined {
  if (route.source === "profile") return undefined;
  const value = process.env.OLL_FALLBACK_PROVIDER?.trim().toLowerCase();
  if (!value) return undefined;
  if (value !== "vertex" && value !== "gemini") {
    throw new Error(`OLL_FALLBACK_PROVIDER must be vertex or gemini; received ${value}`);
  }
  if (value === route.provider) throw new Error("OLL_FALLBACK_PROVIDER must differ from OLL_PROVIDER");
  if (route.provider === "openai-compatible") throw new Error("OLL_FALLBACK_PROVIDER is not supported with openai-compatible");
  return value;
}

function routeTrace(client: StructuredModelClient): Record<string, unknown> {
  return { route_source: client.routeSource ?? "env",
    ...(client.routeSource === "profile" && client.configRevision ? { config_revision: client.configRevision } : {}),
  };
}

function hasInvalidGeminiApiKeyReason(body: string): boolean {
  try {
    const payload: unknown = JSON.parse(body);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
    const error = (payload as Record<string, unknown>).error;
    if (!error || typeof error !== "object" || Array.isArray(error)) return false;
    const details = (error as Record<string, unknown>).details;
    return Array.isArray(details) && details.some((detail: unknown) => (
      !!detail && typeof detail === "object" && !Array.isArray(detail)
      && (detail as Record<string, unknown>).reason === "API_KEY_INVALID"
    ));
  } catch {
    return false;
  }
}

/**
 * The provider's own message in a refused request's body (`{ error: { message } }`), bounded; undefined when the body
 * carries none. A schema refusal says only 400 without it ("…too many states for serving" is the message that names
 * the cause; 2026-11-28).
 */
const MAX_PROVIDER_MESSAGE_LENGTH = 1_000;
function providerErrorMessage(body: string): string | undefined {
  try {
    const payload: unknown = JSON.parse(body);
    const error = payload && typeof payload === "object" && !Array.isArray(payload) ? (payload as Record<string, unknown>).error : undefined;
    const message = error && typeof error === "object" && !Array.isArray(error) ? (error as Record<string, unknown>).message : undefined;
    return typeof message === "string" && message.trim() ? clipped(message.trim(), MAX_PROVIDER_MESSAGE_LENGTH) : undefined;
  } catch {
    return undefined;
  }
}

function requestErrorCode(provider: StructuredModelProvider, status: number, body: string): string {
  if (provider === "gemini") {
    if (status === 401 || status === 403 || (status === 400 && hasInvalidGeminiApiKeyReason(body))) {
      return "GEMINI_AUTH_FAILED";
    }
    if (status === 404) return "GEMINI_MODEL_NOT_FOUND";
    if (status === 429) return "GEMINI_RATE_LIMITED";
  }
  if (provider === "openai-compatible") {
    if (status === 401 || status === 403) return "OPENAI_COMPATIBLE_AUTH_FAILED";
    if (status === 404) return "OPENAI_COMPATIBLE_MODEL_NOT_FOUND";
    if (status === 429) return "OPENAI_COMPATIBLE_RATE_LIMITED";
  }
  return providerErrorCode(provider, status === 400 ? "SCHEMA_REJECTED" : "REQUEST_FAILED");
}

type StructuredModelOutcome =
  | { status: "fulfilled"; provider: StructuredModelProvider; value: string }
  | { status: "rejected"; provider: StructuredModelProvider; reason: unknown };

function requestWithSignal(
  request: StructuredModelRequest,
  signal: AbortSignal,
): StructuredModelRequest {
  return {
    ...request,
    signal: request.signal ? AbortSignal.any([request.signal, signal]) : signal,
  };
}

async function modelOutcome(
  client: StructuredModelClient,
  request: StructuredModelRequest,
  controller: AbortController,
): Promise<StructuredModelOutcome> {
  const provider = modelProvider(client);
  try {
    return {
      status: "fulfilled",
      provider,
      value: await callStructuredModel(client, requestWithSignal(request, controller.signal)),
    };
  } catch (reason) {
    return { status: "rejected", provider, reason };
  }
}

function delayedHedge(delayMs: number): { promise: Promise<"hedge">; cancel: () => void } {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  return {
    promise: new Promise((resolveDelay) => {
      timeout = setTimeout(() => resolveDelay("hedge"), delayMs);
    }),
    cancel: () => {
      if (timeout !== undefined) clearTimeout(timeout);
    },
  };
}

/**
 * Starts with one provider and starts the other only when the first call is
 * still pending after the configured delay. This shares independent provider
 * capacity without charging twice for ordinary fast calls.
 */
export class HedgedStructuredModelRouter implements StructuredModelRouter {
  readonly primaryClient: StructuredModelClient;
  readonly fallbackClient?: StructuredModelClient;
  readonly hedgeDelayMs: number;
  private lastWinner?: StructuredModelProvider;
  private preferredNext?: StructuredModelProvider;

  constructor(
    primaryClient: StructuredModelClient,
    fallbackClient?: StructuredModelClient,
    hedgeDelayMs = 12_000,
  ) {
    if (!Number.isInteger(hedgeDelayMs) || hedgeDelayMs <= 0) {
      throw new Error("hedgeDelayMs must be a positive integer");
    }
    if (fallbackClient && modelProvider(primaryClient) === modelProvider(fallbackClient)) {
      throw new Error("Hedged model providers must be different");
    }
    this.primaryClient = primaryClient;
    this.fallbackClient = fallbackClient;
    this.hedgeDelayMs = hedgeDelayMs;
  }

  rejectLastResponse(): void {
    if (!this.fallbackClient || !this.lastWinner) return;
    const primaryProvider = modelProvider(this.primaryClient);
    const fallbackProvider = modelProvider(this.fallbackClient);
    this.preferredNext = this.lastWinner === primaryProvider ? fallbackProvider : primaryProvider;
  }

  async call(request: StructuredModelRequest): Promise<string> {
    if (!this.fallbackClient) return callStructuredModel(this.primaryClient, request);
    const configuredPrimary = this.primaryClient;
    const configuredFallback = this.fallbackClient;
    const requestedProvider = this.preferredNext;
    this.preferredNext = undefined;
    const firstClient = requestedProvider === modelProvider(configuredFallback)
      ? configuredFallback
      : configuredPrimary;
    const secondClient = firstClient === configuredPrimary ? configuredFallback : configuredPrimary;
    const firstProvider = modelProvider(firstClient);
    const secondProvider = modelProvider(secondClient);
    const routeStartedAt = Date.now();
    stageLog({
      stage: "model-route",
      turn_id: request.turnId,
      label: request.label,
      status: "started",
      primary_provider: firstProvider,
      fallback_provider: secondProvider,
      hedge_delay_ms: this.hedgeDelayMs,
      ...(requestedProvider ? { reason: "previous_local_rejection" } : {}),
    });

    const firstController = new AbortController();
    const firstPromise = modelOutcome(firstClient, request, firstController);
    const hedge = delayedHedge(this.hedgeDelayMs);
    const initial = await Promise.race([firstPromise, hedge.promise]);
    hedge.cancel();
    if (initial !== "hedge") {
      if (initial.status === "fulfilled") {
        this.lastWinner = initial.provider;
        stageLog({
          stage: "model-route",
          turn_id: request.turnId,
          label: request.label,
          status: "completed",
          winner_provider: initial.provider,
          hedge_started: false,
          elapsed_ms: Date.now() - routeStartedAt,
        });
        return initial.value;
      }
      stageLog({
        stage: "model-route",
        turn_id: request.turnId,
        label: request.label,
        status: "fallback-started",
        failed_provider: initial.provider,
        fallback_provider: secondProvider,
        hedge_started: false,
        elapsed_ms: Date.now() - routeStartedAt,
      });
      const secondController = new AbortController();
      const second = await modelOutcome(secondClient, request, secondController);
      if (second.status === "fulfilled") {
        this.lastWinner = second.provider;
        stageLog({
          stage: "model-route",
          turn_id: request.turnId,
          label: request.label,
          status: "completed",
          winner_provider: second.provider,
          hedge_started: false,
          elapsed_ms: Date.now() - routeStartedAt,
        });
        return second.value;
      }
      throw initial.reason;
    }

    stageLog({
      stage: "model-route",
      turn_id: request.turnId,
      label: request.label,
      status: "hedge-started",
      primary_provider: firstProvider,
      fallback_provider: secondProvider,
      elapsed_ms: Date.now() - routeStartedAt,
    });
    const secondController = new AbortController();
    const secondPromise = modelOutcome(secondClient, request, secondController);
    const firstCompleted = await Promise.race([firstPromise, secondPromise]);
    if (firstCompleted.status === "fulfilled") {
      this.lastWinner = firstCompleted.provider;
      if (firstCompleted.provider === firstProvider) secondController.abort();
      else firstController.abort();
      stageLog({
        stage: "model-route",
        turn_id: request.turnId,
        label: request.label,
        status: "completed",
        winner_provider: firstCompleted.provider,
        hedge_started: true,
        loser_aborted: true,
        elapsed_ms: Date.now() - routeStartedAt,
      });
      return firstCompleted.value;
    }
    const remaining = firstCompleted.provider === firstProvider
      ? await secondPromise
      : await firstPromise;
    if (remaining.status === "fulfilled") {
      this.lastWinner = remaining.provider;
      stageLog({
        stage: "model-route",
        turn_id: request.turnId,
        label: request.label,
        status: "completed",
        winner_provider: remaining.provider,
        hedge_started: true,
        loser_aborted: false,
        elapsed_ms: Date.now() - routeStartedAt,
      });
      return remaining.value;
    }
    throw firstCompleted.reason;
  }
}

export async function createStructuredModelRouter(route = resolveLessonModelRoute()): Promise<StructuredModelRouter> {
  const primaryClient = await createStructuredModelClient(route);
  const fallbackProvider = configuredFallbackProvider(route);
  const fallbackClient = fallbackProvider
    ? await createStructuredModelClient(Object.freeze({ ...route, provider: fallbackProvider }))
    : undefined;
  const hedgeDelayMs = route.source === "profile" ? 12_000 : parsePositiveInteger(
    process.env.OLL_HEDGE_DELAY_MS,
    12_000,
    "OLL_HEDGE_DELAY_MS",
  );
  return new HedgedStructuredModelRouter(primaryClient, fallbackClient, hedgeDelayMs);
}

function requestDeadline(client: StructuredModelClient): number {
  return Math.min(
    Date.now() + client.timeoutMs,
    client.deadlineAt ?? Number.POSITIVE_INFINITY,
  );
}

function timeoutUntil(deadlineAt: number, label: string): number {
  const remaining = Math.floor(deadlineAt - Date.now());
  if (remaining <= 0) {
    throw new ToolExecutionError(
      "LESSON_GENERATION_TIMEOUT",
      `The lesson generation time budget was exhausted during ${label}`,
    );
  }
  return remaining;
}

interface ActiveStageTrace {
  path: string;
  turnId: string;
  invokedTool: string;
  startedAt: number;
  sequence: number;
}

let activeStageTrace: ActiveStageTrace | undefined;

function stageTracePath(turnId: string): string {
  const workDirectory = resolve(process.env.OCTOS_WORK_DIR?.trim() || process.cwd());
  const path = resolve(workDirectory, "study", "oll", `${turnId}.generation-trace.jsonl`);
  if (!path.startsWith(`${workDirectory}${sep}`) || !isAbsolute(path)) {
    throw new Error("Resolved generation trace path escapes OCTOS_WORK_DIR");
  }
  return path;
}

function beginStageTrace(turnId: string, invokedTool: string, startedAt: number): void {
  const path = stageTracePath(turnId);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, "", "utf8");
  activeStageTrace = { path, turnId, invokedTool, startedAt, sequence: 0 };
  stageLog({
    stage: "tool-invocation",
    turn_id: turnId,
    tool: invokedTool,
    status: "started",
  });
}

function traceTurnIdFromRawInput(rawInput: string): string | undefined {
  try {
    const candidate = JSON.parse(rawInput) as unknown;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return undefined;
    return validateTurnId((candidate as Record<string, unknown>).turn_id);
  } catch {
    return undefined;
  }
}

function stageLog(payload: Record<string, unknown>): void {
  const trace = activeStageTrace;
  const normalizedPayload = trace
    ? { ...payload, turn_id: trace.turnId }
    : payload;
  const recordedAtEpochMs = Date.now();
  if (trace) trace.sequence += 1;
  const entry = {
    ...normalizedPayload,
    schema: LEARN_TRACE_SCHEMA,
    source: "learning-coach",
    ...(trace ? {
      sequence: trace.sequence,
      trace_id: trace.turnId,
      invocation_elapsed_ms: recordedAtEpochMs - trace.startedAt,
      tool: trace.invokedTool,
    } : typeof normalizedPayload.turn_id === "string"
      ? { trace_id: normalizedPayload.turn_id }
      : {}),
    recorded_at: new Date(recordedAtEpochMs).toISOString(),
    recorded_at_epoch_ms: recordedAtEpochMs,
  };
  writeStderr(`learning-coach: ${JSON.stringify(entry)}\n`);
  if (!trace) return;
  try {
    appendFileSync(trace.path, withoutSecrets(`${JSON.stringify(entry)}\n`), "utf8");
  } catch (error) {
    const failureRecordedAtEpochMs = Date.now();
    writeStderr(`learning-coach: ${JSON.stringify({
      schema: LEARN_TRACE_SCHEMA,
      source: "learning-coach",
      trace_id: trace.turnId,
      turn_id: trace.turnId,
      stage: "generation-trace",
      status: "failed",
      recorded_at: new Date(failureRecordedAtEpochMs).toISOString(),
      recorded_at_epoch_ms: failureRecordedAtEpochMs,
      invocation_elapsed_ms: failureRecordedAtEpochMs - trace.startedAt,
      tool: trace.invokedTool,
      error_code: "GENERATION_TRACE_WRITE_FAILED",
      error: safeError(error),
    })}\n`);
  }
}

export async function probeVertexSchema(
  client: VertexClient,
  schema: JsonSchema,
): Promise<{
  ok: boolean;
  status: number;
  finishReason?: string;
  error?: string;
  requestId?: string;
}> {
  const requestBody = JSON.stringify({
    systemInstruction: { parts: [{ text: "Return one JSON object matching the provided response schema." }] },
    contents: [{ role: "user", parts: [{ text: "Generate a minimal valid object." }] }],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 32,
      responseMimeType: "application/json",
      responseJsonSchema: schema,
    },
  });
  let response: Response | undefined;
  let body = "";
  for (let attempt = 1; attempt <= client.requestAttempts; attempt += 1) {
    response = await fetch(client.endpoint, {
      method: "POST",
      headers: structuredModelHeaders(client),
      body: requestBody,
      signal: AbortSignal.timeout(client.timeoutMs),
    });
    body = await response.text();
    if (response.ok || (response.status !== 429 && response.status < 500) || attempt === client.requestAttempts) break;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, Math.min(1_000 * 2 ** (attempt - 1), 4_000)));
  }
  if (!response) throw new Error("Vertex Schema probe did not make a request");
  const requestId = response.headers.get("x-goog-request-id") ?? undefined;
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: clipped(body, MAX_ERROR_BODY_LENGTH),
      ...(requestId ? { requestId } : {}),
    };
  }
  let finishReason: string | undefined;
  try {
    const payload = JSON.parse(body) as { candidates?: Array<{ finishReason?: string }> };
    finishReason = payload.candidates?.[0]?.finishReason;
  } catch {
    // A 2xx response is sufficient for this provider-Schema contract probe.
  }
  return {
    ok: true,
    status: response.status,
    ...(finishReason ? { finishReason } : {}),
    ...(requestId ? { requestId } : {}),
  };
}

export async function probeStructuredModelSchema(
  client: StructuredModelClient,
  schema: JsonSchema,
  options: {
    label?: StructuredModelRequest["label"];
    turnId?: string;
    maxTokens?: number;
  } = {},
): Promise<{
  ok: boolean;
  provider: "vertex" | "gemini";
  model: string;
  elapsed_ms: number;
  error_code?: string;
  error?: string;
}> {
  const startedAt = Date.now();
  const provider = modelProvider(client);
  try {
    const text = await callStructuredModel(client, {
      label: options.label ?? "lesson-plan-outline",
      turnId: options.turnId ?? `provider-schema-probe-${Date.now()}`,
      systemPrompt: "Return exactly one minimal JSON value that satisfies the supplied response schema.",
      prompt: "Generate the smallest valid value. Do not add explanations.",
      responseSchema: schema,
      maxTokens: options.maxTokens ?? Math.min(client.maxTokens, 4_096),
    });
    JSON.parse(text);
    return {
      ok: true,
      provider,
      model: client.model,
      elapsed_ms: Date.now() - startedAt,
    };
  } catch (error) {
    return {
      ok: false,
      provider,
      model: client.model,
      elapsed_ms: Date.now() - startedAt,
      error_code: error instanceof ToolExecutionError ? error.code : "PROVIDER_SCHEMA_PROBE_FAILED",
      error: safeError(error),
    };
  }
}

function geminiStreamingEndpoint(endpoint: string): string {
  const [base] = endpoint.split("?", 1);
  const streamBase = base.endsWith(":generateContent")
    ? `${base.slice(0, -":generateContent".length)}:streamGenerateContent`
    : base.endsWith("/generate")
      ? `${base.slice(0, -"/generate".length)}/streamGenerateContent`
      : `${base.replace(/\/+$/u, "")}/streamGenerateContent`;
  return `${streamBase}?alt=sse`;
}

interface GeminiStreamResult {
  content: string;
  finishReason?: string;
  usage: Record<string, unknown>;
  responseBytes: number;
  chunks: number;
  firstChunkMs?: number;
  outlineCompletedMs?: number;
}

async function readGeminiStructuredStream(
  response: Response,
  startedAt: number,
  provider: "vertex" | "gemini",
  onMilestone?: (
    milestone: "first-chunk" | "outline-completed",
    elapsedMs: number,
  ) => void,
): Promise<GeminiStreamResult> {
  if (!response.body) {
    throw new ToolExecutionError(
      providerErrorCode(provider, "RESPONSE_EMPTY"),
      `${providerLabel(provider)} streaming response contains no body`,
    );
  }
  const decoder = new TextDecoder();
  let eventBuffer = "";
  let content = "";
  let finishReason: string | undefined;
  let usage: Record<string, unknown> = {};
  let responseBytes = 0;
  let chunks = 0;
  let firstChunkMs: number | undefined;
  let outlineCompletedMs: number | undefined;

  const handleEvent = (event: string): void => {
    const data = event.split(/\r?\n/u)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data || data === "[DONE]") return;
    let payload: unknown;
    try {
      payload = JSON.parse(data);
    } catch (error) {
      throw new ToolExecutionError(
        providerErrorCode(provider, "TRANSPORT_FAILED"),
        `${providerLabel(provider)} returned an invalid streaming event: ${safeError(error)}`,
        content || undefined,
      );
    }
    const root = isRecord(payload) ? payload : {};
    if (isRecord(root.error)) {
      throw new ToolExecutionError(
        providerErrorCode(provider, "REQUEST_FAILED"),
        `${providerLabel(provider)} streaming response failed: ${clipped(JSON.stringify(root.error), MAX_ERROR_BODY_LENGTH)}`,
        content || undefined,
      );
    }
    const candidates = Array.isArray(root.candidates) ? root.candidates : [];
    const candidate = isRecord(candidates[0]) ? candidates[0] : {};
    const candidateContent = isRecord(candidate.content) ? candidate.content : {};
    const parts = Array.isArray(candidateContent.parts) ? candidateContent.parts : [];
    const text = parts.map((part) => isRecord(part) && typeof part.text === "string" ? part.text : "").join("");
    if (text) {
      chunks += 1;
      if (firstChunkMs === undefined) {
        firstChunkMs = Date.now() - startedAt;
        onMilestone?.("first-chunk", firstChunkMs);
      }
      content += text;
      if (outlineCompletedMs === undefined
        && completedJsonObjectProperty(content, "outline") !== undefined) {
        outlineCompletedMs = Date.now() - startedAt;
        onMilestone?.("outline-completed", outlineCompletedMs);
      }
    }
    if (typeof candidate.finishReason === "string") finishReason = candidate.finishReason;
    if (isRecord(root.usageMetadata)) usage = root.usageMetadata;
  };

  try {
    for await (const chunk of response.body) {
      responseBytes += chunk.byteLength;
      eventBuffer += decoder.decode(chunk, { stream: true });
      let boundary: number;
      while ((boundary = eventBuffer.search(/\r?\n\r?\n/u)) >= 0) {
        const event = eventBuffer.slice(0, boundary);
        const delimiter = eventBuffer.slice(boundary).match(/^\r?\n\r?\n/u)?.[0] ?? "\n\n";
        eventBuffer = eventBuffer.slice(boundary + delimiter.length);
        handleEvent(event);
      }
    }
    eventBuffer += decoder.decode();
    if (eventBuffer.trim()) {
      const remaining = eventBuffer.trim();
      handleEvent(remaining.startsWith("{") ? `data: ${remaining}` : remaining);
    }
  } catch (error) {
    if (error instanceof ToolExecutionError) throw error;
    throw new ToolExecutionError(
      providerErrorCode(provider, "TRANSPORT_FAILED"),
      `${providerLabel(provider)} streaming response was interrupted: ${safeError(error)}`,
      content || undefined,
    );
  }

  if (finishReason === "MAX_TOKENS") {
    throw new ToolExecutionError(
      providerErrorCode(provider, "RESPONSE_TRUNCATED"),
      `${providerLabel(provider)} response was truncated at maxOutputTokens`,
      content || undefined,
    );
  }
  if (!content.trim()) {
    throw new ToolExecutionError(
      providerErrorCode(provider, "RESPONSE_EMPTY"),
      `${providerLabel(provider)} response contains no JSON text (finishReason=${finishReason ?? "unknown"})`,
    );
  }
  try {
    JSON.parse(content);
  } catch {
    throw new ToolExecutionError(
      providerErrorCode(provider, "RESPONSE_TRUNCATED"),
      `${providerLabel(provider)} streaming response ended before its JSON value was complete`,
      content,
    );
  }
  return {
    content: content.trim(),
    finishReason,
    usage,
    responseBytes,
    chunks,
    firstChunkMs,
    outlineCompletedMs,
  };
}

async function callStreamingBootstrapModel(
  client: StructuredModelClient,
  request: StructuredModelRequest,
): Promise<string> {
  const startedAt = Date.now();
  const deadlineAt = requestDeadline(client);
  const thinkingLevel = configuredThinkingLevel(request, client);
  const provider = modelProvider(client);
  const providerName = providerLabel(provider);
  const orderedRequest = request.responseSchema
    ? {
        ...request,
        responseSchema: vertexBootstrapSchema(request.responseSchema, request.vertexSchemaBudgetBytes),
      }
    : request;
  const requestBody = structuredModelRequestBody(client, orderedRequest, thinkingLevel);
  const diagnostics = orderedRequest.responseSchema
    ? schemaDiagnostics(orderedRequest.responseSchema)
    : { sha256: "none", bytes: 0 };
  stageLog({
    stage: "model-call",
    ...routeTrace(client),
    turn_id: request.turnId,
    label: request.label,
    status: "started",
    provider,
    model: client.model,
    transport: "stream",
    ...(provider === "vertex" ? { vertex_paygo_mode: client.paygoMode ?? "standard" } : {}),
    thinking_level: thinkingLevel ?? "UNSPECIFIED",
    ...(client.provider !== "openai-compatible" && (presetSystemTexts(client.model, request.lessonPlanPart).length > 0 || presetThinkingLevel(client.model, request.label))
      ? { model_preset: PHASE3_HELIUM_PRESET_ID } : {}),
    schema_sha256: diagnostics.sha256,
    schema_bytes: diagnostics.bytes,
    prompt_bytes: Buffer.byteLength(request.prompt),
    system_prompt_bytes: Buffer.byteLength(request.systemPrompt),
    request_bytes: Buffer.byteLength(requestBody),
    max_output_tokens: request.maxTokens ?? client.maxTokens,
    lesson_plan_part: request.lessonPlanPart ?? "bootstrap",
    ...(request.lessonPlanAttempt === undefined ? {} : { lesson_plan_attempt: request.lessonPlanAttempt }),
  });

  let status = 0;
  let requestId: string | undefined;
  let usedAttempts = 0;
  try {
    for (let requestAttempt = 1; requestAttempt <= client.requestAttempts; requestAttempt += 1) {
      usedAttempts = requestAttempt;
      // The current attempt's status only: a retried HTTP reply must not be reported for a later transport failure.
      status = 0;
      requestId = undefined;
      let response: Response;
      try {
        response = await fetch(geminiStreamingEndpoint(client.endpoint), {
          method: "POST",
          headers: structuredModelHeaders(client),
          body: requestBody,
          signal: request.signal
            ? AbortSignal.any([request.signal, AbortSignal.timeout(timeoutUntil(deadlineAt, request.label))])
            : AbortSignal.timeout(timeoutUntil(deadlineAt, request.label)),
        });
      } catch (error) {
        const cancelled = request.signal?.aborted === true;
        const timeoutError = error instanceof Error
          && (error.name === "TimeoutError" || error.name === "AbortError");
        if (!cancelled && !timeoutError && requestAttempt < client.requestAttempts) {
          await new Promise((resolveDelay) => setTimeout(
            resolveDelay,
            Math.min(500 * 2 ** (requestAttempt - 1), timeoutUntil(deadlineAt, request.label)),
          ));
          continue;
        }
        throw error;
      }
      status = response.status;
      requestId = response.headers.get("x-goog-request-id")
        ?? response.headers.get("x-request-id")
        ?? requestId;
      if (!response.ok) {
        const body = await response.text();
        const retryable = status === 429 || status >= 500;
        if (retryable && requestAttempt < client.requestAttempts) {
          const retryAfterSeconds = Number(response.headers.get("retry-after"));
          const requestedDelayMs = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
            ? Math.min(retryAfterSeconds * 1_000, 10_000)
            : Math.min(1_000 * 2 ** (requestAttempt - 1), 4_000);
          await new Promise((resolveDelay) => setTimeout(
            resolveDelay,
            Math.min(requestedDelayMs, timeoutUntil(deadlineAt, request.label)),
          ));
          continue;
        }
        throw new ToolExecutionError(
          requestErrorCode(provider, status, body),
          `${providerName} ${request.label} failed (${status}): ${clipped(body, MAX_ERROR_BODY_LENGTH)}`,
          undefined,
          providerErrorMessage(body),
        );
      }
      const result = await readGeminiStructuredStream(
        response,
        startedAt,
        provider,
        (milestone, elapsedMs) => stageLog({
          stage: "model-stream",
          ...routeTrace(client),
          turn_id: request.turnId,
          label: request.label,
          status: milestone,
          provider,
          model: client.model,
          elapsed_ms: elapsedMs,
          lesson_plan_part: request.lessonPlanPart ?? "bootstrap",
          ...(request.lessonPlanAttempt === undefined
            ? {}
            : { lesson_plan_attempt: request.lessonPlanAttempt }),
        }),
      );
      const metric = (name: string): number | undefined => {
        const value = result.usage[name];
        return typeof value === "number" && Number.isFinite(value) ? value : undefined;
      };
      stageLog({
        stage: "model-call",
    ...routeTrace(client),
        turn_id: request.turnId,
        label: request.label,
        status: "completed",
        provider,
        model: client.model,
        transport: "stream",
        http_status: status,
        request_attempts: usedAttempts,
        ...(requestId ? { request_id: requestId } : {}),
        ...(result.finishReason ? { finish_reason: result.finishReason } : {}),
        ...(metric("promptTokenCount") === undefined ? {} : { prompt_tokens: metric("promptTokenCount") }),
        ...(metric("candidatesTokenCount") === undefined ? {} : { candidate_tokens: metric("candidatesTokenCount") }),
        ...(metric("thoughtsTokenCount") === undefined ? {} : { thought_tokens: metric("thoughtsTokenCount") }),
        ...(metric("cachedContentTokenCount") === undefined ? {} : { cached_content_tokens: metric("cachedContentTokenCount") }),
        ...(metric("totalTokenCount") === undefined ? {} : { total_tokens: metric("totalTokenCount") }),
        ...(typeof result.usage.trafficType === "string" ? { traffic_type: result.usage.trafficType } : {}),
        response_bytes: result.responseBytes,
        response_content_bytes: Buffer.byteLength(result.content),
        stream_chunks: result.chunks,
        ...(result.firstChunkMs === undefined ? {} : { first_chunk_ms: result.firstChunkMs }),
        ...(result.outlineCompletedMs === undefined ? {} : { outline_completed_ms: result.outlineCompletedMs }),
        elapsed_ms: Date.now() - startedAt,
        lesson_plan_part: request.lessonPlanPart ?? "bootstrap",
        ...(request.lessonPlanAttempt === undefined ? {} : { lesson_plan_attempt: request.lessonPlanAttempt }),
      });
      if (process.env.OLL_DEBUG_GENERATION === "1") {
        // The streamed reply, as the non-streaming path logs its payload (evaluation harnesses keep these).
        writeStderr(frameRawReply({ provider, label: request.label, kind: "content", body: result.content }));
      }
      return result.content;
    }
    throw new ToolExecutionError(
      providerErrorCode(provider, "REQUEST_FAILED"),
      `${providerName} ${request.label} exhausted its request attempts`,
    );
  } catch (error) {
    const cancelled = request.signal?.aborted === true;
    const timeoutError = error instanceof Error
      && (error.name === "TimeoutError" || error.name === "AbortError");
    const partialResponse = error && typeof error === "object" && "partialResponse" in error
      && typeof (error as { partialResponse?: unknown }).partialResponse === "string"
      ? (error as { partialResponse: string }).partialResponse
      : undefined;
    const surfacedError = cancelled
      ? new ToolExecutionError(
          "MODEL_REQUEST_CANCELLED",
          `${providerName} ${request.label} was cancelled because its lesson plan was rejected`,
          partialResponse,
        )
      : timeoutError
        ? new ToolExecutionError(
            client.deadlineAt !== undefined && Date.now() >= client.deadlineAt
              ? "LESSON_GENERATION_TIMEOUT"
              : providerErrorCode(provider, "REQUEST_TIMEOUT"),
            client.deadlineAt !== undefined && Date.now() >= client.deadlineAt
              ? `The lesson generation time budget was exhausted during ${request.label}`
              : `${providerName} ${request.label} exceeded its request timeout`,
            partialResponse,
          )
        : error instanceof ToolExecutionError
          ? error
          : new ToolExecutionError(
              providerErrorCode(provider, "TRANSPORT_FAILED"),
              `${providerName} ${request.label} transport failed: ${safeError(error)}`,
              partialResponse,
            );
    stageLog({
      stage: "model-call",
    ...routeTrace(client),
      turn_id: request.turnId,
      label: request.label,
      status: "failed",
      provider,
      model: client.model,
      transport: "stream",
      http_status: status || null,
      request_attempts: usedAttempts,
      ...(requestId ? { request_id: requestId } : {}),
      elapsed_ms: Date.now() - startedAt,
      error_code: surfacedError instanceof ToolExecutionError ? surfacedError.code : "MODEL_RESPONSE_FAILED",
      ...(surfacedError instanceof ToolExecutionError && surfacedError.providerMessage
        ? { provider_error_message: surfacedError.providerMessage } : {}),
      partial_response_bytes: partialResponse ? Buffer.byteLength(partialResponse) : 0,
      outline_completed: partialResponse
        ? completedJsonObjectProperty(partialResponse, "outline") !== undefined
        : false,
      lesson_plan_part: request.lessonPlanPart ?? "bootstrap",
      ...(request.lessonPlanAttempt === undefined ? {} : { lesson_plan_attempt: request.lessonPlanAttempt }),
    });
    throw surfacedError;
  }
}

/** The OpenAI-compatible stream, folded into the payload shape Coach reads from Gemini. */
async function readOpenAiCompatibleReply(
  response: Response,
  providerName: string,
  label: StructuredModelRequest["label"],
): Promise<Record<string, unknown>> {
  try {
    return await readOpenAiCompatibleResponse(response);
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw error;
    throw new ToolExecutionError(
      providerErrorCode("openai-compatible", error instanceof OpenAiCompatibleStreamError ? "REQUEST_FAILED" : "TRANSPORT_FAILED"),
      `${providerName} ${label} reply could not be read: ${safeError(error)}`,
    );
  }
}

export async function callStructuredModel(
  client: StructuredModelClient,
  request: StructuredModelRequest,
): Promise<string> {
  // What may be said of an error: for a confidential request only its kind, for its text can hold what was sent.
  const errorText = (error: unknown): string => request.confidential ? (error instanceof Error ? error.name : "Error") : safeError(error);
  if (request.label === "lesson-plan-bootstrap" && modelProvider(client) === "vertex") {
    return callStreamingBootstrapModel(client, request);
  }
  const startedAt = Date.now();
  const deadlineAt = requestDeadline(client);
  const thinkingLevel = configuredThinkingLevel(request, client);
  const provider = modelProvider(client);
  const providerName = providerLabel(provider);
  const requestBody = structuredModelRequestBody(client, request, thinkingLevel);
  const diagnostics = request.responseSchema
    ? schemaDiagnostics(request.responseSchema)
    : { sha256: "none", bytes: 0 };
  stageLog({
    stage: "model-call",
    ...routeTrace(client),
    turn_id: request.turnId,
    label: request.label,
    status: "started",
    provider,
    model: client.model,
    ...(provider === "vertex" ? { vertex_paygo_mode: client.paygoMode ?? "standard" } : {}),
    thinking_level: thinkingLevel ?? "UNSPECIFIED",
    ...(client.provider !== "openai-compatible" && (presetSystemTexts(client.model, request.lessonPlanPart).length > 0 || presetThinkingLevel(client.model, request.label))
      ? { model_preset: PHASE3_HELIUM_PRESET_ID } : {}),
    schema_sha256: diagnostics.sha256,
    schema_bytes: diagnostics.bytes,
    prompt_bytes: Buffer.byteLength(request.prompt),
    system_prompt_bytes: Buffer.byteLength(request.systemPrompt),
    request_bytes: Buffer.byteLength(requestBody),
    max_output_tokens: request.maxTokens ?? client.maxTokens,
    ...(request.lessonPlanPart ? { lesson_plan_part: request.lessonPlanPart } : {}),
    ...(request.lessonPlanSection === undefined ? {} : { lesson_plan_section: request.lessonPlanSection }),
    ...(request.lessonPlanAttempt === undefined ? {} : { lesson_plan_attempt: request.lessonPlanAttempt }),
  });
  let body = "";
  let status = 0;
  let requestId: string | undefined;
  // Sanitized per-attempt transport history (transport-facts.ts): kept on the call's final trace line, so a later
  // timeout or success still shows the transport failures before it.
  const transportHistory: Array<Record<string, unknown>> = [];
  // Retried HTTP error replies (429, 5xx), kept apart from transport failures; the final line's http_status and
  // headers fields describe the final attempt only.
  const httpRetries: Array<Record<string, unknown>> = [];
  let headersMs: number | undefined;
  try {
    let usedAttempts = 0;
    for (let requestAttempt = 1; requestAttempt <= client.requestAttempts; requestAttempt += 1) {
      usedAttempts = requestAttempt;
      const attemptStartedAt = Date.now();
      // Status, header time and request id describe the current attempt only: an earlier attempt's retried HTTP reply
      // is kept in httpRetries, so a later failure before headers is not reported with the earlier status.
      status = 0;
      headersMs = undefined;
      requestId = undefined;
      let response: Response;
      try {
        response = await fetch(client.endpoint, {
          method: "POST",
          headers: structuredModelHeaders(client),
          body: requestBody,
          signal: request.signal
            ? AbortSignal.any([
                request.signal,
                AbortSignal.timeout(timeoutUntil(deadlineAt, request.label)),
              ])
            : AbortSignal.timeout(timeoutUntil(deadlineAt, request.label)),
        });
      } catch (error) {
        const cancelled = request.signal?.aborted === true;
        const timeoutError = error instanceof Error
          && (error.name === "TimeoutError" || error.name === "AbortError");
        const cause = error instanceof Error && error.cause && typeof error.cause === "object"
          ? error.cause as Record<string, unknown>
          : undefined;
        // The same code check as the structured facts (safeCode): a code that is not an upper-case word is omitted.
        const transportCode = safeCode(cause?.code);
        const canRetry = !cancelled && !timeoutError
          && requestAttempt < client.requestAttempts;
        const attemptFacts = {
          request_attempt: requestAttempt,
          phase: "before_headers",
          headers_received: false,
          attempt_elapsed_ms: Date.now() - attemptStartedAt,
          elapsed_ms: Date.now() - startedAt,
          remaining_deadline_ms: Math.max(0, deadlineAt - Date.now()),
          ...(cancelled ? { aborted_by: "cancellation" } : timeoutError ? { aborted_by: "deadline" } : {}),
          ...transportFacts(error),
        };
        transportHistory.push(attemptFacts);
        stageLog({
          stage: "model-transport",
          turn_id: request.turnId,
          label: request.label,
          status: canRetry ? "retrying" : "failed",
          ...(transportCode ? { transport_code: transportCode } : {}),
          error: errorText(error),
          ...attemptFacts,
          ...(request.lessonPlanPart ? { lesson_plan_part: request.lessonPlanPart } : {}),
          ...(request.lessonPlanSection === undefined ? {} : { lesson_plan_section: request.lessonPlanSection }),
          ...(request.lessonPlanAttempt === undefined ? {} : { lesson_plan_attempt: request.lessonPlanAttempt }),
        });
        if (!canRetry) {
          if (cancelled || timeoutError) throw error;
          throw new ToolExecutionError(
            providerErrorCode(provider, "TRANSPORT_FAILED"),
            `${providerName} ${request.label} transport failed${transportCode ? ` (${transportCode})` : ""}: ${errorText(error)}`,
          );
        }
        const delayMs = Math.min(
          500 * 2 ** (requestAttempt - 1),
          timeoutUntil(deadlineAt, request.label),
        );
        await new Promise((resolveDelay) => setTimeout(resolveDelay, delayMs));
        continue;
      }
      status = response.status;
      headersMs = Date.now() - attemptStartedAt;
      requestId = response.headers.get("x-goog-request-id")
        ?? response.headers.get("x-request-id")
        ?? requestId;
      try {
        body = response.ok && provider === "openai-compatible"
          ? JSON.stringify(await readOpenAiCompatibleReply(response, providerName, request.label))
          : await response.text();
      } catch (error) {
        // The reply's headers arrived but its body could not be read (connection closed or reset mid-body, or the
        // deadline): traced here so it is never mistaken for a model reply. The error itself is surfaced unchanged.
        if (!(error instanceof ToolExecutionError)) {
          const bodyFacts = {
            request_attempt: requestAttempt,
            phase: "body",
            headers_received: true,
            http_status: status,
            headers_ms: headersMs,
            attempt_elapsed_ms: Date.now() - attemptStartedAt,
            elapsed_ms: Date.now() - startedAt,
            remaining_deadline_ms: Math.max(0, deadlineAt - Date.now()),
            ...(request.signal?.aborted === true ? { aborted_by: "cancellation" }
              : error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? { aborted_by: "deadline" } : {}),
            ...transportFacts(error),
          };
          transportHistory.push(bodyFacts);
          stageLog({
            stage: "model-transport",
            turn_id: request.turnId,
            label: request.label,
            status: "failed",
            error: errorText(error),
            ...bodyFacts,
            ...(request.lessonPlanPart ? { lesson_plan_part: request.lessonPlanPart } : {}),
            ...(request.lessonPlanSection === undefined ? {} : { lesson_plan_section: request.lessonPlanSection }),
            ...(request.lessonPlanAttempt === undefined ? {} : { lesson_plan_attempt: request.lessonPlanAttempt }),
          });
        }
        throw error;
      }
      if (response.ok) break;
      const retryable = status === 429 || status >= 500;
      if (!retryable || requestAttempt === client.requestAttempts) {
        const code = requestErrorCode(provider, status, body);
        if (request.confidential) {
          // Classify the refusal here. Even a short provider message can contain the submitted image.
          const message = providerErrorMessage(body) ?? body;
          const globalAuth = status === 403 && provider !== "openai-compatible" && isGlobalGoogleDenial(body, message, client.model);
          throw new ToolExecutionError(
            code, `${providerName} ${request.label} failed (${status})`, undefined, undefined,
            { status, globalAuth, image: !globalAuth && isVisionRefusal(message), model: isModelRefusal(message, client.model) },
          );
        }
        throw new ToolExecutionError(
          code,
          `${providerName} ${request.label} failed (${status}): ${clipped(body, MAX_ERROR_BODY_LENGTH)}`,
          undefined,
          providerErrorMessage(body),
        );
      }
      httpRetries.push({
        request_attempt: requestAttempt,
        http_status: status,
        headers_ms: headersMs,
        attempt_elapsed_ms: Date.now() - attemptStartedAt,
      });
      const retryAfterSeconds = Number(response.headers.get("retry-after"));
      const requestedDelayMs = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
        ? Math.min(retryAfterSeconds * 1000, 10_000)
        : Math.min(1_000 * 2 ** (requestAttempt - 1), 4_000);
      const delayMs = Math.min(requestedDelayMs, timeoutUntil(deadlineAt, request.label));
      await new Promise((resolveDelay) => setTimeout(resolveDelay, delayMs));
    }
    let payload: unknown;
    try {
      payload = JSON.parse(body);
    } catch (error) {
      throw new Error(`${providerName} returned a non-JSON API response: ${(error as Error).message}`);
    }
    if (process.env.OLL_DEBUG_GENERATION === "1" && !request.confidential) {
      writeStderr(frameRawReply({ provider: providerName, label: request.label, kind: "payload", body: payload }));
    }
    const replyText = geminiResponseContent(payload, provider);
    // OpenAI's strict mode lets the model write null for an optional field; Coach reads absent fields, as from Gemini.
    const content = client.provider === "openai-compatible" && client.strictSchema && request.responseSchema
      ? openAiStrictReplyText(replyText, request.responseSchema as Record<string, unknown>)
      : replyText;
    const root = isRecord(payload) ? payload : {};
    const candidates = Array.isArray(root.candidates) ? root.candidates : [];
    const firstCandidate = isRecord(candidates[0]) ? candidates[0] : {};
    const usage = isRecord(root.usageMetadata) ? root.usageMetadata : {};
    const metric = (name: string): number | undefined => {
      const value = usage[name];
      return typeof value === "number" && Number.isFinite(value) ? value : undefined;
    };
    stageLog({
      stage: "model-call",
    ...routeTrace(client),
      turn_id: request.turnId,
      label: request.label,
      status: "completed",
      provider,
      model: client.model,
      http_status: status,
      ...(provider === "vertex" ? { vertex_paygo_mode: client.paygoMode ?? "standard" } : {}),
      request_attempts: usedAttempts,
      ...(requestId && !request.confidential ? { request_id: requestId } : {}),
      ...(firstCandidate.finishReason === undefined || request.confidential ? {} : { finish_reason: firstCandidate.finishReason }),
      ...(metric("promptTokenCount") === undefined ? {} : { prompt_tokens: metric("promptTokenCount") }),
      ...(metric("candidatesTokenCount") === undefined ? {} : { candidate_tokens: metric("candidatesTokenCount") }),
      ...(metric("thoughtsTokenCount") === undefined ? {} : { thought_tokens: metric("thoughtsTokenCount") }),
      ...(metric("cachedContentTokenCount") === undefined
        ? {}
        : { cached_content_tokens: metric("cachedContentTokenCount") }),
      ...(metric("totalTokenCount") === undefined
        ? {}
        : { total_tokens: metric("totalTokenCount") }),
      ...(typeof usage.trafficType === "string" && !request.confidential ? { traffic_type: usage.trafficType } : {}),
      ...(typeof root.abortMessage === "string" && !request.confidential ? { provider_abort: root.abortMessage } : {}),
      response_bytes: Buffer.byteLength(body),
      ...(headersMs === undefined ? {} : { headers_ms: headersMs }),
      ...(transportHistory.length ? { transport_history: transportHistory } : {}),
      ...(httpRetries.length ? { http_retries: httpRetries } : {}),
      elapsed_ms: Date.now() - startedAt,
      ...(request.lessonPlanPart ? { lesson_plan_part: request.lessonPlanPart } : {}),
      ...(request.lessonPlanSection === undefined ? {} : { lesson_plan_section: request.lessonPlanSection }),
      ...(request.lessonPlanAttempt === undefined ? {} : { lesson_plan_attempt: request.lessonPlanAttempt }),
    });
    return content;
  } catch (error) {
    const cancelled = request.signal?.aborted === true;
    const timeoutError = error instanceof Error
      && (error.name === "TimeoutError" || error.name === "AbortError");
    const surfacedError = cancelled
      ? new ToolExecutionError(
          "MODEL_REQUEST_CANCELLED",
          `${providerName} ${request.label} was cancelled because its lesson plan was rejected`,
        )
      : timeoutError
      ? new ToolExecutionError(
          client.deadlineAt !== undefined && Date.now() >= client.deadlineAt
            ? "LESSON_GENERATION_TIMEOUT"
            : providerErrorCode(provider, "REQUEST_TIMEOUT"),
          client.deadlineAt !== undefined && Date.now() >= client.deadlineAt
            ? `The lesson generation time budget was exhausted during ${request.label}`
            : `${providerName} ${request.label} exceeded its request timeout`,
        )
      // Any other error is raised while a reply is read, and may quote it.
      : request.confidential && !(error instanceof ToolExecutionError && error.refusal)
      ? new ToolExecutionError(error instanceof ToolExecutionError ? error.code : "MODEL_RESPONSE_FAILED", `${providerName} ${request.label} gave no usable reply`)
      : error;
    stageLog({
      stage: "model-call",
    ...routeTrace(client),
      turn_id: request.turnId,
      label: request.label,
      status: "failed",
      provider,
      model: client.model,
      http_status: status || null,
      elapsed_ms: Date.now() - startedAt,
      headers_received: status !== 0,
      ...(transportHistory.length ? { transport_history: transportHistory } : {}),
      ...(httpRetries.length ? { http_retries: httpRetries } : {}),
      error_code: surfacedError instanceof ToolExecutionError ? surfacedError.code : "MODEL_RESPONSE_FAILED",
      ...(surfacedError instanceof ToolExecutionError && surfacedError.providerMessage
        ? { provider_error_message: surfacedError.providerMessage } : {}),
      ...(request.lessonPlanPart ? { lesson_plan_part: request.lessonPlanPart } : {}),
      ...(request.lessonPlanSection === undefined ? {} : { lesson_plan_section: request.lessonPlanSection }),
      ...(request.lessonPlanAttempt === undefined ? {} : { lesson_plan_attempt: request.lessonPlanAttempt }),
    });
    throw surfacedError;
  }
}

const SELECTION_CLASSIFICATION_RESPONSE_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    kind: {
      type: "string",
      enum: ["text", "math", "geometry", "data", "unknown"],
    },
    content: { type: "string" },
    confidence: {
      type: "string",
      enum: ["high", "medium", "low"],
    },
  },
  required: ["kind", "content", "confidence"],
};

const SELECTION_RESPONSE_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    interpretation_kind: {
      type: "string",
      enum: ["text", "math", "geometry", "data", "unknown"],
    },
    interpretation_content: { type: "string" },
    interpretation_confidence: {
      type: "string",
      enum: ["high", "medium", "low"],
    },
    response_kind: {
      type: "string",
      enum: ["explanation", "plot", "implicit_plot", "scene3d", "unsupported"],
    },
    scene_kind: { type: "string", enum: ["surface", "implicit_surface"] },
    title: { type: "string" },
    text: { type: "string" },
    items: { type: "array", items: { type: "string" } },
    expression: { type: "string" },
    level: { type: "number" },
    reason_code: {
      type: "string",
      enum: [
        "unreadable_expression",
        "unsupported_variables",
        "unsupported_representation",
        "unsafe_complexity",
      ],
    },
    alternatives: { type: "array", items: { type: "string" } },
  },
  required: [
    "interpretation_kind",
    "interpretation_content",
    "interpretation_confidence",
    "response_kind",
    "scene_kind",
    "title",
    "text",
    "items",
    "expression",
    "level",
    "reason_code",
    "alternatives",
  ],
};

const SELECTION_EXPLANATION_RESPONSE_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    interpretation_kind: {
      type: "string",
      enum: ["text", "math", "geometry", "data", "unknown"],
    },
    interpretation_content: { type: "string" },
    interpretation_confidence: {
      type: "string",
      enum: ["high", "medium", "low"],
    },
    response_kind: { type: "string", enum: ["explanation"] },
    title: { type: "string" },
    text: { type: "string" },
    items: { type: "array", items: { type: "string" } },
  },
  required: [
    "interpretation_kind",
    "interpretation_content",
    "interpretation_confidence",
    "response_kind",
    "title",
    "text",
    "items",
  ],
};

const SELECTION_BASE_SYSTEM_PROMPT = `你是白板选区辅助工具。只解释当前请求附带的选区图片和用户明确选中的局部白板对象，并在原稿旁边生成独立辅助内容；绝不重写、纠正或替换原稿。图片识别不确定时必须明确说明。board_targets 是 Runtime 提供的稳定引用，只能用于理解上下文，不能自行增删或改写。不要声称看到了选区图片以外的白板。

直接完成 learner_request。解释或检查请求只返回 title、text 和 items，并直接面向当前学习者。若输入提供了中高置信度的 selected_recognition，直接使用它，不要再次改写识别结果。`;

const SELECTION_VISUALIZATION_SYSTEM_PROMPT = `当 tool_id 为 generate-plot 或 custom-question 且用户要求生成函数图像时，先把识别到的公式规范化为只能使用数字、x/y/z、pi、e、+ - * / ^、括号和 abs/acos/asin/atan/ceil/cos/exp/floor/ln/log/round/sin/sqrt/tan 的表达式；必须显式写乘号。然后选择：
- 单变量 y=f(x)：response_kind=plot，expression 只写 f(x)。
- 二变量隐式方程 F(x,y)=c：response_kind=implicit_plot，expression 写 F(x,y)，level 写 c。
- 显式曲面 z=f(x,y)：response_kind=scene3d，scene_kind=surface，expression 只写 f(x,y)。
- 三变量隐式方程 F(x,y,z)=c：response_kind=scene3d，scene_kind=implicit_surface，expression 写 F(x,y,z)，level 写 c。
- 超过三个独立变量、无法可靠识别、无法转为上述安全表达式或在合理有限范围内无法绘制：response_kind=unsupported，给出准确原因和可操作的 alternatives，不能假装已经绘制。
坐标范围和三维网格精度由程序根据表达式按统一预算计算，不要填写坐标范围或采样密度。代码会再次校验表达式，无法在安全有限范围内找到图形时不会绘制。非绘图请求使用 explanation。`;

const SELECTION_CUSTOM_QUESTION_SYSTEM_PROMPT = `默认 response_kind=explanation，直接完成 learner_request。改写、纠错、转写或“改成可以绘图的形式”只给简短说明与公式，不主动绘图；等价整理不是纠错，原式正确就如实说明，不为作图改变数学含义。
仅明确要求现在绘图时：y=f(x) 用 plot、expression=f(x)；F(x,y)=c 用 implicit_plot、expression=F、level=c；z=f(x,y) 用 scene3d/surface；F(x,y,z)=c 用 scene3d/implicit_surface、expression=F、level=c。表达式仅用数字、x/y/z、pi/e、+ - * / ^、括号及 abs/acos/asin/atan/ceil/cos/exp/floor/ln/log/round/sin/sqrt/tan，显式写乘号。程序计算视口与采样。不支持或识别不清时如实说明，不假装已画图。`;

function hasReusableSelectionRecognition(input: SelectionToolInput): boolean {
  return input.content_hint !== "unknown"
    && Boolean(input.recognized_content?.trim())
    && (input.recognition_confidence === "high" || input.recognition_confidence === "medium");
}

export function selectionResponseSchema(input: SelectionToolInput): JsonSchema {
  const explanation = input.tool_id === "explain" || input.tool_id === "check-and-suggest";
  const schema = structuredClone(
    explanation ? SELECTION_EXPLANATION_RESPONSE_SCHEMA : SELECTION_RESPONSE_SCHEMA,
  );
  // The tool identity already fixes explanation responses; making the model
  // echo that constant adds output tokens but no information.
  if (explanation) {
    delete schema.properties?.response_kind;
    schema.required = schema.required?.filter((field) => field !== "response_kind");
  }
  // Classification is a separate, persisted model result. When it is usable,
  // keep it as the source of truth rather than asking a second model call to
  // probabilistically copy the same three fields.
  if (hasReusableSelectionRecognition(input)) {
    for (const field of [
      "interpretation_kind",
      "interpretation_content",
      "interpretation_confidence",
    ]) {
      delete schema.properties?.[field];
    }
    schema.required = schema.required?.filter((field) => ![
      "interpretation_kind",
      "interpretation_content",
      "interpretation_confidence",
    ].includes(field));
  }
  if (input.capabilities?.includes("board_writing") && (input.tool_id === "custom-question" || input.tool_id === "check-and-suggest")) {
    // Use text for newline-separated writing, avoiding another required field.
    const allowedKinds = input.tool_id === "check-and-suggest" || input.delivery_mode === "board-writing"
      ? ["board_writing"]
      : input.delivery_mode === "card"
        ? ["explanation", "plot", "implicit_plot", "scene3d", "unsupported"]
        : ["explanation", "board_writing", "plot", "implicit_plot", "scene3d", "unsupported"];
    schema.properties.response_kind = { type: "string", enum: allowedKinds };
    if (!schema.required.includes("response_kind")) schema.required.push("response_kind");
    delete schema.properties.items;
    schema.required = schema.required.filter((field) => !["items", "scene_kind", "expression", "level", "reason_code", "alternatives"].includes(field));
  }
  return schema;
}

export function selectionSystemPrompt(toolId: SelectionToolInput["tool_id"]): string {
  return toolId === "explain" || toolId === "check-and-suggest"
    ? SELECTION_BASE_SYSTEM_PROMPT
    : `${SELECTION_BASE_SYSTEM_PROMPT}\n\n${toolId === "custom-question"
      ? SELECTION_CUSTOM_QUESTION_SYSTEM_PROMPT
      : SELECTION_VISUALIZATION_SYSTEM_PROMPT}`;
}

export function selectionRequestSystemPrompt(input: SelectionToolInput): string {
  const base = selectionRequestBaseSystemPrompt(input);
  return /^en(?:-|$)/i.test(input.language ?? "") ? `${base}\nOutput language: English. Write every student-facing title, explanation, hint, feedback, and board annotation in English. Preserve formulas, identifiers, and original quoted or recognized text.` : base;
}

function selectionRequestBaseSystemPrompt(input: SelectionToolInput): string {
  if (!input.capabilities?.includes("board_writing") || !["custom-question", "check-and-suggest"].includes(input.tool_id)) {
    return selectionSystemPrompt(input.tool_id);
  }
  const writing = `只依据本次选区及所选上下文回答，不操作原稿。沿用可信识别；模糊字符不得猜填，说明无法确认并请重选，不输出推测公式。检查建议、改写、纠错、转写用 board_writing；text 包含完整批注：简短说明后换行写公式，不能把公式放在其他字段。使用线性记法，无 Markdown。等价整理不是纠错。为绘图整理三变量方程时优先移项为 F(x,y,z)=0，保持变量和定义域，不引入分数幂。`;
  if (input.delivery_mode === "board-writing") {
    return `${writing}\n本次 delivery_mode 已确定为 board-writing，必须返回 board_writing。`;
  }
  if (input.delivery_mode === "card") {
    return `${selectionSystemPrompt(input.tool_id)}\n本次 delivery_mode 已确定为 card，不得返回 board_writing。`;
  }
  return input.tool_id === "check-and-suggest" ? writing
    : `${writing}\n“改成可以绘图的形式”只整理公式，不绘图。普通问题用 explanation。仅明确要求现在绘图时：y=f(x) 用 plot、expression=f；F(x,y)=c 用 implicit_plot、expression=F、level=c；z=f(x,y) 用 scene3d/surface、expression=f；F(x,y,z)=c 用 scene3d/implicit_surface、expression=F、level=c。绘图表达式仅用数字、x/y/z、pi/e、+ - * / ^、括号及 abs/acos/asin/atan/ceil/cos/exp/floor/ln/log/round/sin/sqrt/tan，显式写乘号。程序计算视口，无法表达用 unsupported 并说明原因。`;
}

export function selectionThinkingOverride(input: SelectionToolInput, client: Pick<StructuredModelClient, "provider" | "model">): ThinkingLevel | undefined {
  // Only the tested new handwriting route changes its default. Respect every
  // explicitly configured level; courses and existing clients keep LOW.
  if (process.env.OLL_SELECTION_THINKING_LEVEL?.trim() || process.env.OLL_THINKING_LEVEL?.trim()) return undefined;
  return client.provider === "vertex" && client.model === "gemini-3.6-flash"
    && input.capabilities?.includes("board_writing")
    && ["custom-question", "check-and-suggest"].includes(input.tool_id)
    ? "MINIMAL" : undefined;
}

function selectionOutputPath(input: SelectionToolInput): string {
  const workDirectory = resolve(process.env.OCTOS_WORK_DIR?.trim() || process.cwd());
  const path = resolve(
    workDirectory,
    "study",
    "selections",
    `${input.turn_id}.octos-selection-enhancement.json`,
  );
  if (!path.startsWith(`${workDirectory}${sep}`) || !isAbsolute(path)) {
    throw new Error("Resolved selection output path escapes OCTOS_WORK_DIR");
  }
  return path;
}

async function workspaceImageMedia(
  relativePath: string | undefined,
  fieldName: "selection_media" | "camera_media" | "ink_media" | "worksheet_media",
): Promise<StructuredModelRequest["media"]> {
  if (!relativePath) return undefined;
  const sessionWorkspace = resolve(
    process.env.OCTOS_SESSION_WORKSPACE?.trim()
      || process.env.OCTOS_WORK_DIR?.trim()
      || process.cwd(),
  );
  const candidate = resolve(sessionWorkspace, relativePath);
  if ((candidate !== sessionWorkspace && !candidate.startsWith(`${sessionWorkspace}${sep}`))
    || !isAbsolute(candidate)) {
    throw new Error(`${fieldName} escapes OCTOS_SESSION_WORKSPACE`);
  }
  const [canonicalWorkspace, canonicalPath] = await Promise.all([
    realpath(sessionWorkspace),
    realpath(candidate),
  ]);
  if (canonicalPath !== canonicalWorkspace
    && !canonicalPath.startsWith(`${canonicalWorkspace}${sep}`)) {
    throw new Error(`${fieldName} escapes OCTOS_SESSION_WORKSPACE`);
  }
  const data = await readFile(canonicalPath);
  if (data.byteLength === 0 || data.byteLength > 10 * 1024 * 1024) {
    throw new Error(`${fieldName} must be between 1 byte and 10 MB`);
  }
  const mimeType = data[0] === 0x89 && data[1] === 0x50
      && data[2] === 0x4e && data[3] === 0x47
    ? "image/png"
    : data[0] === 0xff && data[1] === 0xd8
      ? "image/jpeg"
      : data.subarray(0, 4).toString("ascii") === "RIFF"
          && data.subarray(8, 12).toString("ascii") === "WEBP"
        ? "image/webp"
        : undefined;
  if (!mimeType) throw new Error(`${fieldName} must be PNG, JPEG, or WebP`);
  return { mimeType, data: data.toString("base64") };
}

async function selectionModelMedia(input: SelectionToolInput): Promise<StructuredModelRequest["media"]> {
  return workspaceImageMedia(input.selection_media, "selection_media");
}

type SelectionRange = { min: number; max: number };

function selectionPaddedRange(values: number[], fallback: SelectionRange): SelectionRange {
  const finite = values.filter((value) => Number.isFinite(value) && Math.abs(value) <= 1e12).sort((a, b) => a - b);
  if (finite.length === 0) return fallback;
  const low = finite[Math.floor((finite.length - 1) * 0.02)]!;
  const high = finite[Math.ceil((finite.length - 1) * 0.98)]!;
  const span = high - low;
  const padding = span > 1e-9 ? span * 0.12 : Math.max(0.5, Math.abs(low) * 0.2);
  return { min: low - padding, max: high + padding };
}

function selectionExplicitViewport(expression: string): { x: SelectionRange; y: SelectionRange } {
  const evaluate = compileMathExpression(expression, ["x"]);
  const candidates: SelectionRange[] = [
    { min: -4, max: 4 },
    { min: 0.05, max: 8 },
    { min: -10, max: 10 },
  ];
  let best: { x: SelectionRange; values: number[]; ratio: number } | undefined;
  for (const xRange of candidates) {
    const values: number[] = [];
    for (let index = 0; index <= 160; index += 1) {
      const x = xRange.min + (xRange.max - xRange.min) * index / 160;
      try {
        const y = evaluate({ x });
        if (Number.isFinite(y) && Math.abs(y) <= 1e12) values.push(y);
      } catch {
        // A deterministic candidate may cross a singularity. Try the rest of
        // the domain and, if too little is drawable, the next candidate.
      }
    }
    const ratio = values.length / 161;
    if (!best || ratio > best.ratio) best = { x: xRange, values, ratio };
    if (ratio >= 0.75) {
      best = { x: xRange, values, ratio };
      break;
    }
  }
  if (!best || best.values.length < 8) throw new Error("Plot expression has no stable finite viewport");
  return { x: best.x, y: selectionPaddedRange(best.values, { min: -1, max: 1 }) };
}

function selectionSurfaceDomain(expression: string): { x: SelectionRange; y: SelectionRange } {
  const evaluate = compileMathExpression(expression, ["x", "y"]);
  const candidates = [
    { x: { min: -2, max: 2 }, y: { min: -2, max: 2 } },
    { x: { min: 0.05, max: 4 }, y: { min: 0.05, max: 4 } },
    { x: { min: -5, max: 5 }, y: { min: -5, max: 5 } },
  ];
  for (const candidate of candidates) {
    let finite = 0;
    for (let xIndex = 0; xIndex <= 12; xIndex += 1) {
      const x = candidate.x.min + (candidate.x.max - candidate.x.min) * xIndex / 12;
      for (let yIndex = 0; yIndex <= 12; yIndex += 1) {
        const y = candidate.y.min + (candidate.y.max - candidate.y.min) * yIndex / 12;
        try {
          const z = evaluate({ x, y });
          if (Number.isFinite(z) && Math.abs(z) <= 1e12) finite += 1;
        } catch {
          // Continue sampling this deterministic candidate.
        }
      }
    }
    if (finite / (13 * 13) >= 0.75) return candidate;
  }
  throw new Error("3D surface has no stable finite viewport");
}

export function parseSelectionModelResponse(
  raw: string,
  input: SelectionToolInput,
): SelectionEnhancementArtifact {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Selection enhancement is not JSON: ${(error as Error).message}`);
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Selection enhancement must be an object");
  }
  const output = value as Record<string, unknown>;
  const nonEmpty = (name: string) => requireNonEmptyString(output[name], name);
  const reusableRecognition = hasReusableSelectionRecognition(input);
  const kind = (reusableRecognition
    ? input.content_hint
    : nonEmpty("interpretation_kind")) as SelectionContentKind;
  if (!["text", "math", "geometry", "data", "unknown"].includes(kind)) {
    throw new Error("interpretation_kind is invalid");
  }
  const confidence = (reusableRecognition
    ? input.recognition_confidence
    : nonEmpty("interpretation_confidence")) as "high" | "medium" | "low";
  if (!["high", "medium", "low"].includes(confidence)) {
    throw new Error("interpretation_confidence is invalid");
  }
  const title = nonEmpty("title");
  const text = nonEmpty("text");
  const interpretationContent = reusableRecognition
    ? requireNonEmptyString(input.recognized_content, "recognized_content")
    : nonEmpty("interpretation_content");
  const items = Array.isArray(output.items)
    ? output.items.map((item, index) => requireNonEmptyString(item, `items[${index}]`))
    : [];
  let response: SelectionEnhancementArtifact["response"];
  const visualizationRequested = input.tool_id === "generate-plot"
    || input.tool_id === "custom-question";
  const alternatives = Array.isArray(output.alternatives)
    ? output.alternatives
      .map((item, index) => requireNonEmptyString(item, `alternatives[${index}]`))
      .slice(0, 4)
    : [];
  const unsupported = (
    reasonCode: Extract<SelectionEnhancementArtifact["response"], { kind: "unsupported" }>["reason_code"],
    reason: string,
    fallbackAlternatives?: readonly string[],
  ): SelectionEnhancementArtifact["response"] => ({
    kind: "unsupported",
    title: "当前无法生成这个函数图像",
    text: reason,
    reason_code: reasonCode,
    alternatives: alternatives.length > 0
      ? alternatives
      : [...(fallbackAlternatives
        ?? ["确认框选范围只包含一个完整公式", "使用“问小章鱼”让它解释或改写为可绘制形式"])],
  });
  const failureAlternatives: Record<
    Extract<SelectionEnhancementArtifact["response"], { kind: "unsupported" }>["reason_code"],
    readonly string[]
  > = {
    unreadable_expression: [
      "重新框选一个清晰、完整的公式后重试",
      "使用“问小章鱼”让它先识别并转写公式",
    ],
    unsupported_variables: [
      "表达式只支持 x、y、z 三个变量，请把其他变量替换为具体数值",
      "多余变量可固定取值后改写为 F(x,y,z)=0 的隐式形式",
    ],
    unsupported_representation: [
      "可改写为 y=f(x)、z=f(x,y) 或 F(x,y,z)=0 的隐式形式后重试",
      "确认框选范围只包含一个完整公式",
    ],
    unsafe_complexity: [
      "尝试简化表达式、减少嵌套层级后重试",
      "框选表达式中较简单的部分分别绘制",
    ],
  };
  const failureReasonCode = (error: unknown): Extract<
    SelectionEnhancementArtifact["response"],
    { kind: "unsupported" }
  >["reason_code"] => {
    if (confidence === "low") return "unreadable_expression";
    const message = error instanceof Error ? error.message : String(error);
    if (/too complex/iu.test(message)) return "unsafe_complexity";
    if (/Unknown variable or function '[a-z]'/u.test(message)) {
      return "unsupported_variables";
    }
    return "unsupported_representation";
  };
  const boardWriting = input.capabilities?.includes("board_writing") === true;
  const responseKind = input.tool_id === "explain" || (input.tool_id === "check-and-suggest" && !boardWriting)
    ? "explanation"
    : output.response_kind;
  if (input.tool_id === "check-and-suggest" && boardWriting && responseKind !== "board_writing") {
    throw new Error("Checking with board writing capability requires board_writing");
  }
  if (input.delivery_mode === "board-writing" && responseKind !== "board_writing") {
    throw new Error("delivery_mode=board-writing requires board_writing");
  }
  if (input.delivery_mode === "card" && responseKind === "board_writing") {
    throw new Error("delivery_mode=card forbids board_writing");
  }
  // The program owns plot routing: the model's response_kind and expression
  // are hints, while the recognized content is analyzed first.
  const modelExpression = typeof output.expression === "string" && output.expression.trim()
    ? output.expression.trim()
    : undefined;
  const buildRoutedVisualization = (): SelectionEnhancementArtifact["response"] => {
    const route = routeSelectionPlot([interpretationContent, modelExpression]);
    if (route.kind === "unsupported") {
      return unsupported(route.reasonCode, route.reason, route.alternatives);
    }
    if (route.kind === "plot") {
      const viewport = selectionExplicitViewport(route.expression);
      return {
        kind: "plot",
        plot_kind: "explicit",
        title,
        text,
        expression: route.expression,
        x_range: viewport.x,
        y_range: viewport.y,
      };
    }
    if (route.kind === "implicit_plot") {
      const viewport = implicitSurfaceDomain(route.expression, ["x", "y"], route.level);
      return {
        kind: "plot",
        plot_kind: "implicit",
        title,
        text,
        expression: route.expression,
        level: route.level,
        samples: 80,
        x_range: viewport.x,
        y_range: viewport.y,
      };
    }
    const samples = 12;
    const object = route.kind === "surface"
      ? (() => {
          const viewport = selectionSurfaceDomain(route.expression);
          return {
            as: "selected-function",
            kind: "surface",
            expression: route.expression,
            x_range: viewport.x,
            y_range: viewport.y,
            samples,
            color: "teal",
          };
        })()
      : buildImplicitSurfaceObject({
          as: "selected-function",
          expression: route.expression,
          level: route.level,
          samples,
          color: "teal",
        });
    return {
      kind: "scene3d",
      title,
      text,
      content: {
        title,
        fallback: text,
        axes: true,
        camera: { yaw: .65, pitch: .45, zoom: 1 },
        objects: [object],
      },
    };
  };
  try {
    if (responseKind === "board_writing") {
      if (!boardWriting || !["check-and-suggest", "custom-question"].includes(input.tool_id)) {
        throw new Error("Client does not support board writing");
      }
      const lines = text.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
      if (!lines.length || lines.length > 8 || text.length > 500
        || lines.some((line) => line.length > 160 || /[\u0000-\u0008\u000b-\u001f\u007f]/u.test(line))) {
        throw new Error("Board writing exceeds text budget");
      }
      response = { kind: "board_writing", title, text, lines };
    } else if (responseKind === "plot" || responseKind === "implicit_plot") {
      if (!visualizationRequested) {
        throw new Error(`${input.tool_id} cannot return a plot response`);
      }
      response = buildRoutedVisualization();
    } else if (responseKind === "scene3d") {
      if (!visualizationRequested) {
        throw new Error(`${input.tool_id} cannot return a 3D response`);
      }
      response = buildRoutedVisualization();
    } else if (responseKind === "unsupported") {
      // A model-declared failure can still be wrong; route the recognized
      // content before trusting it.
      const corrected = visualizationRequested ? buildRoutedVisualization() : undefined;
      if (corrected && corrected.kind !== "unsupported") {
        response = corrected;
      } else {
        const reasonCode = nonEmpty("reason_code") as Extract<
          SelectionEnhancementArtifact["response"],
          { kind: "unsupported" }
        >["reason_code"];
        if (!["unreadable_expression", "unsupported_variables", "unsupported_representation", "unsafe_complexity"].includes(reasonCode)) {
          throw new Error("reason_code is invalid");
        }
        response = corrected && alternatives.length === 0
          ? corrected
          : unsupported(reasonCode, text, failureAlternatives[reasonCode]);
      }
    } else if (responseKind === "explanation") {
      const explanationFailure = confidence === "low"
        ? "unreadable_expression"
        : "unsupported_representation";
      response = visualizationRequested && input.tool_id === "generate-plot"
        ? unsupported(explanationFailure, text, failureAlternatives[explanationFailure])
        : {
            kind: "explanation",
            title,
            text,
            ...(items.length > 0 ? { items } : {}),
          };
    } else {
      throw new Error("response_kind is invalid");
    }
  } catch (error) {
    if (!visualizationRequested || responseKind === "board_writing") throw error;
    const reasonCode = failureReasonCode(error);
    response = unsupported(
      reasonCode,
      `已经识别到“${interpretationContent}”，但当前无法安全地生成它的图像。`,
      failureAlternatives[reasonCode],
    );
  }
  return {
    profile: "octos.selection-enhancement",
    version: response.kind === "board_writing" ? "0.3" : "0.2",
    turn_id: input.turn_id,
    created_at: new Date().toISOString(),
    source: structuredClone(input.source),
    board: structuredClone(input.board),
    tool_id: input.tool_id,
    interpretation: {
      kind,
      content: interpretationContent,
      confidence,
    },
    response,
  };
}

async function generateSelectionEnhancement(
  client: StructuredModelClient,
  input: SelectionToolInput,
): Promise<SelectionEnhancementArtifact> {
  // A successful classification pass already transcribed the selected
  // formula. Re-uploading the same image for generate-plot wastes vision
  // tokens and can produce a second, inconsistent transcription. Keep the
  // image for explanations, custom questions, and uncertain recognition.
  const media = input.tool_id === "generate-plot" && hasReusableSelectionRecognition(input)
    ? undefined
    : await selectionModelMedia(input);
  const raw = await callStructuredModel(client, {
    label: "selection-enhancement",
    turnId: input.turn_id,
    maxTokens: Math.min(client.maxTokens, 4_096),
    responseSchema: selectionResponseSchema(input),
    media,
    systemPrompt: selectionRequestSystemPrompt(input),
    thinkingLevel: selectionThinkingOverride(input, client),
    prompt: JSON.stringify({
      learner_request: input.learner_request,
      tool_id: input.tool_id,
      selected_recognition: {
        kind: input.content_hint,
        content: input.recognized_content ?? null,
        confidence: input.recognition_confidence ?? null,
      },
      attached_selection_image: Boolean(media),
      lesson_title: input.lesson_title ?? null,
      board_summary: input.board_summary ?? null,
      selected_board_context: input.board.targets.map((target) => ({
        kind: target.kind,
        label: target.label,
        value: target.value,
      })),
    }),
  });
  return parseSelectionModelResponse(raw, input);
}

function parseSelectionClassificationResponse(raw: string): SelectionClassification {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Selection classification is not JSON: ${(error as Error).message}`);
  }
  if (!isRecord(value)) throw new Error("Selection classification must be an object");
  const kind = value.kind;
  if (kind !== "text" && kind !== "math" && kind !== "geometry"
    && kind !== "data" && kind !== "unknown") {
    throw new Error("Selection classification kind is invalid");
  }
  const confidence = value.confidence;
  if (confidence !== "high" && confidence !== "medium" && confidence !== "low") {
    throw new Error("Selection classification confidence is invalid");
  }
  const content = typeof value.content === "string" ? value.content.trim() : "";
  if (kind !== "unknown" && confidence !== "low" && !content) {
    throw new Error("Confident selection classification requires recognized content");
  }
  return { kind, content, confidence };
}

async function classifySelection(
  client: StructuredModelClient,
  input: SelectionToolInput,
): Promise<SelectionClassification> {
  const media = await selectionModelMedia(input);
  if (!media) throw new Error("Selection classification requires an image");
  const raw = await callStructuredModel(client, {
    label: "selection-classification",
    turnId: input.turn_id,
    maxTokens: Math.min(client.maxTokens, 512),
    responseSchema: SELECTION_CLASSIFICATION_RESPONSE_SCHEMA,
    media,
    systemPrompt: `你只分类学生明确选中的原始笔迹，不回答问题，不生成课程或白板内容。kind 只能是 text、math、geometry、data、unknown。只有图片中能直接读到数学表达式、方程或函数时才返回 math；圆圈、下划线、箭头、套索或普通曲线标记不是数学表达式。content 只抄录图片中可辨认的内容，不利用课程背景补全。无法可靠辨认时返回 unknown 或 low confidence。你看不到也不得猜测笔迹下方的课程内容。`,
    prompt: JSON.stringify({
      source_id: input.source.source_id,
      selected_ink_image: "authoritative",
    }),
  });
  return parseSelectionClassificationResponse(raw);
}

function outputPath(input: ToolInput): string {
  const workDirectory = resolve(process.env.OCTOS_WORK_DIR?.trim() || process.cwd());
  const path = resolve(workDirectory, "study", "oll", `${input.turn_id}.octos-lesson.json`);
  if (!path.startsWith(`${workDirectory}${sep}`) || !isAbsolute(path)) {
    throw new Error("Resolved OLL output path escapes OCTOS_WORK_DIR");
  }
  return path;
}

function partialOutputPath(input: ToolInput, part: number): string {
  const workDirectory = resolve(process.env.OCTOS_WORK_DIR?.trim() || process.cwd());
  const suffix = String(part).padStart(3, "0");
  const path = resolve(
    workDirectory,
    "study",
    "oll",
    `${input.turn_id}.part-${suffix}.octos-lesson.json`,
  );
  if (!path.startsWith(`${workDirectory}${sep}`) || !isAbsolute(path)) {
    throw new Error("Resolved partial OLL output path escapes OCTOS_WORK_DIR");
  }
  return path;
}

// The text of an error for a trace line, a tool result or a wrapped error. A connection, DNS, TLS, proxy or socket
// error (`isNetworkError`) has its addresses, host names, URLs and credentials replaced before anything else sees the
// text; its class, cause code and what failed stay. Other errors (validation, model output) are kept as they are.
// The cause code is included only when it is a well-formed code (safeCode), whatever kind of error it came from.
function safeError(error: unknown): string {
  if (error instanceof Error) {
    const cause = error.cause && typeof error.cause === "object"
      ? error.cause as Record<string, unknown>
      : undefined;
    const causeMessage = typeof cause?.message === "string" ? cause.message : undefined;
    const causeCode = safeCode(cause?.code);
    const text = [
      error.message,
      causeCode ? `cause=${causeCode}` : "",
      causeMessage && causeMessage !== error.message ? causeMessage : "",
    ].filter(Boolean).join(": ");
    return clipped(isNetworkError(error) ? withoutNetworkDetails(text) : text, MAX_ERROR_BODY_LENGTH);
  }
  return clipped(String(error), MAX_ERROR_BODY_LENGTH);
}

function emit(payload: Record<string, unknown>): void {
  process.stdout.write(withoutSecrets(`${JSON.stringify(payload)}\n`));
}

function emitArtifactProgress(path: string, kind: string, message: string): void {
  writeStderr(`${JSON.stringify({ type: "artifact", path, kind, message })}\n`);
}

/** Background topic analysis: the result (or why there is none) goes straight
 * back to the Octos Learn history service, so the learner's page may close. */
async function runTopicAnalysis(rawInput: string, startedAt: number): Promise<void> {
  const input = parseTopicAnalysisInput(rawInput);
  holdSecret(input.capability);
  const asciiDetail = (error: unknown) => safeError(error).replace(/[^\x20-\x7e]/g, "?").slice(0, 200) || undefined;
  let submitted: Awaited<ReturnType<typeof submitTopicAnalysis>>;
  try {
    const client = await createStructuredModelClient(resolveLessonModelRoute());
    const result = await analyzeTopics(input.input, loadTopicCatalog(), (request) => callStructuredModel(client, {
      ...request, turnId: `topics-${input.job_id.slice(0, 16)}`, maxTokens: Math.min(client.maxTokens, 8192),
    }));
    submitted = await submitTopicAnalysis(input, { result });
  } catch (error) {
    const failure = error instanceof TopicAnalysisError ? error.failure : "analysis-turn-failed";
    stageLog({ stage: "topic-analysis", status: "failed", failure, elapsed_ms: Date.now() - startedAt });
    submitted = await submitTopicAnalysis(input, { failure, detail: asciiDetail(error) });
    emit({ success: false, output: `Topic analysis failed (${failure}); the history service ${submitted.recorded ? "recorded it" : `did not record it (${submitted.status})`}.` });
    process.exitCode = 1;
    return;
  }
  stageLog({ stage: "topic-analysis", status: submitted.recorded ? "completed" : "rejected", http_status: submitted.status, elapsed_ms: Date.now() - startedAt });
  emit({ success: submitted.recorded, output: submitted.recorded ? "Topic analysis submitted to the history service."
    : `The history service did not accept the analysis (${submitted.status}${submitted.error ? `: ${submitted.error}` : ""}).` });
  if (!submitted.recorded) process.exitCode = 1;
}

const TEACH_TOOLS: string[] = [TEACH_OCTO_QUESTION_TOOL, TEACH_INK_TO_MATH_TOOL, TEACH_REVIEW_TOOL];

/** Octo's question, a handwritten formula as LaTeX, or the lesson review, for a learner recording a lesson. */
async function runTeachTool(
  client: StructuredModelClient,
  tool: string,
  rawInput: string,
): Promise<{ label: StructuredModelRequest["label"]; metadata: Record<string, unknown> }> {
  if (tool === TEACH_OCTO_QUESTION_TOOL) {
    const input = parseOctoQuestionInput(rawInput);
    const raw = await callStructuredModel(client, {
      label: "teach-octo-question", turnId: input.turn_id, maxTokens: Math.min(client.maxTokens, 512),
      responseSchema: OCTO_QUESTION_SCHEMA, ...octoQuestionPrompts(input),
    });
    return { label: "teach-octo-question", metadata: { teach_octo_question: parseOctoQuestion(raw) } };
  }
  if (tool === TEACH_INK_TO_MATH_TOOL) {
    const input = parseInkToMathInput(rawInput);
    const media = await workspaceImageMedia(input.ink_media, "ink_media");
    if (!media) throw new Error("Ink to math requires an image");
    const raw = await callStructuredModel(client, {
      label: "teach-ink-to-math", turnId: input.turn_id, maxTokens: Math.min(client.maxTokens, 512),
      responseSchema: INK_TO_MATH_SCHEMA, media, ...inkToMathPrompts(input),
    });
    return { label: "teach-ink-to-math", metadata: { teach_ink_to_math: parseInkToMath(raw) } };
  }
  const input = parseReviewInput(rawInput);
  const raw = await callStructuredModel(client, {
    label: "teach-review", turnId: input.turn_id, maxTokens: Math.min(client.maxTokens, 2_048),
    responseSchema: REVIEW_SCHEMA, ...reviewPrompts(input),
  });
  return { label: "teach-review", metadata: { teach_review: parseReview(raw, input) } };
}

/** How long a learner who has handed in a worksheet waits for it to be read, at most. */
const WORKSHEET_READING_MS = 60_000;
const WORKSHEET_FLASH_MODEL = "gemini-3.6-flash";
const WORKSHEET_HIGH_TIER_MODELS = new Set([
  PHASE3_HELIUM_MODEL, "gemini-3.1-pro-preview", "gemini-3-pro-preview", "gemini-2.5-pro",
]);

export function resolveWorksheetTranscriptionRoute(primary: LessonModelRoute): LessonModelRoute {
  if ((primary.provider !== "gemini" && primary.provider !== "vertex") || !WORKSHEET_HIGH_TIER_MODELS.has(primary.model)) {
    return primary;
  }
  return Object.freeze({ ...primary, model: WORKSHEET_FLASH_MODEL });
}

export function worksheetTranscriptionThinkingLevel(
  client: ThinkingClient,
  env: NodeJS.ProcessEnv = process.env,
): ThinkingLevel | undefined {
  if (!usesGoogleThinkingLevels(client)) return undefined;
  const flash = (client.provider === "gemini" || client.provider === "vertex") && client.model === WORKSHEET_FLASH_MODEL;
  const level = parseThinkingLevel(env.OLL_WORKSHEET_TRANSCRIPTION_THINKING_LEVEL, "OLL_WORKSHEET_TRANSCRIPTION_THINKING_LEVEL")
    ?? parseThinkingLevel(env.OLL_THINKING_LEVEL, "OLL_THINKING_LEVEL")
    ?? (flash ? "MINIMAL" : undefined);
  return thinkingLevelForModel(client.model, level);
}

function isGlobalGoogleDenial(body: string, message: string, model: string): boolean {
  // Google can put the reason in error.details even when the message only says "Permission denied".
  if (/\b(?:API_KEY_[A-Z_]+|ACCESS_TOKEN_(?:SCOPE_INSUFFICIENT|TYPE_UNSUPPORTED|EXPIRED|INVALID)|USER_PROJECT_DENIED|SERVICE_DISABLED|BILLING_DISABLED|CONSUMER_INVALID|PROJECT_DELETED)\b/iu.test(body)) return true;
  const text = message.replaceAll("_", " ");
  if (/\b(?:billing|insufficient (?:authentication )?scopes?|invalid (?:credentials?|api key)|api key (?:is )?(?:invalid|expired|blocked|not valid))\b/iu.test(text)) return true;
  if (/\bproject (?:is )?disabled\b/iu.test(text)) return true;
  // A project can be denied access to just one model, including in a Vertex resource path.
  if (/\bmodels?\b/iu.test(text) || message.includes(model)) return false;
  return /\b(?:projects?|api[ -]?key|credentials?|access token)\b/iu.test(text);
}

function isModelRefusal(message: string, model: string): boolean {
  const text = message.replaceAll("_", " ");
  // Keep dotted field paths together, but ignore settings echoed in a separate clause.
  if (text.split(/[!?,;\r\n]|\.(?!\w)/u).some((clause) => /\bthinking ?(?:level|config)\b/iu.test(clause)
    && /\b(?:unsupported|invalid|unknown|not (?:supported|allowed)|does not support|cannot)\b/iu.test(clause))) return true;
  if (!/\bmodels?\b/iu.test(text) && !message.includes(model)) return false;
  return /\b(?:invalid model|bad request for model|unknown|unsupported|unavailable|disabled|not (?:found|supported|available|enabled|allowed|accessible)|does not (?:exist|support)|access|permission)\b/iu.test(text);
}

function canRetryWorksheetWithPrimary(error: unknown): boolean {
  if (!(error instanceof ToolExecutionError) || !error.refusal) return false;
  const { status, image, model, globalAuth } = error.refusal;
  if (globalAuth) return false;
  // Gemini reports both 401 and 403 as AUTH_FAILED, and Vertex groups 404 with other request failures.
  if (status === 403 || status === 404) return true;
  return (status === 400 || status === 422) && error.code !== "GEMINI_AUTH_FAILED" && (image || model);
}

async function transcribeWorksheet(rawInput: string, startedAt: number): Promise<WorksheetTranscription> {
  const input = parseWorksheetTranscriptionInput(rawInput);
  beginStageTrace(`worksheet-${input.submission_id}`, WORKSHEET_TRANSCRIPTION_TOOL, startedAt);
  const media = await workspaceImageMedia(input.worksheet_media, "worksheet_media")
    .catch((error: unknown) => { throw new WorksheetTranscriptionError("WORKSHEET_IMAGE_INVALID", safeError(error)); });
  let raw: string;
  try {
    const primaryRoute = resolveLessonModelRoute();
    const transcriptionRoute = resolveWorksheetTranscriptionRoute(primaryRoute);
    const deadline = startedAt + WORKSHEET_READING_MS;
    const client = await createStructuredModelClient(transcriptionRoute, deadline);
    // A fallback spends only what remains of the original request's time budget.
    client.deadlineAt = Math.min(client.deadlineAt ?? Infinity, deadline, startedAt + client.timeoutMs);
    const read = (reader: StructuredModelClient) => callStructuredModel(reader, {
      label: "worksheet-transcription", confidential: true, turnId: `worksheet-${input.submission_id}`,
      maxTokens: Math.min(reader.maxTokens, WORKSHEET_TRANSCRIPTION_MAX_TOKENS),
      systemPrompt: WORKSHEET_TRANSCRIPTION_SYSTEM_PROMPT, prompt: WORKSHEET_TRANSCRIPTION_PROMPT,
      responseSchema: WORKSHEET_TRANSCRIPTION_SCHEMA, media,
    });
    try {
      raw = await read(client);
    } catch (error) {
      if (transcriptionRoute.model === primaryRoute.model || !canRetryWorksheetWithPrimary(error)
        || Date.now() >= client.deadlineAt) throw error;
      // Both Google endpoints end in /models/{model}:generateContent. Keep the authenticated client and its deadline.
      const model = primaryRoute.model;
      const endpoint = client.endpoint.replace(/\/models\/[^/]+:generateContent$/u, `/models/${encodeURIComponent(model)}:generateContent`);
      if (endpoint === client.endpoint) throw error;
      stageLog({
        stage: "worksheet-transcription", status: "fallback_to_primary",
        from_model: client.model, to_model: model, elapsed_ms: Date.now() - startedAt,
      });
      raw = await read({ ...client, model, endpoint, requestAttempts: 1 });
    }
  } catch (error) {
    const code = error instanceof ToolExecutionError && error.imageRefused ? "WORKSHEET_VISION_UNSUPPORTED" : "WORKSHEET_READING_FAILED";
    throw new WorksheetTranscriptionError(code, FAILURE_TEXT[code]);
  }
  return parseWorksheetTranscriptionReply(raw, input);
}

/** Background reading of a worksheet's answers. The job keeps this result, so the page may close and ask for it later. */
async function runWorksheetTranscription(rawInput: string, startedAt: number): Promise<void> {
  try {
    const transcription = await transcribeWorksheet(rawInput, startedAt);
    const count = (status: string) => transcription.items.filter((item) => item.status === status).length;
    // Counts only: what a child wrote stays out of the trace.
    stageLog({ stage: "worksheet-transcription", status: "completed", read: count("read"), unclear: count("unclear"), missing: count("service_error"), elapsed_ms: Date.now() - startedAt });
    emit({ success: true, output: "Worksheet answers read.", structured_metadata: { worksheet_transcription: transcription } });
  } catch (error) {
    const code = error instanceof WorksheetTranscriptionError ? error.code : "WORKSHEET_READING_FAILED";
    stageLog({ stage: "worksheet-transcription", status: "failed", error_code: code, elapsed_ms: Date.now() - startedAt });
    emit({ success: false, error_code: code, output: FAILURE_TEXT[code], structured_metadata: { error_code: code, retryable: isRetryable(code) } });
    process.exitCode = 1;
  }
}

async function main(): Promise<void> {
  const startedAt = Date.now();
  const invokedTool = process.argv[2];
  try {
    const tools = [TOOL_NAME, SELECTION_TOOL_NAME, SELECTION_CLASSIFICATION_TOOL_NAME, TOPIC_ANALYSIS_TOOL_NAME, WORKSHEET_TRANSCRIPTION_TOOL, ...TEACH_TOOLS];
    if (!invokedTool || !tools.includes(invokedTool)) {
      throw new Error(`Unknown tool '${invokedTool ?? ""}'. Expected one of: ${tools.join(", ")}`);
    }
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
    const rawInput = Buffer.concat(chunks).toString("utf8");
    if (invokedTool === TOPIC_ANALYSIS_TOOL_NAME) {
      await runTopicAnalysis(rawInput, startedAt);
      return;
    }
    if (invokedTool === WORKSHEET_TRANSCRIPTION_TOOL) {
      await runWorksheetTranscription(rawInput, startedAt);
      return;
    }
    const traceTurnId = traceTurnIdFromRawInput(rawInput);
    if (traceTurnId) beginStageTrace(traceTurnId, invokedTool, startedAt);
    const route = resolveLessonModelRoute();
    if (TEACH_TOOLS.includes(invokedTool)) {
      const client = await createStructuredModelClient(route);
      const { label, metadata } = await runTeachTool(client, invokedTool, rawInput);
      stageLog({ stage: label, turn_id: traceTurnId, status: "completed", elapsed_ms: Date.now() - startedAt });
      emit({ success: true, output: "Learner teaching help generated.", structured_metadata: metadata });
      return;
    }
    if (invokedTool === SELECTION_CLASSIFICATION_TOOL_NAME) {
      const input = parseSelectionClassificationInput(rawInput);
      const client = await createStructuredModelClient(route);
      const classification = await classifySelection(client, input);
      stageLog({
        stage: "selection-classification",
        turn_id: input.turn_id,
        status: "completed",
        elapsed_ms: Date.now() - startedAt,
      });
      emit({
        success: true,
        output: "Selection classified without modifying source ink.",
        structured_metadata: { selection_classification: classification },
      });
      return;
    }
    if (invokedTool === SELECTION_TOOL_NAME) {
      const input = parseSelectionToolInput(rawInput);
      const client = await createStructuredModelClient(route);
      const artifact = await generateSelectionEnhancement(client, input);
      const artifactPath = selectionOutputPath(input);
      await mkdir(dirname(artifactPath), { recursive: true });
      await writeFile(artifactPath, `${JSON.stringify(artifact, null, 2)}\n`, "utf8");
      stageLog({
        stage: "selection-enhancement",
        turn_id: input.turn_id,
        status: "completed",
        elapsed_ms: Date.now() - startedAt,
      });
      emit({
        success: true,
        output: "Selection enhancement generated without modifying the source ink.",
        files_to_send: [artifactPath],
      });
      return;
    }
    const input = parseCompleteLessonInput(rawInput);
    if (input.client_timing) {
      stageLog({
        stage: "lesson-client-timing",
        turn_id: input.turn_id,
        status: "received",
        client_timing: input.client_timing,
        skill_process_started_at_epoch_ms: startedAt,
      });
    }
    const modelRouter = await createStructuredModelRouter(route);
    const lessonImageMedia = input.request_source === "current_image"
      ? await workspaceImageMedia(input.camera_media, "camera_media")
      : input.request_source === "ink_selection"
        ? await workspaceImageMedia(input.selection_media, "selection_media")
        : undefined;
    if (input.request_source === "current_image" && !lessonImageMedia) {
      throw new ToolExecutionError(
        "LESSON_CAMERA_IMAGE_REQUIRED",
        "Camera lesson generation requires one camera image",
      );
    }
    if (input.request_source === "ink_selection" && !lessonImageMedia) {
      throw new ToolExecutionError(
        "LESSON_SELECTION_IMAGE_REQUIRED",
        "Selection lesson generation requires one selection image",
      );
    }
    let publishedParts = 0;
    const publishPrefix = async (prefix: AuthoringLesson, part: number): Promise<void> => {
      const artifactPath = partialOutputPath(input, part);
      await mkdir(dirname(artifactPath), { recursive: true });
      await writeFile(artifactPath, `${JSON.stringify(prefix, null, 2)}\n`, "utf8");
      publishedParts += 1;
      emitArtifactProgress(
        artifactPath,
        "oll_lesson_part",
        `part=${part} elapsed_ms=${Date.now() - startedAt}`,
      );
      stageLog({
        stage: "lesson-prefix-published",
        turn_id: input.turn_id,
        status: "completed",
        completed_sections: part,
        elapsed_ms: Date.now() - startedAt,
      });
    };
    {
      const { generateLessonPlanWithModel, INSTALLED_PLUGINS, componentScopeFor, lessonPlanFirstRequestSchema } = await import("./lesson-plan.js");
      // Shadow mode (subject plan P2): record the host's subject signal and what a
      // scoped request would have contained; the request itself stays broad.
      let pluginSignal: PluginSignal | undefined;
      try {
        pluginSignal = checkPluginIds(input.plugin_signal, INSTALLED_PLUGINS);
      } catch (error) {
        if (error instanceof PluginSignalError) throw new ToolExecutionError(error.code, error.message);
        throw error;
      }
      const subjectScope = shadowScope(pluginSignal, INSTALLED_PLUGINS);
      // The components the host's selector scored (owner, 2026-11-28): every request of the lesson offers only the
      // picked ones; a host with no scores says why, and the lesson is offered none (owner, 2026-11-28: plain board
      // writing). With neither field the lesson is offered none too (NO_SCORES_SENT): every recipe at once is past the
      // provider's schema budget since the four place-value cards were adopted (2026-11-29).
      // One protocol per lesson (Phase 2A, owner 2026-12-06): the family of Jev's highest-scored line, legacy or route B,
      // and up to three of that family above 0; the other family's lines in the top three are traced as dropped by
      // protocol. A route B component's line is Jev's own id; the trace keeps the scores as the host sent them.
      const componentScope = input.component_scores
        ? componentScopeFor(input.component_scores, input.learner_request)
        : noComponents(input.component_scores_unavailable ?? NO_SCORES_SENT);
      const lessonInput = {
        turn_id: input.turn_id,
        learner_request: input.learner_request,
        language: input.language,
        learner_context: input.learner_context,
        tutor_context: input.tutor_context,
        teacher_profile: input.teacher_profile,
        learner_background: input.learner_background,
        current_lesson: input.current_lesson,
        teacher_experiences: input.teacher_experiences,
        input_modality: input.input_modality,
        camera_input: input.request_source === "current_image",
        selection_input: input.request_source === "ink_selection",
        sandbox_widgets_enabled: input.sandbox_widgets_enabled,
        offered_recipes: componentScope.picked.map(({ component }) => component),
      };
      const vertexSchemaBudgetBytes = lessonInput.sandbox_widgets_enabled ? VERTEX_SCHEMA_BUDGET_BYTES : undefined;
      stageLog({
        stage: "lesson-plan-generation",
        turn_id: input.turn_id,
        status: "started",
        mode: "lesson_plan",
        plugin_signal: subjectScope,
        // Logged before any call, so a schema the provider refuses still leaves its size (none when the request is
        // answered without a call).
        ...(() => {
          const schema = lessonPlanFirstRequestSchema(lessonInput);
          const outgoing = route.provider === "vertex" && schema ? vertexBootstrapSchema(schema, vertexSchemaBudgetBytes) : schema;
          return { component_scope: { ...componentScope, ...(outgoing ? { first_request_inlined_schema_bytes: inlinedSchemaBytes(outgoing) } : {}) } };
        })(),
      });
      const generatedLessonPlan = await generateLessonPlanWithModel(
        (request) => modelRouter.call({
          label: request.label,
          turnId: request.turn_id,
          systemPrompt: request.system_prompt,
          prompt: request.prompt,
          responseSchema: request.response_schema,
          vertexSchemaBudgetBytes,
          lessonPlanPart: request.part,
          lessonPlanSection: request.section,
          lessonPlanAttempt: request.attempt,
          ...(request.include_camera_media ? { media: lessonImageMedia } : {}),
        }),
        lessonInput,
        {
          compile: { language: input.language },
          on_outline_ready: (event) => stageLog({
            stage: "lesson-plan-outline-ready",
            turn_id: input.turn_id,
            status: "completed",
            ...event,
            elapsed_ms: Date.now() - startedAt,
          }),
          on_rejected_part: (event) => {
            modelRouter.rejectLastResponse();
            stageLog({
              stage: "lesson-plan-local-rejection",
              turn_id: input.turn_id,
              ...event,
            });
          },
          on_program_adjustment: (event) => stageLog({
            stage: "lesson-plan-program-adjustment",
            turn_id: input.turn_id,
            status: "applied",
            ...event,
          }),
          on_playable_prefix: async ({ completed_sections, compiled }) => {
            await publishPrefix(compiled.lesson, completed_sections);
          },
        },
      );
      if ("disposition" in generatedLessonPlan) {
        stageLog({
          stage: "lesson-plan-generation",
          turn_id: input.turn_id,
          status: "completed",
          mode: "lesson_plan",
          disposition: generatedLessonPlan.disposition,
          model_calls: generatedLessonPlan.model_calls,
          elapsed_ms: Date.now() - startedAt,
        });
        emit({
          success: true,
          output: generatedLessonPlan.learner_response,
          structured_metadata: {
            lesson_disposition: generatedLessonPlan.disposition,
            learner_response: generatedLessonPlan.learner_response,
          },
          authoring_strategy: "lesson_plan",
          lesson_plan_model_calls: generatedLessonPlan.model_calls,
          published_parts: 0,
          ...(input.request_source === "self_contained"
            ? {}
            : { request_source: input.request_source }),
        });
        return;
      }
      const artifactPath = outputPath(input);
      await mkdir(dirname(artifactPath), { recursive: true });
      await writeFile(artifactPath, `${JSON.stringify(generatedLessonPlan.lesson, null, 2)}\n`, "utf8");
      stageLog({
        stage: "lesson-plan-generation",
        turn_id: input.turn_id,
        status: "completed",
        mode: "lesson_plan",
        sections: generatedLessonPlan.lesson.steps.length,
        model_calls: generatedLessonPlan.model_calls,
        plugins: generatedLessonPlan.plugins,
        plugin_source: subjectScope.plugin_source,
        plugins_outside_scope: pluginsOutsideScope(subjectScope, generatedLessonPlan.plugins),
        elapsed_ms: Date.now() - startedAt,
      });
      emit({
        success: true,
        output: `Validated OLL lesson generated through the Lesson Plan path with ${route.model}.`,
        files_to_send: [artifactPath],
        authoring_strategy: "lesson_plan",
        lesson_plan_model_calls: generatedLessonPlan.model_calls,
        lesson_plan_sections: generatedLessonPlan.lesson.steps.length,
        lesson_plan_plugins: generatedLessonPlan.plugins,
        structured_metadata: { lesson_plan_plugins: generatedLessonPlan.plugins },
        published_parts: publishedParts,
        ...(generatedLessonPlan.camera_observation
          ? input.request_source === "ink_selection"
            ? { selection_observation: generatedLessonPlan.camera_observation }
            : { camera_observation: generatedLessonPlan.camera_observation }
          : {}),
        ...(input.request_source === "self_contained" ? {} : { request_source: input.request_source }),
      });
      return;
    }
  } catch (error) {
    const message = safeError(error);
    stageLog({
      stage: "lesson-generation",
      status: "failed",
      elapsed_ms: Date.now() - startedAt,
      error_code: error instanceof ToolExecutionError
        ? error.code
        : invokedTool === SELECTION_CLASSIFICATION_TOOL_NAME
          ? "SELECTION_CLASSIFICATION_FAILED"
          : invokedTool === SELECTION_TOOL_NAME
            ? "SELECTION_ENHANCEMENT_FAILED"
            : "LESSON_GENERATION_FAILED",
    });
    writeStderr(`learning-coach: ${message}\n`);
    const terminalForTurn = invokedTool === TOOL_NAME;
    const errorCode = error instanceof ToolExecutionError
      ? error.code
      : invokedTool === SELECTION_CLASSIFICATION_TOOL_NAME
        ? "SELECTION_CLASSIFICATION_FAILED"
        : invokedTool === SELECTION_TOOL_NAME
          ? "SELECTION_ENHANCEMENT_FAILED"
          : "LESSON_GENERATION_FAILED";
    emit({
      success: false,
      error_code: errorCode,
      output: terminalForTurn ? "这次课程没有生成成功，请稍后重试。" : message,
      structured_metadata: {
        error_code: errorCode,
        ...(terminalForTurn ? { retryable: false, do_not_retry_same_turn: true } : {}),
      },
      ...(terminalForTurn ? { retryable: false, do_not_retry_same_turn: true } : {}),
    });
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  void main();
}
