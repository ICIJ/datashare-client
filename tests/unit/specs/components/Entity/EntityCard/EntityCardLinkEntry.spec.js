import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import CardPropertiesEntry from '@/components/Card/CardPropertiesEntry'
import EntityCardLinkEntry from '@/components/Entity/EntityCard/EntityCardLinkEntry'
import { ENTITY_MODELS } from '@/enums/entityModels'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

const ONTOLOGY = {
  types: {
    Person: { name: 'Person', ancestors: ['Person'], properties: { addressEntity: { label: 'Address', range: 'Address', stub: false } } },
    Address: { name: 'Address', ancestors: ['Address'], caption: ['city'], properties: {} }
  }
}

const entity = { entityId: 'NK-1', model: 'ftm', entityType: 'Person', properties: { ftm_addressEntity: ['addr-1', 'addr-2'] } }

const address = (entityId, city) => ({
  _id: `ftm_${entityId}`,
  _index: 'banana-papers.entities',
  _source: { entityId, model: 'ftm', entityType: 'Address', properties: { ftm_city: [city] } }
})

const mountEntry = (linked = [address('addr-1', 'Springfield'), address('addr-2', 'Shelbyville')], props = {}) => {
  const core = CoreSetup.init().useAll().useRouterWithoutGuards()
  useStructuredEntityModelStore().model = ONTOLOGY
  return mount(EntityCardLinkEntry, {
    global: { plugins: core.plugins },
    props: { entity, property: 'ftm_addressEntity', linked, project: 'banana-papers', ...props }
  })
}

describe('EntityCardLinkEntry.vue', () => {
  it('labels the row with the ontology label', () => {
    expect(mountEntry().find('.card-properties-entry__label').text()).toBe('Address')
  })

  it('shows the caption of every linked entity', () => {
    expect(mountEntry().find('.entity-card-link-entry__values').text()).toBe('Springfield, Shelbyville')
  })

  it('links each caption to its entity, above the card link', () => {
    const [link] = mountEntry().findAll('.entity-card-link-entry__link')
    expect(link.attributes('href')).toContain('banana-papers/ftm_addr-1')
    expect(link.classes()).toContain('above-stretched-link')
  })

  it('uses the family icon of the linked entity', () => {
    const family = ENTITY_MODELS.ftm.families.find(({ name }) => name === 'address')
    expect(mountEntry().findComponent(CardPropertiesEntry).props('icon')).toStrictEqual(family.icon)
  })

  it('takes the given title over the derived label', () => {
    const wrapper = mountEntry(undefined, { title: 'Employer' })
    expect(wrapper.find('.card-properties-entry__label').text()).toBe('Employer')
  })
})
