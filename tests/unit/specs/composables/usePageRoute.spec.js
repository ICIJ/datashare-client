import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { DOCUMENT_VIEW_NO_ROUTE_KEY, usePageRoute } from '@/composables/usePageRoute'

describe('usePageRoute', () => {
  const Empty = { render: () => null }
  const routes = [
    { path: '/d/:index/:id/:routing?', name: 'document', component: Empty },
    { path: '/ds/:index/:id/:routing?', name: 'document-standalone', component: Empty },
    { path: '/search', name: 'search', component: Empty }
  ]

  async function setup(location, { pages = 0, doc = { index: 'foo', id: 'doc' }, noRoute = false } = {}) {
    const router = createRouter({ history: createMemoryHistory(), routes })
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

  it('jumps to the page of the URL once the viewer has that many pages', async () => {
    const { page, totalPages } = await setup('/ds/foo/doc?page=3', { pages: 2 })
    expect(page.value).toBe(1)
    totalPages.value = 3
    await flushPromises()
    expect(page.value).toBe(3)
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
    expect(router.currentRoute.value.query).toEqual({ tab: 'viewer', page: '4' })
    expect(push).not.toHaveBeenCalled()
  })

  it('removes the page from the URL on page 1', async () => {
    const { router, page } = await setup('/ds/foo/doc?tab=viewer&page=3', { pages: 5 })
    page.value = 1
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ tab: 'viewer' })
  })

  it.each(['abc', '0', '-2', '2.5', '', '12'])('ignores page=%s', async (value) => {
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
    expect(router.currentRoute.value.query).toEqual({ page: '3' })
  })

  it('leaves a non-document route alone', async () => {
    const { router, page } = await setup('/search?page=3', { pages: 5 })
    expect(page.value).toBe(1)
    page.value = 2
    await flushPromises()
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
    expect(router.currentRoute.value.query).toEqual({ page: '3' })
  })
})
