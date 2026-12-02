import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import CardPropertiesEntry from '@/components/Card/CardPropertiesEntry'

describe('CardPropertiesEntry.vue', () => {
  const { plugins } = CoreSetup.init().useAll()

  const mountEntry = (props = {}) => {
    return mount(CardPropertiesEntry, {
      global: { plugins },
      props: { title: 'Nationality', icon: 'tag', ...props },
      slots: { default: 'Luxembourg' }
    })
  }

  // Pins the markup document cards rely on: the label stays for screen readers only.
  it('keeps the label visually hidden by default', () => {
    const wrapper = mountEntry()
    expect(wrapper.find('.visually-hidden').text()).toBe('Nationality:')
    expect(wrapper.find('.card-properties-entry__label').exists()).toBe(false)
  })

  it('shows a label column with label', () => {
    const wrapper = mountEntry({ label: true })
    expect(wrapper.find('.card-properties-entry__label').text()).toBe('Nationality')
  })

  it('drops the hidden label and the tooltip title with label', () => {
    const wrapper = mountEntry({ label: true })
    expect(wrapper.find('.visually-hidden').exists()).toBe(false)
    expect(wrapper.find('.card-properties-entry__icon').attributes('title')).toBeUndefined()
  })

  it('renders the value in the body color with label', () => {
    const wrapper = mountEntry({ label: true })
    expect(wrapper.find('.card-properties-entry__value').classes()).toContain('text-body')
  })
})
