import type { TSESLint } from '@typescript-eslint/utils'

import type { EffectorOrderOptions } from '../types/config'
import type {NormalizedConfig} from './normalize-config';

import {  normalizeConfig } from './normalize-config'

/**
 * Key in ESLint settings where effector-units-order config is stored.
 */
const SETTINGS_KEY = 'effector-units-order'

/**
 * Valid option keys in EffectorOrderOptions.
 */
const VALID_OPTION_KEYS = [
  'order',
  'groups',
  'emptyLinesBetweenGroups',
  'customFactories',
  'packages',
] as const

/**
 * Extracts and normalizes effector-units-order configuration from ESLint settings
 * Returns normalized config with all defaults applied.
 *
 * @param settings - ESLint shared configuration settings.
 * @returns NormalizedConfig with all defaults applied.
 * @throws Error if invalid options are found in configuration.
 */
export function getSettings(
  settings: TSESLint.SharedConfigurationSettings = {},
): NormalizedConfig {
  let config = settings[SETTINGS_KEY]

  if (!config || typeof config !== 'object' || Array.isArray(config))
    {return normalizeConfig({})}

  let invalidOptions = getInvalidOptions(config as Record<string, unknown>)

  if (invalidOptions.length > 0) {
    throw new Error(
      `Invalid effector-units-order setting(s): ${invalidOptions.join(', ')}`,
    )
  }

  return normalizeConfig(config as EffectorOrderOptions)
}

/**
 * Checks configuration object for invalid option keys.
 *
 * @param config - Configuration object to validate.
 * @returns Array of invalid option keys found in config.
 */
function getInvalidOptions(config: Record<string, unknown>): string[] {
  let invalidOptions: string[] = []

  for (let key of Object.keys(config)) {
    if (
      !VALID_OPTION_KEYS.includes(key as (typeof VALID_OPTION_KEYS)[number])
    ) {
      invalidOptions.push(key)
    }
  }

  return invalidOptions
}
