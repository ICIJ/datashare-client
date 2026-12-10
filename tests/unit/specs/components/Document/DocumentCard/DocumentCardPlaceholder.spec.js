import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import DocumentCardPlaceholder from '@/components/Document/DocumentCard/DocumentCardPlaceholder'

const mountPlaceholder = (props) => {
  const core = CoreSetup.init().useAll()
  return mount(DocumentCardPlaceholder, { global: { plugins: core.plugins }, props })
}

describe('DocumentCardPlaceholder.vue', () => {
  it('renders without throwing when the property list is empty', () => {
    expect(() => mountPlaceholder({ properties: [] })).not.toThrow()
    const wrapper = mountPlaceholder({ properties: [] })
    expect(wrapper.findAll('.item-card-placeholder__row')).toHaveLength(0)
    expect(wrapper.findAll('.item-card-placeholder')).toHaveLength(1)
  })

  it('renders the thumbnail and actions columns', () => {
    const wrapper = mountPlaceholder()
    expect(wrapper.find('.item-card-placeholder__thumbnail').exists()).toBe(true)
    expect(wrapper.find('.item-card-placeholder__actions').exists()).toBe(true)
  })

  it('forwards repeat and verticalActions', () => {
    const wrapper = mountPlaceholder({ repeat: 2, verticalActions: true })
    expect(wrapper.findAll('.item-card-placeholder')).toHaveLength(2)
    expect(wrapper.find('.item-card-placeholder__actions--vertical').exists()).toBe(true)
  })
})
