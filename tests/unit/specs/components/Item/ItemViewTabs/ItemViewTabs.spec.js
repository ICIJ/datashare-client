import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import ItemViewTabs from '@/components/Item/ItemViewTabs/ItemViewTabs'
import TabGroupNavigationEntry from '@/components/TabGroup/TabGroupNavigation/TabGroupNavigationEntry'

// The callbacks ItemViewTabs registers, by action, to fire them without a real key press.
const shortcuts = {}
vi.mock('@/composables/useKeyboardShortcuts', () => ({
  useKeyboardShortcuts: () => ({ wheneverRouteActionShortcut: (action, callback) => (shortcuts[action] = callback) })
}))

describe('ItemViewTabs.vue', () => {
  const tabs = [
    { title: 'First', icon: 'info', tab: 'a' },
    { title: 'Second', icon: 'info', tab: 'b' }
  ]

  const mountTabs = (props = {}, slots = {}) => {
    const { plugins } = CoreSetup.init().useAll().useRouter([{ path: '/', name: 'home' }])
    return mount(ItemViewTabs, { global: { plugins }, props: { tabs, tab: 'a', ...props }, slots })
  }

  it('renders one entry per tab and marks the active one', () => {
    const entries = mountTabs({ tab: 'b' }).findAllComponents(TabGroupNavigationEntry)
    expect(entries).toHaveLength(2)
    expect(entries.map(entry => entry.props('active'))).toEqual([false, true])
  })

  it('links each entry to the route the caller builds', () => {
    const tabRoute = ({ tab }) => ({ query: { q: 'x', tab } })
    const [first] = mountTabs({ tabRoute }).findAllComponents(TabGroupNavigationEntry)
    expect(first.props('to')).toEqual({ query: { q: 'x', tab: 'a' } })
  })

  it('emits the tab when no route is given', async () => {
    const wrapper = mountTabs({ tabRoute: null })
    await wrapper.findAllComponents(TabGroupNavigationEntry).at(1).find('a').trigger('click')
    expect(wrapper.emitted('update:tab')[0]).toEqual(['b'])
  })

  it('shows the count of an entry', () => {
    const counted = [{ ...tabs[0], count: 3 }, tabs[1]]
    const [first] = mountTabs({ tabs: counted }).findAllComponents(TabGroupNavigationEntry)
    expect(first.props('count')).toBe(3)
  })

  it('renders the before and after slots', () => {
    const wrapper = mountTabs({}, { before: '<span class="before" />', after: '<span class="after" />' })
    expect(wrapper.find('.before').exists()).toBe(true)
    expect(wrapper.find('.after').exists()).toBe(true)
  })

  describe('shortcuts', () => {
    const mountWithRouter = (props) => {
      const wrapper = mountTabs({ tabRoute: null, ...props })
      return { wrapper, router: wrapper.vm.$router }
    }

    it('goes from the first tab back to the last', () => {
      const { wrapper } = mountWithRouter({ tab: 'a' })
      shortcuts.goToPreviousTab()
      expect(wrapper.emitted('update:tab')[0]).toEqual(['b'])
    })

    it('goes from the last tab on to the first', () => {
      const { wrapper } = mountWithRouter({ tab: 'b' })
      shortcuts.goToNextTab()
      expect(wrapper.emitted('update:tab')[0]).toEqual(['a'])
    })

    it('stays on a single tab', () => {
      const { wrapper } = mountWithRouter({ tabs: [tabs[0]], tab: 'a' })
      expect(() => {
        shortcuts.goToPreviousTab()
        shortcuts.goToNextTab()
      }).not.toThrow()
      // The model already holds the tab: nothing to emit.
      expect(wrapper.emitted('update:tab')).toBeUndefined()
    })

    it('goes back to the back route', () => {
      const { router } = mountWithRouter({ backRoute: { name: 'home' } })
      const push = vi.spyOn(router, 'push')
      shortcuts.back()
      expect(push).toHaveBeenCalledWith({ name: 'home' })
    })

    it('does nothing on back without a back route', () => {
      const { router } = mountWithRouter({ backRoute: null })
      const push = vi.spyOn(router, 'push')
      shortcuts.back()
      expect(push).not.toHaveBeenCalled()
    })
  })
})
