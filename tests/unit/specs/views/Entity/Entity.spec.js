import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { viewDepthKey } from 'vue-router'

import CoreSetup from '~tests/unit/CoreSetup'
import Entity from '@/views/Entity/Entity'
import EntityCard from '@/components/Entity/EntityCard/EntityCard'
import EntityCardPlaceholder from '@/components/Entity/EntityCard/EntityCardPlaceholder'
import EntityCardProperties from '@/components/Entity/EntityCard/EntityCardProperties'
import EntityEntriesList from '@/components/Entity/EntityEntries/EntityEntriesList'
import EntityToolbar from '@/components/Entity/EntityToolbar/EntityToolbar'
import DocumentFloating from '@/components/Document/DocumentFloating'
import EntityViewPlaceholder from '@/views/Entity/EntityView/EntityViewPlaceholder'
import EmptyState from '@/components/EmptyState/EmptyState'
import { elasticsearch } from '@/api/elasticsearch'
import { apiInstance as api } from '@/api/apiInstance'
import { useEntityStore } from '@/store/modules/entity'
import { useAppStore } from '@/store/modules'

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
const mountView = async ({ hits = [], total = null, reject = null, query = {}, params = null, ontologyFails = false } = {}) => {
  // createPinia() before useAll(): Core.pinia is a module-level singleton, so without it the
  // ontology store caches across cases in this file and every case after the first sees no fetch.
  const core = CoreSetup.init().createPinia().useAll().useRouterWithoutGuards()
  core.config.set('projects', [{ name: 'banana-papers' }, { name: 'flowera' }])
  // Stubbed so the view's ontology fetch never reaches a real axios request, which never settles
  // under jsdom and times the test out rather than failing it.
  // A real object, not null: a falsy result makes the store drop its cache by design, so the
  // caching assertion below would hold even with no caching at all.
  const ontology = vi.spyOn(api, 'getStructuredEntityModel')
    .mockResolvedValue({ name: 'ftm', version: '4.10.2', types: {} })
  if (ontologyFails) {
    ontology.mockRejectedValue(new Error('404'))
  }
  const search = vi.spyOn(elasticsearch, 'searchEntities')
  if (reject) {
    search.mockRejectedValue(reject)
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
    expect(store.filters.entityType).toEqual({ values: ['Person'], exclude: false })
    expect(store.filters.project).toEqual({ values: ['flowera'], exclude: true })
  })

  it('searches again when the url selection changes', async () => {
    const { search, core } = await mountView()
    await core.router.push({ name: 'entity.list', query: { 'f[entityType]': 'Company' } })
    await settle()
    expect(search).toHaveBeenCalledTimes(2)
    expect(search.mock.calls[1][0].filters.entityType.values).toEqual(['Company'])
  })

  it('searches again when a facet is contextualized', async () => {
    const { search, store } = await mountView()
    store.contextualize.entityType = true
    await settle()
    expect(search).toHaveBeenCalledTimes(2)
    expect(search.mock.calls[1][0].contextualize.entityType).toBe(true)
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
    expect(wrapper.find('.item-entries-list__end').findComponent(EntityViewPlaceholder).exists()).toBe(true)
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

  it('keeps the error message outside the column', async () => {
    const { wrapper } = await mountView({ reject: new Error('boom') })
    expect(wrapper.findComponent(EntityEntriesList).exists()).toBe(false)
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
})
