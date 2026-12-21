/**
 * Model presets: request settings that belong to one exact model ID, carried in Coach itself (Octos strips plugin
 * environment variables, so an `OLL_*` setting cannot select them).
 *
 * Phase 3 Helium preset (the teaching-quality evaluation's preferred configuration, arm L, 2026-12-19/21).
 * Only when the active model is exactly `gemini-helium`:
 * - the lesson's opening requests (`lesson-plan-bootstrap`, `lesson-plan-outline`) think at MEDIUM; every other request
 *   keeps the default (LOW): later sections, practice and visual parameters;
 * - the frozen teaching paragraph P1 is sent as its own system part, after the request's own system prompt and before
 *   the compact-JSON line, on the bootstrap, outline and section requests (not on practice or visual parameters).
 * An explicit thinking-level environment setting still wins over the preset (configuredThinkingLevel). Every other
 * model, Gemini 3.6 Flash included, gets no preset: its requests are unchanged byte for byte.
 */

export const PHASE3_HELIUM_MODEL = "gemini-helium";

/** P1, frozen 2026-12-18 (handoff teaching-quality-2026-12-18/prompts/P1-paragraph.txt, trimmed); 170 characters. */
export const PHASE3_TEACHING_PARAGRAPH = "先判断学生最可能卡在哪一步，从题目里能直接观察到的事实或一个简单例子出发，让学生有机会想到下一步。引入关键变换前说明它能解决什么困难。按学生已有知识讲清关键推导、成立条件和结论，必要时用反例或验算。口播提到的画面和动作必须实际存在，重要变换留在板上。根据题意给出可迁移的判断线索。简单问题可以短讲，避免重复和空泛鼓励。不要假装学生已经回答。";

export const PHASE3_HELIUM_PRESET_ID = "phase3-helium";

const OPENING_LABELS = new Set(["lesson-plan-bootstrap", "lesson-plan-outline"]);
const P1_PARTS = new Set(["bootstrap", "outline", "section"]);

const isPhase3Helium = (model: string | undefined): boolean => model === PHASE3_HELIUM_MODEL;

/** The preset's thinking level for a request label, or undefined (no preset: the caller's default applies). */
export function presetThinkingLevel(model: string | undefined, label: string): "MEDIUM" | undefined {
  return isPhase3Helium(model) && OPENING_LABELS.has(label) ? "MEDIUM" : undefined;
}

/** System texts the preset adds after the request's own system prompt (empty: nothing added). */
export function presetSystemTexts(model: string | undefined, lessonPlanPart: string | undefined): string[] {
  return isPhase3Helium(model) && lessonPlanPart !== undefined && P1_PARTS.has(lessonPlanPart) ? [PHASE3_TEACHING_PARAGRAPH] : [];
}
