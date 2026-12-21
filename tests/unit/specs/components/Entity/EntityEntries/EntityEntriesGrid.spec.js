import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityCard from '@/components/Entity/EntityCard/EntityCard'
import EntityCardPlaceholder from '@/components/Entity/EntityCard/EntityCardPlaceholder'
import EntityEntriesGrid from '@/components/Entity/EntityEntries/EntityEntriesGrid'
import RowPaginationEntities from '@/components/RowPagination/RowPaginationEntities'

const Empty = defineComponent({ render: () => h('div') })

const routes = [
  {
    name: 'entity.list',
    path: '/entities',
    component: Empty,
    children: [{ name: 'entity.view', path: ':project/:id', component: Empty }]
  }
]

const entry = (id, project) => ({
  hit: {
    _id: id,
    _index: `${project}.entities`,
    _source: { entityId: id, model: 'ftm', entityType: 'Person', properties: { ftm_name: [id] } }
  },
  project,
  to: { name: 'entity.view', params: { project, id } }
})

const ENTRIES = [entry('ftm_NK-1', 'banana-papers'), entry('ftm_NK-2', 'flowera')]

describe('EntityEntriesGrid.vue', () => {
  const mountGrid = async (props = {}) => {
    const core = CoreSetup.init().createPinia().useAll()
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push({ name: 'entity.list' })
    return mount(EntityEntriesGrid, {
      global: { plugins: [...core.plugins, router] },
      props: { entries: ENTRIES, total: 2, perPage: 25, ...props }
    })
  }

  it('renders one card per entry, linked to its route', async () => {
    const cards = (await mountGrid()).findAllComponents(EntityCard)
    expect(cards).toHaveLength(2)
    expect(cards[1].props('entity')).toEqual(ENTRIES[1].hit._source)
    expect(cards[1].props('project')).toBe('flowera')
    expect(cards[1].props('to')).toEqual(ENTRIES[1].to)
  })

  it('passes showCreatedAt to its cards', async () => {
    const cards = (await mountGrid({ showCreatedAt: true })).findAllComponents(EntityCard)
    expect(cards.map(card => card.props('showCreatedAt'))).toEqual([true, true])
  })

  it('lays the cards out in a grid', async () => {
    const wrapper = await mountGrid()
    expect(wrapper.find('.entity-entries-grid__list').findAllComponents(EntityCard)).toHaveLength(2)
  })

  it('frames each card, like the documents grid', async () => {
    const cards = (await mountGrid()).findAllComponents(EntityCard)
    expect(cards.every(card => card.classes('border'))).toBe(true)
  })

  it('shows placeholders while loading', async () => {
    const wrapper = await mountGrid({ loading: true })
    expect(wrapper.findComponent(EntityCardPlaceholder).exists()).toBe(true)
    expect(wrapper.findComponent(EntityCard).exists()).toBe(false)
  })

  it('shows the empty label with no entry', async () => {
    expect((await mountGrid({ entries: [], total: 0 })).text()).toContain('No entity matches your search')
  })

  it('shows the error label and message', async () => {
    const wrapper = await mountGrid({ entries: [], total: 0, error: 'Bad gateway' })
    const alert = wrapper.find('[role=alert]')
    expect(alert.text()).toContain('We could not load the entities')
    expect(alert.text()).toContain('Bad gateway')
    expect(wrapper.text()).not.toContain('No entity matches your search')
  })

  it('paginates with the page model', async () => {
    const wrapper = await mountGrid({ total: 60 })
    const pagination = wrapper.findComponent(RowPaginationEntities)
    expect(pagination.text()).toContain('of 60 entities')
    await pagination.vm.$emit('update:modelValue', 2)
    expect(wrapper.emitted('update:page')).toEqual([[2]])
  })
})
