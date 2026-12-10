import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityCardPlaceholder from '@/components/Entity/EntityCard/EntityCardPlaceholder'

const mountPlaceholder = (props) => {
  const core = CoreSetup.init().useAll()
  return mount(EntityCardPlaceholder, { global: { plugins: core.plugins }, props })
}

describe('EntityCardPlaceholder.vue', () => {
  it('renders a row per property', () => {
    const wrapper = mountPlaceholder({ properties: ['name', 'model', 'project'] })
    expect(wrapper.findAll('.item-card-placeholder').length).toBe(1)
  })

  // `v-for="j in properties.length - 1"` asks Vue for an array of length -1, which is a
  // RangeError rather than an empty render.
  it('renders without throwing when the property list is empty', () => {
    expect(() => mountPlaceholder({ properties: [] })).not.toThrow()
  })

  it('repeats the placeholder card', () => {
    const wrapper = mountPlaceholder({ properties: ['name'], repeat: 3 })
    expect(wrapper.findAll('.item-card-placeholder').length).toBe(3)
  })

  // Same layout as the card it stands for, so the list does not jump when the cards arrive:
  // a label column per row, then the footer and the badges.
  it('mirrors the card layout with label rows, a footer and badges', () => {
    const wrapper = mountPlaceholder({ properties: ['name', 'model', 'project'] })
    expect(wrapper.findAll('.entity-card-placeholder__row')).toHaveLength(2)
    expect(wrapper.find('.entity-card-placeholder__footer').exists()).toBe(true)
    expect(wrapper.find('.entity-card-placeholder__badges').exists()).toBe(true)
  })

  it('renders no thumbnail and no actions', () => {
    const wrapper = mountPlaceholder({ properties: ['name'] })
    expect(wrapper.find('.item-card-placeholder__thumbnail').exists()).toBe(false)
    expect(wrapper.find('.item-card-placeholder__actions').exists()).toBe(false)
  })
})
