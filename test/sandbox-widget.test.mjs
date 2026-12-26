import assert from "node:assert/strict";
import test from "node:test";
import Ajv from "ajv";
import {
  deriveExecutionRequirements, normalizeAuthoringLesson, reduceCanonicalEvents,
  validateAuthoringLesson, validateAuthoringSchema,
} from "octos-lesson-language";
import { checkSandboxWidget } from "octos-lesson-language/core/sandbox-widget-check";
import { HeadlessLessonPlayer } from "octos-lesson-language/player";
import {
  buildLessonPlanAdmissionBootstrapJsonSchema, compileAndValidateLessonPlan, generateLessonPlanWithModel,
  inlinedSchemaBytes, lessonPlanFirstRequestSchema, PROVIDER_SCHEMA_BUDGET_BYTES,
} from "../lesson-plan.js";

const host = { lessonId: "explore", boardId: "board", baseRevision: 0, regionIntent: "new_topic" };
const page = (body, script) => `<style>svg{display:block;width:100%;height:70%}</style>
${body}
<script>
${script}
window.addEventListener("message", e => {
  const d = e.data;
  if (d.type === "oll:state" && d.v === 1) draw(d.state, d.progress);
});
parent.postMessage({type:"oll:ready",v:1},"*");
</script>`;

const area = {
  title: "Rearranging a parallelogram", state: "cut",
  states: [
    { name: "cut", shows: "Cut a triangle from the left side of the parallelogram." },
    { name: "slide", shows: "Slide it right to form a rectangle with the same base and height." },
  ],
  html: page(`<svg viewBox="0 0 160 90">
    <polygon points="40,10 140,10 110,80 40,80" fill="teal"/>
    <polygon id="piece" points="10,80 40,10 40,80" fill="orange"/>
  </svg><label>Slide triangle <input id="shift" type="range" min="0" max="100"></label>`,
  `const shift = document.getElementById("shift");
  function draw(state, progress) {
    const x = state === "slide" ? 100 * progress : 0;
    shift.value = String(x);
    document.getElementById("piece").setAttribute("transform","translate(" + x + " 0)");
  }
  shift.addEventListener("input", () => draw("slide", Number(shift.value) / 100));`),
};
const motion = {
  title: "A ball in flight", state: "start",
  states: [
    { name: "start", shows: "The ball begins at ground level." },
    { name: "flight", shows: "The ball rises, slows vertically and falls while moving steadily across." },
  ],
  html: page(`<svg viewBox="0 0 220 120">
    <path d="M10 105 Q110 -75 210 105" stroke="gray" fill="none"/>
    <circle id="ball" cx="10" cy="105" r="6" fill="blue"/>
  </svg><button id="peak">Show highest point</button>`,
  `const ball = document.getElementById("ball");
  function draw(state, progress) {
    const t = state === "flight" ? progress : 0;
    ball.setAttribute("cx", String(10 + 200 * t));
    ball.setAttribute("cy", String(105 - 360 * t * (1 - t)));
  }
  document.getElementById("peak").addEventListener("click", () => draw("flight", 0.5));`),
};

const input = { turn_id: "demo", learner_request: "Show how the pieces move.", offered_recipes: [], sandbox_widgets_enabled: true };
const outline = {
  title: area.title, goals: [area.states[1].shows],
  approaches: [{ key_step: "Slide the triangle.", needs_formula: false, uses_picture: true }],
  lead: 1, insight: "The area stays the same.", practice_requested: false,
  request_coverage: [{ treatment: "teach", sections: [1] }], sections: [{ purpose: area.title }],
  close: { summary: "Rearranging preserves area.", result_kind: "none", result: "" },
};
function section(content) {
  return { moments: [
    { narration: content.states[0].shows, delivery: "neutral", sandbox_widget: { content, timing: "before_speech" } },
    { narration: content.states[1].shows, delivery: "careful", widget_state: { state: content.states[1].name, timing: "during_speech", duration_intent: "extended" } },
  ] };
}

function plan(content = structuredClone(area)) {
  return {
    version: "0.1", title: content.title, goals: [content.title],
    sections: [{
      purpose: content.title, reusable_items: [{ kind: "board_item", board_kind: "note" }],
      moments: [
        { narration: "Observe the starting position.", actions: [
          { action: "create", kind: "sandbox_widget", placement: { relation: "new_region" }, role: "main_visual", content, timing: "before_speech" },
        ] },
        { narration: "Watch the motion.", actions: [
          { action: "widget_state", state: content.states[1].name, timing: "after_speech" },
          { action: "create", kind: "note", role: "explanation", placement: { relation: "new_region" },
            content: { title: content.title, items: [content.states[1].shows] }, reusable_item: 1 },
        ] },
      ],
    }],
    close: { summary: content.title, focus: [{ source: "reusable", section: 1, item: 1 }] },
  };
}

function verifyLesson(lesson, content) {
  assert.ok(validateAuthoringSchema(lesson).valid);
  validateAuthoringLesson(lesson);
  const events = normalizeAuthoringLesson(lesson, host);
  const requirements = deriveExecutionRequirements(events);
  assert.ok(requirements.requiredCapabilities.includes("node:sandbox_widget"));
  assert.equal(requirements.minimumPlayerVersion, "0.33.0");
  const player = new HeadlessLessonPlayer(events);
  player.playAll();
  for (const board of [player.snapshot.board, reduceCanonicalEvents(events)]) {
    const widget = Object.values(board.nodes).find((node) => node.kind === "sandbox_widget");
    assert.equal(widget.content.html, content.html);
    assert.equal(widget.content.state, content.states[1].name);
    assert.equal(widget.content.progress, 1);
  }
  assert.equal(lesson.lesson.variables?.length ?? 0, 0);
  assert.equal(lesson.lesson.tasks?.length ?? 0, 0);
}

test("a widget-only area proof goes from the offered schema to timed OLL and headless playback", async () => {
  const reply = { outline, first_section: section({ ...area, progress: { mantissa: 25, scale: 2 } }) };
  const requests = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    requests.push(request);
    assert.equal(request.part, "bootstrap", JSON.parse(request.prompt).previous_validation_error);
    const validate = new Ajv({ strict: false }).compile(request.response_schema);
    assert.ok(validate(reply), JSON.stringify(validate.errors));
    return JSON.stringify(reply);
  }, input);
  assert.equal(requests.length, 1);
  assert.match(requests[0].system_prompt, /原生公式.*优先.*sandbox_widget/u);
  assert.match(requests[0].system_prompt, /oll:state.*oll:ready/u);
  const [first, second] = generated.lesson.steps[0].beats;
  const write = first.actions.find((a) => a.kind === "sandbox_widget");
  assert.equal(write.when, "before_speech");
  assert.deepEqual(write.content, { ...area, progress: 0.25 });
  assert.deepEqual(second.actions.find((a) => a.do === "set"), {
    do: "set", target: write.as + ".state", value: "slide", when: "during_speech", duration_intent: "extended",
  });
  verifyLesson(generated.lesson, area);
});

test("projectile motion accepts initial progress and an ungraded reflection", () => {
  const draft = plan({ ...motion, progress: 0.25 });
  draft.sections[0].student_activities = [{ kind: "reflection", prompt: "Where is the ball highest?",
    reference: { source: "local_board_item", moment: 1, item: 1 } }];
  const { lesson } = compileAndValidateLessonPlan(draft);
  assert.equal(lesson.steps[0].beats[0].actions[0].content.progress, 0.25);
  assert.equal(lesson.steps[0].beats[1].actions.find((a) => a.do === "set").when, "after_speech");
  assert.equal(lesson.lesson.reflections.length, 1);
  verifyLesson(lesson, motion);
});

test("page checks reject unsafe or unbounded source without running scripts", () => {
  const script = (code) => area.html.replace("<script>", "<script>" + code);
  for (const [html, error] of [
    ['<img src="https://example.invalid/image">' + area.html, /url|network|img/i],
    ["<iframe></iframe>" + area.html, /frame/],
    ["<style>svg{transition:all 1s}</style>" + area.html, /CSS.*transition/],
    [script("fetch('/data');"), /network|fetch/],
    [script("document.body.innerHTML='';"), /innerHTML/],
    [script("const broken = ;"), /script line .*ECMAScript/],
    [script("setInterval(draw, 20);"), /clock|setInterval/],
    [script("while(true){}"), /loop/],
    ["界".repeat(11000), /32768/],
    [script(" ".repeat(32769)), /32768/],
    [script("1;".repeat(6100)), /script|work/],
    ["<div></div>".repeat(513) + area.html, /work/],
    [script("function checkAnswer(x){return x===4;}"), /grading/],
  ]) {
    assert.throws(() => compileAndValidateLessonPlan(plan({ ...area, html })), (failure) => {
      assert.equal(failure.code, "LESSON_PLAN_SANDBOX_WIDGET", failure.message);
      assert.match(failure.path, /html$/);
      assert.match(failure.message, error);
      return true;
    });
  }
});

test("invalid state, bindings, phase order, revisions and grading are refused", () => {
  for (const [change, error] of [
    [(c) => c.states[1].name = "cut", /twice/],
    [(c) => c.states[1].name = "2bad", /name/],
    [(c) => c.states[0].shows = "x".repeat(81), /80/],
    [(c) => c.state = "missing", /current state/],
    [(c) => c.progress = 2, /0 to 1/],
    [(c) => c.bindings = [], /bindings/],
    [(c) => c.answer = "4", /answer/],
    [(_, s) => s.moments[1].actions[0].state = "missing", /no state/],
    [(_, s) => {
      s.moments[0].actions[0].timing = "after_speech";
      s.moments[0].actions.push({ action: "widget_state", state: "slide", timing: "before_speech" });
    }, /before it is written/],
    [(_, s) => s.moments[1].actions.unshift({ action: "revise", kind: "sandbox_widget",
      reference: { source: "local_board_item", moment: 1, item: 1 } }), /cannot be revised/],
    [(_, s) => s.student_activities = [{ kind: "numeric_answer", prompt: "Area?", answer: "4", check: "2+2",
      reference: { source: "local_board_item", moment: 1, item: 1 } }], /grading/],
  ]) {
    const draft = plan();
    const s = draft.sections[0];
    change(s.moments[0].actions[0].content, s);
    assert.throws(() => compileAndValidateLessonPlan(draft), error);
  }
});

test("a rejected page is repaired in its section before any prefix is published", async () => {
  const requests = [];
  const prefixes = [];
  const invalid = { ...area, html: area.html.replace("<script>", "<script>fetch('/data');") };
  assert.ok(checkSandboxWidget(invalid).some((problem) => problem.rule === "network"));
  const result = await generateLessonPlanWithModel(async (request) => {
    requests.push(request);
    if (request.part === "bootstrap") return JSON.stringify({ outline, first_section: section(invalid) });
    const repaired = section(area);
    repaired.reusable_board_creates = { item_1: { moment: 1, content: { title: area.title, items: [area.states[0].shows] } } };
    return JSON.stringify(repaired);
  }, input, { on_playable_prefix: ({ compiled }) => prefixes.push(compiled.lesson) });
  assert.deepEqual(requests.map((r) => r.part), ["bootstrap", "section"]);
  const repair = requests[1];
  const error = JSON.parse(JSON.parse(repair.prompt).previous_validation_error);
  assert.equal(error.code, "LESSON_PLAN_SANDBOX_WIDGET");
  assert.match(error.path, /content.html$/);
  assert.match(error.message, /network line \d+.*fetch/);
  assert.ok(!repair.prompt.includes(invalid.html));
  assert.match(repair.system_prompt, /sandbox_widget/);
  assert.ok(repair.response_schema.properties.moments.items.properties.widget_state);
  assert.ok(prefixes.every((lesson) => !JSON.stringify(lesson).includes("fetch(")));
  verifyLesson(result.lesson, area);
});

test("the host flag gates widgets independently of native offers, including admission and camera schemas", () => {
  for (const route of [{}, { input_modality: "text" }, { camera_input: true }, { selection_input: true }]) {
    for (const offered_recipes of [[], ["function_plot"], ["shared/bar_chart@1"]]) {
      const request = { ...input, ...route, offered_recipes };
      const schema = lessonPlanFirstRequestSchema(request);
      const off = lessonPlanFirstRequestSchema({ ...request, sandbox_widgets_enabled: undefined });
      assert.doesNotMatch(JSON.stringify(off), /sandbox_widget|widget_state/);
      const section = (schema.properties.course?.properties ?? schema.properties).first_section;
      const fields = section.properties.moments.items.properties;
      assert.deepEqual(fields.sandbox_widget.properties.content.required, ["title", "html", "states", "state"]);
      assert.deepEqual(fields.widget_state.required, ["state"]);
      assert.ok(inlinedSchemaBytes(schema) <= PROVIDER_SCHEMA_BUDGET_BYTES);
      assert.equal(Boolean(fields.visual_creates), offered_recipes.length > 0);
    }
  }
  const large = ["figure", "solid_3d", "function_plot"];
  const base = buildLessonPlanAdmissionBootstrapJsonSchema(3, large);
  const enabled = buildLessonPlanAdmissionBootstrapJsonSchema(3, large, true);
  assert.ok(inlinedSchemaBytes(enabled) <= PROVIDER_SCHEMA_BUDGET_BYTES);
  assert.deepEqual(enabled, base, "an already full request keeps the native schema");
});

test("without host support a model cannot add an unsolicited widget", async () => {
  const requests = [];
  const first_section = section(area);
  first_section.moments[0].note_creates = [{ content: { title: area.title, items: [area.states[0].shows] } }];
  await assert.rejects(generateLessonPlanWithModel(async (request) => {
    requests.push(request);
    return JSON.stringify(request.part === "bootstrap" ? { outline, first_section } : {
      moments: section(area).moments, reusable_board_creates: { item_1: { moment: 1, ...first_section.moments[0].note_creates[0] } },
    });
  }, { ...input, sandbox_widgets_enabled: false }, { max_attempts_per_part: 1 }), /sandbox_widget.*unknown field/);
  for (const request of requests) assert.doesNotMatch(request.system_prompt, /sandbox_widget/);
});

test("later sections get their own widget and never receive an earlier page's source", async () => {
  const requests = [];
  const course = {
    ...outline, title: "Using motion to explain change",
    request_coverage: [{ treatment: "teach", sections: [1, 2] }],
    sections: [{ purpose: area.title }, { purpose: motion.title }],
  };
  const result = await generateLessonPlanWithModel(async (request) => {
    requests.push(request);
    if (request.part === "bootstrap") return JSON.stringify({ outline: course, first_section: section(area) });
    return JSON.stringify(section(motion));
  }, input);
  assert.deepEqual(requests.map((request) => request.part), ["bootstrap", "section"]);
  assert.equal(requests[1].section, 2);
  assert.doesNotMatch(requests[1].prompt, /<script>|postMessage/);
  assert.match(requests[1].system_prompt, /sandbox_widget/);
  const events = normalizeAuthoringLesson(result.lesson, host);
  const nodes = Object.values(reduceCanonicalEvents(events).nodes).filter((node) => node.kind === "sandbox_widget");
  assert.deepEqual(nodes.map((node) => node.content.state), ["slide", "flight"]);
});
