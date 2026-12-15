import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityFilters from '@/views/Entity/EntityFilters'
import { useEntityStore } from '@/store/modules/entity'

const settle = async () => {
  await new Promise(resolve => setTimeout(resolve, 120))
  await flushPromises()
}

async function mountFilters(query = {}) {
  setActivePinia(createPinia())
  const core = CoreSetup.init().createPinia().useAll().useRouterWithoutGuards()
  await core.router.push({ name: 'entity.list', query })
  const store = useEntityStore()
  store.facets = {
    entityType: [{ value: 'Person', count: 12 }, { value: 'Company', count: 4 }],
    project: [{ value: 'banana-papers', count: 16 }]
  }
  const wrapper = mount(EntityFilters, { global: { plugins: core.plugins } })
  await flushPromises()
  return { wrapper, core, store }
}

describe('EntityFilters.vue', () => {
  vi.setConfig({ testTimeout: 30000 })

  it('groups the entity types and the projects under Entity info only, projects first', async () => {
    const { wrapper } = await mountFilters()
    const titles = wrapper.findAll('.filters-panel-section-title').map(title => title.text())
    expect(titles).toEqual(['Entity info'])
    const lists = wrapper.findAllComponents({ name: 'EntityFilterList' })
    expect(lists.map(list => list.props('name'))).toEqual(['project', 'entityType'])
  })

  it('shows an icon on each filter title and on each entity type row', async () => {
    const { wrapper } = await mountFilters()
    const titles = wrapper.findAll('.filters-panel-section-filter-title')
    expect(titles).toHaveLength(2)
    titles.forEach(title => expect(title.find('svg').exists()).toBe(true))
    const person = wrapper.findAll('.filters-panel-section-filter-entry').find(entry => entry.text().startsWith('Person'))
    expect(person.find('svg').exists()).toBe(true)
  })

  it('lists the entity types and the projects of the store facets', async () => {
    const { wrapper } = await mountFilters()
    expect(wrapper.text()).toContain('Person')
    expect(wrapper.text()).toContain('Company')
    expect(wrapper.text()).toContain('banana-papers')
  })

  it('writes a ticked entity type to the url', async () => {
    const { wrapper, core } = await mountFilters()
    const row = wrapper.findAll('.filters-panel-section-filter-entry').find(entry => entry.text().startsWith('Person'))
    await row.find('input[type="checkbox"]').setValue(true)
    await settle()
    expect(core.router.currentRoute.value.query['f[entityType]']).toEqual(['Person'])
  })

  it('keeps both entity types ticked in quick succession', async () => {
    const { wrapper, core } = await mountFilters()
    const list = wrapper.findAllComponents({ name: 'EntityFilterList' }).find(item => item.props('name') === 'entityType')
    list.vm.$emit('update:selected', ['Person'])
    await wrapper.vm.$nextTick()
    list.vm.$emit('update:selected', [...list.props('selected'), 'Company'])
    await settle()
    expect(core.router.currentRoute.value.query['f[entityType]']).toEqual(['Person', 'Company'])
  })

  it('keeps Exclude on for entity types ticked in quick succession', async () => {
    const { wrapper, core } = await mountFilters()
    const list = wrapper.findAllComponents({ name: 'EntityFilterList' }).find(item => item.props('name') === 'entityType')
    list.vm.$emit('update:exclude', true)
    list.vm.$emit('update:selected', ['Person'])
    await wrapper.vm.$nextTick()
    list.vm.$emit('update:selected', [...list.props('selected'), 'Company'])
    await settle()
    expect(core.router.currentRoute.value.query['f[-entityType]']).toEqual(['Person', 'Company'])
  })

  it('keeps an entity type ticked while an older selection lands in the url', async () => {
    const { wrapper, core } = await mountFilters()
    const list = wrapper.findAllComponents({ name: 'EntityFilterList' }).find(item => item.props('name') === 'entityType')
    list.vm.$emit('update:selected', ['Person'])
    await wrapper.vm.$nextTick()
    list.vm.$emit('update:selected', [...list.props('selected'), 'Company'])
    await core.router.push({ name: 'entity.list', query: { 'f[entityType]': 'Person' } })
    await flushPromises()
    expect(list.props('selected')).toEqual(['Person', 'Company'])
    await settle()
    expect(core.router.currentRoute.value.query['f[entityType]']).toEqual(['Person', 'Company'])
  })

  it('shows the label of a project rather than its name', async () => {
    const { wrapper, core } = await mountFilters()
    core.config.set('projects', [{ name: 'banana-papers', label: 'Banana Papers' }])
    await flushPromises()
    expect(wrapper.text()).toContain('Banana Papers')
  })

  it('shows the loaders only while the facets are counted', async () => {
    const { wrapper, store } = await mountFilters()
    const lists = wrapper.findAllComponents({ name: 'EntityFilterList' })
    store.isReady = false
    await flushPromises()
    expect(lists.map(list => list.props('loading'))).toEqual([false, false])
    store.isCountingFacets = true
    await flushPromises()
    expect(lists.map(list => list.props('loading'))).toEqual([true, true])
  })

  it('writes the exclude toggle of a filter to the url', async () => {
    const { core, wrapper } = await mountFilters({ 'f[entityType]': 'Person' })
    const list = wrapper.findAllComponents({ name: 'EntityFilterList' })[1]
    list.vm.$emit('update:exclude', true)
    await settle()
    expect(core.router.currentRoute.value.query['f[-entityType]']).toEqual(['Person'])
    expect(core.router.currentRoute.value.query['f[entityType]']).toBeUndefined()
  })

  it('keeps Exclude on while nothing is ticked, so the next tick is excluded', async () => {
    const { wrapper, core } = await mountFilters()
    const list = wrapper.findAllComponents({ name: 'EntityFilterList' })[1]
    list.vm.$emit('update:exclude', true)
    await flushPromises()
    expect(list.props('exclude')).toBe(true)
    const row = wrapper.findAll('.filters-panel-section-filter-entry').find(entry => entry.text().startsWith('Person'))
    await row.find('input[type="checkbox"]').setValue(true)
    await settle()
    expect(core.router.currentRoute.value.query['f[-entityType]']).toEqual(['Person'])
    expect(core.router.currentRoute.value.query['f[entityType]']).toBeUndefined()
  })

  it('keeps Exclude on once an excluded selection taken from the url is cleared', async () => {
    const { wrapper, core } = await mountFilters({ 'f[-entityType]': 'Person' })
    const list = wrapper.findAllComponents({ name: 'EntityFilterList' })[1]
    expect(list.props('exclude')).toBe(true)
    list.vm.$emit('update:selected', [])
    await settle()
    expect(core.router.currentRoute.value.query['f[-entityType]']).toBeUndefined()
    expect(list.props('exclude')).toBe(true)
  })

  it('keeps the open entity when Exclude is ticked with nothing selected', async () => {
    const { wrapper, core } = await mountFilters()
    await core.router.push({ name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_NK-1' } })
    const list = wrapper.findAllComponents({ name: 'EntityFilterList' })[1]
    list.vm.$emit('update:exclude', true)
    await settle()
    expect(core.router.currentRoute.value.name).toBe('entity.view')
  })

  it('keeps the contextualize flag in the store', async () => {
    const { wrapper, store } = await mountFilters()
    const list = wrapper.findAllComponents({ name: 'EntityFilterList' })[1]
    list.vm.$emit('update:contextualize', true)
    await flushPromises()
    expect(store.contextualizeFilters).toEqual(['entityType'])
  })

  it('lists a filter a plugin registers through the core', async () => {
    const { wrapper, core, store } = await mountFilters()
    core.registerFilter({
      type: 'EntityFilterText',
      options: { name: 'country', key: 'properties.ftm_country', order: 20, section: 'entityInfo' },
      scope: 'entities'
    })
    store.facets = { ...store.facets, country: [{ value: 'fr', count: 4 }] }
    await flushPromises()
    const lists = wrapper.findAllComponents({ name: 'EntityFilterList' })
    expect(lists.map(list => list.props('name'))).toEqual(['project', 'entityType', 'country'])
    expect(lists[2].props('options')).toEqual([{ value: 'fr', count: 4, label: 'fr' }])
  })

  it('shows a plugin filter without section nor translation under Entity info, titled by its name', async () => {
    const { wrapper, core } = await mountFilters()
    core.registerFilter({ type: 'EntityFilterText', options: { name: 'country', key: 'properties.ftm_country' }, scope: 'entities' })
    await flushPromises()
    const titles = wrapper.findAll('.filters-panel-section-title').map(title => title.text())
    expect(titles).toEqual(['Entity info'])
    const lists = wrapper.findAllComponents({ name: 'EntityFilterList' })
    expect(lists[2].props('title')).toBe('country')
  })

  it('falls back to the English titles in a locale without them', async () => {
    const { wrapper, core } = await mountFilters()
    core.i18n.global.locale.value = 'fr'
    await flushPromises()
    const titles = wrapper.findAll('.filters-panel-section-title').map(title => title.text())
    expect(titles).toEqual(['Entity info'])
  })
})
