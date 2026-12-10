import { shallowMount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import AppSidebar from '@/components/AppSidebar/AppSidebar'
import AppSidebarSectionEntry from '@/components/AppSidebar/AppSidebarSectionEntry'

vi.mock('@/api/apiInstance', () => ({
  apiInstance: {
    getUser: vi.fn().mockResolvedValue({ uid: 'local' })
  }
}))

describe('AppSidebar.vue', () => {
  const { config, plugins, router } = CoreSetup.init().useAll().useRouterWithoutGuards()
  const options = { global: { plugins, renderStubDefaultSlot: true, stubs: { LocalesMenu: false } }, router }

  let wrapper

  function setServerMode() {
    config.merge({ mode: 'SERVER' })
    return shallowMount(AppSidebar, { ...options })
  }

  function setLocalMode() {
    config.merge({ mode: 'LOCAL' })
    return shallowMount(AppSidebar, { ...options })
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    wrapper = setLocalMode()
  })

  afterAll(() => {
    vi.resetAllMocks()
  })

  describe('the logout link', () => {
    it('should NOT be displayed if NOT in SERVER mode', () => {
      expect(wrapper.vm.noSignOut).toBeTruthy()
    })

    it('should be displayed if in SERVER mode', () => {
      wrapper = setServerMode()
      expect(wrapper.vm.noSignOut).toBeFalsy()
    })
  })

  // Structured entities are still experimental: the entry only shows once the `experimental`
  // setting is on.
  describe('the entities link', () => {
    const hasEntitiesLink = () => {
      const entries = shallowMount(AppSidebar, { ...options }).findAllComponents(AppSidebarSectionEntry)
      return entries.some(entry => entry.props('to')?.name === 'entity.list')
    }

    afterEach(() => {
      config.set('experimental', undefined)
    })

    it('is hidden by default', () => {
      expect(hasEntitiesLink()).toBe(false)
    })

    it('is hidden when the experimental setting is off', () => {
      config.set('experimental', 'false')
      expect(hasEntitiesLink()).toBe(false)
    })

    it('is shown when the experimental setting is on', () => {
      config.set('experimental', 'true')
      expect(hasEntitiesLink()).toBe(true)
    })

    it('is marked as experimental', () => {
      config.set('experimental', 'true')
      const entities = shallowMount(AppSidebar, { ...options })
        .findAllComponents(AppSidebarSectionEntry)
        .find(entry => entry.props('to')?.name === 'entity.list')
      expect(entities.props('badge')).toBe('beta')
    })
  })
})
