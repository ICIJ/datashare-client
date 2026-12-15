import { vueRouter } from 'storybook-vue3-router'

import EntityProperties from '@/components/Entity/EntityProperties/EntityProperties'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

const routes = [
  { path: '/', name: 'home' },
  { path: '/entities/:project/:id', name: 'entity.view' }
]

const entity = {
  entityId: 'NK-7f3a2c91',
  model: 'ftm',
  entityType: 'Person',
  properties: {
    ftm_birthDate: ['1971-09-03'],
    ftm_name: ['Elena Varga'],
    ftm_alias: ['E. Varga', 'Elena V.'],
    ftm_nationality: ['hu'],
    ftm_custodian: ['Heads of Mission']
  }
}

export default {
  title: 'Components/Entity/EntityProperties/EntityProperties',
  decorators: [vueRouter(routes)],
  component: EntityProperties,
  tags: ['autodocs'],
  args: { entity, project: 'banana-papers' },
  render: args => ({
    components: { EntityProperties },
    // Nothing else in Storybook fetches the ontology. The result is written back because
    // NoOntology clears the shared store.
    setup() {
      const store = useStructuredEntityModelStore()
      store.fetchOnce().then(model => (store.model = model)).catch(() => null)
      return { args }
    },
    template: `<entity-properties v-bind="args" />`
  })
}

// The name first, then the ontology order, then a key the ontology does not know (Custodian).
export const Person = {}

// An older backend with no /api/models route: every key humanized, in the order the entity holds them.
export const NoOntology = {
  render: args => ({
    components: { EntityProperties },
    setup() {
      useStructuredEntityModelStore().model = null
      return { args }
    },
    template: `<entity-properties v-bind="args" />`
  })
}
