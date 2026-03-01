import type { TSESTree } from "@typescript-eslint/types";

import type { UnitInfo } from "../utils/validate-order";
import type { UnitType } from "../types/config";

import { extractImportedFrom } from "../utils/extractImportedFrom";
import { createESLintRule } from "../utils/createEslintRule";
import { normalizeConfig } from "../utils/normalize-config";
import { detectUnitType } from "../utils/detect-unit-type";
import { validateOrder } from "../utils/validate-order";
import { generateFix } from "../utils/generate-fix";
import { getSettings } from "../utils/get-settings";

export default createESLintRule({
  create: (context) => {
    let settings = getSettings(context.settings);
    let userOptions = context.options.at(0);
    let config = userOptions ? normalizeConfig(userOptions) : settings;
    let { sourceCode } = context;

    let importedFromEffector = new Map<string, string>();
    let domainMap = new Map<string, boolean>();
    let potentialUnits: {
      node: TSESTree.VariableDeclarator;
      statement: TSESTree.Node;
      name?: string;
      line: number;
    }[] = [];
    // All top-level statements (export/variable declarations) — to preserve unknown ones during fix
    let allTopLevelStatements: {
      statement: TSESTree.Node;
      line: number;
    }[] = [];

    return {
      "Program:exit": () => {
        // Second pass: determine unit types now that all domains are known
        let units: UnitInfo[] = [];
        let unitsMap = new Map<string, UnitType>();
        let processedNames = new Set<string>();

        // Helper to check if a unit type is a base unit (not computed or derived)
        let isBaseUnitType = (type: UnitType): boolean =>
          ["effects", "domain", "events", "stores"].includes(type);

        // First pass: collect all base units (createStore, createEvent, createEffect, createDomain)
        // These don't depend on other units, so we can detect them first
        for (let potentialUnit of potentialUnits) {
          if (!potentialUnit.name || processedNames.has(potentialUnit.name)) {
            continue;
          }

          if (potentialUnit.node.init?.type !== "CallExpression") {
            continue;
          }

          let unitType = detectUnitType({
            importMap: importedFromEffector,
            node: potentialUnit.node.init,
            unitsMap: new Map(), // Empty for base units detection
            domainMap,
            config,
          });

          // Only process base units in first pass
          if (!unitType || !isBaseUnitType(unitType)) {
            continue;
          }

          unitsMap.set(potentialUnit.name, unitType);
          processedNames.add(potentialUnit.name);

          units.push({
            statement: potentialUnit.statement,
            node: potentialUnit.node,
            line: potentialUnit.line,
            name: potentialUnit.name,
            type: unitType,
          });
        }

        // Second pass: detect computed units from direct function calls (combine, merge, attach, forward)
        // NOT derived methods like $store.map() - those are handled in third pass
        for (let potentialUnit of potentialUnits) {
          if (!potentialUnit.name || processedNames.has(potentialUnit.name)) {
            continue;
          }

          if (potentialUnit.node.init?.type !== "CallExpression") {
            continue;
          }

          // Only process direct function calls (Identifier callee), not method calls (MemberExpression callee)
          // This excludes $store.map(), effect.pending, etc. which should be handled in third pass
          let { callee } = potentialUnit.node.init;
          if (callee.type !== "Identifier") {
            continue;
          }

          let unitType = detectUnitType({
            importMap: importedFromEffector,
            node: potentialUnit.node.init,
            domainMap,
            unitsMap, // Now we have base units
            config,
          });

          if (!unitType || unitType !== "computed") {
            continue;
          }

          unitsMap.set(potentialUnit.name, unitType);
          processedNames.add(potentialUnit.name);

          units.push({
            statement: potentialUnit.statement,
            node: potentialUnit.node,
            line: potentialUnit.line,
            name: potentialUnit.name,
            type: unitType,
          });
        }

        // Third pass: detect derived units (methods and properties on units)
        // These use both base and computed units
        for (let potentialUnit of potentialUnits) {
          if (!potentialUnit.name || processedNames.has(potentialUnit.name)) {
            continue;
          }

          // Handle CallExpression with methods: $store.map(), event.map(), etc.
          if (potentialUnit.node.init?.type === "CallExpression") {
            let unitType = detectUnitType({
              importMap: importedFromEffector,
              node: potentialUnit.node.init,
              domainMap,
              unitsMap,
              config,
            });

            if (unitType) {
              unitsMap.set(potentialUnit.name, unitType);
              processedNames.add(potentialUnit.name);

              units.push({
                statement: potentialUnit.statement,
                node: potentialUnit.node,
                line: potentialUnit.line,
                name: potentialUnit.name,
                type: unitType,
              });
              continue;
            }
          }

          // Handle MemberExpression (properties): effect.pending, store.updates, etc.
          if (potentialUnit.node.init?.type === "MemberExpression") {
            let unitType = detectUnitType({
              importMap: importedFromEffector,
              node: potentialUnit.node.init,
              domainMap,
              unitsMap,
              config,
            });

            if (unitType) {
              unitsMap.set(potentialUnit.name, unitType);
              processedNames.add(potentialUnit.name);

              units.push({
                statement: potentialUnit.statement,
                node: potentialUnit.node,
                line: potentialUnit.line,
                name: potentialUnit.name,
                type: unitType,
              });
            }
          }
        }

        // After all units are collected, determine dependencies
        // Find which domains are used by other units
        let usedDomains = new Set<string>();
        for (let unit of units) {
          if (
            unit.node.init?.type === "CallExpression" &&
            unit.node.init.callee.type === "MemberExpression"
          ) {
            let { object } = unit.node.init.callee;
            if (object.type === "Identifier" && domainMap.has(object.name)) {
              usedDomains.add(object.name);
            }
          }
        }

        // Mark domains that are used by others
        for (let unit of units) {
          if (unit.type === "domain" && unit.name) {
            unit.isUsedByOthers = usedDomains.has(unit.name);
          }
        }

        // Sort units by line number to validate against source order
        units.sort((a, b) => a.line - b.line);

        // Validate order after all units are collected
        let violations = validateOrder({ config, units });

        if (violations.length === 0) {
          return;
        }

        // Report first violation with fix
        let firstViolation = violations[0];

        if (!firstViolation) {
          return;
        }

        let fix = generateFix({
          allTopLevelStatements,
          sourceCode,
          config,
          units,
        });

        context.report({
          data: {
            expected: firstViolation.expectedType,
            current: firstViolation.currentType,
          },
          node: firstViolation.unit.node,
          messageId: "incorrectOrder",
          fix: fix ?? undefined,
        });
      },

      VariableDeclaration: (declarationNode) => {
        // Collect top-level statements (not nested inside functions/classes/etc.)
        let ancestors = context.sourceCode.getAncestors(declarationNode);
        let isTopLevel = ancestors.every(
          (n) => n.type === "Program" || n.type === "ExportNamedDeclaration"
        );
        if (isTopLevel) {
          let exportNode = ancestors.find(
            (n) => n.type === "ExportNamedDeclaration"
          );
          let statement = exportNode ?? declarationNode;
          let line = declarationNode.loc?.start.line ?? 0;
          // Only add if not already added via ExportNamedDeclaration
          if (!exportNode) {
            allTopLevelStatements.push({ statement, line });
          }
        }

        for (let node of declarationNode.declarations) {
          // Check if this is an Effector unit declaration
          // Can be CallExpression (createStore(), $store.map()) or MemberExpression (effect.pending)
          if (
            node.init?.type !== "CallExpression" &&
            node.init?.type !== "MemberExpression"
          ) {
            continue;
          }

          // First pass: collect all domains
          // Try to detect if this is a domain creation
          if (
            node.init.type === "CallExpression" &&
            node.init.callee.type === "Identifier"
          ) {
            let functionName = node.init.callee.name;
            if (importedFromEffector.has(functionName)) {
              for (let [groupName, groupOptions] of Object.entries(
                config.groups
              )) {
                if (
                  groupOptions?.factories.includes(functionName) &&
                  groupName === "domain"
                ) {
                  if (node.id.type === "Identifier") {
                    domainMap.set(node.id.name, true);
                  }
                }
              }
            }
          }

          // Store potential unit for second pass
          let nodeAncestors = context.sourceCode.getAncestors(node);
          let exportNode = nodeAncestors.find(
            (n) => n.type === "ExportNamedDeclaration"
          );
          let statement = exportNode ?? declarationNode;
          let line = node.loc?.start.line ?? 0;
          let name = node.id.type === "Identifier" ? node.id.name : undefined;
          potentialUnits.push({
            statement,
            node,
            line,
            name,
          });
        }
      },

      ExportNamedDeclaration: (exportNode) => {
        // Collect top-level export statements
        let ancestors = context.sourceCode.getAncestors(exportNode);
        let isTopLevel = ancestors.every((n) => n.type === "Program");
        if (isTopLevel) {
          let line = exportNode.loc?.start.line ?? 0;
          allTopLevelStatements.push({ statement: exportNode, line });
        }
      },

      ImportDeclaration: (node) => {
        extractImportedFrom({
          importMap: importedFromEffector,
          packageName: config.packages,
          node,
        });
      },
    };
  },
  meta: {
    schema: [
      {
        properties: {
          groups: {
            additionalProperties: {
              properties: {
                factories: {
                  items: { type: "string" },
                  type: "array",
                },
              },
              type: "object",
            },
            type: "object",
          },
          customFactories: {
            additionalProperties: {
              oneOf: [
                { type: "string" },
                { items: { type: "string" }, type: "array" },
              ],
            },
            type: "object",
          },
          packages: {
            oneOf: [
              { type: "string" },
              { items: { type: "string" }, type: "array" },
            ],
          },
          emptyLinesBetweenGroups: {
            type: "number",
            minimum: 0,
          },
          order: {
            items: { type: "string" },
            type: "array",
          },
        },
        additionalProperties: false,
        type: "object",
      },
    ],
    docs: {
      url: "https://github.com/zeroqs/eslint-plugin-effector-units-order/rule/keep-units-order",
      description: "Enforce consistent units order.",
    },
    messages: {
      incorrectOrder:
        'Unit type "{{current}}" should come before "{{expected}}"',
    },
    type: "suggestion",
    fixable: "code",
  },
  name: "keep-units-order",
  defaultOptions: [{}],
});
