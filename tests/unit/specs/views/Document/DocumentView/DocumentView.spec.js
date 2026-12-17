import { shallowMount, flushPromises } from '@vue/test-utils'
import { RouterView } from 'vue-router'

import { apiInstance as api } from '@/api/apiInstance'
import { IndexedDocument, letData } from '~tests/unit/es_utils'
import CoreSetup from '~tests/unit/CoreSetup'
import esConnectionHelper from '~tests/unit/specs/utils/esConnectionHelper'
import DocumentView from '@/views/Document/DocumentView/DocumentView'
import { useDocumentStore } from '@/store/modules'
import { MODE_NAME } from '@/mode'

vi.mock('@/api/apiInstance', async (importOriginal) => {
  const { apiInstance } = await importOriginal()

  return {
    apiInstance: {
      ...apiInstance,
      getUser: vi.fn(),
      addHistoryEvent: vi.fn(),
      getRecommendationsByDocuments: vi.fn(),
      getTags: vi.fn(),
      elasticsearch: {
        ...apiInstance.elasticsearch,
        getDocumentWithoutContent: vi.fn()
      }
    }
  }
})

describe('DocumentView.vue', () => {
  const { index: project, es } = esConnectionHelper.build()
  const id = 'document'
  const parentId = 'parent_document'
  const props = { index: project, id, routing: parentId }

  let core, documentStore

  beforeEach(async () => {
    api.elasticsearch.getDocumentWithoutContent.mockResolvedValue({
      _id: id,
      _index: project,
      _source: {
        extractionLevel: 1,
        parentDocument: parentId,
        rootDocument: null
      }
    })

    await letData(es).have(new IndexedDocument(parentId, project)).commit()
    await letData(es).have(new IndexedDocument(id, project).withParent(parentId)).commit()

    const routes = [
      { path: '/', name: 'index' },
      { path: '/:pathMatch(.*)*', name: 'error' },
      { path: '/document', name: 'document' },
      { path: '/document-standalone', name: 'document-standalone' }
    ]

    core = CoreSetup.init().useAll().useRouter(routes)
    documentStore = useDocumentStore()
    await core.router.push({ name: 'document' })
  })

  afterEach(() => {
    vi.clearAllMocks()
    documentStore.reset()
    core.config.merge({ dataDir: null, mountedDataDir: null })
  })

  afterAll(() => {
    vi.resetAllMocks()
  })

  it('should display an error message if document is not found', async () => {
    const props = { id: 'notfound', index: project }
    const global = { plugins: core.plugins, renderStubDefaultSlot: true }
    const spy = vi.spyOn(core.router, 'push')
    api.elasticsearch.getDocumentWithoutContent.mockRejectedValue(new Error('Not found'))
    shallowMount(DocumentView, { global, props })
    await flushPromises()
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ name: 'error' }))
  })

  it('should pass the fetch error to the error page', async () => {
    const props = { id: 'notfound', index: project }
    const global = { plugins: core.plugins, renderStubDefaultSlot: true }
    const error = Object.assign(new Error('Not Found'), { status: 404 })
    api.elasticsearch.getDocumentWithoutContent.mockRejectedValue(error)
    shallowMount(DocumentView, { global, props })
    await flushPromises()
    const details = { index: project, id: 'notfound', routing: undefined }
    expect(core.router.currentRoute.value.name).toBe('error')
    expect(core.router.currentRoute.value.fullPath).toBe('/document')
    expect(window.history.state).toMatchObject({ error: 'Not Found', code: 404, details, reason: 'document' })
  })

  it('should keep the page behind a modal and show the document URL on the error page', async () => {
    await core.router.push({ name: 'index' })
    const props = { id: 'notfound', index: project }
    const global = { plugins: core.plugins, renderStubDefaultSlot: true }
    api.elasticsearch.getDocumentWithoutContent.mockRejectedValue(new Error('Not found'))
    shallowMount(DocumentView, { global, props })
    await flushPromises()
    expect(core.router.currentRoute.value.name).toBe('error')
    expect(core.router.currentRoute.value.fullPath).toBe('/document-standalone')
    expect(window.history.state.back).toBe('/')
  })

  it('should keep the document page behind a no-route view when its document fails', async () => {
    const props = { id: 'notfound', index: project, noRoute: true }
    const global = { plugins: core.plugins, renderStubDefaultSlot: true }
    api.elasticsearch.getDocumentWithoutContent.mockRejectedValue(new Error('Not found'))
    shallowMount(DocumentView, { global, props })
    await flushPromises()
    expect(core.router.currentRoute.value.name).toBe('error')
    expect(core.router.currentRoute.value.fullPath).toBe('/document-standalone')
    expect(window.history.state.back).toBe('/document')
  })

  it('should not change the tab of the route with no-route', async () => {
    await core.router.push({ name: 'document', query: { tab: 'metadata' } })
    const global = { plugins: core.plugins, renderStubDefaultSlot: true }
    const wrapper = shallowMount(DocumentView, { global, props: { ...props, noRoute: true } })
    await flushPromises()
    const tabs = wrapper.findComponent({ name: 'DocumentViewTabs' })
    await tabs.vm.$emit('update:tab', 'entities')
    await flushPromises()
    expect(tabs.props('tab')).toBe('entities')
    expect(core.router.currentRoute.value.query.tab).toBe('metadata')
  })

  it('should keep the previous document in the history when the next one fails', async () => {
    const routes = [
      { path: '/:pathMatch(.*)*', name: 'error' },
      { path: '/ds/:index/:id', name: 'document-standalone', component: DocumentView, props: true }
    ]
    const core = CoreSetup.init().useAll().useRouter(routes)
    await core.router.push({ name: 'document-standalone', params: { index: project, id } })
    const global = { plugins: core.plugins, stubs: { RouterView: false, DocumentView: false } }
    shallowMount(RouterView, { global })
    await flushPromises()
    api.elasticsearch.getDocumentWithoutContent.mockRejectedValue(new Error('Not found'))
    await core.router.push({ name: 'document-standalone', params: { index: project, id: 'notfound' } })
    await flushPromises()
    expect(core.router.currentRoute.value.name).toBe('error')
    expect(window.history.state.back).toBe(`/ds/${project}/${id}`)
  })

  it('should keep the tab and the page when it redirects to the standalone route', async () => {
    const routes = [
      { path: '/:pathMatch(.*)*', name: 'error' },
      { path: '/d/:index/:id/:routing?', name: 'document' },
      { path: '/ds/:index/:id/:routing?', name: 'document-standalone' }
    ]
    const core = CoreSetup.init().useAll().useRouter(routes)
    await core.router.push({ name: 'document', params: props, query: { tab: 'viewer', page: '3' } })
    shallowMount(DocumentView, { global: { plugins: core.plugins }, props })
    await flushPromises()
    expect(core.router.currentRoute.value.name).toBe('document-standalone')
    expect(core.router.currentRoute.value.query).toEqual({ tab: 'viewer', page: '3' })
  })

  it('should not fetch the document again when only the page changes', async () => {
    const routes = [
      { path: '/:pathMatch(.*)*', name: 'error' },
      { path: '/ds/:index/:id/:routing?', name: 'document-standalone', component: DocumentView, props: true }
    ]
    const core = CoreSetup.init().useAll().useRouter(routes)
    await core.router.push({ name: 'document-standalone', params: props })
    shallowMount(RouterView, { global: { plugins: core.plugins, stubs: { RouterView: false, DocumentView: false } } })
    await flushPromises()
    const calls = api.elasticsearch.getDocumentWithoutContent.mock.calls.length
    await core.router.replace({ query: { page: '2' } })
    await flushPromises()
    expect(api.elasticsearch.getDocumentWithoutContent).toHaveBeenCalledTimes(calls)
  })

  it('should call the retrieve the document and its parent', async () => {
    shallowMount(DocumentView, {
      global: {
        plugins: core.plugins
      },
      props
    })
    await flushPromises()
    // Find doc
    expect(api.elasticsearch.getDocumentWithoutContent).toBeCalledWith(project, id, parentId)
    // Find its parent
    expect(api.elasticsearch.getDocumentWithoutContent).toBeCalledWith(project, parentId, null)
  })

  it('should retrieve the document from its props over the route ones with no-route', async () => {
    const routes = [{ path: '/ds/:index/:id/:routing?', name: 'document-standalone' }]
    const core = CoreSetup.init().useAll().useRouter(routes)
    await core.router.push({ name: 'document-standalone', params: { index: project, id: parentId } })
    const global = { plugins: core.plugins }
    shallowMount(DocumentView, { global, props: { ...props, noRoute: true } })
    await flushPromises()
    expect(api.elasticsearch.getDocumentWithoutContent).toHaveBeenNthCalledWith(1, project, id, parentId)
  })

  it('should follow the route to the next document in a modal', async () => {
    const routes = [{ path: '/ds/:index/:id/:routing?', name: 'document-standalone', component: DocumentView, props: true }]
    const core = CoreSetup.init().useAll().useRouter(routes)
    api.elasticsearch.getDocumentWithoutContent.mockImplementation((index, id) => ({ _id: id, _index: index, _source: {} }))
    await core.router.push({ name: 'document-standalone', params: { index: project, id: parentId } })
    const global = { plugins: core.plugins, provide: { modal: true }, stubs: { RouterView: false, DocumentView: false } }
    shallowMount(RouterView, { global })
    await flushPromises()
    await core.router.push({ name: 'document-standalone', params: { index: project, id, routing: parentId } })
    await flushPromises()
    expect(api.elasticsearch.getDocumentWithoutContent).toHaveBeenCalledWith(project, id, parentId)
  })

  it('should set the local search term from q for the document', async () => {
    const global = { plugins: core.plugins }
    shallowMount(DocumentView, { global, props: { ...props, q: 'foo' } })
    await flushPromises()
    expect(documentStore.localSearchTerm).toBe('foo')
  })

  it('should set an empty local search term when q is null', async () => {
    const global = { plugins: core.plugins }
    shallowMount(DocumentView, { global, props: { ...props, q: null } })
    await flushPromises()
    expect(documentStore.localSearchTerm).toBe('')
  })

  it('should set the local search term back to q for the next document', async () => {
    const routes = [{ path: '/ds/:index/:id/:routing?', name: 'document-standalone', component: DocumentView, props: route => ({ ...route.params, q: 'foo' }) }]
    const core = CoreSetup.init().useAll().useRouter(routes)
    const documentStore = useDocumentStore()
    api.elasticsearch.getDocumentWithoutContent.mockImplementation((index, id) => ({ _id: id, _index: index, _source: {} }))
    await core.router.push({ name: 'document-standalone', params: { index: project, id: parentId } })
    const global = { plugins: core.plugins, stubs: { RouterView: false, DocumentView: false } }
    shallowMount(RouterView, { global })
    await flushPromises()
    documentStore.localSearchTerm = 'typed'
    await core.router.push({ name: 'document-standalone', params: { index: project, id, routing: parentId } })
    await flushPromises()
    expect(documentStore.localSearchTerm).toBe('foo')
  })

  it('should call the API to retrieve document tags', async () => {
    shallowMount(DocumentView, {
      global: {
        plugins: core.plugins
      },
      props
    })

    await flushPromises()

    expect(api.getTags).toBeCalledWith(project, id)
  })

  it('should call the API to retrieve document recommendations in server mode', async () => {
    core.config.set('mode', MODE_NAME.SERVER)

    shallowMount(DocumentView, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props
    })

    await flushPromises()

    expect(api.getRecommendationsByDocuments).toBeCalledWith(project, id)
  })

  it('should not call the API to retrieve document recommendations in local mode', async () => {
    core.config.set('mode', MODE_NAME.LOCAL)

    shallowMount(DocumentView, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props
    })

    await flushPromises()

    expect(api.getRecommendationsByDocuments).not.toHaveBeenCalled()
  })

  it('should display a document', async () => {
    core.config.merge({ dataDir: null, mountedDataDir: null })

    const wrapper = shallowMount(DocumentView, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props
    })

    await flushPromises()

    expect(wrapper.find('.document-view__header').exists()).toBe(true)
  })

  it('should call the API to add document to history', async () => {
    shallowMount(DocumentView, {
      global: {
        plugins: core.plugins
      },
      props
    })

    await flushPromises()

    expect(api.addHistoryEvent).toBeCalledTimes(1)
  })
})
