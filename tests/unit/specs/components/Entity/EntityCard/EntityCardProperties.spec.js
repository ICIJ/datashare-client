import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityCardProperties from '@/components/Entity/EntityCard/EntityCardProperties'
import EntityCardPropertiesEntry from '@/components/Entity/EntityCard/EntityCardPropertiesEntry'
import EntityCardLinkEntry from '@/components/Entity/EntityCard/EntityCardLinkEntry'
import EntityCardSource from '@/components/Entity/EntityCard/EntityCardSource'
import DisplayDatetime from '@/components/Display/DisplayDatetime'
import { useEntityStore } from '@/store/modules/entity'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

const entity = {
  entityId: 'NK-7f3a',
  model: 'ftm',
  entityType: 'Person',
  documentIds: ['doc-1'],
  properties: { ftm_name: ['Jane Doe'], ftm_country: ['tm'], ftm_email: ['jane@example.org'], ftm_phone: ['1'] }
}

const mountProperties = (properties, props = {}) => {
  const core = CoreSetup.init().useAll().useRouterWithoutGuards()
  return mount(EntityCardProperties, {
    global: { plugins: core.plugins },
    props: { entity, properties, index: 'banana-papers', project: 'banana-papers', ...props }
  })
}

describe('EntityCardProperties.vue', () => {
  it('renders one generic entry per model property', () => {
    const wrapper = mountProperties(['ftm_country'])
    expect(wrapper.findAllComponents(EntityCardPropertiesEntry)).toHaveLength(1)
    expect(wrapper.text()).toContain('tm')
  })

  it('renders a row per requested property, in the requested order', () => {
    const wrapper = mountProperties(['ftm_email', 'ftm_country'])
    const rows = wrapper.findAll('.card-properties-entry')
    expect(rows).toHaveLength(2)
    expect(rows[1].text()).toContain('tm')
  })

  it('labels every row', () => {
    const rows = mountProperties(['ftm_email', 'ftm_country']).findAll('.card-properties-entry')
    rows.forEach(row => expect(row.find('.card-properties-entry__label').exists()).toBe(true))
  })

  // Undeclared props fall through as DOM attributes, so `index` would land on every row div.
  it('leaks no index into the rendered markup', () => {
    const rows = mountProperties(['ftm_country']).findAll('.card-properties-entry')
    rows.forEach(row => expect(row.attributes('index')).toBeUndefined())
  })

  it('shows how many other properties hold a value', () => {
    // email and phone: the name is the caption fallback and country is a row
    const wrapper = mountProperties(['ftm_country', 'ftm_name'])
    expect(wrapper.find('.entity-card-properties__more').text()).toBe('+ 2 properties')
  })

  it('shows no count when nothing else holds a value', () => {
    const wrapper = mountProperties(['ftm_name', 'ftm_country', 'ftm_email', 'ftm_phone'])
    expect(wrapper.find('.entity-card-properties__more').exists()).toBe(false)
  })

  it('shows the source document', () => {
    expect(mountProperties(['ftm_country']).findComponent(EntityCardSource).exists()).toBe(true)
  })

  // A table gives the source documents a column of their own.
  it('leaves the source document out when asked', () => {
    expect(mountProperties(['ftm_country'], { noSource: true }).findComponent(EntityCardSource).exists()).toBe(false)
  })

  describe('the creation date', () => {
    const dated = { ...entity, createdAt: 1594210394000 }
    const createdRow = wrapper => wrapper.find('.entity-card-properties__created-at')

    it('shows on a row of its own, above the source document', () => {
      const wrapper = mountProperties([], { entity: dated, showCreatedAt: true })
      expect(createdRow(wrapper).text()).toContain('Created')
      expect(createdRow(wrapper).text()).not.toContain('Creation date')
      expect(createdRow(wrapper).findComponent(DisplayDatetime).props('value')).toBe(1594210394000)
      expect(wrapper.html().indexOf('entity-card-properties__created-at')).toBeLessThan(wrapper.html().indexOf('entity-card-source'))
    })

    it('shows no row without a date', () => {
      expect(createdRow(mountProperties([], { showCreatedAt: true })).exists()).toBe(false)
    })

    // The table has a column for it: its properties cell must not repeat it.
    it('shows no row unless asked', () => {
      expect(createdRow(mountProperties([], { entity: dated })).exists()).toBe(false)
    })
  })

  it('renders no row for an empty property list', () => {
    const wrapper = mountProperties([])
    expect(wrapper.find('.entity-card-properties').exists()).toBe(true)
    expect(wrapper.findAll('.card-properties-entry')).toHaveLength(0)
  })

  describe('links', () => {
    const ONTOLOGY = {
      types: {
        Person: { name: 'Person', ancestors: ['Person'], properties: { addressEntity: { label: 'Address', range: 'Address', stub: false }, nationality: { label: 'Nationality', range: null } } },
        Address: { name: 'Address', ancestors: ['Address'], caption: ['city'], properties: {} }
      }
    }

    const linking = { ...entity, properties: { ...entity.properties, ftm_nationality: ['lu'], ftm_addressEntity: ['addr-1', 'addr-2'] } }

    const address = (entityId, city) => ({
      _id: `ftm_${entityId}`,
      _index: 'banana-papers.entities',
      _source: { entityId, model: 'ftm', entityType: 'Address', properties: { ftm_city: [city] } }
    })

    const mountLinking = (linkedHits) => {
      const core = CoreSetup.init().useAll().useRouterWithoutGuards()
      useStructuredEntityModelStore().model = ONTOLOGY
      useEntityStore().linkedHits = linkedHits
      return mount(EntityCardProperties, {
        global: { plugins: core.plugins },
        props: { entity: linking, properties: ['ftm_nationality'], index: 'banana-papers', project: 'banana-papers' }
      })
    }

    // country, email, phone and the address: the name is the caption and nationality is a row
    it('adds a row for a link once its entity is resolved', () => {
      const wrapper = mountLinking([address('addr-1', 'Springfield')])
      expect(wrapper.findAllComponents(EntityCardLinkEntry)).toHaveLength(1)
      expect(wrapper.find('.entity-card-properties__more').text()).toBe('+ 3 properties')
    })

    it('shows only the resolved entities of a link', () => {
      const wrapper = mountLinking([address('addr-2', 'Shelbyville')])
      expect(wrapper.find('.entity-card-link-entry__values').text()).toBe('Shelbyville')
    })

    it('keeps an unresolved link in the count', () => {
      const wrapper = mountLinking([])
      expect(wrapper.findAllComponents(EntityCardLinkEntry)).toHaveLength(0)
      expect(wrapper.find('.entity-card-properties__more').text()).toBe('+ 4 properties')
    })

    it('lists the link rows after the featured rows', () => {
      const rows = mountLinking([address('addr-1', 'Springfield')]).findAll('.card-properties-entry')
      expect(rows[0].text()).toContain('lu')
      expect(rows[1].text()).toContain('Springfield')
    })
  })

  describe('reverse links', () => {
    const ONTOLOGY = {
      types: {
        Person: { name: 'Person', ancestors: ['Person'], properties: { addressEntity: { label: 'Address', range: 'Address', stub: false } } },
        Address: { name: 'Address', ancestors: ['Address'], caption: ['city'], properties: {} },
        Company: { name: 'Company', ancestors: ['Company'], caption: ['name'], properties: {} },
        Employment: {
          name: 'Employment',
          ancestors: ['Employment'],
          edge: { source: 'employee', target: 'employer' },
          properties: { employee: { label: 'Employee', range: 'Person' }, employer: { label: 'Employer', range: 'Company' } }
        },
        Ownership: {
          name: 'Ownership',
          ancestors: ['Ownership'],
          edge: { source: 'owner', target: 'asset' },
          properties: { owner: { label: 'Owner', range: 'Person' }, asset: { label: 'Asset', range: 'Company' } }
        },
        Directorship: {
          name: 'Directorship',
          ancestors: ['Directorship'],
          edge: { source: 'director', target: 'organization' },
          properties: { director: { label: 'Director', range: 'Person' }, organization: { label: 'Organization', range: 'Company' } }
        },
        Membership: {
          name: 'Membership',
          ancestors: ['Membership'],
          edge: { source: 'member', target: 'organization' },
          properties: { member: { label: 'Member', range: 'Person' }, organization: { label: 'Organization', range: 'Company' } }
        }
      }
    }

    const jane = { ...entity, entityId: 'NK-1', properties: { ...entity.properties, ftm_addressEntity: ['addr-1'] } }

    const entityHit = (entityId, entityType, properties) => ({
      _id: `ftm_${entityId}`,
      _index: 'banana-papers.entities',
      _source: { entityId, model: 'ftm', entityType, properties }
    })

    const employment = (id, employer) => entityHit(id, 'Employment', { ftm_employee: ['NK-1'], ftm_employer: [employer] })
    const address = entityHit('addr-1', 'Address', { ftm_city: ['Springfield'] })
    const acme = entityHit('co-1', 'Company', { ftm_name: ['Acme Holdings'] })
    const blueRiver = entityHit('co-2', 'Company', { ftm_name: ['Blue River Trading'] })

    const mountJane = ({ edgeHits = [employment('job-1', 'co-1'), employment('job-2', 'co-2')], linkedHits = [address, acme, blueRiver], edgeTotals = {}, ontology = ONTOLOGY } = {}) => {
      const core = CoreSetup.init().useAll().useRouterWithoutGuards()
      useStructuredEntityModelStore().model = ontology
      const store = useEntityStore()
      store.edgeHits = edgeHits
      store.edgeTotals = edgeTotals
      store.linkedHits = linkedHits
      return mount(EntityCardProperties, {
        global: { plugins: core.plugins },
        props: { entity: jane, properties: [], index: 'banana-papers', project: 'banana-papers' }
      })
    }

    it('adds a row for the entities linked through an edge', () => {
      const rows = mountJane().findAllComponents(EntityCardLinkEntry)
      const employer = rows.find(row => row.find('.card-properties-entry__label').text() === 'Employer (Employment)')
      expect(employer.find('.entity-card-link-entry__values').text()).toBe('Acme Holdings, Blue River Trading')
    })

    // The panel names this relation the same way, so a reader sees one name for one relation.
    it('names a reverse row after the stub property the entity holds for it', () => {
      const { Person } = ONTOLOGY.types
      const employers = { label: 'Employers', range: 'Employment', stub: true }
      const ontology = { ...ONTOLOGY, types: { ...ONTOLOGY.types, Person: { ...Person, properties: { ...Person.properties, employers } } } }
      const labels = mountJane({ ontology }).findAll('.card-properties-entry__label').map(label => label.text())
      expect(labels).toEqual(['Address', 'Employers'])
    })

    it('passes the count of links the cap left out to the reverse row', () => {
      const edgeTotals = { 'banana-papers.entities/ftm_employee/NK-1/Employment': 12 }
      const rows = mountJane({ edgeTotals }).findAllComponents(EntityCardLinkEntry)
      const employer = rows.find(row => row.find('.card-properties-entry__label').text() === 'Employer (Employment)')
      expect(employer.props('leftOut')).toBe(10)
    })

    it('lists the reverse rows after the direct link rows', () => {
      const labels = mountJane().findAll('.card-properties-entry__label').map(label => label.text())
      expect(labels).toEqual(['Address', 'Employer (Employment)'])
    })

    // By label, as the reader sees them: 'Ownership.asset' sorts after 'Employment.employer' by key.
    it('sorts the reverse rows by label', () => {
      const ownership = entityHit('own-1', 'Ownership', { ftm_owner: ['NK-1'], ftm_asset: ['co-2'] })
      const labels = mountJane({ edgeHits: [employment('job-1', 'co-1'), ownership] }).findAll('.card-properties-entry__label').map(label => label.text())
      expect(labels).toEqual(['Address', 'Asset (Ownership)', 'Employer (Employment)'])
    })

    // Two edges can share the far property label (a director and a member of the same organization).
    it('tells apart two rows whose far ends share a label', () => {
      const directorship = entityHit('dir-1', 'Directorship', { ftm_director: ['NK-1'], ftm_organization: ['co-1'] })
      const membership = entityHit('mem-1', 'Membership', { ftm_member: ['NK-1'], ftm_organization: ['co-2'] })
      const labels = mountJane({ edgeHits: [directorship, membership] }).findAll('.card-properties-entry__label').map(label => label.text())
      expect(labels).toEqual(['Address', 'Organization (Directorship)', 'Organization (Membership)'])
    })

    it('leaves the property count alone', () => {
      const withEdges = mountJane().find('.entity-card-properties__more').text()
      const withoutEdges = mountJane({ edgeHits: [] }).find('.entity-card-properties__more').text()
      expect(withEdges).toBe(withoutEdges)
    })

    it('drops a far end that is not resolved', () => {
      const oneResolved = mountJane({ linkedHits: [address, acme] })
      expect(oneResolved.findAll('.entity-card-link-entry__values').at(1).text()).toBe('Acme Holdings')
      const noneResolved = mountJane({ linkedHits: [address] })
      expect(noneResolved.findAllComponents(EntityCardLinkEntry)).toHaveLength(1)
    })
  })
})
