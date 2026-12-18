import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { DOCUMENT_VIEW_NO_ROUTE_KEY, trackPendingNavigation, usePageRoute } from '@/composables/usePageRoute'

describe('usePageRoute', () => {
  const Empty = { render: () => null }
  const routes = [
    { path: '/d/:index/:id/:routing?', name: 'document', component: Empty },
    { path: '/ds/:index/:id/:routing?', name: 'document-standalone', component: Empty },
    { path: '/search', name: 'search', component: Empty }
  ]

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  async function setup(location, { pages = 0, doc = { index: 'foo', id: 'doc' }, noRoute = false, guard = null } = {}) {
    const router = createRouter({ history: createMemoryHistory(), routes })
    trackPendingNavigation(router)
    if (guard) {
      router.beforeEach(guard)
    }
    await router.push(location)
    const page = ref(1)
    const totalPages = ref(pages)
    const document = ref(doc)
    const Host = defineComponent({ setup: () => usePageRoute(page, totalPages, document), render: () => null })
    const provide = { [DOCUMENT_VIEW_NO_ROUTE_KEY]: noRoute }
    mount(Host, { global: { plugins: [router], provide } })
    await flushPromises()
    return { router, page, totalPages, document }
  }

  it('jumps to the page of the URL once the viewer knows its page count', async () => {
    const { page, totalPages } = await setup('/ds/foo/doc?page=3', { pages: 0 })
    expect(page.value).toBe(1)
    totalPages.value = 3
    await flushPromises()
    expect(page.value).toBe(3)
  })

  it('goes to the last page for a page beyond the end', async () => {
    const { router, page } = await setup('/ds/foo/doc?page=40', { pages: 12 })
    expect(page.value).toBe(12)
    await vi.advanceTimersByTimeAsync(300)
    expect(router.currentRoute.value.query).toEqual({ tab: 'viewer', page: '12' })
  })

  it('removes a page beyond the end when the last page is already shown', async () => {
    const { router, page } = await setup('/ds/foo/doc?tab=viewer&page=9', { pages: 1 })
    expect(page.value).toBe(1)
    await vi.advanceTimersByTimeAsync(300)
    expect(router.currentRoute.value.query).toEqual({ tab: 'viewer' })
  })

  it('jumps only once', async () => {
    const { page, totalPages } = await setup('/ds/foo/doc?page=3', { pages: 3 })
    page.value = 2
    totalPages.value = 4
    await flushPromises()
    expect(page.value).toBe(2)
  })

  it('works on the document route nested in the search', async () => {
    const { page } = await setup('/d/foo/doc?page=2', { pages: 2 })
    expect(page.value).toBe(2)
  })

  it('writes the page to the URL without adding a history entry', async () => {
    const { router, page } = await setup('/ds/foo/doc?tab=viewer', { pages: 5 })
    const push = vi.spyOn(router, 'push')
    page.value = 4
    await flushPromises()
    await vi.advanceTimersByTimeAsync(300)
    expect(router.currentRoute.value.query).toEqual({ tab: 'viewer', page: '4' })
    expect(push).not.toHaveBeenCalled()
  })

  it('writes the viewer tab next to the page', async () => {
    const { router, page } = await setup('/ds/foo/doc', { pages: 5 })
    page.value = 4
    await flushPromises()
    await vi.advanceTimersByTimeAsync(300)
    expect(router.currentRoute.value.query).toEqual({ tab: 'viewer', page: '4' })
  })

  it('removes the page from the URL on page 1', async () => {
    const { router, page } = await setup('/ds/foo/doc?tab=viewer&page=3', { pages: 5 })
    page.value = 1
    await flushPromises()
    await vi.advanceTimersByTimeAsync(300)
    expect(router.currentRoute.value.query).toEqual({ tab: 'viewer' })
  })

  it.each(['abc', '0', '-2', '2.5', ''])('ignores page=%s', async (value) => {
    const { page } = await setup(`/ds/foo/doc?page=${value}`, { pages: 10 })
    expect(page.value).toBe(1)
  })

  it('ignores a repeated page parameter', async () => {
    const { page } = await setup('/ds/foo/doc?page=2&page=3', { pages: 10 })
    expect(page.value).toBe(1)
  })

  it('leaves the route of another document alone', async () => {
    const { router, page } = await setup('/ds/foo/other?page=3', { pages: 5 })
    expect(page.value).toBe(1)
    page.value = 2
    await flushPromises()
    await vi.advanceTimersByTimeAsync(300)
    expect(router.currentRoute.value.query).toEqual({ page: '3' })
  })

  it('leaves a non-document route alone', async () => {
    const { router, page } = await setup('/search?page=3', { pages: 5 })
    expect(page.value).toBe(1)
    page.value = 2
    await flushPromises()
    await vi.advanceTimersByTimeAsync(300)
    expect(router.currentRoute.value.query).toEqual({ page: '3' })
  })

  it('reads the page once when the document is replaced by an equal object', async () => {
    const { page, document } = await setup('/ds/foo/doc?page=3', { pages: 5 })
    page.value = 2
    document.value = { index: 'foo', id: 'doc' }
    await flushPromises()
    expect(page.value).toBe(2)
  })

  it('reads the page again for the next document', async () => {
    const { router, page, document } = await setup('/ds/foo/doc?page=2', { pages: 5 })
    await router.push('/ds/foo/next?page=3')
    document.value = { index: 'foo', id: 'next' }
    await flushPromises()
    expect(page.value).toBe(3)
  })

  it('reads the page of the next document once the route shows it', async () => {
    const { router, page, document } = await setup('/ds/foo/doc', { pages: 5 })
    document.value = { index: 'foo', id: 'next' }
    await flushPromises()
    await router.push('/ds/foo/next?page=3')
    await flushPromises()
    expect(page.value).toBe(3)
  })

  it('leaves the route alone for a viewer that does not own it', async () => {
    const { router, page } = await setup('/ds/foo/doc?page=3', { pages: 5, noRoute: true })
    expect(page.value).toBe(1)
    page.value = 2
    await flushPromises()
    await vi.advanceTimersByTimeAsync(300)
    expect(router.currentRoute.value.query).toEqual({ page: '3' })
  })

  it('jumps to the page of a navigation on the same document', async () => {
    const { router, page } = await setup('/ds/foo/doc?page=2', { pages: 10 })
    await router.push('/ds/foo/doc?page=7')
    await flushPromises()
    expect(page.value).toBe(7)
  })

  it('goes back to page 1 on a navigation to the same document without a page', async () => {
    const { router, page } = await setup('/ds/foo/doc?page=7', { pages: 10 })
    await router.push('/ds/foo/doc')
    await flushPromises()
    expect(page.value).toBe(1)
  })

  it('keeps the last page of a fast scroll', async () => {
    const { router, page } = await setup('/ds/foo/doc', { pages: 10 })
    for (const value of [2, 3, 4, 5]) {
      page.value = value
      await nextTick()
    }
    await flushPromises()
    expect(page.value).toBe(5)
    await vi.advanceTimersByTimeAsync(300)
    expect(router.currentRoute.value.query).toEqual({ tab: 'viewer', page: '5' })
  })

  it('writes only the page a fast scroll stops on', async () => {
    const { router, page } = await setup('/ds/foo/doc', { pages: 10 })
    const replace = vi.spyOn(router, 'replace')
    for (const value of [2, 3, 4, 5]) {
      page.value = value
      await nextTick()
    }
    await vi.advanceTimersByTimeAsync(300)
    expect(replace).toHaveBeenCalledTimes(1)
  })

  describe('after a navigation failed on an error', () => {
    let failing
    const error = new Error('Failed to fetch dynamically imported module')

    function guard() {
      if (failing) {
        failing = false
        throw error
      }
    }

    beforeEach(() => {
      failing = false
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    it('writes the page again', async () => {
      const { router, page } = await setup('/ds/foo/doc', { pages: 5, guard })
      failing = true
      await router.push('/search').catch(() => {})
      page.value = 3
      await vi.advanceTimersByTimeAsync(300)
      expect(router.currentRoute.value.query).toEqual({ tab: 'viewer', page: '3' })
    })

    it('still logs the error', async () => {
      const { router } = await setup('/ds/foo/doc', { pages: 5, guard })
      failing = true
      await router.push('/search').catch(() => {})
      expect(console.error).toHaveBeenCalledWith(error)
    })
  })

  describe('when a navigation held by a guard fails on an error', () => {
    const error = new Error('Failed to fetch dynamically imported module')
    const holds = []

    // Holds every navigation to the search until the test settles it.
    function guard(to) {
      if (to.name !== 'search') {
        return true
      }
      return new Promise((resolve, reject) => holds.push({ resolve, reject }))
    }

    beforeEach(() => {
      holds.length = 0
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    it('writes the page deferred during that navigation', async () => {
      const { router, page } = await setup('/ds/foo/doc', { pages: 5, guard })
      const navigation = router.push('/search').catch(() => {})
      await flushPromises()
      page.value = 3
      await vi.advanceTimersByTimeAsync(300)
      holds[0].reject(error)
      await navigation
      await flushPromises()
      expect(router.currentRoute.value.query).toEqual({ tab: 'viewer', page: '3' })
    })

    it('lets a newer navigation land before writing the page', async () => {
      const { router, page } = await setup('/ds/foo/doc', { pages: 5, guard })
      const older = router.push('/search').catch(() => {})
      await flushPromises()
      const newer = router.push('/search?q=foo')
      await flushPromises()
      holds[0].reject(error)
      await older
      page.value = 3
      await vi.advanceTimersByTimeAsync(300)
      holds[1].resolve()
      await newer
      await flushPromises()
      expect(router.currentRoute.value.fullPath).toBe('/search?q=foo')
    })
  })

  describe('while a navigation waits on a guard', () => {
    let release
    let holding

    // Holds the next navigation once, the way an asynchronous guard of the app does.
    function guard() {
      if (!holding) {
        return true
      }
      holding = false
      return new Promise((resolve) => {
        release = resolve
      })
    }

    beforeEach(() => {
      holding = false
    })

    it('lets that navigation land before writing the page', async () => {
      const { router, page } = await setup('/ds/foo/doc?tab=text', { pages: 5, guard })
      holding = true
      const navigation = router.push({ query: { tab: 'viewer' } })
      await flushPromises()
      page.value = 3
      await flushPromises()
      release()
      await navigation
      await flushPromises()
      await vi.advanceTimersByTimeAsync(300)
      expect(router.currentRoute.value.query).toEqual({ tab: 'viewer', page: '3' })
    })
  })
})
