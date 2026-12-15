import type { Context, Visitor } from "@oxlint/plugins";
import type { Node } from "./ast";
import { binding, keyName, methodName } from "./ast";

// Follow only local class definitions and imports from Obsidian. A component
// can detach its own leaves while the plugin itself remains loaded.
function isPlugin(context: Context, klass: Node | null) {
  const seen = new Set();
  while (
    (klass?.type === "ClassDeclaration" || klass?.type === "ClassExpression") &&
    klass.superClass &&
    !seen.has(klass)
  ) {
    seen.add(klass);
    const base = klass.superClass;
    const namespace =
      base.type === "MemberExpression" && methodName(base) === "Plugin" && !base.computed;
    const id = namespace ? base.object : base;
    if (id.type !== "Identifier") return false;
    const defs = binding(context, id)?.defs;
    if (defs?.length !== 1) return false;
    const { node, parent } = defs[0]!;
    if (
      parent?.type === "ImportDeclaration" &&
      parent.source.value === "obsidian" &&
      parent.importKind !== "type"
    ) {
      return namespace
        ? node.type === "ImportNamespaceSpecifier"
        : node.type === "ImportSpecifier" &&
            (node.imported.type === "Identifier" ? node.imported.name : node.imported.value) ===
              "Plugin";
    }
    if (namespace) return false;
    if (node.type === "ClassDeclaration") klass = node;
    else if (node.type === "VariableDeclarator" && node.init?.type === "ClassExpression")
      klass = node.init;
    else return false;
  }
  return false;
}

export function detachLeaves(context: Context): Visitor {
  return {
    MethodDefinition(node) {
      if (keyName(node) !== "onunload" || !isPlugin(context, node.parent.parent)) return;
      for (const statement of node.value.body?.body ?? []) {
        if (statement.type !== "ExpressionStatement") continue;
        const call = statement.expression;
        if (call.type === "CallExpression" && methodName(call.callee) === "detachLeavesOfType") {
          context.report({
            node,
            message:
              "Don't detach leaves in onunload, as that will reset the leaf to it's default location when the plugin is loaded, even if the user has moved it to a different location.",
          });
        }
      }
    },
  };
}

function isTab(node: Node | null) {
  return (
    (node?.type === "ClassDeclaration" || node?.type === "ClassExpression") &&
    node.superClass?.type === "Identifier" &&
    node.superClass.name === "PluginSettingTab"
  );
}

// Arrows inherit the tab's this. Ordinary callbacks and static members do not.
function tabThis(node: Node | undefined | null) {
  if (node?.type !== "ThisExpression") return false;
  for (let child: Node = node; child.parent; child = child.parent) {
    const parent: Node = child.parent;
    switch (parent.type) {
      case "FunctionExpression": {
        const method = parent.parent;
        return (
          method.type === "MethodDefinition" &&
          method.value === parent &&
          !method.static &&
          isTab(method.parent.parent)
        );
      }
      case "PropertyDefinition":
        return parent.value === child && !parent.static && isTab(parent.parent.parent);
      case "FunctionDeclaration":
      case "StaticBlock":
      case "ClassBody":
        return false;
    }
  }
  return false;
}

function tabContainer(node: Node | undefined | null) {
  return (
    node?.type === "MemberExpression" &&
    !node.computed &&
    !node.optional &&
    methodName(node) === "containerEl" &&
    tabThis(node.object)
  );
}

export function isContainer(context: Context, node: Node) {
  while (node.type === "TSNonNullExpression") node = node.expression;
  if (tabContainer(node)) return true;
  if (node.type !== "Identifier") return false;
  const variable = binding(context, node);
  if (variable?.defs.length !== 1 || variable.references.some((ref) => ref.isWrite() && !ref.init))
    return false;
  const { type, name, node: declaration } = variable.defs[0]!;
  if (type === "Parameter") return node.name === "containerEl" && name.parent.type !== "Property";
  if (type !== "Variable" || declaration.type !== "VariableDeclarator") return false;
  if (declaration.id === name) return tabContainer(declaration.init);
  const property = name.parent;
  return (
    declaration.id.type === "ObjectPattern" &&
    property.type === "Property" &&
    property.parent === declaration.id &&
    property.value === name &&
    !property.computed &&
    keyName(property) === "containerEl" &&
    tabThis(declaration.init)
  );
}

export function inSettingsTab(node: Node) {
  for (let current = node.parent; current; current = current.parent) {
    if (current.type === "ClassDeclaration" || current.type === "ClassExpression")
      return isTab(current);
  }
  return false;
}

export function noManualHeadings(context: Context): Visitor {
  return {
    CallExpression(node) {
      const tag = node.arguments[0];
      if (
        node.callee.type === "MemberExpression" &&
        methodName(node.callee) === "createEl" &&
        tag?.type === "Literal" &&
        typeof tag.value === "string" &&
        /^h[1-6]$/.test(tag.value) &&
        inSettingsTab(node) &&
        isContainer(context, node.callee.object)
      ) {
        context.report({
          node,
          message:
            "For a consistent UI use `new Setting(containerEl).setName(...).setHeading()` instead of creating HTML heading elements directly.",
        });
      }
    },
  };
}
