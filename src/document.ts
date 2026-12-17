import type { Context, ESTree, Visitor } from "@oxlint/plugins";
import type { Node } from "./ast";
import { binding, isGlobalIdentifier, keyName, methodName, stringValue } from "./ast";

function isCast(node: Node | null) {
  return (
    node?.type === "TSAsExpression" ||
    node?.type === "TSNonNullExpression" ||
    node?.type === "TSSatisfiesExpression" ||
    node?.type === "TSTypeAssertion"
  );
}
const elements = ["body", "head", "documentElement"];

function unwrap(node: Node | undefined | null) {
  while (node?.type === "TSAsExpression" || node?.type === "TSNonNullExpression")
    node = node.expression;
  return node;
}

function active(context: Context, node: Node | undefined | null) {
  while (node && (isCast(node) || node.type === "ChainExpression")) node = node.expression;
  if (node?.type === "MemberExpression" && methodName(node) === "activeDocument") {
    return isGlobalIdentifier(context, unwrap(node.object), "window", "globalThis", "self");
  }
  return isGlobalIdentifier(context, node, "activeDocument");
}

// The main document can be an explicit fallback or one of several targets.
function handlesPopouts(context: Context, value: Node) {
  const parent = value.parent;
  if (!parent) return false;
  if (parent.type === "ConditionalExpression" && parent.test !== value) {
    return active(context, parent.consequent === value ? parent.alternate : parent.consequent);
  }
  if (
    parent.type === "LogicalExpression" &&
    parent.right === value &&
    ["??", "||"].includes(parent.operator)
  )
    return active(context, parent.left);
  // Installing the main document on the global object is not a focused-window operation.
  if (parent.type === "Property" && keyName(parent) === "document") {
    const call = parent.parent.parent;
    return (
      call?.type === "CallExpression" &&
      call.callee.type === "MemberExpression" &&
      methodName(call.callee) === "assign" &&
      isGlobalIdentifier(context, call.callee.object, "Object") &&
      isGlobalIdentifier(context, call.arguments[0], "globalThis", "global", "window")
    );
  }
  if (parent.type !== "ArrayExpression") return false;
  return parent.elements.some((item) => {
    if (!item || item === value) return false;
    if (item.type === "SpreadElement" || active(context, item)) return true;
    let other: Node = unwrap(item)!;
    if (other.type === "ChainExpression") other = other.expression;
    return (
      other.type === "MemberExpression" &&
      ["doc", "document", "ownerDocument", "activeDocument"].includes(methodName(other))
    );
  });
}

function listener(context: Context, fn: Node, allowRemoval: boolean) {
  const call = fn.parent;
  if (call?.type !== "CallExpression" || !call.arguments.some((arg) => arg === fn)) return false;
  const { callee } = call;
  const method = methodName(callee);
  let target;
  if (
    callee.type === "MemberExpression" &&
    (method === "addEventListener" || (allowRemoval && method === "removeEventListener"))
  )
    target = callee.object;
  if (
    method === "registerDomEvent" ||
    (callee.type === "Identifier" && callee.name === "registerDomEvent")
  )
    target = call.arguments[0];
  return isGlobalIdentifier(context, unwrap(target), "document", "window");
}

function inMainWindowListener(context: Context, node: Node) {
  for (let fn: Node | null = node.parent; fn; fn = fn.parent) {
    if (fn.type !== "ArrowFunctionExpression" && fn.type !== "FunctionExpression") continue;
    if (listener(context, fn, false)) return true;
    // A named callback must be used exclusively for main-window events.
    const declaration = fn.parent;
    if (
      declaration.type !== "VariableDeclarator" ||
      declaration.init !== fn ||
      declaration.id.type !== "Identifier"
    )
      continue;
    const uses = context.sourceCode
      .getDeclaredVariables(declaration)
      .flatMap((v) => v.references)
      .filter((ref) => !ref.init);
    if (uses.length && uses.every((ref) => listener(context, ref.identifier, true))) return true;
  }
  return false;
}

function member(node: Node, computed = false) {
  const parent = node.parent;
  if (
    parent?.type === "MemberExpression" &&
    parent.object === node &&
    (computed || methodName(parent))
  )
    return parent;
}

type Called = ESTree.MemberExpression & { parent: ESTree.CallExpression };
function called(node: ESTree.MemberExpression): node is Called {
  return node.parent.type === "CallExpression" && node.parent.callee === node;
}

const mainClass =
  /(?:status-bar(?:-[\w-]+)?|workspace-ribbon|side-dock-[\w-]+|mod-(?:left|right)-split|mod-sidedock)/;
const onlyMainClass = new RegExp(`^${mainClass.source}$`);
const mainSelector = new RegExp(`\\.${mainClass.source}(?![\\w-])`);

function mainWindowLookup(property: ESTree.MemberExpression | undefined) {
  if (!property || !called(property)) return false;
  const selector = stringValue(property.parent.arguments[0]);
  if (selector === undefined) return false;
  switch (methodName(property)) {
    case "getElementsByClassName":
      return selector.split(/\s+/).some((name) => onlyMainClass.test(name));
    case "querySelector":
    case "querySelectorAll":
    case "find":
    case "findAll":
      return (
        !selector.includes(":not(") && selector.split(",").every((part) => mainSelector.test(part))
      );
    default:
      return false;
  }
}

const additions = new Map([
  ["appendChild", 0],
  ["append", 0],
  ["prepend", 0],
  ["insertBefore", 0],
  ["insertAdjacentElement", 1],
]);
const mutations = new Set([
  ...additions.keys(),
  "addClass",
  "addClasses",
  "removeClass",
  "removeClasses",
  "toggleClass",
  "setAttribute",
  "removeAttribute",
  "toggleAttribute",
  "setAttr",
  "setCssProps",
  "setCssStyles",
  "removeChild",
  "replaceChild",
  "replaceChildren",
  "insertAdjacentHTML",
  "insertAdjacentText",
]);

// A temporary node such as a download link belongs in the focused window.
// Persistent changes to a window's body instead need to reach every window.
function transient(context: Context, property: Called) {
  const method = methodName(property);
  const index = method === "contains" || method === "removeChild" ? 0 : additions.get(method);
  if (index === undefined) return;
  const arg = property.parent.arguments[index];
  if (arg?.type !== "Identifier") return false;
  let added = false;
  let removed = false;
  for (const { identifier: id } of binding(context, arg)?.references ?? []) {
    const access = member(id);
    if (access && called(access) && ["remove", "detach"].includes(methodName(access)))
      removed = true;
    const call = id.parent;
    if (call.type !== "CallExpression" || call.callee.type !== "MemberExpression") continue;
    const name = methodName(call.callee);
    const position = additions.get(name);
    if (position !== undefined && call.arguments[position] === id) added = true;
    if (name === "removeChild" && call.arguments[0] === id) removed = true;
  }
  return added && removed;
}

function written(node: ESTree.MemberExpression) {
  const parent = node.parent;
  return (
    (parent.type === "AssignmentExpression" && parent.left === node) ||
    parent.type === "UpdateExpression" ||
    (parent.type === "UnaryExpression" && parent.operator === "delete")
  );
}

function mutates(element: string, property: ESTree.MemberExpression) {
  const name = methodName(property);
  if (called(property))
    return (
      mutations.has(name) ||
      (element === "head" && ["createEl", "createDiv", "createSpan", "createSvg"].includes(name))
    );
  if (written(property)) return true;
  const last = member(property, true);
  if (!last) return false;
  if (name === "dataset" || name === "style") {
    if (written(last)) return true;
    return (
      name === "style" &&
      called(last) &&
      ["setProperty", "removeProperty"].includes(methodName(last))
    );
  }
  return (
    name === "classList" &&
    called(last) &&
    ["add", "remove", "toggle", "replace"].includes(methodName(last))
  );
}

export function preferActiveDoc(context: Context): Visitor {
  return {
    Identifier(node) {
      if (!isGlobalIdentifier(context, node, "document") || inMainWindowListener(context, node))
        return;
      let value: Node = node;
      while (isCast(value.parent)) value = value.parent;
      if (handlesPopouts(context, value)) return;
      const access = member(value);
      const element = access ? methodName(access) : "";
      const onElement = access && elements.includes(element);
      const property = onElement ? member(access) : access;
      if (mainWindowLookup(property)) return;
      let message = "Use 'activeDocument' instead of 'document' for popout window compatibility.";
      if (onElement && property && element) {
        if (element === "body" && called(property) && transient(context, property)) {
          message =
            "Use 'activeDocument.body' instead of 'document.body', so the element is put in the window that has focus, for popout window compatibility.";
        } else if (mutates(element, property)) {
          message = `'document.${element}' is the main window's, so this change does not reach popout windows. Make it, and undo it, in each window's document, for example from \`workspace.on("window-open")\`.`;
        }
      }
      context.report({ node, message });
    },
  };
}
