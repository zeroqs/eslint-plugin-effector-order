import type { TSESTree } from "@typescript-eslint/types";

import type { NormalizedConfig } from "./normalize-config";
import type { UnitType } from "../types/config";

/**
 * Information about a detected unit.
 */
export interface UnitInfo {
  /**
   * Node representing the unit declaration (VariableDeclarator).
   */
  node: TSESTree.VariableDeclarator;

  /**
   * Parent statement node (VariableDeclaration or ExportNamedDeclaration)
   * Used for fix generation to preserve export/const keywords.
   */
  statement: TSESTree.Node;

  /**
   * Whether this unit is used by other units
   * For domains: true if other units use this domain (e.g., domain.createEvent()).
   */
  isUsedByOthers?: boolean;

  /**
   * Unit type (domain, events, effects, stores, computed).
   */
  type: UnitType;

  /**
   * Name of the unit variable (if it's an Identifier)
   * Used to track dependencies between units.
   */
  name?: string;

  /**
   * Line number where the unit is declared.
   */
  line: number;
}

/**
 * Information about an order violation.
 */
export interface OrderViolation {
  /**
   * Expected unit type at this position.
   */
  expectedType: UnitType;

  /**
   * Current unit type.
   */
  currentType: UnitType;

  /**
   * Unit that is out of order.
   */
  unit: UnitInfo;
}

interface Parameters {
  /**
   * Normalized configuration with order.
   */
  config: NormalizedConfig;

  /**
   * All unit declarations found in the file.
   */
  units: UnitInfo[];
}

/**
 * Validates the order of units against the configuration.
 *
 * @param params - Parameters for validation.
 * @returns Array of order violations, empty if order is correct.
 */
export function validateOrder({ config, units }: Parameters): OrderViolation[] {
  let violations: OrderViolation[] = [];

  if (units.length === 0) {
    return violations;
  }

  let expectedOrderMap = new Map<UnitType, number>();
  for (let [index, type] of config.order.entries()) {
    expectedOrderMap.set(type, index);
  }

  let lastSeenIndex = new Map<UnitType, number>();

  for (let unit of units) {
    let expectedIndex = expectedOrderMap.get(unit.type);

    if (expectedIndex === undefined) {
      continue;
    }

    for (let [type] of lastSeenIndex.entries()) {
      let typeExpectedIndex = expectedOrderMap.get(type);

      if (
        typeExpectedIndex !== undefined &&
        typeExpectedIndex > expectedIndex
      ) {
        violations.push({
          currentType: unit.type,
          expectedType: type,
          unit,
        });
        break;
      }
    }

    lastSeenIndex.set(unit.type, expectedIndex);
  }

  return violations;
}
