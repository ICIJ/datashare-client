import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityToolbar from '@/components/Entity/EntityToolbar/EntityToolbar'
import SearchBarInput from '@/components/Search/SearchBar/SearchBarInput'
import SearchBarInputDropdownForProjects from '@/components/Search/SearchBar/SearchBarInputDropdownForProjects'

// useCompact measures the element, which jsdom always reports as 0 wide.
vi.mock('@/composables/useCompact', async () => {
  const { computed } = await vi.importActual('vue')
  return { useCompact: () => ({ compact: computed(() => false) }) }
})

describe('EntityToolbar.vue', () => {
  const core = CoreSetup.init().useAll()
  core.config.set('projects', [{ name: 'banana-papers' }, { name: 'flowera' }])

  const mountToolbar = (props = {}) => {
    return mount(EntityToolbar, { props: { toggleSidebar: true, ...props }, global: { plugins: core.plugins } })
  }

  const input = wrapper => wrapper.find('input')

  // A placeholder disappears once the user types and is not a reliable name for assistive tech.
  it('names the input for screen readers', () => {
    expect(input(mountToolbar()).attributes('aria-label')).toBe('Search entities')
  })

  it('shows the submitted query in the input', () => {
    expect(input(mountToolbar({ query: 'Jane' })).element.value).toBe('Jane')
  })

  it('follows a new query, e.g. after browser back', async () => {
    const wrapper = mountToolbar({ query: 'Jane' })
    await wrapper.setProps({ query: 'John' })
    expect(input(wrapper).element.value).toBe('John')
  })

  it('emits the typed query on submit', async () => {
    const wrapper = mountToolbar()
    await input(wrapper).setValue('Jane')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('submit')).toEqual([['Jane']])
  })

  it('emits an empty query for a blank submit', async () => {
    const wrapper = mountToolbar()
    await input(wrapper).setValue('   ')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('submit')).toEqual([['']])
  })

  it('emits an empty query when a query is cleared', async () => {
    const wrapper = mountToolbar({ query: 'Jane' })
    await wrapper.findComponent(SearchBarInput).vm.$emit('clear')
    expect(wrapper.emitted('submit')).toEqual([['']])
  })

  it('does not submit on clear without a query', async () => {
    const wrapper = mountToolbar({ query: '' })
    await wrapper.findComponent(SearchBarInput).vm.$emit('clear')
    expect(wrapper.emitted('submit')).toBeUndefined()
  })

  it('uses the entities placeholder', () => {
    expect(input(mountToolbar()).attributes('placeholder')).toBe('Type entities')
  })

  it('toggles the filters', async () => {
    const wrapper = mountToolbar()
    expect(wrapper.find('.button-toggle-filters').attributes()).not.toHaveProperty('disabled')
    await wrapper.find('.button-toggle-filters').trigger('click')
    expect(wrapper.emitted('update:toggleFilters')).toEqual([[true]])
  })

  it('disables the search breadcrumb only', () => {
    const wrapper = mountToolbar({ projects: ['banana-papers'] })
    expect(wrapper.find('.button-toggle-search-breadcrumb').attributes()).toHaveProperty('disabled')
    expect(wrapper.findComponent(SearchBarInputDropdownForProjects).find('button').attributes()).not.toHaveProperty('disabled')
  })

  it('shows the user projects in the projects dropdown', () => {
    const wrapper = mountToolbar({ projects: ['banana-papers', 'flowera'] })
    expect(wrapper.findComponent(SearchBarInputDropdownForProjects).props('modelValue')).toEqual([{ name: 'banana-papers' }, { name: 'flowera' }])
  })

  it('emits the projects picked in the dropdown', async () => {
    const wrapper = mountToolbar({ projects: ['banana-papers', 'flowera'] })
    await wrapper.findComponent(SearchBarInputDropdownForProjects).vm.$emit('update:modelValue', [{ name: 'flowera' }])
    expect(wrapper.emitted('update:projects')).toEqual([[['flowera']]])
  })

  it('toggles the settings', async () => {
    const wrapper = mountToolbar()
    await wrapper.find('.button-toggle-settings').trigger('click')
    expect(wrapper.emitted('update:toggleSettings')).toEqual([[true]])
  })

  it('shows the sidebar toggle only when the sidebar is closed', () => {
    expect(mountToolbar({ toggleSidebar: false }).findComponent({ name: 'ButtonToggleSidebar' }).exists()).toBe(true)
    expect(mountToolbar({ toggleSidebar: true }).findComponent({ name: 'ButtonToggleSidebar' }).exists()).toBe(false)
  })

  it('has no advanced search button', () => {
    expect(mountToolbar().findComponent({ name: 'ButtonToggleAdvancedSearch' }).exists()).toBe(false)
  })
})
