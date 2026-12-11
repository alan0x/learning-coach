# Provider qualification: openai-compatible qwen3.8-flash

Coach 0.44.0, tier full, started 2026-12-11T17:25:14.112Z. Settings: {"OLL_OPENAI_REQUEST_OPTIONS":"{\"enable_thinking\":false}","OLL_TIMEOUT_MS":"600000","OLL_TOTAL_TIMEOUT_MS":"1200000"}.

| | this run | baseline |
|---|---|---|
| passed | 90/91 (99%) | 90/91 (99%) |
| passed with no narration flagged as cut | 87 | 90 |
| median time of a passing case | 12 s | 8 s |
| calls cut at the token limit (cases) | 0 | 0 |

| group | cases | passed | flagged narration | median time |
|---|---|---|---|---|
| legacy-component | 29 | 28 | 1 | 13 s |
| route-b-component | 26 | 26 | 0 | 11 s |
| board-writing | 12 | 12 | 1 | 15 s |
| image-lesson | 10 | 10 | 1 | 15 s |
| selection | 7 | 7 | 0 | 2 s |
| teaching | 7 | 7 | 0 | 2 s |

Failed: M01-linear-system-question (lesson_disposition unsupported (expected lesson))

Final error codes: none

Validator rejections over all attempts (Coach retries after each): LESSON_PLAN_REUSABLE ×7, LESSON_PLAN_ACTIVITY ×5, LESSON_PLAN_EXPRESSION ×4, LESSON_PLAN_COMPONENT_ARGS ×4, LESSON_PLAN_COMPONENT_SET ×2, LESSON_PLAN_INTERACTION_MISMATCH ×1, LESSON_PLAN_OLL_SEMANTIC ×1, LESSON_PLAN_OUTLINE_VISUAL ×1, LESSON_PLAN_STRING ×1

Narration flagged as stopping mid-sentence (read each before counting it as cut): M09-derivative-tangent-question (…导数是极限下的割线斜率，即切线斜率), BI-zh-02 (…入到排出的完整路径，强调小肠是消化吸收的主要场所), IM-10 (…细胞四大结构的功能，强调它们协同工作维持生命活动)

Expectations not met: M01-linear-system-question: lesson_disposition unsupported (expected lesson)
