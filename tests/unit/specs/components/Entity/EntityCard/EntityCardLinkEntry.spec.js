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

  // Links clipped by the truncation stayed focusable and clickable while invisible: the row caps
  // them like a value row, and the rest go to the tooltip and to screen readers.
  describe('with more linked entities than the cap', () => {
    const many = ['Springfield', 'Shelbyville', 'Ogdenville', 'North Haverbrook', 'Brockway']
      .map((city, position) => address(`addr-${position}`, city))

    it('links only the first three', () => {
      expect(mountEntry(many).findAll('.entity-card-link-entry__link')).toHaveLength(3)
    })

    it('marks the cut with an ellipsis carrying every caption as its title', () => {
      const more = mountEntry(many).find('.entity-card-link-entry__more')
      expect(more.text()).toBe('\u2026')
      expect(more.attributes('title')).toBe('Springfield, Shelbyville, Ogdenville, North Haverbrook, Brockway')
      expect(more.classes()).toContain('above-stretched-link')
    })

    it('reads the hidden captions to screen readers', () => {
      expect(mountEntry(many).find('.visually-hidden').text()).toBe('North Haverbrook, Brockway')
    })
  })

  // The panel puts its tab in the query: a card link copying the whole query would carry it.
  it('keeps the list query, filters included, not the tab, in its links', async () => {
    const routes = [{ path: '/', name: 'entity.list' }, { path: '/:project/:id', name: 'entity.view' }]
    const core = CoreSetup.init().useAll().useRouter(routes)
    useStructuredEntityModelStore().model = ONTOLOGY
    await core.router.push({ name: 'entity.list', query: { 'q': 'jane', 'page': '2', 'f[type]': 'Person', 'tab': 'metadata' } })
    const wrapper = mount(EntityCardLinkEntry, {
      global: { plugins: core.plugins },
      props: { entity, property: 'ftm_addressEntity', linked: [address('addr-1', 'Springfield')], project: 'banana-papers' }
    })
    expect(wrapper.findComponent({ name: 'RouterLink' }).props('to').query).toEqual({ 'q': 'jane', 'page': '2', 'f[type]': 'Person' })
  })

  // So the linked entity's back goes to the card's entity, as from a panel link.
  it('leaves the entity of its card as the trail of its links', async () => {
    const routes = [{ path: '/', name: 'entity.list' }, { path: '/:project/:id', name: 'entity.view' }]
    const core = CoreSetup.init().useAll().useRouter(routes)
    useStructuredEntityModelStore().model = ONTOLOGY
    await core.router.push({ name: 'entity.list', query: { q: 'jane', from: 'banana-papers/ftm_OLD' } })
    const cardRoute = { name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_NK-7f3a' } }
    const wrapper = mount(EntityCardLinkEntry, {
      global: { plugins: core.plugins },
      props: { entity, property: 'ftm_addressEntity', linked: [address('addr-1', 'Springfield')], project: 'banana-papers', cardRoute }
    })
    expect(wrapper.findComponent({ name: 'RouterLink' }).props('to').query).toEqual({ q: 'jane', from: ['banana-papers/ftm_NK-7f3a'] })
  })

  it('leaves no trail without the route of its card', () => {
    expect(mountEntry().findComponent({ name: 'RouterLink' }).props('to').query.from).toBeUndefined()
  })

  it('shows no ellipsis when every linked entity fits', () => {
    expect(mountEntry().find('.entity-card-link-entry__more').exists()).toBe(false)
  })

  it('uses the family icon of the linked entity', () => {
    const family = ENTITY_MODELS.ftm.families.find(({ name }) => name === 'address')
    expect(mountEntry().findComponent(CardPropertiesEntry).props('icon')).toStrictEqual(family.icon)
  })

  // The links the edges request left out were never loaded: a count, not captions.
  it('counts the links left out after the values', () => {
    expect(mountEntry(undefined, { leftOut: 23 }).find('.entity-card-link-entry__left-out').text()).toBe('+ 23 more')
  })

  it('shows no count when no link was left out', () => {
    expect(mountEntry().find('.entity-card-link-entry__left-out').exists()).toBe(false)
  })

  it('takes the given title over the derived label', () => {
    const wrapper = mountEntry(undefined, { title: 'Employer' })
    expect(wrapper.find('.card-properties-entry__label').text()).toBe('Employer')
  })
})
