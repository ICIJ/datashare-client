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
    Address: { name: 'Address', caption: ['city'], properties: { city: { label: 'City', range: null, stub: false } } },
    Company: { name: 'Company', caption: ['name'], properties: { name: { label: 'Name', range: null, stub: false } } },
    Employment: {
      name: 'Employment',
      caption: ['role'],
      edge: { source: 'employee', target: 'employer' },
      properties: {
        employee: { label: 'Employee', range: 'Person', stub: false },
        employer: { label: 'Employer', range: 'Company', stub: false },
        role: { label: 'Role', range: null, stub: false }
      }
    }
  }
}

const company = entityId => ({
  _id: `ftm_${entityId}`,
  _index: 'flowera.entities',
  _source: { entityId, model: 'ftm', entityType: 'Company', properties: { ftm_name: [`Company ${entityId}`] } }
})

const employment = (entityId, companyId) => ({
  _id: `ftm_${entityId}`,
  _index: 'flowera.entities',
  _source: { entityId, model: 'ftm', entityType: 'Employment', properties: { ftm_employee: ['NK-1'], ftm_employer: [companyId], ftm_role: ['Director'] } }
})

// The aggregation getEdgesTo returns: per project, per end property, per entity id, per edge type.
// With `employerHits` or `employerCount`, NK-1 also sits on the employer end; `self` is the count of
// edges holding it on both ends.
const typeBucket = (hits, docCount) => ({ key: 'NK-1', types: { buckets: [{ key: 'Employment', doc_count: docCount, edges: { hits: { hits } } }] } })
const edges = (hits = [], docCount = hits.length, { employerHits = [], employerCount = employerHits.length, self = 0 } = {}) => ({
  aggregations: {
    projects: {
      buckets: [{
        key: 'flowera.entities',
        ftm_employee: { buckets: [typeBucket(hits, docCount)] },
        ftm_employer: { buckets: employerCount ? [typeBucket(employerHits, employerCount)] : [] },
        selfEdges: { buckets: { Employment: { doc_count: self } } }
      }]
    }
  }
})

const selfEmployment = entityId => ({
  _id: `ftm_${entityId}`,
  _index: 'flowera.entities',
  _source: { entityId, model: 'ftm', entityType: 'Employment', properties: { ftm_employee: ['NK-1'], ftm_employer: ['NK-1'] } }
})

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
  let fetch, fetchEdges

  beforeEach(() => {
    setActivePinia(createPinia())
    useStructuredEntityModelStore().model = ONTOLOGY
    fetch = vi.spyOn(elasticsearch, 'getEntitiesByIds').mockResolvedValue(response([address('addr-1')]))
    fetchEdges = vi.spyOn(elasticsearch, 'getEdgesTo').mockResolvedValue(edges())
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

  describe('through edges', () => {
    beforeEach(() => {
      fetch.mockImplementation(({ entityIds }) => Promise.resolve(response(entityIds.map(id => (id.startsWith('co') ? company(id) : address(id))))))
    })

    it('requests the edges in the entity project only', async () => {
      useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
      await flushPromises()
      expect(fetchEdges).toHaveBeenCalledWith(expect.objectContaining({ indices: ['flowera'], entityIds: ['NK-1'], types: ['Employment'], sizePerRow: 50 }))
    })

    it('keeps the links when the edges fail', async () => {
      fetchEdges.mockRejectedValue(new Error('Bad gateway'))
      const { error, linkedHit } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
      await flushPromises()
      expect(error.value.message).toBe('Bad gateway')
      expect(linkedHit('addr-1')._source.entityId).toBe('addr-1')
    })

    it('keeps the links and the edge rows when the far ends fail', async () => {
      fetchEdges.mockResolvedValue(edges([employment('emp-1', 'co-1')]))
      fetch.mockImplementation(({ entityIds }) => (entityIds.includes('co-1') ? Promise.reject(new Error('Bad gateway')) : Promise.resolve(response([address('addr-1')]))))
      const { edgeRows, error, linkedHit } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
      await flushPromises()
      expect(error.value.message).toBe('Bad gateway')
      expect(linkedHit('addr-1')._source.entityId).toBe('addr-1')
      expect(edgeRows.value.map(row => row.farId)).toEqual(['co-1'])
    })

    it('fetches a far end once when a link already holds it', async () => {
      fetchEdges.mockResolvedValue(edges([employment('emp-1', 'co-1')]))
      const { linkedHit } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'co-1')))
      await flushPromises()
      expect(fetch).toHaveBeenCalledTimes(1)
      expect(linkedHit('co-1')._source.entityId).toBe('co-1')
    })

    it('lists one row per edge with its far end', async () => {
      fetchEdges.mockResolvedValue(edges([employment('emp-1', 'co-1'), employment('emp-2', 'co-2')]))
      const { edgeRows, linkedHit } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
      await flushPromises()
      expect(edgeRows.value.map(row => [row.edgeType, row.property, row.farId])).toEqual([['Employment', 'employer', 'co-1'], ['Employment', 'employer', 'co-2']])
      expect(linkedHit('co-2')._source.entityId).toBe('co-2')
    })

    it('counts the links and every edge, capped or not', async () => {
      const read = Array.from({ length: 50 }, (_, position) => employment(`emp-${position}`, 'co-1'))
      fetchEdges.mockResolvedValue(edges(read, 60))
      const { count } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
      expect(count.value).toBeNull()
      await flushPromises()
      expect(count.value).toBe(61)
    })

    it('shows no count when the edges fail', async () => {
      fetchEdges.mockRejectedValue(new Error('Bad gateway'))
      const { count } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
      await flushPromises()
      expect(count.value).toBeNull()
    })

    it('ignores an edge holding the entity in a property that is not one of its ends', async () => {
      useStructuredEntityModelStore().model = {
        ...ONTOLOGY,
        types: {
          ...ONTOLOGY.types,
          // Payment holds `employee` without it being one of its ends, as the live Payment holds `contract`.
          Payment: {
            name: 'Payment',
            caption: [],
            edge: { source: 'payer', target: 'beneficiary' },
            properties: {
              payer: { label: 'Payer', range: 'Person', stub: false },
              beneficiary: { label: 'Beneficiary', range: 'Company', stub: false },
              employee: { label: 'Employee', range: 'Person', stub: false }
            }
          }
        }
      }
      const payment = { _id: 'ftm_pay-1', _index: 'flowera.entities', _source: { entityId: 'pay-1', model: 'ftm', entityType: 'Payment', properties: { ftm_employee: ['NK-1'], ftm_payer: ['p-9'], ftm_beneficiary: ['co-9'] } } }
      fetchEdges.mockResolvedValue({
        aggregations: {
          projects: {
            buckets: [{
              key: 'flowera.entities',
              ftm_employee: {
                buckets: [{
                  key: 'NK-1',
                  types: {
                    buckets: [
                      { key: 'Employment', doc_count: 1, edges: { hits: { hits: [employment('emp-1', 'co-1')] } } },
                      { key: 'Payment', doc_count: 40, edges: { hits: { hits: [payment] } } }
                    ]
                  }
                }]
              }
            }]
          }
        }
      })
      const { edgeRows, count } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
      await flushPromises()
      expect(edgeRows.value.map(row => row.edgeType)).toEqual(['Employment'])
      expect(count.value).toBe(2)
    })

    it('asks for the edges holding the entity on both ends', async () => {
      useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
      await flushPromises()
      expect(fetchEdges).toHaveBeenCalledWith(expect.objectContaining({ selfOf: { entityId: 'NK-1', schemata: [{ type: 'Employment', source: 'employee', target: 'employer' }] } }))
    })

    it('counts no edge holding the entity on both ends', async () => {
      const self = selfEmployment('emp-self')
      fetchEdges.mockResolvedValue(edges([employment('emp-1', 'co-1'), self], 2, { employerHits: [self], self: 1 }))
      const { count, edgeRows } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
      await flushPromises()
      // The address link and the one edge to a company, not 4.
      expect(count.value).toBe(2)
      expect(edgeRows.value.map(row => row.farId)).toEqual(['co-1'])
    })

    it('leaves the edges holding the entity on both ends out of "+ N more"', async () => {
      const read = Array.from({ length: 50 }, (_, position) => employment(`emp-${position}`, 'co-1'))
      const selves = ['emp-x', 'emp-y', 'emp-z'].map(selfEmployment)
      fetchEdges.mockResolvedValue(edges(read, 60, { employerHits: selves, self: 3 }))
      const { count, edgeRows } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
      await flushPromises()
      // 1 link + (60 - 3) on the employee end + (3 - 3) on the employer end.
      expect(count.value).toBe(58)
      expect(edgeRows.value.filter(row => row.leftOut)).toEqual([expect.objectContaining({ property: 'employer', leftOut: 7 })])
    })

    it('counts the edges past the cap', async () => {
      const read = Array.from({ length: 50 }, (_, position) => employment(`emp-${position}`, 'co-1'))
      fetchEdges.mockResolvedValue(edges(read, 60))
      const { edgeRows } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
      await flushPromises()
      expect(edgeRows.value.filter(row => row.leftOut)).toEqual([expect.objectContaining({ edgeType: 'Employment', property: 'employer', leftOut: 10 })])
    })

    describe('past the cap', () => {
      let fetchMore

      // Zero-padded, so the ids sort like the edges they stand for.
      const employments = (from, to, companyId = 'co-1') => Array.from({ length: to - from }, (_, i) => employment(`emp-${String(from + i).padStart(3, '0')}`, companyId))
      const page = hits => ({ hits: { hits } })
      const moreRow = edgeRows => edgeRows.value.find(row => row.leftOut)
      const edgeKeys = edgeRows => edgeRows.value.filter(row => !row.leftOut).map(row => row.key)

      beforeEach(() => {
        fetchEdges.mockImplementation(() => Promise.resolve(edges(employments(0, 50), fetchEdges.total ?? 60)))
        fetchMore = vi.spyOn(elasticsearch, 'getEdgesOf').mockResolvedValue(page(employments(50, 60, 'co-2')))
      })

      it('keeps the end and the last edge on the "+ N more" item', async () => {
        const { edgeRows } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
        await flushPromises()
        expect(moreRow(edgeRows)).toEqual(expect.objectContaining({ nearProperty: 'ftm_employee', after: 'emp-049', leftOut: 10, loading: false }))
      })

      it('loads the next page of a capped relation', async () => {
        const { edgeRows, linkedHit, loadMore } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
        await flushPromises()
        await loadMore(moreRow(edgeRows))
        expect(fetchMore).toHaveBeenCalledWith(expect.objectContaining({ index: 'flowera', entityId: 'NK-1', type: 'Employment', property: 'ftm_employee', size: 10, searchAfter: 'emp-049' }))
        expect(edgeKeys(edgeRows)).toHaveLength(60)
        expect(moreRow(edgeRows)).toBeUndefined()
        expect(linkedHit('co-2')._source.entityId).toBe('co-2')
      })

      it('keeps the "+ N more" item until the last page', async () => {
        fetchEdges.total = 130
        fetchMore.mockResolvedValue(page(employments(50, 100)))
        const { edgeRows, loadMore } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
        await flushPromises()
        await loadMore(moreRow(edgeRows))
        expect(fetchMore).toHaveBeenCalledWith(expect.objectContaining({ size: 50 }))
        expect(edgeKeys(edgeRows)).toHaveLength(100)
        expect(moreRow(edgeRows)).toEqual(expect.objectContaining({ leftOut: 30, after: 'emp-099', loading: false }))
        expect(edgeRows.value.at(-1)).toBe(moreRow(edgeRows))
      })

      // It links the entity to nothing: it is not one of the edges left out.
      it('does not count an edge holding the entity on both ends as loaded', async () => {
        fetchEdges.total = 130
        const self = { ...employment('emp-050', 'NK-1'), _id: 'ftm_emp-050' }
        fetchMore.mockResolvedValue(page([self, ...employments(51, 100)]))
        const { edgeRows, loadMore } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
        await flushPromises()
        await loadMore(moreRow(edgeRows))
        expect(edgeKeys(edgeRows)).toHaveLength(99)
        expect(moreRow(edgeRows)).toEqual(expect.objectContaining({ leftOut: 31, after: 'emp-099' }))
      })

      it('fetches a page once on a double click', async () => {
        const { edgeRows, loadMore } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
        await flushPromises()
        const first = loadMore(moreRow(edgeRows))
        const second = loadMore(moreRow(edgeRows))
        await Promise.all([first, second])
        expect(fetchMore).toHaveBeenCalledTimes(1)
        expect(edgeKeys(edgeRows)).toHaveLength(60)
      })

      it('drops a page that lands after another entity opens', async () => {
        let settle
        fetchMore.mockReturnValue(new Promise((resolve) => {
          settle = resolve
        }))
        const entity = ref(person('NK-1', 'addr-1'))
        const { edgeRows, loadMore } = useEntityRelations(ref('flowera'), entity)
        await flushPromises()
        const loading = loadMore(moreRow(edgeRows))
        entity.value = person('NK-2', 'addr-2')
        await flushPromises()
        settle(page(employments(50, 60, 'co-2')))
        await loading
        await flushPromises()
        expect(edgeKeys(edgeRows).some(key => key.startsWith('ftm_emp-05'))).toBe(false)
      })

      it('keeps the rows and the item when a page fails', async () => {
        fetchMore.mockRejectedValue(new Error('Bad gateway'))
        const { edgeRows, loadMore } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
        await flushPromises()
        await expect(loadMore(moreRow(edgeRows))).rejects.toThrow('Bad gateway')
        expect(edgeKeys(edgeRows)).toHaveLength(50)
        expect(moreRow(edgeRows)).toEqual(expect.objectContaining({ leftOut: 10, loading: false }))
      })

      it('does not fetch a far end already resolved', async () => {
        fetchMore.mockResolvedValue(page(employments(50, 60, 'co-1')))
        const { edgeRows, loadMore } = useEntityRelations(ref('flowera'), ref(person('NK-1', 'addr-1')))
        await flushPromises()
        fetch.mockClear()
        await loadMore(moreRow(edgeRows))
        expect(fetch).not.toHaveBeenCalled()
      })
    })
  })
})
