import type { Context, ESTree, Visitor } from "@oxlint/plugins";
import { binding, stringValue, unwrapAssertion, type Node } from "./ast";

const FORBIDDEN_ELEMENTS = new Set(["link", "style"]);
const DOCUMENT_NAMES = new Set(["document", "activeDocument"]);
const DOCUMENT_PROPERTIES = new Set(["document", "activeDocument", "doc", "ownerDocument"]);
const WINDOW_DOCUMENT_PROPERTIES = new Set(["document", "activeDocument"]);
const OTHER_WINDOW_PROPERTIES = new Set([
  "defaultView",
  "parent",
  "top",
  "opener",
  "frameElement",
  "ownerDocument",
]);
const INSERTION_METHODS = new Set(["appendChild", "append", "prepend"]);

function memberName(node: ESTree.MemberExpression) {
  if (!node.computed && node.property.type === "Identifier") return node.property.name;
  return node.property.type === "Literal" && typeof node.property.value === "string"
    ? node.property.value
    : undefined;
}

function isFrameWindowDocument(node: ESTree.MemberExpression) {
  if (node.property.type !== "Identifier" || !WINDOW_DOCUMENT_PROPERTIES.has(node.property.name))
    return false;
  const object = unwrapAssertion(node.object);
  return object.type === "MemberExpression" && memberName(object) === "contentWindow";
}

function isDocument(node: Node) {
  node = unwrapAssertion(node);
  if (node.type === "Identifier") return DOCUMENT_NAMES.has(node.name);
  return (
    node.type === "MemberExpression" &&
    !node.computed &&
    node.property.type === "Identifier" &&
    DOCUMENT_PROPERTIES.has(node.property.name) &&
    !isFrameWindowDocument(node)
  );
}

function isInDocument(node: Node): boolean {
  node = unwrapAssertion(node);
  if (node.type === "ChainExpression") return isInDocument(node.expression);
  if (isDocument(node)) return true;
  if (node.type === "MemberExpression") return isInDocument(node.object);
  if (node.type === "CallExpression" && node.callee.type === "MemberExpression")
    return isInDocument(node.callee.object);
  return false;
}

function isShadowRootAssertion(node: Node) {
  return (
    (node.type === "TSAsExpression" || node.type === "TSTypeAssertion") &&
    node.typeAnnotation.type === "TSTypeReference" &&
    node.typeAnnotation.typeName.type === "Identifier" &&
    node.typeAnnotation.typeName.name === "ShadowRoot"
  );
}

function isAmbient(node: Node) {
  for (let current: Node | null = node; current; current = current.parent) {
    if (
      (current.type === "TSDeclareFunction" ||
        current.type === "VariableDeclaration" ||
        current.type === "ClassDeclaration" ||
        current.type === "TSModuleDeclaration") &&
      current.declare
    ) {
      return true;
    }
  }
  return false;
}

function forbiddenTag(arg: Node | undefined) {
  if (!arg) return undefined;
  const tag = stringValue(unwrapAssertion(arg))?.toLowerCase();
  return tag && FORBIDDEN_ELEMENTS.has(tag) ? tag : undefined;
}

function forbiddenCreateElement(node: ESTree.CallExpression) {
  if (
    node.callee.type !== "MemberExpression" ||
    node.callee.property.type !== "Identifier" ||
    node.callee.property.name !== "createElement" ||
    !isDocument(node.callee.object)
  ) {
    return undefined;
  }
  return forbiddenTag(node.arguments[0]);
}

function forbiddenCreateEl(node: ESTree.CallExpression) {
  if (
    node.callee.type !== "MemberExpression" ||
    node.callee.property.type !== "Identifier" ||
    node.callee.property.name !== "createEl"
  ) {
    return undefined;
  }
  return forbiddenTag(node.arguments[0]);
}

function insertionTarget(element: Node) {
  const call = element.parent;
  if (
    call?.type !== "CallExpression" ||
    !call.arguments.some((arg) => arg === element) ||
    call.callee.type !== "MemberExpression"
  ) {
    return undefined;
  }
  const method = memberName(call.callee);
  if (
    method === "insertBefore"
      ? call.arguments[0] === element
      : method === "insertAdjacentElement"
        ? call.arguments[1] === element
        : INSERTION_METHODS.has(method ?? "")
  ) {
    return call.callee.object;
  }
  return undefined;
}

export function noForbiddenElements(context: Context): Visitor {
  function isInShadowRoot(node: Node, seen = new Set<Node>()): boolean {
    if (isShadowRootAssertion(node)) return true;
    node = unwrapAssertion(node);
    if (node.type === "ChainExpression") return isInShadowRoot(node.expression, seen);
    if (node.type === "AssignmentExpression" && node.operator === "=")
      return isInShadowRoot(node.right, seen);
    if (node.type === "MemberExpression") return memberName(node) === "shadowRoot";
    if (node.type === "CallExpression") {
      const callee = unwrapAssertion(node.callee);
      if (callee.type !== "MemberExpression") return false;
      const method = memberName(callee);
      if (method === "attachShadow") return true;
      return (
        (method === "createEl" || method === "createDiv" || method === "createSpan") &&
        isInShadowRoot(callee.object, seen)
      );
    }
    if (node.type !== "Identifier" || seen.has(node)) return false;
    seen.add(node);
    const byName = node.name === "shadowRoot";
    const variable = binding(context, node);
    if (!variable) return byName;
    if (variable.defs.length !== 1) return false;
    const def = variable.defs[0]!;
    const annotation =
      "typeAnnotation" in def.name && def.name.typeAnnotation
        ? def.name.typeAnnotation.typeAnnotation
        : undefined;
    if (annotation) {
      return (
        annotation.type === "TSTypeReference" &&
        annotation.typeName.type === "Identifier" &&
        annotation.typeName.name === "ShadowRoot"
      );
    }
    if (
      def.type !== "Variable" ||
      def.node.type !== "VariableDeclarator" ||
      def.node.id !== def.name
    ) {
      return byName;
    }
    const writes = variable.references.filter((ref) => ref.writeExpr);
    if (!writes.length) return byName;
    const holds = (value: Node) => isInShadowRoot(value, seen) || (byName && !isInDocument(value));
    if (def.parent?.type === "VariableDeclaration" && def.parent.kind === "const") {
      return def.node.init !== null && holds(def.node.init);
    }
    return writes.every((ref) => ref.writeExpr !== null && holds(ref.writeExpr));
  }

  function isInFrameDocument(node: Node, seen = new Set<Node>()): boolean {
    node = unwrapAssertion(node);
    if (node.type === "ChainExpression") return isInFrameDocument(node.expression, seen);
    if (node.type === "MemberExpression") {
      const name = memberName(node);
      if (name === "contentDocument" || isFrameWindowDocument(node)) return true;
      if (!name || OTHER_WINDOW_PROPERTIES.has(name) || WINDOW_DOCUMENT_PROPERTIES.has(name))
        return false;
      return isInFrameDocument(node.object, seen);
    }
    if (node.type === "CallExpression") {
      const callee = unwrapAssertion(node.callee);
      return callee.type === "MemberExpression" && isInFrameDocument(callee.object, seen);
    }
    if (node.type !== "Identifier" || seen.has(node)) return false;
    seen.add(node);
    const variable = binding(context, node);
    const def = variable?.defs.length === 1 ? variable.defs[0] : undefined;
    return (
      def?.type === "Variable" &&
      def.node.type === "VariableDeclarator" &&
      def.node.id === def.name &&
      def.parent?.type === "VariableDeclaration" &&
      def.parent.kind === "const" &&
      def.node.init !== null &&
      isInFrameDocument(def.node.init, seen)
    );
  }

  function isInOwnStyleScope(node: Node) {
    return isInShadowRoot(node) || isInFrameDocument(node);
  }

  function insertionTargets(call: ESTree.CallExpression) {
    let node: Node = call;
    while (
      node.parent?.type === "TSAsExpression" ||
      node.parent?.type === "TSNonNullExpression" ||
      node.parent?.type === "TSTypeAssertion" ||
      node.parent?.type === "TSSatisfiesExpression"
    ) {
      node = node.parent;
    }
    const direct = insertionTarget(node);
    if (direct) return [direct];
    const declarator = node.parent;
    if (
      declarator?.type !== "VariableDeclarator" ||
      declarator.init !== node ||
      declarator.id.type !== "Identifier" ||
      declarator.parent.type !== "VariableDeclaration" ||
      declarator.parent.kind !== "const"
    ) {
      return [];
    }
    const variable = binding(context, declarator.id);
    if (!variable) return [];
    const targets: Node[] = [];
    for (const ref of variable.references) {
      const target = insertionTarget(ref.identifier);
      if (target) targets.push(target);
    }
    return targets;
  }

  function forbiddenGlobalCreateEl(node: ESTree.CallExpression) {
    if (node.callee.type !== "Identifier" || node.callee.name !== "createEl") return undefined;
    const variable = binding(context, node.callee);
    if (variable?.defs.some((def) => !isAmbient(def.node))) return undefined;
    return forbiddenTag(node.arguments[0]);
  }

  return {
    CallExpression(node) {
      const createElement = forbiddenCreateElement(node);
      const element = createElement ?? forbiddenCreateEl(node) ?? forbiddenGlobalCreateEl(node);
      if (!element) return;
      const receiver =
        node.callee.type === "MemberExpression" && !createElement ? node.callee.object : undefined;
      const targets = insertionTargets(node);
      const intoOwnScope = targets.every(isInOwnStyleScope);
      if (intoOwnScope && ((receiver && isInOwnStyleScope(receiver)) || targets.length > 0)) return;
      context.report({
        node,
        message: `Creating and attaching "${element}" elements is not allowed. For loading CSS, use a "styles.css" file instead, which Obsidian loads for you.`,
      });
    },
  };
}
