import { flushPromises, mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import { elasticsearch } from '@/api/elasticsearch'
import DocumentRow from '@/components/Document/DocumentRow/DocumentRow'
import RouterLinkDocument from '@/components/RouterLink/RouterLinkDocument'
import EntitySourceDocuments from '@/components/Entity/EntitySourceDocuments/EntitySourceDocuments'

const hit = id => ({ _id: id, _index: 'banana-papers', _routing: id, _source: { path: `/docs/${id}.pdf` } })

describe('EntitySourceDocuments.vue', () => {
  const { plugins } = CoreSetup.init().useAll().useRouterWithoutGuards()
  const stubs = { DocumentThumbnail: true, DocumentActionsGroup: true }

  const mountTab = async (documentIds) => {
    const wrapper = mount(EntitySourceDocuments, {
      global: { plugins, stubs },
      props: { project: 'banana-papers', entity: { entityId: 'NK-1', documentIds, properties: {} } }
    })
    await flushPromises()
    return wrapper
  }

  afterEach(() => vi.restoreAllMocks())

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
