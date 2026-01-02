import type { TSESTree } from "@typescript-eslint/types";

import type { UnitInfo } from "../utils/validate-order";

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

    return {
      "Program:exit": () => {
        // Second pass: determine unit types now that all domains are known
        let units: UnitInfo[] = [];
        for (let potentialUnit of potentialUnits) {
          // Skip if not a CallExpression
          if (potentialUnit.node.init?.type !== "CallExpression") {
            continue;
          }

          let unitType = detectUnitType({
            importMap: importedFromEffector,
            node: potentialUnit.node.init,
            domainMap,
            config,
          });

          if (!unitType) {
            continue;
          }

          units.push({
            statement: potentialUnit.statement,
            node: potentialUnit.node,
            line: potentialUnit.line,
            name: potentialUnit.name,
            type: unitType,
          });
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
        for (let node of declarationNode.declarations) {
          // Check if this is an Effector unit declaration
          if (node.init?.type !== "CallExpression") {
            continue;
          }

          // First pass: collect all domains
          // Try to detect if this is a domain creation
          if (node.init.callee.type === "Identifier") {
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
          let ancestors = context.sourceCode.getAncestors(node);
          let exportNode = ancestors.find(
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
