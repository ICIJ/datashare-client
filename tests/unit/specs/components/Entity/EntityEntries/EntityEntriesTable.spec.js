import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityCardProperties from '@/components/Entity/EntityCard/EntityCardProperties'
import EntityEntriesTable from '@/components/Entity/EntityEntries/EntityEntriesTable'
import EntityTypeBadge from '@/components/Entity/EntityTypeBadge/EntityTypeBadge'
import ProjectButton from '@/components/Project/ProjectButton'
import PageTableTh from '@/components/PageTable/PageTableTh'
import PageTableTrPlaceholder from '@/components/PageTable/PageTableTrPlaceholder'
import { featuredProperties } from '@/composables/useEntityProperties'
import RowPaginationEntities from '@/components/RowPagination/RowPaginationEntities'
import DisplayDatetime from '@/components/Display/DisplayDatetime'
import { EMPTY_VALUE } from '@/enums/placeholders'

const Empty = defineComponent({ render: () => h('div') })

const routes = [
  {
    name: 'entity.list',
    path: '/entities',
    component: Empty,
    children: [{ name: 'entity.view', path: ':project/:id', component: Empty }]
  }
]

const entry = (id, project, source = {}) => ({
  hit: {
    _id: id,
    _index: `${project}.entities`,
    _source: { entityId: id, model: 'ftm', entityType: 'Person', properties: { ftm_name: [`Name ${id}`] }, ...source }
  },
  project,
  to: { name: 'entity.view', params: { project, id } }
})

const ENTRIES = [entry('ftm_NK-1', 'banana-papers', { documentIds: ['doc-a', 'doc-b', 'doc-a'] }), entry('ftm_NK-2', 'flowera')]

describe('EntityEntriesTable.vue', () => {
  const mountTable = async (props = {}) => {
    const core = CoreSetup.init().createPinia().useAll()
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push({ name: 'entity.list' })
    return mount(EntityEntriesTable, {
      global: { plugins: [...core.plugins, router] },
      props: { entries: ENTRIES, total: 2, perPage: 25, ...props }
    })
  }

  const rows = wrapper => wrapper.findAll('tbody tr')
  // PageTableTr opens every row with a hidden selection cell.
  const cells = row => row.findAll('td:not(.page-table-tr__select)')

  it('heads the columns name, type, project, source documents and properties', async () => {
    const labels = (await mountTable()).findAllComponents(PageTableTh).map(th => th.props('label'))
    expect(labels).toEqual(['Name', 'Type', 'Project', 'Source documents', 'Properties'])
  })

  describe('the creation date', () => {
    const dated = [entry('ftm_NK-1', 'banana-papers', { createdAt: 1594210394000 }), entry('ftm_NK-2', 'flowera')]
    const labels = wrapper => wrapper.findAllComponents(PageTableTh).map(th => th.props('label'))

    it('has a Created column after the source documents', async () => {
      const wrapper = await mountTable({ entries: dated, showCreatedAt: true })
      expect(labels(wrapper)).toEqual(['Name', 'Type', 'Project', 'Source documents', 'Created', 'Properties'])
      expect(cells(rows(wrapper)[0])[4].findComponent(DisplayDatetime).props('value')).toBe(1594210394000)
    })

    it('shows a dash without a date', async () => {
      const wrapper = await mountTable({ entries: dated, showCreatedAt: true })
      expect(cells(rows(wrapper)[1])[4].text()).toBe(EMPTY_VALUE)
    })

    it('has no Created column unless asked', async () => {
      expect(labels(await mountTable({ entries: dated }))).not.toContain('Created')
    })
  })

  it('renders one row per entry', async () => {
    expect(rows(await mountTable())).toHaveLength(2)
  })

  it('links the name to the entity', async () => {
    const link = cells(rows(await mountTable())[0])[0].find('a')
    expect(link.text()).toBe('Name ftm_NK-1')
    expect(link.attributes('href')).toBe('/entities/banana-papers/ftm_NK-1')
  })

  it('shows the type of the entity', async () => {
    expect(rows(await mountTable())[0].findComponent(EntityTypeBadge).exists()).toBe(true)
  })

  it('shows the project of the entity', async () => {
    expect(cells(rows(await mountTable())[1])[2].findComponent(ProjectButton).props('project')).toBe('flowera')
  })

  it('counts the distinct source documents', async () => {
    expect(cells(rows(await mountTable())[0])[3].text()).toBe('2')
  })

  it('lists the featured properties with the card rows', async () => {
    const properties = rows(await mountTable())[0].findComponent(EntityCardProperties)
    const entity = ENTRIES[0].hit._source
    expect(properties.props()).toMatchObject({ entity, project: 'banana-papers', index: 'banana-papers', properties: featuredProperties(entity), noSource: true })
  })

  // Like a card in the grid or the list: a link followed from a row goes back to the row's entity.
  it('gives the row route to its properties, for the trail of their links', async () => {
    const properties = rows(await mountTable())[0].findComponent(EntityCardProperties)
    expect(properties.props('to')).toEqual(ENTRIES[0].to)
  })

  // Lifting the whole cell above the row link would leave a dead zone: its own links already sit
  // above it.
  it('keeps the properties cell clickable as part of the row', async () => {
    const properties = rows(await mountTable())[0].findComponent(EntityCardProperties)
    expect(properties.classes()).not.toContain('above-stretched-link')
  })

  it('renders a row for an entity with no property and no source document', async () => {
    const bare = { ...entry('ftm_NK-3', 'flowera'), hit: { _id: 'ftm_NK-3', _index: 'flowera.entities', _source: { entityId: 'NK-3', model: 'ftm', entityType: 'Person' } } }
    const row = cells(rows(await mountTable({ entries: [bare], total: 1 }))[0])
    expect(row).toHaveLength(5)
    expect(row[3].text()).toBe('0')
  })

  it('shows placeholder rows while loading', async () => {
    const wrapper = await mountTable({ loading: true })
    expect(wrapper.findComponent(PageTableTrPlaceholder).exists()).toBe(true)
    expect(wrapper.findComponent(EntityCardProperties).exists()).toBe(false)
  })

  it('shows the empty label with no entry', async () => {
    expect((await mountTable({ entries: [], total: 0 })).text()).toContain('No entity matches your search')
  })

  it('shows the error label and message', async () => {
    const wrapper = await mountTable({ entries: [], total: 0, error: 'Bad gateway' })
    const alert = wrapper.find('[role=alert]')
    expect(alert.text()).toContain('We could not load the entities')
    expect(alert.text()).toContain('Bad gateway')
    expect(wrapper.text()).not.toContain('No entity matches your search')
  })

  it('paginates with the page model', async () => {
    const wrapper = await mountTable({ total: 60 })
    const pagination = wrapper.findComponent(RowPaginationEntities)
    expect(pagination.text()).toContain('of 60 entities')
    await pagination.vm.$emit('update:modelValue', 2)
    expect(wrapper.emitted('update:page')).toEqual([[2]])
  })
})
