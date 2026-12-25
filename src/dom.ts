import type { Context, ESTree } from "@oxlint/plugins";
import { binding, initializer, isGlobalIdentifier, keyName, methodName, type Node } from "./ast";
import { isDocument } from "./elements";

const DOM_TYPE = /^(?:(?:HTML|SVG|MathML)\w*)?Element$/;
const DOCUMENT_ELEMENTS = new Set(["activeElement", "body", "documentElement", "head"]);
const ELEMENT_PROPERTIES = new Set([
  "firstElementChild",
  "lastElementChild",
  "nextElementSibling",
  "parentElement",
  "previousElementSibling",
]);
const OBSIDIAN_CREATORS = ["createDiv", "createEl", "createSpan", "createSvg"];
const ELEMENT_METHODS = new Set([
  ...OBSIDIAN_CREATORS,
  "addRibbonIcon",
  "addStatusBarItem",
  "closest",
  "getElementById",
  "querySelector",
]);

// Obsidian names its element properties and parameters el, containerEl, buttonEl and so on.
function hasElementName(name: string) {
  return name === "el" || name === "element" || name.endsWith("El");
}

// undefined means the type says nothing, as with a missing annotation or any.
function isElementType(
  context: Context,
  type: ESTree.TSType | null | undefined,
): boolean | undefined {
  if (!type || type.type === "TSAnyKeyword" || type.type === "TSUnknownKeyword") return;
  if (type.type === "TSUnionType" || type.type === "TSIntersectionType")
    return type.types.some((part) => isElementType(context, part));
  return (
    type.type === "TSTypeReference" &&
    type.typeName.type === "Identifier" &&
    DOM_TYPE.test(type.typeName.name) &&
    !binding(context, type.typeName)?.defs.length
  );
}

// The declaration of this.name in the class around node.
function field(node: Node, name: string) {
  let current: Node | null = node;
  while (current && current.type !== "ClassBody") current = current.parent;
  for (const member of current?.body ?? []) {
    if (member.type === "PropertyDefinition" && !member.static && keyName(member) === name)
      return member;
  }
}

function resolveElement(context: Context, node: Node, seen: Set<Node>): boolean | undefined {
  if (seen.has(node)) return;
  seen.add(node);
  const resolve = (next: Node) => resolveElement(context, next, seen);
  switch (node.type) {
    case "TSAsExpression":
    case "TSTypeAssertion":
      return isElementType(context, node.typeAnnotation) ?? resolve(node.expression);
    case "TSNonNullExpression":
    case "TSSatisfiesExpression":
    case "ChainExpression":
      return resolve(node.expression);
    case "ArrayExpression":
    case "NewExpression":
    case "ObjectExpression":
      return false;
    case "Literal":
      return node.raw === "null" ? undefined : false;
    case "Identifier": {
      const variable = binding(context, node);
      const name = variable?.defs.length === 1 ? variable.defs[0]!.name : undefined;
      const annotation =
        name && "typeAnnotation" in name ? name.typeAnnotation?.typeAnnotation : undefined;
      const init = initializer(variable);
      return (
        isElementType(context, annotation) ??
        (init && resolve(init)) ??
        (hasElementName(node.name) || undefined)
      );
    }
    case "MemberExpression": {
      const name = methodName(node);
      if (node.object.type === "ThisExpression") {
        const member = field(node, name);
        const known =
          isElementType(context, member?.typeAnnotation?.typeAnnotation) ??
          (member?.value ? resolve(member.value) : undefined);
        if (known !== undefined) return known;
      }
      if (DOCUMENT_ELEMENTS.has(name) && isDocument(context, node.object)) return true;
      return ELEMENT_PROPERTIES.has(name) || hasElementName(name) || undefined;
    }
    case "CallExpression": {
      if (node.callee.type !== "MemberExpression")
        return isGlobalIdentifier(context, node.callee, ...OBSIDIAN_CREATORS) || undefined;
      const name = methodName(node.callee);
      if (name === "createElement" || name === "createElementNS")
        return isDocument(context, node.callee.object) || undefined;
      return ELEMENT_METHODS.has(name) || undefined;
    }
  }
}

/** Whether syntax in this file identifies node as a DOM element. */
export function isElement(context: Context, node: Node) {
  return resolveElement(context, node, new Set()) === true;
}
