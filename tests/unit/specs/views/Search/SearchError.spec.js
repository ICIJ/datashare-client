import { mount, flushPromises } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import SearchError from '@/views/Search/SearchError'
import ErrorTroubleshooting from '@/views/Error/ErrorTroubleshooting'
import { apiInstance as api } from '@/api/apiInstance'

vi.mock('@/api/apiInstance', () => ({
  apiInstance: {
    getVersion: vi.fn(),
    getVersionSilently: vi.fn()
  }
}))

const ERRORS = {
  syntax: { status: 400, message: '[query_shard_exception] Failed to parse query [foo"]' },
  csrf: { status: 403, message: 'Request failed with status code 403', response: { data: { error: 'CSRF token wrong or missing' } } },
  session: { status: 401, message: 'Unauthorized' },
  network: { status: 502 },
  timeout: { displayName: 'RequestTimeout', message: 'timeout of 60000ms exceeded' },
  rejected: { status: 400, message: 'Request failed with status code 400' },
  forbidden: { status: 403, message: 'Request failed with status code 403' },
  missing: { status: 404, message: '[index_not_found_exception] no such index [foo]' },
  server: { status: 500, message: 'Request failed with status code 500' },
  unknown: new TypeError('x is undefined')
}

describe('SearchError.vue', () => {
  let core

  beforeEach(() => {
    core = CoreSetup.init().useAll().useRouterWithoutGuards()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const factory = (error, props = {}) => {
    return mount(SearchError, { props: { error, ...props }, global: { plugins: core.plugins } })
  }

  it.each([
    ['syntax', 'Your query has a syntax error, like an unclosed quote or bracket. Fix it in the search bar.'],
    ['csrf', 'Your session is out of sync. Reload the page to continue.'],
    ['session', 'Your session has expired. Log in again to continue.'],
    ['network', 'The server could not be reached. Check your connection and try again.'],
    ['timeout', 'Your search took too long. Try again, or narrow your query.'],
    ['rejected', 'The server rejected your search (error 400). Check your query in the search bar.'],
    ['forbidden', 'You don\'t have access to this project (error 403). Ask your administrator for access.'],
    ['missing', 'This project could not be found (error 404). It may have been deleted.'],
    ['server', 'The server failed to run your search (error 500). Check your query for a syntax error, like an unclosed quote. Otherwise, copy the details below for support.'],
    ['unknown', 'Something went wrong with your search. Copy the details below for support.']
  ])('explains a %s error', (kind, label) => {
    const wrapper = factory(ERRORS[kind])
    expect(wrapper.find('.empty-state').text()).toContain(label)
  })

  it('shows the real status of a server error', () => {
    const error = { status: 502, message: 'Request failed with status code 502', response: { data: { error: 'async search submitted but response could not be parsed' } } }
    const wrapper = factory(error)
    expect(wrapper.find('.empty-state').text()).toContain('(error 502)')
  })

  it('does not show the version', () => {
    const wrapper = factory(ERRORS.server)
    expect(wrapper.find('.version-number').exists()).toBe(false)
  })

  it('shows no action for a syntax error', () => {
    const wrapper = factory(ERRORS.syntax)
    expect(wrapper.find('.search-error__action').exists()).toBe(false)
  })

  it('reloads the page on a CSRF error', async () => {
    const reload = vi.fn()
    const { href } = window.location
    vi.spyOn(window, 'location', 'get').mockReturnValue({ href, reload })
    const wrapper = factory(ERRORS.csrf)
    await wrapper.find('.search-error__action').trigger('click')
    expect(reload).toHaveBeenCalledOnce()
  })

  it('links to the sign-in URL on an expired session', () => {
    core.config.set('auth', 'form')
    const { href } = core.router.resolve({ name: 'login' })
    const wrapper = factory(ERRORS.session)
    expect(wrapper.find('.search-error__action').attributes('href')).toBe(href)
  })

  it('does not check the session again on an expired session', async () => {
    const getUsername = vi.spyOn(core.auth, 'getUsername')
    factory(ERRORS.session)
    await flushPromises()
    expect(getUsername).not.toHaveBeenCalled()
  })

  it('reloads the page on an expired session with basic auth', async () => {
    core.config.set('auth', 'basic')
    const reload = vi.fn()
    const { href } = window.location
    vi.spyOn(window, 'location', 'get').mockReturnValue({ href, reload })
    const wrapper = factory(ERRORS.session)
    const action = wrapper.find('.search-error__action')
    expect(action.attributes('href')).toBeUndefined()
    await action.trigger('click')
    expect(reload).toHaveBeenCalledOnce()
  })

  it('emits retry on a network error', async () => {
    const wrapper = factory(ERRORS.network)
    await wrapper.find('.search-error__action').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })

  it('does not request the server', async () => {
    factory(ERRORS.server)
    await flushPromises()
    expect(api.getVersion).not.toHaveBeenCalled()
    expect(api.getVersionSilently).not.toHaveBeenCalled()
  })

  it('lists the given server version in the troubleshooting details', () => {
    const wrapper = factory(ERRORS.server, { serverVersion: 'X.Y.Z' })
    const text = wrapper.findComponent(ErrorTroubleshooting).props('text')
    expect(text).toContain('Server: X.Y.Z')
  })

  it('lists the backend reason in the troubleshooting details', async () => {
    const wrapper = factory(ERRORS.csrf)
    await flushPromises()
    const text = wrapper.findComponent(ErrorTroubleshooting).props('text')
    expect(text).toContain('Error: CSRF token wrong or missing')
  })

  it('lists the query in the troubleshooting details', async () => {
    const wrapper = factory(ERRORS.syntax, { query: 'foo AND "bar' })
    await flushPromises()
    const text = wrapper.findComponent(ErrorTroubleshooting).props('text')
    expect(text).toContain('Query: foo AND "bar')
    expect(text).toContain('Reason: syntax')
  })
})
