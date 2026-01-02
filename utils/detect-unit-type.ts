import type { TSESTree } from "@typescript-eslint/types";

import type { NormalizedConfig } from "./normalize-config";
import type { UnitType } from "../types/config";

interface Parameters {
  /**
   * Map of domain variable names
   * Key: variable name (e.g., 'usersDomain')
   * Value: true if it's a domain.
   */
  domainMap: Map<string, boolean>;
  /**
   * Map of imported names to package names.
   */
  importMap: Map<string, string>;

  node: TSESTree.CallExpression;

  /**
   * Normalized configuration with groups and factories.
   */
  config: NormalizedConfig;
}

/**
 * Detects the unit type from a CallExpression node.
 *
 * Handles:
 * - Direct calls: `createEvent()`, `createStore()`, etc.
 * - Domain calls: `domain.createEvent()`, `domain.createStore()`, etc.
 * - Computed: `or()`, `combine()`.
 *
 * @param params - Parameters for detection.
 * @returns UnitType if detected, null otherwise.
 */
export function detectUnitType({
  importMap,
  domainMap,
  config,
  node,
}: Parameters): UnitType | null {
  let { callee } = node;

  // Handle direct calls: createEvent(), createStore(), etc.
  if (callee.type === "Identifier") {
    let functionName = callee.name;

    if (!importMap.has(functionName)) {
      return null;
    }

    for (let [groupName, groupOptions] of Object.entries(config.groups)) {
      if (groupOptions.factories.includes(functionName)) {
        return groupName;
      }
    }

    return null;
  }

  // Handle domain calls: domain.createEvent(), domain.createStore(), etc.
  if (callee.type === "MemberExpression") {
    let { property, object } = callee;

    if (object.type !== "Identifier") {
      return null;
    }

    if (property.type !== "Identifier") {
      return null;
    }

    let domainName = object.name;
    let factoryName = property.name;

    if (!domainMap.get(domainName)) {
      return null;
    }

    for (let [groupName, groupOptions] of Object.entries(config.groups)) {
      if (groupOptions.factories.includes(factoryName)) {
        return groupName;
      }
    }

    return null;
  }

  return null;
}
