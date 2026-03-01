/**
 * Types for ESLint rule.
 */

import type { TSESLint } from '@typescript-eslint/utils'

/**
 * Type for error messages.
 */
export interface RuleMessages {
  incorrectOrder: string
  [key: string]: string
}

/**
 * Type for rule context.
 */
export type RuleContext = TSESLint.RuleContext<string, unknown[]>
