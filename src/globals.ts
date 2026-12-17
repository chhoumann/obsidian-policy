import type { Context, Visitor } from "@oxlint/plugins";
import { isGlobalIdentifier, methodName } from "./ast";

export function noGlobalThis(context: Context): Visitor {
  return {
    Identifier(node) {
      if (isGlobalIdentifier(context, node, "globalThis", "global"))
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
          isGlobalIdentifier(context, callee)
        ) {
          context.report({
            node: callee,
            message: `Use 'window.${name}()' instead of '${name}()' for popout window compatibility.`,
          });
        }
      } else if (
        callee.type === "MemberExpression" &&
        isGlobalIdentifier(context, callee.object, "activeWindow")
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
