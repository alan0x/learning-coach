# Only the picked components: `component_scores` (2026-11-28)

Owner decision, 2026-11-28: Jev, which already runs in Octos Learn's admission gate, scores the components for each question, and Coach sends the model only the top few. Gemini refuses a response schema past about 14.3 KB of text with every `$ref` written out (`PROVIDER_SCHEMA_BUDGET_BYTES`, 14,000 B in Coach). A first request offering every component had 47 B left with every trial recipe on.

**The rule comes from the Jev probe (2026-11-28).** Jev answers one choice question over the component lines and a `none` choice; the answer is a probability per choice. With the top 3 components by rank, every needed component was offered on 256 of 256 answers across three sets. A needed second component often scored below 0.05 and was still in the top 3. `none` never came first on a question with a need (0 of 256). The rule lives in one function, `pickComponents` in `src/component-scope.ts`, with its constant beside it.

## Input

`component_scores` is an optional field of `oll_generate_lesson`. It maps a component (recipe) ID, or the reserved key `none` (no component fits), to a number from 0 to 1: Jev's probability map.

- **Bad shape.** The lesson fails before any model call with `LESSON_COMPONENT_SCORES_INVALID`. A bad shape is anything but such an object: `null`, an array, or a value that is not a finite number from 0 to 1.
- **IDs Coach does not offer.** These are ignored and recorded, never an error: an unknown component, a trial recipe that is off, a retired recipe. Learn may know components this Coach does not offer. `none` is not a component and is never recorded as ignored.
- **No scores.** When Jev gave no answer, Learn sends `component_scores_unavailable` instead, with the reason: `jev_not_configured`, `jev_failed`, `jev_timeout` or `jev_no_component_answer`. The owner decided (2026-11-28) that such a lesson is plain board writing: it is offered no component, the same path as a sure `none` (unchanged by the owner's 2026-11-29 bar), and the trace records the reason. Sending both fields is `LESSON_COMPONENT_SCORES_INVALID`. Learn sends exactly one of the two when its gate asked Jev. A host that sends neither (a gate that did not ask, or a host without Jev) is no Jev answer too: since the four place-value cards were adopted (2026-11-29) a request offering every component is about 16 KB, past the budget, so the lesson is offered no component and the trace records `unavailable: "not_sent"` (`NO_SCORES_SENT`, Coach's own reason, which a host cannot send). An empty `component_scores` object scores no component, so that lesson is offered none too.

## Selection (`pickComponents`)

- **`none` first, and fairly sure or clearly ahead.** When `none` scores above every component in the map and at least `COMPONENT_NONE_CERTAIN` (0.8), the lesson is offered no component (`none_first` and `none_certain` in the trace). The owner decided this on 2026-11-29 from the photo probe (`handoff-math-expressiveness/runs/cross/jev-components/PROBE-2026-11-28.md`, photos): on IM-03, a photo of a system of two linear equations, `none` won narrowly (0.54 against `function_plot` 0.41), and a graph of the two lines would help. Since Coach 0.39.0 (owner, 2026-12-08), the lesson is offered no component too when `none` scores above every component and the best line this Coach offers scores less than `COMPONENT_NONE_MARGIN` (0.5) times `none` (`none_clear` in the trace); exactly half is offered. The best offered line is the highest of the offered catalog, legacy or route B, after the route B floor: a line Coach holds or does not offer (with the kill switch, every route B line), or a route B line below the floor, does not count; `none_first`, and so the certain rule, still compare with every scored line. Each line added to Jev's question takes some of `none`'s score: on the primes question JC-090 it went 0.88-0.90 with 30 lines, 0.81-0.85 with 34 and 0.72-0.75 with 38, and it was offered three legacy lines at 0.01-0.06. A first step lowered the bar to 0.70 and was reverted: it was fitted to one question, the re-check gave JC-090 `none` 0.69 with `share` 0.13-0.14, and Jev's run-to-run spread reaches 0.07. The margin is board only in every run of JC-090 (top component / `none` 0.06-0.20) and keeps IM-03's offer (0.76). Otherwise, `none` first included, the components are offered by the rule below. A tie with the top component offers the components.
- **Otherwise the top `COMPONENT_PICK_MAX` (3) above 0.** Among the scored recipes Coach offers with a score above 0, it picks the three with the highest scores, however small, so rank decides among them. A tie goes to the recipe earlier in the catalog. A recipe the map does not score, or scores 0, is never picked: a paid run (main d1e16fd, 2026-11-28) found picks padded to three with zero-score components in catalog order (PT-01 was offered `function_plot` and `unit_circle_projection`). On the probe's 256 answers the rule keeps every needed component (256/256) and picks 1.64 components on average. When no component scores above 0, the lesson is offered none, whether or not `none` is first.
- **Request order.** The requests list the picked recipes in catalog order, not score order, so the same set always gives the same request.
- **No component.** The outline has no `course_visuals` at all, never a list with an empty choice, and the lesson teaches with formulas and notes. Lowering reads the absent list as empty. The outline rules say that no picture is offered and ask for a formula or note to keep, in place of the rules on choosing pictures.
- **Nothing to keep in section 1.** The first playable part and the close need a board item to point at, and OLL's close needs a focus. Both are the program's to give, never the model's to write. So an outline whose section 1 declares no picture, formula or note gets an empty note slot there, which the section writes, as `keepSectionItem` does after a withdrawal. In the first request the slot takes the kind of the last formula or note the first section wrote, so the section as written fills it. A close with nothing else to point at focuses it. A schema requirement could not do this: Gemini drops `minItems`, so an empty `reusable_items` list stays valid. The one residual is a first section that writes nothing on the board: it is asked once more with the note it must write, a fault the model can fix. This applies without scores too; such outlines failed on main (`LESSON_PLAN_CLOSE`, `LESSON_PLAN_PROGRESSIVE_FOCUS`).

## What is scoped

The picked set drives every request of the lesson:

- the first request, in all its variants (bootstrap, admission, camera, selection)
- the fallback outline
- section 1 written separately
- later sections, their repairs, and practice

In each request:

- **Schema.** The outline's feature enum and the first section's recipe parameters cover only the picked recipes. So do the card collections and the card and 3D practice fields.
- **Prompt.** The `visual_recipes` catalog lists only the picked recipes. Each recipe's guidance is the text it has beside the picked set (`model_guidance_with`), in both the first request and later sections' `visuals_for_section`. The rule that names a card's own practice field (`cardPracticeRule`) names only picked cards.
- **Feature matching.** A visual's features are matched among the picked recipes only (`matchLessonPlanCapability`). A reply asking for an unpicked recipe's features is refused like any unsupported feature, and the outline is asked again. Later sections draw only the outline's visuals, so nothing reintroduces an unpicked recipe.

Without the field, every request is byte-identical to before under all 64 trial combinations. Picking every offered recipe, in any order, also sends the same requests as no field.

**Known gap.** The plugins' system-prompt rules are written per plugin and per prompt slot, not per recipe (for example the math plugin's `section.formulas` on `function_plot`), so they are still sent whole. They change no schema, and splitting them would rewrite pinned prompt text.

## Trace

The `lesson-plan-generation` `started` event carries `component_scope`. It is written before any model call, so a refused schema still leaves its size:

- `scores`: the scores as received
- `picked`: `[{ component, score }]`, highest first
- `ignored_not_offered`: the IDs Coach does not offer (never `none`)
- `none_first`: whether `none` scored highest
- `none_certain`: whether `none` scored highest and at least `COMPONENT_NONE_CERTAIN` (0.8), so no component was offered
- `none_clear`: whether `none` scored highest and the best offered line (either family, after the route B floor) less than `COMPONENT_NONE_MARGIN` (0.5) times it, so no component was offered (since Coach 0.39.0)
- `unavailable`: the reason, when the host sent `component_scores_unavailable` (then there are no `scores`)
- `first_request_inlined_schema_bytes`: the size of the first request's schema (`inlinedSchemaBytes`, the budget's measure), from the function the first call uses (`lessonPlanFirstRequestSchema`), left out when the request is answered without a call

## Sizes

First-request schema sizes with every `$ref` written out, one request part:

| Picked | Bootstrap | Admission | Camera |
|---|---|---|---|
| none | 4,665 | 4,906 | 5,236 |
| `number_line` | 5,758 | 5,999 | 6,329 |
| `place_value_chart` | 6,147 | 6,388 | 6,718 |
| the five number-line recipes | 6,013 | 6,254 | 6,584 |
| `function_plot` | 7,250 | 7,491 | 7,821 |
| `solid_3d` | 7,920 | 8,161 | 8,491 |
| chart, trade and times-ten cards (trials on) | 7,518 | 7,759 | 8,089 |
| the 3 largest, trials off | 9,695 | 9,936 | 10,266 |
| the 3 largest, all six trials on | 10,716 | 10,957 | 11,287 |
| every recipe, trials off (no field) | 12,640 | 12,881 | 13,211 |

A guard in `test/provider-schema-budget.test.mjs` turns on every trial recipe and measures each recipe alone on its largest first request. Then, for k = 1 to `COMPONENT_PICK_MAX`, it checks that the k largest keep every first request, and the fallback outline, within the budget as built, with no decimal opened.

The guard's contract: with the trials off and no scores, every request is within the budget (production today); with every trial on, any `COMPONENT_PICK_MAX` components are. Trials on with no scores are not guarded: evaluation sends Jev's scores, trials stay off by default until Learn sends scores, and the owner's fallback with no Jev answer is board writing with no components (2026-11-28, to be built).

## Evaluation

`scripts/eval-math-expressiveness.mjs --jev-profile <octos profile>` asks Jev before each case, as Learn's gate will:

- **Question.** The component probe's, exactly: one `choice` question named `component` over the lines in `eval/jev-component-lines.json` and `none`. No gate questions are sent.
- **Key and model.** The key is read from the profile's `OCTOS_LEARN_JEV_API_KEY` inside the process and never printed or written. The model is `OCTOS_LEARN_JEV_PARAMS`'s, else `jev-latest`.
- **Scores.** The answer's probabilities are the case's `component_scores`. A case Jev fails for (an HTTP error, a timeout after 10 s, an answer without probabilities) runs without scores, and its row says so.
- **Record.** Each row's `jev` holds the scores, Jev's choice, its latency, the run's Jev calls so far, and what Coach picked (`coach`, from its trace). The report holds `jev_model` and `jev_calls`.
- **Cap.** `--max-jev-calls` (default 100) stops the run before a Jev call past it. A run directory is one arm: it cannot be resumed with Jev switched on or off.
