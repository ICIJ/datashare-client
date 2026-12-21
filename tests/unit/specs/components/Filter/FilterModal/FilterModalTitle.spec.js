import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import FilterModalTitle from '@/components/Filter/FilterModal/FilterModalTitle'

describe('FilterModalTitle.vue', () => {
  let global

  beforeEach(() => {
    const core = CoreSetup.init().useAll()
    global = { plugins: core.plugins }
  })

  function mountTitle(filter = {}) {
    const props = { filter: { name: 'path', ...filter }, sort: { sortBy: '_count', orderBy: 'desc' } }
    const slots = { actions: '<button class="my-action" />' }
    return mount(FilterModalTitle, { global, props, slots })
  }

  it('renders the actions just before the sort dropdown', () => {
    const wrapper = mountTitle()
    const action = wrapper.find('.my-action')
    const sort = wrapper.find('.filters-panel-section-filter-title-sort')
    expect(action.exists()).toBe(true)
    expect(action.element.nextElementSibling).toBe(sort.element)
  })

  it('renders the actions when the sort is hidden', () => {
    const wrapper = mountTitle({ hideSort: true })
    expect(wrapper.find('.my-action').exists()).toBe(true)
  })
})
