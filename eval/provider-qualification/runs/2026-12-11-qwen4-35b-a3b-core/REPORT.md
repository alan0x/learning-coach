# Provider qualification: openai-compatible Qwen4-35B-A3B-UD-Q6_K_XL

Coach 0.43.0, tier core, started 2026-12-11T15:27:27.287Z. Settings: {"OLL_OPENAI_REQUEST_OPTIONS":"{\"temperature\":0.7,\"top_p\":0.8,\"top_k\":20,\"chat_template_kwargs\":{\"enable_thinking\":false}}","OLL_TIMEOUT_MS":"600000","OLL_TOTAL_TIMEOUT_MS":"1200000"}.

| | this run | baseline |
|---|---|---|
| passed | 37/42 (88%) | 41/42 (98%) |
| passed with no narration flagged as cut | 32 | 41 |
| median time of a passing case | 37 s | 8 s |
| calls cut at the token limit (cases) | 5 | 0 |

| group | cases | passed | flagged narration | median time |
|---|---|---|---|---|
| legacy-component | 12 | 11 | 3 | 82 s |
| route-b-component | 13 | 12 | 1 | 36 s |
| board-writing | 5 | 3 | 1 | 96 s |
| image-lesson | 5 | 4 | 0 | 34 s |
| selection | 3 | 3 | 0 | 7 s |
| teaching | 4 | 4 | 0 | 3 s |

Failed: LC-figure (LESSON_GENERATION_FAILED), RB-clock (OPENAI_COMPATIBLE_RESPONSE_TRUNCATED), PH-zh-04 (OPENAI_COMPATIBLE_RESPONSE_TRUNCATED), AM-zh-01 (OPENAI_COMPATIBLE_RESPONSE_TRUNCATED), IM-08 (lesson_disposition clarify (expected lesson))

Final error codes: OPENAI_COMPATIBLE_RESPONSE_TRUNCATED ×3, LESSON_GENERATION_FAILED ×1

Validator rejections over all attempts (Coach retries after each): LESSON_PLAN_REUSABLE ×5, LESSON_PLAN_CAPABILITY_PARAMETER ×4, LESSON_PLAN_MOMENTS ×4, LESSON_PLAN_COURSE_VISUAL ×2, LESSON_PLAN_COMPILER_CONTROL_LIMIT ×2, LESSON_PLAN_INTERACTION_MISMATCH ×1, LESSON_PLAN_EXPRESSION ×1, LESSON_PLAN_COMPONENT_SET ×1, LESSON_PLAN_GENERATION ×1, LESSON_PLAN_SECTION_DRAFTS ×1

Narration flagged as stopping mid-sentence (read each before counting it as cut): M02-quadratic-translation-question (… a 是一个可以调节的旋钮。a 变大，抛物线就被), M09-derivative-tangent-question (…1。无论怎么靠近，斜率都无限接近 2，但永远不会), M11-paraboloid-section-question (…地形的等高线，原理完全一样：把三维曲面的水平截面 | …一刀切出来的剖面曲线，都是原来曲面在某个方向上的), RB-share (…每个小朋友手里有 3 个苹果，这就是除法算式里的 | …写成算式就是：13 ÷ 4 = 3 余 1。读作), CH-zh-02 (…百分之百。今天我们来做一件重要的事——把这个公式)

Expectations not met: IM-08: lesson_disposition clarify (expected lesson)
