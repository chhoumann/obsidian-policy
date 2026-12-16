import type { Context, ESTree, Visitor, VisitorWithHooks } from "@oxlint/plugins";
import type { Node } from "./ast";
import { methodName } from "./ast";
import { pluginName } from "./manifest";

function isCommandProperty(
  prop: ESTree.ObjectPropertyKind,
  name: string,
): prop is Extract<ESTree.ObjectPropertyKind, { type: "Property" }> {
  if (prop.type !== "Property") return false;
  const key = prop.key;
  if (key.type === "Literal") return key.value === name;
  return !prop.computed && key.type === "Identifier" && key.name === name;
}

function labelPattern(name: string) {
  if (!name.trim()) return null;
  const phrase = name
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/gu, "\\s+");
  const word = String.raw`[\p{L}\p{N}\p{M}]`;
  return new RegExp(`(?<!${word})${phrase}(?!${word})`, "giu");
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
        const name = prop.value.value;
        const [first, second] = name.matchAll(pattern);
        if (!first) continue;
        // A leading word in a sentence ("Zoom in") is not a label.
        if (!second && first.index === 0 && /^\s+\p{Ll}/u.test(name.slice(first[0].length)))
          continue;
        context.report({
          node: prop,
          message:
            "The command name should not include the plugin name, the plugin name is already shown next to the command name in the UI.",
        });
      }
    },
  };
}

function isEmptyArray(node: Node) {
  let current = node;
  while (
    current.type === "TSAsExpression" ||
    current.type === "TSSatisfiesExpression" ||
    current.type === "TSTypeAssertion"
  ) {
    current = current.expression;
  }
  return current.type === "ArrayExpression" && current.elements.length === 0;
}

export function noDefaultHotkeys(context: Context): Visitor {
  return {
    CallExpression({ callee, arguments: [command] }) {
      if (methodName(callee) !== "addCommand" || command?.type !== "ObjectExpression") return;
      for (const prop of command.properties) {
        if (isCommandProperty(prop, "hotkeys") && !isEmptyArray(prop.value)) {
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
