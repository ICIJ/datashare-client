import { shallowMount, flushPromises } from '@vue/test-utils'
import { setCookie, removeCookie } from 'tiny-cookie'
import { expect } from 'vitest'

import CoreSetup from '~tests/unit/CoreSetup'
import { apiInstance as api } from '@/api/apiInstance'
import { useAppStore } from '@/store/modules'

vi.mock('@/api/apiInstance', () => ({
  apiInstance: {
    getUser: vi.fn().mockResolvedValue({ uid: 'local' })
  }
}))

// Mock useNProgress to avoid real NProgress timers outliving the jsdom
// environment (see nprogress.js:98,256 — chained setTimeouts try to touch
// `document` after test teardown and throw "document is not defined").
const { startProgress } = vi.hoisted(() => ({ startProgress: vi.fn() }))

vi.mock('@/composables/useNProgress', () => ({
  useNProgress: () => ({
    start: startProgress,
    done: vi.fn(),
    remove: vi.fn(),
    toggle: vi.fn(),
    isLoading: { value: false },
    progress: { value: null }
  })
}))

// The entities views pull the whole entity card tree in; the guards only need the routes to resolve.
vi.mock('@/views/Entity/Entity', () => ({ default: { template: '<div />' } }))
vi.mock('@/views/Entity/EntityListSettings', () => ({ default: { template: '<div />' } }))

describe('guards', () => {
  const { auth, router, plugins, config } = CoreSetup.init().useAll().useRouter()

  afterAll(() => {
    vi.resetAllMocks()
  })

  describe('checkUserAuthentication', () => {
    beforeEach(async () => {
      vi.clearAllMocks()
      config.set('mode', 'SERVER')
      config.set('projects', ['local-datashare'])
      router.addRoute({ path: '/pub', name: 'pub', meta: { skipsAuth: true } })
      shallowMount({ template: '<router-view />' }, { global: { plugins } })
      await flushPromises()
      await router.replace({ name: 'pub' }).catch(vi.fn())
    })

    describe('when the route skips auth', () => {
      it('should allow navigation to a skipsAuth route without a cookie', async () => {
        removeCookie(process.env.VITE_DS_COOKIE_NAME)
        auth.reset()
        api.getUser.mockRejectedValue()
        await router.push({ name: 'login' })
        expect(router.currentRoute.value.name).toBe('login')
      })
    })

    describe('when the user is authenticated', () => {
      it('should not redirect to /login when we have the right cookie', async () => {
        setCookie(process.env.VITE_DS_COOKIE_NAME, { login: 'yolo' }, JSON.stringify)
        await router.push({ name: 'settings' })
        expect(router.currentRoute.value.name).toBe('settings')
      })

      it('should redirect to stored path after login', async () => {
        setCookie(process.env.VITE_DS_COOKIE_NAME, { login: 'yolo' }, JSON.stringify)
        const appStore = useAppStore()
        appStore.setRedirectAfterLogin('/settings/appearance')
        await router.push({ name: 'project.list' })
        expect(router.currentRoute.value.path).toBe('/settings/appearance')
      })

      it('should restore query and hash of the stored path after login', async () => {
        setCookie(process.env.VITE_DS_COOKIE_NAME, { login: 'yolo' }, JSON.stringify)
        const appStore = useAppStore()
        appStore.setRedirectAfterLogin('/settings/appearance?search=test#overview')
        await router.push({ name: 'project.list' })
        expect(router.currentRoute.value.fullPath).toBe('/settings/appearance?search=test#overview')
      })
    })

    describe('when the user is not authenticated', () => {
      beforeEach(() => {
        auth.reset()
        api.getUser.mockRejectedValue()
      })

      it('should redirect to /login if no cookie', async () => {
        removeCookie(process.env.VITE_DS_COOKIE_NAME)
        await router.push({ name: 'settings' })
        expect(router.currentRoute.value.name).toBe('login')
      })

      it('should redirect to /login if cookie is null', async () => {
        setCookie(process.env.VITE_DS_COOKIE_NAME, null)
        await router.push({ name: 'settings' })
        expect(router.currentRoute.value.name).toBe('login')
      })

      it('should redirect to /login if cookie has no login property', async () => {
        setCookie(process.env.VITE_DS_COOKIE_NAME, 'yolo', JSON.stringify)
        await router.push({ name: 'settings' })
        expect(router.currentRoute.value.name).toBe('login')
      })

      it('should not redirect to /login when already on /login', async () => {
        removeCookie(process.env.VITE_DS_COOKIE_NAME)
        await router.replace({ name: 'login' })
        await router.push({ name: 'login' })
        expect(router.currentRoute.value.name).toBe('login')
      })

      it('should store the full path including query and hash before redirecting to login', async () => {
        removeCookie(process.env.VITE_DS_COOKIE_NAME)
        const appStore = useAppStore()
        appStore.setRedirectAfterLogin(null)
        await router.push('/settings?search=test#overview')
        expect(router.currentRoute.value.name).toBe('login')
        expect(appStore.redirectAfterLogin).toBe('/settings/appearance?search=test#overview')
      })
    })
  })

  describe('checkUserProjects', () => {
    beforeEach(async () => {
      setCookie(process.env.VITE_DS_COOKIE_NAME, { login: 'yolo' }, JSON.stringify)
      config.set('mode', 'SERVER')
      config.set('projects', ['local-datashare'])
      router.addRoute({ path: '/pub', name: 'pub', meta: { skipsAuth: true } })
      shallowMount({ template: '<router-view />' }, { global: { plugins } })
      await flushPromises()
      await router.replace({ name: 'pub' })
    })

    it('should redirect to error when user has no projects', async () => {
      config.set('projects', [])
      await router.push({ name: 'settings' })
      expect(router.currentRoute.value.name).toBe('error')
      expect(window.history.state.reason).toBe('noProjects')
    })

    it('should keep the previous page in the history when redirecting to error', async () => {
      router.addRoute({ path: '/page-a', name: 'page-a', meta: { skipsAuth: true } })
      await router.push({ name: 'page-a' })
      config.set('projects', [])
      await router.push({ name: 'settings' })
      expect(window.history.state.back).toBe('/page-a')
    })

    it('should keep the requested URL on the error page', async () => {
      config.set('projects', [])
      await router.push({ name: 'settings' })
      expect(router.currentRoute.value.name).toBe('error')
      expect(router.currentRoute.value.fullPath).toBe(router.resolve({ name: 'settings' }).fullPath)
    })

    it('should allow navigation when user has projects', async () => {
      config.set('projects', ['local-datashare'])
      await router.push({ name: 'settings' })
      expect(router.currentRoute.value.name).toBe('settings')
    })

    it('should allow navigation to /login even with no projects', async () => {
      config.set('projects', [])
      auth.reset()
      api.getUser.mockRejectedValue()
      removeCookie(process.env.VITE_DS_COOKIE_NAME)
      await router.push({ name: 'login' })
      expect(router.currentRoute.value.name).toBe('login')
    })
  })

  describe('checkMode', () => {
    let wrapper

    beforeEach(async () => {
      setCookie(process.env.VITE_DS_COOKIE_NAME, { login: 'yolo' }, JSON.stringify)
      config.set('mode', 'SERVER')
      config.set('projects', ['local-datashare'])
      router.addRoute({ path: '/pub', name: 'pub', meta: { skipsAuth: true } })
      wrapper = shallowMount({ template: '<router-view />' }, { global: { plugins } })
      await flushPromises()
      await router.replace({ name: 'pub' })
    })

    it('should redirect task.documents.list to error in SERVER mode', async () => {
      config.set('mode', 'SERVER')
      await router.push({ name: 'task.documents.list' })
      expect(router.currentRoute.value.name).toBe('error')
      expect(window.history.state.reason).toBe('forbidden')
    })

    it('should keep the previous page in the history when forbidden', async () => {
      router.addRoute({ path: '/page-a', name: 'page-a', meta: { skipsAuth: true } })
      await router.push({ name: 'page-a' })
      await router.push({ name: 'task.documents.list' })
      expect(window.history.state.back).toBe('/page-a')
    })

    it('should not redirect task.documents.list to error in LOCAL mode', async () => {
      config.set('mode', 'LOCAL')
      await router.push({ name: 'task.documents.list' })
      expect(router.currentRoute.value.name).not.toBe('error')
    })

    it('should redirect task.entities.list to error in SERVER mode', async () => {
      config.set('mode', 'SERVER')
      await router.push({ name: 'task.entities.list' })
      expect(router.currentRoute.value.name).toBe('error')
    })

    it('should redirect task.entities.new to error in SERVER mode', async () => {
      config.set('mode', 'SERVER')
      await router.push({ name: 'task.entities.new' })
      expect(router.currentRoute.value.name).toBe('error')
    })

    it('should not redirect task.entities.list to error in LOCAL mode', async () => {
      config.set('mode', 'LOCAL')
      await router.push({ name: 'task.entities.list' })
      expect(router.currentRoute.value.name).not.toBe('error')
    })

    it('should redirect project.new to error in SERVER mode', async () => {
      config.set('mode', 'SERVER')
      await router.push({ name: 'project.new' })
      expect(router.currentRoute.value.name).toBe('error')
    })

    it('should not redirect project.new to error in LOCAL mode', async () => {
      wrapper.vm.$config.set('mode', 'LOCAL')
      await router.push({ name: 'project.new' })
      expect(router.currentRoute.value.name).not.toBe('error')
    })

    it('should not redirect project.new to error in EMBEDDED mode', async () => {
      wrapper.vm.$config.set('mode', 'EMBEDDED')
      await router.push({ name: 'project.new' })
      expect(router.currentRoute.value.name).not.toBe('error')
    })

    it('should not redirect settings.api to error in SERVER mode', async () => {
      config.set('mode', 'SERVER')
      await router.push({ name: 'settings.api' })
      expect(router.currentRoute.value.name).not.toBe('error')
    })

    it('should redirect settings.api to error in LOCAL mode', async () => {
      config.set('mode', 'LOCAL')
      await router.push({ name: 'settings.api' })
      expect(router.currentRoute.value.name).toBe('error')
    })

    it('should not redirect routes without allowedModes', async () => {
      config.set('mode', 'SERVER')
      await router.push({ name: 'settings' })
      expect(router.currentRoute.value.name).not.toBe('error')
    })
  })

  // Structured entities are experimental: with the setting off, their pages do not exist.
  describe('checkExperimental', () => {
    beforeEach(async () => {
      setCookie(process.env.VITE_DS_COOKIE_NAME, { login: 'yolo' }, JSON.stringify)
      config.set('mode', 'LOCAL')
      config.set('projects', ['local-datashare'])
      router.addRoute({ path: '/pub', name: 'pub', meta: { skipsAuth: true } })
      shallowMount({ template: '<router-view />' }, { global: { plugins } })
      await flushPromises()
      await router.replace({ name: 'pub' })
    })

    afterEach(() => {
      config.set('experimental', undefined)
    })

    it('should send the entities list to the not found page when the experimental setting is off', async () => {
      await router.push({ name: 'entity.list' })
      expect(router.currentRoute.value.name).toBe('error')
      expect(window.history.state.reason).toBe('notFound')
    })

    it('should open the entities list when the experimental setting is on', async () => {
      config.set('experimental', 'true')
      await router.push({ name: 'entity.list' })
      expect(router.currentRoute.value.name).toBe('entity.list')
    })
  })

  describe('checkUserRole', () => {
    beforeEach(async () => {
      setCookie(process.env.VITE_DS_COOKIE_NAME, { login: 'yolo' }, JSON.stringify)
      config.set('mode', 'SERVER')
      config.set('projects', ['local-datashare'])
      router.addRoute({ path: '/pub', name: 'pub', meta: { skipsAuth: true } })
      shallowMount({ template: '<router-view />' }, { global: { plugins } })
      await flushPromises()
      await router.replace({ name: 'pub' })
    })

    it('should allow access to project.view.edit when user has ADMIN role', async () => {
      config.set('policies', [{ projectId: 'local-datashare', role: 'PROJECT_ADMIN' }])
      await router.push({ name: 'project.view.edit', params: { name: 'local-datashare' } })
      expect(router.currentRoute.value.name).toBe('project.view.edit.details')
    })

    it('should redirect to error when user lacks ADMIN role', async () => {
      config.set('policies', [{ projectId: 'local-datashare', role: 'PROJECT_MEMBER' }])
      await router.push({ name: 'project.view.edit', params: { name: 'local-datashare' } })
      expect(router.currentRoute.value.name).toBe('error')
      expect(window.history.state.reason).toBe('forbidden')
    })

    it('should redirect to error when user has no policy for the project', async () => {
      config.set('policies', [{ projectId: 'other-project', role: 'PROJECT_ADMIN' }])
      await router.push({ name: 'project.view.edit', params: { name: 'local-datashare' } })
      expect(router.currentRoute.value.name).toBe('error')
    })

    it('should check roles for the correct project from route params', async () => {
      config.set('projects', ['local-datashare', 'other-project'])
      config.set('policies', [
        { projectId: 'local-datashare', role: 'PROJECT_MEMBER' },
        { projectId: 'other-project', role: 'PROJECT_ADMIN' }
      ])
      await router.push({ name: 'project.view.edit', params: { name: 'other-project' } })
      expect(router.currentRoute.value.name).toBe('project.view.edit.details')
    })

    it('should skip role check in LOCAL mode', async () => {
      config.set('mode', 'LOCAL')
      config.set('policies', [])
      await router.push({ name: 'project.view.edit', params: { name: 'local-datashare' } })
      expect(router.currentRoute.value.name).not.toBe('error')
    })

    it('should skip role check in EMBEDDED mode', async () => {
      config.set('mode', 'EMBEDDED')
      config.set('policies', [])
      await router.push({ name: 'project.view.edit', params: { name: 'local-datashare' } })
      expect(router.currentRoute.value.name).not.toBe('error')
    })

    it('should not redirect routes without allowedRole', async () => {
      config.set('policies', [])
      await router.push({ name: 'project.view.overview', params: { name: 'local-datashare' } })
      expect(router.currentRoute.value.name).not.toBe('error')
    })

    it('should redirect an unauthenticated user to login instead of error', async () => {
      removeCookie(process.env.VITE_DS_COOKIE_NAME)
      auth.reset()
      api.getUser.mockRejectedValue()
      config.set('policies', [])
      const appStore = useAppStore()
      appStore.setRedirectAfterLogin(null)
      await router.push({ name: 'project.view.edit', params: { name: 'local-datashare' } })
      expect(router.currentRoute.value.name).toBe('login')
      expect(appStore.redirectAfterLogin).toContain('/local-datashare/')
    })
  })
  describe('startProgress', () => {
    const params = { index: 'local-datashare', id: 'doc-id', routing: 'root-id' }

    beforeEach(async () => {
      setCookie(process.env.VITE_DS_COOKIE_NAME, { login: 'yolo' }, JSON.stringify)
      config.set('mode', 'LOCAL')
      config.set('projects', ['local-datashare'])
      shallowMount({ template: '<router-view />' }, { global: { plugins } })
      await flushPromises()
      await router.replace({ name: 'document-standalone', params, query: { tab: 'viewer' } })
      startProgress.mockClear()
    })

    it('should not start the progress bar when only the page of the document changes', async () => {
      await router.replace({ query: { tab: 'viewer', page: '2' } })
      expect(startProgress).not.toHaveBeenCalled()
    })

    it('should start the progress bar when the tab of the document changes', async () => {
      await router.replace({ query: { tab: 'metadata', page: '2' } })
      expect(startProgress).toHaveBeenCalled()
    })

    it('should start the progress bar when another document opens on a page', async () => {
      await router.replace({ name: 'document-standalone', params: { ...params, id: 'other-id' }, query: { tab: 'viewer', page: '2' } })
      expect(startProgress).toHaveBeenCalled()
    })

    describe('on a document opened without a tab', () => {
      beforeEach(async () => {
        await router.replace({ name: 'document-standalone', params })
        startProgress.mockClear()
      })

      it('should not start the progress bar when the page comes with the viewer tab', async () => {
        await router.replace({ query: { tab: 'viewer', page: '2' } })
        expect(startProgress).not.toHaveBeenCalled()
      })

      it('should start the progress bar when the viewer tab opens', async () => {
        await router.replace({ query: { tab: 'viewer' } })
        expect(startProgress).toHaveBeenCalled()
      })
    })
  })
})
