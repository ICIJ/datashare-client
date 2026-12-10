import { mount, flushPromises } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityView from '@/views/Entity/EntityView/EntityView'
import EntityTypeBadge from '@/components/Entity/EntityTypeBadge/EntityTypeBadge'
import ProjectButton from '@/components/Project/ProjectButton'
import { elasticsearch } from '@/api/elasticsearch'
import { useEntityStore } from '@/store/modules/entity'

const hit = (id, project, name, source = {}) => ({
  _id: id,
  _index: `${project}.entities`,
  _source: {
    entityId: id.replace('ftm_', ''),
    model: 'ftm',
    entityType: 'Person',
    properties: { ftm_name: [name] },
    ...source
  }
})

const response = (hits = []) => ({ hits: { hits, total: { value: hits.length } } })

// A promise resolved from the test, to hold a fetch in flight.
const deferred = () => {
  const handlers = {}
  const promise = new Promise((resolve, reject) => Object.assign(handlers, { resolve, reject }))
  return { promise, ...handlers }
}

describe('EntityView.vue', () => {
  afterEach(() => vi.restoreAllMocks())

  const mountView = async ({ hits = [], linkedHits = [], project = 'flowera', id = 'ftm_NK-1', fetched = response() } = {}) => {
    const core = CoreSetup.init().createPinia().useAll().useRouterWithoutGuards()
    const store = useEntityStore()
    store.response = response(hits)
    store.linkedHits = linkedHits
    const fetch = vi.spyOn(elasticsearch, 'getEntityById')
    if (fetched instanceof Promise) {
      fetch.mockReturnValue(fetched)
    }
    else {
      fetch.mockResolvedValue(fetched)
    }
    const wrapper = mount(EntityView, { global: { plugins: core.plugins }, props: { project, id } })
    await flushPromises()
    return { wrapper, fetch }
  }

  const caption = wrapper => wrapper.find('.entity-view__caption').text()

  it('does not fetch an entity the list holds', async () => {
    const { wrapper, fetch } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe')] })
    expect(fetch).not.toHaveBeenCalled()
    expect(caption(wrapper)).toBe('Jane Doe')
  })

  it('fetches a deep-linked entity in its project', async () => {
    const { wrapper, fetch } = await mountView({ fetched: response([hit('ftm_NK-1', 'flowera', 'Jane Doe')]) })
    expect(fetch).toHaveBeenCalledWith({ project: 'flowera', id: 'ftm_NK-1', signal: expect.any(AbortSignal) })
    expect(caption(wrapper)).toBe('Jane Doe')
  })

  it('shows the schema and the project', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe')] })
    expect(wrapper.findComponent(EntityTypeBadge).props('entityType')).toBe('Person')
    expect(wrapper.findComponent(ProjectButton).props('project')).toBe('flowera')
  })

  it('shows a placeholder, not the id, while loading', async () => {
    const { wrapper } = await mountView({ fetched: deferred().promise })
    expect(wrapper.find('.entity-view__loading').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('ftm_NK-1')
  })

  it('says the entity cannot be found', async () => {
    const { wrapper } = await mountView()
    expect(wrapper.find('.entity-view__not-found').exists()).toBe(true)
  })

  it('shows the request error message', async () => {
    const { wrapper } = await mountView({ fetched: Promise.reject(new Error('boom')) })
    expect(wrapper.find('.entity-view__error').text()).toContain('boom')
  })

  it('shows an entity the list receives after its fetch failed', async () => {
    const { wrapper } = await mountView({ fetched: Promise.reject(new Error('boom')) })
    useEntityStore().response = response([hit('ftm_NK-1', 'flowera', 'Jane Doe')])
    await flushPromises()
    expect(caption(wrapper)).toBe('Jane Doe')
  })

  it('shows an entity the list receives while its fetch is pending', async () => {
    const { wrapper } = await mountView({ fetched: deferred().promise })
    useEntityStore().response = response([hit('ftm_NK-1', 'flowera', 'Jane Doe')])
    await flushPromises()
    expect(caption(wrapper)).toBe('Jane Doe')
  })

  it('heads the panel with the caption alone', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe')] })
    const heading = wrapper.find('h2')
    expect(heading.text()).toBe('Jane Doe')
    expect(heading.findComponent(EntityTypeBadge).exists()).toBe(false)
    expect(heading.findComponent(ProjectButton).exists()).toBe(false)
  })

  it('lets a long metadata value wrap', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe')] })
    expect(wrapper.find('.entity-view__metadata .text-break').text()).toBe('NK-1')
  })

  it('drops a response that is no longer for the open entity', async () => {
    const first = deferred()
    const { wrapper, fetch } = await mountView({ fetched: first.promise })
    fetch.mockResolvedValue(response([hit('ftm_NK-2', 'flowera', 'John Roe')]))
    await wrapper.setProps({ id: 'ftm_NK-2' })
    await flushPromises()
    first.resolve(response([hit('ftm_NK-1', 'flowera', 'Jane Doe')]))
    await flushPromises()
    expect(caption(wrapper)).toBe('John Roe')
  })

  it('aborts the fetch of an entity no longer open', async () => {
    const { wrapper, fetch } = await mountView({ fetched: deferred().promise })
    await wrapper.setProps({ id: 'ftm_NK-2' })
    await flushPromises()
    expect(fetch.mock.calls[0][0].signal.aborted).toBe(true)
    expect(wrapper.find('.entity-view__error').exists()).toBe(false)
  })

  it('shows an entity of the list right after leaving one still loading', async () => {
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-2', 'flowera', 'John Roe')], fetched: deferred().promise })
    await wrapper.setProps({ id: 'ftm_NK-2' })
    await flushPromises()
    expect(caption(wrapper)).toBe('John Roe')
  })

  it('lists the entity id, model, model versions and type', async () => {
    const source = { modelVersions: ['4.10.2'] }
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe', source)] })
    const metadata = wrapper.find('.entity-view__metadata').text()
    expect(metadata).toContain('NK-1')
    expect(metadata).toContain('FollowTheMoney')
    expect(metadata).toContain('4.10.2')
    expect(metadata).toContain('Person')
  })

  it('accepts a single model version string', async () => {
    const source = { modelVersions: '4.10.2' }
    const { wrapper } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe', source)] })
    expect(wrapper.find('.entity-view__metadata').text()).toContain('4.10.2')
  })

  // A page crossing replaces the list before the route names the new entity, and a card clicked
  // meanwhile can belong to a page the list then leaves.
  it('keeps the open entity on screen when it leaves the list', async () => {
    const { wrapper, fetch } = await mountView({ hits: [hit('ftm_NK-1', 'flowera', 'Jane Doe')] })
    useEntityStore().response = response([hit('ftm_NK-2', 'flowera', 'John Roe')])
    await flushPromises()
    expect(caption(wrapper)).toBe('Jane Doe')
    expect(wrapper.find('.entity-view__not-found').exists()).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })
})
