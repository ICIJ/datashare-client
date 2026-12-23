import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityFilters from '@/views/Entity/EntityFilters'
import { elasticsearch } from '@/api/elasticsearch'
import { useEntityStore } from '@/store/modules/entity'

const settle = async () => {
  await new Promise(resolve => setTimeout(resolve, 120))
  await flushPromises()
}

const bucketsOf = projects => projects.map(project => ({ key: `${project}.entities`, doc_count: 5 }))

const probeAnswer = ({ entities = [], ready = [] } = {}) => ({
  hits: { hits: [], total: { value: entities.length * 5 } },
  aggregations: {
    projects: { buckets: bucketsOf(entities) },
    ready: { projects: { buckets: bucketsOf(ready) } }
  }
})

async function mountFilters(query = {}, { probe = probeAnswer({ entities: ['banana-papers'], ready: ['banana-papers'] }), projects = [] } = {}) {
  vi.spyOn(elasticsearch, 'countEntitySourceDocuments').mockImplementation(() => {
    return probe instanceof Error ? Promise.reject(probe) : Promise.resolve(probe)
  })
  setActivePinia(createPinia())
  const core = CoreSetup.init().createPinia().useAll().useRouterWithoutGuards()
  await core.router.push({ name: 'entity.list', query })
  const store = useEntityStore()
  store.projects = projects
  store.facets = {
    entityType: [{ value: 'Person', count: 12 }, { value: 'Company', count: 4 }],
    project: [{ value: 'banana-papers', count: 16 }],
    language: [{ value: 'FRENCH', count: 2 }],
    extractionLevel: [{ value: '0', count: 1 }]
  }
  const wrapper = mount(EntityFilters, { global: { plugins: core.plugins, stubs: { PathTree: true } } })
  await flushPromises()
  return { wrapper, core, store }
}

describe('EntityFilters.vue', () => {
  vi.setConfig({ testTimeout: 30000 })

  afterEach(() => vi.restoreAllMocks())

  it('groups the entity types and the projects under Entity info only, projects first', async () => {
    const { wrapper } = await mountFilters()
    const titles = wrapper.findAll('.filters-panel-section-title').map(title => title.text())
    expect(titles).toEqual(['Entity info', 'Source document'])
    const lists = wrapper.findAllComponents({ name: 'EntityFilterList' })
    expect(lists.map(list => list.props('name'))).toEqual(['project', 'entityType', 'createdAt', 'creators', 'language', 'indexingDate', 'extractionLevel'])
  })

  it('gives the path filter the projects that hold source documents', async () => {
    const { wrapper } = await mountFilters({}, { projects: ['banana-papers'] })
    const path = wrapper.findComponent({ name: 'EntityFilterPath' })
    expect(path.props('projects')).toEqual(['banana-papers'])
  })

  it('gives the path filter only the ready projects the project filter picks', async () => {
    const probe = probeAnswer({ entities: ['a', 'b'], ready: ['a', 'b'] })
    const { wrapper } = await mountFilters({ 'f[project]': 'b' }, { probe, projects: ['a', 'b'] })
    const path = wrapper.findComponent({ name: 'EntityFilterPath' })
    expect(path.props('projects')).toEqual(['b'])
  })

  it('keeps the same path filter projects when another filter changes', async () => {
    const probe = probeAnswer({ entities: ['a', 'b'], ready: ['a', 'b'] })
    const { wrapper } = await mountFilters({ 'f[project]': 'b' }, { probe, projects: ['a', 'b'] })
    const path = wrapper.findComponent({ name: 'EntityFilterPath' })
    const before = path.props('projects')
    const lists = wrapper.findAllComponents({ name: 'EntityFilterList' })
    const language = lists.find(list => list.props('name') === 'language')
    language.vm.$emit('update:selected', ['FRENCH'])
    await settle()
    expect(path.props('projects')).toBe(before)
  })

  it('gives the other filters no projects', async () => {
    const { wrapper } = await mountFilters()
    const lists = wrapper.findAllComponents({ name: 'EntityFilterList' })
    lists.forEach(list => expect(list.attributes('projects')).toBeUndefined())
    const range = wrapper.findComponent({ name: 'EntityFilterDateRange' })
    expect(range.attributes('projects')).toBeUndefined()
  })

  it('shows the source document section after the entity info', async () => {
    const { wrapper } = await mountFilters()
    const titles = wrapper.findAll('.filters-panel-section-title').map(title => title.text())
    expect(titles).toEqual(['Entity info', 'Source document'])
  })

  it('labels a language and an extraction level like the document search', async () => {
    const { wrapper } = await mountFilters()
    expect(wrapper.text()).toContain('French')
    expect(wrapper.text()).toContain('On disk')
  })

  it('hides the search of the extraction levels', async () => {
    const { wrapper } = await mountFilters()
    const lists = wrapper.findAllComponents({ name: 'EntityFilterList' })
    const level = lists.find(list => list.props('name') === 'extractionLevel')
    const language = lists.find(list => list.props('name') === 'language')
    expect(level.find('.filters-panel-section-filter__content__search').exists()).toBe(false)
    expect(language.find('.filters-panel-section-filter__content__search').exists()).toBe(true)
  })

  it('hides the search of the path and the creation date', async () => {
    const { wrapper } = await mountFilters()
    const path = wrapper.findComponent({ name: 'EntityFilterPath' })
    const range = wrapper.findComponent({ name: 'EntityFilterDateRange' })
    expect(path.find('.filters-panel-section-filter__content__search').exists()).toBe(false)
    expect(range.find('.filters-panel-section-filter__content__search').exists()).toBe(false)
  })

  it('collapses the filters without a selection and opens the others', async () => {
    const { wrapper } = await mountFilters({ 'f[language]': ['FRENCH'] })
    const filters = wrapper.findAll('.filters-panel-section-filter')
    const opened = filters.filter(filter => !filter.classes('filters-panel-section-filter--collapsed'))
    const titles = opened.map(filter => filter.find('.filters-panel-section-filter-title').text())
    expect(filters).toHaveLength(10)
    expect(titles).toEqual(['Language'])
  })

  it('keeps a filter open once its last value is unticked', async () => {
    const { wrapper } = await mountFilters({ 'f[language]': ['FRENCH'] })
    const lists = wrapper.findAllComponents({ name: 'EntityFilterList' })
    const language = lists.find(list => list.props('name') === 'language')
    language.vm.$emit('update:selected', [])
    await settle()
    expect(language.classes()).not.toContain('filters-panel-section-filter--collapsed')
  })

  it('opens a collapsed filter when its title is clicked', async () => {
    const { wrapper } = await mountFilters()
    const lists = wrapper.findAllComponents({ name: 'EntityFilterList' })
    const language = lists.find(list => list.props('name') === 'language')
    await language.find('.filters-panel-section-filter-title .text-truncate').trigger('click')
    expect(language.classes()).not.toContain('filters-panel-section-filter--collapsed')
  })

  it('counts the ticked values on the title of each collapsed filter', async () => {
    const query = { 'f[language]': ['FRENCH'], 'f[creationDate]': ['0:1'], 'f[contentType]': ['text/plain'] }
    const { wrapper } = await mountFilters(query)
    const filters = wrapper.findAll('.filters-panel-section-filter')
    for (const filter of filters) {
      await filter.find('.filters-panel-section-filter-title .text-truncate').trigger('click')
    }
    const badges = wrapper.findAll('.filters-panel-section-filter-title__count').map(badge => badge.text())
    expect(badges).toEqual(['1', '1', '1'])
  })

  it('writes a ticked language to the url', async () => {
    const { wrapper, core } = await mountFilters()
    const row = wrapper.findAll('.filters-panel-section-filter-entry').find(entry => entry.text().startsWith('French'))
    await row.find('input[type="checkbox"]').setValue(true)
    await settle()
    expect(core.router.currentRoute.value.query['f[language]']).toEqual(['FRENCH'])
  })

  it('shows an icon on each filter title and on each entity type row', async () => {
    const { wrapper } = await mountFilters()
    const titles = wrapper.findAll('.filters-panel-section-filter-title')
    expect(titles).toHaveLength(10)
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
    expect(lists.map(list => list.props('loading'))).toEqual([false, false, false, false, false, false, false])
    store.isCountingFacets = true
    await flushPromises()
    expect(lists.map(list => list.props('loading'))).toEqual([true, true, true, true, true, true, true])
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
      options: { name: 'country', key: 'properties.ftm_country', order: 15, section: 'entityInfo' },
      scope: 'entities'
    })
    store.facets = { ...store.facets, country: [{ value: 'fr', count: 4 }] }
    await flushPromises()
    const lists = wrapper.findAllComponents({ name: 'EntityFilterList' })
    expect(lists.map(list => list.props('name'))).toEqual(['project', 'entityType', 'country', 'createdAt', 'creators', 'language', 'indexingDate', 'extractionLevel'])
    expect(lists[2].props('options')).toEqual([{ value: 'fr', count: 4, label: 'fr' }])
  })

  it('shows a plugin filter without section nor translation under Entity info, titled by its name', async () => {
    const { wrapper, core } = await mountFilters()
    core.registerFilter({ type: 'EntityFilterText', options: { name: 'country', key: 'properties.ftm_country' }, scope: 'entities' })
    await flushPromises()
    const titles = wrapper.findAll('.filters-panel-section-title').map(title => title.text())
    expect(titles).toEqual(['Entity info', 'Source document'])
    const lists = wrapper.findAllComponents({ name: 'EntityFilterList' })
    const country = lists.find(list => list.props('name') === 'country')
    expect(country.props('title')).toBe('country')
  })

  it('falls back to the English titles in a locale without them', async () => {
    const { wrapper, core } = await mountFilters()
    core.i18n.global.locale.value = 'fr'
    await flushPromises()
    const titles = wrapper.findAll('.filters-panel-section-title').map(title => title.text())
    expect(titles).toEqual(['Entity info', 'Source document'])
  })

  const userDataLists = (wrapper) => {
    const [entityInfo] = wrapper.findAll('.filters-panel-section')
    const lists = entityInfo.findAllComponents({ name: 'EntityFilterList' })
    return lists.filter(list => ['createdAt', 'creators'].includes(list.props('name')))
  }

  it('shows the creation date and the creator under Entity info, after the type, empty without counted values', async () => {
    const { wrapper } = await mountFilters()
    const [entityInfo] = wrapper.findAll('.filters-panel-section')
    const names = entityInfo.findAllComponents({ name: 'EntityFilterList' }).map(list => list.props('name'))
    expect(names).toEqual(['project', 'entityType', 'createdAt', 'creators'])
    const lists = userDataLists(wrapper)
    expect(lists.map(list => list.props('title'))).toEqual(['Entity creation date', 'Creator'])
    expect(lists.map(list => list.props('options'))).toEqual([[], []])
  })

  it('labels a creation month and shows a creator id as it is', async () => {
    const { wrapper, store } = await mountFilters()
    const november = String(Date.UTC(2026, 10, 1))
    store.facets = {
      ...store.facets,
      createdAt: [{ value: november, count: 3 }],
      creators: [{ value: 'jdoe@icij.org', count: 2 }]
    }
    await flushPromises()
    const [createdAt, creators] = userDataLists(wrapper)
    expect(createdAt.props('options')).toEqual([{ value: november, count: 3, label: 'Nov 2026' }])
    expect(creators.props('options')).toEqual([{ value: 'jdoe@icij.org', count: 2, label: 'jdoe@icij.org' }])
  })

  it('names the entities without a creator', async () => {
    const { wrapper, store } = await mountFilters()
    store.facets = { ...store.facets, creators: [{ value: '_unknown', count: 4 }] }
    await flushPromises()
    const [, creators] = userDataLists(wrapper)
    expect(creators.props('options')).toEqual([{ value: '_unknown', count: 4, label: 'Unknown creator' }])
  })

  it('hides the search of the creation date and keeps the one of the creators', async () => {
    const { wrapper } = await mountFilters()
    const [createdAt, creators] = userDataLists(wrapper)
    expect(createdAt.find('.filters-panel-section-filter__content__search').exists()).toBe(false)
    expect(creators.find('.filters-panel-section-filter__content__search').exists()).toBe(true)
  })

  it('writes a ticked creation month to its own url parameter', async () => {
    const { wrapper, core } = await mountFilters()
    const november = String(Date.UTC(2026, 10, 1))
    const [createdAt] = userDataLists(wrapper)
    createdAt.vm.$emit('update:selected', [november])
    await settle()
    const { query } = core.router.currentRoute.value
    expect(query['f[createdAt]']).toEqual([november])
    expect(query['f[creationDate]']).toBeUndefined()
  })

  it('writes a ticked creator to the url', async () => {
    const { wrapper, core } = await mountFilters()
    const [, creators] = userDataLists(wrapper)
    creators.vm.$emit('update:selected', ['jdoe@icij.org'])
    await settle()
    expect(core.router.currentRoute.value.query['f[creators]']).toEqual(['jdoe@icij.org'])
  })

  describe('rebuild overlay', () => {
    const rebuildText = 'The entities of this project need to be rebuilt.'
    const rebuildPluralText = 'The entities of these projects need to be rebuilt.'
    const sections = wrapper => wrapper.findAll('.filters-panel-section')
    const notReady = probeAnswer({ entities: ['banana-papers'] })
    const aReadyBNot = probeAnswer({ entities: ['a', 'b'], ready: ['a'] })

    it('covers the source document section when entities exist and none has source documents', async () => {
      const { wrapper } = await mountFilters({}, { probe: notReady, projects: ['banana-papers'] })
      const [entityInfo, sourceDocument] = sections(wrapper)
      expect(sourceDocument.text()).toContain('Source document filters unavailable')
      expect(sourceDocument.text()).toContain(rebuildText)
      expect(entityInfo.text()).not.toContain('Source document filters unavailable')
    })

    const overlayShownOn = (wrapper, name) => {
      const list = wrapper.findAllComponents({ name: 'EntityFilterList' }).find(list => list.props('name') === name)
      return list.findComponent({ name: 'FiltersPanelSectionFilter' }).props('overlayShow')
    }

    it('covers the creation date and the creator, not the projects nor the entity types', async () => {
      const { wrapper } = await mountFilters({}, { probe: notReady, projects: ['banana-papers'] })
      const names = ['project', 'entityType', 'createdAt', 'creators']
      const shown = names.map(name => overlayShownOn(wrapper, name))
      expect(shown).toEqual([false, false, true, true])
    })

    it('tells the rebuild on the covered creation date and creator', async () => {
      const { wrapper } = await mountFilters({}, { probe: notReady, projects: ['banana-papers'] })
      const [createdAt, creators] = userDataLists(wrapper)
      expect(createdAt.text()).toContain('Filter unavailable')
      expect(createdAt.text()).toContain(rebuildText)
      expect(creators.text()).toContain('Filter unavailable')
    })

    it('leaves the creation date and the creator uncovered when a project is ready', async () => {
      const { wrapper } = await mountFilters({}, { projects: ['banana-papers'] })
      const shown = ['createdAt', 'creators'].map(name => overlayShownOn(wrapper, name))
      expect(shown).toEqual([false, false])
    })

    it('leaves a covered filter usable while it holds a selection, so it can be cleared', async () => {
      const query = { 'f[creators]': 'jdoe@icij.org' }
      const { wrapper } = await mountFilters(query, { probe: notReady, projects: ['banana-papers'] })
      const shown = ['createdAt', 'creators'].map(name => overlayShownOn(wrapper, name))
      expect(shown).toEqual([true, false])
    })

    it('shows the overlay only on the source document section', async () => {
      const { wrapper } = await mountFilters({}, { probe: notReady, projects: ['banana-papers'] })
      const [entityInfo, sourceDocument] = sections(wrapper)
      const sectionOverlay = section => section.findAllComponents({ name: 'BOverlay' }).find(overlay => !overlay.element.closest('.filters-panel-section-filter'))
      expect(sectionOverlay(entityInfo).props('show')).toBe(false)
      expect(sectionOverlay(sourceDocument).props('show')).toBe(true)
    })

    it('takes the covered filters out of reach of the keyboard and the screen readers', async () => {
      const { wrapper } = await mountFilters({}, { probe: notReady, projects: ['banana-papers'] })
      const [entityInfo, sourceDocument] = sections(wrapper)
      const filtersOf = section => section.findAll('.filters-panel-section-filter')
      expect(filtersOf(sourceDocument).every(filter => filter.attributes('inert') !== undefined)).toBe(true)
      expect(filtersOf(entityInfo).some(filter => filter.attributes('inert') !== undefined)).toBe(false)
    })

    it('leaves the filters within reach when no project needs a rebuild', async () => {
      const { wrapper } = await mountFilters({}, { projects: ['banana-papers'] })
      const [, sourceDocument] = sections(wrapper)
      const filters = sourceDocument.findAll('.filters-panel-section-filter')
      expect(filters.some(filter => filter.attributes('inert') !== undefined)).toBe(false)
    })

    it('announces the rebuild notice', async () => {
      const { wrapper } = await mountFilters({}, { probe: notReady, projects: ['banana-papers'] })
      const [, sourceDocument] = sections(wrapper)
      expect(sourceDocument.find('[role="status"]').text()).toContain('Source document filters unavailable')
    })

    it('announces the rebuild notice of the covered creation date and creator', async () => {
      const { wrapper } = await mountFilters({}, { probe: notReady, projects: ['banana-papers'] })
      const notices = userDataLists(wrapper).map(list => list.find('[role="status"]').text())
      notices.forEach(notice => expect(notice).toContain('Filter unavailable'))
    })

    it('takes the rows of the covered creation date and creator out of reach, not the other ones', async () => {
      const { wrapper } = await mountFilters({}, { probe: notReady, projects: ['banana-papers'] })
      const [entityInfo] = sections(wrapper)
      const lists = entityInfo.findAllComponents({ name: 'EntityFilterList' })
      const inert = lists.map(list => list.find('.filters-panel-section-filter__content').attributes('inert') !== undefined)
      expect(inert).toEqual([false, false, true, true])
    })

    it('covers the path tree rows, which sit above the default overlay', async () => {
      const { wrapper } = await mountFilters({}, { probe: notReady, projects: ['banana-papers'] })
      const [, sourceDocument] = sections(wrapper)
      const overlays = sourceDocument.findAllComponents({ name: 'BOverlay' })
      const [sectionOverlay] = overlays.filter(overlay => !overlay.element.closest('.filters-panel-section-filter'))
      expect(Number(sectionOverlay.props('zIndex'))).toBeGreaterThan(21)
    })

    it('words the description for several projects', async () => {
      const probe = probeAnswer({ entities: ['a', 'b'] })
      const { wrapper } = await mountFilters({}, { probe, projects: ['a', 'b'] })
      expect(wrapper.text()).toContain(rebuildPluralText)
    })

    it('covers nothing when a project is ready', async () => {
      const probe = probeAnswer({ entities: ['banana-papers'], ready: ['banana-papers'] })
      const { wrapper } = await mountFilters({}, { probe, projects: ['banana-papers'] })
      expect(wrapper.text()).not.toContain(rebuildText)
    })

    it('covers nothing when there is no entity at all', async () => {
      const { wrapper } = await mountFilters({}, { probe: probeAnswer(), projects: ['banana-papers'] })
      expect(wrapper.text()).not.toContain(rebuildText)
    })

    it('covers nothing when the probe fails', async () => {
      const { wrapper } = await mountFilters({}, { probe: new Error('down'), projects: ['banana-papers'] })
      expect(wrapper.text()).not.toContain(rebuildText)
    })

    it('lets the path filter browse every project when the probe fails', async () => {
      const { wrapper } = await mountFilters({}, { probe: new Error('down'), projects: ['banana-papers'] })
      const path = wrapper.findComponent({ name: 'EntityFilterPath' })
      expect(path.props('projects')).toEqual(['banana-papers'])
    })

    it('covers the section in the singular when only the picked project is not ready', async () => {
      const { wrapper } = await mountFilters({ 'f[project]': 'b' }, { probe: aReadyBNot, projects: ['a', 'b'] })
      expect(wrapper.text()).toContain(rebuildText)
      expect(wrapper.text()).not.toContain(rebuildPluralText)
    })

    it('covers nothing when a ready project is picked too', async () => {
      const { wrapper } = await mountFilters({ 'f[project]': ['a', 'b'] }, { probe: aReadyBNot, projects: ['a', 'b'] })
      expect(wrapper.text()).not.toContain(rebuildText)
      expect(wrapper.text()).not.toContain(rebuildPluralText)
    })

    it('covers nothing when no project is picked and one is ready', async () => {
      const { wrapper } = await mountFilters({}, { probe: aReadyBNot, projects: ['a', 'b'] })
      expect(wrapper.text()).not.toContain(rebuildText)
      expect(wrapper.text()).not.toContain(rebuildPluralText)
    })

    it('covers nothing when the picked project has no entity', async () => {
      const probe = probeAnswer({ entities: ['a'], ready: ['a'] })
      const { wrapper } = await mountFilters({ 'f[project]': 'b' }, { probe, projects: ['a', 'b'] })
      expect(wrapper.text()).not.toContain(rebuildText)
    })

    it('reads an excluded project as picking the others', async () => {
      const { wrapper } = await mountFilters({ 'f[-project]': 'a' }, { probe: aReadyBNot, projects: ['a', 'b'] })
      expect(wrapper.text()).toContain(rebuildText)
      expect(wrapper.text()).not.toContain(rebuildPluralText)
    })

    it('probes once over all the projects of the user, whatever is picked', async () => {
      const { core } = await mountFilters({}, { probe: aReadyBNot, projects: ['a', 'b'] })
      await core.router.push({ name: 'entity.list', query: { 'f[project]': 'b' } })
      await flushPromises()
      expect(elasticsearch.countEntitySourceDocuments).toHaveBeenCalledTimes(1)
      const [call] = elasticsearch.countEntitySourceDocuments.mock.calls
      expect(call[0].indices).toEqual(['a', 'b'])
    })

    it('probes again when the projects of the user change', async () => {
      const { store } = await mountFilters({}, { projects: ['banana-papers'] })
      store.projects = ['banana-papers', 'flowera']
      await flushPromises()
      expect(elasticsearch.countEntitySourceDocuments).toHaveBeenCalledTimes(2)
      const lastCall = elasticsearch.countEntitySourceDocuments.mock.calls.at(-1)[0]
      expect(lastCall.indices).toEqual(['banana-papers', 'flowera'])
    })

    it('takes every new project as ready when the next probe fails', async () => {
      const { wrapper, store } = await mountFilters({}, { projects: ['banana-papers'] })
      elasticsearch.countEntitySourceDocuments.mockRejectedValue(new Error('down'))
      store.projects = ['banana-papers', 'flowera']
      await flushPromises()
      const path = wrapper.findComponent({ name: 'EntityFilterPath' })
      expect(path.props('projects')).toEqual(['banana-papers', 'flowera'])
    })
  })
})
