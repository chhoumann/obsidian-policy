import type { Context, Visitor } from "@oxlint/plugins";
import type { Node } from "./ast";
import { binding, methodName } from "./ast";

const types = new Set([
  "TSTypeAnnotation",
  "TSTypeQuery",
  "TSQualifiedName",
  "TSPropertySignature",
  "TSMethodSignature",
  "TSIndexSignature",
  "TSTypeLiteral",
  "TSInterfaceBody",
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
  "TSTypeReference",
  "TSMappedType",
  "TSConditionalType",
  "TSTypeParameterDeclaration",
  "TSTypeParameterInstantiation",
]);

export function isGlobalUse(context: Context, node: Extract<Node, { type: "Identifier" }>) {
  const parent = node.parent;
  if (
    "computed" in parent &&
    !parent.computed &&
    (("property" in parent && parent.property === node) || ("key" in parent && parent.key === node))
  )
    return false;
  if (parent.type === "VariableDeclarator" && parent.id === node) return false;
  if (parent.type === "UnaryExpression" && parent.operator === "typeof") return false;
  for (let current: Node | null = parent; current; current = current.parent) {
    if (types.has(current.type) || (current.type === "TSModuleDeclaration" && current.declare))
      return false;
  }
  return !binding(context, node)?.defs.length;
}

export function noGlobalThis(context: Context): Visitor {
  return {
    Identifier(node) {
      if (node.name !== "globalThis" && node.name !== "global") return;
      const parent = node.parent;
      if (
        parent.type === "TSModuleDeclaration" ||
        ("exported" in parent && parent.exported === node) ||
        (parent.type === "ImportSpecifier" && parent.imported === node && parent.local !== node)
      )
        return;
      if (isGlobalUse(context, node))
        context.report({
          node,
          message: `Avoid using '${node.name}'. Use 'window' or 'activeWindow' for popout window compatibility.`,
        });
    },
  };
}

const timers = new Set(["setTimeout", "clearTimeout", "setInterval", "clearInterval"]);
const animationFrames = new Set(["requestAnimationFrame", "cancelAnimationFrame"]);

export function preferWindowTimers(context: Context): Visitor {
  return {
    CallExpression({ callee }) {
      if (callee.type === "Identifier") {
        const { name } = callee;
        if (
          (timers.has(name) || animationFrames.has(name)) &&
          !binding(context, callee)?.defs.length
        ) {
          context.report({
            node: callee,
            message: `Use 'window.${name}()' instead of '${name}()' for popout window compatibility.`,
          });
        }
      } else if (
        callee.type === "MemberExpression" &&
        callee.object.type === "Identifier" &&
        callee.object.name === "activeWindow"
      ) {
        const name = methodName(callee);
        if (timers.has(name))
          context.report({
            node: callee,
            message: `Use 'window.${name}()' instead of 'activeWindow.${name}()'. Timer functions should use 'window'.`,
          });
      }
    },
  };
}
