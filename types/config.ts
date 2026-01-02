/**
 * Main configuration options for the rule.
 */
export interface EffectorOrderOptions {
  /**
   * Custom factories and their types
   * Allows specifying which type a custom factory belongs to.
   * @example { 'authFactory': 'auth', 'apiFactory': 'api' }
   */
  customFactories?: Record<string, UnitType[] | UnitType>;

  /**
   * Definition of groups and their factories
   * If not specified, default groups will be used.
   * @example { 'auth': { factories: ['authFactory'] }, 'api': { factories: ['apiFactory'] } }
   */
  groups?: Record<string, GroupOptions>;

  /**
   * Number of empty lines between groups.
   * @default 1
   */
  emptyLinesBetweenGroups?: number;

  /**
   * Package names to detect imports from.
   * @default ['effector', 'patronum']
   * @example ['effector', 'patronum', 'effector-react']
   */
  packages?: string[];

  /**
   * Order of unit groups.
   * @example ['domain', 'events', 'effects', 'stores', 'computed', 'api', 'auth']
   */
  order?: UnitType[];
}

/**
 * Options for a unit group.
 */
export interface GroupOptions {
  /**
   * Methods and properties that create units of this type.
   * Format: "unitType.methodOrProperty".
   * @example ['stores.map', 'effects.pending', 'computed.restore']
   */
  derivedMethods?: string[];

  /**
   * List of factories that belong to this group.
   * @example ['authFactory', 'apiFactory']
   */
  factories: string[];
}

/**
 * Effector unit type (standard and custom).
 */
export type UnitType =
  | "computed"
  | "effects"
  | "domain"
  | "events"
  | "stores"
  | string;
