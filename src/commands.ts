import type { Context, VisitorWithHooks } from "@oxlint/plugins";
import { methodName } from "./ast";
import { pluginName } from "./manifest";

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
          prop.type !== "Property" ||
          prop.value.type !== "Literal" ||
          typeof prop.value.value !== "string"
        )
          continue;
        const key = prop.key;
        if (
          !(key.type === "Literal"
            ? key.value === "name"
            : !prop.computed && key.type === "Identifier" && key.name === "name")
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
