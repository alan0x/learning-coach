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
| Thinking | `thinkingConfig.thinkingLevel` | model-specific (`chat_template_kwargs`, `reasoning_effort`, …) | not translated; set with `OLL_OPENAI_REQUEST_OPTIONS` |

Each row comes from the 2026-12-10/11 test of a self-hosted Qwen4-35B-A3B. That test's harness and results are kept
outside the repos, in `OctosLearn/qwen-eval-2026-12-10/`.

Not done yet:
- A profile (BYOK) family cannot select the route. It opens per model, after that model qualifies. That also needs
  Learn's lesson-capable families (`octos-learn/src/settings/llm-providers.ts`) and its error messages for
  `OPENAI_COMPATIBLE_*`.
- OpenAI's own API in strict mode requires every property to be listed in `required`; Coach's schema has optional
  properties. That would show up as `OPENAI_COMPATIBLE_SCHEMA_REJECTED` on the first case.
- `max_tokens` is sent. Some newer OpenAI models want `max_completion_tokens`.

## The suite

`eval/provider-qualification-cases.json` (88 cases; `core` is 40 of them):

| group | what | cases |
|---|---|---|
| legacy-component | every legacy recipe line Coach offers (function plot, unit circle, rearrangements, surfaces, place-value cards, figure, …), with the Jev score an ideal selector gives | 29 |
| route-b-component | every route B line (data charts, counters, tape and ratio, fractions, number lines, clocks, coins) | 23 |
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
  sentences. Checked on recorded lessons: 0 of 109 Gemini baseline lessons, 6 of 30 Qwen lessons.
- **Component offered:** when Coach did not offer the case's component, the case is wrong, not the model.

**The bar** is the owner's decision. A proposal: in the full tier, a pass rate within 5 points of Gemini's on the same
cases; no lesson with cut narration; and a median time a learner can wait for.

## Live check

The Qwen and Gemini runs of the new suite are recorded under "Results" when they are done.
