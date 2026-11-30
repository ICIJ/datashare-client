import { vueRouter } from 'storybook-vue3-router'

import EntityEntriesList from '@/components/Entity/EntityEntries/EntityEntriesList'

const routes = [
  { path: '/', name: 'document' },
  { path: '/ds', name: 'document-standalone' },
  { path: '/project/:name', name: 'project.view' },
  {
    path: '/entities',
    name: 'entity.list',
    children: [{ path: ':project/:id', name: 'entity.view', component: { template: '<div />' } }]
  }
]

const NAMES = ['Jane Doe', 'Northwind Holdings Ltd', 'John Roe', 'Acme Trading SA', 'Mary Major']

const entries = NAMES.map((name, index) => {
  const id = `ftm_NK-${index + 1}`
  const project = index % 2 ? 'flowera' : 'banana-papers'
  return {
    hit: {
      _id: id,
      _index: `${project}.entities`,
      _source: {
        entityId: `NK-${index + 1}`,
        model: 'ftm',
        entityType: 'Person',
        documentIds: [`doc-${index + 1}`],
        properties: { ftm_name: [name] }
      }
    },
    project,
    to: { name: 'entity.view', params: { project, id } }
  }
})

export default {
  title: 'Components/Entity/EntityEntries/EntityEntriesList',
  decorators: [vueRouter(routes)],
  component: EntityEntriesList,
  tags: ['autodocs'],
  args: {
    entries,
    total: entries.length,
    perPage: 25,
    page: 1,
    loading: false
  },
  render: args => ({
    components: { EntityEntriesList },
    setup: () => ({ args }),
    template: `
      <entity-entries-list v-bind="args">
        <div class="p-3 text-secondary">The opened entity</div>
      </entity-entries-list>
    `
  })
}

export const Default = {}

export const Loading = {
  args: { loading: true }
}

export const Empty = {
  args: { entries: [], total: 0 }
}
