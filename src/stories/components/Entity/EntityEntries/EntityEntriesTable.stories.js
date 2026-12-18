import { vueRouter } from 'storybook-vue3-router'

import EntityEntriesTable from '@/components/Entity/EntityEntries/EntityEntriesTable'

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
        entityType: index % 2 ? 'Company' : 'Person',
        documentIds: [`doc-${index + 1}`],
        properties: { ftm_name: [name] }
      }
    },
    project,
    to: { name: 'entity.view', params: { project, id } }
  }
})

export default {
  title: 'Components/Entity/EntityEntries/EntityEntriesTable',
  decorators: [vueRouter(routes)],
  component: EntityEntriesTable,
  tags: ['autodocs'],
  args: {
    entries,
    total: entries.length,
    perPage: 25,
    page: 1,
    loading: false
  },
  render: args => ({
    components: { EntityEntriesTable },
    setup: () => ({ args }),
    template: `
      <entity-entries-table v-bind="args" />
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

export const LoadError = {
  args: { entries: [], total: 0, error: 'Bad gateway' }
}
