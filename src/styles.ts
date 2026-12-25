import type { Context, Visitor } from "@oxlint/plugins";
import type { Node } from "./ast";
import { keyName, methodName, propertyName, stringValue, unwrapAssertion } from "./ast";
import { isElement } from "./dom";

function inlineStyle(context: Context, node: Node) {
  node = unwrapAssertion(node);
  return (
    node.type === "MemberExpression" &&
    methodName(node) === "style" &&
    isElement(context, node.object)
  );
}

function fixed(node: Node | undefined) {
  if (node?.type === "Literal" && typeof node.value !== "string") return node.raw !== "null";
  return !!stringValue(node)?.trim();
}

export function noStaticStyles(context: Context): Visitor {
  function report(node: Node, property: string) {
    context.report({
      node,
      message: `Avoid setting styles directly via \`${property}\`. Use CSS classes for better theming and maintainability. Use the \`setCssProps\` function if the CSS properties need to change dynamically.`,
    });
  }
  return {
    AssignmentExpression(node) {
      const { left, right } = node;
      if (left.type !== "MemberExpression" || !inlineStyle(context, left.object) || !fixed(right))
        return;
      const key = propertyName(left);
      if (key === undefined)
        report(node, `element.style[${context.sourceCode.getText(left.property)}]`);
      else if (/^[A-Za-z_$][\w$]*$/.test(key)) report(node, `element.style.${key}`);
      else report(node, `element.style[${JSON.stringify(key)}]`);
    },
    CallExpression(node) {
      if (node.callee.type !== "MemberExpression") return;
      const method = methodName(node.callee);
      const [key, value] = node.arguments;
      if (
        method === "setProperty" &&
        inlineStyle(context, node.callee.object) &&
        !stringValue(key)?.startsWith("--") &&
        fixed(value)
      ) {
        report(node, "element.style.setProperty");
      }
      if (
        method === "setAttribute" &&
        stringValue(key) === "style" &&
        fixed(value) &&
        isElement(context, node.callee.object)
      )
        report(node, "element.setAttribute");
      if (
        (method === "setCssProps" || method === "setCssStyles") &&
        key?.type === "ObjectExpression" &&
        isElement(context, node.callee.object)
      ) {
        const prop = key.properties.find(
          (p) => p.type === "Property" && keyName(p)?.startsWith("--") === false && fixed(p.value),
        );
        if (prop) report(prop, `el.${method}`);
      }
    },
  };
}
