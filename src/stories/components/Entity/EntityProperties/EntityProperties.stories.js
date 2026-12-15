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

const greenville = {
  _id: 'ftm_addr-1',
  _index: 'banana-papers.entities',
  _source: { entityId: 'addr-1', model: 'ftm', entityType: 'Address', properties: { ftm_full: ['Greenville'] } }
}

// The shape useEntityRelations returns, as plain values.
const relations = (hits = [], extra = {}) => ({
  linkedHit: entityId => hits.find(hit => hit._source.entityId === entityId),
  edgeRows: [],
  count: null,
  isLoading: false,
  error: null,
  ...extra
})

const withAddresses = { ...entity, properties: { ...entity.properties, ftm_addressEntity: ['addr-1', 'addr-404'] } }

// The address the project holds is a link to it; the one it does not hold keeps its raw id.
export const WithLinks = {
  args: { entity: withAddresses, relations: relations([greenville]) }
}

// The relations could not be loaded: the properties still show, links keep their raw ids.
export const RelationsError = {
  args: { entity: withAddresses, relations: relations([], { error: new Error('Bad gateway') }) }
}

const acme = {
  _id: 'ftm_co-1',
  _index: 'banana-papers.entities',
  _source: { entityId: 'co-1', model: 'ftm', entityType: 'Company', properties: { ftm_name: ['Acme Holdings'] } }
}

const employment = {
  _id: 'ftm_emp-1',
  _index: 'banana-papers.entities',
  _source: {
    entityId: 'emp-1',
    model: 'ftm',
    entityType: 'Employment',
    properties: { ftm_employee: ['NK-7f3a2c91'], ftm_employer: ['co-1'], ftm_role: ['Director'], ftm_startDate: ['2019-03'] }
  }
}

// One employer through an Employment edge, its role and start date under it, and the edges the cap
// left out counted after the row.
export const WithEdges = {
  args: {
    relations: relations([acme], {
      edgeRows: [
        { key: 'ftm_emp-1/co-1', edgeType: 'Employment', property: 'employer', edge: employment, farId: 'co-1' },
        { key: 'Employment/employer/more', edgeType: 'Employment', property: 'employer', leftOut: 12 }
      ]
    })
  }
}

// The filter keeps the rows whose label, values, far end or edge details match.
export const Filtered = {
  args: { ...WithEdges.args, filter: 'director' }
}

// Nothing matches: one line in place of the rows.
export const NoMatch = {
  args: { filter: 'zzz' }
}
