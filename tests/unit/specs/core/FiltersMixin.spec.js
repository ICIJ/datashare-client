import { Core } from '@/core'
import { UnknownFilterScopeError } from '@/core/FiltersMixin'
import { nextTick } from 'vue'

import { useEntityStore, useSearchStore, useLockedFiltersStore } from '@/store/modules'

vi.mock('@/api/apiInstance', () => {
  return {
    apiInstance: {
      createProject: vi.fn(),
      isDocumentDownloadable: vi.fn().mockResolvedValue(true),
      getUser: vi.fn(),
      getSettings: vi.fn().mockResolvedValue({}),
      getProject: vi.fn().mockResolvedValue({})
    }
  }
})

describe('FiltersMixin', () => {
  let core, searchStore

  beforeEach(() => {
    core = Core.init().useAll()
    searchStore = useSearchStore()
  })

  afterAll(() => {
    vi.resetAllMocks()
  })

  it('register an email mixin', () => {
    core.registerFilter({
      type: 'FilterEntity',
      options: {
        order: 65,
        name: 'namedEntityEmail',
        key: 'byMentions',
        category: 'EMAIL'
      }
    })

    const filter = searchStore.getFilter({ name: 'namedEntityEmail' })
    expect(filter).toBeDefined()
  })

  it('should register the filter after the global event "datashare:ready"', () => {
    const core = Core.init().useAll()

    return new Promise((resolve) => {
      const ready = ({ detail }) => {
        detail.core.registerFilter({
          type: 'FilterEntity',
          options: {
            order: 65,
            name: 'namedEntityEmail',
            key: 'byMentions',
            category: 'EMAIL'
          }
        })

        const filter = searchStore.getFilter({ name: 'namedEntityEmail' })
        expect(filter).toBeDefined()
        resolve()
      }

      document.addEventListener('datashare:ready', ready, { once: true })

      return core.configure()
    })
  })

  it('does nothing when unregistering an unknown filter for a project', () => {
    const unwatch = core.unregisterFilterForProject('target-project', 'unknownFilter')
    expect(unwatch).not.toThrow()
  })

  it('preserves the user\'s locks when a filter is unregistered because the current project doesn\'t support it (icij/datashare#2332)', () => {
    // unregisterFilterForProject only hides the filter for the current
    // project selection - the user's personal, cross-project locks must
    // survive it, since registerFilter (called back when the project comes
    // around again) never restores them.
    core.registerFilter({
      type: 'FilterEntity',
      options: { order: 65, name: 'namedEntityEmail', key: 'byMentions', category: 'EMAIL' }
    })
    const lockedFiltersStore = useLockedFiltersStore()
    lockedFiltersStore.lock({ name: 'namedEntityEmail', value: 'foo@bar.com', label: 'foo@bar.com' })

    // toggleForProject fires withFn (unregister) when the current project
    // matches the given one - that's the "specialized-for-this-project" case.
    searchStore.setIndex('target-project')
    core.unregisterFilterForProject('target-project', 'namedEntityEmail')

    expect(searchStore.getFilter({ name: 'namedEntityEmail' })).toBeUndefined()
    expect(lockedFiltersStore.isLocked({ name: 'namedEntityEmail', value: 'foo@bar.com' })).toBe(true)
  })

  it('preserves the user\'s locks when a filter is registered only for another project (icij/datashare#2332)', () => {
    // Same case as above, reached through registerFilterForProject's own
    // withoutFn instead: the current project doesn't match the one the
    // filter is scoped to, so it's hidden here too, not permanently removed.
    core.registerFilter({
      type: 'FilterEntity',
      options: { order: 65, name: 'namedEntityEmail', key: 'byMentions', category: 'EMAIL' }
    })
    const lockedFiltersStore = useLockedFiltersStore()
    lockedFiltersStore.lock({ name: 'namedEntityEmail', value: 'foo@bar.com', label: 'foo@bar.com' })

    // toggleForProject fires withoutFn (unregister) when the current project
    // doesn't match the given one.
    searchStore.setIndex('another-project')
    core.registerFilterForProject('target-project', {
      type: 'FilterEntity',
      options: { name: 'namedEntityEmail', key: 'byMentions', category: 'EMAIL' }
    })

    expect(searchStore.getFilter({ name: 'namedEntityEmail' })).toBeUndefined()
    expect(lockedFiltersStore.isLocked({ name: 'namedEntityEmail', value: 'foo@bar.com' })).toBe(true)
  })

  it('forwards a registration without scope to the search store unchanged', () => {
    const addFilter = vi.spyOn(searchStore, 'addFilter')
    const filter = { type: 'FilterText', options: { name: 'country', key: 'country' }, position: 2 }
    core.registerFilter(filter)
    expect(addFilter).toHaveBeenCalledWith(filter)
  })

  it('throws on an unknown scope rather than falling back to the document filters', () => {
    const filter = { type: 'FilterText', options: { name: 'country', key: 'country' } }
    expect(() => core.registerFilter({ ...filter, scope: 'entity' })).toThrow(UnknownFilterScopeError)
    expect(() => core.registerFilter({ ...filter, scope: 'entity' })).toThrow('entity')
    expect(() => core.unregisterFilter('country', { scope: 'entity' })).toThrow('entity')
    expect(() => core.registerFilterForProject('flowera', { ...filter, scope: 'entity' })).toThrow('entity')
    expect(searchStore.getFilter({ name: 'country' })).toBeUndefined()
  })

  describe('with the entities scope', () => {
    const country = { type: 'EntityFilterText', options: { name: 'country', key: 'properties.ftm_country' } }
    const entityFilterNames = () => useEntityStore().filters.map(filter => filter.options.name)

    it('registers an entity filter, not a document filter', () => {
      core.registerFilter({ ...country, scope: 'entities' })
      expect(entityFilterNames()).toContain('country')
      expect(searchStore.getFilter({ name: 'country' })).toBeUndefined()
    })

    it('unregisters an entity filter', () => {
      core.registerFilter({ ...country, scope: 'entities' })
      expect(entityFilterNames()).toContain('country')
      core.unregisterFilter('country', { scope: 'entities' })
      expect(entityFilterNames()).not.toContain('country')
    })

    it('registers an entity filter while its project is among the searched projects', async () => {
      const entityStore = useEntityStore()
      entityStore.projects = ['banana-papers']
      core.registerFilterForProject('flowera', { ...country, scope: 'entities' })
      expect(entityFilterNames()).not.toContain('country')
      entityStore.projects = ['banana-papers', 'flowera']
      await nextTick()
      expect(entityFilterNames()).toContain('country')
      entityStore.projects = []
      await nextTick()
      expect(entityFilterNames()).not.toContain('country')
    })

    it('unregisters an entity filter while its project is searched, then restores it in place', async () => {
      const entityStore = useEntityStore()
      entityStore.projects = ['flowera']
      core.unregisterFilterForProject('flowera', 'entityType', { scope: 'entities' })
      expect(entityFilterNames()).not.toContain('entityType')
      entityStore.projects = ['banana-papers']
      await nextTick()
      const firstNames = entityFilterNames().slice(0, 2)
      expect(firstNames).toEqual(['project', 'entityType'])
    })

    it('keeps the contextualized facet of an entity filter hidden for a project', async () => {
      const entityStore = useEntityStore()
      entityStore.projects = ['banana-papers']
      core.registerFilterForProject('banana-papers', { ...country, scope: 'entities' })
      entityStore.contextualizeFilters = ['country']
      entityStore.projects = ['flowera']
      await nextTick()
      expect(entityStore.contextualizeFilters).toEqual(['country'])
    })
  })
})
