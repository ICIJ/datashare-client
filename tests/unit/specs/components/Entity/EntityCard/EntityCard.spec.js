import { flushPromises, mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityCard from '@/components/Entity/EntityCard/EntityCard'
import EntityCardProperties from '@/components/Entity/EntityCard/EntityCardProperties'
import EntityTypeBadge from '@/components/Entity/EntityTypeBadge/EntityTypeBadge'
import ProjectButton from '@/components/Project/ProjectButton'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

const entity = {
  entityId: 'NK-7f3a',
  model: 'ftm',
  entityType: 'Person',
  documentIds: ['doc-1'],
  properties: { ftm_name: ['Jane Doe'] }
}

const mountCard = (props) => {
  const core = CoreSetup.init().useAll().useRouterWithoutGuards()
  return mount(EntityCard, {
    global: { plugins: core.plugins },
    props: { entity, properties: [], ...props }
  })
}

describe('EntityCard.vue', () => {
  it('derives the index from a project given as a string', () => {
    const wrapper = mountCard({ project: 'banana-papers' })
    expect(wrapper.findComponent(EntityCardProperties).props('index')).toBe('banana-papers')
  })

  it('derives the index from the name of a project given as an object', () => {
    const wrapper = mountCard({ project: { name: 'banana-papers', label: 'Banana Papers' } })
    expect(wrapper.findComponent(EntityCardProperties).props('index')).toBe('banana-papers')
  })

  it('prefers an explicit index over the project', () => {
    const wrapper = mountCard({ project: 'banana-papers', index: 'other-index' })
    expect(wrapper.findComponent(EntityCardProperties).props('index')).toBe('other-index')
  })

  // A project object carrying no name would otherwise yield an undefined index, which reaches
  // RouterLinkDocument's required `index` prop and resolves to a broken document route.
  it('falls back to an empty index rather than undefined for a nameless project object', () => {
    const wrapper = mountCard({ project: { label: 'Banana Papers' } })
    expect(wrapper.findComponent(EntityCardProperties).props('index')).toBe('')
  })

  it('gives showCreatedAt to its properties', () => {
    expect(mountCard({ showCreatedAt: true, project: 'p' }).findComponent(EntityCardProperties).props('showCreatedAt')).toBe(true)
  })

  it('gives its route to its source document', () => {
    const to = { name: 'entity.view', params: { project: 'p', id: 'e' } }
    expect(mountCard({ to, project: 'p' }).findComponent({ name: 'EntityCardSource' }).props('to')).toEqual(to)
  })

  it('gives its route to its properties, for the trail of their links', () => {
    const to = { name: 'entity.view', params: { project: 'p', id: 'e' } }
    expect(mountCard({ to, project: 'p' }).findComponent(EntityCardProperties).props('to')).toEqual(to)
  })

  // Links resolve within the card's own project: an entity id is only unique within one.
  it('resolves link rows in its own project', () => {
    const wrapper = mountCard({ project: { name: 'banana-papers', label: 'Banana Papers' } })
    expect(wrapper.findComponent(EntityCardProperties).props('project')).toBe('banana-papers')
  })

  it('marks the card selected only in select mode', () => {
    expect(mountCard({ project: 'p', selected: true }).classes()).not.toContain('item-card--selected')
    const classes = mountCard({ project: 'p', selected: true, selectMode: true }).classes()
    expect(classes).toContain('item-card--selected')
    expect(classes).toContain('entity-card')
  })

  describe('with the ontology', () => {
    const ONTOLOGY = {
      name: 'ftm',
      version: '4.10.2',
      types: {
        Person: {
          name: 'Person',
          label: 'Person',
          featured: ['name', 'nationality', 'birthDate'],
          caption: ['name'],
          edge: null,
          properties: {
            name: { label: 'Name', range: null, stub: false },
            nationality: { label: 'Nationality', range: null, stub: false },
            birthDate: { label: 'Birth date', range: null, stub: false }
          }
        },
        Company: {
          name: 'Company',
          label: 'Company',
          featured: ['name', 'jurisdiction', 'registrationNumber'],
          caption: ['name'],
          edge: null,
          properties: {
            name: { label: 'Name', range: null, stub: false },
            jurisdiction: { label: 'Jurisdiction', range: null, stub: false },
            registrationNumber: { label: 'Registration number', range: null, stub: false }
          }
        },
        // `street` is the discriminating case: FtM labels it "Street address" while
        // humanizePropertyKey produces "Street", so asserting "Street" would pass with the
        // ontology deleted.
        Address: {
          name: 'Address',
          label: 'Address',
          featured: ['street', 'vatCode'],
          caption: ['full'],
          edge: null,
          properties: {
            full: { label: 'Full address', range: null, stub: false },
            street: { label: 'Street address', range: null, stub: false },
            vatCode: { label: 'VAT ID', range: null, stub: false }
          }
        }
      }
    }

    const company = {
      entityId: 'NK-2',
      model: 'ftm',
      entityType: 'Company',
      documentIds: ['doc-1'],
      properties: { ftm_name: ['Acme Ltd'], ftm_jurisdiction: ['lu'], ftm_registrationNumber: ['B-1234'] }
    }

    const mountWithOntology = (props) => {
      const core = CoreSetup.init().useAll().useRouterWithoutGuards()
      useStructuredEntityModelStore().model = ONTOLOGY
      return mount(EntityCard, { global: { plugins: core.plugins }, props: { project: 'banana-papers', ...props } })
    }

    it('derives its rows from the entity schema when given no property list', () => {
      const wrapper = mountWithOntology({
        entity: { ...entity, properties: { ftm_name: ['Jane'], ftm_nationality: ['fr'] } }
      })
      expect(wrapper.findComponent(EntityCardProperties).props('properties')).toContain('ftm_nationality')
      expect(wrapper.findComponent(EntityCardProperties).props('properties')).not.toContain('ftm_registrationNumber')
    })

    // The design mockup shows exactly this: one list, different rows per card.
    it('renders different rows for two entities of different schemata', () => {
      const asPerson = mountWithOntology({ entity }).findComponent(EntityCardProperties).props('properties')
      const asCompany = mountWithOntology({ entity: company }).findComponent(EntityCardProperties).props('properties')
      expect(asPerson).not.toEqual(asCompany)
      expect(asCompany).toContain('ftm_jurisdiction')
    })

    // The cards can render before the ontology lands: their rows follow it once it does.
    it('derives its rows once the ontology arrives after the card', async () => {
      const core = CoreSetup.init().useAll().useRouterWithoutGuards()
      const store = useStructuredEntityModelStore()
      store.model = null
      const wrapper = mount(EntityCard, {
        global: { plugins: core.plugins },
        props: { project: 'banana-papers', entity: { ...entity, properties: { ftm_name: ['Jane'], ftm_nationality: ['fr'] } } }
      })
      expect(wrapper.findComponent(EntityCardProperties).props('properties')).not.toContain('ftm_nationality')
      store.model = ONTOLOGY
      await flushPromises()
      expect(wrapper.findComponent(EntityCardProperties).props('properties')).toContain('ftm_nationality')
    })

    it('uses an explicit property list when one is given', () => {
      const wrapper = mountWithOntology({ entity, properties: ['ftm_birthDate'] })
      expect(wrapper.findComponent(EntityCardProperties).props('properties')).toEqual(['ftm_birthDate'])
    })

    it('labels a row from the ontology, not from the humanized key', () => {
      const wrapper = mountWithOntology({
        entity: {
          entityId: 'NK-3',
          model: 'ftm',
          entityType: 'Address',
          documentIds: ['doc-1'],
          properties: { ftm_full: ['1 Main St'], ftm_street: ['Main St'], ftm_vatCode: ['LU123'] }
        }
      })
      // humanizePropertyKey would give "Street" and "Vat code" for these two keys.
      expect(wrapper.text()).toContain('Street address')
      expect(wrapper.text()).toContain('VAT ID')
    })
  })

  it('renders no link without to', () => {
    expect(mountCard({ project: 'banana-papers' }).find('.entity-card__link').exists()).toBe(false)
  })

  it('links the whole card to its entity', () => {
    const to = { name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_NK-1' } }
    const link = mountCard({ project: 'banana-papers', to }).find('.entity-card__link')
    expect(link.classes()).toContain('stretched-link')
    expect(link.attributes('href')).toMatch(/\/entities\/banana-papers\/ftm_NK-1$/)
    expect(link.text()).toBe('Jane Doe')
  })

  // One accessible name per card: the link carries the caption as its own text, inside the title,
  // so a screen reader does not read the name once from a hidden span and again from the title.
  it('puts the card link in the title rather than in a hidden caption', () => {
    const to = { name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_NK-1' } }
    const wrapper = mountCard({ project: 'banana-papers', to })
    expect(wrapper.find('.entity-card__title .entity-card__link').text()).toBe('Jane Doe')
    expect(wrapper.findAll('.visually-hidden').filter(node => node.text() === 'Jane Doe')).toHaveLength(0)
  })

  it('keeps source document links above the stretched link', () => {
    const wrapper = mountCard({ project: 'banana-papers' })
    const links = wrapper.findAll('.entity-card-source__link')
    expect(links.length).toBeGreaterThan(0)
    links.forEach(link => expect(link.classes()).toContain('above-stretched-link'))
  })

  it('shows the caption as the title', () => {
    expect(mountCard({ project: 'banana-papers' }).find('.entity-card__title').text()).toBe('Jane Doe')
  })

  it('falls back to the entity id for a schema without caption', () => {
    const ownership = { ...entity, entityType: 'Ownership', properties: {} }
    expect(mountCard({ project: 'banana-papers', entity: ownership }).find('.entity-card__title').text()).toBe('NK-7f3a')
  })

  it('shows the project and the entity type badge', () => {
    const badges = mountCard({ project: 'banana-papers' }).find('.entity-card__badges')
    expect(badges.findComponent(ProjectButton).exists()).toBe(true)
    expect(badges.findComponent(EntityTypeBadge).props()).toEqual({ model: 'ftm', entityType: 'Person' })
  })

  // The badge and the disabled project button are not interactive: a click on them opens the
  // entity, like a click anywhere else on the card.
  it('puts the project and the entity type badge at both ends of their row', () => {
    const badges = mountCard({ project: 'banana-papers' }).find('.entity-card__badges')
    expect(badges.classes()).toContain('justify-content-between')
  })

  it('keeps the badges under the stretched link', () => {
    const wrapper = mountCard({ project: 'banana-papers' })
    expect(wrapper.find('.entity-card__badges').classes()).not.toContain('above-stretched-link')
    expect(wrapper.find('.entity-type-badge').classes()).not.toContain('above-stretched-link')
  })

  it('renders no actions', () => {
    expect(mountCard({ project: 'banana-papers' }).find('.item-card__actions').exists()).toBe(false)
  })
})
