# Lesson models beyond Gemini: the OpenAI-compatible route and the qualification suite (2026-12-11)

**Why.** The product moves to BYOK, so lessons must come from many models. Coach's prompts and schema were refined and
tested on Gemini 3.6 Flash, and they are not changed to suit any one model (owner, 2026-12-11). What differs between
providers is handled in a translation layer. Whether a model is good enough is decided by measuring it on one suite.

## The route

```sh
OLL_PROVIDER=openai-compatible
OLL_MODEL=<the server's model name>
OPENAI_BASE_URL=https://host/v1        # <base>/chat/completions is called
OPENAI_API_KEY=...
OLL_OPENAI_SCHEMA_IN_PROMPT=1          # default; 0 sends the schema only as response_format
OLL_OPENAI_REQUEST_OPTIONS='{"temperature":0.7,"top_p":0.8,"top_k":20,"chat_template_kwargs":{"enable_thinking":false}}'
```

What `src/openai-compatible.ts` does, and why:

| Difference | Gemini | A Chat Completions server (vLLM) | The layer |
|---|---|---|---|
| Schema dialect | `nullable: true`, `propertyOrdering` | standard JSON Schema; `nullable` is ignored, so a nullable field can never be null | `anyOf [.., {type: null}]`; `propertyOrdering` dropped |
| Schema visibility | the schema is input to the model | the schema only masks tokens | the same schema is also stated in the system prompt |
| Long replies | n/a | the HTTP client gives up after 300 s without response headers | the reply is streamed and folded back into one reply |
| Reply shape | `candidates`, `finishReason`, `usageMetadata` | `choices`, `finish_reason`, `usage` | mapped: `length` is `MAX_TOKENS`, reasoning tokens are thought tokens |
| A reply the server aborts | n/a | Alibaba Model Studio ends the stream with an error event when it judges JSON output abnormal | the text so far, finish reason `OTHER`, as Gemini's reply that stops for another reason; the server's message is logged as `provider_abort` |
| OpenAI's strict mode (`OLL_OPENAI_STRICT_SCHEMA=1`, off by default) | optional properties; any depth | every property in `required`, every object closed | an optional property becomes required and may be null; the nulls the model writes for them are removed from the reply before Coach reads it |
| Token limit field (`OLL_OPENAI_MAX_TOKENS_FIELD`) | `maxOutputTokens` | `max_tokens`; OpenAI's own API wants `max_completion_tokens` | `max_tokens` by default |
| Thinking | `thinkingConfig.thinkingLevel` | model-specific (`chat_template_kwargs`, `reasoning_effort`, …) | not translated; set with `OLL_OPENAI_REQUEST_OPTIONS` |

In `OLL_OPENAI_REQUEST_OPTIONS`, a field set to `null` is removed from the request. OpenAI's reasoning models refuse
`temperature`, so they need `{"temperature":null}`.

OpenAI's strict mode, checked offline on 2026-12-11:
- **The rules:** from OpenAI's Structured Outputs guide. Some were read from a summary of the page, not word for word.
- **The schemas checked:** the 14 that Coach sent in 9 cases covering every tool, before and after translation.
- **Before:** all 8 lesson schemas had optional properties.
- **After:** all 14 meet the rules, and the test suite checks Coach's first lesson schema the same way.
- **Live check:** with the translation on, qwen3.8-flash passed those 10 cases. The model wrote null in optional fields
  (`sets`, `points`, `choice`, …), and Coach's validator rejected nothing.
- **Open:** on 0.48.0 (measured 2026-12-15 over 178 distinct schemas) the deepest path is 10 nested objects (the
  figure's point labels), at OpenAI's limit of 10, or 13 levels if array levels count (48 schemas exceed 10 that way).
  OpenAI's guide does not say which it counts. The first real OpenAI call will show it.
- **Strict marking:** `strict: true` goes with the strict schema only. Without `OLL_OPENAI_STRICT_SCHEMA=1` the schema is
  sent unmarked (until 2026-12-15 every schema request was marked strict; the runs below were made that way).
- **Taking the nulls back:** inside an `anyOf`, against the branch that admits the value (required properties, a closed
  branch's property list, each present value's kind, enum and const); a value no branch or several conflicting branches
  admit is left as written.

Each row comes from the 2026-12-10/11 test of a self-hosted Qwen4-35B-A3B. That test's harness and results are kept
outside the repos, in `OctosLearn/qwen-eval-2026-12-10/`.

## The user's own model (profile route)

Since 2026-12-11 the lesson model is the profile's primary model with the profile's key: the model and key chosen in
Learn's settings, as chat uses them. There is no separate lesson setting (owner, 2026-12-11).

- **Octos resolves the route.** It exports `OCTOS_PROFILE_LLM_BASE_URL` (the profile's base URL, else the provider's
  registry default) and `OCTOS_PROFILE_LLM_API_KEY` (the key chat uses, registered as a secret). Coach's manifest
  lists both.
- **Coach picks the protocol by family.**
  - Google and Vertex are native.
  - Anthropic, or a profile whose API type is anything but `openai` (Anthropic's Messages, OpenAI's Responses,
    `responses_ws`, `oasp`), is refused with `LESSON_MODEL_UNSUPPORTED`.
  - Every other family takes the OpenAI-compatible route.
  - Ollama, vLLM and `local` may run without a key, where local endpoints are allowed (below); any other family without
    one gets `LESSON_CREDENTIAL_MISSING`.
  - A profile with no family (no model, or a model id Octos could not place) is `LESSON_MODEL_NOT_CONFIGURED`; the
    server's `OLL_PROVIDER` never stands in for a profile's route (it serves runs outside a profile).
  - A profile's Vertex model (`vertex`, `vertex-ai`, `vertexai`) runs only where local endpoints are allowed.
- **Endpoints (2026-12-15).** Every model request goes over https to a public address, checked when connecting; no
  redirect is followed; Ollama, vLLM and `local` profiles are refused. All are `LESSON_ENDPOINT_NOT_ALLOWED`. A local
  install sets `OLL_ALLOW_LOCAL_LESSON_ENDPOINTS=1` in the service's environment; Octos (#4194) does not let a profile
  set it. Every request goes through Node's `http`/`https` client in both modes; the switch leaves out only the
  check. See `src/model-endpoint.ts`.
- **Settings come from `profileModelPreset` in `src/openai-compatible.ts`.** The server's `OLL_OPENAI_*` and
  `OPENAI_*` settings do not apply, and the route log names any that were set.
  - DashScope: thinking off (from the runs above).
  - OpenAI: strict schema, `max_completion_tokens`, and no `temperature` for GPT-5 and o-series. Not run yet.
  - OpenRouter: `require_parameters`, and the strict schema for `openai/` models. Not run yet.
- **Learn** allows lessons for every family but Anthropic (and Vertex on public Linux). It says when the chosen model is
  not on its tested list, which holds `gemini-3.6-flash` and DashScope `qwen3.8-flash`.

Not done yet:
- OpenRouter is prepared but not run (no key yet). Per its docs (2026-12-11):
  - Its stream shape works with the route unchanged: `: OPENROUTER PROCESSING` comment lines, reasoning in
    `delta.reasoning_details`, a final usage chunk, and a mid-stream `error` chunk with `finish_reason: "error"`.
    `test/openai-compatible.test.mjs` covers each.
  - For OpenAI models, add `OLL_OPENAI_STRICT_SCHEMA=1`.
  - Settings: `OPENAI_BASE_URL=https://openrouter.ai/api/v1` and
    `OLL_OPENAI_REQUEST_OPTIONS='{"reasoning":{"effort":"none"},"provider":{"require_parameters":true}}'`.
    The second option routes only to providers that accept `response_format`.
  - Image input in Chat Completions is not shown in its docs, so the image group is where it may fail.

## The suite

`eval/provider-qualification-cases.json` (101 cases; `core` is 42 of them):

| group | what | cases |
|---|---|---|
| legacy-component | every legacy recipe line Coach offers (function plot, unit circle, rearrangements, surfaces, place-value cards, figure, …), with the Jev score an ideal selector gives | 29 |
| route-b-component | every route B line (data charts, counters, tape and ratio, fractions, number lines, clocks, coins, measuring tools, area and algebra, probability and sets), and two Track C cases that expect a practice task asking for the card's own answer | 36 |
| board-writing | four subjects, both languages, no component | 12 |
| image-lesson | camera frames and ink selections, including an unreadable page that must be answered with clarify | 10 |
| selection | classify and enhance a board selection | 7 |
| teaching | Octo's question, the review (one card with a real slip), ink to LaTeX | 7 |

Prompts come from Coach's own case files where one exists (each case names its `source`). The rest were written for
this suite. `test/provider-qualification.test.mjs` fails when Coach offers a component line that has no case, so a new
component gets a qualification case when it is switched on.

```sh
npm run build
node scripts/eval-provider.mjs run --out runs/<model>-core --tier core --concurrency 2
node scripts/eval-provider.mjs report runs/<model>-core --baseline runs/gemini-core
```

A case passes when the tool succeeds and the case's expectations hold. Coach's validator decides whether a lesson is
valid. The report adds two checks the validator cannot make:
- **Cut narration:** a spoken line that stops mid-sentence. This is the failure that let Qwen's lessons pass with broken
  sentences. Checked on recorded lessons: 0 of 109 Gemini baseline lessons, 6 of 30 Qwen lessons. It is a heuristic: a
  summary written as a phrase without a full stop is flagged too (qwen3.8-flash, three times). Read each flagged line
  before counting it.
- **Component offered:** when Coach did not offer the case's component, the case is wrong, not the model.

**The bar** is the owner's decision. A proposal: in the full tier, a pass rate within 5 points of Gemini's on the same
cases; no lesson with cut narration; and a median time a learner can wait for.

## Results

### Gemini 3.6 Flash, full tier, 2026-12-11 (the baseline)

The profile (BYOK) route: `google`, `gemini-3.6-flash`, Coach's default timeouts, concurrency 3. 88 cases ran on Coach 0.43.0. The three measuring-tool cases ran on 0.44.0, after the rebase that brought those components in. Qwen ran the two core ones then too. Output is in
`eval/provider-qualification/runs/2026-12-11-gemini-3.6-flash-full/`.

- **90/91 passed (99%).** None of the 90 lessons has cut narration. The median time of a passing case is 8 s.
- **The one failure:** M09 (derivative and tangent), after four rejections on the plot-point rules (`LESSON_PLAN_POINT`
  ×3). Qwen fails or struggles on the same case, so M09 is hard for both models, not a Qwen problem.
- **A fix to the case file, not the model:** the first scoring of this run expected `ink-to-math-fraction` in
  `\frac` form. Gemini wrote the ink as it is (`3/4 + 1/6 = ?`). The check now accepts either form and the question's
  trailing `= ?`.

### qwen3.8-flash on Alibaba Cloud Model Studio, full tier, 2026-12-11

This run used Coach's `openai-compatible` route against a Model Studio workspace endpoint (`/compatible-mode/v1`),
model `qwen3.8-flash`, thinking off (`{"enable_thinking":false}`; the endpoint thinks by default), temperature 0,
concurrency 4. The endpoint took the route's requests unchanged. Output is in
`eval/provider-qualification/runs/2026-12-11-qwen3.8-flash-full/`.

| | qwen3.8-flash | Gemini, same 91 cases |
|---|---|---|
| passed | 90/91 (99%) | 90/91 (99%) |
| core tier | 42/42 | 41/42 |
| lessons with cut narration, read by hand | 0 | 0 |
| median time of a passing case | 12 s | 8 s |
| cases with a reply cut at the token limit | 0 | 0 |

- **Every group passed completely except legacy components (28/29).** M09 passed; Gemini failed it.
- **M01** got no lesson. Coach refused its plot twice ("a multi-curve comparison currently supports static formulas
  only"). The model then answered `unsupported` ("目前还不能在同一张函数图中同时展示静态曲线和随数值变化的另一条曲线") instead
  of teaching with one changing curve. That is the model's own choice, and the suite counts it as a failure.
- **Three flagged summaries are not cut.** The check flagged three closing summaries (M09, BI-zh-02, IM-10). Read by
  hand, each is a whole phrase written without a full stop ("导数是极限下的割线斜率，即切线斜率"). The check cannot tell that
  style from a cut sentence, so the report now calls such lines "flagged" and asks for each to be read.

### DeepSeek V4.1 Flash on Volcengine Ark, full tier, 2026-12-11

This run used Coach's `openai-compatible` route against Ark's `https://ark.cn-beijing.volces.com/api/v3`
(`chat/completions`), model `deepseek-v4-1-flash-261017`, thinking off (`{"thinking":{"type":"disabled"}}`),
temperature 0, concurrency 4. Ark took every field the route sends with no change: `json_schema`, streaming, usage
with reasoning tokens. Output is in `eval/provider-qualification/runs/2026-12-11-deepseek-v4.1-flash-full/`.

| | DeepSeek | Gemini, same 91 cases |
|---|---|---|
| passed | 87/91 (96%) | 90/91 (99%) |
| passed with no cut narration | 87/91 | 90/91 |
| median time of a passing case | 16 s | 8 s |
| cases with a reply cut at the token limit | 3 (1 recovered) | 0 |

- **Every group but one passed completely:** route B 26/26, board writing 12/12, images 10/10 (each image read
  correctly), selection 7/7, teaching 7/7. M09 passed, which Gemini failed.
- **PI-06** failed three times on OLL's step-purpose limit (`/steps/0/purpose: must NOT have more than 240
  characters`). This is a Coach mismatch that every model can hit: the outline allows a section purpose of 480
  characters (`src/lesson-plan-schema.ts`, `string(480)`), and the compiler copies it into OLL's step purpose, whose
  limit is 240. Gemini's purposes happen to be short.
- **LC-figure** failed on the figure's own rules (a second course visual, more than 4 numbers), as Qwen did.
- **M06 and LC-right_triangle_leg** each failed on one section reply that ran to the 32,768-token limit (145–165 s).
  PC-01 recovered from the same failure on a retry. That is 3 of 251 calls. Both cases passed on 4 reruns each, with
  raw replies logged (8 lessons, 16 calls, no runaway), so the loop's text was not captured.

No narration stops mid-sentence: DeepSeek escapes quotation marks in Chinese text. Qwen's main failure does not occur
here.

### Qwen4-35B-A3B hosted on Alibaba Cloud Model Studio, full tier, 2026-12-11

The same model as the self-hosted run below, at full precision on the same Model Studio endpoint as qwen3.8-flash, with
the self-hosted run's settings (`{"enable_thinking":false,"temperature":0.7,"top_p":0.8,"top_k":20}`). The question was
whether the self-hosted run's faults come from the model or from the server. Output is in
`eval/provider-qualification/runs/2026-12-11-qwen4-35b-a3b-hosted-full/`.

| | hosted | self-hosted (core only) | Gemini |
|---|---|---|---|
| passed, full tier | 77/91 (85%) | not run | 90/91 |
| passed with no cut narration, full tier (flagged lines read by hand) | 62/91 | not run | 90/91 |
| passed, core tier | 36/42 | 37/42 | 41/42 |
| passed with no cut narration, core tier | 24/42 | 32/42 | 41/42 |
| median time of a passing case | 19 s | 37 s | 8 s |

- **The cuts come from the model.** 15 passing lessons have spoken lines that stop where a quoted term should begin
  ("这个方法叫", "这就是", "有人会说", "它回答的是"), as on the self-hosted server. The check flagged 18; three (M03, M06, BT-01)
  are whole sentences.
- **7 of the 14 failures are Coach's purpose mismatch** (`/steps/N/purpose: must NOT have more than 240 characters`;
  MT-01, PI-06, LC-number_line_rounding, RB-part_whole, RB-coins, PH-en-04, BI-en-01). The outline allows 480.
- **The rest:** M01 and PT-01 answered `unsupported`; review-zh skipped a card ("the review must cover every card in
  order"); RB-share, LC-point_mirror_in_axis and LC-spring_and_mass broke component rules; RB-ten_frame's request
  was aborted by the server ("Model output became abnormal while generating a JSON response"). That abort is now read as
  a reply that stopped (see the route's table), so Coach asks again instead of failing the lesson.

### Qwen4-35B-A3B-UD-Q6_K_XL, core tier, 2026-12-11

Run through Coach's own `openai-compatible` route, with no proxy: vLLM, schema in prompt, `temperature 0.7, top_p 0.8,
top_k 20`, thinking off, concurrency 2. Full output is in
`eval/provider-qualification/runs/2026-12-11-qwen4-35b-a3b-core/`.

| | Qwen | Gemini, same 40 cases |
|---|---|---|
| passed | 37/42 (88%) | 41/42 (98%) |
| passed with no cut narration | 32/42 (76%) | 41/42 (98%) |
| median time of a passing case | 37 s (lessons 21–288 s) | 8 s |
| cases with a reply cut at the token limit | 5 | 0 |

- **Lessons with cut narration (5):** M02, M09, M11, RB-share, CH-zh-02. Each one checked by hand is a real cut. For
  example, RB-share's "写成算式就是：13 ÷ 4 = 3 余 1。读作" stops where the quoted reading should begin.
- **Replies cut at the token limit (5 calls):**
  - RB-clock, PH-zh-04 and AM-zh-01 failed on them. This is the bare-quote loop of the earlier test.
  - IM-08's first call was cut the same way. Coach then answered with its own clarify ("没能稳定读清这次手写选区"), so
    the learner got no lesson. The harness now counts that as a failure: a lesson request expects a lesson unless its case
    says otherwise.
- **LC-figure** failed on content rules: a second course visual for `figure`, and more than 4 numbers on one figure.
  This is a model capability, not a translation problem.
- **Translation checks:**
  - IM-05 (an unreadable page) was answered with clarify. This is the case that is impossible without the `nullable`
    translation.
  - All selection and teaching cases passed, including the review that catches a real slip.
  - Route B components, which were new to this model, passed 12 of 13.

On the bar proposed above, this configuration does not qualify, because lessons ship with cut narration. The earlier
test found that thinking mode removes the cut narration, at 4–25 minutes per lesson.

