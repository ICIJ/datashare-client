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
        birthDate: { label: 'Birth date', range: null, stub: false }
      }
    }
  }
}

const entity = {
  entityId: 'NK-1',
  model: 'ftm',
  entityType: 'Person',
  properties: { ftm_birthDate: ['1970-01-01'], ftm_name: ['Jane Doe'] }
}

describe('EntityProperties.vue', () => {
  const mountProperties = (props = {}) => {
    const { plugins } = CoreSetup.init().useAll().useRouter([{ path: '/', name: 'home' }])
    useStructuredEntityModelStore().model = ONTOLOGY
    return mount(EntityProperties, { global: { plugins }, props: { entity, project: 'banana-papers', ...props } })
  }

  it('lists a row per property holding a value', () => {
    const labels = mountProperties().findAll('.card-properties-entry__label').map(label => label.text())
    expect(labels).toEqual(['Name', 'Birth date'])
  })
})
