import { flushPromises, mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import { elasticsearch } from '@/api/elasticsearch'
import DocumentRow from '@/components/Document/DocumentRow/DocumentRow'
import RouterLinkDocument from '@/components/RouterLink/RouterLinkDocument'
import EntitySourceDocuments from '@/components/Entity/EntitySourceDocuments/EntitySourceDocuments'

const showDocumentModal = vi.fn()
vi.mock('@/composables/useDocumentModal', () => ({
  useDocumentModal: () => ({ show: showDocumentModal, hide: vi.fn() })
}))

const hit = id => ({ _id: id, _index: 'banana-papers', _routing: id, _source: { path: `/docs/${id}.pdf` } })

describe('EntitySourceDocuments.vue', () => {
  const { plugins, router } = CoreSetup.init().useAll().useRouterWithoutGuards()
  const stubs = { DocumentThumbnail: true, DocumentActionsGroup: true }

  const mountTab = async (documentIds) => {
    const wrapper = mount(EntitySourceDocuments, {
      global: { plugins, stubs },
      props: { project: 'banana-papers', entity: { entityId: 'NK-1', documentIds, properties: {} } }
    })
    await flushPromises()
    return wrapper
  }

  afterEach(() => {
    vi.restoreAllMocks()
    showDocumentModal.mockClear()
  })

  describe('a document named by the URL', () => {
    // The first push resolves the lazy entity route components, which takes a few seconds in jsdom.
    vi.setConfig({ testTimeout: 30000 })

    const at = query => router.push({ name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_NK-1' }, query })

    beforeEach(() => {
      vi.spyOn(elasticsearch, 'getDocumentsByIds').mockResolvedValue({ hits: { hits: [hit('a'), hit('b')] } })
    })

    it('opens in the document modal once the documents are loaded', async () => {
      await at({ q: 'jane', document: 'b' })
      await mountTab(['a', 'b'])
      expect(showDocumentModal).toHaveBeenCalledWith('banana-papers', 'b', 'b')
    })

    it('leaves the URL once opened, so a reload or Back does not open it again', async () => {
      await at({ q: 'jane', document: 'b' })
      await mountTab(['a', 'b'])
      await flushPromises()
      expect(router.currentRoute.value.query).toEqual({ q: 'jane' })
    })

    it('opens when the tab is already open', async () => {
      await at({ q: 'jane' })
      await mountTab(['a', 'b'])
      await at({ q: 'jane', document: 'a' })
      await flushPromises()
      expect(showDocumentModal).toHaveBeenCalledWith('banana-papers', 'a', 'a')
    })

    it('waits for the entity, still loading, before it opens the document', async () => {
      await at({ q: 'jane', document: 'b' })
      const wrapper = mount(EntitySourceDocuments, { global: { plugins, stubs }, props: { project: 'banana-papers', entity: null } })
      await flushPromises()
      await wrapper.setProps({ entity: { entityId: 'NK-1', documentIds: ['a', 'b'], properties: {} } })
      await flushPromises()
      expect(showDocumentModal).toHaveBeenCalledWith('banana-papers', 'b', 'b')
    })

    // The tab is reused from one entity to the next: the named document must wait for the new
    // entity's documents, not be judged against the previous entity's.
    it('opens the document of another entity, followed with the tab already open', async () => {
      await at({ q: 'jane' })
      const wrapper = await mountTab(['a'])
      elasticsearch.getDocumentsByIds.mockResolvedValue({ hits: { hits: [hit('b')] } })
      // As in EntityView: the route names the document first, the new entity follows in the same tick.
      const stop = router.afterEach(() => wrapper.setProps({ entity: { entityId: 'NK-2', documentIds: ['b'], properties: {} } }))
      await at({ q: 'jane', document: 'b' })
      stop()
      await flushPromises()
      expect(showDocumentModal).toHaveBeenCalledWith('banana-papers', 'b', 'b')
    })

    it('drops a document the entity does not hold, without a modal', async () => {
      await at({ q: 'jane', document: 'zzz' })
      await mountTab(['a', 'b'])
      await flushPromises()
      expect(showDocumentModal).not.toHaveBeenCalled()
      expect(router.currentRoute.value.query).toEqual({ q: 'jane' })
    })
  })

  it('shows one row per source document, opened in the document modal', async () => {
    vi.spyOn(elasticsearch, 'getDocumentsByIds').mockResolvedValue({ hits: { hits: [hit('a'), hit('b')] } })
    const wrapper = await mountTab(['a', 'b'])
    expect(wrapper.findAllComponents(DocumentRow)).toHaveLength(2)
    expect(wrapper.findAllComponents(RouterLinkDocument).map(link => link.props('modal'))).toEqual([true, true])
    expect(wrapper.findComponent(DocumentRow).props('properties')).toEqual(['thumbnail', 'title', 'path', 'creationDate', 'project'])
  })

  it('says the entity has no source document', async () => {
    const wrapper = await mountTab([])
    expect(wrapper.find('.entity-source-documents__empty').text()).toBe('This entity has no source document.')
    expect(wrapper.findComponent(DocumentRow).exists()).toBe(false)
  })

  it('says the source documents could not be loaded', async () => {
    vi.spyOn(elasticsearch, 'getDocumentsByIds').mockRejectedValue(new Error('Boom'))
    const wrapper = await mountTab(['a'])
    expect(wrapper.find('.entity-source-documents__error').text()).toContain('The source documents could not be loaded.')
  })
})
