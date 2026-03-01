import type {
  EffectorOrderOptions,
  GroupOptions,
  UnitType,
} from "../types/config";

/**
 * Default factory mappings for standard Effector groups.
 *
 * Groups categorize Effector units, and each group contains a list of factories
 * that create units of that type. Factories are nested in groups because:
 *
 * 1. One group can contain multiple factories (e.g., 'computed' has both 'or' and 'combine')
 * 2. Users can add custom factories to existing groups via customFactories option
 * 3. This allows flexible configuration while maintaining clear categorization.
 *
 * @example
 * // Default group "events" contains only one factory:
 * events: {
 *   factories: ['createEvent']
 * }
 *
 * // But users can add custom factories via customFactories:
 * customFactories: {
 *   'tableStateFactory': 'stores',      // Adds 'tableStateFactory' to 'stores' group
 *   'permissionsFactory': 'stores'       // Adds 'permissionsFactory' to 'stores' group
 * }
 *
 * // After normalization, the "stores" group will contain:
 * stores: {
 *   factories: ['createStore', 'tableStateFactory', 'permissionsFactory']
 * }
 *
 * @example
 * // Full configuration example:
 * {
 *   order: ['domain', 'events', 'effects', 'stores', 'computed'],
 *   groups: {
 *     events: { factories: ['createEvent'] },
 *     stores: { factories: ['createStore'] }
 *   },
 *   customFactories: {
 *     'tableStateFactory': 'stores',
 *     'permissionsFactory': 'stores'
 *   }
 * }
 * // The order array defines the required sequence of groups in code
 */
const DEFAULT_GROUPS: Record<string, GroupOptions> = {
  computed: {
    factories: ["or", "combine", "merge", "attach", "forward"],
    derivedMethods: [
      // Derived stores (идут после базовых stores)
      "stores.map",        // $store.map() → computed store
      "effects.pending",   // effect.pending → computed store
      "effects.inFlight",  // effect.inFlight → computed store
      // Derived events на computed тоже идут в computed
      "computed.map",      // merge([...]).map() → computed
    ],
  },
  effects: {
    factories: ["createEffect"],
    derivedMethods: [
      "effects.map",       // effect.map() → effect
      "effects.prepend",   // effect.prepend() → effect
      "effects.filterMap", // effect.filterMap() → effect
    ],
  },
  domain: {
    factories: ["createDomain"],
  },
  events: {
    factories: ["createEvent"],
    derivedMethods: [
      // Event Methods, которые создают derived events
      "events.prepend",    // event.prepend() → event
      "events.map",        // event.map() → event
      "events.filter",     // event.filter() → event
      "events.filterMap",  // event.filterMap() → event
      // Store Properties, которые возвращают events
      "stores.updates",    // store.updates → event
      "stores.reinit",     // store.reinit → event
      // Effect Properties, которые возвращают events
      "effects.done",      // effect.done → event
      "effects.doneData",  // effect.doneData → event
      "effects.fail",      // effect.fail → event
      "effects.failData",  // effect.failData → event
      "effects.finally",   // effect.finally → event
    ],
  },
  stores: {
    factories: ["createStore"],
  },
};

/**
 * Default order if not specified.
 */
const DEFAULT_ORDER: UnitType[] = [
  "domain",
  "events",
  "effects",
  "stores",
  "computed",
];

/**
 * Default packages to detect imports.
 */
const DEFAULT_PACKAGES = ["effector", "patronum"];

/**
 * Normalized configuration with all defaults applied.
 */
export interface NormalizedConfig {
  groups: Record<string, GroupOptions>;
  emptyLinesBetweenGroups: number;
  packages: string[];
  order: UnitType[];
}

/**
 * Normalizes and validates EffectorOrderOptions
 * Applies default values and merges customFactories into groups.
 *
 * @param options - Raw configuration options from user.
 * @returns Normalized configuration with all defaults applied.
 */
export function normalizeConfig(
  options: EffectorOrderOptions = {}
): NormalizedConfig {
  let order = options.order ?? DEFAULT_ORDER;

  let packages = options.packages ?? DEFAULT_PACKAGES;

  let emptyLinesBetweenGroups = options.emptyLinesBetweenGroups ?? 1;

  let groups: Record<string, GroupOptions> = {
    ...DEFAULT_GROUPS,
  };

  if (options.groups) {
    for (let [groupName, groupOptions] of Object.entries(options.groups)) {
      groups[groupName] = {
        ...groups[groupName],
        ...groupOptions,
        factories: [
          ...(groups[groupName]?.factories ?? []),
          ...groupOptions.factories,
        ],
        derivedMethods: [
          ...(groups[groupName]?.derivedMethods ?? []),
          ...(groupOptions.derivedMethods ?? []),
        ],
      };
    }
  }

  if (options.customFactories) {
    for (let [factoryName, unitTypes] of Object.entries(
      options.customFactories
    )) {
      let types = Array.isArray(unitTypes) ? unitTypes : [unitTypes];

      for (let unitType of types) {
        groups[unitType] ??= { factories: [] };

        if (!groups[unitType].factories.includes(factoryName)) {
          groups[unitType].factories.push(factoryName);
        }
      }
    }
  }

  // Validate that all order items have corresponding groups
  for (let orderItem of order) {
    groups[orderItem] ??= { factories: [] };
  }

  return {
    emptyLinesBetweenGroups,
    packages,
    groups,
    order,
  };
}
