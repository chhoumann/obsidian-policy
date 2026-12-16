import type { Context, ESTree, Visitor, VisitorWithHooks } from "@oxlint/plugins";
import { binding, isFunction, propertyName, unwrapAssertion, type Node } from "./ast";
import { supportsMinAppVersion } from "./manifest";

// --- no-tfile-tfolder-cast ---

const BANNED_CAST_TYPES = new Set(["TFile", "TFolder"]);
const ARRAY_TYPES = new Set(["Array", "ReadonlyArray"]);
const ARRAY_SEARCHES = new Set(["find", "findLast", "filter"]);

function findCastTargets(type: ESTree.TSType, found: ESTree.TSTypeReference[]) {
  switch (type.type) {
    case "TSTypeReference": {
      if (type.typeName.type !== "Identifier") return;
      const name = type.typeName.name;
      const params = type.typeArguments?.params ?? [];
      if (BANNED_CAST_TYPES.has(name) && !params.length) {
        found.push(type);
      } else if (ARRAY_TYPES.has(name) && params.length === 1 && params[0]) {
        findCastTargets(params[0], found);
      }
      return;
    }
    case "TSUnionType":
      for (const member of type.types) findCastTargets(member, found);
      return;
    case "TSArrayType":
      findCastTargets(type.elementType, found);
      return;
    case "TSTypeOperator":
      if (type.operator === "readonly") findCastTargets(type.typeAnnotation, found);
      return;
  }
}

function isEmptyValue(node: Node) {
  return (
    (node.type === "Literal" && node.raw === "null") ||
    (node.type === "Identifier" && node.name === "undefined") ||
    (node.type === "ArrayExpression" && !node.elements.length)
  );
}

function conjuncts(node: Node): Node[] {
  return node.type === "LogicalExpression" && node.operator === "&&"
    ? [...conjuncts(node.left), ...conjuncts(node.right)]
    : [node];
}

function isInstanceofTest(node: Node, param: string, name: string) {
  return (
    node.type === "BinaryExpression" &&
    node.operator === "instanceof" &&
    node.left.type === "Identifier" &&
    node.left.name === param &&
    node.right.type === "Identifier" &&
    node.right.name === name
  );
}

function isFoundByInstanceof(expression: Node, name: string) {
  const call = expression.type === "ChainExpression" ? expression.expression : expression;
  if (
    call.type !== "CallExpression" ||
    call.callee.type !== "MemberExpression" ||
    call.callee.computed ||
    call.callee.property.type !== "Identifier" ||
    !ARRAY_SEARCHES.has(call.callee.property.name)
  ) {
    return false;
  }
  const callback = call.arguments[0];
  if (callback?.type !== "ArrowFunctionExpression" && callback?.type !== "FunctionExpression")
    return false;
  const param = callback.params[0];
  if (param?.type !== "Identifier") return false;
  let returned: Node | null | undefined = callback.body;
  if (returned?.type === "BlockStatement") {
    const last = returned.body.length === 1 ? returned.body[0] : undefined;
    returned = last?.type === "ReturnStatement" ? last.argument : undefined;
  }
  return returned
    ? conjuncts(returned).some((test) => isInstanceofTest(test, param.name, name))
    : false;
}

export function noTFileTFolderCast(context: Context): Visitor {
  function check(node: ESTree.TSAsExpression | ESTree.TSTypeAssertion) {
    const found: ESTree.TSTypeReference[] = [];
    findCastTargets(node.typeAnnotation, found);
    if (!found.length) return;
    const names = new Set(
      found.map((ref) => (ref.typeName.type === "Identifier" ? ref.typeName.name : "")),
    );
    // `TFile | TFolder` is what every TAbstractFile is.
    if (names.size > 1) return;
    const first = found[0]!;
    if (first.typeName.type !== "Identifier") return;
    const name = first.typeName.name;
    if (
      (first !== node.typeAnnotation && isEmptyValue(node.expression)) ||
      isFoundByInstanceof(node.expression, name)
    ) {
      return;
    }
    context.report({
      node: first,
      message: `Avoid casting to '${name}'. Use an 'instanceof ${name}' check to safely narrow the type.`,
    });
  }
  return {
    TSAsExpression: check,
    TSTypeAssertion: check,
  };
}

// --- vault/iterate ---

function isNamed(node: ESTree.MemberExpression, name: string) {
  return !node.computed && node.property.type === "Identifier" && node.property.name === name;
}

function isVaultProperty(node: Node) {
  if (node.type === "Identifier") return node.name === "vault";
  return node.type === "MemberExpression" && isNamed(node, "vault");
}

function isWithin(node: Node, container: Node) {
  return node.range[0] >= container.range[0] && node.range[1] <= container.range[1];
}

function getPathBinding(pattern: ESTree.ObjectPattern) {
  for (const prop of pattern.properties) {
    if (
      prop.type === "Property" &&
      !prop.computed &&
      prop.key.type === "Identifier" &&
      prop.key.name === "path" &&
      prop.value.type === "Identifier"
    ) {
      return prop.value;
    }
  }
}

function returnedExpression(fn: ESTree.ArrowFunctionExpression | ESTree.Function) {
  if (!fn.body) return null;
  if (fn.body.type !== "BlockStatement") return fn.body;
  const [statement, ...rest] = fn.body.body;
  return !rest.length && statement?.type === "ReturnStatement" ? statement.argument : null;
}

function findByPathValue(context: Context, predicate: Node) {
  if (
    (predicate.type !== "ArrowFunctionExpression" && predicate.type !== "FunctionExpression") ||
    predicate.async ||
    predicate.generator
  ) {
    return null;
  }
  const file = predicate.params.find(
    (param) => !(param.type === "Identifier" && param.name === "this"),
  );
  if (!file) return null;
  const comparison = returnedExpression(predicate);
  if (
    comparison?.type !== "BinaryExpression" ||
    (comparison.operator !== "===" && comparison.operator !== "==")
  ) {
    return null;
  }
  const variables = context.sourceCode
    .getDeclaredVariables(predicate)
    .filter((v) => v.defs.some((def) => isWithin(def.name, file)));
  let isFilePath: (node: Node) => boolean;
  if (file.type === "Identifier") {
    const variable = variables.find((v) => v.defs.some((def) => def.name === file));
    if (!variable) return null;
    const refs = new Set<Node>(variable.references.map((ref) => ref.identifier));
    isFilePath = (node) => {
      const member = node.type === "ChainExpression" ? node.expression : node;
      return (
        member.type === "MemberExpression" && isNamed(member, "path") && refs.has(member.object)
      );
    };
  } else if (file.type === "ObjectPattern") {
    const bound = getPathBinding(file);
    const variable = bound && variables.find((v) => v.name === bound.name);
    if (!variable) return null;
    const refs = new Set<Node>(variable.references.map((ref) => ref.identifier));
    isFilePath = (node) => refs.has(node);
  } else {
    return null;
  }
  const allRefs = variables.flatMap((v) => v.references.map((ref) => ref.identifier));
  const usesFile = (node: Node) => allRefs.some((ref) => isWithin(ref, node));
  const { left, right } = comparison;
  if (isFilePath(left) && !usesFile(right)) return right;
  return isFilePath(right) && !usesFile(left) ? left : null;
}

export function vaultIterate(context: Context): Visitor {
  return {
    MemberExpression(node) {
      if (
        isNamed(node, "find") &&
        node.object.type === "CallExpression" &&
        node.object.callee.type === "MemberExpression" &&
        isNamed(node.object.callee, "getFiles") &&
        isVaultProperty(node.object.callee.object) &&
        node.parent.type === "CallExpression" &&
        node.parent.callee === node &&
        node.parent.arguments[0] &&
        findByPathValue(context, node.parent.arguments[0])
      ) {
        context.report({
          node,
          message: "Avoid iterating all files to find a file by its path",
        });
      }
    },
  };
}

// --- prefer-file-manager-trash-file ---

const TRASH_FILE_SINCE = "1.6.6";
const BANNED_VAULT_DELETE = new Set(["trash", "delete"]);

function isVaultType(type: ESTree.TSType): boolean {
  if (type.type === "TSTypeReference") {
    return (
      type.typeName.type === "Identifier" &&
      type.typeName.name === "Vault" &&
      !type.typeArguments?.params.length
    );
  }
  if (type.type === "TSUnionType") {
    return type.types.some(isVaultType);
  }
  return false;
}

function isVaultReceiver(context: Context, node: Node, seen = new Set<Node>()): boolean {
  node = unwrapAssertion(node);
  if (node.type === "ChainExpression") return isVaultReceiver(context, node.expression, seen);
  if (node.type === "MemberExpression") return isNamed(node, "vault");
  if (node.type !== "Identifier" || seen.has(node)) return false;
  seen.add(node);
  const variable = binding(context, node);
  if (!variable?.defs.length) return node.name === "vault";
  if (variable.defs.length !== 1) return false;
  const def = variable.defs[0]!;
  const annotation =
    "typeAnnotation" in def.name && def.name.typeAnnotation
      ? def.name.typeAnnotation.typeAnnotation
      : undefined;
  if (annotation) return isVaultType(annotation);
  if (
    def.type === "Variable" &&
    def.node.type === "VariableDeclarator" &&
    def.node.id === def.name &&
    def.node.init
  ) {
    return isVaultReceiver(context, def.node.init, seen);
  }
  return node.name === "vault";
}

export function preferFileManagerTrashFile(context: Context): VisitorWithHooks {
  function vaultDeletion(node: ESTree.CallExpression) {
    const callee = node.callee;
    if (callee.type !== "MemberExpression") return undefined;
    const method = propertyName(callee);
    if (!method || !BANNED_VAULT_DELETE.has(method)) return undefined;
    return isVaultReceiver(context, callee.object) ? method : undefined;
  }

  function deletionVariant(node: ESTree.CallExpression) {
    const callee = node.callee;
    if (callee.type === "MemberExpression" && propertyName(callee) === "trashFile") {
      return "trashFile";
    }
    const method = vaultDeletion(node);
    if (!method) return undefined;
    if (method === "delete") return "delete";
    const extra = node.arguments[1];
    return `${method}:${extra ? context.sourceCode.getText(extra) : ""}`;
  }

  function variantsIn(node: Node, found: Set<string>) {
    if (node.type === "CallExpression") {
      const variant = deletionVariant(node);
      if (variant !== undefined) found.add(variant);
    }
    for (const key of context.sourceCode.visitorKeys[node.type] ?? []) {
      const value: Node | (Node | null)[] | null = Reflect.get(node, key);
      for (const child of Array.isArray(value) ? value : [value]) {
        if (child && !isFunction(child)) variantsIn(child, found);
      }
    }
  }

  function inDestinationSwitch(node: Node) {
    for (
      let child: Node = node, parent: Node | null = node.parent;
      parent;
      child = parent, parent = parent.parent
    ) {
      if (isFunction(parent)) return false;
      let branches: Node[] = [];
      if (parent.type === "IfStatement" && child !== parent.test) {
        let top: ESTree.IfStatement = parent;
        while (top.parent.type === "IfStatement" && top.parent.alternate === top) top = top.parent;
        branches = [top];
      } else if (parent.type === "SwitchStatement" && child !== parent.discriminant) {
        branches = parent.cases;
      } else if (parent.type === "ConditionalExpression" && child !== parent.test) {
        branches = [parent.consequent, parent.alternate];
      }
      if (branches.length) {
        const found = new Set<string>();
        for (const branch of branches) variantsIn(branch, found);
        if (found.size >= 2) return true;
      }
    }
    return false;
  }

  return {
    before() {
      return supportsMinAppVersion(context, TRASH_FILE_SINCE) !== false;
    },
    CallExpression(node) {
      const method = vaultDeletion(node);
      if (!method || node.callee.type !== "MemberExpression") return;
      const extra = node.arguments[1];
      if (method === "trash" && extra !== undefined && extra.type !== "Literal") return;
      if (inDestinationSwitch(node)) return;
      context.report({
        node: node.callee.property,
        message: `Use 'FileManager.trashFile()' instead of 'Vault.${method}()' to respect the user's file deletion preference.`,
      });
    },
  };
}

// --- hardcoded-config-path ---

const CONFIG_PATH = /(?<![a-zA-Z0-9])\.obsidian(?![a-zA-Z0-9_-]|\.[a-zA-Z0-9])/;
const PLACEHOLDER = "x";
const CONFIG_PATH_MESSAGE =
  "Obsidian's configuration folder is not necessarily `.obsidian`, it can be configured by the user. Use `Vault#configDir` to get the current value";

export function hardcodedConfigPath(context: Context): Visitor {
  return {
    Literal(node) {
      if (typeof node.value === "string" && CONFIG_PATH.test(node.value)) {
        context.report({ node, message: CONFIG_PATH_MESSAGE });
      }
    },
    TemplateLiteral(node) {
      const tagged = node.parent.type === "TaggedTemplateExpression" && node.parent.quasi === node;
      const match = node.quasis.find((quasi, index) => {
        const text = tagged ? quasi.value.raw : (quasi.value.cooked ?? quasi.value.raw);
        const before = index > 0 ? PLACEHOLDER : "";
        const after = quasi.tail ? "" : PLACEHOLDER;
        return CONFIG_PATH.test(before + text + after);
      });
      if (match) context.report({ node: match, message: CONFIG_PATH_MESSAGE });
    },
  };
}
