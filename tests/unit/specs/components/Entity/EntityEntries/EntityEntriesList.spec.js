import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import VueScrollTo from 'vue-scrollto'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityCard from '@/components/Entity/EntityCard/EntityCard'
import EntityCardPlaceholder from '@/components/Entity/EntityCard/EntityCardPlaceholder'
import EntityEntriesList from '@/components/Entity/EntityEntries/EntityEntriesList'

vi.mock('vue-scrollto', () => ({ default: { scrollTo: vi.fn() } }))

const Empty = defineComponent({ render: () => h('div') })

const routes = [
  {
    name: 'entity.list',
    path: '/entities',
    component: Empty,
    children: [{ name: 'entity.view', path: ':project/:id', component: Empty }]
  }
]

const entry = (id, project) => ({
  hit: {
    _id: id,
    _index: `${project}.entities`,
    _source: { entityId: id, model: 'ftm', entityType: 'Person', properties: { ftm_name: [id] } }
  },
  project,
  to: { name: 'entity.view', params: { project, id } }
})

const ENTRIES = [entry('ftm_NK-1', 'banana-papers'), entry('ftm_NK-1', 'flowera'), entry('ftm_NK-2', 'banana-papers')]

describe('EntityEntriesList.vue', () => {
  let router, entityCardUpdates

  // Counts EntityCard re-renders, to measure what switching the open entity costs
  const countEntityCardUpdates = {
    beforeUpdate() {
      if (this.$.type.__name === 'EntityCard') {
        entityCardUpdates++
      }
    }
  }

  const mountList = async ({ props = {}, slots = {} } = {}) => {
    const core = CoreSetup.init().createPinia().useAll()
    router = createRouter({ history: createMemoryHistory(), routes })
    await router.push({ name: 'entity.list' })
    return mount(EntityEntriesList, {
      global: { plugins: [...core.plugins, router], mixins: [countEntityCardUpdates] },
      props: { entries: ENTRIES, total: 3, perPage: 25, ...props },
      slots
    })
  }

  const openEntity = async (project, id) => {
    await router.push({ name: 'entity.view', params: { project, id } })
    await flushPromises()
  }

  beforeEach(() => {
    entityCardUpdates = 0
    VueScrollTo.scrollTo.mockClear()
    window.matchMedia = vi.fn(() => ({ matches: false }))
  })

  it('passes showCreatedAt to its cards', async () => {
    const cards = (await mountList({ props: { showCreatedAt: true } })).findAllComponents(EntityCard)
    expect(cards.length).toBeGreaterThan(0)
    expect(cards.every(card => card.props('showCreatedAt'))).toBe(true)
  })

  it('renders one card per entry with its entry attributes', async () => {
    const cards = (await mountList()).findAll('.entity-card')
    expect(cards).toHaveLength(3)
    expect(cards[0].attributes('data-entry-project')).toBe('banana-papers')
    expect(cards[0].attributes('data-entry-id')).toBe('ftm_NK-1')
  })

  it('marks only the card of the routed project as active', async () => {
    const wrapper = await mountList()
    await openEntity('flowera', 'ftm_NK-1')
    const active = wrapper.findAll('.item-card--active')
    expect(active).toHaveLength(1)
    expect(active[0].attributes('data-entry-project')).toBe('flowera')
  })

  it('has no active card on the list route', async () => {
    expect((await mountList()).find('.item-card--active').exists()).toBe(false)
  })

  it('scrolls the routed card into view', async () => {
    await mountList()
    await openEntity('flowera', 'ftm_NK-1')
    const [target] = VueScrollTo.scrollTo.mock.calls.at(-1)
    expect(target.matches('[data-entry-project="flowera"][data-entry-id="ftm_NK-1"]')).toBe(true)
  })

  it('scrolls to the routed card once the entries of a deep link arrive', async () => {
    const core = CoreSetup.init().createPinia().useAll()
    router = createRouter({ history: createMemoryHistory(), routes })
    await router.push({ name: 'entity.view', params: { project: 'flowera', id: 'ftm_NK-1' } })
    const wrapper = mount(EntityEntriesList, {
      global: { plugins: [...core.plugins, router] },
      props: { entries: [], loading: true, total: 0, perPage: 25 }
    })
    await wrapper.setProps({ entries: ENTRIES, loading: false, total: 3 })
    await flushPromises()
    const [target] = VueScrollTo.scrollTo.mock.calls.at(-1) ?? []
    expect(target?.matches('[data-entry-project="flowera"][data-entry-id="ftm_NK-1"]')).toBe(true)
  })

  // The route params land in a CSS selector: a quote or a backslash in an id must not break it.
  it('scrolls to a routed card whose id needs escaping in a selector', async () => {
    const odd = entry('ftm_N"K\\1', 'flowera')
    await mountList({ props: { entries: [...ENTRIES, odd] } })
    await openEntity('flowera', 'ftm_N"K\\1')
    const [target] = VueScrollTo.scrollTo.mock.calls.at(-1) ?? []
    expect(target?.dataset.entryId).toBe('ftm_N"K\\1')
  })

  it('re-renders only the cards whose active state changes', async () => {
    await mountList()
    await openEntity('banana-papers', 'ftm_NK-1')
    entityCardUpdates = 0
    await openEntity('banana-papers', 'ftm_NK-2')
    expect(entityCardUpdates).toBe(2)
  })

  it('renders the header pagination with the entity wording', async () => {
    expect((await mountList()).text()).toContain('of 3 entities')
  })

  it('renders placeholders while loading', async () => {
    const wrapper = await mountList({ props: { loading: true } })
    expect(wrapper.findComponent(EntityCardPlaceholder).exists()).toBe(true)
  })

  it('renders the empty text without entries', async () => {
    expect((await mountList({ props: { entries: [] } })).text()).toContain('No entity matches your search')
  })

  it('shows the error in place of the empty message', async () => {
    const text = (await mountList({ props: { entries: [], error: 'boom' } })).text()
    expect(text).toContain('We could not load the entities')
    expect(text).toContain('boom')
    expect(text).not.toContain('No entity matches your search')
  })

  it('announces the error and leaves no empty line without a message', async () => {
    const wrapper = await mountList({ props: { entries: [], error: '' } })
    expect(wrapper.find('.entity-entries-list__error').attributes('role')).toBe('alert')
    expect(wrapper.find('.entity-entries-list__error span').exists()).toBe(false)
  })

  it('renders the end column', async () => {
    const wrapper = await mountList({ slots: { default: '<div class="test-end" />' } })
    expect(wrapper.find('.item-entries-list__end .test-end').exists()).toBe(true)
  })
})
