import type { Context, ESTree, Visitor } from "@oxlint/plugins";
import { keyName, methodName, type Node } from "./ast";
import { inSettingsTab, isContainer } from "./lifecycle";
import { pluginName } from "./manifest";

// "settings" or "options" as a word of its own, in any case: not "subsettings".
const SETTINGS_WORD = /(?<![\p{L}\p{N}_])(settings|options)(?![\p{L}\p{N}_])/iu;

// "settings" or "options" as what a verb acts on, as in "Export and import
// settings" or "Reset all settings", or with the act after it, as in "Settings
// backup": the heading names what its section does with the plugin's settings,
// and the word is needed for that.
const SETTINGS_VERBS = String.raw`(?:export|import|reset|restore|back\s*up|sync|synchroni[sz]e|copy|save|load|share|transfer|migrate|clear|delete|revert|download|upload)`;
const SETTINGS_ACTS = String.raw`(?:export|import|reset|restore|backup|back-up|sync|synchroni[sz]ation|transfer|migration)`;
const SETTINGS_AS_OBJECT = new RegExp(
  String.raw`(?<![\p{L}\p{N}_])${SETTINGS_VERBS}(?:\s*(?:,|\/|&|\band\b|\bor\b)\s*${SETTINGS_VERBS})*\s+(?:(?:all|your|the|my|plugin|current|default|saved|these)\s+)*(?:settings|options)(?![\p{L}\p{N}_])` +
    String.raw`|(?<![\p{L}\p{N}_])(?:settings|options)\s+${SETTINGS_ACTS}(?:\s*(?:,|\/|&|\band\b|\bor\b)\s*${SETTINGS_ACTS})*(?![\p{L}\p{N}_])`,
  "giu",
);

const CALLS_THAT_ADD_NOTHING = new Set([
  "empty",
  "addClass",
  "addClasses",
  "removeClass",
  "removeClasses",
  "toggleClass",
  "setAttr",
  "setAttrs",
  "setAttribute",
  "log",
  "info",
  "warn",
  "error",
  "debug",
]);

function normalize(value: string) {
  return value
    .replace(/[\s:\-\u2013\u2014|·•.]+/gu, " ")
    .trim()
    .toLowerCase();
}

function children(context: Context, node: Node): Node[] {
  const result: Node[] = [];
  for (const key of context.sourceCode.visitorKeys[node.type] ?? []) {
    const child: Node | (Node | null)[] | null = Reflect.get(node, key);
    if (Array.isArray(child)) {
      for (const item of child) if (item) result.push(item);
    } else if (child) result.push(child);
  }
  return result;
}

function isFunction(node: Node) {
  return (
    node.type === "FunctionDeclaration" ||
    node.type === "FunctionExpression" ||
    node.type === "ArrowFunctionExpression"
  );
}

function addsNothing(context: Context, node: Node): boolean {
  if (isFunction(node)) return true;
  if (
    node.type === "NewExpression" ||
    node.type === "TaggedTemplateExpression" ||
    node.type === "ImportExpression"
  )
    return false;
  if (
    node.type === "CallExpression" &&
    (node.callee.type !== "MemberExpression" ||
      node.callee.computed ||
      !CALLS_THAT_ADD_NOTHING.has(methodName(node.callee)))
  )
    return false;
  return children(context, node).every((child) => addsNothing(context, child));
}

function emptiesTab(context: Context, statement: Node) {
  if (statement.type !== "ExpressionStatement") return false;
  const call = statement.expression;
  return (
    call.type === "CallExpression" &&
    !call.arguments.length &&
    call.callee.type === "MemberExpression" &&
    !call.callee.computed &&
    methodName(call.callee) === "empty" &&
    isContainer(context, call.callee.object)
  );
}

// A later section may legitimately be called General. Only report it when
// the heading is the first content added by display() since the last empty().
function firstInTab(context: Context, current: Node): boolean {
  let cleared = false;
  while (current.parent) {
    const parent: Node = current.parent;
    if (isFunction(parent)) {
      const member = parent.parent;
      return (
        (member?.type === "MethodDefinition" || member?.type === "PropertyDefinition") &&
        member.value === parent &&
        !member.static &&
        keyName(member) === "display"
      );
    }
    if (
      [
        "ForStatement",
        "ForInStatement",
        "ForOfStatement",
        "DoWhileStatement",
        "WhileStatement",
      ].includes(parent.type)
    )
      return false;
    if (!cleared) {
      for (const child of children(context, parent).reverse()) {
        if (child.range[1] > current.range[0]) continue;
        if (parent.type === "BlockStatement" && emptiesTab(context, child)) {
          cleared = true;
          break;
        }
        if (!addsNothing(context, child)) return false;
      }
    }
    current = parent;
  }
  return false;
}

// Walk back from the end of the chain. The last setName wins, on either side of setHeading.
function heading(top: ESTree.CallExpression) {
  let current: Node = top;
  let nameCall: ESTree.CallExpression | undefined;
  while (current.type === "CallExpression" && current.callee.type === "MemberExpression") {
    if (!current.callee.computed && methodName(current.callee) === "setName") nameCall ??= current;
    current = current.callee.object;
  }
  if (
    current.type !== "NewExpression" ||
    current.callee.type !== "Identifier" ||
    current.callee.name !== "Setting"
  )
    return;
  const label = nameCall?.arguments[0];
  if (label?.type === "Literal" && typeof label.value === "string") return label.value;
}

export function noProblematicHeadings(context: Context): Visitor {
  return {
    CallExpression(node) {
      if (methodName(node.callee) !== "setHeading" || !inSettingsTab(node)) return;
      let top = node;
      while (
        top.parent.type === "MemberExpression" &&
        top.parent.object === top &&
        top.parent.parent.type === "CallExpression" &&
        top.parent.parent.callee === top.parent
      )
        top = top.parent.parent;
      const label = heading(top);
      if (!label) return;
      const word = label.replace(SETTINGS_AS_OBJECT, " ").match(SETTINGS_WORD)?.[0];
      if (word)
        context.report({
          node,
          message: `Avoid using "${word.toLowerCase()}" in settings headings.`,
        });
      const subject = normalize(label.replace(new RegExp(SETTINGS_WORD.source, "giu"), " "));
      if (!subject || !firstInTab(context, top)) return;
      if (subject === "general")
        context.report({ node, message: 'Avoid using a "General" heading in settings.' });
      const name = normalize(pluginName(context));
      if (name && (name === subject || name === normalize(label)))
        context.report({ node, message: "Avoid including the plugin name in settings headings." });
    },
  };
}
