import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import ItemCardPlaceholder from '@/components/Card/ItemCardPlaceholder'

const mountPlaceholder = (props, slots) => {
  const core = CoreSetup.init().useAll()
  return mount(ItemCardPlaceholder, { global: { plugins: core.plugins }, props, slots })
}

describe('ItemCardPlaceholder.vue', () => {
  it('renders without throwing when the property list is empty', () => {
    expect(() => mountPlaceholder({ properties: [] })).not.toThrow()
    const wrapper = mountPlaceholder({ properties: [] })
    expect(wrapper.findAll('.item-card-placeholder__row')).toHaveLength(0)
    expect(wrapper.findAll('.item-card-placeholder')).toHaveLength(1)
  })

  it('renders a row per property after the title', () => {
    expect(mountPlaceholder({ properties: ['a', 'b', 'c'] }).findAll('.item-card-placeholder__row')).toHaveLength(2)
    expect(mountPlaceholder({ properties: ['a'] }).findAll('.item-card-placeholder__row')).toHaveLength(0)
  })

  it('repeats the card', () => {
    expect(mountPlaceholder({ repeat: 3 }).findAll('.item-card-placeholder')).toHaveLength(3)
    expect(mountPlaceholder({ repeat: 0 }).findAll('.item-card-placeholder')).toHaveLength(0)
  })

  it('hides the thumbnail and actions columns on demand', () => {
    const wrapper = mountPlaceholder({ hideThumbnail: true, hideActions: true })
    expect(wrapper.find('.item-card-placeholder__thumbnail').exists()).toBe(false)
    expect(wrapper.find('.item-card-placeholder__actions').exists()).toBe(false)
  })

  it('shows the thumbnail and actions columns by default', () => {
    const wrapper = mountPlaceholder()
    expect(wrapper.find('.item-card-placeholder__thumbnail').exists()).toBe(true)
    expect(wrapper.find('.item-card-placeholder__actions').exists()).toBe(true)
  })

  it('hides the thumbnail when the properties do not include it', () => {
    const wrapper = mountPlaceholder({ properties: ['title', 'contentType'] })
    expect(wrapper.find('.item-card-placeholder__thumbnail').exists()).toBe(false)
  })

  it('stacks the actions vertically', () => {
    const wrapper = mountPlaceholder({ verticalActions: true })
    expect(wrapper.find('.item-card-placeholder__actions--vertical').exists()).toBe(true)
  })

  it('renders the row and footer slots', () => {
    const slots = { row: '<span class="custom-row" />', footer: '<span class="custom-footer" />' }
    const wrapper = mountPlaceholder({ properties: ['a', 'b', 'c'] }, slots)
    expect(wrapper.findAll('.custom-row')).toHaveLength(2)
    expect(wrapper.findAll('.custom-footer')).toHaveLength(1)
  })
})
