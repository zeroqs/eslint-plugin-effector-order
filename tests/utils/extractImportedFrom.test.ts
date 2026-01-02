import { parse } from '@typescript-eslint/parser'
import { describe, expect, it } from 'vitest'

import { extractImportedFrom } from '../../utils/extractImportedFrom'

describe('extractImportedFrom', () => {
  it('handles string package name (not array)', () => {
    let code = "import { createEvent } from 'effector'"
    let ast = parse(code, {
      sourceType: 'module',
      ecmaVersion: 2020,
    })

    let importMap = new Map<string, string>()
    let importNode = ast.body[0]

    if (importNode?.type === 'ImportDeclaration') {
      extractImportedFrom({
        packageName: 'effector',
        node: importNode,
        importMap,
      })
    }

    expect(importMap.has('createEvent')).toBeTruthy()
    expect(importMap.get('createEvent')).toBe('effector')
  })

  it('handles array package names', () => {
    let code = "import { createEvent } from 'effector'"
    let ast = parse(code, {
      sourceType: 'module',
      ecmaVersion: 2020,
    })

    let importMap = new Map<string, string>()
    let importNode = ast.body[0]

    if (importNode?.type === 'ImportDeclaration') {
      extractImportedFrom({
        packageName: ['effector', 'patronum'],
        node: importNode,
        importMap,
      })
    }

    expect(importMap.has('createEvent')).toBeTruthy()
    expect(importMap.get('createEvent')).toBe('effector')
  })
})
