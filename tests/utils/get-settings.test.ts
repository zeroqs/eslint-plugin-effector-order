import { describe, expect, it } from 'vitest'

import type { EffectorOrderOptions } from '../../types/config'

import { getSettings } from '../../utils/get-settings'

describe('get-settings', () => {
  it('throws an error when an invalid setting is provided', () => {
    expect(() => {
      getSettings({
        'effector-units-order': {
          invalidOption1: 'value',
          invalidOption2: 'value',
        },
      })
    }).toThrowError(
      'Invalid effector-units-order setting(s): invalidOption1, invalidOption2',
    )
  })

  it('accepts official settings provided', () => {
    let allowedOptions: EffectorOrderOptions = {
      customFactories: {
        permissionsFactory: 'stores',
        tableStateFactory: 'stores',
      },
      order: ['domain', 'events', 'effects', 'stores', 'computed'],
      packages: ['effector', 'patronum'],
      emptyLinesBetweenGroups: 1,
    }

    expect(() => {
      getSettings({
        'effector-units-order': allowedOptions,
      })
    }).not.toThrowError()
  })

  it('returns normalized config when config is not found', () => {
    let result = getSettings({})

    expect(result).toBeDefined()
    expect(result).toHaveProperty('order')
    expect(result).toHaveProperty('groups')
    expect(result).toHaveProperty('emptyLinesBetweenGroups')
    expect(result).toHaveProperty('packages')
  })

  it('returns normalized config with defaults when config is invalid', () => {
    let invalidConfigs = [
      getSettings({ 'effector-units-order': null }),
      getSettings({ 'effector-units-order': 'string' }),
      getSettings({ 'effector-units-order': 123 }),
      getSettings({ 'effector-units-order': [] }),
    ]

    for (let result of invalidConfigs) {
      expect(result.order).toEqual([
        'domain',
        'events',
        'effects',
        'stores',
        'computed',
      ])
      expect(result.packages).toEqual(['effector', 'patronum'])
      expect(result.emptyLinesBetweenGroups).toBe(1)
      expect(result.groups).toBeDefined()
      expect(result.groups['domain']).toBeDefined()
      expect(result.groups['events']).toBeDefined()
      expect(result.groups['effects']).toBeDefined()
      expect(result.groups['stores']).toBeDefined()
      expect(result.groups['computed']).toBeDefined()
    }
  })
})
