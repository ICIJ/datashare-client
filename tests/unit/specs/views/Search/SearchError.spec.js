import { mount, flushPromises } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import SearchError from '@/views/Search/SearchError'
import ErrorTroubleshooting from '@/views/Error/ErrorTroubleshooting'
import { useSearchStore } from '@/store/modules'

vi.mock('@/api/apiInstance', () => {
  const version = { 'git.tag': 'X.Y.Z', 'git.commit.id.abbrev': 'sha1_abbrev' }
  return {
    apiInstance: {
      getVersion: vi.fn(async () => version),
      getVersionSilently: vi.fn(async () => version)
    }
  }
})

const ERRORS = {
  syntax: { status: 400, message: '[query_shard_exception] Failed to parse query [foo"]' },
  csrf: { status: 403, message: 'Request failed with status code 403', response: { data: { error: 'CSRF token wrong or missing' } } },
  session: { status: 401, message: 'Unauthorized' },
  network: { status: 502 },
  timeout: { displayName: 'RequestTimeout', message: 'timeout of 60000ms exceeded' },
  unknown: new TypeError('x is undefined')
}

describe('SearchError.vue', () => {
  let core, searchStore

  beforeEach(() => {
    core = CoreSetup.init().useAll().useRouterWithoutGuards()
    searchStore = useSearchStore()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const factory = (error) => {
    return mount(SearchError, { props: { error }, global: { plugins: core.plugins } })
  }

  it.each([
    ['syntax', 'Your query has a syntax error, like an unclosed quote or bracket. Fix it in the search bar.'],
    ['csrf', 'Your session is out of sync. Reload the page to continue.'],
    ['session', 'Your session has expired. Log in again to continue.'],
    ['network', 'The server could not be reached. Check your connection and try again.'],
    ['timeout', 'Your search took too long. Try again, or narrow your query.'],
    ['unknown', 'Something went wrong with your search. Copy the details below for support.']
  ])('explains a %s error', (kind, label) => {
    const wrapper = factory(ERRORS[kind])
    expect(wrapper.find('.empty-state').text()).toContain(label)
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

  it('re-runs the search on retry', async () => {
    const refresh = vi.spyOn(searchStore, 'refresh').mockResolvedValue()
    const wrapper = factory(ERRORS.network)
    await wrapper.find('.search-error__action').trigger('click')
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('lists the query in the troubleshooting details', async () => {
    searchStore.setQuery('foo AND "bar')
    const wrapper = factory(ERRORS.syntax)
    await flushPromises()
    const text = wrapper.findComponent(ErrorTroubleshooting).props('text')
    expect(text).toContain('Query: foo AND "bar')
    expect(text).toContain('Reason: syntax')
  })
})
