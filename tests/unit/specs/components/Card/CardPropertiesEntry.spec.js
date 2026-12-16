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

  // With a visible label the icon has no tooltip to show, so it must not sit above the card's
  // stretched link: a click on it opens the card like a click anywhere else.
  it('leaves the icon under the stretched link with label', () => {
    expect(mountEntry().find('.card-properties-entry__icon').classes()).toContain('above-stretched-link')
    expect(mountEntry({ label: true }).find('.card-properties-entry__icon').classes()).not.toContain('above-stretched-link')
  })

  // The label column truncates at 112px, so a long label such as "Registration number" needs its
  // full text on hover, above the card's stretched link.
  it('carries the full label as a tooltip above the stretched link with label', () => {
    const label = mountEntry({ label: true, title: 'Registration number' }).find('.card-properties-entry__label')
    expect(label.attributes('title') ?? label.attributes('data-original-title')).toBe('Registration number')
    expect(label.classes()).toContain('above-stretched-link')
  })

  it('keeps its own spacing by default', () => {
    expect(mountEntry().classes()).toEqual(expect.arrayContaining(['px-1', 'mb-2']))
  })

  it('leaves its spacing to its list with flush', () => {
    const classes = mountEntry({ flush: true }).classes()
    expect(classes).not.toContain('px-1')
    expect(classes).not.toContain('mb-2')
  })
})
