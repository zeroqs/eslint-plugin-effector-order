import type { ESLint, Linter } from "eslint";

import { version as packageVersion, name as packageName } from "./package.json";
import keepUnitsOrder from "./rules/keep-units-order";

interface PluginConfigs {
  "recommended-legacy": Linter.LegacyConfig;
  recommended: Linter.Config;
}

interface BaseOptions {
  emptyLinesBetweenGroups: number;
  order: string[];
}

let pluginName = "effector-order";

export let rules = {
  "keep-units-order": keepUnitsOrder,
} as unknown as ESLint.Plugin["rules"];

let plugin = {
  meta: {
    version: packageVersion,
    name: packageName,
  },
  rules,
} as unknown as ESLint.Plugin;

function getRules(options: BaseOptions): Linter.RulesRecord {
  return Object.fromEntries(
    Object.keys(plugin.rules!).map((ruleName) => [
      `${pluginName}/${ruleName}`,
      ["error", options],
    ])
  );
}

function createConfig(options: BaseOptions): Linter.Config {
  return {
    plugins: {
      [pluginName]: plugin,
    },
    rules: getRules(options),
  };
}

function createLegacyConfig(options: BaseOptions): Linter.LegacyConfig {
  return {
    rules: getRules(options),
    plugins: [pluginName],
  };
}

export let configs: PluginConfigs = {
  "recommended-legacy": createLegacyConfig({
    order: ["domain", "events", "effects", "stores", "computed"],
    emptyLinesBetweenGroups: 1,
  }),
  recommended: createConfig({
    order: ["domain", "events", "effects", "stores", "computed"],
    emptyLinesBetweenGroups: 1,
  }),
};

export default {
  ...plugin,
  configs,
} as { configs: PluginConfigs } & ESLint.Plugin;
