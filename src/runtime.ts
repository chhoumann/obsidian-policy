import type { Context, Visitor, VisitorWithHooks } from "@oxlint/plugins";
import { binding, isFunction, propertyName, type Node } from "./ast";
import { supportsMinAppVersion } from "./manifest";

// --- platform ---

const BANNED_NAVIGATOR_PROPS = new Set(["userAgent", "platform"]);
const PLATFORM_MESSAGE =
  "Avoid using the navigator API to detect the operating system. Use the Platform API instead.";

export function platform(context: Context): Visitor {
  return {
    MemberExpression(node) {
      const name = propertyName(node);
      if (!name || !BANNED_NAVIGATOR_PROPS.has(name)) return;
      const { object } = node;
      if (
        object.type === "Identifier" &&
        object.name === "navigator" &&
        !binding(context, object)?.defs.length
      ) {
        context.report({ node, message: PLATFORM_MESSAGE });
        return;
      }
      if (
        object.type === "MemberExpression" &&
        object.object.type === "Identifier" &&
        object.object.name === "window" &&
        !binding(context, object.object)?.defs.length &&
        propertyName(object) === "navigator"
      ) {
        context.report({ node, message: PLATFORM_MESSAGE });
      }
    },
  };
}

// --- prefer-get-language ---

const GET_LANGUAGE_SINCE = "1.8.7";
const I18NEXT_DETECTOR = "i18next-browser-languagedetector";
const I18NEXT_MESSAGE =
  "Use Obsidian's 'getLanguage()' instead of 'i18next-browser-languagedetector' to detect the user's language.";
const LOCAL_STORAGE_MESSAGE =
  "Use Obsidian's 'getLanguage()' instead of 'localStorage.getItem(\"language\")' to detect the user's language.";

export function preferGetLanguage(context: Context): VisitorWithHooks {
  return {
    before() {
      return supportsMinAppVersion(context, GET_LANGUAGE_SINCE) !== false;
    },
    CallExpression(node) {
      const { callee } = node;
      if (
        callee.type === "Identifier" &&
        callee.name === "require" &&
        node.arguments[0]?.type === "Literal" &&
        node.arguments[0].value === I18NEXT_DETECTOR
      ) {
        context.report({ node, message: I18NEXT_MESSAGE });
        return;
      }
      if (callee.type !== "MemberExpression" || propertyName(callee) !== "getItem") return;
      const first = node.arguments[0];
      if (first?.type !== "Literal" || first.value !== "language") return;
      const obj = callee.object;
      if (
        (obj.type === "Identifier" && obj.name === "localStorage") ||
        (obj.type === "MemberExpression" && propertyName(obj) === "localStorage")
      ) {
        context.report({ node, message: LOCAL_STORAGE_MESSAGE });
      }
    },
    ImportDeclaration(node) {
      if (node.source.value === I18NEXT_DETECTOR) {
        context.report({ node, message: I18NEXT_MESSAGE });
      }
    },
  };
}

// --- object-assign ---

const NOT_DEFAULTS = new Set(["default", "defaultView"]);

function targetName(node: Node) {
  if (node.type === "Identifier") return node.name;
  if (node.type !== "MemberExpression") return null;
  if (!node.computed) {
    return node.property.type === "Identifier" || node.property.type === "PrivateIdentifier"
      ? node.property.name
      : null;
  }
  return node.property.type === "Literal" && typeof node.property.value === "string"
    ? node.property.value
    : null;
}

function isDefaultsName(name: string | null) {
  return name !== null && !NOT_DEFAULTS.has(name) && name.toLowerCase().includes("default");
}

function isFreshLocalObject(context: Context, target: Node) {
  if (target.type !== "Identifier") return false;
  const scope = context.sourceCode.getScope(target);
  const variable = binding(context, target);
  const def = variable?.defs.length === 1 ? variable.defs[0] : undefined;
  if (
    !variable ||
    def?.node.type !== "VariableDeclarator" ||
    def.node.id !== def.name ||
    !isFunction(variable.scope.variableScope.block) ||
    variable.scope.variableScope !== scope.variableScope
  ) {
    return false;
  }
  const init = def.node.init;
  return (
    init?.type === "NewExpression" ||
    init?.type === "ObjectExpression" ||
    init?.type === "ArrayExpression" ||
    (init?.type === "CallExpression" &&
      init.callee.type === "Identifier" &&
      init.callee.name === "structuredClone")
  );
}

export function objectAssign(context: Context): Visitor {
  return {
    CallExpression(node) {
      const [target, source] = node.arguments;
      if (
        node.callee.type === "MemberExpression" &&
        !node.callee.computed &&
        node.callee.object.type === "Identifier" &&
        node.callee.object.name === "Object" &&
        node.callee.property.type === "Identifier" &&
        node.callee.property.name === "assign" &&
        node.arguments.length === 2 &&
        target &&
        source &&
        source.type !== "ObjectExpression" &&
        isDefaultsName(targetName(target)) &&
        !isFreshLocalObject(context, target)
      ) {
        context.report({
          node,
          message:
            "Using `Object.assign` with an non-empty target object can lead to unexpected behaviour as it will overwrite the  target object.",
        });
      }
    },
  };
}
