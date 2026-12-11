# Provider qualification: openai-compatible qwen4-35b-a3b

Coach 0.44.0, tier full, started 2026-12-11T17:36:22.587Z. Settings: {"OLL_OPENAI_REQUEST_OPTIONS":"{\"enable_thinking\":false,\"temperature\":0.7,\"top_p\":0.8,\"top_k\":20}","OLL_TIMEOUT_MS":"600000","OLL_TOTAL_TIMEOUT_MS":"1200000"}.

| | this run | baseline |
|---|---|---|
| passed | 77/91 (85%) | 90/91 (99%) |
| passed with no narration flagged as cut | 59 | 90 |
| median time of a passing case | 19 s | 8 s |
| calls cut at the token limit (cases) | 0 | 0 |

| group | cases | passed | flagged narration | median time |
|---|---|---|---|---|
| legacy-component | 29 | 22 | 8 | 25 s |
| route-b-component | 26 | 22 | 3 | 17 s |
| board-writing | 12 | 10 | 4 | 23 s |
| image-lesson | 10 | 10 | 3 | 16 s |
| selection | 7 | 7 | 0 | 3 s |
| teaching | 7 | 6 | 0 | 2 s |

Failed: M01-linear-system-question (lesson_disposition unsupported (expected lesson)), PT-01-place_value_trade (lesson_disposition unsupported (expected lesson)), MT-01-make_ten (LESSON_GENERATION_FAILED), PI-06-circle_polygon_bounds (LESSON_GENERATION_FAILED), LC-number_line_rounding (LESSON_GENERATION_FAILED), LC-point_mirror_in_axis (LESSON_GENERATION_FAILED), RB-ten_frame (OPENAI_COMPATIBLE_REQUEST_FAILED), LC-spring_and_mass (LESSON_GENERATION_FAILED), RB-part_whole (LESSON_GENERATION_FAILED), RB-share (LESSON_GENERATION_FAILED), RB-coins (LESSON_GENERATION_FAILED), PH-en-04 (LESSON_GENERATION_FAILED), BI-en-01 (LESSON_GENERATION_FAILED), review-zh (LESSON_GENERATION_FAILED)

Final error codes: LESSON_GENERATION_FAILED ×11, OPENAI_COMPATIBLE_REQUEST_FAILED ×1

Validator rejections over all attempts (Coach retries after each): LESSON_PLAN_OLL_SCHEMA ×16, LESSON_PLAN_REUSABLE ×14, LESSON_PLAN_CAPABILITY_PARAMETER ×7, LESSON_PLAN_EXPRESSION ×6, LESSON_PLAN_COURSE_VISUAL ×6, LESSON_PLAN_COMPONENT_SET ×5, LESSON_PLAN_OLL_SEMANTIC ×3, LESSON_PLAN_POINT ×2, LESSON_PLAN_INTERACTION_MISMATCH ×2, LESSON_PLAN_COMPONENT_ARGS ×2, LESSON_PLAN_MOMENTS ×2, LESSON_PLAN_NUMBER_NOT_DRAWABLE ×1, LESSON_PLAN_TEACHING_MISMATCH ×1, LESSON_PLAN_OUTLINE_VISUAL ×1, LESSON_PLAN_MODEL_JSON ×1

Narration flagged as stopping mid-sentence (read each before counting it as cut): M04-unit-circle-sine-question (…以，转圈变成正弦波，靠的就是把圆周运动的高度信息), M06-arc-length-question (… (n/360)×18π，解得 n = 120°), M03-exp-log-inverse-question (…它的反函数，所以定义域（即原函数的值域）为正实数), M07-euclidean-algorithm-question (…后一步余数为0之前，除数会变成1，所以GCD=1 | …量都相同，而且不能有剩余。最多能分成几份？这就是), M08-arithmetic-series-question (… 100×101，总和就是 5050。这个方法叫 | …Sₙ = n(a₁+aₙ)/2。这个公式里有两个 | …种形式。这四步就是整个推导的全部逻辑，记住每一步 | …等差数列求和的核心思想是), M10-binomial-probability-question (…在动手算之前，先想一个常见的错误想法——有人会说 | …这就轮到组合数出场了。我们要从五个位置里 | …看。第一个因子是组合数 C(n,k)，它回答的是 | …发，先理解了样本空间的等可能结构，再用组合数选出), M11-paraboloid-section-question (…。这种曲面叫做椭圆抛物面——不过等一下，为什么叫 | …开口朝下；沿 y 方向切，截线开口朝上。正是这种), BT-01-base_ten_trade (…3 as '1 ten and 3 ones.'), RB-unit_bars (…记住两个关键点：第一，), RB-fraction_strips (…不同，不能直接比分子；通分把所有分数统一到相同的), RB-number_line_steps (…一步，从 38 往上跳 2，到达 40——这就是), PH-zh-04 (…一次来回大约需要 2 秒，这就是为什么它常被称为), CH-zh-02 (…变化。浓度描述的就是：在一定量溶液里，所含溶质的 | …0%，和题目给的浓度一致，说明计算正确。以后遇到), BI-zh-02 (…使肠腔里的葡萄糖浓度已经降低了，细胞还要继续把它), AM-zh-01 (…如 2:3 和 4:6 表示的是同一个比——都是 | …我们的出资比例一致，没问题。注意这里的技巧——把), IM-03 (…代回去验证了一下，两个方程都成立。这一节我们就把), IM-08 (…方程式。我们先来认识里面每一种物质。箭头左边的是 | …节我们已经认出了方程式里每种物质的名字。现在你问 | …箭头右边是产物，也就是新生成的东西；箭头上方写的 | …换句话说，整个方程式讲述了一个), IM-10 (…第一，细胞膜——它是细胞的 | …。蛋白质合成、糖酵解、物质运输……这些生命活动的)

Expectations not met: M01-linear-system-question: lesson_disposition unsupported (expected lesson); PT-01-place_value_trade: lesson_disposition unsupported (expected lesson)
