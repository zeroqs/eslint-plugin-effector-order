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

  node: TSESTree.CallExpression | TSESTree.MemberExpression;

  /**
   * Normalized configuration with groups and factories.
   */
  config: NormalizedConfig;

  /**
   * Map of unit names to their types
   * Key: unit variable name (e.g., '$store', 'event', 'effectFx')
   * Value: unit type (e.g., 'stores', 'events', 'effects')
   */
  unitsMap: Map<string, UnitType>;
}

/**
 * Detects the unit type from a CallExpression or MemberExpression node.
 *
 * Handles:
 * - Direct calls: `createEvent()`, `createStore()`, etc.
 * - Domain calls: `domain.createEvent()`, `domain.createStore()`, etc.
 * - Computed: `or()`, `combine()`, `merge()`, `attach()`, `forward()`, `restore()`.
 * - Derived units: `$store.map()`, `effect.pending`, `event.map()`, etc.
 *
 * @param params - Parameters for detection.
 * @returns UnitType if detected, null otherwise.
 */
export function detectUnitType({
  importMap,
  domainMap,
  config,
  node,
  unitsMap,
}: Parameters): UnitType | null {
  // Handle CallExpression: createEvent(), combine(), etc.
  if (node.type === "CallExpression") {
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

    // Handle MemberExpression callee: domain.createEvent() or $store.map()
    if (callee.type === "MemberExpression") {
      let { property, object } = callee;

      if (object.type !== "Identifier") {
        return null;
      }

      if (property.type !== "Identifier") {
        return null;
      }

      let objectName = object.name;
      let methodName = property.name;

      // First, check if it's a domain method call: domain.createEvent(), etc.
      if (domainMap.get(objectName)) {
        for (let [groupName, groupOptions] of Object.entries(config.groups)) {
          if (groupOptions.factories.includes(methodName)) {
            return groupName;
          }
        }
        return null;
      }

      // Second, check if it's a derived unit method: $store.map(), event.map(), etc.
      let unitType = unitsMap.get(objectName);
      if (unitType) {
        let derivedMethodKey = `${unitType}.${methodName}`;

        for (let [groupName, groupOptions] of Object.entries(config.groups)) {
          if (groupOptions.derivedMethods?.includes(derivedMethodKey)) {
            return groupName;
          }
        }
      }

      return null;
    }

    return null;
  }

  // Handle MemberExpression (properties): effect.pending, store.updates, etc.
  if (node.type === "MemberExpression") {
    let { property, object } = node;

    if (object.type !== "Identifier") {
      return null;
    }

    if (property.type !== "Identifier") {
      return null;
    }

    let unitName = object.name;
    let propertyName = property.name;
    let unitType = unitsMap.get(unitName);

    if (!unitType) {
      return null;
    }

    // Check if this property creates a derived unit
    let derivedMethodKey = `${unitType}.${propertyName}`;

    for (let [groupName, groupOptions] of Object.entries(config.groups)) {
      if (groupOptions.derivedMethods?.includes(derivedMethodKey)) {
        return groupName;
      }
    }

    return null;
  }

  return null;
}
