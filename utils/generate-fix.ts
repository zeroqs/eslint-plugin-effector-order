import type { TSESLint } from "@typescript-eslint/utils";

import type { NormalizedConfig } from "./normalize-config";
import type { UnitInfo } from "./validate-order";
import type { UnitType } from "../types/config";

interface Parameters {
  /**
   * Source code text.
   */
  sourceCode: TSESLint.SourceCode;

  /**
   * Normalized configuration with order and emptyLinesBetweenGroups.
   */
  config: NormalizedConfig;

  /**
   * All unit declarations to fix.
   */
  units: UnitInfo[];
}

/**
 * Generates a fix function for reordering units according to configuration.
 *
 * @param params - Parameters for fix generation.
 * @returns Fix function for ESLint or null if no fix needed.
 */
export function generateFix({
  sourceCode,
  config,
  units,
}: Parameters): ((fixer: TSESLint.RuleFixer) => TSESLint.RuleFix) | null {
  if (units.length === 0) {
    return null;
  }

  // Create a map of expected order: type -> index
  let expectedOrderMap = new Map<UnitType, number>();
  for (let [index, type] of config.order.entries()) {
    expectedOrderMap.set(type, index);
  }

  // Sort units by their expected order
  let sortedUnits = [...units].sort((a, b) => {
    let aIndex = expectedOrderMap.get(a.type) ?? Infinity;
    let bIndex = expectedOrderMap.get(b.type) ?? Infinity;

    if (aIndex !== bIndex) {
      return aIndex - bIndex;
    }

    // If same type, prioritize units that are used by others
    // This ensures domains used by other units come first
    if (a.isUsedByOthers !== b.isUsedByOthers) {
      return a.isUsedByOthers ? -1 : 1;
    }

    // If same type and same dependency status, maintain original order (by line number)
    return a.line - b.line;
  });

  // Group units by type
  let groupedUnits = new Map<UnitType, UnitInfo[]>();
  for (let unit of sortedUnits) {
    let group = groupedUnits.get(unit.type) ?? [];
    group.push(unit);
    groupedUnits.set(unit.type, group);
  }

  // Build the fixed code
  let fixedLines: string[] = [];
  let previousType: UnitType | null = null;

  for (let [, type] of config.order.entries()) {
    let typeUnits = groupedUnits.get(type);

    if (!typeUnits || typeUnits.length === 0) {
      continue;
    }

    // Add empty lines between groups if needed
    if (previousType !== null && config.emptyLinesBetweenGroups > 0) {
      for (let i = 0; i < config.emptyLinesBetweenGroups; i++) {
        fixedLines.push("");
      }
    }

    // Add units of this type
    for (let unit of typeUnits) {
      let unitText = sourceCode.getText(unit.statement);
      fixedLines.push(unitText);
    }

    previousType = type;
  }

  if (units.length === 0) {
    return null;
  }

  let firstUnit = units[0]!;
  let lastUnit = units.at(-1)!;

  let firstStatement = firstUnit.statement;
  let lastStatement = lastUnit.statement;

  // Find the start of the first unit (including leading comments/whitespace)
  let firstToken = sourceCode.getFirstToken(firstStatement);
  let lastToken = sourceCode.getLastToken(lastStatement);

  if (!firstToken || !lastToken) {
    return null;
  }

  // Get the text range
  let start = firstToken.range[0];
  let end = lastToken.range[1];

  // Join fixed lines with newlines
  let fixedText = fixedLines.join("\n");

  return (fixer) => fixer.replaceTextRange([start, end], fixedText);
}
