import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { callStructuredModel, openAiStrictSchema, standardJsonSchema } from "../main";
import Ajv from "ajv";
import {
  deriveExecutionRequirements, normalizeAuthoringLesson, reduceCanonicalEvents,
  validateAuthoringLesson, validateAuthoringSchema,
} from "octos-lesson-language";
import { checkSandboxWidget } from "octos-lesson-language/core/sandbox-widget-check";
import { HeadlessLessonPlayer } from "octos-lesson-language/player";
import {
  assembleLessonPlan, buildLessonPlanAdmissionBootstrapJsonSchema, buildLessonPlanSectionDraftJsonSchema,
  compileAndValidateLessonPlan, generateLessonPlanWithModel, inlinedSchemaBytes, lessonPlanFirstRequestSchema,
  PROVIDER_SCHEMA_BUDGET_BYTES, VERTEX_SCHEMA_BUDGET_BYTES, validateLessonPlan,
} from "../lesson-plan.js";

const enabled = { sandbox_widgets_enabled: true };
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

function assertWidgetTeachingGuidance(prompt) {
  assert.match(prompt, /先猜一猜.*初始状态和当前状态.*隐藏.*答案.*读数.*问完再用 widget_state.*after_speech.*下一拍.*during_speech.*严禁.*before_speech/u);
  assert.match(prompt, /按年级.*小学.*未学的 k、A、B.*集合术语.*七年级.*f\(x\).*d\(x,a\).*∈.*min.*亲切.*别说.*每枚圆形徽章.*全等三角形副本.*面积锁死/u);
  assert.match(prompt, /别从动画直接跳到.*公式.*为什么能这样算.*为什么画这条辅助线.*失效.*不变量和极限.*形状越接近.*面积始终不变/u);
  assert.match(prompt, /旁白、板书和图示.*数字、颜色、规则条数和参数重置.*完全一致.*A 调回 1 再改 ω.*widget_state.*上一状态的终值.*不能跳回/u);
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
  assertWidgetTeachingGuidance(requests[0].system_prompt);
  assert.match(requests[0].system_prompt, /原生公式.*优先.*sandbox_widget/u);
  assert.match(requests[0].system_prompt, /oll:state.*draw\(d\.state,d\.progress\).*oll:ready/u);
  assert.match(requests[0].system_prompt, /必须.*draw\(state,progress\).*progress（0→1，默认1.*平滑插值/u);
  assert.match(requests[0].system_prompt, /widget_state\.duration_intent.*normal（3\.2秒）.*extended（5\.4秒）.*brief/u);
  assert.match(requests[0].system_prompt, /底栏.*parent\.postMessage\(\{type:'oll:play',v:1\},'\*'\).*重播 0→1/u);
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
  const { lesson } = compileAndValidateLessonPlan(draft, enabled);
  assert.equal(lesson.steps[0].beats[0].actions[0].content.progress, 0.25);
  assert.equal(lesson.steps[0].beats[1].actions.find((a) => a.do === "set").when, "after_speech");
  assert.equal(lesson.lesson.reflections.length, 1);
  verifyLesson(lesson, motion);
});

test("the opt-in prompt examples form a checker-compatible interactive fragment", async () => {
  let prompt;
  await generateLessonPlanWithModel(async request => {
    prompt = request.system_prompt;
    return JSON.stringify({ outline, first_section: section(area) });
  }, input);
  for (const hint of ["这个互动图示", "310px", "min-height:0", "≤40px", "禁 CSS animation/transition", "box-shadow", "drop-shadow",
    "扁平几何", "计数器", "均衡留白", "相邻标签", "Number(fmt(a))", "读数相同就吸附到等值",
    "宽、高各≤2048px", "字面量键", "obj[key]", ".map()", "setAttribute", "createElementNS", "toFixed(2)", "for (let i = 0;", "for...in", "setPointerCapture", ".apply()"]) {
    assert.ok(prompt.includes(hint), hint);
  }
  assert.match(prompt, /content\.html 只能写 HTML 片段.*绝不能写 <!DOCTYPE>、<html>、<head> 或 <body>/u);
  assert.match(prompt, /JS 严禁访问 \.style 或 \.classList/u);
  assert.doesNotMatch(prompt, /禁动画、过渡|(?:style|classList)\s*\.|\.setPointerCapture\s*\(/u);

  // Check the drawing examples and player handshake supplied to the model.
  const lines = prompt.split("\n");
  const example = prefix => {
    const line = lines.find(line => line.startsWith(prefix));
    assert.ok(line, prefix);
    return line;
  };
  const css = prompt.match(/html,body\{[^}]+\}svg\{[^}]+\}/u)[0];
  const listener = prompt.match(/addEventListener\('message'.*?\}\)/u)[0];
  const ready = prompt.match(/parent\.postMessage\(\{type:'oll:ready'.*?\)/u)[0];
  const progress = prompt.match(/const p=progress\?\?1/u)[0];
  const html = `<style>${css}</style>
    <svg id="scene" viewBox="0 0 100 80">
      <text id="tick0" y="70"/><text id="tick1" x="45" y="70"/><text id="tick2" x="75" y="70"/>
      <circle id="point" cy="40" r="3"/><text id="label" y="25"/>
    </svg>
    <div><label>Slide <input id="shift" type="range" min="0" max="100"/></label>
      <span id="value"></span><span id="hint">Moving</span></div>
    <script>
    const svg = document.getElementById('scene');
    const point = document.getElementById('point');
    const label = document.getElementById('label');
    const hint = document.getElementById('hint');
    const shift = document.getElementById('shift');
    ${example("function fmt(n)")}
    const ticks = [0, 50, 100];
    for (let i = 0; i < 3; i++) {
      document.getElementById('tick' + i).textContent = fmt(ticks[i]);
    }
    function move(t) {
      const x = Math.max(0, Math.min(100, t * 100));
      const show = x > 0;
      ${example("label.setAttribute('visibility'")}
      ${example("if(show) hint.removeAttribute('hidden')")}
      point.setAttribute('cx', x);
      label.setAttribute('x', Math.min(x, 75));
      for (const el of [label, document.getElementById('value')]) el.textContent = fmt(x);
      shift.value = String(x);
    }
    function draw(state, progress) { ${progress}; move(state === 'slide' ? p : 0); }
    shift.addEventListener('input', () => move(Number(shift.value) / 100));
    ${example("let drag=")}
    ${example("window.addEventListener('pointermove'")}
    ${example("const stop=")}
    ${listener};
    ${ready};
    </script>`;
  assert.deepEqual(checkSandboxWidget({ ...area, html }), []);
  compileAndValidateLessonPlan(plan({ ...area, html }), enabled);
});

test("Coach's bundled checker accepts an oll:play button and rejects an invalid replay duration", () => {
  const html = page('<button id="play">Replay</button><output id="position"></output>', `
    function draw(state, progress) {
      document.getElementById("position").textContent = state === "slide" ? String(progress) : "0";
    }
    document.getElementById("play").addEventListener("click", () => {
      parent.postMessage({type:'oll:play',v:1,duration:'normal'},'*');
    });`);
  const content = { ...area, html };
  assert.deepEqual(checkSandboxWidget(content), []);
  verifyLesson(compileAndValidateLessonPlan(plan(content), enabled).lesson, content);
  assert.throws(() => compileAndValidateLessonPlan(plan({ ...area, html: html.replace("'normal'", "'loop'") }), enabled),
    /message line .*oll:play/);
});

test("the player supplies the document shell and blocks script access to CSS", () => {
  const wrapped = `<!DOCTYPE html><html><head></head><body>${area.html}</body></html>`;
  const issues = checkSandboxWidget({ ...area, html: wrapped });
  for (const tag of ["html", "head", "body"]) {
    assert.ok(issues.some(issue => issue.rule === "markup" && issue.message === "The player supplies " + tag), tag);
  }
  for (const [property, code] of [
    ["style", "shift.style.display = 'none';"],
    ["classList", "shift.classList.toggle('hidden');"],
  ]) {
    const html = area.html.replace("<script>", "<script>" + code);
    const issues = checkSandboxWidget({ ...area, html });
    assert.ok(issues.some(issue => issue.rule === "script" && issue.message === "Restricted property " + property), property);
  }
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
    [script("shift.setPointerCapture(1);"), /setPointerCapture/],
    [script("shift.removeAttribute('onclick');"), /attribute/],
    ["界".repeat(11000), /32768/],
    [script(" ".repeat(32769)), /32768/],
    [script("1;".repeat(6100)), /script|work/],
    ["<div></div>".repeat(513) + area.html, /work/],
    [script("function checkAnswer(x){return x===4;}"), /grading/],
  ]) {
    assert.throws(() => compileAndValidateLessonPlan(plan({ ...area, html }), enabled), (failure) => {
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
    [(_, s) => {
      delete s.moments[0].actions[0].timing;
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
    assert.throws(() => compileAndValidateLessonPlan(draft, enabled), error);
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
    return JSON.stringify(repairSection(area));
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
      assert.ok(inlinedSchemaBytes(schema) <= VERTEX_SCHEMA_BUDGET_BYTES);
      assert.equal(Boolean(fields.visual_creates), offered_recipes.length > 0);
    }
  }
  const large = ["figure", "solid_3d", "function_plot"];
  const base = buildLessonPlanAdmissionBootstrapJsonSchema(3, large);
  const enabled = buildLessonPlanAdmissionBootstrapJsonSchema(3, large, true);
  assert.ok(inlinedSchemaBytes(base) > VERTEX_SCHEMA_BUDGET_BYTES && inlinedSchemaBytes(base) <= PROVIDER_SCHEMA_BUDGET_BYTES);
  assert.ok(inlinedSchemaBytes(enabled) <= VERTEX_SCHEMA_BUDGET_BYTES);
  assert.doesNotMatch(JSON.stringify(enabled), /sandbox_widget|widget_state/);
  assert.deepEqual(enabled.properties.course.properties.outline, base.properties.course.properties.outline);
  assert.ok(enabled.properties.course.properties.first_section.properties.moments.items.properties.visual_creates);
});

test("oversized widget schemas still accept plot formulas in strict mode", () => {
  const reusable_items = Array.from({ length: 29 }, () => ({ kind: "board_item", board_kind: "note" }));
  reusable_items.push({ kind: "board_item", board_kind: "visual", capability: "function_plot" });
  const course = { sections: [{ allowed_capabilities: [] }, { allowed_capabilities: ["function_plot"], reusable_items }],
    course_visuals: [{ capability: "function_plot", create_section: 2, use_sections: [2], relation: "primary", reusable_item: 30 }] };
  assert.ok(inlinedSchemaBytes(buildLessonPlanSectionDraftJsonSchema(course, 2)) > VERTEX_SCHEMA_BUDGET_BYTES);
  const schema = buildLessonPlanSectionDraftJsonSchema(course, 2, undefined, undefined, undefined, true);
  assert.ok(inlinedSchemaBytes(schema) <= VERTEX_SCHEMA_BUDGET_BYTES);
  const strict = openAiStrictSchema(standardJsonSchema(schema));
  const content = strict.properties.course_visual_creates.properties.visual_1.properties.content;
  assert.ok(content.required.includes("parameters"));
  const parameters = content.properties.parameters;
  assert.equal(parameters.additionalProperties, false);
  assert.ok(parameters.required.includes("formulas"));
  const validate = new Ajv().compile({ ...parameters, $defs: strict.$defs });
  assert.ok(validate({ formulas: ["2*x"] }), JSON.stringify(validate.errors));
  assert.equal(validate({}), false);
});

test("the first section cannot inherit a widget when creation is unavailable", () => {
  const course = { sections: [{ allowed_capabilities: [] }] };
  const schema = buildLessonPlanSectionDraftJsonSchema(course, 1, undefined, undefined, undefined, false, true);
  assert.deepEqual(schema, buildLessonPlanSectionDraftJsonSchema(course, 1));
  assert.doesNotMatch(JSON.stringify(schema), /sandbox_widget|widget_state/);
});

function repairSection(content) {
  const draft = section(content);
  draft.reusable_board_creates = { item_1: { moment: 1, content: { title: area.title, items: [area.states[0].shows] } } };
  return draft;
}

test("direct validation and compilation require explicit host opt-in for both widget actions", () => {
  for (const validate of [validateLessonPlan, compileAndValidateLessonPlan]) {
    for (const options of [undefined, { sandbox_widgets_enabled: false }, { sandbox_widgets_enabled: 1 }]) {
      const draft = plan();
      assert.throws(() => validate(draft, options), /host opt-in/);
      draft.sections[0].moments.shift();
      assert.throws(() => validate(draft, options), /host opt-in/);
      assert.throws(() => validate(draft, enabled), /before widget_state/);
    }
    assert.doesNotThrow(() => validate(plan(), enabled));
  }
});

test("disabled widget attempts never leak field names to retries or reach a playable prefix", async () => {
  const base = { ...input };
  delete base.sandbox_widgets_enabled;
  let omitted;
  for (const flags of [{}, { sandbox_widgets_enabled: false }]) {
    const requests = [], prefixes = [];
    const generated = await generateLessonPlanWithModel(async (request) => {
      requests.push(request);
      if (request.part === "bootstrap") return JSON.stringify({ outline, first_section: section(area) });
      const retry = repairSection(area);
      delete retry.moments[0].sandbox_widget;
      if (requests.length > 2) delete retry.moments[1].widget_state;
      return JSON.stringify(retry);
    }, { ...base, ...flags }, {
      compile: enabled, on_playable_prefix: ({ compiled }) => prefixes.push(compiled.lesson),
    });
    const wire = JSON.stringify(requests.map(({ system_prompt, prompt, response_schema }) => [system_prompt, prompt, response_schema]));
    assert.doesNotMatch(wire, /active_widget|图旁每节|oll:state|oll:play|平滑插值|CSS animation\/transition/);
    assert.doesNotMatch(wire, /先猜一猜|每枚圆形徽章|不变量和极限|上一状态的终值/u);
    omitted ??= wire;
    assert.equal(wire, omitted, "zero added bytes with explicit false or omitted");
    assert.deepEqual(requests.map((r) => r.part), ["bootstrap", "section", "section"]);
    for (const [index, request] of requests.entries()) {
      for (const text of [request.system_prompt, request.prompt, JSON.stringify(request.response_schema)]) {
        assert.doesNotMatch(text, /sandbox_widget|widget_state/i);
      }
      if (index > 0) {
        const error = JSON.parse(JSON.parse(request.prompt).previous_validation_error);
        assert.equal(error.path, `$lessonPlanModelSection.moments[${index - 1}]`);
        assert.match(error.message, /Unsupported field/);
      }
    }
    assert.equal(prefixes.length, 1);
    assert.doesNotMatch(JSON.stringify([prefixes, generated.lesson]), /sandbox_widget|widget_state/);
  }
});

test("widgets disabled or omitted for schema size never reach a targeted visual parameters repair", async () => {
  const course = { ...outline, course_visuals: [{ required_features: ["cartesian_function_curve"],
    use_sections: [1], first_drawn_section: 1, relation: "primary" }] };
  const parameters = { title: "Line", sandbox_widget: { content: { html: "unsolicited-page" } },
    labels: [{ text: "Origin", widget_state: { state: "unsolicited-state" } }] };
  const first_section = { moments: [{ narration: "Observe the line.", delivery: "neutral",
    visual_creates: [{ course_visual: 1, content: { parameters } }] }] };
  for (const [sandbox_widgets_enabled, offered_recipes] of [
    [false, ["function_plot"]],
    [undefined, ["function_plot"]],
    [true, ["figure", "solid_3d", "function_plot"]],
  ]) {
    const requests = [];
    await generateLessonPlanWithModel(async (request) => {
      requests.push(request);
      if (request.part === "bootstrap") return JSON.stringify({ outline: course, first_section });
      return JSON.stringify({ parameters: { formulas: ["x"] } });
    }, { ...input, offered_recipes, sandbox_widgets_enabled });
    assert.deepEqual(requests.map((r) => r.part), ["bootstrap", "visual_parameters"]);
    assert.doesNotMatch(JSON.stringify(requests[0].response_schema), /sandbox_widget|widget_state/);
    assert.doesNotMatch(requests[1].prompt, /sandbox_widget|widget_state|unsolicited-/);
    assert.deepEqual(JSON.parse(requests[1].prompt).visual.written.parameters, {
      title: "Line", labels: [{ text: "Origin" }],
    });
  }
});

test("a later proof compiles to an OLL state change on the earlier widget", () => {
  const draft = plan();
  const first = draft.sections[0];
  draft.sections.push({ ...first, purpose: "Prove the area formula", moments: first.moments.splice(1) });
  first.reusable_items = [];
  draft.close.focus[0].section = 2;
  validateLessonPlan(draft, enabled);
  const { lesson } = compileAndValidateLessonPlan(draft, enabled);
  verifyLesson(lesson, area);
  const events = normalizeAuthoringLesson(lesson, host);
  const actions = events.filter(event => event.step).map(event =>
    event.step.beats.flatMap(beat => Object.values(beat.stage).flat()));
  assert.equal(actions[1].find(action => action.op === "lesson.parameter.set").target.node_id,
    actions[0].find(action => action.node?.kind === "sandbox_widget").node.id);
  draft.sections[1].moments[0].actions[0].state = "missing";
  assert.throws(() => validateLessonPlan(draft, enabled), /no state/);
});

for (const noteFirst of [false, true]) test(noteFirst
  ? "a note, comparison plot and widget state on successive beats keep the inherited stage"
  : "a right_of comparison plot joins the widget's row and a third section still controls that widget", async () => {
  const plot = { required_features: ["cartesian_function_curve"] };
  const course = { ...outline, request_coverage: [{ treatment: "teach", sections: [1, 2, 3] }],
    sections: [area.title, "Compare two lines", "Return to the triangle"].map(purpose => ({ purpose })),
    course_visuals: [
      { ...plot, relation: "primary", use_sections: [1, 2] },
      { ...plot, relation: "comparison", related_visual: 1, use_sections: [2] },
    ] };
  const first_section = section(area);
  first_section.moments[0].visual_creates = [{ course_visual: 1, content: { parameters: { formulas: ["x"] } } }];
  const result = await generateLessonPlanWithModel(async request => {
    if (request.part === "bootstrap") return JSON.stringify({ outline: course, first_section });
    const context = JSON.parse(request.prompt);
    assert.equal(request.attempt, 1, context.previous_validation_error);
    assert.equal(context.active_widget?.state, noteFirst && request.section === 3 ? "cut" : "slide");
    if (request.section === 2) return JSON.stringify({
      moments: [
        ...(noteFirst ? [{ narration: "Look at the slopes.", delivery: "neutral",
          note_creates: [{ content: { title: "Slopes", items: ["Compare the two lines."] } }] }] : []),
        { narration: "Compare the slopes.", delivery: "neutral" },
        ...(noteFirst ? [{ narration: "Reset the triangle.", delivery: "neutral", widget_state: { state: "cut" } }] : []),
      ],
      course_visual_creates: { visual_2: { moment: noteFirst ? 2 : 1, content: { parameters: { formulas: ["2*x"] } } } },
    });
    return JSON.stringify({ moments: [{ narration: "Return to the cut.", delivery: "neutral", widget_state: { state: "cut" } }] });
  }, { ...input, offered_recipes: ["function_plot"] });
  assert.equal(result.model_calls, 3);
  const beat = noteFirst ? 1 : 0;
  if (noteFirst) assert.ok(result.drafts[1].moments[0].actions.some(a => a.kind === "note"));
  const comparison = result.drafts[1].moments[beat].actions.find(a => a.kind === "visual");
  assert.equal(comparison.role, "comparison_visual");
  assert.equal(comparison.placement.relation, "right_of");
  assert.equal(comparison.placement.reference.section, 1);
  const actions = result.lesson.steps.map(step => step.beats.flatMap(beat => beat.actions));
  const widget = actions[0].find(a => a.kind === "sandbox_widget");
  if (noteFirst) assert.ok(result.lesson.steps[1].beats[2].actions.some(a =>
    a.do === "set" && a.target === widget.as + ".state" && a.value === "cut"));
  assert.ok(actions[2].some(a => a.do === "set" && a.target === widget.as + ".state" && a.value === "cut"));
  const standalone = assembleLessonPlan(result.outline, result.drafts, enabled);
  standalone.sections[1].moments[beat].actions.find(a => a.kind === "visual").placement = { relation: "new_region" };
  assert.throws(() => validateLessonPlan(standalone, enabled), /before widget_state/);
});

test("a comparison with section one's plot leaves the intervening widget's stage", async () => {
  const plot = { required_features: ["cartesian_function_curve"] };
  const course = { ...outline, request_coverage: [{ treatment: "teach", sections: [1, 2, 3] }],
    sections: ["Draw a line", area.title, "Compare the lines"].map(purpose => ({ purpose })),
    course_visuals: [
      { ...plot, relation: "primary", use_sections: [1, 3] },
      { ...plot, relation: "comparison", related_visual: 1, use_sections: [3] },
    ] };
  const first_section = { moments: [{ narration: "Draw the first line.", delivery: "neutral",
    visual_creates: [{ course_visual: 1, content: { parameters: { formulas: ["x"] } } }] }] };
  const result = await generateLessonPlanWithModel(async request => {
    if (request.part === "bootstrap") return JSON.stringify({ outline: course, first_section });
    const context = JSON.parse(request.prompt);
    assert.equal(request.attempt, 1, context.previous_validation_error);
    if (request.section === 2) return JSON.stringify(section(area));
    assert.equal(request.section, 3);
    assert.equal(context.active_widget, undefined);
    return JSON.stringify({
      moments: [{ narration: "Compare the slopes.", delivery: "neutral",
        note_creates: [{ content: { title: "Slopes", items: ["Watch the rise."] } }] },
        { narration: "Draw the steeper line.", delivery: "neutral" }],
      course_visual_creates: { visual_2: { moment: 2, content: { parameters: { formulas: ["2*x"] } } } },
    });
  }, { ...input, offered_recipes: ["function_plot"] });
  assert.equal(result.model_calls, 3);
  const comparison = result.drafts[2].moments[1].actions.find(a => a.kind === "visual");
  assert.deepEqual(comparison.placement, { relation: "right_of",
    reference: { source: "reusable", section: 1, item: result.outline.course_visuals[0].reusable_item } });
  const draft = assembleLessonPlan(result.outline, result.drafts, enabled);
  draft.sections[2].moments[0].actions.push({ action: "widget_state", state: "cut" });
  assert.throws(() => validateLessonPlan(draft, enabled), /before widget_state/);
});

test("the unit circle and its projection start a new row even when placed beside a widget", () => {
  const draft = plan();
  draft.sections.push({ purpose: "Show the projection", moments: [
    { narration: "Observe the circle.", actions: [{ action: "create", kind: "visual", role: "supporting_visual",
      content: { capability: "unit_circle_projection", parameters: { projection: "sin" } },
      placement: { relation: "right_of", reference: { source: "reusable", section: 1, item: 1 } } }] },
  ] });
  const { lesson } = compileAndValidateLessonPlan(draft, enabled);
  assert.deepEqual(lesson.steps[1].beats[0].actions.filter(a => a.do === "write").map(a => a.kind), ["geometry", "plot"]);
  draft.sections[1].moments.push({ narration: "Reset.", actions: [{ action: "widget_state", state: "cut" }] });
  assert.throws(() => validateLessonPlan(draft, enabled), /before widget_state/);
});

test("a supporting image joins the widget row beside a note, but a comparison needs a visual anchor", () => {
  const draft = plan();
  const image = { action: "create", kind: "image", role: "supporting_visual", content: { resource: 1, alt: "Area diagram" },
    placement: { relation: "right_of", reference: { source: "reusable", section: 1, item: 1 } } };
  draft.sections.push(
    { purpose: "Show the diagram", moments: [{ narration: "See the pieces.", actions: [image] }] },
    { purpose: "Return to the cut", moments: [{ narration: "Start again.", actions: [{ action: "widget_state", state: "cut" }] }] },
  );
  const options = { ...enabled, image_resources: [{ asset_id: "area-diagram" }] };
  const { lesson } = compileAndValidateLessonPlan(draft, options);
  assert.equal(lesson.steps[2].beats[0].actions.find(a => a.do === "set").target, lesson.steps[0].beats[0].actions[0].as + ".state");
  image.role = "comparison_visual";
  assert.throws(() => validateLessonPlan(draft, options), /before widget_state/);
});

test("a comparison anchored to a reusable group stays on the widget stage only with a visual member", () => {
  const draft = plan();
  const first = draft.sections[0];
  first.reusable_items.push({ kind: "group" });
  const group = { action: "group", role: "comparison", label: "Area proof", reusable_item: 2,
    members: [{ source: "local_board_item", moment: 1, item: 1 }, { source: "local_board_item", moment: 2, item: 1 }] };
  first.moments[1].actions.push(group);
  draft.sections.push({ purpose: "Compare the diagrams", moments: [
    { narration: "Compare the shapes.", actions: [{ action: "create", kind: "image", role: "comparison_visual",
      content: { resource: 1, alt: "Area diagram" },
      placement: { relation: "right_of", reference: { source: "reusable", section: 1, item: 2 } } }] },
    { narration: "Start again.", actions: [{ action: "widget_state", state: "cut" }] },
  ] });
  const options = { ...enabled, image_resources: [{ asset_id: "area-diagram" }] };
  const { lesson } = compileAndValidateLessonPlan(draft, options);
  assert.equal(lesson.steps[1].beats[1].actions.find(a => a.do === "set").target, lesson.steps[0].beats[0].actions[0].as + ".state");
  group.members.shift();
  assert.throws(() => validateLessonPlan(draft, options), /before widget_state/);
});

test("focus and point inherit the widget with tags stripped and math inequalities intact", async () => {
  const course = { ...outline, request_coverage: [{ treatment: "teach", sections: [1, 2] }],
    sections: [{ purpose: area.title, reusable_items: [{ kind: "board_item", board_kind: "note" }] }, { purpose: "Review" }] };
  const first_section = section(area);
  first_section.moments[0].note_creates = [{ reusable_item: 1, content: { title: "Earlier note", items: ["Look closely."] } }];
  first_section.moments[0].sandbox_widget.content = {
    ...area, title: "<!DOCTYPE html><!--note--><b>bold</b>", states: [
      { name: "cut", shows: '<div class="x">0<x 且 y>1</div>' },
      { name: "slide", shows: "<?xml version='1.0'?><i>0<x and y>1, a < b && c > d</i>" },
    ],
  };
  const result = await generateLessonPlanWithModel(async request => {
    if (request.part === "bootstrap") return JSON.stringify({ outline: course, first_section });
    const context = JSON.parse(request.prompt);
    assert.equal(request.section, 2, context.previous_validation_error);
    assert.equal(request.attempt, 1, context.previous_validation_error);
    assert.deepEqual(context.active_widget, { title: "bold", state: "slide", states: [
      { name: "cut", shows: "0<x 且 y>1" }, { name: "slide", shows: "0<x and y>1, a < b && c > d" },
    ] });
    assert.doesNotMatch(request.prompt, /<\/?(?:b|i|div|script)\b|postMessage/);
    return JSON.stringify({ moments: [{ narration: "Look again.", delivery: "neutral", widget_state: { state: "cut" },
      focuses: [{ intent: "Watch the triangle" }], points: [{}] }] });
  }, input);
  const widget = result.lesson.steps[0].beats[0].actions.find(a => a.kind === "sandbox_widget");
  const actions = result.lesson.steps[1].beats[0].actions;
  assert.equal(actions.find(a => a.do === "set").target, widget.as + ".state");
  assert.deepEqual(actions.find(a => a.do === "focus").targets, [widget.as]);
  assert.equal(actions.find(a => a.do === "point").target, widget.as);
});

test("cross-section widget text distinguishes inequalities from HTML and SVG tags", async () => {
  const course = { ...outline, request_coverage: [{ treatment: "teach", sections: [1, 2] }],
    sections: [{ purpose: area.title }, { purpose: "Review" }] };
  const inequalities = [
    "0<x and y>1", "0<x 且 y>1", "0<a and b>1", "0<a 且 b>1", "1<a，b>2", "0<i<n", "0<i and j>1",
    "0<b and c>1", "0<p and q>1", "0<u and v>1", "0<q and r>1", "0<s and t>1", "0<g and h>1",
    "0<a hidden>1", "0<div and b>1",
    "a<s>b", "若 a<s>b，则 s 最大。", "a<b>c", "0<a>1", "0<g>1", "0<i>1", "0<p>1", "0<q>1", "0<u>1",
  ];
  for (const [shows, expected] of [
    ...inequalities.map(text => [text, text]),
    ["<div>0<a<1</div>", "0<a<1"],
    ["<div>0<s>1</div>", "0<s>1"],
    ["<s>strike</s>", "strike"],
    ["a<s>b <S>strike</s> c<s>d", "a<s>b strike c<s>d"],
    ["<p hidden>提示</p>", "提示"],
    ['<span title="0<a<1">范围</span>', "范围"],
    ["<span title='a>b'>范围</span>", "范围"],
    ["<output>Area</output>", "Area"],
    ["<caption>值域</caption>", "值域"],
    ['<a href="https://example.com" class="x">link</a>', "link"],
    ["<input disabled type=range checked />Value", "Value"],
    ["<linearGradient id='x'><stop offset=0/></linearGradient>Color", "Color"],
  ]) {
    const first_section = section(area);
    first_section.moments[0].sandbox_widget.content = { ...area, title: shows, states: [{ name: "cut", shows }, area.states[1]] };
    const result = await generateLessonPlanWithModel(async request => {
      if (request.part === "bootstrap") return JSON.stringify({ outline: course, first_section });
      const context = JSON.parse(request.prompt);
      assert.equal(context.active_widget.title, expected, shows);
      assert.equal(context.active_widget.states[0].shows, expected, shows);
      return JSON.stringify({ moments: [{ narration: "Review.", delivery: "neutral", widget_state: { state: "cut" } }] });
    }, input);
    assert.equal(result.model_calls, 2);
  }
});

test("a new widget reserves its section before its first moment", () => {
  const draft = plan();
  const later = plan(motion).sections[0];
  later.moments.unshift({ narration: "Too early.", actions: [{ action: "widget_state", state: "slide" }] });
  draft.sections.push(later);
  assert.throws(() => compileAndValidateLessonPlan(draft, enabled), /before widget_state/);
  later.moments.shift();
  later.moments[0].actions.push(structuredClone(later.moments[0].actions[0]));
  assert.throws(() => validateLessonPlan(draft, enabled), /at most one/);
});

test("continuations inherit only the active title and states, then transfer to the next diagram", async () => {
  const requests = [];
  const course = { ...outline, request_coverage: [{ treatment: "teach", sections: [1, 2, 3, 4] }],
    sections: [area.title, "Area proof", motion.title, "Return to the origin"].map(purpose => ({ purpose })) };
  const result = await generateLessonPlanWithModel(async request => {
    requests.push(request);
    if (request.part === "bootstrap") return JSON.stringify({ outline: course, first_section: section(area) });
    if (request.section === 3) return JSON.stringify(section(motion));
    const content = request.section === 2 ? area : motion;
    return JSON.stringify({ moments: [{ narration: content.states[0].shows, delivery: "neutral",
      widget_state: { state: content.state }, note_creates: [{ content: { title: content.title, items: [content.states[0].shows] } }] }] });
  }, input);
  assert.equal(requests.length, 4);
  assert.equal(JSON.parse(requests[0].prompt).active_widget, undefined);
  for (const [index, content, state] of [[1, area, "slide"], [2, area, "cut"], [3, motion, "flight"]]) {
    const { system_prompt, prompt } = requests[index];
    assert.deepEqual(JSON.parse(prompt).active_widget, { title: content.title, state, states: content.states });
    assert.doesNotMatch(prompt, /<script>|postMessage/);
    assertWidgetTeachingGuidance(system_prompt);
    assert.match(system_prompt, /widget_state.state.*1–3/u);
  }
  const actions = result.lesson.steps.map(step => step.beats.flatMap(beat => beat.actions));
  for (const s of [0, 2]) {
    const widget = actions[s].find(action => action.kind === "sandbox_widget");
    assert.equal(actions[s + 1].find(action => action.do === "set").target, widget.as + ".state");
  }
  const nodes = Object.values(reduceCanonicalEvents(normalizeAuthoringLesson(result.lesson, host)).nodes);
  assert.deepEqual(nodes.filter(node => node.kind === "sandbox_widget").map(node => node.content.state), ["cut", "start"]);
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
  assert.match(requests[1].system_prompt, /oll:play/);
  const events = normalizeAuthoringLesson(result.lesson, host);
  const nodes = Object.values(reduceCanonicalEvents(events).nodes).filter((node) => node.kind === "sandbox_widget");
  assert.deepEqual(nodes.map((node) => node.content.state), ["slide", "flight"]);
});

const quiz = (write) => ({
  ...area,
  html: page('<label>What is 2+2?<input id="guess" type="number"></label><button id="check">Check</button><output id="result"></output>',
    `function draw(state) { if (state === "slide") document.getElementById("result").textContent = ""; }
    document.getElementById("check").addEventListener("click", () => {
      const guess = Number(document.getElementById("guess").value);
      const result = document.getElementById("result");
      ${write}
    });`),
});
const selfGraded = quiz('result.textContent = guess === 4 ? "Correct! Well done" : "Wrong! Try again";');

test("parsed feedback writes and visible grading controls are rejected independently of OLL", () => {
  for (const content of [
    selfGraded,
    quiz('function show(message) { result.textContent = message; } show(guess === 4 ? "Right!" : "Try again");'),
    quiz('show(guess === 4 ? "Right" : "Try again"); function show(t) { write(t); } function write(t) { result.textContent = t; }'),
    quiz('show(guess === 4 ? "Correct" : "Wrong"); function show(t) { result.textContent = t; } { function show(t) { return t; } }'),
    quiz('let score = 0; if (guess === 4) score += 1; result.textContent = String(score);'),
    quiz('result.textContent = "Check your answer";'),
    quiz('if (guess === 4) result.textContent = "Right!"; else result.textContent = "Incorrect";'),
    quiz('result.textContent = guess === 4 ? "Right" : "Wrong";'),
    quiz('result.textContent = guess === 4 ? "Right!" : "Not quite.";'),
    quiz('if (guess === 4) result.textContent = "Right!"; else result.textContent = "Not quite.";'),
    quiz('result.textContent = "Left"; result.textContent = guess === 4 ? "right" : "";'),
    quiz('result.textContent = guess === 4 ? "You’re right!" : "";'),
    quiz('result.textContent = guess === 4 ? "That\'s right!" : "";'),
    quiz('result.textContent = guess === 4 ? "You got it right!" : "";'),
    quiz('const ok = guess === 4; const message = ok ? "答对了" : "答错了"; result.textContent = message;'),
    quiz('result.textContent = guess !== 4 ? "错误" : "正确";'),
    quiz('result.textContent = "得分 " + (guess === 4 ? 1 : 0);'),
    quiz('result.textContent = "分数 " + (guess === 4 ? 1 : 0);'),
    quiz('result.textContent = guess === 4 ? "Score 1" : "Try again";'),
    ...['<button>Check <span>answers</span></button>', '<input type="button" value="提交答案">',
      '<button>Check answer</button><button>Reset</button>', '<button>检查<span>答案</span></button>']
      .map((label) => ({ ...area, html: label + area.html })),
  ]) {
    assert.deepEqual(checkSandboxWidget(content), []);
    assert.throws(() => validateLessonPlan(plan(content), enabled), /Remove grading/);
  }
});

test("slider directions are exploratory feedback", () => {
  const out = 'document.getElementById("out").textContent';
  for (const write of [
    ...["Left", "Up", "Down", "Center", "North", "South", "East", "West"].map((direction) =>
      `${out} = Number(slider.value) > 0 ? "Right" : "${direction}";`),
    `if (Number(slider.value) > 0) ${out} = "right"; else ${out} = "left";`,
  ]) {
    const content = { ...area, html: page('<input id="slider" type="range" min="-1" max="1"><output id="out"></output>',
      `const slider = document.getElementById("slider");
      function draw(state) {
        if (state === "slide") slider.value = "1";
        ${write}
      }
      slider.addEventListener("input", draw);`) };
    verifyLesson(compileAndValidateLessonPlan(plan(content), enabled).lesson, content);
  }
});

test("comments, inert identifiers and ordinary controls are safe for exploration", () => {
  const lens = {
    ...area,
    html: page(`<!-- do not check answers --><label>Lens correction<input id="correct" type="range"></label>
      <button>Reset</button><button>Check wave</button><button>Step 2</button><output id="out"></output>`,
      `// checkAnswer and "Incorrect!" are just a comment
      const lens = document.getElementById("correct");
      function draw(state) { lens.value = state === "slide" ? "80" : "20"; }
      lens.addEventListener("input", () => {
        document.getElementById("out").textContent = Number(lens.value) > 50 ? "Near" : "Far";
      });`),
  };
  verifyLesson(compileAndValidateLessonPlan(plan(lens), enabled).lesson, lens);
});

test("hoisted grading helpers and adjacent grading controls are refused before playback", async () => {
  const hoisted = quiz('show(guess === 4 ? "Correct!" : "Wrong!"); function show(text) { result.textContent = text; }');
  const adjacent = { ...area, html: "<div><button>Check answer</button><button>Reset</button></div>" + area.html };
  for (const content of [hoisted, adjacent]) {
    assert.deepEqual(checkSandboxWidget(content), []);
    assert.throws(() => compileAndValidateLessonPlan(plan(content), enabled), /Remove grading/);
  }
  const requests = [], prefixes = [];
  const result = await generateLessonPlanWithModel(async (request) => {
    requests.push(request);
    if (request.part === "bootstrap") return JSON.stringify({ outline, first_section: section(hoisted) });
    return JSON.stringify(repairSection(requests.length === 2 ? adjacent : area));
  }, input, {
    compile: { sandbox_widgets_enabled: false },
    on_playable_prefix: ({ compiled }) => prefixes.push(compiled.lesson),
  });
  assert.deepEqual(requests.map((r) => r.part), ["bootstrap", "section", "section"]);
  for (const request of requests.slice(1)) {
    const error = JSON.parse(JSON.parse(request.prompt).previous_validation_error);
    assert.match(error.path, /moments\[0\]\.sandbox_widget\.content\.html$/);
    assert.match(error.message, /Remove grading/);
  }
  assert.equal(prefixes.length, 1);
  for (const lesson of [...prefixes, result.lesson]) verifyLesson(lesson, area);
});

test("repair diagnostics name authored fields and bound oversized state values", async () => {
  const bad = structuredClone(area);
  bad.states[0].name = "1bad";
  const errors = [];
  const generated = await generateLessonPlanWithModel(async (request) => {
    if (request.part === "bootstrap") return JSON.stringify({ outline, first_section: section(bad) });
    const feedback = JSON.parse(request.prompt).previous_validation_error;
    assert.ok(feedback.length < 500);
    assert.doesNotMatch(feedback, /x{121}|\.actions\[|content\//);
    errors.push(JSON.parse(feedback));
    const draft = repairSection(area);
    if (errors.length === 1) draft.moments[1].widget_state.state = "x".repeat(24_000);
    return JSON.stringify(draft);
  }, input);
  assert.equal(errors.length, 2);
  assert.match(errors[0].path, /moments\[0\]\.sandbox_widget\.content\.states\[0\]\.name$/);
  assert.match(errors[1].path, /moments\[1\]\.widget_state\.state$/);
  verifyLesson(generated.lesson, area);
});

test("phase-order repairs identify the authored widget state timing without internal aliases", async () => {
  const first_section = section(area);
  const [first, second] = first_section.moments;
  first.sandbox_widget.timing = "after_speech";
  first.widget_state = second.widget_state;
  delete second.widget_state;
  const requests = [];
  const result = await generateLessonPlanWithModel(async (request) => {
    requests.push(request);
    if (request.part === "bootstrap") return JSON.stringify({ outline, first_section });
    return JSON.stringify(repairSection(area));
  }, input);
  assert.deepEqual(requests.map((r) => r.part), ["bootstrap", "section"]);
  const error = JSON.parse(JSON.parse(requests[1].prompt).previous_validation_error);
  assert.match(error.path, /moments\[0\]\.widget_state\.timing$/);
  assert.doesNotMatch(error.message, /section-\d+-moment-|\.actions\[/);
  verifyLesson(result.lesson, area);
});

test("three retained frames allow state on the third widget but no further creates, including on retry", async () => {
  const course = { ...outline, request_coverage: [{ treatment: "teach", sections: [1, 2, 3, 4] }],
    sections: [area.title, motion.title, "Compare trajectories", "Summarize the observations"].map((purpose) => ({ purpose })) };
  const requests = [], counts = [];
  const widgets = (lesson) => lesson.steps.flatMap((s) => s.beats).flatMap((b) => b.actions).filter((a) => a.kind === "sandbox_widget");
  const result = await generateLessonPlanWithModel(async (request) => {
    requests.push(request);
    if (request.part === "bootstrap") return JSON.stringify({ outline: course, first_section: section(area) });
    if (requests.length <= 3 || requests.length === 5) return JSON.stringify(section(motion));
    if (requests.length === 4) return JSON.stringify({ sandbox_widget: { content: area }, moments: [] });
    return JSON.stringify({ moments: [{ narration: "Compare the paths.", delivery: "neutral", widget_state: { state: "start" },
      note_creates: [{ content: { title: "Paths", items: ["Compare the curves."] } }] }] });
  }, input, { on_playable_prefix: ({ compiled }) => counts.push(widgets(compiled.lesson).length) });
  assert.deepEqual(requests.map((r) => r.section), [undefined, 2, 3, 4, 4, 4]);
  for (const request of requests.slice(3)) {
    const fields = request.response_schema.properties.moments.items.properties;
    assert.equal(fields.sandbox_widget, undefined);
    assert.deepEqual(fields.widget_state, requests[1].response_schema.properties.moments.items.properties.widget_state);
    assert.match(request.system_prompt, /widget_state.state/);
    assert.match(request.system_prompt, /widget_state\.duration_intent/);
    assert.match(request.system_prompt, /先猜一猜.*隐藏答案.*问完.*after_speech.*下一拍.*during_speech.*严禁.*before_speech 揭晓答案.*提前隐藏答案/u);
    assert.match(request.system_prompt, /按年级.*为什么.*数字须一致.*上一状态的终值/u);
    assert.doesNotMatch(request.system_prompt, /sandbox_widget|oll:play/);
    assert.equal(JSON.parse(request.prompt).active_widget.state, "flight");
    assert.doesNotMatch(request.prompt, /<script>|postMessage|sandbox_widget/i);
    assert.ok(inlinedSchemaBytes(request.response_schema) <= VERTEX_SCHEMA_BUDGET_BYTES);
    assert.match(request.system_prompt, /原生组件或普通板书卡片/);
  }
  for (const retry of requests.slice(4)) assert.match(JSON.parse(retry.prompt).previous_validation_error, /Unsupported field/);
  assert.deepEqual(counts, [1, 2, 3, 3]);
  assert.equal(widgets(result.lesson).length, 3);
  assert.ok(result.lesson.steps[3].beats[0].actions.some(action =>
    action.do === "set" && action.target === widgets(result.lesson)[2].as + ".state" && action.value === "start"));
  const direct = plan();
  direct.sections = Array.from({ length: 4 }, () => plan().sections[0]);
  assert.throws(() => compileAndValidateLessonPlan(direct, enabled), /frames are in use/);
});

for (const timing of ["after_speech", undefined]) test(`focus and pointing follow a widget with ${timing ?? "omitted"} timing`, async () => {
  const first_section = section(area);
  first_section.moments[0].sandbox_widget.timing = timing;
  for (const moment of first_section.moments) {
    moment.focuses = [{ intent: "Watch the triangle", timing: "before_speech" }];
    moment.points = [{ timing: "before_speech" }];
  }
  const result = await generateLessonPlanWithModel(async (request) => {
    assert.equal(request.part, "bootstrap", JSON.parse(request.prompt).previous_validation_error);
    return JSON.stringify({ outline, first_section });
  }, input);
  assert.equal(result.model_calls, 1);
  const beats = result.lesson.steps[0].beats;
  const write = beats[0].actions.find((a) => a.kind === "sandbox_widget");
  for (const [index, beat] of beats.entries()) {
    const focus = beat.actions.find((a) => a.do === "focus");
    const point = beat.actions.find((a) => a.do === "point");
    assert.equal(focus.targets[0], write.as);
    assert.equal(point.target, write.as);
    if (index === 0) for (const action of [focus, point]) {
      assert.ok(beat.actions.indexOf(write) < beat.actions.indexOf(action));
      assert.equal(action.when, timing ?? "during_speech");
    }
  }
  assert.equal(result.lesson.lesson.tasks, undefined);
  assert.equal(result.drafts[0].moments[0].actions.find((a) => a.kind === "sandbox_widget").reusable_item, undefined);
});

test("page source and state names do not declare lesson variables", () => {
  const content = structuredClone(area);
  content.html = '<span id="number_01">1</span>' + content.html.replaceAll("slide", "number_02");
  content.states[1].name = "number_02";
  const draft = plan(content);
  draft.numbers = [1, 2].map((initial) => ({ initial, min: 0, max: 10, label: "Unused" }));
  const compiled = compileAndValidateLessonPlan(draft, enabled);
  verifyLesson(compiled.lesson, content);
  assert.match(compiled.view_adjustments.find((a) => a.reason === "planned_number_unused").detail, /n1.*n2/);
});

test("camera and selection flags without input_modality use admission through generation", async () => {
  for (const route of [{ camera_input: true }, { selection_input: true }]) {
    const options = { ...input, ...route };
    const generated = await generateLessonPlanWithModel(async (request) => {
      assert.equal(request.part, "bootstrap");
      assert.equal(request.include_camera_media, true);
      assert.deepEqual(request.response_schema, lessonPlanFirstRequestSchema(options));
      return JSON.stringify({ disposition: "generate_lesson", learner_response: "",
        image_observation: { readability: "readable", observed_content: area.title, uncertainties: [] },
        course: { outline, first_section: section(area) } });
    }, options);
    assert.equal(generated.model_calls, 1);
    verifyLesson(generated.lesson, area);
  }
});

for (const notes of [23, 24]) test(`${notes} notes and ${26 - notes} math slots retain state-only controls within the Vertex budget`, () => {
  const reusable_items = Array.from({ length: 26 }, (_, i) => ({ kind: "board_item", board_kind: i < notes ? "note" : "math" }));
  const course = { sections: [{ allowed_capabilities: [] }, { allowed_capabilities: [], reusable_items }] };
  assert.equal(VERTEX_SCHEMA_BUDGET_BYTES, 13_827);
  for (const allowCreate of [true, false]) {
    const schema = buildLessonPlanSectionDraftJsonSchema(course, 2, undefined, undefined, undefined, allowCreate, true);
    const fields = schema.properties.moments.items.properties;
    assert.equal(fields.sandbox_widget, undefined);
    assert.deepEqual(fields.widget_state.required, ["state"]);
    assert.deepEqual(fields.widget_state.properties.duration_intent.enum, ["brief", "normal", "extended"]);
    assert.deepEqual(fields.widget_state.properties.timing.enum, ["before_speech", "during_speech", "after_speech"]);
    assert.equal(Boolean(fields.math_marks), notes === 23);
    assert.equal(Boolean(fields.math_links), notes === 23);
    const slots = schema.properties.reusable_board_creates;
    assert.equal(slots.required.length, 26);
    const validMoment = new Ajv().compile(slots.properties.item_1.properties.moment);
    for (const n of [0, 1, 1.5, 12, 13]) assert.equal(validMoment(n), n === 1 || n === 12);
    const bytes = inlinedSchemaBytes(schema);
    assert.ok(bytes <= VERTEX_SCHEMA_BUDGET_BYTES, `${bytes} inlined bytes`);
  }
});

for (const [offered_recipes, widgets, sandbox_widgets_enabled = true] of [
  [["unit_circle_projection"], true],
  [["figure"], false],
  [["figure", "solid_3d", "function_plot"], false],
  [["figure", "solid_3d", "place_value_trade"], false],
  [["figure", "place_value_trade", "place_value_times_ten"], false],
  [["figure", "place_value_trade", "place_value_times_ten"], false, false],
  [["function_plot", "place_value_trade"], false],
  [["solid_3d", "place_value_times_ten"], false],
]) test(`Vertex camera streaming with ${offered_recipes.join(", ")} and widgets ${sandbox_widgets_enabled ? "enabled" : "disabled"}`, async (t) => {
  let outgoing;
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    outgoing = JSON.parse(init.body).generationConfig.responseJsonSchema;
    const chunk = { candidates: [{ content: { parts: [{ text: "{}" }] }, finishReason: "STOP" }] };
    return new Response(`data: ${JSON.stringify(chunk)}\n\n`, { headers: { "content-type": "text/event-stream" } });
  });
  const options = { ...input, camera_input: true, offered_recipes, sandbox_widgets_enabled };
  const vertexSchemaBudgetBytes = sandbox_widgets_enabled ? VERTEX_SCHEMA_BUDGET_BYTES : undefined;
  await generateLessonPlanWithModel(async (request) => {
    if (widgets) assert.match(request.system_prompt, /oll:play/);
    else assert.doesNotMatch(request.system_prompt, /sandbox_widget|widget_state|oll:play/);
    await callStructuredModel({
      endpoint: "https://example.invalid/v1:generateContent", model: "test-model", accessToken: "fixture",
      timeoutMs: 5000, maxTokens: 64, requestAttempts: 1,
    }, { label: request.label, turnId: request.turn_id, systemPrompt: request.system_prompt, prompt: request.prompt,
      responseSchema: request.response_schema, lessonPlanPart: request.part, vertexSchemaBudgetBytes });
    return JSON.stringify({ disposition: "ignore", course: null, learner_response: "",
      image_observation: { readability: "unreadable", observed_content: "", uncertainties: [] } });
  }, options);
  const bytes = inlinedSchemaBytes(outgoing);
  if (!sandbox_widgets_enabled) {
    assert.equal(bytes, 13_912);
    assert.deepEqual(outgoing.properties.course.propertyOrdering, ["outline", "first_section"]);
  } else {
    assert.ok(bytes <= 13_827, `${bytes} inlined bytes`);
  }
  const native = lessonPlanFirstRequestSchema(options);
  assert.ok(outgoing.propertyOrdering.includes("image_observation"));
  assert.deepEqual(outgoing.properties.course.propertyOrdering, ["outline", "first_section"]);
  const schema = JSON.stringify(outgoing);
  for (const field of ["sandbox_widget", "widget_state"]) assert.equal(schema.includes(field), widgets);
  assert.deepEqual(JSON.parse(JSON.stringify(outgoing, (key, value) => key === "propertyOrdering" ? undefined : value)), native);
});

test("the package and lockfile require the Node version supported by OLL and entities", async () => {
  const json = async (name) => JSON.parse(await readFile(new URL(`../${name}`, import.meta.url), "utf8"));
  const pkg = await json("package.json");
  const { packages } = await json("package-lock.json");
  assert.equal(pkg.engines.node, ">=20.19.0");
  assert.deepEqual(packages[""].engines, pkg.engines);
  assert.deepEqual(packages[""].dependencies, pkg.dependencies);
});
