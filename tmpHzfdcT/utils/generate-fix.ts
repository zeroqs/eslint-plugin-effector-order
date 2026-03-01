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
 * Generates a fix function for reordering units according to configuration.
 *
 * Unknown statements (destructured factory results) are placed after all units
 * they depend on, and before any units that depend on their exports.
 * If a unit depends on a factory's exports, that unit is moved after the factory.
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
  let sortedUnits = units.toSorted((a, b) => {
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
    units.map((unit) => unit.statement)
  );

  // Find statements in the range that are NOT recognized as Effector units
  // These are things like `const { a, b } = someFactory(...)` — destructured declarations
  let unknownStatements = allTopLevelStatements.filter(
    (statement) =>
      statement.line >= rangeStart &&
      statement.line <= rangeEnd &&
      !knownStatementNodes.has(statement.statement)
  );

  // For each unknown statement compute constraints:
  //   MustBeAfterIndex  — last index in sortedUnits the factory itself depends on (-1 = none)
  //   MustBeBeforeIndex — first index in sortedUnits that depends on factory exports (null = none)
  let unknownConstraints = unknownStatements.map((unknown) => {
    let exportedNames = extractDestructuredNames(unknown.statement);
    let exportedNamesSet = new Set(exportedNames);

    // Which units does the factory itself reference (excluding its own exports)?
    let factoryReferences = extractReferencedNames(
      unknown.statement,
      sourceCode
    );

    // Last unit in sortedUnits that the factory depends on
    let mustBeAfterIndex = -1;
    for (let [index, sortedUnit] of sortedUnits.entries()) {
      let unitName = sortedUnit.name;
      if (
        unitName &&
        factoryReferences.has(unitName) &&
        !exportedNamesSet.has(unitName)
      ) {
        mustBeAfterIndex = index;
      }
    }

    // First unit in sortedUnits that uses any of the factory's exported names
    let mustBeBeforeIndex: number | null = null;
    if (exportedNames.length > 0) {
      for (let [index, sortedUnit] of sortedUnits.entries()) {
        let unitReferences = extractReferencedNames(
          sortedUnit.statement,
          sourceCode
        );
        let dependsOnFactory = exportedNames.some((name) =>
          unitReferences.has(name)
        );
        if (dependsOnFactory) {
          mustBeBeforeIndex = index;
          break;
        }
      }
    }

    // Resolve conflict: if mustBeBeforeIndex <= mustBeAfterIndex,
    // The factory depends on a unit that depends on the factory — circular.
    // In that case, append the factory at the end.
    if (mustBeBeforeIndex !== null && mustBeBeforeIndex <= mustBeAfterIndex) {
      mustBeBeforeIndex = null;
    }

    return { mustBeBeforeIndex, mustBeAfterIndex, unknown };
  });

  // Determine which units must be moved AFTER a factory.
  // A unit at sortedIndex must come after factory[factoryIndex] if:
  //   Factory.mustBeBeforeIndex <= sortedIndex AND factory.mustBeAfterIndex < sortedIndex
  // We track for each unit: the minimum index it must appear after (due to factory dependencies).
  let unitMustAppearAfterFactoryIndex = Array.from<number>({
    length: sortedUnits.length,
  }).fill(-1);
  for (let [factoryIndex, unknownConstraint] of unknownConstraints.entries()) {
    let constraint = unknownConstraint;
    if (constraint.mustBeBeforeIndex === null) {
      continue;
    }

    // All units from mustBeBeforeIndex onwards depend on this factory
    // They must come after the factory, which itself comes after mustBeAfterIndex
    for (
      let unitIndex = constraint.mustBeBeforeIndex;
      unitIndex < sortedUnits.length;
      unitIndex++
    ) {
      if (unitMustAppearAfterFactoryIndex[unitIndex]! < factoryIndex) {
        unitMustAppearAfterFactoryIndex[unitIndex] = factoryIndex;
      }
    }
  }

  // Build the final sequence:
  // 1. Emit units that don't depend on any factory (unitMustAppearAfterFactoryIndex[i] === -1)
  //    Interleaved with factories that must appear before the next dependent unit.
  // 2. After emitting a factory, emit all units that were waiting for it.

  let fixedLines: string[] = [];
  let lastEmittedType: UnitType | null = null;
  let emittedFactories = new Set<number>();
  let emittedUnits = new Set<number>();

  function addEmptyLineBetweenGroups(nextType: UnitType | null): void {
    if (
      lastEmittedType !== null &&
      nextType !== null &&
      lastEmittedType !== nextType &&
      config.emptyLinesBetweenGroups > 0
    ) {
      for (let index = 0; index < config.emptyLinesBetweenGroups; index++) {
        fixedLines.push("");
      }
    }
  }

  function emitUnit(unitIndex: number): void {
    if (emittedUnits.has(unitIndex)) {
      return;
    }
    emittedUnits.add(unitIndex);
    let unit = sortedUnits[unitIndex]!;
    addEmptyLineBetweenGroups(unit.type);
    fixedLines.push(sourceCode.getText(unit.statement));
    lastEmittedType = unit.type;
  }

  function emitFactory(factoryIndex: number): void {
    if (emittedFactories.has(factoryIndex)) {
      return;
    }
    emittedFactories.add(factoryIndex);
    let { unknown } = unknownConstraints[factoryIndex]!;
    addEmptyLineBetweenGroups(null);
    fixedLines.push(sourceCode.getText(unknown.statement));
    lastEmittedType = null; // Factories don't have a type
  }

  // Emit all units that can appear before factory[factoryIndex]:
  // A unit can be emitted if it does NOT need to come after this factory
  // (i.e. its required factory index is -1 or already emitted).
  function emitUnitsReadyToEmit(): void {
    for (let unitIndex = 0; unitIndex < sortedUnits.length; unitIndex++) {
      if (emittedUnits.has(unitIndex)) {
        continue;
      }
      let requiredFactoryIndex = unitMustAppearAfterFactoryIndex[unitIndex]!;
      // Emit unit only if all its factory dependencies are already emitted
      let canEmit =
        requiredFactoryIndex === -1 ||
        emittedFactories.has(requiredFactoryIndex);
      if (canEmit) {
        emitUnit(unitIndex);
      }
    }
  }

  // Process factories in order of their position in the output
  // (sorted by mustBeAfterIndex, then mustBeBeforeIndex)
  let factoryOrder = unknownConstraints
    .map((constraint, index) => ({ constraint, index }))
    .toSorted((factoryA, factoryB) => {
      // Factories with no dependent units go last
      if (
        factoryA.constraint.mustBeBeforeIndex === null &&
        factoryB.constraint.mustBeBeforeIndex !== null
      ) {
        return 1;
      }
      if (
        factoryA.constraint.mustBeBeforeIndex !== null &&
        factoryB.constraint.mustBeBeforeIndex === null
      ) {
        return -1;
      }
      // Sort by mustBeAfterIndex (earlier factories first)
      return (
        factoryA.constraint.mustBeAfterIndex -
        factoryB.constraint.mustBeAfterIndex
      );
    });

  for (let { index: factoryIndex, constraint } of factoryOrder) {
    if (constraint.mustBeBeforeIndex === null) {
      continue;
    }

    // Emit all units that are ready (don't depend on any not-yet-emitted factory)
    emitUnitsReadyToEmit();

    // Emit the factory itself
    emitFactory(factoryIndex);

    // Emit units that were waiting for this factory
    for (let unitIndex = 0; unitIndex < sortedUnits.length; unitIndex++) {
      if (
        !emittedUnits.has(unitIndex) &&
        unitMustAppearAfterFactoryIndex[unitIndex] === factoryIndex
      ) {
        emitUnit(unitIndex);
      }
    }
  }

  // Emit remaining units (those not yet emitted)
  for (let unitIndex = 0; unitIndex < sortedUnits.length; unitIndex++) {
    if (!emittedUnits.has(unitIndex)) {
      emitUnit(unitIndex);
    }
  }

  // Emit remaining factories (those with mustBeBeforeIndex === null — no unit depends on them)
  let hasTrailingFactories = factoryOrder.some(
    ({ constraint, index }) =>
      constraint.mustBeBeforeIndex === null && !emittedFactories.has(index)
  );
  if (hasTrailingFactories) {
    if (emittedUnits.size > 0 && config.emptyLinesBetweenGroups > 0) {
      for (let index = 0; index < config.emptyLinesBetweenGroups; index++) {
        fixedLines.push("");
      }
      lastEmittedType = null;
    }
    for (let { index: factoryIndex, constraint } of factoryOrder) {
      if (constraint.mustBeBeforeIndex === null) {
        emitFactory(factoryIndex);
      }
    }
  }

  // The actual last statement in the range (could be an unknown statement after the last unit)
  let allStatementsInRange = [
    ...units.map((unit) => ({ statement: unit.statement, line: unit.line })),
    ...unknownStatements,
  ].toSorted((statementA, statementB) => statementA.line - statementB.line);

  let lastStatementInRange =
    allStatementsInRange.at(-1)?.statement ?? lastUnit.statement;

  let firstToken = sourceCode.getFirstToken(firstUnit.statement);
  let lastToken = sourceCode.getLastToken(lastStatementInRange);

  if (!firstToken || !lastToken) {
    return null;
  }

  let [start] = firstToken.range;
  let [, end] = lastToken.range;
  let fixedText = fixedLines.join("\n");

  return (fixer) => fixer.replaceTextRange([start, end], fixedText);
}

/**
 * Extracts names exported from a destructured declaration.
 * E.g. `const { $a, $b } = factory()` → ["$a", "$b"].
 *
 * @param node - AST node to extract names from.
 * @returns Array of exported identifier names.
 */
function extractDestructuredNames(node: TSESTree.Node): string[] {
  let names: string[] = [];

  function visitNode(currentNode: TSESTree.Node): void {
    if (currentNode.type === "VariableDeclaration") {
      for (let declarator of currentNode.declarations) {
        visitNode(declarator);
      }
    } else if (currentNode.type === "VariableDeclarator") {
      if (currentNode.id.type === "ObjectPattern") {
        for (let property of currentNode.id.properties) {
          if (
            property.type === "Property" &&
            property.value.type === "Identifier"
          ) {
            names.push(property.value.name);
          } else if (
            property.type === "RestElement" &&
            property.argument.type === "Identifier"
          ) {
            names.push(property.argument.name);
          }
        }
      }
    } else if (
      currentNode.type === "ExportNamedDeclaration" &&
      currentNode.declaration
    ) {
      visitNode(currentNode.declaration);
    }
  }

  visitNode(node);
  return names;
}

/**
 * Extracts all identifier names referenced in a node's source text.
 *
 * @param node - AST node to extract references from.
 * @param sourceCode - ESLint source code object.
 * @returns Set of referenced identifier names.
 */
function extractReferencedNames(
  node: TSESTree.Node,
  sourceCode: TSESLint.SourceCode
): Set<string> {
  let text = sourceCode.getText(node);
  let matches = text.match(/(?<![\w$])[$A-Z_a-z][\w$]*/gu) ?? [];
  return new Set(matches);
}
