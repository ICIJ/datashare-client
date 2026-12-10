import { mount } from '@vue/test-utils'

import AppBadge from '@/components/AppBadge/AppBadge'

describe('AppBadge.vue', () => {
  it('shows the label', () => {
    const wrapper = mount(AppBadge, { props: { label: 'beta' } })
    expect(wrapper.text()).toBe('beta')
  })

  it('is light blue (info) by default', () => {
    const wrapper = mount(AppBadge, { props: { label: 'beta' } })
    expect(wrapper.classes()).toEqual(expect.arrayContaining(['bg-info-subtle', 'text-info']))
  })

  it('takes the colors of its variant', () => {
    const wrapper = mount(AppBadge, { props: { label: 'new', variant: 'success' } })
    expect(wrapper.classes()).toEqual(expect.arrayContaining(['bg-success-subtle', 'text-success']))
  })
})
