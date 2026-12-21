import { ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityView from '@/views/Entity/EntityView/EntityView'
import EntityTypeBadge from '@/components/Entity/EntityTypeBadge/EntityTypeBadge'
import ProjectButton from '@/components/Project/ProjectButton'
import { elasticsearch } from '@/api/elasticsearch'
import { useEntityStore } from '@/store/modules/entity'
import { useAppStore } from '@/store/modules'
import * as useEntityRelationsModule from '@/composables/useEntityRelations'
import EntityProperties from '@/components/Entity/EntityProperties/EntityProperties'
import EntitySourceDocuments from '@/components/Entity/EntitySourceDocuments/EntitySourceDocuments'
import ItemViewTabs from '@/components/Item/ItemViewTabs/ItemViewTabs'
import TabGroupNavigationEntry from '@/components/TabGroup/TabGroupNavigation/TabGroupNavigationEntry'

// What useEntityRelations returns, with refs, for a test that stubs it.
const relationsOf = ({ count }) => ({ linkedHit: () => undefined, edgeRows: ref([]), count, isLoading: ref(false), error: ref(null) })

const hit = (id, project, name, source = {}) => ({
  _id: id,
  _index: `${project}.entities`,
  _source: {
    entityId: id.replace('ftm_', ''),
    model: 'ftm',
    entityType: 'Person',
    properties: { ftm_name: [name] },
    ...source
  }
})

const response = (hits = []) => ({ hits: { hits, total: { value: hits.length } } })

// A promise resolved from the test, to hold a fetch in flight.
const deferred = () => {
  const handlers = {}
  const promise = new Promise((resolve, reject) => Object.assign(handlers, { resolve, reject }))
  return { promise, ...handlers }
}

describe('EntityView.vue', () => {
  afterEach(() => vi.restoreAllMocks())

  const mountView = async ({ hits = [], linkedHits = [], project = 'flowera', id = 'ftm_NK-1', fetched = response(), tab } = {}) => {
    const core = CoreSetup.init().createPinia().useAll().useRouterWithoutGuards()
    if (tab) {
      useAppStore().setSettings('entityView', { tab })
    }
    const store = useEntityStore()
    store.response = response(hits)
    store.linkedHits = linkedHits
    const fetch = vi.spyOn(elasticsearch, 'getEntityById')
    if (fetched instanceof Promise) {
      fetch.mockReturnValue(fetched)
    }
    else {
      fetch.mockResolvedValue(fetched)
    }
    const wrapper = mount(EntityView, { global: { plugins: core.plugins }, props: { project, id } })
    await flushPromises()
    return { wrapper, fetch }
  }

  const caption = wrapper => wrapper.find('.entity-view__caption').text()

  describe('tabs', () => {
    const jane = (documentIds = []) => hit('ftm_NK-1', 'flowera', 'Jane Doe', { documentIds, properties: { ftm_name: ['Jane Doe'], ftm_birthDate: ['1970-01-01'] } })

    // Only the two routes the panel moves between: the real ones load the whole entities view.
    const routes = [
      { path: '/', name: 'entity.list' },
      { path: '/:project/:id', name: 'entity.view' },
      { path: '/projects/:name', name: 'project.view.overview.insights' }
    ]

    const mountAt = async (query = {}, documentIds = []) => {
      const core = CoreSetup.init().createPinia().useAll().useRouter(routes)
      useEntityStore().response = response([jane(documentIds)])
      vi.spyOn(elasticsearch, 'getDocumentsByIds').mockResolvedValue(response())
      vi.spyOn(elasticsearch, 'getEntityById').mockResolvedValue(response())
      await core.router.push({ name: 'entity.view', params: { project: 'flowera', id: 'ftm_NK-1' }, query })
      const wrapper = mount(EntityView, { global: { plugins: core.plugins }, props: { project: 'flowera', id: 'ftm_NK-1' } })
      await flushPromises()
      return { wrapper, router: core.router }
    }

    it('opens on the properties tab', async () => {
      const { wrapper } = await mountAt()
      expect(wrapper.findComponent(EntityProperties).props('entity').entityId).toBe('NK-1')
      expect(wrapper.find('.entity-view__metadata').exists()).toBe(false)
    })

    it('opens the metadata tab from the URL', async () => {
      const { wrapper } = await mountAt({ tab: 'metadata' })
      expect(wrapper.find('.entity-view__metadata').exists()).toBe(true)
      expect(wrapper.findComponent(EntityProperties).exists()).toBe(false)
    })

    it('falls back to the properties tab on an unknown tab', async () => {
      const { wrapper } = await mountAt({ tab: 'foo' })
      expect(wrapper.findComponent(EntityProperties).exists()).toBe(true)
    })

    it('keeps the list query when switching tab', async () => {
      const { wrapper, router } = await mountAt({ q: 'jane' })
      await wrapper.findAllComponents(TabGroupNavigationEntry).at(2).find('a').trigger('click')
      await flushPromises()
      expect(router.currentRoute.value.query).toEqual({ q: 'jane', tab: 'metadata' })
    })

    it('goes back to the list with its filters, not the tab', async () => {
      const { wrapper } = await mountAt({ 'q': 'jane', 'f[type]': 'Person', 'tab': 'metadata' })
      const backRoute = wrapper.findComponent(ItemViewTabs).props('backRoute')
      expect(backRoute.query).toEqual({ 'q': 'jane', 'f[type]': 'Person' })
    })

    it('goes back to the entity a panel link left, like the back button', async () => {
      const { wrapper } = await mountAt({ q: 'jane', tab: 'metadata', from: 'flowera/ftm_NK-1' })
      const backRoute = wrapper.findComponent(ItemViewTabs).props('backRoute')
      expect(backRoute).toEqual({ name: 'entity.view', params: { project: 'flowera', id: 'ftm_NK-1' }, query: { q: 'jane' } })
    })

    it('passes the relations of the open entity to the tab', async () => {
      const { wrapper } = await mountAt()
      expect(typeof wrapper.findComponent(EntityProperties).props('relations').linkedHit).toBe('function')
    })

    it('shows the relations count on the tab', async () => {
      vi.spyOn(useEntityRelationsModule, 'useEntityRelations').mockReturnValue(relationsOf({ count: ref(61) }))
      const { wrapper } = await mountAt()
      expect(wrapper.findAllComponents(TabGroupNavigationEntry).at(0).props('count')).toBe(61)
    })

    it('shows no count while loading or at zero', async () => {
      const spy = vi.spyOn(useEntityRelationsModule, 'useEntityRelations').mockReturnValue(relationsOf({ count: ref(null) }))
      const loading = (await mountAt()).wrapper
      expect(loading.findAllComponents(TabGroupNavigationEntry).at(0).props('count')).toBeNull()
      spy.mockReturnValue(relationsOf({ count: ref(0) }))
      const empty = (await mountAt()).wrapper
      expect(empty.findAllComponents(TabGroupNavigationEntry).at(0).props('count')).toBeNull()
    })

    it('puts the source documents between the properties and the metadata', async () => {
      const { wrapper } = await mountAt()
      const titles = wrapper.findAllComponents(TabGroupNavigationEntry).map(entry => entry.text())
      expect(titles).toEqual(['Properties and relations', 'Source documents', 'Creation details'])
    })

    it('opens the source documents tab from the URL', async () => {
      const { wrapper } = await mountAt({ tab: 'documents' }, ['doc-1'])
      expect(wrapper.findComponent(EntitySourceDocuments).props()).toMatchObject({ project: 'flowera' })
      expect(wrapper.findComponent(EntitySourceDocuments).props('entity').entityId).toBe('NK-1')
      expect(wrapper.findComponent(EntityProperties).exists()).toBe(false)
    })

    it('counts the distinct source documents on the tab, none at zero', async () => {
      const counted = (await mountAt({}, ['doc-1', 'doc-2', 'doc-1'])).wrapper
      expect(counted.findAllComponents(TabGroupNavigationEntry).at(1).props('count')).toBe(2)
      const none = (await mountAt()).wrapper
      expect(none.findAllComponents(TabGroupNavigationEntry).at(1).props('count')).toBeNull()
    })

    it('reads no source documents until their tab opens', async () => {
      await mountAt({}, ['doc-1'])
      expect(elasticsearch.getDocumentsByIds).not.toHaveBeenCalled()
    })

    it('remembers the last tab', async () => {
      const { wrapper } = await mountAt()
      await wrapper.findAllComponents(TabGroupNavigationEntry).at(2).find('a').trigger('click')
      await flushPromises()
      expect(useAppStore().getSettings('entityView', 'tab')).toBe('metadata')
    })

    // A source document link opens the tab for one visit: the next entity keeps the tab the user picked.
    it('opens the documents tab for a source document link without remembering it', async () => {
      const { wrapper } = await mountAt({ tab: 'documents', document: 'doc-1' }, ['doc-1'])
      expect(wrapper.findComponent(EntitySourceDocuments).exists()).toBe(true)
      expect(useAppStore().getSettings('entityView', 'tab')).toBe('properties')
    })

    it('does not remember the tab of a source document link followed with the panel open', async () => {
      const { router } = await mountAt({}, ['doc-1'])
      await router.push({ name: 'entity.view', params: { project: 'flowera', id: 'ftm_NK-1' }, query: { tab: 'documents', document: 'doc-1' } })
      await flushPromises()
      expect(useAppStore().getSettings('entityView', 'tab')).toBe('properties')
    })
  })

  it('does not fetch an entity the list holds', async () => {
    const { wrapper, fetch } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe')] })
    expect(fetch).not.toHaveBeenCalled()
    expect(caption(wrapper)).toBe('Jane Doe')
  })

  it('fetches a deep-linked entity in its project', async () => {
    const { wrapper, fetch } = await mountView({ fetched: response([hit('ftm_NK-1', 'flowera', 'Jane Doe')]) })
    expect(fetch).toHaveBeenCalledWith({ project: 'flowera', id: 'ftm_NK-1', signal: expect.any(AbortSignal) })
    expect(caption(wrapper)).toBe('Jane Doe')
  })

  it('shows the schema and the project', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe')] })
    expect(wrapper.findComponent(EntityTypeBadge).props('entityType')).toBe('Person')
    expect(wrapper.findComponent(ProjectButton).props('project')).toBe('flowera')
  })

  it('shows a placeholder, not the id, while loading', async () => {
    const { wrapper } = await mountView({ fetched: deferred().promise })
    expect(wrapper.find('.entity-view__loading').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('ftm_NK-1')
  })

  it('says the entity cannot be found', async () => {
    const { wrapper } = await mountView()
    expect(wrapper.find('.entity-view__not-found').exists()).toBe(true)
  })

  it('shows the request error message', async () => {
    const { wrapper } = await mountView({ fetched: Promise.reject(new Error('boom')) })
    expect(wrapper.find('.entity-view__error').text()).toContain('boom')
  })

  it('shows an entity the list receives after its fetch failed', async () => {
    const { wrapper } = await mountView({ fetched: Promise.reject(new Error('boom')) })
    useEntityStore().response = response([hit('ftm_NK-1', 'flowera', 'Jane Doe')])
    await flushPromises()
    expect(caption(wrapper)).toBe('Jane Doe')
  })

  it('shows an entity the list receives while its fetch is pending', async () => {
    const { wrapper } = await mountView({ fetched: deferred().promise })
    useEntityStore().response = response([hit('ftm_NK-1', 'flowera', 'Jane Doe')])
    await flushPromises()
    expect(caption(wrapper)).toBe('Jane Doe')
  })

  it('heads the panel with the caption alone', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe')] })
    const heading = wrapper.find('h2')
    expect(heading.text()).toBe('Jane Doe')
    expect(heading.findComponent(EntityTypeBadge).exists()).toBe(false)
    expect(heading.findComponent(ProjectButton).exists()).toBe(false)
  })

  it('lets a long metadata value wrap', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe')], tab: 'metadata' })
    expect(wrapper.find('.entity-view__metadata .text-break').text()).toBe('NK-1')
  })

  it('drops a response that is no longer for the open entity', async () => {
    const first = deferred()
    const { wrapper, fetch } = await mountView({ fetched: first.promise })
    fetch.mockResolvedValue(response([hit('ftm_NK-2', 'flowera', 'John Roe')]))
    await wrapper.setProps({ id: 'ftm_NK-2' })
    await flushPromises()
    first.resolve(response([hit('ftm_NK-1', 'flowera', 'Jane Doe')]))
    await flushPromises()
    expect(caption(wrapper)).toBe('John Roe')
  })

  it('aborts the fetch of an entity no longer open', async () => {
    const { wrapper, fetch } = await mountView({ fetched: deferred().promise })
    await wrapper.setProps({ id: 'ftm_NK-2' })
    await flushPromises()
    expect(fetch.mock.calls[0][0].signal.aborted).toBe(true)
    expect(wrapper.find('.entity-view__error').exists()).toBe(false)
  })

  it('shows an entity of the list right after leaving one still loading', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-2', 'flowera', 'John Roe')], fetched: deferred().promise })
    await wrapper.setProps({ id: 'ftm_NK-2' })
    await flushPromises()
    expect(caption(wrapper)).toBe('John Roe')
  })

  it('lists the entity id, model, model versions and type', async () => {
    const source = { modelVersions: ['4.10.2'] }
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe', source)], tab: 'metadata' })
    const metadata = wrapper.find('.entity-view__metadata').text()
    expect(metadata).toContain('NK-1')
    expect(metadata).toContain('FollowTheMoney')
    expect(metadata).toContain('4.10.2')
    expect(metadata).toContain('Person')
  })

  it('accepts a single model version string', async () => {
    const source = { modelVersions: '4.10.2' }
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe', source)], tab: 'metadata' })
    expect(wrapper.find('.entity-view__metadata').text()).toContain('4.10.2')
  })

  // A page crossing replaces the list before the route names the new entity, and a card clicked
  // meanwhile can belong to a page the list then leaves.
  it('keeps the open entity on screen when it leaves the list', async () => {
    const { wrapper, fetch } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe')] })
    useEntityStore().response = response([hit('ftm_NK-2', 'flowera', 'John Roe')])
    await flushPromises()
    expect(caption(wrapper)).toBe('Jane Doe')
    expect(wrapper.find('.entity-view__not-found').exists()).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })
})
