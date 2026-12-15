import type { Context, ESTree, Scope } from "@oxlint/plugins";

export type Node = ESTree.Node;

export function binding(context: Context, id: Extract<Node, { type: "Identifier" }>) {
  for (let scope: Scope | null = context.sourceCode.getScope(id); scope; scope = scope.upper) {
    const variable = scope.set.get(id.name);
    if (variable) return variable;
  }
}

export function stringValue(node: Node | null | undefined) {
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral" && !node.expressions.length)
    return node.quasis[0]?.value.cooked ?? undefined;
}

export function keyName(
  node: Extract<Node, { type: "Property" }> | ESTree.MethodDefinition | ESTree.PropertyDefinition,
) {
  return !node.computed && node.key.type === "Identifier" ? node.key.name : stringValue(node.key);
}

export function methodName(callee: Node) {
  if (callee.type === "MemberExpression" && callee.property.type === "Identifier")
    return callee.property.name;
  return "";
}
