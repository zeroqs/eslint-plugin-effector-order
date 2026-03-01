import type { TSESLint } from "@typescript-eslint/utils";
import type { TSESTree } from "@typescript-eslint/types";

import type { NormalizedConfig } from "./normalize-config";
import type { UnitInfo } from "./validate-order";
import type { UnitType } from "../types/config";

interface Parameters {
  /**
   * All top-level statements in the file (including non-unit ones like destructured factories).
   * Used to preserve statements that are not recognized as Effector units.
   */
  allTopLevelStatements: {
    statement: TSESTree.Node;
    line: number;
  }[];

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
 * Extracts all identifier names referenced in a node's source text.
 * Used to detect which variables a statement depends on.
 */
function extractReferencedNames(
  node: TSESTree.Node,
  sourceCode: TSESLint.SourceCode
): Set<string> {
  const text = sourceCode.getText(node);
  // Match all identifiers (simple heuristic: words that are valid JS identifiers)
  const matches = text.match(/\b[a-zA-Z_$][a-zA-Z0-9_$]*\b/g) ?? [];
  return new Set(matches);
}

/**
 * Extracts names exported from a destructured declaration.
 * e.g. `const { $a, $b } = factory()` → ["$a", "$b"]
 */
function extractDestructuredNames(node: TSESTree.Node): string[] {
  const names: string[] = [];

  function visitNode(n: TSESTree.Node) {
    if (n.type === "VariableDeclaration") {
      for (const declarator of n.declarations) {
        visitNode(declarator);
      }
    } else if (n.type === "VariableDeclarator") {
      if (n.id.type === "ObjectPattern") {
        for (const prop of n.id.properties) {
          if (prop.type === "Property" && prop.value.type === "Identifier") {
            names.push(prop.value.name);
          } else if (
            prop.type === "RestElement" &&
            prop.argument.type === "Identifier"
          ) {
            names.push(prop.argument.name);
          }
        }
      }
    } else if (n.type === "ExportNamedDeclaration" && n.declaration) {
      visitNode(n.declaration);
    }
  }

  visitNode(node);
  return names;
}

/**
 * Generates a fix function for reordering units according to configuration.
 *
 * @param params - Parameters for fix generation.
 * @returns Fix function for ESLint or null if no fix needed.
 */
export function generateFix({
  allTopLevelStatements,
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

  // Determine the range of lines covered by known units
  let firstUnit = units[0]!;
  let lastUnit = units.at(-1)!;
  let rangeStart = firstUnit.line;
  let rangeEnd = lastUnit.line;

  // Collect the set of statement nodes that are recognized as units
  let knownStatementNodes = new Set<TSESTree.Node>(
    units.map((u) => u.statement)
  );

  // Find statements in the range that are NOT recognized as Effector units
  // These are things like `const { a, b } = someFactory(...)` — destructured declarations
  let unknownStatements = allTopLevelStatements.filter(
    (s) =>
      s.line >= rangeStart &&
      s.line <= rangeEnd &&
      !knownStatementNodes.has(s.statement)
  );

  // For each unknown statement, extract the names it exports (destructured names)
  // Then find the first sorted unit that references any of those names
  // The unknown statement should be inserted just before that unit
  interface UnknownWithInsertIndex {
    unknown: (typeof unknownStatements)[number];
    insertBeforeIndex: number | null; // index in sortedUnits, null = append at end
  }

  let unknownWithInsertIndex: UnknownWithInsertIndex[] = unknownStatements.map(
    (unknown) => {
      const exportedNames = extractDestructuredNames(unknown.statement);

      if (exportedNames.length === 0) {
        return { unknown, insertBeforeIndex: null };
      }

      const exportedNamesSet = new Set(exportedNames);

      // Find the first unit in sortedUnits that references any of the exported names
      let insertBeforeIndex: number | null = null;
      for (let i = 0; i < sortedUnits.length; i++) {
        const unitRefs = extractReferencedNames(
          sortedUnits[i]!.statement,
          sourceCode
        );
        const hasReference = exportedNames.some((name) =>
          unitRefs.has(name)
        );
        if (hasReference) {
          insertBeforeIndex = i;
          break;
        }
      }

      // Also check: if the unknown statement itself references any unit names,
      // it should come after those units. Find the last unit it depends on.
      // (This handles the case where factory receives $initialPermissions which is a computed unit)
      let insertAfterIndex = -1;
      for (let i = 0; i < sortedUnits.length; i++) {
        const unitName = sortedUnits[i]!.name;
        if (!unitName) continue;
        const unknownRefs = extractReferencedNames(
          unknown.statement,
          sourceCode
        );
        if (unknownRefs.has(unitName) && !exportedNamesSet.has(unitName)) {
          insertAfterIndex = i;
        }
      }

      // insertBeforeIndex must be > insertAfterIndex
      // If the "insert before" position is before or at the "insert after" position,
      // we need to push it after insertAfterIndex
      if (
        insertBeforeIndex !== null &&
        insertBeforeIndex <= insertAfterIndex
      ) {
        insertBeforeIndex = insertAfterIndex + 1;
        if (insertBeforeIndex >= sortedUnits.length) {
          insertBeforeIndex = null; // append at end
        }
      } else if (insertBeforeIndex === null && insertAfterIndex >= 0) {
        // No unit depends on it, but it depends on some units — append at end
        insertBeforeIndex = null;
      }

      return { unknown, insertBeforeIndex };
    }
  );

  // Build the fixed code by interleaving unknownStatements at the right positions
  let fixedLines: string[] = [];
  let previousType: UnitType | null = null;

  // Helper to flush unknown statements that should be inserted before sortedUnits[i]
  function flushUnknownsBefore(index: number | null) {
    const toInsert = unknownWithInsertIndex.filter(
      (u) => u.insertBeforeIndex === index
    );
    for (const { unknown } of toInsert) {
      let text = sourceCode.getText(unknown.statement);
      fixedLines.push(text);
    }
  }

  // Group units by type for empty-line logic
  let groupedUnits = new Map<UnitType, UnitInfo[]>();
  for (let unit of sortedUnits) {
    let group = groupedUnits.get(unit.type) ?? [];
    group.push(unit);
    groupedUnits.set(unit.type, group);
  }

  // We need to iterate sortedUnits one by one (not by group) to correctly
  // interleave unknown statements. But we still want empty lines between groups.
  let currentGroupIndex = 0;
  let lastEmittedType: UnitType | null = null;

  for (let i = 0; i < sortedUnits.length; i++) {
    const unit = sortedUnits[i]!;

    // Flush unknowns that should be inserted before this unit
    flushUnknownsBefore(i);

    // Add empty lines between groups
    if (
      lastEmittedType !== null &&
      lastEmittedType !== unit.type &&
      config.emptyLinesBetweenGroups > 0
    ) {
      for (let j = 0; j < config.emptyLinesBetweenGroups; j++) {
        fixedLines.push("");
      }
    }

    let unitText = sourceCode.getText(unit.statement);
    fixedLines.push(unitText);
    lastEmittedType = unit.type;
    previousType = unit.type;
  }

  // Flush unknowns that should be appended at the end (insertBeforeIndex === null)
  if (unknownWithInsertIndex.some((u) => u.insertBeforeIndex === null)) {
    if (previousType !== null && config.emptyLinesBetweenGroups > 0) {
      for (let i = 0; i < config.emptyLinesBetweenGroups; i++) {
        fixedLines.push("");
      }
    }
    flushUnknownsBefore(null);
  }

  let firstStatement = firstUnit.statement;
  let lastStatement = lastUnit.statement;

  // The actual last statement in the range (could be an unknown statement after the last unit)
  let allStatementsInRange = [
    ...units.map((u) => ({ statement: u.statement, line: u.line })),
    ...unknownStatements,
  ].sort((a, b) => a.line - b.line);

  let lastStatementInRange =
    allStatementsInRange.at(-1)?.statement ?? lastStatement;

  // Find the start of the first unit (including leading comments/whitespace)
  let firstToken = sourceCode.getFirstToken(firstStatement);
  let lastToken = sourceCode.getLastToken(lastStatementInRange);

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
