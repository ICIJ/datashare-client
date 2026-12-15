import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityProperties from '@/components/Entity/EntityProperties/EntityProperties'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

const ONTOLOGY = {
  types: {
    Person: {
      name: 'Person',
      label: 'Person',
      caption: ['name'],
      properties: {
        name: { label: 'Name', range: null, stub: false },
        birthDate: { label: 'Birth date', range: null, stub: false },
        addressEntity: { label: 'Address', range: 'Address', stub: false }
      }
    },
    Address: { name: 'Address', label: 'Address', caption: ['city'], properties: { city: { label: 'City', range: null, stub: false } } }
  }
}

const address = (entityId, city) => ({
  _id: `ftm_${entityId}`,
  _index: 'banana-papers.entities',
  _source: { entityId, model: 'ftm', entityType: 'Address', properties: { ftm_city: [city] } }
})

// The shape useEntityRelations returns, as plain values.
const relations = (hits = [], extra = {}) => ({
  linkedHit: entityId => hits.find(hit => hit._source.entityId === entityId),
  edgeRows: [],
  count: null,
  isLoading: false,
  error: null,
  ...extra
})

const entity = {
  entityId: 'NK-1',
  model: 'ftm',
  entityType: 'Person',
  properties: { ftm_birthDate: ['1970-01-01'], ftm_name: ['Jane Doe'] }
}

describe('EntityProperties.vue', () => {
  const mountProperties = (props = {}) => {
    const routes = [{ path: '/', name: 'entity.list' }, { path: '/:project/:id', name: 'entity.view' }]
    const { plugins } = CoreSetup.init().useAll().useRouter(routes)
    useStructuredEntityModelStore().model = ONTOLOGY
    return mount(EntityProperties, { global: { plugins }, props: { entity, project: 'banana-papers', ...props } })
  }

  it('lists a row per property holding a value', () => {
    const labels = mountProperties().findAll('.card-properties-entry__label').map(label => label.text())
    expect(labels).toEqual(['Name', 'Birth date'])
  })

  describe('with a link to another entity', () => {
    const linked = { ...entity, properties: { ...entity.properties, ftm_addressEntity: ['addr-1', 'addr-2'] } }

    it('links an address to its entity', () => {
      const wrapper = mountProperties({ entity: linked, relations: relations([address('addr-1', 'Greenville')]) })
      const link = wrapper.findComponent({ name: 'RouterLink' })
      expect(link.text()).toBe('Greenville')
      expect(link.props('to')).toEqual({ name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_addr-1' }, query: {} })
    })

    it('keeps the list query, filters included, not the tab, in its links', async () => {
      const routes = [{ path: '/', name: 'entity.list' }, { path: '/:project/:id', name: 'entity.view' }]
      const core = CoreSetup.init().useAll().useRouter(routes)
      useStructuredEntityModelStore().model = ONTOLOGY
      await core.router.push({ name: 'entity.list', query: { 'q': 'jane', 'f[type]': 'Person', 'tab': 'metadata' } })
      const props = { entity: linked, project: 'banana-papers', relations: relations([address('addr-1', 'Greenville')]) }
      const wrapper = mount(EntityProperties, { global: { plugins: core.plugins }, props })
      expect(wrapper.findComponent({ name: 'RouterLink' }).props('to').query).toEqual({ 'q': 'jane', 'f[type]': 'Person' })
    })

    it('shows a link without a target as its id', () => {
      const wrapper = mountProperties({ entity: linked, relations: relations([address('addr-1', 'Greenville')]) })
      expect(wrapper.find('.entity-properties-entry__values').text()).not.toBe('')
      expect(wrapper.text()).toContain('Greenville, addr-2')
      expect(wrapper.findAllComponents({ name: 'RouterLink' })).toHaveLength(1)
    })

    it('shows a placeholder for a link while the relations load', () => {
      const wrapper = mountProperties({ entity: linked, relations: relations([], { isLoading: true }) })
      expect(wrapper.findAll('.entity-properties-entry__loading')).toHaveLength(2)
      expect(wrapper.text()).not.toContain('addr-1')
    })

    it('shows the id of an unresolved link once the relations loaded', () => {
      const wrapper = mountProperties({ entity: linked, relations: relations([]) })
      expect(wrapper.find('.entity-properties-entry__loading').exists()).toBe(false)
      expect(wrapper.text()).toContain('addr-1, addr-2')
    })

    it('still lists the properties when the relations fail', () => {
      const wrapper = mountProperties({ entity: linked, relations: relations([], { error: new Error('Bad gateway') }) })
      expect(wrapper.find('.entity-properties__error').text()).toBe('The relations of this entity could not be loaded.')
      expect(wrapper.findAll('.card-properties-entry__label').map(label => label.text())).toContain('Name')
    })
  })
})
