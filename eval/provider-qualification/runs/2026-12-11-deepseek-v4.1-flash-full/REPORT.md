# Provider qualification: openai-compatible deepseek-v4-1-flash-261017

Coach 0.44.0, tier full, started 2026-12-11T17:05:11.598Z. Settings: {"OLL_OPENAI_REQUEST_OPTIONS":"{\"thinking\":{\"type\":\"disabled\"}}","OLL_TIMEOUT_MS":"600000","OLL_TOTAL_TIMEOUT_MS":"1200000"}.

| | this run | baseline |
|---|---|---|
| passed | 87/91 (96%) | 90/91 (99%) |
| passed with no narration flagged as cut | 87 | 90 |
| median time of a passing case | 16 s | 8 s |
| calls cut at the token limit (cases) | 3 | 0 |

| group | cases | passed | flagged narration | median time |
|---|---|---|---|---|
| legacy-component | 29 | 25 | 0 | 21 s |
| route-b-component | 26 | 26 | 0 | 16 s |
| board-writing | 12 | 12 | 0 | 21 s |
| image-lesson | 10 | 10 | 0 | 17 s |
| selection | 7 | 7 | 0 | 3 s |
| teaching | 7 | 7 | 0 | 2 s |

Failed: PI-06-circle_polygon_bounds (LESSON_GENERATION_FAILED), M06-arc-length-question (OPENAI_COMPATIBLE_RESPONSE_TRUNCATED), LC-figure (LESSON_GENERATION_FAILED), LC-right_triangle_leg (OPENAI_COMPATIBLE_RESPONSE_TRUNCATED)

Final error codes: LESSON_GENERATION_FAILED ×2, OPENAI_COMPATIBLE_RESPONSE_TRUNCATED ×2

Validator rejections over all attempts (Coach retries after each): LESSON_PLAN_MOMENTS ×4, LESSON_PLAN_COURSE_VISUAL ×3, LESSON_PLAN_POINT ×3, LESSON_PLAN_REUSABLE ×3, LESSON_PLAN_OLL_SCHEMA ×3, LESSON_PLAN_CAPABILITY_PARAMETER ×2, LESSON_PLAN_COMPILER_CONTROL_LIMIT ×2, LESSON_PLAN_COMPONENT_SET ×2, LESSON_PLAN_INTERACTION_MISMATCH ×1, LESSON_PLAN_TEACHING_MISMATCH ×1, LESSON_PLAN_GENERATION ×1, LESSON_PLAN_COMPONENT_ARGS ×1

Narration flagged as stopping mid-sentence (read each before counting it as cut): none

Expectations not met: none
