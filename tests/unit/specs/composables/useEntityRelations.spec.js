import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import { elasticsearch } from '@/api/elasticsearch'
import { useEntityRelations } from '@/composables/useEntityRelations'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

const ONTOLOGY = {
  types: {
    Person: {
      name: 'Person',
      caption: ['name'],
      properties: {
        name: { label: 'Name', range: null, stub: false },
        addressEntity: { label: 'Address', range: 'Address', stub: false }
      }
    },
    Address: { name: 'Address', caption: ['city'], properties: { city: { label: 'City', range: null, stub: false } } }
  }
}

const person = (entityId, addressId) => ({
  entityId,
  model: 'ftm',
  entityType: 'Person',
  properties: { ftm_name: ['Jane Doe'], ftm_addressEntity: [addressId] }
})

const address = entityId => ({
  _id: `ftm_${entityId}`,
  _index: 'flowera.entities',
  _source: { entityId, model: 'ftm', entityType: 'Address', properties: { ftm_city: ['Greenville'] } }
})

const response = (hits = []) => ({ hits: { hits, total: { value: hits.length } } })

describe('useEntityRelations', () => {
  let fetch

  beforeEach(() => {
    setActivePinia(createPinia())
    useStructuredEntityModelStore().model = ONTOLOGY
    fetch = vi.spyOn(elasticsearch, 'getEntitiesByIds').mockResolvedValue(response([address('addr-1')]))
  })

  afterEach(() => vi.restoreAllMocks())

  it('resolves the direct links in the entity project only', async () => {
    const { linkedHit } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
    await flushPromises()
    expect(fetch).toHaveBeenCalledWith(expect.objectContaining({ indices: ['flowera'], entityIds: ['addr-1'] }))
    expect(linkedHit('addr-1')._source.entityId).toBe('addr-1')
  })

  it('requests nothing when the ontology knows no link', async () => {
    useStructuredEntityModelStore().model = { types: {} }
    const { error } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
    await flushPromises()
    expect(fetch).not.toHaveBeenCalled()
    expect(error.value).toBeNull()
  })

  it('aborts the load of an entity no longer open', async () => {
    fetch.mockReturnValue(new Promise(() => {}))
    const entity = ref(person('NK-1', 'addr-1'))
    useEntityRelations(ref('flowera'), entity)
    await flushPromises()
    entity.value = person('NK-2', 'addr-2')
    await flushPromises()
    expect(fetch.mock.calls[0][0].signal.aborted).toBe(true)
  })

  it('exposes a failed load', async () => {
    fetch.mockRejectedValue(new Error('Bad gateway'))
    const { error, isLoading } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
    await flushPromises()
    expect(error.value.message).toBe('Bad gateway')
    expect(isLoading.value).toBe(false)
  })
})
