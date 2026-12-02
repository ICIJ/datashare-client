import EntityTypeBadge from '@/components/Entity/EntityTypeBadge/EntityTypeBadge'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

// One schema per FtM family, with the ancestors the live ontology ships.
const ONTOLOGY = {
  name: 'ftm',
  version: '4.10.2',
  types: {
    Person: { name: 'Person', label: 'Person', ancestors: ['LegalEntity', 'Person', 'Thing'] },
    Company: { name: 'Company', label: 'Company', ancestors: ['Asset', 'Company', 'LegalEntity', 'Organization', 'Thing', 'Value'] },
    PublicBody: { name: 'PublicBody', label: 'Public body', ancestors: ['LegalEntity', 'Organization', 'PublicBody', 'Thing'] },
    Organization: { name: 'Organization', label: 'Organization', ancestors: ['LegalEntity', 'Organization', 'Thing'] },
    Address: { name: 'Address', label: 'Address', ancestors: ['Address', 'Thing'] },
    Ownership: { name: 'Ownership', label: 'Ownership', ancestors: ['Interest', 'Interval', 'Ownership'], edge: { source: 'owner', target: 'asset' } },
    Vehicle: { name: 'Vehicle', label: 'Vehicle', ancestors: ['Asset', 'Thing', 'Value', 'Vehicle'] },
    Note: { name: 'Note', label: 'Note', ancestors: ['Note'] }
  }
}

const withOntology = () => ({
  setup() {
    useStructuredEntityModelStore().model = ONTOLOGY
  },
  template: '<story />'
})

export default {
  title: 'Components/Entity/EntityTypeBadge/EntityTypeBadge',
  decorators: [withOntology],
  component: EntityTypeBadge,
  tags: ['autodocs'],
  args: {
    model: 'ftm',
    entityType: 'Person'
  }
}

export const Default = {}

export const AllFamilies = {
  render: () => ({
    components: { EntityTypeBadge },
    setup: () => ({ types: Object.keys(ONTOLOGY.types) }),
    template: `
      <div class="d-flex flex-wrap gap-3">
        <entity-type-badge v-for="type in types" :key="type" model="ftm" :entity-type="type" />
      </div>
    `
  })
}

export const UnknownStandard = {
  args: {
    model: 'acme',
    entityType: 'Spaceship'
  }
}
