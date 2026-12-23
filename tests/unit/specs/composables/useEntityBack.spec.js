import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import { elasticsearch } from '@/api/elasticsearch'
import { useEntityBack } from '@/composables/useEntityBack'
import { useEntityStore } from '@/store/modules/entity'

const routes = [
  { name: 'entity.list', path: '/entities', component: { render: () => null } },
  { name: 'entity.view', path: '/entities/:project/:id', component: { render: () => null } }
]

const hit = (id, name, project = 'p') => ({
  _id: id,
  _index: `${project}.entities`,
  _source: { entityId: id, model: 'ftm', entityType: 'Company', properties: { ftm_name: [name] } }
})

describe('useEntityBack', () => {
  afterEach(() => vi.restoreAllMocks())

  const setup = async (query = {}, prepare = () => {}, { listQuery = () => ({ q: 'jane' }) } = {}) => {
    const core = CoreSetup.init().createPinia().useAll().useRouter(routes)
    prepare()
    await core.router.push({ name: 'entity.view', params: { project: 'p', id: 'c' }, query })
    let back
    const Host = defineComponent({
      setup() {
        back = useEntityBack({ listQuery })
        return () => h('div')
      }
    })
    mount(Host, { global: { plugins: core.plugins } })
    await flushPromises()
    return back
  }

  it('goes to the list without a trail', async () => {
    vi.spyOn(elasticsearch, 'getEntityById')
    const { route, label } = await setup({ q: 'jane', tab: 'metadata' })
    expect(route.value).toEqual({ name: 'entity.list', query: { q: 'jane' } })
    expect(label.value).toBe('Back to entities')
    expect(elasticsearch.getEntityById).not.toHaveBeenCalled()
  })

  it('goes back with the list query it is given', async () => {
    const { route } = await setup({ q: 'jane', foo: '1' }, () => {}, { listQuery: () => ({ q: 'john' }) })
    expect(route.value).toEqual({ name: 'entity.list', query: { q: 'john' } })
  })

  it('goes back to the last entity, the rest of the trail kept', async () => {
    vi.spyOn(elasticsearch, 'getEntityById').mockResolvedValue({ hits: { hits: [hit('b', 'Acme Corp')] } })
    const { route } = await setup({ q: 'jane', tab: 'metadata', from: ['p/a', 'p/b'] })
    expect(route.value).toEqual({ name: 'entity.view', params: { project: 'p', id: 'b' }, query: { q: 'jane', from: ['p/a'] } })
  })

  it('leaves no trail key when it goes back to the first entity', async () => {
    vi.spyOn(elasticsearch, 'getEntityById').mockResolvedValue({ hits: { hits: [hit('b', 'Acme Corp')] } })
    const { route } = await setup({ from: 'p/b' })
    expect(route.value.query).not.toHaveProperty('from')
  })

  it('names the entity from the store without a request', async () => {
    const fetch = vi.spyOn(elasticsearch, 'getEntityById')
    const { label, name } = await setup({ from: 'p/b' }, () => {
      useEntityStore().response = { hits: { hits: [hit('b', 'Acme Corp')] } }
    })
    expect(fetch).not.toHaveBeenCalled()
    expect(name.value).toBe('Acme Corp')
    expect(label.value).toBe('Back to Acme Corp')
  })

  it('says Back until the fetched name arrives', async () => {
    let resolveFetch
    vi.spyOn(elasticsearch, 'getEntityById').mockReturnValue(new Promise((resolve) => {
      resolveFetch = resolve
    }))
    const { label } = await setup({ from: 'p/b' })
    expect(label.value).toBe('Back')
    resolveFetch({ hits: { hits: [hit('b', 'Acme Corp')] } })
    await flushPromises()
    expect(label.value).toBe('Back to Acme Corp')
  })

  it('goes to the list when the source cannot be fetched', async () => {
    vi.spyOn(elasticsearch, 'getEntityById').mockRejectedValue(new Error('404'))
    const { route, label } = await setup({ q: 'jane', from: 'p/gone' })
    expect(route.value).toEqual({ name: 'entity.list', query: { q: 'jane' } })
    expect(label.value).toBe('Back to entities')
  })

  it('goes to the list when the source is not found', async () => {
    vi.spyOn(elasticsearch, 'getEntityById').mockResolvedValue({ hits: { hits: [] } })
    const { route } = await setup({ from: 'p/gone' })
    expect(route.value.name).toBe('entity.list')
  })
})
