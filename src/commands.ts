import type { Context, ESTree, Visitor, VisitorWithHooks } from "@oxlint/plugins";
import type { Node } from "./ast";
import { binding, initializer, keyName, methodName, unwrapAssertion } from "./ast";
import { pluginName } from "./manifest";

function isCommandProperty(
  prop: ESTree.ObjectPropertyKind,
  name: string,
): prop is Extract<ESTree.ObjectPropertyKind, { type: "Property" }> {
  return prop.type === "Property" && keyName(prop) === name;
}

// Only punctuation proves that a leading plugin name is a label. "Zoom in" and
// "Fit Sync" may use the same word as an ordinary part of the command.
function labelPattern(name: string) {
  if (!name.trim()) return null;
  const label = name
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/gu, "\\s+");
  return new RegExp(
    String.raw`^\s*(?:${label}(?:\s*[:|—]|\s+[-–/>](?:\s|$))|\[${label}\]|\(${label}\))`,
    "iu",
  );
}

export function commandName(context: Context): VisitorWithHooks {
  let pattern: RegExp | null | undefined;
  return {
    before() {
      pattern = undefined;
    },
    CallExpression({ callee, arguments: [command] }) {
      if (methodName(callee) !== "addCommand" || command?.type !== "ObjectExpression") return;
      if (pattern === undefined) pattern = labelPattern(pluginName(context));
      if (!pattern) return;
      for (const prop of command.properties) {
        if (
          !isCommandProperty(prop, "name") ||
          prop.value.type !== "Literal" ||
          typeof prop.value.value !== "string"
        )
          continue;
        if (!pattern.test(prop.value.value)) continue;
        context.report({
          node: prop,
          message:
            "The command name should not include the plugin name, the plugin name is already shown next to the command name in the UI.",
        });
      }
    },
  };
}

// Report only bindings visible in this file. An imported or computed value may be empty.
function bindsHotkey(context: Context, node: Node, seen = new Set<Node>()): boolean {
  node = unwrapAssertion(node);
  if (seen.has(node)) return false;
  seen.add(node);
  switch (node.type) {
    case "ArrayExpression":
      return node.elements.some(
        (item) =>
          item !== null &&
          (item.type !== "SpreadElement" || bindsHotkey(context, item.argument, seen)),
      );
    case "ConditionalExpression":
      return (
        bindsHotkey(context, node.consequent, seen) || bindsHotkey(context, node.alternate, seen)
      );
    case "LogicalExpression":
      return bindsHotkey(context, node.left, seen) || bindsHotkey(context, node.right, seen);
    case "Identifier": {
      const init = initializer(binding(context, node));
      return !!init && bindsHotkey(context, init, seen);
    }
  }
  return false;
}

export function noDefaultHotkeys(context: Context): Visitor {
  return {
    CallExpression({ callee, arguments: [command] }) {
      if (methodName(callee) !== "addCommand" || command?.type !== "ObjectExpression") return;
      for (const prop of command.properties) {
        if (isCommandProperty(prop, "hotkeys") && bindsHotkey(context, prop.value)) {
          context.report({
            node: prop,
            message:
              "Don't provide a default hotkey, as they might conflict with other hotkeys the user has already set, or that are included with Obsidian by default.",
          });
        }
      }
    },
  };
}
