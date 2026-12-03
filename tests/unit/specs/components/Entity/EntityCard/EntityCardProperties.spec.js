import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityCardProperties from '@/components/Entity/EntityCard/EntityCardProperties'
import EntityCardPropertiesEntry from '@/components/Entity/EntityCard/EntityCardPropertiesEntry'
import EntityCardLinkEntry from '@/components/Entity/EntityCard/EntityCardLinkEntry'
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
})
