import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityCardPropertiesEntry from '@/components/Entity/EntityCard/EntityCardPropertiesEntry'

const entity = {
  entityId: 'NK-7f3a',
  model: 'ftm',
  entityType: 'Person',
  documentIds: ['doc-1', 'doc-2'],
  properties: { ftm_name: ['Jane Doe', 'J. Doe'], ftm_country: ['tm'] }
}

const mountWith = (component, props) => {
  const core = CoreSetup.init().useAll().useRouterWithoutGuards()
  return mount(component, { global: { plugins: core.plugins }, props })
}

describe('EntityCardPropertiesEntry.vue', () => {
  it('renders every value of a multi-valued property', () => {
    const wrapper = mountWith(EntityCardPropertiesEntry, { entity, property: 'ftm_name' })
    expect(wrapper.text()).toContain('Jane Doe')
    expect(wrapper.text()).toContain('J. Doe')
  })

  it('renders every value when there are no more than three', () => {
    const many = { ...entity, properties: { ftm_alias: ['a', 'b', 'c'] } }
    const wrapper = mountWith(EntityCardPropertiesEntry, { entity: many, property: 'ftm_alias' })
    expect(wrapper.find('.entity-card-properties-entry__values').text()).toBe('a, b, c')
  })

  it('caps the list at three values and marks the rest with an ellipsis', () => {
    const many = { ...entity, properties: { ftm_alias: ['a', 'b', 'c', 'd', 'e'] } }
    const wrapper = mountWith(EntityCardPropertiesEntry, { entity: many, property: 'ftm_alias' })
    // The visible span only: the value container also holds the visually-hidden full list.
    expect(wrapper.find('.entity-card-properties-entry__values').text()).toBe('a, b, c\u2026')
  })

  it('carries the full list as a tooltip title when it is capped', () => {
    const many = { ...entity, properties: { ftm_alias: ['a', 'b', 'c', 'd', 'e'] } }
    const wrapper = mountWith(EntityCardPropertiesEntry, { entity: many, property: 'ftm_alias' })
    expect(wrapper.find('.entity-card-properties-entry__values').attributes('title')).toBe('a, b, c, d, e')
  })

  // The visually-hidden span already reads the whole list, so the truncated one is hidden from
  // screen readers rather than read before it.
  it('hides the truncated values from screen readers when it is capped', () => {
    const many = { ...entity, properties: { ftm_alias: ['a', 'b', 'c', 'd', 'e'] } }
    const wrapper = mountWith(EntityCardPropertiesEntry, { entity: many, property: 'ftm_alias' })
    expect(wrapper.find('.entity-card-properties-entry__values').attributes('aria-hidden')).toBe('true')
  })

  it('leaves the values to screen readers when nothing is hidden', () => {
    const few = { ...entity, properties: { ftm_alias: ['a', 'b'] } }
    const wrapper = mountWith(EntityCardPropertiesEntry, { entity: few, property: 'ftm_alias' })
    expect(wrapper.find('.entity-card-properties-entry__values').attributes('aria-hidden')).toBeUndefined()
  })

  // The card's stretched link overlays the whole card, which would swallow the hover.
  it('lifts a capped row above the card link so its tooltip shows', () => {
    const many = { ...entity, properties: { ftm_alias: ['a', 'b', 'c', 'd', 'e'] } }
    const wrapper = mountWith(EntityCardPropertiesEntry, { entity: many, property: 'ftm_alias' })
    expect(wrapper.find('.entity-card-properties-entry__values').classes()).toContain('above-stretched-link')
  })

  it('leaves an uncapped row under the card link, so a click on it opens the entity', () => {
    const few = { ...entity, properties: { ftm_alias: ['a', 'b'] } }
    const wrapper = mountWith(EntityCardPropertiesEntry, { entity: few, property: 'ftm_alias' })
    expect(wrapper.find('.entity-card-properties-entry__values').classes()).not.toContain('above-stretched-link')
  })

  it('carries no tooltip title when nothing is hidden', () => {
    const few = { ...entity, properties: { ftm_alias: ['a', 'b'] } }
    const wrapper = mountWith(EntityCardPropertiesEntry, { entity: few, property: 'ftm_alias' })
    expect(wrapper.find('.entity-card-properties-entry__values').attributes('title')).toBeUndefined()
  })

  it('labels an unmapped model property with its humanized key', () => {
    const wrapper = mountWith(EntityCardPropertiesEntry, { entity, property: 'ftm_country' })
    expect(wrapper.find('.card-properties-entry__label').text()).toBe('Country')
  })

  it('falls back to a dash when the entity does not carry the property', () => {
    const wrapper = mountWith(EntityCardPropertiesEntry, { entity, property: 'ftm_birthDate' })
    expect(wrapper.find('.card-properties-entry__value').text()).toBe('\u2014')
  })

  it('reads a root field such as entityType, not only a model property', () => {
    const wrapper = mountWith(EntityCardPropertiesEntry, { entity, property: 'entityType' })
    expect(wrapper.text()).toContain('Person')
  })
})
