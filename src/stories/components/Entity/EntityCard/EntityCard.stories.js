import { vueRouter } from 'storybook-vue3-router'

import EntityCard from '@/components/Entity/EntityCard/EntityCard'
import { useEntityStore } from '@/store/modules/entity'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

const routes = [
  { path: '/', name: 'document' },
  { path: '/ds', name: 'document-standalone' },
  { path: '/project/:name', name: 'project.view' },
  { path: '/entities/:project/:id', name: 'entity.view' }
]

// The shape EntitiesIndexRebuilder writes into the "<project>.entities" index: namespaced,
// always-array property values, the entity's own fields at the root.
const entity = {
  entityId: 'NK-7f3a2c91',
  model: 'ftm',
  entityType: 'Person',
  modelVersions: ['3.5.9'],
  documentIds: ['e1f2a3b4c5d6', 'a9b8c7d6e5f4'],
  createdAt: 1594210394000,
  properties: {
    ftm_name: ['Mr Yazmurad N Seryaev', 'Y. Seryaev'],
    ftm_country: ['Turkmenistan'],
    ftm_birthDate: ['1954-03-12'],
    ftm_position: ['Head of Mission'],
    ftm_sourceUrl: ['https://example.org/heads-of-mission.csv']
  }
}

// Model property rows only: the caption, the schema, the source document, the model and the
// project have their own places on the card.
const properties = ['ftm_country', 'ftm_birthDate', 'ftm_position']

export default {
  title: 'Components/Entity/EntityCard/EntityCard',
  decorators: [vueRouter(routes)],
  component: EntityCard,
  tags: ['autodocs'],
  argTypes: {
    properties: {
      control: 'check',
      options: properties
    }
  },
  args: {
    entity,
    project: 'banana-papers',
    index: 'banana-papers',
    properties,
    active: false,
    selected: false,
    selectMode: false
  },
  render: args => ({
    components: { EntityCard },
    // Nothing else in Storybook fetches the ontology, and without it every card lists no rows and
    // shows the fallback badge, which would make the per-schema stories below show nothing.
    // The cached result is written back because WithoutOntology clears the shared store, and a
    // story opened after it would otherwise keep the empty model.
    setup() {
      const store = useStructuredEntityModelStore()
      // fetch swallows its own error and resolves null, so there is nothing to catch here.
      store.fetchOnce().then(model => (store.model = model)).catch(() => null)
      return { args }
    },
    template: `<entity-card v-bind="args" />`
  })
}

export const Default = {}

export const Active = { args: { active: true } }

// The list setting is on by default in the app: the date has a row of its own above the source.
export const CreationDate = { args: { showCreatedAt: true } }

// The Person counterpart of CompanyEntity: same absent `properties`, different rows.
export const PersonSchema = {
  args: {
    properties: undefined,
    entity: {
      ...entity,
      properties: {
        ftm_name: ['Mr Yazmurad N Seryaev'],
        ftm_nationality: ['Turkmenistan'],
        ftm_birthDate: ['1954-03-12']
      }
    }
  }
}

// The heterogeneous case: a second entity in the same dataset carrying none of the properties the
// first one has. A featured property with no value is not a row, so the card keeps its title,
// footer and badges only.
export const SparseEntity = {
  args: {
    entity: {
      entityId: 'NK-00ff11',
      model: 'ftm',
      entityType: 'Company',
      modelVersions: ['3.5.9'],
      documentIds: ['e1f2a3b4c5d6'],
      properties: {}
    }
  }
}

// No `properties` argument: the card asks the ontology for Company's featured list, which differs
// from Person's. Compare with PersonSchema below, which renders Nationality and Birth date.
export const CompanyEntity = {
  args: {
    properties: undefined,
    entity: {
      entityId: 'NK-00ff11',
      model: 'ftm',
      entityType: 'Company',
      modelVersions: ['4.10.2'],
      documentIds: ['e1f2a3b4c5d6'],
      properties: {
        ftm_name: ['Luxembourg Holdings S.a r.l.'],
        ftm_jurisdiction: ['Luxembourg'],
        ftm_registrationNumber: ['B 123456'],
        ftm_incorporationDate: ['2004-11-18']
      }
    }
  }
}

// A common entity, a country or a large company, is cited by many documents. The footer shows the
// first one and counts the rest rather than growing the card without bound.
export const ManySourceDocuments = {
  args: {
    entity: {
      ...entity,
      documentIds: Array.from({ length: 12 }, (_, i) => `e1f2a3b4c5d${String(i).padStart(2, '0')}`)
    }
  }
}

// No source document, which the index does not forbid even though statements always carry one.
export const NoSourceDocument = {
  args: {
    entity: { ...entity, documentIds: [] }
  }
}

// An older backend with no /api/models route: no featured rows, the raw schema name in a
// fallback badge, and the title, the count and the footer still in place.
export const WithoutOntology = {
  args: { properties: undefined },
  render: args => ({
    components: { EntityCard },
    setup() {
      useStructuredEntityModelStore().model = null
      return { args }
    },
    template: `<entity-card v-bind="args" />`
  })
}

// A Person whose address is another entity: once the page lookup resolves it, the card shows an
// Address row linking to it instead of counting it in "+ N properties".
export const WithLink = {
  args: {
    properties: undefined,
    entity: {
      ...entity,
      properties: {
        ftm_name: ['Jane Doe'],
        ftm_nationality: ['Luxembourg'],
        ftm_addressEntity: ['addr-7f3a']
      }
    }
  },
  render: args => ({
    components: { EntityCard },
    setup() {
      const store = useStructuredEntityModelStore()
      store.fetchOnce().then(model => (store.model = model)).catch(() => null)
      useEntityStore().linkedHits = [{
        _id: 'ftm_addr-7f3a',
        _index: 'banana-papers.entities',
        _source: { entityId: 'addr-7f3a', model: 'ftm', entityType: 'Address', properties: { ftm_city: ['Springfield'] } }
      }]
      return { args }
    },
    template: `<entity-card v-bind="args" />`
  })
}

// Jane Doe is the employee of an Employment edge stored apart from her: the card names the far end
// of the edge, "Employer", and links to Acme Holdings.
export const WithReverseLink = {
  args: {
    properties: undefined,
    entity: {
      ...entity,
      entityId: 'NK-7f3a2c91',
      properties: { ftm_name: ['Jane Doe'], ftm_nationality: ['Luxembourg'] }
    }
  },
  render: args => ({
    components: { EntityCard },
    setup() {
      const store = useStructuredEntityModelStore()
      store.fetchOnce().then(model => (store.model = model)).catch(() => null)
      const entityStore = useEntityStore()
      entityStore.edgeHits = [{
        _id: 'ftm_job-1',
        _index: 'banana-papers.entities',
        _source: { entityId: 'job-1', model: 'ftm', entityType: 'Employment', properties: { ftm_employee: ['NK-7f3a2c91'], ftm_employer: ['co-1'] } }
      }]
      entityStore.linkedHits = [{
        _id: 'ftm_co-1',
        _index: 'banana-papers.entities',
        _source: { entityId: 'co-1', model: 'ftm', entityType: 'Company', properties: { ftm_name: ['Acme Holdings'] } }
      }]
      return { args }
    },
    template: `<entity-card v-bind="args" />`
  })
}
