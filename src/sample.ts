import type { Context, ESTree, Visitor } from "@oxlint/plugins";
import type { Node } from "./ast";

// --- no-sample-code ---

const SAMPLE_DOCUMENTS = new Set(["document", "activeDocument"]);

function isSideEffectFree(node: Node): boolean {
  switch (node.type) {
    case "Literal":
    case "Identifier":
    case "ThisExpression":
      return true;
    case "TemplateLiteral":
      return node.expressions.every(isSideEffectFree);
    case "MemberExpression":
      return isSideEffectFree(node.object) && (!node.computed || isSideEffectFree(node.property));
    case "BinaryExpression":
    case "LogicalExpression":
      return isSideEffectFree(node.left) && isSideEffectFree(node.right);
    case "ConditionalExpression":
      return (
        isSideEffectFree(node.test) &&
        isSideEffectFree(node.consequent) &&
        isSideEffectFree(node.alternate)
      );
    case "UnaryExpression":
      return node.operator !== "delete" && isSideEffectFree(node.argument);
    case "ObjectExpression":
      return node.properties.every(
        (prop) =>
          prop.type === "Property" &&
          prop.kind === "init" &&
          (!prop.computed || isSideEffectFree(prop.key)) &&
          isSideEffectFree(prop.value),
      );
    case "TSAsExpression":
    case "TSNonNullExpression":
    case "TSSatisfiesExpression":
    case "TSTypeAssertion":
      return isSideEffectFree(node.expression);
    default:
      return false;
  }
}

function isSampleLog(node: Node, label: string) {
  if (
    node.type !== "CallExpression" ||
    node.callee.type !== "MemberExpression" ||
    node.callee.computed ||
    node.callee.object.type !== "Identifier" ||
    node.callee.object.name !== "console" ||
    node.callee.property.type !== "Identifier" ||
    node.callee.property.name !== "log"
  ) {
    return false;
  }
  const [first, ...rest] = node.arguments;
  return first?.type === "Literal" && first.value === label && rest.every(isSideEffectFree);
}

function isSampleNotice(node: Node) {
  const first = node.type === "NewExpression" ? node.arguments[0] : undefined;
  return (
    node.type === "NewExpression" &&
    node.callee.type === "Identifier" &&
    node.callee.name === "Notice" &&
    node.arguments.length === 1 &&
    first?.type === "Literal" &&
    first.value === "Click"
  );
}

function isSampleIntervalCall(node: ESTree.CallExpression) {
  if (
    node.callee.type !== "MemberExpression" ||
    node.callee.object.type !== "ThisExpression" ||
    node.callee.property.type !== "Identifier" ||
    node.callee.property.name !== "registerInterval"
  ) {
    return false;
  }
  const call = node.arguments[0];
  if (
    call?.type !== "CallExpression" ||
    call.callee.type !== "MemberExpression" ||
    call.callee.object.type !== "Identifier" ||
    call.callee.object.name !== "window" ||
    call.callee.property.type !== "Identifier" ||
    call.callee.property.name !== "setInterval"
  ) {
    return false;
  }
  const callback = call.arguments[0];
  return callback?.type === "ArrowFunctionExpression" && isSampleLog(callback.body, "setInterval");
}

function isSampleDomEventCall(node: ESTree.CallExpression) {
  if (
    node.callee.type !== "MemberExpression" ||
    node.callee.object.type !== "ThisExpression" ||
    node.callee.property.type !== "Identifier" ||
    node.callee.property.name !== "registerDomEvent"
  ) {
    return false;
  }
  const target = node.arguments[0];
  const event = node.arguments[1];
  const callback = node.arguments[2];
  if (
    target?.type !== "Identifier" ||
    !SAMPLE_DOCUMENTS.has(target.name) ||
    event?.type !== "Literal" ||
    event.value !== "click" ||
    callback?.type !== "ArrowFunctionExpression" ||
    callback.body.type !== "BlockStatement" ||
    callback.body.body.length !== 1
  ) {
    return false;
  }
  const statement = callback.body.body[0]!;
  return (
    statement.type === "ExpressionStatement" &&
    (isSampleLog(statement.expression, "click") || isSampleNotice(statement.expression))
  );
}

export function noSampleCode(context: Context): Visitor {
  return {
    CallExpression(node) {
      if (isSampleIntervalCall(node)) {
        context.report({
          node,
          message: "Remove the sample `registerInterval` call from the plugin template.",
        });
      } else if (isSampleDomEventCall(node)) {
        context.report({
          node,
          message: "Remove the sample `registerDomEvent` call from the plugin template.",
        });
      }
    },
  };
}

// --- sample-names ---

const SAMPLE_TYPE_NAMES = new Set([
  "MyPlugin",
  "MyPluginSettings",
  "SampleSettingTab",
  "SampleModal",
]);
const SAMPLE_SETTING_NAMES = new Set(["mySetting"]);

export function sampleNames(context: Context): Visitor {
  function checkName(id: Extract<Node, { type: "Identifier" }> | null | undefined) {
    if (id && SAMPLE_TYPE_NAMES.has(id.name)) {
      context.report({ node: id, message: "Rename the sample classes." });
    }
  }
  return {
    TSInterfaceDeclaration(node) {
      checkName(node.id);
    },
    TSTypeAliasDeclaration(node) {
      checkName(node.id);
    },
    ClassDeclaration(node) {
      checkName(node.id);
    },
    ClassExpression(node) {
      const parent = node.parent;
      if (
        parent.type === "VariableDeclarator" &&
        parent.init === node &&
        parent.id.type === "Identifier"
      ) {
        checkName(parent.id);
      }
      checkName(node.id);
    },
    TSPropertySignature(node) {
      if (node.computed) return;
      const name =
        node.key.type === "Identifier"
          ? node.key.name
          : node.key.type === "Literal"
            ? node.key.value
            : undefined;
      if (typeof name === "string" && SAMPLE_SETTING_NAMES.has(name)) {
        context.report({ node: node.key, message: `Rename the sample setting '${name}'.` });
      }
    },
  };
}
