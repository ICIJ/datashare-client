import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import { IndexedDocument, letData } from '~tests/unit/es_utils'
import esConnectionHelper from '~tests/unit/specs/utils/esConnectionHelper'
import CoreSetup from '~tests/unit/CoreSetup'
import DisplayUser from '@/components/Display/DisplayUser'
import FilterType from '@/components/Filter/FilterType/FilterType'
import FilterTypeRecommendedBy from '@/components/Filter/FilterType/FilterTypeRecommendedBy'
import FiltersPanelSectionFilterEntry from '@/components/FiltersPanel/FiltersPanelSectionFilterEntry'
import { useLockedFiltersStore, useSearchStore, useRecommendedStore } from '@/store/modules'
import { apiInstance as api } from '@/api/apiInstance'

vi.mock('@/api/apiInstance', async (importOriginal) => {
  const { apiInstance } = await importOriginal()

  return {
    apiInstance: {
      ...apiInstance,
      getDocumentsRecommendedBy: vi.fn(),
      getUser: vi.fn().mockResolvedValue({ uid: 'local' }),
      getRecommendationsByProject: vi.fn().mockResolvedValue({
        totalCount: 42,
        aggregates: [
          {
            item: { id: 'paul' },
            count: 2
          },
          {
            item: { id: 'local' },
            count: 1
          },
          {
            item: { id: 'anita' },
            count: 3
          }
        ]
      })
    }
  }
})

describe('FilterTypeRecommendedBy.vue', () => {
  const { index, es } = esConnectionHelper.build()
  let core, wrapper, recommendedStore, searchStore

  enableAutoUnmount(afterEach)

  beforeAll(async () => {
    await letData(es).have(new IndexedDocument('01', index)).commit()
    await letData(es).have(new IndexedDocument('02', index)).commit()
    await letData(es).have(new IndexedDocument('03', index)).commit()
  })

  beforeEach(async () => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    core = CoreSetup.init().useAll().useRouterWithoutGuards()
    recommendedStore = useRecommendedStore()
    searchStore = useSearchStore()
    searchStore.setIndex(index)

    window.datashare = core

    const filter = searchStore.getFilter({ name: 'recommendedBy' })
    const props = { filter, collapse: false }
    wrapper = await mount(FilterTypeRecommendedBy, { global: { plugins: core.plugins }, props })
    await wrapper.findComponent(FilterType).vm.aggregate()
  })

  afterAll(() => {
    vi.resetAllMocks()
  })

  it('should build a recommendedBy filter', () => {
    expect(wrapper.findComponent(FilterType).exists()).toBeTruthy()
  })

  it('should not load the recommendations while the filter is collapsed', async () => {
    vi.clearAllMocks()
    const props = { filter: searchStore.getFilter({ name: 'recommendedBy' }) }
    await mount(FilterTypeRecommendedBy, { global: { plugins: core.plugins }, props })
    await flushPromises()
    expect(api.getRecommendationsByProject).not.toHaveBeenCalled()
  })

  it('should load users who recommended documents in this project', () => {
    expect(api.getRecommendationsByProject).toBeCalledWith(index)
    expect(recommendedStore.byUsers).toEqual([
      { user: 'paul', count: 2 },
      { user: 'local', count: 1 },
      { user: 'anita', count: 3 }
    ])
  })

  it('should sort options to have the current user first', async () => {
    await wrapper.vm.fetch()
    expect(wrapper.findAllComponents(DisplayUser).at(0).text()).toBe('local (you)')
  })

  it('should sort options by decreasing order', async () => {
    await wrapper.vm.fetch()
    expect(wrapper.findAllComponents(DisplayUser).at(0).text()).toBe('local (you)')
    expect(wrapper.findAllComponents(DisplayUser).at(1).text()).toBe('anita')
    expect(wrapper.findAllComponents(DisplayUser).at(2).text()).toBe('paul')
  })

  it('should select no users', async () => {
    searchStore.addFilterValue({ name: 'recommendedBy', value: [] })
    await wrapper.vm.fetch()
    expect(api.getDocumentsRecommendedBy).toBeCalledTimes(0)
    expect(recommendedStore.documents).toEqual([])
  })

  describe('locked filters', () => {
    let lockedFiltersStore

    beforeEach(async () => {
      lockedFiltersStore = useLockedFiltersStore()
      // searchStore/lockedFiltersStore are the app's singleton stores (the outer
      // setActivePinia(createPinia()) above is immediately overridden back to
      // that singleton by CoreSetup.useAll()), so they carry values over from
      // one test in this file to the next — reset explicitly.
      searchStore.setFilterValue({ name: 'recommendedBy', value: [] })
      // Seed the store directly rather than through fetch(): recommendations
      // come from the mocked ES-backed API, which this describe block doesn't
      // need to exercise, just a stable, non-"All" entry to lock.
      recommendedStore.byUsers = [{ user: 'jane', count: 1 }]
      await wrapper.vm.$nextTick()
    })

    function findEntry() {
      // Index 0 is FilterTypeAll's own "All" pseudo-row — the first real
      // user entry is index 1.
      return wrapper.findAllComponents(FiltersPanelSectionFilterEntry).at(1)
    }

    it('reports a ticked user as unlocked by default', () => {
      expect(findEntry().props('locked')).toBe(false)
    })

    it('locks a user when the entry emits update:locked with true', async () => {
      await findEntry().vm.$emit('update:locked', true)

      expect(lockedFiltersStore.isLocked({ name: 'recommendedBy', value: 'jane' })).toBe(true)
      expect(findEntry().props('locked')).toBe(true)
    })

    it('also selects an unticked user when the entry emits update:locked with true — one click both applies and locks it', async () => {
      expect(searchStore.values.recommendedBy ?? []).not.toContain('jane')

      await findEntry().vm.$emit('update:locked', true)

      expect(searchStore.values.recommendedBy).toContain('jane')
      expect(lockedFiltersStore.isLocked({ name: 'recommendedBy', value: 'jane' })).toBe(true)
    })

    it('unlocks a user when the entry emits update:locked with false', async () => {
      searchStore.addFilterValue({ name: 'recommendedBy', value: 'jane' })
      lockedFiltersStore.lock({ name: 'recommendedBy', value: 'jane', label: 'jane' })

      await findEntry().vm.$emit('update:locked', false)

      expect(lockedFiltersStore.isLocked({ name: 'recommendedBy', value: 'jane' })).toBe(false)
    })

    it('removes the lock when the user is unticked', async () => {
      searchStore.addFilterValue({ name: 'recommendedBy', value: 'jane' })
      lockedFiltersStore.lock({ name: 'recommendedBy', value: 'jane', label: 'jane' })

      wrapper.vm.selected = []
      await wrapper.vm.$nextTick()

      expect(lockedFiltersStore.isLocked({ name: 'recommendedBy', value: 'jane' })).toBe(false)
    })

    it('hides the lock button on every entry when hideLock is set', async () => {
      await wrapper.setProps({ hideLock: true })

      expect(findEntry().props('lockable')).toBe(false)
    })

    it('does not unlock a deselected user\'s real lock when hideLock is set', async () => {
      searchStore.addFilterValue({ name: 'recommendedBy', value: 'jane' })
      lockedFiltersStore.lock({ name: 'recommendedBy', value: 'jane', label: 'jane' })
      await wrapper.setProps({ hideLock: true })

      wrapper.vm.selected = []
      await wrapper.vm.$nextTick()

      expect(lockedFiltersStore.isLocked({ name: 'recommendedBy', value: 'jane' })).toBe(true)
    })
  })
})
