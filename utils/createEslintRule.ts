import { ESLintUtils } from '@typescript-eslint/utils'

/**
 * Factory function for creating ESLint rules with consistent structure and
 * documentation.
 *
 *
 * @see {@link https://typescript-eslint.io/packages/utils/} - TypeScript ESLint
 */
export const createESLintRule = ESLintUtils.RuleCreator(
  name =>
    `https://github.com/zeroqs/eslint-plugin-effector-units-order/rule/${name}`,
)
