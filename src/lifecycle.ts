import type { Context, Visitor } from "@oxlint/plugins";
import type { Node } from "./ast";
import { binding, isGlobalIdentifier, keyName, methodName, stringValue } from "./ast";

function extendsObsidianClass(
  context: Context,
  klass: Node | null,
  name: "Plugin" | "PluginSettingTab",
) {
  const seen = new Set<Node>();
  while (
    (klass?.type === "ClassDeclaration" || klass?.type === "ClassExpression") &&
    klass.superClass &&
    !seen.has(klass)
  ) {
    seen.add(klass);
    const base = klass.superClass;
    const namespace = base.type === "MemberExpression" && methodName(base) === name;
    const id = namespace ? base.object : base;
    if (id.type !== "Identifier") return false;
    const defs = binding(context, id)?.defs;
    // Settings tabs may also use the ambient API or a bare global base class.
    if (!namespace && name === "PluginSettingTab" && id.name === name && !defs?.length) return true;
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
            node.importKind !== "type" &&
            (node.imported.type === "Identifier" ? node.imported.name : node.imported.value) ===
              name;
    }
    if (
      node.type === "VariableDeclarator" &&
      node.init?.type === "CallExpression" &&
      isGlobalIdentifier(context, node.init.callee, "require") &&
      stringValue(node.init.arguments[0]) === "obsidian"
    ) {
      const property = defs[0]!.name.parent;
      return namespace
        ? node.id.type === "Identifier"
        : property.type === "Property" && property.parent === node.id && keyName(property) === name;
    }
    if (namespace) return false;
    if (node.type === "ClassDeclaration") {
      if (node.declare && name === "PluginSettingTab" && id.name === name) return true;
      klass = node;
    } else if (node.type === "VariableDeclarator" && node.init?.type === "ClassExpression")
      klass = node.init;
    else return false;
  }
  return false;
}

export function detachLeaves(context: Context): Visitor {
  return {
    MethodDefinition(node) {
      if (
        keyName(node) !== "onunload" ||
        !extendsObsidianClass(context, node.parent.parent, "Plugin")
      )
        return;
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

// Arrows inherit the tab's this. Ordinary callbacks and static members do not.
function tabThis(context: Context, node: Node | undefined | null) {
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
          extendsObsidianClass(context, method.parent.parent, "PluginSettingTab")
        );
      }
      case "PropertyDefinition":
        return (
          parent.value === child &&
          !parent.static &&
          extendsObsidianClass(context, parent.parent.parent, "PluginSettingTab")
        );
      case "FunctionDeclaration":
      case "StaticBlock":
      case "ClassBody":
        return false;
    }
  }
  return false;
}

function tabContainer(context: Context, node: Node | undefined | null) {
  return (
    node?.type === "MemberExpression" &&
    !node.optional &&
    methodName(node) === "containerEl" &&
    tabThis(context, node.object)
  );
}

export function isContainer(context: Context, node: Node) {
  while (node.type === "TSNonNullExpression") node = node.expression;
  if (tabContainer(context, node)) return true;
  if (node.type !== "Identifier") return false;
  const variable = binding(context, node);
  if (variable?.defs.length !== 1 || variable.references.some((ref) => ref.isWrite() && !ref.init))
    return false;
  const { type, name, node: declaration } = variable.defs[0]!;
  if (type === "Parameter") return node.name === "containerEl" && name.parent.type !== "Property";
  if (type !== "Variable" || declaration.type !== "VariableDeclarator") return false;
  if (declaration.id === name) return tabContainer(context, declaration.init);
  const property = name.parent;
  return (
    declaration.id.type === "ObjectPattern" &&
    property.type === "Property" &&
    property.parent === declaration.id &&
    property.value === name &&
    keyName(property) === "containerEl" &&
    tabThis(context, declaration.init)
  );
}

export function inSettingsTab(context: Context, node: Node) {
  for (let current = node.parent; current; current = current.parent) {
    if (current.type === "ClassDeclaration" || current.type === "ClassExpression")
      return extendsObsidianClass(context, current, "PluginSettingTab");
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
        inSettingsTab(context, node) &&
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
