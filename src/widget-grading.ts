import { parse, type AnyNode } from "acorn";
import { parseFragment, type DefaultTreeAdapterMap } from "parse5";

const gradingPrompt = /\b(?:check|submit|grade|verify|validate|correct|expected)\s+(?:(?:my|your|the)\s+)?answers?\b|\b(?:quiz score|your score)\b|检查答案|核对答案|提交答案|答对|答错|判分|得分/iu;
const bareRight = /^\s*right[\s.!?。！？]*$/iu;
const directionText = /\b(?:left|up|down|center|north|south|east|west)\b/iu;
const inlineText = new Set(["span", "b", "strong", "em", "i", "small", "sub", "sup", "mark"]);
const verdictText = /\b(?:correct|incorrect|wrong|(?:you['’]re|you are|that['’]s|that is|got it) right|try again|score|points earned)\b|答对|答错|正确|错误|再试|得分|分数/iu;
const answerCheck = /^(?:(?:check|grade|submit|verify|validate|correct|expected)_?answers?|is_?correct|answer_?key|quiz_?score|grade_?quiz)$/iu;
const scoreCounter = /^(?:score|quizScore|得分|分数)$/iu;

function widgetMemberName(node: AnyNode): string | undefined {
  if (node.type !== "MemberExpression") return undefined;
  if (!node.computed && node.property.type === "Identifier") return node.property.name;
  return node.property.type === "Literal" ? String(node.property.value) : undefined;
}

function* scriptChildren(node: AnyNode): Iterable<AnyNode> {
  for (const value of Object.values(node)) {
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child.type === "string") yield child;
    }
  }
}

type ScriptFunction = Extract<AnyNode, { type: "FunctionDeclaration" }>;

// Index the entire script first, including helpers declared inside event handlers.
// Keep sibling blocks separate when they use the same helper name.
function indexFunctions(program: AnyNode) {
  type Scope = { declarations: Map<string, ScriptFunction>; parent?: Scope };
  const scopes = new Map<AnyNode, Scope>();
  function index(node: AnyNode, scope: Scope) {
    if (node.type === "BlockStatement" || node.type === "SwitchStatement") {
      scope = { declarations: new Map(), parent: scope };
    }
    if (node.type === "FunctionDeclaration" && node.id) scope.declarations.set(node.id.name, node);
    if (node.type === "Identifier") scopes.set(node, scope);
    for (const child of scriptChildren(node)) index(child, scope);
  }
  index(program, { declarations: new Map() });
  return (node: AnyNode) => {
    if (node.type !== "Identifier") return undefined;
    for (let scope = scopes.get(node); scope; scope = scope.parent) {
      const declaration = scope.declarations.get(node.name);
      if (declaration) return declaration;
    }
  };
}

// OLL has already bounded script size, depth and syntax. Walk the parsed expressions,
// propagating input, comparisons and verdicts through local values and branches.
// Selector strings and property names are not feedback displayed by the page.
function scriptGradesAnswers(source: string): boolean {
  const program = parse(source, { ecmaVersion: 2022 });
  const declarationOf = indexFunctions(program);
  const summaries = new Map<ScriptFunction, number>();
  let grading = false;
  const input = 1, comparison = 2, feedback = 4, display = 8, explicitPrompt = 16;
  const right = 32, direction = 64, rightWrite = 128;
  const comparedInputWrite = input | comparison | display;
  const gradedWrite = comparedInputWrite | feedback;
  const checkWrite = (flags: number) => {
    if ((flags & gradedWrite) === gradedWrite || ((flags & display) && (flags & explicitPrompt))) grading = true;
    // A write inside an if may still have a directional counterpart in the other branch.
    if ((flags & right) && (flags & comparedInputWrite) === comparedInputWrite) return flags | rightWrite;
    return flags;
  };
  const values = new Map<string, number>();
  function inspect(node: AnyNode, condition = 0): number {
    if (grading) return 0;
    switch (node.type) {
      case "Literal":
      case "TemplateElement": {
        const text = node.type === "Literal" ? node.value : node.value.cooked;
        if (typeof text !== "string") return 0;
        if (gradingPrompt.test(text)) return feedback | explicitPrompt;
        if (verdictText.test(text)) return feedback;
        if (bareRight.test(text)) return right;
        return directionText.test(text) ? direction : 0;
      }
      case "Identifier": {
        const declaration = declarationOf(node);
        if (declaration) return inspect(declaration);
        return values.get(node.name) ?? (/^(?:guess|answer|response|答案)$/iu.test(node.name) ? input : 0);
      }
      case "MemberExpression":
        return /^(?:value|valueAsNumber|checked)$/u.test(widgetMemberName(node) ?? "") ? input : inspect(node.object, condition);
      case "BinaryExpression": {
        const flags = inspect(node.left, condition) | inspect(node.right, condition);
        return flags | (/^(?:[!=]==?|[<>]=?)$/u.test(node.operator) ? comparison : 0);
      }
      case "IfStatement":
      case "ConditionalExpression": {
        const test = inspect(node.test, condition) | condition;
        const branches = inspect(node.consequent, test) | (node.alternate ? inspect(node.alternate, test) : 0);
        return test | (branches & direction ? branches & ~(right | rightWrite) : branches);
      }
      case "LogicalExpression": {
        const left = inspect(node.left, condition);
        return left | inspect(node.right, left | condition);
      }
      case "VariableDeclarator":
      case "AssignmentExpression": {
        const target = node.type === "VariableDeclarator" ? node.id : node.left;
        const value = node.type === "VariableDeclarator" ? node.init : node.right;
        const flags = (value ? inspect(value, condition) : 0) | condition;
        if (target.type === "Identifier") {
          values.set(target.name, flags);
          if (answerCheck.test(target.name) || (scoreCounter.test(target.name) && (flags & comparison))) grading = true;
        } else if (/^(?:textContent|innerText|value|className)$/u.test(widgetMemberName(target) ?? "")) {
          return checkWrite(flags | display);
        }
        return flags;
      }
      case "UpdateExpression":
        if (node.argument.type === "Identifier" && scoreCounter.test(node.argument.name)) grading = true;
        return 0;
      case "FunctionDeclaration": {
        if (summaries.has(node)) return summaries.get(node)!;
        if (node.id && answerCheck.test(node.id.name)) grading = true;
        summaries.set(node, 0); // Break recursive references while summarizing this body.
        const flags = inspect(node.body);
        summaries.set(node, flags);
        return flags;
      }
      case "FunctionExpression":
      case "ArrowFunctionExpression": {
        if (node.id && answerCheck.test(node.id.name)) grading = true;
        const flags = inspect(node.body);
        if (node.id) values.set(node.id.name, flags);
        return flags;
      }
      case "CallExpression": {
        const method = widgetMemberName(node.callee);
        if (method && ["getElementById", "querySelector", "querySelectorAll", "getAttribute"].includes(method)) return 0;
        const flags = node.arguments.reduce((bits, arg) => bits | inspect(arg, condition), condition)
          | inspect(node.callee, condition);
        if (method && ["append", "prepend", "replaceChildren", "fillText", "strokeText", "setAttribute"].includes(method)) {
          return checkWrite(flags | display);
        }
        // A local helper can receive either the input or the verdict as an argument.
        return node.callee.type === "Identifier" && (values.has(node.callee.name) || declarationOf(node.callee))
          ? checkWrite(flags) : flags;
      }
      default: {
        let flags = 0;
        for (const child of scriptChildren(node)) flags |= inspect(child, condition);
        return flags;
      }
    }
  }
  const programFlags = inspect(program);
  return grading || Boolean(programFlags & rightWrite);
}

export function widgetGradesAnswers(html: string): boolean {
  let grading = false;
  function read(node: DefaultTreeAdapterMap["childNode"], hidden = false): string {
    if ("value" in node) return node.value;
    if (!("tagName" in node) || node.tagName === "style") return "";
    if (node.tagName === "script") {
      grading ||= scriptGradesAnswers(node.childNodes.map((child) => read(child)).join(""));
      return "";
    }
    hidden ||= node.attrs.some(({ name }) => name === "hidden");
    const text = node.childNodes.map((child) => read(child, hidden)).join("");
    if (hidden) return "";
    const button = node.tagName === "input" && node.attrs.some(({ name, value }) => name === "type" && value === "button");
    const labels = node.attrs.filter(({ name }) => ["aria-label", "placeholder", "title"].includes(name) || (button && name === "value"));
    grading ||= labels.some(({ value }) => gradingPrompt.test(value));
    return inlineText.has(node.tagName) ? text : ` ${text} `;
  }
  const text = parseFragment(html).childNodes.map((child) => read(child)).join("");
  return grading || gradingPrompt.test(text);
}
