import { toValue } from 'vue'
import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'
import {
  featuredProperties,
  propertyLabel,
  useEntityProperties,
  entityPropertyValues,
  entityCaption,
  humanizePropertyKey,
  entityTypeFamily,
  panelProperties,
  edgeDetails,
  edgeRowLabel,
  entityTypeLabel,
  hiddenPropertyCount,
  linkProperties,
  linkedEntityIds,
  linkPropertyNames,
  edgeSchemata
} from '@/composables/useEntityProperties'
import { ENTITY_MODELS, ENTITY_OTHER_FAMILY } from '@/enums/entityModels'

const entity = {
  entityId: 'NK-7f3a',
  model: 'ftm',
  entityType: 'Person',
  modelVersions: ['3.5.9'],
  documentIds: ['doc-1'],
  properties: {
    ftm_name: ['Jane Doe', 'J. Doe'],
    ftm_country: ['tm'],
    ftm_alias: []
  }
}

describe('humanizePropertyKey', () => {
  it('strips the model namespace and spaces out the camel case', () => {
    expect(humanizePropertyKey('ftm_birthDate')).toBe('Birth date')
  })

  it('keeps a key that carries no namespace', () => {
    expect(humanizePropertyKey('name')).toBe('Name')
  })

  it('returns an empty string for a missing key', () => {
    expect(humanizePropertyKey()).toBe('')
  })

  it('returns an empty string for a null key rather than throwing', () => {
    expect(humanizePropertyKey(null)).toBe('')
  })
})

describe('entityPropertyValues', () => {
  it('returns every value of a multi-valued model property', () => {
    expect(entityPropertyValues(entity, 'ftm_name')).toEqual(['Jane Doe', 'J. Doe'])
  })

  it('falls back to a root field when the key is not a model property', () => {
    expect(entityPropertyValues(entity, 'entityType')).toEqual(['Person'])
  })

  it('returns an empty array for a key the entity does not carry', () => {
    expect(entityPropertyValues(entity, 'ftm_incorporationDate')).toEqual([])
  })

  it('drops empty values so a present-but-blank property reads as absent', () => {
    expect(entityPropertyValues(entity, 'ftm_alias')).toEqual([])
  })

  it('tolerates a missing entity', () => {
    expect(entityPropertyValues(undefined, 'ftm_name')).toEqual([])
  })

  it('does not expose the properties bag itself as a value', () => {
    expect(entityPropertyValues(entity, 'properties')).toEqual([])
  })

  it('does not expose an inherited key as a value', () => {
    expect(entityPropertyValues(entity, 'constructor')).toEqual([])
    expect(entityPropertyValues(entity, 'toString')).toEqual([])
  })
})

describe('entityCaption', () => {
  it('uses the first value of the model name property', () => {
    expect(entityCaption(entity)).toBe('Jane Doe')
  })

  it('falls back to the entity id when there is no name', () => {
    expect(entityCaption({ entityId: 'NK-7f3a', model: 'ftm', properties: {} })).toBe('NK-7f3a')
  })
})

describe('useEntityProperties', () => {
  let plugins

  beforeEach(() => {
    const core = CoreSetup.init().useAll()
    plugins = core.plugins
  })

  function mountComposable() {
    let result
    const TestComponent = {
      setup() {
        result = useEntityProperties()
        return result
      },
      template: '<div></div>'
    }
    mount(TestComponent, { global: { plugins } })
    return result
  }

  it('resolves a known field with its own label', () => {
    const { item } = mountComposable()

    expect(toValue(item('sourceDocument').text)).toBe('Source document')
  })

  it('offers relevance, entity id and creation date as the only sort options', () => {
    const { sortByOptions } = mountComposable()
    const keys = [...new Set(sortByOptions.value.map(({ value: [key] }) => key))]
    expect(keys).toEqual(['_score', 'entityId', 'createdAt'])
  })

  it('sorts on the creation date newest and oldest first', () => {
    const { sortByOptions } = mountComposable()
    const values = sortByOptions.value.map(({ value }) => value)
    expect(values).toContainEqual(['createdAt', 'desc'])
    expect(values).toContainEqual(['createdAt', 'asc'])
  })

  it('offers the creation date as a property to show', () => {
    const { propertiesOptions } = mountComposable()
    expect(propertiesOptions.map(({ value }) => value)).toEqual(['createdAt'])
  })

  // A card row resolves its icon through item(): the creation date row then needs no composable
  // call of its own.
  it('resolves the creation date to its own item', () => {
    const { item, createdAt } = mountComposable()
    expect(item('createdAt')).toBe(createdAt)
  })

  it('keeps the creation date out of the card properties, it has a row of its own', () => {
    const { items } = mountComposable()
    expect(Object.keys(items)).not.toContain('createdAt')
  })

  it('keeps relevance out of the card properties, it is a sort option only', () => {
    const { items } = mountComposable()
    expect(Object.keys(items)).not.toContain('relevance')
  })

  it('resolves an unmapped model property to a humanized label', () => {
    const { item } = mountComposable()
    const resolved = item('ftm_incorporationDate')

    expect(toValue(resolved.text)).toBe('Incorporation date')
    expect(resolved.icon).not.toBeNull()
  })
})

// A trimmed ontology in the shape GET /api/models/ftm returns.
const ONTOLOGY = {
  name: 'ftm',
  version: '4.10.2',
  types: {
    Person: {
      name: 'Person',
      label: 'Person',
      ancestors: ['LegalEntity', 'Person', 'Thing'],
      featured: ['name', 'nationality', 'birthDate'],
      caption: ['name', 'alias'],
      edge: null,
      properties: {
        name: { label: 'Name', range: null, stub: false },
        alias: { label: 'Alias', range: null, stub: false },
        nationality: { label: 'Nationality', range: null, stub: false },
        birthDate: { label: 'Birth date', range: null, stub: false },
        addressEntity: { label: 'Address', range: 'Address', stub: false },
        agencyClient: { label: 'Clients', range: 'Representation', stub: true }
      }
    },
    // Shaped like the live Address: featured and caption overlap on two properties, and
    // `street` has a label `humanizePropertyKey` cannot produce.
    Address: {
      name: 'Address',
      label: 'Address',
      ancestors: ['Address', 'Thing'],
      featured: ['full', 'city', 'street', 'country'],
      caption: ['full', 'summary', 'city', 'remarks'],
      edge: null,
      properties: {
        full: { label: 'Full address', range: null, stub: false },
        city: { label: 'City', range: null, stub: false },
        street: { label: 'Street address', range: null, stub: false },
        country: { label: 'Country', range: null, stub: false },
        summary: { label: 'Summary', range: null, stub: false },
        remarks: { label: 'Remarks', range: null, stub: false }
      }
    },
    // Ancestors as the live ontology ships them: Company also descends from Asset and
    // Organization, which is what the family order has to get right.
    Company: { name: 'Company', label: 'Company', ancestors: ['Asset', 'Company', 'LegalEntity', 'Organization', 'Thing', 'Value'], caption: [], edge: null, properties: {} },
    PublicBody: { name: 'PublicBody', label: 'Public body', ancestors: ['LegalEntity', 'Organization', 'PublicBody', 'Thing'], caption: [], edge: null, properties: {} },
    Ownership: {
      name: 'Ownership',
      label: 'Ownership',
      ancestors: ['Interest', 'Interval', 'Ownership'],
      featured: ['owner', 'asset', 'percentage'],
      caption: [],
      edge: { source: 'owner', target: 'asset' },
      properties: {
        owner: { label: 'Owner', range: 'Person', stub: false },
        asset: { label: 'Asset', range: 'Vehicle', stub: false },
        percentage: { label: 'Percentage', range: null, stub: false }
      }
    },
    Employment: {
      name: 'Employment',
      label: 'Employment',
      ancestors: ['Interest', 'Interval', 'Employment'],
      caption: [],
      edge: { source: 'employee', target: 'employer' },
      properties: {
        employee: { label: 'Employee', range: 'Person', stub: false },
        employer: { label: 'Employer', range: 'Company', stub: false }
      }
    },
    Vehicle: { name: 'Vehicle', label: 'Vehicle', ancestors: ['Asset', 'Thing', 'Value', 'Vehicle'], caption: [], edge: null, properties: {} },
    Note: { name: 'Note', label: 'Note', ancestors: ['Note'], caption: [], edge: null, properties: {} },
    // An Interval that is not an edge: a document-like thing with dates, not a relationship.
    Passport: { name: 'Passport', label: 'Passport', ancestors: ['Identification', 'Interval', 'Passport'], caption: [], edge: null, properties: {} },
    // One of the five types the real ontology ships with no featured list.
    Interest: { name: 'Interest', label: 'Interest', caption: [], edge: null, properties: {} },
    Stubby: {
      name: 'Stubby',
      label: 'Stubby',
      featured: ['agencyClient', 'birthDate'],
      caption: [],
      edge: null,
      properties: {
        agencyClient: { label: 'Clients', range: 'Representation', stub: true },
        birthDate: { label: 'Birth date', range: null, stub: false }
      }
    }
  }
}

const person = (properties = {}) => ({
  entityId: 'NK-1',
  model: 'ftm',
  entityType: 'Person',
  documentIds: ['doc-1'],
  properties
})

describe('the ontology-backed helpers', () => {
  // These helpers read the store directly rather than through the composable, so they need an
  // active pinia but no mounted component.
  const withOntology = (ontology = ONTOLOGY) => {
    CoreSetup.init().useAll()
    const store = useStructuredEntityModelStore()
    store.model = ontology
    return store
  }

  describe('propertyLabel', () => {
    it('uses the ontology label for a known property', () => {
      withOntology()
      expect(propertyLabel('Person', 'ftm_birthDate')).toBe('Birth date')
    })

    it('falls back to the humanized key when the ontology is absent', () => {
      withOntology(null)
      expect(propertyLabel('Person', 'ftm_vatCode')).toBe('Vat code')
    })

    it('falls back when the entity type is not in the ontology', () => {
      withOntology()
      expect(propertyLabel('Spaceship', 'ftm_birthDate')).toBe('Birth date')
    })
  })

  describe('featuredProperties', () => {
    it('returns the schema featured properties, namespaced', () => {
      withOntology()
      expect(featuredProperties(person({ ftm_name: ['Jane Doe'], ftm_nationality: ['lu'], ftm_birthDate: ['1964-03-12'] }))).toEqual(['ftm_nationality', 'ftm_birthDate'])
    })

    it('drops a featured property the caption already shows', () => {
      withOntology()
      expect(featuredProperties(person({ ftm_name: ['Jane Doe'] }))).not.toContain('ftm_name')
    })

    // A featured property with no value would render a dash row while the "+ N properties" line
    // below it counts properties that do hold values.
    it('drops a featured property holding no value', () => {
      withOntology()
      expect(featuredProperties(person({ ftm_name: ['Jane Doe'], ftm_birthDate: ['1964-03-12'] }))).toEqual(['ftm_birthDate'])
    })

    // Only the property the caption actually used is dropped. Excluding every caption CANDIDATE
    // loses real data: on the live Address, `full` and `city` are both candidates, so a card
    // showed neither even when `city` held the only value it had.
    it('drops only the caption property that was actually used', () => {
      withOntology()
      const address = { ...person(), entityType: 'Address', properties: { ftm_full: ['1 Main St'], ftm_city: ['Luxembourg'], ftm_street: ['Main St'] } }
      const rows = featuredProperties(address)
      expect(rows).not.toContain('ftm_full')
      expect(rows).toContain('ftm_city')
      expect(rows).toContain('ftm_street')
    })

    it('drops the second caption candidate when the first has no value', () => {
      withOntology()
      const address = { ...person(), entityType: 'Address', properties: { ftm_city: ['Luxembourg'], ftm_street: ['Main St'] } }
      const rows = featuredProperties(address)
      expect(rows).not.toContain('ftm_city')
      expect(rows).toContain('ftm_street')
    })

    it('never returns a stub property', () => {
      withOntology()
      const entity = { ...person({ ftm_agencyClient: ['Acme'], ftm_birthDate: ['1964-03-12'] }), entityType: 'Stubby' }
      expect(featuredProperties(entity)).not.toContain('ftm_agencyClient')
      expect(featuredProperties(entity)).toContain('ftm_birthDate')
    })

    it('returns no rows for a type with no featured list', () => {
      withOntology()
      const entity = { ...person(), entityType: 'Interest' }
      expect(featuredProperties(entity)).toEqual([])
    })

    it('returns no rows when the ontology failed to load', () => {
      withOntology(null)
      expect(featuredProperties(person())).toEqual([])
    })
  })

  describe('panelProperties', () => {
    it('puts the caption first, then the ontology order, then the keys it does not know', () => {
      withOntology()
      const entity = person({ ftm_birthDate: ['1970-01-01'], ftm_name: ['Jane Doe'], ftm_custom: ['x'], ftm_addressEntity: ['addr-1'] })
      expect(panelProperties(entity)).toEqual(['ftm_name', 'ftm_birthDate', 'ftm_addressEntity', 'ftm_custom'])
    })

    it('puts the featured properties before the others, in the card order', () => {
      withOntology()
      const entity = person({ ftm_alias: ['JD'], ftm_birthDate: ['1970-01-01'], ftm_name: ['Jane Doe'], ftm_nationality: ['lu'] })
      expect(panelProperties(entity)).toEqual(['ftm_name', 'ftm_nationality', 'ftm_birthDate', 'ftm_alias'])
    })

    it('leaves out a featured stub holding a value', () => {
      withOntology()
      const stubby = { ...person(), entityType: 'Stubby', properties: { ftm_agencyClient: ['rep-1'], ftm_birthDate: ['1970-01-01'] } }
      expect(panelProperties(stubby)).toEqual(['ftm_birthDate'])
    })

    it('puts the featured links after the featured text, like the card', () => {
      withOntology()
      const ownership = { ...person(), entityType: 'Ownership', properties: { ftm_owner: ['NK-1'], ftm_asset: ['NK-2'], ftm_percentage: ['50'] } }
      expect(panelProperties(ownership)).toEqual(['ftm_percentage', 'ftm_owner', 'ftm_asset'])
    })

    it('leaves out a property holding no value', () => {
      withOntology()
      expect(panelProperties(person({ ftm_name: ['Jane Doe'], ftm_alias: [''] }))).toEqual(['ftm_name'])
    })

    it('keeps every key, humanized later, when the ontology is absent', () => {
      withOntology(null)
      expect(panelProperties(person({ ftm_name: ['Jane Doe'], ftm_birthDate: ['1970-01-01'] }))).toEqual(['ftm_name', 'ftm_birthDate'])
    })
  })

  describe('linkProperties', () => {
    it('lists the properties that hold the id of another entity', () => {
      withOntology()
      expect(linkProperties(person({ ftm_name: ['Jane Doe'], ftm_addressEntity: ['addr-1'] }))).toEqual(['ftm_addressEntity'])
    })

    // A stub is inferred from a relation rather than written, so it is never a row of its own.
    it('leaves out a stub link', () => {
      withOntology()
      expect(linkProperties(person({ ftm_agencyClient: ['rep-1'] }))).toEqual([])
    })

    it('leaves out a link property holding no value', () => {
      withOntology()
      expect(linkProperties(person({ ftm_addressEntity: [] }))).toEqual([])
    })

    it('lists no link without the ontology', () => {
      withOntology(null)
      expect(linkProperties(person({ ftm_addressEntity: ['addr-1'] }))).toEqual([])
    })
  })

  describe('linkedEntityIds', () => {
    it('gathers every linked id once', () => {
      withOntology()
      const ownership = { ...person(), entityType: 'Ownership', properties: { ftm_owner: ['NK-1', 'NK-2'], ftm_asset: ['NK-2'] } }
      expect(linkedEntityIds(ownership)).toEqual(['NK-1', 'NK-2'])
    })
  })

  // A featured link would print a raw id; it becomes a link row instead.
  it('never lists a link among the featured rows', () => {
    withOntology()
    const ownership = { ...person(), entityType: 'Ownership', properties: { ftm_owner: ['NK-1'], ftm_percentage: ['50'] } }
    expect(featuredProperties(ownership)).toEqual(['ftm_percentage'])
  })

  describe('linkPropertyNames', () => {
    // A relationship (Employment, Ownership) links two entities: listing its ends would bring every
    // relationship of an entity into a search for that entity.
    it('lists every non-stub link property of every type but relationships, once each', () => {
      withOntology()
      expect(linkPropertyNames()).toEqual(['addressEntity'])
    })

    it('lists no link property without the ontology', () => {
      withOntology(null)
      expect(linkPropertyNames()).toEqual([])
    })
  })

  describe('edges in the panel', () => {
    // Employment captions on its role, like the live ontology; Family has two stubs on Person.
    const EDGES = {
      ...ONTOLOGY,
      types: {
        ...ONTOLOGY.types,
        Person: {
          ...ONTOLOGY.types.Person,
          properties: {
            ...ONTOLOGY.types.Person.properties,
            employers: { label: 'Employers', range: 'Employment', stub: true },
            familyPerson: { label: 'Family members', range: 'Family', stub: true },
            familyRelative: { label: 'Relatives', range: 'Family', stub: true }
          }
        },
        Employment: {
          ...ONTOLOGY.types.Employment,
          caption: ['role'],
          featured: ['employer', 'employee', 'role', 'startDate'],
          properties: {
            ...ONTOLOGY.types.Employment.properties,
            role: { label: 'Role', range: null, stub: false },
            startDate: { label: 'Start date', range: null, stub: false }
          }
        },
        Family: {
          name: 'Family',
          label: 'Family',
          caption: [],
          featured: ['person', 'relative', 'relationship'],
          edge: { source: 'person', target: 'relative' },
          properties: {
            person: { label: 'Person', range: 'Person', stub: false },
            relative: { label: 'Relative', range: 'Person', stub: false },
            relationship: { label: 'Relationship', range: null, stub: false }
          }
        }
      }
    }

    const employment = { entityId: 'emp-1', model: 'ftm', entityType: 'Employment', properties: { ftm_employee: ['NK-1'], ftm_employer: ['co-1'], ftm_role: ['Director'], ftm_startDate: ['2019-03'] } }

    it('keeps the role of an employment', () => {
      withOntology(EDGES)
      expect(edgeDetails(employment)).toEqual(['ftm_role', 'ftm_startDate'])
    })

    it('names an edge row after the one stub pointing at it', () => {
      withOntology(EDGES)
      expect(edgeRowLabel(person(), 'Employment', 'employer')).toBe('Employers')
    })

    it('names an edge row after its far end when two stubs point at it', () => {
      withOntology(EDGES)
      expect(edgeRowLabel(person(), 'Family', 'relative')).toBe('Relative (Family)')
    })
  })

  describe('edgeSchemata', () => {
    it('lists every edge schema with its two ends', () => {
      withOntology()
      const schemata = edgeSchemata()
      expect(schemata).toContainEqual({ type: 'Ownership', source: 'owner', target: 'asset' })
      expect(schemata).toContainEqual({ type: 'Employment', source: 'employee', target: 'employer' })
      expect(schemata).toHaveLength(2)
    })

    it('lists no edge without the ontology', () => {
      withOntology(null)
      expect(edgeSchemata()).toEqual([])
    })
  })

  describe('hiddenPropertyCount', () => {
    it('counts the properties holding a value that the card does not show', () => {
      withOntology()
      const entity = person({ ftm_name: ['Jane Doe'], ftm_nationality: ['lu'], ftm_email: ['a@example.org'], ftm_phone: ['1'] })
      // email and phone: name is the caption and nationality is a row
      expect(hiddenPropertyCount(entity, ['ftm_nationality'])).toBe(2)
    })

    it('ignores empty properties', () => {
      withOntology()
      const entity = person({ ftm_name: ['Jane Doe'], ftm_email: [], ftm_phone: [''] })
      expect(hiddenPropertyCount(entity, [])).toBe(0)
    })

    it('returns 0 for an entity without properties', () => {
      withOntology()
      expect(hiddenPropertyCount({ ...person(), properties: undefined }, [])).toBe(0)
    })
  })

  describe('entityTypeFamily', () => {
    it.each([
      ['Person', 'entity-ftm-person'],
      ['Company', 'entity-ftm-company'],
      ['PublicBody', 'entity-ftm-public-body'],
      ['Address', 'entity-ftm-address'],
      ['Ownership', 'entity-ftm-relationship'],
      ['Vehicle', 'entity-ftm-asset'],
      ['Note', 'entity-ftm-other'],
      ['Passport', 'entity-ftm-other']
    ])('puts the ftm schema %s in %s', (type, token) => {
      withOntology()
      expect(entityTypeFamily('ftm', type).token).toBe(token)
    })

    it('puts an unknown ftm schema in the ftm other family', () => {
      withOntology()
      expect(entityTypeFamily('ftm', 'Spaceship').token).toBe('entity-ftm-other')
    })

    it('puts every ftm schema in the ftm other family without the ontology', () => {
      withOntology(null)
      expect(entityTypeFamily('ftm', 'Person').token).toBe('entity-ftm-other')
    })

    it('puts an unknown standard in the generic other family', () => {
      withOntology()
      expect(entityTypeFamily('acme', 'Person')).toBe(ENTITY_OTHER_FAMILY)
      expect(entityTypeFamily(undefined, 'Person')).toBe(ENTITY_OTHER_FAMILY)
    })
  })

  describe('entityTypeLabel', () => {
    it('reads the label from the ontology', () => {
      withOntology()
      expect(entityTypeLabel('PublicBody')).toBe('Public body')
    })

    it('falls back to the raw schema name', () => {
      withOntology()
      expect(entityTypeLabel('Spaceship')).toBe('Spaceship')
    })

    it('returns an empty string without a schema', () => {
      withOntology()
      expect(entityTypeLabel(undefined)).toBe('')
    })
  })

  describe('entityCaption with the ontology', () => {
    it('uses the first caption property that has a value', () => {
      const store = withOntology()
      const entity = person({ ftm_alias: ['Jane D.'] })
      expect(entityCaption(entity, store.type('Person'))).toBe('Jane D.')
    })

    it('falls back to the entity id when no caption property has a value', () => {
      const store = withOntology()
      expect(entityCaption(person(), store.type('Person'))).toBe('NK-1')
    })

    // So no component has to reach into the ontology store to caption an entity.
    it('resolves the type itself when the caller passes none', () => {
      withOntology()
      expect(entityCaption(person({ ftm_alias: ['Jane D.'] }))).toBe('Jane D.')
    })
  })
})

describe('ENTITY_MODELS', () => {
  it('ends every standard with exactly one fallback family', () => {
    for (const { families } of Object.values(ENTITY_MODELS)) {
      expect(families.filter(family => family.match === null)).toHaveLength(1)
      expect(families.at(-1).match).toBeNull()
    }
  })

  it('names every token entity-<standard>-<family>', () => {
    for (const [standard, { families }] of Object.entries(ENTITY_MODELS)) {
      families.forEach(family => expect(family.token).toBe(`entity-${standard}-${family.name}`))
    }
  })
})
