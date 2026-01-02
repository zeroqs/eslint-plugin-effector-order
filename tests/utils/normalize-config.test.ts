import { describe, expect, it } from 'vitest'

import type { EffectorOrderOptions } from '../../types/config'

import { normalizeConfig } from '../../utils/normalize-config'

describe('normalize-config', () => {
  it('returns default config when empty options provided', () => {
    let result = normalizeConfig({})

    expect(result.order).toEqual([
      'domain',
      'events',
      'effects',
      'stores',
      'computed',
    ])
    expect(result.packages).toEqual(['effector', 'patronum'])
    expect(result.emptyLinesBetweenGroups).toBe(1)
    expect(result.groups).toHaveProperty('domain')
    expect(result.groups).toHaveProperty('events')
    expect(result.groups).toHaveProperty('effects')
    expect(result.groups).toHaveProperty('stores')
    expect(result.groups).toHaveProperty('computed')
  })

  it('uses provided order', () => {
    let config: EffectorOrderOptions = {
      order: ['domain', 'events'],
    }

    let result = normalizeConfig(config)

    expect(result.order).toEqual(['domain', 'events'])
  })

  it('uses provided packages', () => {
    let config: EffectorOrderOptions = {
      packages: ['effector', 'patronum', 'effector-react'],
    }

    let result = normalizeConfig(config)

    expect(result.packages).toEqual(['effector', 'patronum', 'effector-react'])
  })

  it('uses provided emptyLinesBetweenGroups', () => {
    let config: EffectorOrderOptions = {
      emptyLinesBetweenGroups: 2,
    }

    let result = normalizeConfig(config)

    expect(result.emptyLinesBetweenGroups).toBe(2)
  })

  it('merges customFactories into groups', () => {
    let config: EffectorOrderOptions = {
      customFactories: {
        permissionsFactory: 'stores',
        tableStateFactory: 'stores',
      },
    }

    let result = normalizeConfig(config)

    expect(result.groups['stores']?.factories).toContain('createStore')
    expect(result.groups['stores']?.factories).toContain('tableStateFactory')
    expect(result.groups['stores']?.factories).toContain('permissionsFactory')
  })

  it('merges user-defined groups with default groups', () => {
    let config: EffectorOrderOptions = {
      groups: {
        events: { factories: ['createCustomEvent'] },
      },
    }

    let result = normalizeConfig(config)

    expect(result.groups['events']?.factories).toContain('createEvent')
    expect(result.groups['events']?.factories).toContain('createCustomEvent')
  })

  it('creates groups for order items that do not exist', () => {
    let config: EffectorOrderOptions = {
      order: ['domain', 'customGroup'],
    }

    let result = normalizeConfig(config)

    expect(result.groups['customGroup']).toBeDefined()
    expect(result.groups['customGroup']?.factories).toEqual([])
  })

  it('handles customFactories with multiple unit types', () => {
    let config: EffectorOrderOptions = {
      customFactories: {
        multiFactory: ['events', 'stores'],
      },
    }

    let result = normalizeConfig(config)

    expect(result.groups['events']?.factories).toContain('multiFactory')
    expect(result.groups['stores']?.factories).toContain('multiFactory')
  })

  it('creates new group when customFactories references non-existent group', () => {
    let config: EffectorOrderOptions = {
      customFactories: {
        myCustomFactory: 'customGroup',
      },
    }

    let result = normalizeConfig(config)

    expect(result.groups['customGroup']).toBeDefined()
    expect(result.groups['customGroup']?.factories).toEqual(['myCustomFactory'])
  })

  it('merges user-defined group that does not exist in defaults', () => {
    let config: EffectorOrderOptions = {
      groups: {
        customGroup: { factories: ['customFactory'] },
      },
    }

    let result = normalizeConfig(config)

    expect(result.groups['customGroup']).toBeDefined()
    expect(result.groups['customGroup']?.factories).toEqual(['customFactory'])
  })

  it('does not add duplicate factory when customFactories already exists in group', () => {
    let config: EffectorOrderOptions = {
      customFactories: {
        createEvent: 'events',
      },
    }

    let result = normalizeConfig(config)

    let eventsFactories = result.groups['events']?.factories ?? []
    let createEventCount = eventsFactories.filter(
      factory => factory === 'createEvent',
    ).length
    expect(createEventCount).toBe(1)
  })
})
