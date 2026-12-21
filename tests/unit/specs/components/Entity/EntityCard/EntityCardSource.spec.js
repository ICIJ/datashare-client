import { flushPromises, mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import { apiInstance } from '@/api/apiInstance'
import EntityCardSource from '@/components/Entity/EntityCard/EntityCardSource'
import RouterLinkDocument from '@/components/RouterLink/RouterLinkDocument'

const DOCUMENT_TITLE_FIELDS = ['title', 'path', 'extractionLevel', 'metadata.tika_metadata_resourcename']

const entity = {
  entityId: 'NK-7f3a',
  model: 'ftm',
  entityType: 'Person',
  documentIds: ['doc-1', 'doc-2'],
  properties: { ftm_name: ['Jane Doe'] }
}

// RouterLinkDocument resolves an href through the router, which useAll() does not install.
// RouterLinkDocument.spec.js adds it the same way.
const mountSource = (props) => {
  const core = CoreSetup.init().useAll().useRouterWithoutGuards()
  return mount(EntityCardSource, { global: { plugins: core.plugins }, props: { entity, index: 'local-datashare', ...props } })
}

describe('EntityCardSource.vue', () => {
  let getDocumentsByIds

  beforeEach(() => {
    getDocumentsByIds = vi.spyOn(apiInstance.elasticsearch, 'getDocumentsByIds').mockResolvedValue({ hits: { hits: [] } })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  // The card's stretched link overlays the whole card: without this, the title listing the other
  // ids never shows and a click on the count opens the entity.
  it('lifts the overflow count above the card link', () => {
    const wrapper = mountSource({ entity: { ...entity, documentIds: ['d1', 'd2', 'd3'] } })
    expect(wrapper.find('.entity-card-source__more').classes()).toContain('above-stretched-link')
  })

  // The document opens from its entity's Documents tab, in the modal, rather than on its own page.
  it('links to the documents tab of its entity, naming the document', () => {
    const to = { name: 'entity.view', params: { project: 'p', id: 'e' }, query: { q: 'jane' } }
    const link = mountSource({ to }).findComponent({ name: 'RouterLink' })
    expect(link.props('to')).toEqual({ ...to, query: { q: 'jane', tab: 'documents', document: 'doc-1' } })
    expect(link.classes()).toContain('entity-card-source__link')
  })

  it('keeps the document link without a route to open', () => {
    expect(mountSource().findComponent(RouterLinkDocument).exists()).toBe(true)
  })

  // Routing is the ROOT document id and the entities index carries none: without it an attachment
  // is fetched by its own id and lands on the wrong shard of a multi-shard index.
  it('passes the link the root routing read from the project index', async () => {
    getDocumentsByIds.mockResolvedValue({ hits: { hits: [{ _id: 'doc-1', _routing: 'root-1' }] } })
    const wrapper = mountSource()
    await flushPromises()
    expect(getDocumentsByIds).toHaveBeenCalledWith('local-datashare', ['doc-1'], DOCUMENT_TITLE_FIELDS)
    expect(wrapper.findComponent(RouterLinkDocument).props('routing')).toBe('root-1')
  })

  // The same lookup reads the few fields a document title is made of, never the whole source,
  // which holds the full text of the document.
  it('names the link after the document read from the project index', async () => {
    getDocumentsByIds.mockResolvedValue({ hits: { hits: [{ _id: 'doc-1', _routing: 'root-1', _source: { path: '/data/leaks/report.pdf' } }] } })
    const wrapper = mountSource()
    await flushPromises()
    expect(wrapper.find('.entity-card-source__link').text()).toBe('report.pdf')
  })

  it('names the link after the document id until the document is read', () => {
    expect(mountSource().find('.entity-card-source__link').text()).toBe('doc-1')
  })

  it('drops the document of a previous source id that lands after the current one', async () => {
    let releaseStale
    getDocumentsByIds.mockImplementationOnce(() => new Promise((resolve) => {
      releaseStale = resolve
    }))
    getDocumentsByIds.mockResolvedValueOnce({ hits: { hits: [{ _id: 'doc-9', _routing: 'root-9' }] } })
    const wrapper = mountSource()
    await wrapper.setProps({ entity: { ...entity, documentIds: ['doc-9'] } })
    await flushPromises()
    releaseStale({ hits: { hits: [{ _id: 'doc-1', _routing: 'root-1' }] } })
    await flushPromises()
    expect(wrapper.findComponent(RouterLinkDocument).props('routing')).toBe('root-9')
  })

  it('keeps the document id as the link name when the lookup fails', async () => {
    getDocumentsByIds.mockRejectedValue(new Error('index unavailable'))
    const wrapper = mountSource()
    await flushPromises()
    expect(wrapper.find('.entity-card-source__link').text()).toBe('doc-1')
  })

  it('does not look up any routing when there is no index to link against', async () => {
    mountSource({ index: '' })
    await flushPromises()
    expect(getDocumentsByIds).not.toHaveBeenCalled()
  })

  it('keeps the link when the routing lookup fails', async () => {
    getDocumentsByIds.mockRejectedValue(new Error('index unavailable'))
    const wrapper = mountSource()
    await flushPromises()
    expect(wrapper.findComponent(RouterLinkDocument).props('routing')).toBeUndefined()
  })

  it('shows the data model name', () => {
    expect(mountSource().text()).toContain('FollowTheMoney')
  })

  it('shows an unknown model as is', () => {
    expect(mountSource({ entity: { ...entity, model: 'acme' } }).text()).toContain('acme')
  })

  // One line in the card footer: an entity cited by hundreds of documents gets one link and a
  // count, never a list that pushes the rest of the card down.
  it('links the first source document and counts the rest', () => {
    const wrapper = mountSource({ entity: { ...entity, documentIds: ['d1', 'd2', 'd3'] } })
    expect(wrapper.findAllComponents(RouterLinkDocument)).toHaveLength(1)
    expect(wrapper.findComponent(RouterLinkDocument).props('id')).toBe('d1')
    expect(wrapper.find('.entity-card-source__more [aria-hidden]').text()).toBe('+2')
  })

  it('lists every id in the overflow title', () => {
    const wrapper = mountSource({ entity: { ...entity, documentIds: ['d1', 'd2', 'd3'] } })
    expect(wrapper.find('.entity-card-source__more').attributes('title')).toBe('d1, d2, d3')
  })

  it('keeps the document link above the stretched link', () => {
    const link = mountSource().find('.entity-card-source__link')
    expect(link.classes()).toContain('above-stretched-link')
  })

  // In Datashare, routing is the ROOT document id (RouterLinkBatchSearchResult passes
  // item.rootId, and Document.rootUrl fetches by this.routing). The entities index carries no
  // root id, so asserting the document's own id as its routing is wrong for any embedded
  // document. Omitting it is equivalent for root documents, because document.js falls back to
  // `routing || id`, and it stops claiming a routing this component cannot know.
  it('asserts no routing, which it cannot know from the entities index', () => {
    expect(mountSource().findComponent(RouterLinkDocument).props('routing')).toBeUndefined()
  })

  it('counts a repeated document id only once', () => {
    const wrapper = mountSource({ entity: { ...entity, documentIds: ['doc-1', 'doc-1'] } })
    expect(wrapper.findAllComponents(RouterLinkDocument)).toHaveLength(1)
    expect(wrapper.find('.entity-card-source__more').exists()).toBe(false)
  })

  it('skips a blank document id rather than linking an undefined route', () => {
    const wrapper = mountSource({ entity: { ...entity, documentIds: [null, '', 'doc-1'] } })
    expect(wrapper.findComponent(RouterLinkDocument).props('id')).toBe('doc-1')
  })

  it('shows no overflow marker for a single source document', () => {
    const wrapper = mountSource({ entity: { ...entity, documentIds: ['doc-1'] } })
    expect(wrapper.find('.entity-card-source__more').exists()).toBe(false)
  })

  // vue-router rejects an empty required param, so a project that resolves to no index cannot
  // produce a document route at all. The id stays readable instead of throwing.
  it('renders the id as plain text when there is no index to link against', () => {
    const wrapper = mountSource({ index: '' })
    expect(wrapper.findAllComponents(RouterLinkDocument)).toHaveLength(0)
    expect(wrapper.find('.entity-card-source__id').text()).toBe('doc-1')
    expect(wrapper.find('.entity-card-source__more [aria-hidden]').text()).toBe('+1')
  })

  it('renders a dash and no link when the entity has no source document', () => {
    const wrapper = mountSource({ entity: { ...entity, documentIds: [] } })
    expect(wrapper.findAllComponents(RouterLinkDocument)).toHaveLength(0)
    expect(wrapper.text()).toContain('—')
  })

  // The deleted rows announced "Data model:" and "Source document:"; in the footer only icons
  // carry that meaning, so screen readers get the labels back as hidden text.
  it('names the model and the source document for screen readers', () => {
    const hidden = mountSource().findAll('.visually-hidden').map(node => node.text())
    expect(hidden).toContain('Data model:')
    expect(hidden).toContain('Source document:')
  })

  it('tells screen readers how many other documents there are', () => {
    const wrapper = mountSource({ entity: { ...entity, documentIds: ['d1', 'd2', 'd3'] } })
    expect(wrapper.find('.entity-card-source__more .visually-hidden').text()).toBe('and 2 more documents')
  })
})
