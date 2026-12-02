import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityCardProperties from '@/components/Entity/EntityCard/EntityCardProperties'
import EntityCardPropertiesEntry from '@/components/Entity/EntityCard/EntityCardPropertiesEntry'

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
    props: { entity, properties, index: 'banana-papers', ...props }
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
})
