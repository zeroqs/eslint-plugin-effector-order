import type { TSESTree } from "@typescript-eslint/types";

interface Parameters {
  node: TSESTree.ImportDeclaration;
  /**
   * Map to store import information.
   */
  importMap: Map<string, string>;
  /**
   * Package name or array of package names to check.
   * @example 'effector' or ['effector', 'patronum']
   */
  packageName: string[] | string;
}

export function extractImportedFrom({
  packageName,
  importMap,
  node,
}: Parameters): void {
  let normalizePackageName = Array.isArray(packageName)
    ? packageName
    : [packageName];

  let sourceValue = node.source.value;

  // Check if import is from the target package
  if (
    typeof sourceValue !== "string" ||
    !normalizePackageName.includes(sourceValue)
  ) {
    return;
  }

  // Process all specifiers in the import
  for (let specifier of node.specifiers) {
    switch (specifier.type) {
      case "ImportNamespaceSpecifier": {
        // Namespace import: import * as E from 'effector'
        importMap.set(specifier.local.name, sourceValue);
        break;
      }
      case "ImportDefaultSpecifier": {
        // Default import: import effector from 'effector'
        importMap.set(specifier.local.name, sourceValue);
        break;
      }
      case "ImportSpecifier": {
        // Named import: import { createEvent } from 'effector'
        // Or import { createEvent as createEvt } from 'effector'
        let localName = specifier.local.name;

        // Use local name (after 'as', if present)
        importMap.set(localName, sourceValue);
        break;
      }
    }
  }
}
