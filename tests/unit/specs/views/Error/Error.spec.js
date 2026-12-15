import { mount, flushPromises } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import Error from '@/views/Error/Error'
import { apiInstance as api } from '@/api/apiInstance'

vi.mock('@/api/apiInstance', () => {
  return {
    apiInstance: {
      getUser: vi.fn(),
      getVersion: vi.fn().mockResolvedValue({
        'git.tag': 'X.Y.Z',
        'git.commit.id.abbrev': 'sha1_abbrev'
      }),
      getVersionSilently: vi.fn().mockResolvedValue({
        'git.tag': 'X.Y.Z',
        'git.commit.id.abbrev': 'sha1_abbrev'
      })
    }
  }
})

const actionOf = button => button.classes().find(c => c.startsWith('error__actions__item--'))

const actionsOf = (wrapper) => {
  const buttons = wrapper.findAll('.error__actions .btn')
  return buttons.map(actionOf)
}

describe('Error.vue', () => {
  let plugins
  let core

  beforeEach(() => {
    api.getUser.mockRejectedValue({ response: { status: 401 } })
    core = CoreSetup.init().useAll()
    plugins = core.plugins
  })

  afterAll(() => {
    vi.resetAllMocks()
  })

  describe('local mode', () => {
    it('should display a custom title', () => {
      const props = { title: 'This is wrong!' }
      const wrapper = mount(Error, { props, global: { plugins } })
      expect(wrapper.find('.error__title').text()).toBe('This is wrong!')
    })

    it('fetches the version for the details without reporting a failure as an app error', async () => {
      api.getVersion.mockClear()
      mount(Error, { props: { error: 'boom' }, global: { plugins } })
      await flushPromises()
      expect(api.getVersion).toHaveBeenCalledOnce()
    })

    it('lets the user copy details without opening them', () => {
      const wrapper = mount(Error, { props: { error: 'boom' }, global: { plugins } })
      const toggle = wrapper.find('.error__details__toggle')
      expect(toggle.attributes('aria-expanded')).toBe('false')
      expect(toggle.attributes('aria-controls')).toBe('error-details')
      const collapse = wrapper.findComponent({ name: 'BCollapse' })
      expect(collapse.props('modelValue')).toBe(false)
      expect(wrapper.findComponent('.error__details__copy').props('text')).toContain('Error: boom')
    })

    it('opens the troubleshooting details in a collapse', async () => {
      const wrapper = mount(Error, { props: { error: 'boom' }, global: { plugins } })
      await wrapper.find('.error__details__toggle').trigger('click')
      const collapse = wrapper.findComponent({ name: 'BCollapse' })
      expect(collapse.props('modelValue')).toBe(true)
      expect(wrapper.find('#error-details .error__details__list').exists()).toBe(true)
    })

    it('keeps troubleshooting details and help links in the footer', () => {
      const wrapper = mount(Error, { global: { plugins } })
      const footer = wrapper.find('.error__footer')
      expect(footer.find('.error__details__toggle').exists()).toBe(true)
      expect(footer.find('.error__links').exists()).toBe(true)
      expect(wrapper.find('.error__container .error__details').exists()).toBe(false)
    })

    it('shows the version next to the troubleshooting details', () => {
      const wrapper = mount(Error, { global: { plugins } })
      expect(wrapper.find('.error__details .version-number').exists()).toBe(true)
    })

    it('should display troubleshooting details', async () => {
      core.useRouterWithoutGuards()
      await core.router.push('/ds/local-datashare/missing')
      const props = {
        reason: 'document',
        code: 404,
        error: 'Not Found',
        details: { index: 'local-datashare', id: 'missing' }
      }
      const wrapper = mount(Error, { props, global: { plugins: core.plugins } })
      await flushPromises()
      await wrapper.find('.error__details__toggle').trigger('click')
      const details = wrapper.findComponent('.error__details__copy').props('text')
      expect(details).toContain('Code: 404')
      expect(details).toContain('Error: Not Found')
      expect(details).toContain('Reason: document')
      expect(details).toContain(`URL: ${window.location.origin}/#/ds/local-datashare/missing`)
      expect(details).toContain('index: local-datashare')
      expect(details).toContain('id: missing')
      expect(details).toContain('Server: X.Y.Z')
    })

    it('should display a link when user is logged in in server mode', async () => {
      api.getUser.mockResolvedValue({ uid: 'foo' })
      core.config.set('mode', 'SERVER')
      const wrapper = mount(Error, { global: { plugins } })
      await flushPromises()
      expect(wrapper.find('.error__links__item--logout').exists()).toBeTruthy()
    })

    it('adds the browser, the OS and the username to the troubleshooting details', async () => {
      const userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:158.0) Gecko/20100101 Firefox/158.0'
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
      api.getUser.mockResolvedValue({ uid: 'foo' })
      core.config.set('mode', 'SERVER')
      const wrapper = mount(Error, { global: { plugins } })
      await flushPromises()
      const details = wrapper.findComponent('.error__details__copy').props('text')
      expect(details).toContain('Browser: Firefox 158.0')
      expect(details).toContain('OS: macOS')
      expect(details).toContain('User: foo')
    })
  })

  describe('server mode', () => {
    it('should display a link when the server cannot tell who the user is', async () => {
      api.getUser.mockRejectedValue({ response: { status: 503 } })
      const core = CoreSetup.init().useAll()
      core.config.set('mode', 'SERVER')
      const wrapper = mount(Error, { global: { plugins: core.plugins } })
      await flushPromises()
      expect(wrapper.find('.error__links__item--logout').exists()).toBeTruthy()
    })

    it('should not display a link when user is logged out in server mode', async () => {
      const core = CoreSetup.init().useAll()
      core.config.set('mode', 'SERVER')
      const wrapper = mount(Error, { global: { plugins: core.plugins } })
      await flushPromises()
      expect(wrapper.find('.error__links__item--logout').exists()).toBeFalsy()
    })

    it('shows Log out on noProjects when logged in', async () => {
      api.getUser.mockResolvedValue({ uid: 'foo' })
      const core = CoreSetup.init().useAll()
      core.config.set('mode', 'SERVER')
      const wrapper = mount(Error, { props: { reason: 'noProjects' }, global: { plugins: core.plugins } })
      await flushPromises()
      expect(actionsOf(wrapper)).toEqual(['error__actions__item--retry', 'error__actions__item--logout'])
      expect(wrapper.find('.error__actions__item--logout').classes()).toContain('btn-outline-secondary')
      expect(wrapper.find('.error__links__item--logout').exists()).toBeFalsy()
    })

    it('hides Log out on noProjects when logged out', async () => {
      const core = CoreSetup.init().useAll()
      core.config.set('mode', 'SERVER')
      const wrapper = mount(Error, { props: { reason: 'noProjects' }, global: { plugins: core.plugins } })
      await flushPromises()
      expect(actionsOf(wrapper)).toEqual(['error__actions__item--retry'])
    })
  })

  describe('actions', () => {
    beforeEach(() => {
      window.history.replaceState({}, '', '/')
    })

    it('shows Back as the primary action when there is a previous page', async () => {
      core.useRouterWithoutGuards()
      await core.router.replace('/')
      await core.router.push('/does-not-exist')
      const back = vi.spyOn(core.router, 'back')
      const wrapper = mount(Error, { global: { plugins: core.plugins } })
      expect(actionsOf(wrapper)).toEqual(['error__actions__item--back'])
      expect(wrapper.findComponent({ name: 'ButtonIcon' }).exists()).toBe(true)
      expect(wrapper.find('.error__actions__item--back').classes()).toContain('btn-outline-primary')
      await wrapper.find('.error__actions__item--back').trigger('click')
      expect(back).toHaveBeenCalled()
    })

    it('sends Back to the projects when the error page is the first page', async () => {
      core.useRouterWithoutGuards()
      await core.router.replace('/does-not-exist')
      const push = vi.spyOn(core.router, 'push')
      const wrapper = mount(Error, { global: { plugins: core.plugins } })
      expect(actionsOf(wrapper)).toEqual(['error__actions__item--back'])
      await wrapper.find('.error__actions__item--back').trigger('click')
      expect(push).toHaveBeenCalledWith({ name: 'project.list' })
    })

    it('sends Back to the projects when the previous page only redirected here', async () => {
      core.useRouterWithoutGuards()
      core.router.addRoute({ path: '/redirects-here', component: Error, beforeEnter: () => '/landed-here' })
      await core.router.replace('/does-not-exist')
      window.history.pushState(null, '', '#/redirects-here')
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
      await flushPromises()
      const back = vi.spyOn(core.router, 'back')
      const push = vi.spyOn(core.router, 'push')
      const wrapper = mount(Error, { global: { plugins: core.plugins } })
      await wrapper.find('.error__actions__item--back').trigger('click')
      expect(core.router.currentRoute.value.fullPath).toBe('/landed-here')
      expect(back).not.toHaveBeenCalled()
      expect(push).toHaveBeenCalledWith({ name: 'project.list' })
    })

    it('sends Back to the previous page once the error page moves to another URL', async () => {
      core.useRouterWithoutGuards()
      core.router.addRoute({ path: '/redirects-here', component: Error, beforeEnter: () => '/landed-here' })
      await core.router.replace('/does-not-exist')
      window.history.pushState(null, '', '#/redirects-here')
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
      await flushPromises()
      const wrapper = mount(Error, { global: { plugins: core.plugins } })
      await core.router.push('/also-missing')
      const back = vi.spyOn(core.router, 'back')
      await wrapper.find('.error__actions__item--back').trigger('click')
      expect(back).toHaveBeenCalled()
    })

    it('sends Back to the projects when the previous page opens the same missing document', async () => {
      core.useRouterWithoutGuards()
      await core.router.replace('/does-not-exist')
      core.router.options.history.push('/d/local-datashare/missing')
      core.router.options.history.push('/ds/local-datashare/missing')
      const back = vi.spyOn(core.router, 'back')
      const push = vi.spyOn(core.router, 'push')
      const props = { reason: 'document', details: { index: 'local-datashare', id: 'missing' } }
      const wrapper = mount(Error, { props, global: { plugins: core.plugins } })
      await wrapper.find('.error__actions__item--back').trigger('click')
      expect(back).not.toHaveBeenCalled()
      expect(push).toHaveBeenCalledWith({ name: 'project.list' })
    })

    it('shows Try again and Back for a document', () => {
      const wrapper = mount(Error, { props: { reason: 'document' }, global: { plugins } })
      expect(actionsOf(wrapper)).toEqual(['error__actions__item--retry', 'error__actions__item--back'])
      expect(wrapper.find('.error__actions__item--retry').classes()).toContain('btn-outline-primary')
      expect(wrapper.find('.error__actions__item--back').classes()).toContain('btn-outline-secondary')
    })

    it('shows Try again and Back for an unknown error', () => {
      const wrapper = mount(Error, { props: { error: 'boom' }, global: { plugins } })
      expect(actionsOf(wrapper)).toEqual(['error__actions__item--retry', 'error__actions__item--back'])
    })

    it('reloads the page on Try again', async () => {
      const reload = vi.fn()
      vi.stubGlobal('location', { ...window.location, reload })
      const wrapper = mount(Error, { props: { reason: 'serverUnreachable' }, global: { plugins } })
      await wrapper.find('.error__actions__item--retry').trigger('click')
      expect(reload).toHaveBeenCalled()
      vi.unstubAllGlobals()
    })

    it('shows only Try again for noProjects in local mode', () => {
      const wrapper = mount(Error, { props: { reason: 'noProjects' }, global: { plugins } })
      expect(actionsOf(wrapper)).toEqual(['error__actions__item--retry'])
    })
  })

  describe('reasons', () => {
    it('shows the notFound case when the page has no state', () => {
      const wrapper = mount(Error, { global: { plugins } })
      expect(wrapper.find('.error__label').text()).toBe('Error 404 · Page')
      expect(wrapper.find('.error__title').text()).toBe('This page doesn\'t exist')
      expect(wrapper.find('.error__cause').text()).toBe('The link may be broken or mistyped.')
      expect(wrapper.find('.error__background').text()).toBe('404')
      expect(wrapper.find('.error__background').attributes('aria-hidden')).toBe('true')
    })

    it('hides the code of a document error, since the backend answers 500 for a missing document', () => {
      const props = { reason: 'document', code: 500, error: 'Request failed with status code 500' }
      const wrapper = mount(Error, { props, global: { plugins } })
      expect(wrapper.find('.error__label').text()).toBe('Document')
      expect(wrapper.find('.error__title').text()).toBe('We couldn\'t open this document')
      expect(wrapper.find('.error__background svg').exists()).toBe(true)
      expect(wrapper.findComponent('.error__details__copy').props('text')).toContain('Code: 500')
    })

    it('shows an icon instead of a code for the document case without code', () => {
      const wrapper = mount(Error, { props: { reason: 'document' }, global: { plugins } })
      expect(wrapper.find('.error__label').text()).toBe('Document')
      expect(wrapper.find('.error__background svg').exists()).toBe(true)
    })

    it('shows an icon background for noProjects', () => {
      const wrapper = mount(Error, { props: { reason: 'noProjects' }, global: { plugins } })
      expect(wrapper.find('.error__label').text()).toBe('Projects')
      expect(wrapper.find('.error__background svg').exists()).toBe(true)
    })

    it('lets the title and description props override the case text', () => {
      const props = { reason: 'forbidden', title: 'Custom', description: 'Custom cause' }
      const wrapper = mount(Error, { props, global: { plugins } })
      expect(wrapper.find('.error__title').text()).toBe('Custom')
      expect(wrapper.find('.error__cause').text()).toBe('Custom cause')
    })

    it('falls back to the error message for an unknown reason', () => {
      const props = { reason: 'nope', error: 'boom', code: 418 }
      const wrapper = mount(Error, { props, global: { plugins } })
      expect(wrapper.find('.error__label').text()).toBe('Error 418')
      expect(wrapper.find('.error__title').text()).toBe('boom')
      expect(wrapper.find('.error__cause').text()).toBe('An error has occurred. Please try again later or contact your administrator if the problem persists.')
    })
  })
})
