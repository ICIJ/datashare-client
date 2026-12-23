import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { viewDepthKey } from 'vue-router'

import CoreSetup from '~tests/unit/CoreSetup'
import Entity from '@/views/Entity/Entity'
import EntityCard from '@/components/Entity/EntityCard/EntityCard'
import EntityCardPlaceholder from '@/components/Entity/EntityCard/EntityCardPlaceholder'
import EntityCardProperties from '@/components/Entity/EntityCard/EntityCardProperties'
import EntityEntriesGrid from '@/components/Entity/EntityEntries/EntityEntriesGrid'
import EntityEntriesList from '@/components/Entity/EntityEntries/EntityEntriesList'
import EntityEntriesTable from '@/components/Entity/EntityEntries/EntityEntriesTable'
import EntityToolbar from '@/components/Entity/EntityToolbar/EntityToolbar'
import DocumentFloating from '@/components/Document/DocumentFloating'
import EntityView from '@/views/Entity/EntityView/EntityView'
import EmptyState from '@/components/EmptyState/EmptyState'
import { elasticsearch } from '@/api/elasticsearch'
import { apiInstance as api } from '@/api/apiInstance'
import { useEntityStore } from '@/store/modules/entity'
import { useAppStore } from '@/store/modules'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'
import ItemSearchNav from '@/components/Item/ItemSearchNav/ItemSearchNav'
import ItemViewTabs from '@/components/Item/ItemViewTabs/ItemViewTabs'

const mockToast = { success: vi.fn(), error: vi.fn() }
vi.mock('@/composables/useToast', () => ({
  useToast: () => ({ toast: mockToast })
}))

const hit = (id, index = 'banana-papers.entities') => ({
  _id: id,
  _index: index,
  _source: { entityId: id.replace('ftm_', ''), model: 'ftm', entityType: 'Person', properties: {} }
})

// Lets useUrlParam's 50ms batch push, then the route-driven refresh settle.
const settle = async () => {
  await new Promise(resolve => setTimeout(resolve, 120))
  await flushPromises()
}

const response = (hits = [], total = hits.length) => ({ hits: { hits, total: { value: total } } })

/**
 * Mounts the view the way the router does: with projects configured and the API stubbed, then
 * waits for the mount-time refresh. Asserting before that settles would describe a DOM the store
 * has already moved past.
 */
const mountView = async ({ hits = [], total = null, reject = null, query = {}, params = null, ontologyFails = false, pages = null, fetched = [], layout = null } = {}) => {
  // createPinia() before useAll(): Core.pinia is a module-level singleton, so without it the
  // ontology store caches across cases in this file and every case after the first sees no fetch.
  const core = CoreSetup.init().createPinia().useAll().useRouterWithoutGuards()
  core.config.set('projects', [{ name: 'banana-papers' }, { name: 'flowera' }])
  if (layout) {
    useAppStore().setSettings('entityList', { layout })
  }
  // Stubbed so the view's ontology fetch never reaches a real axios request, which never settles
  // under jsdom and times the test out rather than failing it.
  // A real object, not null: a falsy result makes the store drop its cache by design, so the
  // caching assertion below would hold even with no caching at all.
  const ontology = vi.spyOn(api, 'getStructuredEntityModel')
    .mockResolvedValue({ name: 'ftm', version: '4.10.2', types: {} })
  if (ontologyFails) {
    ontology.mockRejectedValue(new Error('404'))
  }
  // The open panel fetches an entity the list does not hold: never a real request here.
  vi.spyOn(elasticsearch, 'getEntityById').mockResolvedValue(response(fetched))
  const search = vi.spyOn(elasticsearch, 'searchEntities')
  if (reject) {
    search.mockRejectedValue(reject)
  }
  else if (pages) {
    // One page per `from`, for the cases crossing a page edge.
    search.mockImplementation(({ from, query }) => pages(from, query))
  }
  else {
    search.mockResolvedValue(response(hits, total ?? hits.length))
  }
  await core.router.push(params ? { name: 'entity.view', params, query } : { name: 'entity.list', query })
  // Mounted without the app's parent router-views, so the view's own router-view is told how deep
  // it sits: at the entity.view record.
  const entityViewDepth = core.router.resolve('/entities/p/i').matched.findIndex(record => record.name === 'entity.view')
  const global = { plugins: core.plugins, provide: { [viewDepthKey]: entityViewDepth } }
  const wrapper = mount(Entity, { global })
  await flushPromises()
  return { wrapper, search, ontology, core, store: useEntityStore() }
}

describe('Entity.vue', () => {
  // Each case mounts the whole view: router, pinia, i18n, and a real EntityCard per hit with one
  // child component per row. In jsdom that runs a few seconds, close enough to vitest's 10s
  // default to flake on a loaded machine.
  vi.setConfig({ testTimeout: 30000 })

  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.restoreAllMocks())

  it('searches on mount, across every project the user can see', async () => {
    const { search, store } = await mountView()
    expect(search).toHaveBeenCalledTimes(1)
    expect(store.projects).toEqual(['banana-papers', 'flowera'])
  })

  it('searches with the selection held by the url', async () => {
    const { store } = await mountView({ query: { 'f[entityType]': 'Person', 'f[-project]': 'flowera' } })
    expect(store.values).toEqual({ entityType: ['Person'], project: ['flowera'] })
    expect(store.excludeFilters).toEqual(['project'])
  })

  it('searches again when the url selection changes', async () => {
    const { search, core } = await mountView()
    await core.router.push({ name: 'entity.list', query: { 'f[entityType]': 'Company' } })
    await settle()
    expect(search).toHaveBeenCalledTimes(2)
    expect(search.mock.calls[1][0].values.entityType).toEqual(['Company'])
  })

  it('counts only the facets again when a facet is contextualized', async () => {
    const { search, store } = await mountView()
    store.contextualizeFilters = ['entityType']
    await settle()
    expect(search).toHaveBeenCalledTimes(2)
    expect(search.mock.calls[1][0]).toMatchObject({ perPage: 0, facets: true, contextualizeFilters: ['entityType'] })
  })

  it('renders one card per hit', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1'), hit('ftm_NK-2')] })
    expect(wrapper.findAllComponents(EntityCard)).toHaveLength(2)
  })

  it('derives each card project from its own hit index', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'flowera.entities')] })
    expect(wrapper.findComponent(EntityCard).props('project')).toBe('flowera')
  })

  // Source documents live in `<project>`, not `<project>.entities`.
  it('gives the card the document index, not the entities index', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'flowera.entities')] })
    expect(wrapper.findComponent(EntityCardProperties).props('index')).toBe('flowera')
  })

  // The ES _id is `<model>_<entityId>`, unique only within one index.
  it('keys a card on index and id, so two projects can share an entity id', async () => {
    const hits = [hit('ftm_NK-1', 'banana-papers.entities'), hit('ftm_NK-1', 'flowera.entities')]
    const { wrapper } = await mountView({ hits })
    expect(wrapper.findAllComponents(EntityCard)).toHaveLength(2)
  })

  it('skips a hit whose index is not an entities index', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'banana-papers')] })
    expect(wrapper.findAllComponents(EntityCard)).toHaveLength(0)
  })

  it('shows placeholders while the store is not ready', async () => {
    const { wrapper, store } = await mountView({ hits: [hit('ftm_NK-1')] })
    store.isReady = false
    await flushPromises()
    expect(wrapper.findComponent(EntityCardPlaceholder).exists()).toBe(true)
  })

  it('shows the empty state when there are no hits', async () => {
    const { wrapper } = await mountView({ hits: [] })
    expect(wrapper.findComponent(EmptyState).exists()).toBe(true)
    expect(wrapper.findAllComponents(EntityCard)).toHaveLength(0)
  })

  it('shows the error state when the store holds an error', async () => {
    const { wrapper } = await mountView({ reject: new Error('boom') })
    expect(wrapper.findComponent(EmptyState).exists()).toBe(true)
  })

  // The spec's error handling says the message is surfaced, not just an illustration: a user who
  // hits a cluster error otherwise has nothing to report.
  it('surfaces the error message rather than only a generic label', async () => {
    const { wrapper } = await mountView({ reject: new Error('index_not_found_exception') })
    expect(wrapper.text()).toContain('index_not_found_exception')
  })

  // Review focus 5, at the level a user meets it: a deep link, not a store mutation.
  it('reads the page from the URL, so a shared link opens the page it names', async () => {
    const { search } = await mountView({ hits: [], total: 300, query: { page: '3', perPage: '10' } })
    expect(search.mock.calls.at(-1)[0].from).toBe(20)
    expect(search.mock.calls.at(-1)[0].perPage).toBe(10)
  })

  it('falls back to the first page and the default page size for a malformed URL', async () => {
    const { search } = await mountView({ hits: [], query: { page: 'abc', perPage: 'abc' } })
    expect(search.mock.calls.at(-1)[0].from).toBe(0)
    expect(search.mock.calls.at(-1)[0].perPage).toBe(25)
  })

  it('reads the sort from the URL without depending on the settings panel being mounted', async () => {
    const { search } = await mountView({ query: { sort: 'entityId', order: 'asc' } })
    expect(search.mock.calls.at(-1)[0].sort).toEqual({ entityId: 'asc' })
  })

  it('passes a relevance order through, ascending included', async () => {
    const { search } = await mountView({ query: { sort: '_score', order: 'asc' } })
    expect(search.mock.calls.at(-1)[0].sort).toEqual({ _score: 'asc' })
  })

  it('does not search again when an unrelated query parameter changes', async () => {
    const { search, core } = await mountView()
    expect(search).toHaveBeenCalledTimes(1)
    await core.router.push({ name: 'entity.list', query: { modal: 'true' } })
    await flushPromises()
    expect(search).toHaveBeenCalledTimes(1)
  })

  // The view is what triggers the fetch; that one request serves every card on the page. The
  // fetch-once guarantee itself is proved in the store spec, which is where the caching lives.
  it('asks for the ontology once, however many cards are on screen', async () => {
    const { ontology } = await mountView({ hits: [hit('ftm_NK-1'), hit('ftm_NK-2')] })
    expect(ontology).toHaveBeenCalledTimes(1)
  })

  it('passes no property list, so each card uses its own schema', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')] })
    expect(wrapper.findComponent(EntityCard).props('properties')).toBeUndefined()
  })

  // An older backend has no /api/models at all. The list is still the point of the page.
  it('renders cards even when the ontology never loads', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], ontologyFails: true })
    expect(wrapper.findAllComponents(EntityCard)).toHaveLength(1)
    expect(wrapper.findComponent(EmptyState).exists()).toBe(false)
  })

  it('renders the cards in the results column', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1'), hit('ftm_NK-2')] })
    expect(wrapper.findComponent(EntityEntriesList).findAllComponents(EntityCard)).toHaveLength(2)
  })

  it('links each card to its entity with the list query', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], query: { page: '2', perPage: '10' } })
    const href = wrapper.find('.entity-card__link').attributes('href')
    expect(href).toContain('/entities/banana-papers/ftm_NK-1')
    expect(href).toContain('page=2')
    expect(href).toContain('perPage=10')
  })

  it('opening an entity does not search again', async () => {
    const { search, core } = await mountView({ hits: [hit('ftm_NK-1')], query: { page: '2' } })
    await core.router.push({ name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_NK-1' }, query: { page: '2' } })
    await flushPromises()
    expect(search).toHaveBeenCalledTimes(1)
  })

  it('renders the open entity in the end column', async () => {
    const params = { project: 'banana-papers', id: 'ftm_NK-1' }
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], params })
    expect(wrapper.find('.item-entries-list__end').findComponent(EntityView).exists()).toBe(true)
  })

  it('shows the back button only when the entity takes the whole width', async () => {
    const { wrapper: list } = await mountView({ hits: [hit('ftm_NK-1')] })
    expect(list.find('.entity__back').exists()).toBe(false)
    const params = { project: 'banana-papers', id: 'ftm_NK-1' }
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], params })
    expect(wrapper.find('.entity__back').attributes('href')).toMatch(/\/entities(\?|$)/)
    await wrapper.findComponent(DocumentFloating).vm.$emit('update:enoughSpace', true)
    expect(wrapper.find('.entity__back').exists()).toBe(false)
  })

  describe('back to the entity a panel link left', () => {
    const params = { project: 'banana-papers', id: 'ftm_NK-1' }
    const query = { from: 'banana-papers/ftm_NK-2' }
    const hits = [hit('ftm_NK-1'), hit('ftm_NK-2')]

    it('names the entity it goes back to', async () => {
      const { wrapper } = await mountView({ hits, params, query, layout: 'table' })
      expect(wrapper.find('.entity__back').text()).toBe('Back to NK-2')
    })

    it('goes back to that entity', async () => {
      const { wrapper, core } = await mountView({ hits, params, query, layout: 'table' })
      await wrapper.find('.entity__back').trigger('click')
      await settle()
      expect(core.router.currentRoute.value.params).toEqual({ project: 'banana-papers', id: 'ftm_NK-2' })
    })

    it('keeps the trail when the tab changes', async () => {
      const { wrapper, core } = await mountView({ hits, params, query, layout: 'table' })
      await core.router.push({ name: 'entity.view', params, query: { ...query, tab: 'metadata' } })
      await settle()
      expect(wrapper.find('.entity__back').text()).toBe('Back to NK-2')
    })

    it('shows the back to that entity next to the list too', async () => {
      const { wrapper } = await mountView({ hits, params, query })
      await wrapper.findComponent(DocumentFloating).vm.$emit('update:enoughSpace', true)
      expect(wrapper.find('.entity__back').text()).toBe('Back to NK-2')
    })

    it('shows no back next to the list without a trail', async () => {
      const { wrapper } = await mountView({ hits, params })
      await wrapper.findComponent(DocumentFloating).vm.$emit('update:enoughSpace', true)
      expect(wrapper.find('.entity__back').exists()).toBe(false)
    })

    it('fetches an unlisted entity it goes back to once', async () => {
      const fetched = [hit('ftm_NK-2')]
      await mountView({ hits: [hit('ftm_NK-1')], params, query, layout: 'table', fetched })
      const calls = elasticsearch.getEntityById.mock.calls.filter(([{ id }]) => id === 'ftm_NK-2')
      expect(calls).toHaveLength(1)
    })

    it('sends the back shortcut where the back button goes', async () => {
      const { wrapper } = await mountView({ hits, params, query: { ...query, q: 'jane', foo: '1' }, layout: 'table' })
      const backRoute = wrapper.findComponent(EntityView).findComponent(ItemViewTabs).props('backRoute')
      expect(backRoute).toEqual({ name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_NK-2' }, query: { q: 'jane' } })
    })

    it('goes back to the list after a previous or next', async () => {
      const { wrapper, core } = await mountView({ hits, params, query, layout: 'table' })
      await wrapper.findComponent(ItemSearchNav).vm.$emit('next')
      await settle()
      expect(core.router.currentRoute.value.query).not.toHaveProperty('from')
      expect(wrapper.find('.entity__back').text()).toBe('Back to entities')
    })
  })

  it('keeps panel keys out of the back button route', async () => {
    const params = { project: 'banana-papers', id: 'ftm_NK-1' }
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], params, query: { q: 'jane', foo: '1' } })
    expect(wrapper.find('.entity__back').attributes('href')).toMatch(/\/entities\?q=jane$/)
  })

  it('leaves no header row when the panel shares the width with an entity off the page', async () => {
    const params = { project: 'banana-papers', id: 'ftm_NK-9' }
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], params })
    await wrapper.findComponent(DocumentFloating).vm.$emit('update:enoughSpace', true)
    expect(wrapper.find('.entity-view__header').exists()).toBe(false)
  })

  it('puts the back button in the panel header', async () => {
    const params = { project: 'banana-papers', id: 'ftm_NK-1' }
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], params })
    expect(wrapper.find('.entity-view__header .entity__back').exists()).toBe(true)
  })

  it('keeps the error outside the column when no entity is open', async () => {
    const { wrapper } = await mountView({ reject: new Error('boom') })
    expect(wrapper.findComponent(EntityEntriesList).exists()).toBe(false)
  })

  // A direct link names its entity: the panel loads it alone, so a failed list must not hide it.
  it('keeps the open entity and shows the error in the list column', async () => {
    const params = { project: 'banana-papers', id: 'ftm_NK-1' }
    const { wrapper } = await mountView({ reject: new Error('boom'), params, fetched: [hit('ftm_NK-1')] })
    expect(wrapper.findComponent(EmptyState).exists()).toBe(false)
    expect(wrapper.find('.entity-entries-list__error').text()).toContain('boom')
    expect(wrapper.find('.entity-view__caption').exists()).toBe(true)
  })

  it('keeps card links stable while switching entities', async () => {
    const { wrapper, core } = await mountView({ hits: [hit('ftm_NK-1'), hit('ftm_NK-2')] })
    const to = wrapper.findAllComponents(EntityCard)[0].props('to')
    expect(to).toBeDefined()
    await core.router.push({ name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_NK-2' } })
    await flushPromises()
    expect(wrapper.findAllComponents(EntityCard)[0].props('to')).toBe(to)
  })

  // Driven through the pagination, whose page update is batched and debounced, not by pushing a
  // route: one history entry, and Back reopens the entity over the page it was opened from.
  it('pages from an open entity in one navigation that Back undoes', async () => {
    const params = { project: 'banana-papers', id: 'ftm_NK-1' }
    const { wrapper, core } = await mountView({ hits: [hit('ftm_NK-1')], params })
    await wrapper.findComponent(EntityEntriesList).vm.$emit('update:page', 2)
    await new Promise(resolve => setTimeout(resolve, 120))
    await flushPromises()
    expect(core.router.currentRoute.value.name).toBe('entity.list')
    expect(core.router.currentRoute.value.query.page).toBe('2')
    core.router.back()
    await new Promise(resolve => setTimeout(resolve, 120))
    await flushPromises()
    expect(core.router.currentRoute.value.name).toBe('entity.view')
    expect(core.router.currentRoute.value.query.page).toBeUndefined()
  })

  it('passes the URL query and the user projects to the toolbar', async () => {
    const { wrapper } = await mountView({ query: { q: 'Jane' } })
    const toolbar = wrapper.findComponent(EntityToolbar)
    expect(toolbar.props('query')).toBe('Jane')
    expect(toolbar.props('projects')).toEqual(['banana-papers', 'flowera'])
  })

  describe('projects dropdown', () => {
    const toolbarProjects = wrapper => wrapper.findComponent(EntityToolbar).props('projects')
    const pick = async (wrapper, projects) => {
      await wrapper.findComponent(EntityToolbar).vm.$emit('update:projects', projects)
      await settle()
    }

    it('ticks every project without a project filter', async () => {
      const { wrapper } = await mountView()
      expect(toolbarProjects(wrapper)).toEqual(['banana-papers', 'flowera'])
    })

    it('ticks the included projects', async () => {
      const { wrapper } = await mountView({ query: { 'f[project]': ['flowera', 'gone'] } })
      expect(toolbarProjects(wrapper)).toEqual(['flowera', 'gone'])
    })

    it('ticks every project but the excluded ones', async () => {
      const { wrapper } = await mountView({ query: { 'f[-project]': 'flowera' } })
      expect(toolbarProjects(wrapper)).toEqual(['banana-papers'])
    })

    it('follows a project filter set after mount, from the filters panel', async () => {
      const { wrapper, core } = await mountView()
      await core.router.push({ name: 'entity.list', query: { 'f[project]': 'flowera' } })
      await flushPromises()
      expect(toolbarProjects(wrapper)).toEqual(['flowera'])
    })

    it('filters the list on the projects picked', async () => {
      const { wrapper, core } = await mountView({ query: { page: '2' } })
      await pick(wrapper, ['flowera'])
      const { query } = core.router.currentRoute.value
      expect([query['f[project]']].flat()).toEqual(['flowera'])
      expect(query).not.toHaveProperty('f[-project]')
      expect(query.page ?? '1').toBe('1')
    })

    it('clears the filter when every project is picked', async () => {
      const { wrapper, core } = await mountView({ query: { 'f[-project]': 'flowera' } })
      await pick(wrapper, ['banana-papers', 'flowera'])
      const { query } = core.router.currentRoute.value
      expect(query).not.toHaveProperty('f[project]')
      expect(query).not.toHaveProperty('f[-project]')
    })

    it('goes back to the list in one navigation when projects change with an entity open', async () => {
      const params = { project: 'banana-papers', id: 'ftm_NK-1' }
      const { wrapper, core } = await mountView({ hits: [hit('ftm_NK-1')], params })
      await pick(wrapper, ['flowera'])
      expect(core.router.currentRoute.value.name).toBe('entity.list')
      core.router.back()
      await settle()
      expect(core.router.currentRoute.value.name).toBe('entity.view')
    })
  })

  it('searches the submitted query from page 1', async () => {
    const { wrapper, core, store } = await mountView({ hits: [hit('ftm_NK-1')], query: { page: '3' } })
    await wrapper.findComponent(EntityToolbar).vm.$emit('submit', 'Jane')
    await settle()
    expect(core.router.currentRoute.value.query.q).toBe('Jane')
    expect(core.router.currentRoute.value.query.page).toBe('1')
    expect(store.query).toBe('Jane')
    expect(store.from).toBe(0)
  })

  it('goes back to page 1 when the same query is submitted again', async () => {
    const { wrapper, core, search } = await mountView({ hits: [hit('ftm_NK-1')], query: { q: 'Jane', page: '3' } })
    await wrapper.findComponent(EntityToolbar).vm.$emit('submit', 'Jane')
    await settle()
    expect(core.router.currentRoute.value.query.page).toBe('1')
    expect(search).toHaveBeenCalledTimes(2)
  })

  // The URL does not change, so only an explicit refresh gives the error state a retry.
  it('searches again when the same query is resubmitted on page 1', async () => {
    const { wrapper, search } = await mountView({ reject: new Error('timeout'), query: { q: 'Jane', page: '1' } })
    await wrapper.findComponent(EntityToolbar).vm.$emit('submit', 'Jane')
    await settle()
    expect(search).toHaveBeenCalledTimes(2)
  })

  it('drops q from the URL for an empty query', async () => {
    const { wrapper, core } = await mountView({ hits: [hit('ftm_NK-1')], query: { q: 'Jane' } })
    await wrapper.findComponent(EntityToolbar).vm.$emit('submit', '')
    await settle()
    expect(core.router.currentRoute.value.query.q).toBeUndefined()
  })

  it('closes the open entity in one navigation when searching', async () => {
    const params = { project: 'banana-papers', id: 'ftm_NK-1' }
    const { wrapper, core } = await mountView({ hits: [hit('ftm_NK-1')], params })
    await wrapper.findComponent(EntityToolbar).vm.$emit('submit', 'Jane')
    await settle()
    expect(core.router.currentRoute.value.name).toBe('entity.list')
    core.router.back()
    await settle()
    expect(core.router.currentRoute.value.name).toBe('entity.view')
  })

  it('keeps the toolbar on the error and empty states', async () => {
    const { wrapper: errored } = await mountView({ reject: new Error('boom') })
    expect(errored.findComponent(EntityToolbar).exists()).toBe(true)
    const { wrapper: empty } = await mountView({ hits: [] })
    expect(empty.findComponent(EntityToolbar).exists()).toBe(true)
  })

  it('opens the settings from the toolbar', async () => {
    const { wrapper } = await mountView()
    await wrapper.findComponent(EntityToolbar).vm.$emit('update:toggleSettings', true)
    expect(useAppStore().settings.closed).toBe(false)
  })

  describe('layouts', () => {
    const open = { project: 'banana-papers', id: 'ftm_NK-1' }
    const hits = (from, to) => Array.from({ length: to - from }, (_, i) => hit(`ftm_NK-${from + i + 1}`))

    it('lists the entities in the split view by default', async () => {
      const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')] })
      expect(wrapper.findComponent(EntityEntriesList).exists()).toBe(true)
      expect(wrapper.findComponent(EntityEntriesGrid).exists()).toBe(false)
      expect(wrapper.findComponent(EntityEntriesTable).exists()).toBe(false)
    })

    it.each([
      ['grid', EntityEntriesGrid],
      ['table', EntityEntriesTable]
    ])('shows the %s on the list route in that layout', async (layout, component) => {
      const { wrapper } = await mountView({ hits: [hit('ftm_NK-1'), hit('ftm_NK-2')], total: 30, layout })
      const entries = wrapper.findComponent(component)
      expect(entries.props()).toMatchObject({ total: 30, perPage: 25, loading: false, error: null })
      expect(entries.props('entries')).toHaveLength(2)
      expect(wrapper.findComponent(EntityEntriesList).exists()).toBe(false)
    })

    it.each([
      ['list', EntityEntriesList],
      ['grid', EntityEntriesGrid],
      ['table', EntityEntriesTable]
    ])('shows the creation date in the %s by default', async (layout, component) => {
      const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], layout })
      expect(wrapper.findComponent(component).props('showCreatedAt')).toBe(true)
    })

    it('hides the creation date once unchecked in the settings', async () => {
      const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], layout: 'table' })
      useAppStore().setSettings('entityList', { properties: [] })
      await flushPromises()
      expect(wrapper.findComponent(EntityEntriesTable).props('showCreatedAt')).toBe(false)
    })

    it('links each table row to its entity with the filters of the list', async () => {
      const query = { 'f[entityType]': 'Person', 'page': '2' }
      const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], query, layout: 'table' })
      const [entry] = wrapper.findComponent(EntityEntriesTable).props('entries')
      expect(entry.to.query).toMatchObject(query)
    })

    it('opens an entity full page from the table, with the back button', async () => {
      const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], params: open, layout: 'table' })
      expect(wrapper.findComponent(EntityEntriesList).props('display')).toBe('end')
      expect(wrapper.findComponent(EntityView).exists()).toBe(true)
      expect(wrapper.find('.entity__back').exists()).toBe(true)
      expect(wrapper.findComponent(EntityEntriesTable).exists()).toBe(false)
    })

    it('keeps the entity full page even with room for the split view', async () => {
      const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], params: open, layout: 'grid' })
      await wrapper.findComponent(DocumentFloating).vm.$emit('update:enoughSpace', true)
      expect(wrapper.findComponent(EntityEntriesList).props('display')).toBe('end')
      expect(wrapper.find('.entity__back').exists()).toBe(true)
    })

    it('switches to the split view when the layout goes back to list with an entity open', async () => {
      const { wrapper } = await mountView({ hits: [hit('ftm_NK-1')], params: open, layout: 'table' })
      await wrapper.findComponent(DocumentFloating).vm.$emit('update:enoughSpace', true)
      useAppStore().setSettings('entityList', { layout: 'list' })
      await flushPromises()
      expect(wrapper.findComponent(EntityEntriesList).props('display')).toBe('both')
    })

    // The list measures its width only when it changes: one that comes back must not inherit the
    // room an earlier list had, or a narrow window would get a squeezed split view.
    it('forgets the room of a list that left for another layout', async () => {
      const { wrapper, core } = await mountView({ hits: [hit('ftm_NK-1')] })
      await wrapper.findComponent(DocumentFloating).vm.$emit('update:enoughSpace', true)
      useAppStore().setSettings('entityList', { layout: 'grid' })
      await flushPromises()
      useAppStore().setSettings('entityList', { layout: 'list' })
      await core.router.push({ name: 'entity.view', params: open })
      await flushPromises()
      expect(wrapper.findComponent(EntityEntriesList).props('display')).toBe('end')
    })

    // The list stays mounted under a full-page entity only for its end column: its hidden cards
    // would each fetch a source document for nothing.
    it('renders no hidden card under an entity opened from the table', async () => {
      const { wrapper } = await mountView({ hits: [hit('ftm_NK-1'), hit('ftm_NK-2')], params: open, layout: 'table' })
      expect(wrapper.findComponent(EntityEntriesList).findAllComponents(EntityCard)).toHaveLength(0)
    })

    it('goes back to the table on the page an entity crossed to', async () => {
      const pages = from => Promise.resolve(response(hits(from, from + 10), 25))
      const query = { perPage: '10' }
      const { wrapper, core } = await mountView({ pages, query, params: { project: 'banana-papers', id: 'ftm_NK-10' }, layout: 'table' })
      await wrapper.findComponent(ItemSearchNav).vm.$emit('next')
      await settle()
      await wrapper.find('.entity__back').trigger('click')
      await settle()
      expect(core.router.currentRoute.value.name).toBe('entity.list')
      expect(core.router.currentRoute.value.query.page).toBe('2')
      expect(wrapper.findComponent(EntityEntriesTable).exists()).toBe(true)
    })
  })

  describe('navigation between entities', () => {
    const hits = (from, to) => Array.from({ length: to - from }, (_, i) => hit(`ftm_NK-${from + i + 1}`))
    const open = id => ({ project: 'banana-papers', id })
    const nav = wrapper => wrapper.findComponent(ItemSearchNav)

    beforeEach(() => mockToast.error.mockClear())

    it('shows the navigation for an entity of the page', async () => {
      const { wrapper } = await mountView({ hits: hits(0, 3), params: open('ftm_NK-2') })
      expect(nav(wrapper).exists()).toBe(true)
    })

    it('hides it for an entity that is not on the page', async () => {
      const { wrapper } = await mountView({ hits: hits(0, 3), params: open('ftm_NK-9') })
      expect(nav(wrapper).exists()).toBe(false)
    })

    it('opens the previous entity of the page without a request', async () => {
      const { wrapper, core, search } = await mountView({ hits: hits(0, 3), params: open('ftm_NK-2') })
      // The panel fetched once on mount, before the list loaded: only the step is measured here.
      elasticsearch.getEntityById.mockClear()
      await nav(wrapper).vm.$emit('previous')
      await settle()
      expect(core.router.currentRoute.value.params.id).toBe('ftm_NK-1')
      expect(search).toHaveBeenCalledTimes(1)
      expect(elasticsearch.getEntityById).not.toHaveBeenCalled()
    })

    it('disables previous on the first entity of the first page', async () => {
      const { wrapper } = await mountView({ hits: hits(0, 3), params: open('ftm_NK-1') })
      expect(nav(wrapper).props('disabledPrevious')).toBe(true)
      expect(nav(wrapper).props('disabledNext')).toBe(false)
    })

    it('disables next on the last entity of the results', async () => {
      const { wrapper } = await mountView({ hits: hits(0, 3), params: open('ftm_NK-3') })
      expect(nav(wrapper).props('disabledNext')).toBe(true)
    })

    // currentPerPage() never goes under 10, so a page edge needs ten hits.
    const twoPages = from => Promise.resolve(response(hits(from, from + 10), 25))

    it('opens the next page on its first entity with one search', async () => {
      const query = { perPage: '10' }
      const { wrapper, core, search } = await mountView({ pages: twoPages, query, params: open('ftm_NK-10') })
      elasticsearch.getEntityById.mockClear()
      await nav(wrapper).vm.$emit('next')
      await settle()
      expect(core.router.currentRoute.value.params.id).toBe('ftm_NK-11')
      expect(core.router.currentRoute.value.query.page).toBe('2')
      expect(search).toHaveBeenCalledTimes(2)
      expect(elasticsearch.getEntityById).not.toHaveBeenCalled()
    })

    it('asks once on a double click', async () => {
      const query = { perPage: '10' }
      const { wrapper, search } = await mountView({ pages: twoPages, query, params: open('ftm_NK-10') })
      nav(wrapper).vm.$emit('next')
      nav(wrapper).vm.$emit('next')
      await settle()
      expect(search).toHaveBeenCalledTimes(2)
    })

    it('stays where the user went while the next page loads', async () => {
      let release
      const pages = from => (from === 10 ? new Promise(resolve => (release = resolve)) : twoPages(from))
      const query = { perPage: '10' }
      const { wrapper, core, search } = await mountView({ pages, query, params: open('ftm_NK-10') })
      nav(wrapper).vm.$emit('next')
      await flushPromises()
      await core.router.push({ name: 'entity.view', params: open('ftm_NK-3'), query })
      release(response(hits(10, 20), 25))
      await settle()
      expect(core.router.currentRoute.value.params.id).toBe('ftm_NK-3')
      expect(search.mock.calls.at(-1)[0].from).toBe(0)
    })

    it('searches nothing more when the user leaves the entities during a crossing', async () => {
      let release
      const pages = from => (from === 10 ? new Promise(resolve => (release = resolve)) : twoPages(from))
      const query = { perPage: '10' }
      const { wrapper, core, search } = await mountView({ pages, query, params: open('ftm_NK-10') })
      nav(wrapper).vm.$emit('next')
      await flushPromises()
      const calls = search.mock.calls.length
      // The same list parameters, so only the crossing, not the list watcher, could search again.
      await core.router.push({ name: 'project.list', query })
      release(response(hits(10, 20), 25))
      await settle()
      expect(search).toHaveBeenCalledTimes(calls)
    })

    it('keeps the navigation, disabled, while the next page loads', async () => {
      let release
      const pages = from => (from === 10 ? new Promise(resolve => (release = resolve)) : twoPages(from))
      const { wrapper } = await mountView({ pages, query: { perPage: '10' }, params: open('ftm_NK-10') })
      nav(wrapper).vm.$emit('next')
      await flushPromises()
      expect(nav(wrapper).exists()).toBe(true)
      expect(nav(wrapper).props('disabledPrevious')).toBe(true)
      expect(nav(wrapper).props('disabledNext')).toBe(true)
      release(response(hits(10, 20), 25))
      await settle()
    })

    it('still searches a new query after a crossing whose navigation was aborted', async () => {
      const query = { perPage: '10' }
      const { wrapper, core, search } = await mountView({ pages: twoPages, query, params: open('ftm_NK-10') })
      const removeGuard = core.router.beforeEach(to => to.params.id !== 'ftm_NK-11')
      await nav(wrapper).vm.$emit('next')
      await settle()
      removeGuard()
      const calls = search.mock.calls.length
      await core.router.push({ name: 'entity.list', query: { ...query, q: 'jane' } })
      await settle()
      expect(search.mock.calls.length).toBeGreaterThan(calls)
      expect(search.mock.calls.at(-1)[0].query).toBe('jane')
    })

    it('goes back to the page of the URL when the navigation to the next page is blocked', async () => {
      const query = { perPage: '10' }
      const { wrapper, core, search } = await mountView({ pages: twoPages, query, params: open('ftm_NK-10') })
      core.router.beforeEach(to => to.params.id !== 'ftm_NK-11')
      await nav(wrapper).vm.$emit('next')
      await settle()
      expect(core.router.currentRoute.value.params.id).toBe('ftm_NK-10')
      expect(search.mock.calls.at(-1)[0].from).toBe(0)
    })

    it('keeps the open entity mounted when the next page cannot be loaded', async () => {
      const pages = from => (from === 10 ? Promise.reject(new Error('boom')) : twoPages(from))
      const { wrapper } = await mountView({ pages, query: { perPage: '10' }, params: open('ftm_NK-10') })
      elasticsearch.getEntityById.mockClear()
      const view = wrapper.findComponent(EntityView).vm.$.uid
      await nav(wrapper).vm.$emit('next')
      await settle()
      expect(elasticsearch.getEntityById).not.toHaveBeenCalled()
      expect(wrapper.findComponent(EntityView).vm.$.uid).toBe(view)
      expect(wrapper.find('.entity-view__error').exists()).toBe(false)
      expect(wrapper.find('.entity-view__caption').exists()).toBe(true)
    })

    it('goes back to the page of the URL, without an error, when the next page came back empty', async () => {
      const pages = from => (from === 10 ? Promise.resolve(response([], 10)) : twoPages(from))
      const query = { perPage: '10' }
      const { wrapper, core, search } = await mountView({ pages, query, params: open('ftm_NK-10') })
      mockToast.error.mockClear()
      await nav(wrapper).vm.$emit('next')
      await settle()
      expect(core.router.currentRoute.value.params.id).toBe('ftm_NK-10')
      expect(search.mock.calls.at(-1)[0].from).toBe(0)
      expect(mockToast.error).not.toHaveBeenCalled()
    })

    it('opens the next page without waiting for its linked entities', async () => {
      const query = { perPage: '10' }
      const { wrapper, core } = await mountView({ pages: twoPages, query, params: open('ftm_NK-10') })
      // The links of a page wait for the ontology first: held, they never resolve.
      vi.spyOn(useStructuredEntityModelStore(), 'fetchOnce').mockReturnValue(new Promise(() => {}))
      await nav(wrapper).vm.$emit('next')
      await settle()
      expect(core.router.currentRoute.value.params.id).toBe('ftm_NK-11')
      expect(core.router.currentRoute.value.query.page).toBe('2')
    })

    it('searches a new query once when it is submitted during a crossing', async () => {
      let release
      const pages = from => (from === 10 ? new Promise(resolve => (release = resolve)) : twoPages(from))
      const query = { perPage: '10' }
      const { wrapper, core, search } = await mountView({ pages, query, params: open('ftm_NK-10') })
      nav(wrapper).vm.$emit('next')
      await flushPromises()
      await core.router.push({ name: 'entity.list', query: { ...query, q: 'jane' } })
      await settle()
      release(response(hits(10, 20), 25))
      await settle()
      expect(search.mock.calls.filter(([options]) => options.query === 'jane')).toHaveLength(1)
    })

    it('leaves a failing new query submitted during a crossing to the list', async () => {
      let release
      const pages = (from, query) => {
        if (query === 'jane') return Promise.reject(new Error('boom'))
        return from === 10 ? new Promise(resolve => (release = resolve)) : twoPages(from)
      }
      const query = { perPage: '10' }
      const { wrapper, core, search } = await mountView({ pages, query, params: open('ftm_NK-10') })
      nav(wrapper).vm.$emit('next')
      await flushPromises()
      await core.router.push({ name: 'entity.list', query: { ...query, q: 'jane' } })
      await settle()
      release(response(hits(10, 20), 25))
      await settle()
      expect(search.mock.calls.filter(([options]) => options.query === 'jane')).toHaveLength(1)
      expect(mockToast.error).not.toHaveBeenCalled()
    })

    it('tells the user when the next page cannot be loaded', async () => {
      const pages = from => (from === 10 ? Promise.reject(new Error('boom')) : twoPages(from))
      const query = { perPage: '10' }
      const { wrapper, core } = await mountView({ pages, query, params: open('ftm_NK-10') })
      await nav(wrapper).vm.$emit('next')
      await settle()
      expect(core.router.currentRoute.value.params.id).toBe('ftm_NK-10')
      expect(mockToast.error).toHaveBeenCalledOnce()
    })

    // The page of the URL is searched again after the toast: when that fails too, the entity stays.
    it('keeps the open entity when the page of the URL cannot be reloaded either', async () => {
      let firstPageLoads = 0
      const pages = (from) => {
        if (from === 0 && firstPageLoads++ === 0) return twoPages(from)
        return Promise.reject(new Error('boom'))
      }
      const query = { perPage: '10' }
      const params = open('ftm_NK-10')
      const { wrapper, core } = await mountView({ pages, query, params, fetched: [hit('ftm_NK-10')] })
      await nav(wrapper).vm.$emit('next')
      await settle()
      expect(mockToast.error).toHaveBeenCalledOnce()
      expect(core.router.currentRoute.value.params.id).toBe('ftm_NK-10')
      expect(wrapper.findComponent(EmptyState).exists()).toBe(false)
      expect(wrapper.find('.entity-entries-list__error').text()).toContain('boom')
      expect(wrapper.find('.entity-view__caption').exists()).toBe(true)
    })
  })
})
