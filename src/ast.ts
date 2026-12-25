import type { Context, ESTree, Reference, Scope, Variable } from "@oxlint/plugins";

export type Node = ESTree.Node;

export function binding(context: Context, id: Extract<Node, { type: "Identifier" }>) {
  for (let scope: Scope | null = context.sourceCode.getScope(id); scope; scope = scope.upper) {
    const variable = scope.set.get(id.name);
    if (variable) return variable;
  }
}

/** The value of a variable that is initialized once and never reassigned. */
export function initializer(variable: Variable | undefined) {
  const def = variable?.defs.length === 1 ? variable.defs[0]! : undefined;
  if (
    def?.node.type !== "VariableDeclarator" ||
    def.node.id !== def.name ||
    variable!.references.some((ref) => ref.isWrite() && !ref.init)
  )
    return;
  return def.node.init ?? undefined;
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
  return callee.type === "MemberExpression" ? (propertyName(callee) ?? "") : "";
}

export function propertyName(node: ESTree.MemberExpression) {
  if (!node.computed) return node.property.type === "Identifier" ? node.property.name : undefined;
  return stringValue(node.property);
}

export function unwrapAssertion(node: Node): Node {
  while (
    node.type === "TSAsExpression" ||
    node.type === "TSNonNullExpression" ||
    node.type === "TSSatisfiesExpression" ||
    node.type === "TSTypeAssertion"
  ) {
    node = node.expression;
  }
  return node;
}

export function isFunction(node: Node) {
  return (
    node.type === "FunctionDeclaration" ||
    node.type === "FunctionExpression" ||
    node.type === "ArrowFunctionExpression"
  );
}

// Oxlint resolves references in value space, including through type-only
// bindings. Index once per scope so large files don't require repeated scans.
const references = new WeakMap<Scope, Map<Node, Reference>>();

export function isGlobalIdentifier(
  context: Context,
  node: Node | null | undefined,
  ...names: string[]
) {
  if (node?.type !== "Identifier" || (names.length && !names.includes(node.name))) return false;
  const scope = context.sourceCode.getScope(node);
  let index = references.get(scope);
  if (!index) {
    index = new Map(scope.references.map((ref) => [ref.identifier, ref]));
    references.set(scope, index);
  }
  const ref = index.get(node);
  if (!ref || ref.init || ("isValueReference" in ref && !ref.isValueReference)) return false;
  if (node.parent.type === "UnaryExpression" && node.parent.operator === "typeof") return false;
  // Type queries reference values even though they never execute.
  for (let parent: Node | null = node.parent; parent; parent = parent.parent) {
    if (parent.type === "TSTypeQuery" || ("declare" in parent && parent.declare)) return false;
  }
  return !ref.resolved?.defs.some((def) => {
    if ("isVariableDefinition" in def && !def.isVariableDefinition) return false;
    const { node, parent } = def;
    if (parent?.type === "ImportDeclaration")
      return (
        parent.importKind !== "type" &&
        !(node.type === "ImportSpecifier" && node.importKind === "type")
      );
    return (
      !("declare" in node && node.declare) && !(parent && "declare" in parent && parent.declare)
    );
  });
}
