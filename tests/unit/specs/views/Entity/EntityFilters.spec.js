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

  it('titles the three groups of the design', async () => {
    const { wrapper } = await mountFilters()
    const titles = wrapper.findAll('.filters-panel-section-title').map(title => title.text())
    expect(titles).toEqual(['Entity info', 'Source document', 'User(s) data'])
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

  it('writes the exclude toggle of a filter to the url', async () => {
    const { core, wrapper } = await mountFilters({ 'f[entityType]': 'Person' })
    const list = wrapper.findAllComponents({ name: 'EntityFilterList' })[0]
    list.vm.$emit('update:exclude', true)
    await settle()
    expect(core.router.currentRoute.value.query['f[-entityType]']).toEqual(['Person'])
    expect(core.router.currentRoute.value.query['f[entityType]']).toBeUndefined()
  })

  it('keeps Exclude on while nothing is ticked, so the next tick is excluded', async () => {
    const { wrapper, core } = await mountFilters()
    const list = wrapper.findAllComponents({ name: 'EntityFilterList' })[0]
    list.vm.$emit('update:exclude', true)
    await flushPromises()
    expect(list.props('exclude')).toBe(true)
    const row = wrapper.findAll('.filters-panel-section-filter-entry').find(entry => entry.text().startsWith('Person'))
    await row.find('input[type="checkbox"]').setValue(true)
    await settle()
    expect(core.router.currentRoute.value.query['f[-entityType]']).toEqual(['Person'])
    expect(core.router.currentRoute.value.query['f[entityType]']).toBeUndefined()
  })

  it('keeps the contextualize flag in the store', async () => {
    const { wrapper, store } = await mountFilters()
    const list = wrapper.findAllComponents({ name: 'EntityFilterList' })[0]
    list.vm.$emit('update:contextualize', true)
    await flushPromises()
    expect(store.contextualize.entityType).toBe(true)
  })

  it('shows the filters that cannot be built yet as disabled', async () => {
    const { wrapper } = await mountFilters()
    const disabled = wrapper.findAll('[aria-disabled="true"]').map(entry => entry.text())
    expect(disabled).toContain('Entity schema')
    expect(disabled).toContain('Path')
    expect(disabled).toContain('Starred')
    expect(disabled).toHaveLength(17)
  })

  it('does nothing when a disabled filter is clicked', async () => {
    const { wrapper, core } = await mountFilters()
    const before = core.router.currentRoute.value.fullPath
    await wrapper.find('[aria-disabled="true"]').trigger('click')
    await settle()
    expect(core.router.currentRoute.value.fullPath).toBe(before)
  })
})
