import { vueRouter } from 'storybook-vue3-router'

import IPhBuildings from '~icons/ph/buildings'

import EntityPropertiesEdge from '@/components/Entity/EntityProperties/EntityPropertiesEdge'

const routes = [
  { path: '/', name: 'home' },
  { path: '/entities/:project/:id', name: 'entity.view' }
]

export default {
  title: 'Components/Entity/EntityProperties/EntityPropertiesEdge',
  decorators: [vueRouter(routes)],
  component: EntityPropertiesEdge,
  tags: ['autodocs'],
  args: {
    label: 'Employers',
    icon: IPhBuildings,
    far: { text: 'Acme Holdings', to: { name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_co-1' } } },
    details: [
      { label: 'Role', values: [{ text: 'Director' }] },
      { label: 'Start date', values: [{ text: '2019-03' }] },
      { label: 'End date', values: [{ text: '2023-06' }] }
    ]
  }
}

// The far end as a link, and under it what the edge itself says.
export const WithDetails = {}

// An edge holding nothing but its two ends.
export const WithoutDetails = {
  args: { details: [] }
}

// The far end is not in the project: its raw id, as text.
export const UnresolvedFarEnd = {
  args: { icon: null, far: { text: 'co-404' } }
}
