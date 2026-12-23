import { setActivePinia, createPinia } from 'pinia'

import { UnknownEntityFilterTypeError, edgeTypeBuckets, selfEdgeCounts, useEntityStore } from '@/store/modules/entity'
import { elasticsearch } from '@/api/elasticsearch'
import { EntityFilterCreators, EntityFilterDate } from '@/store/filters/entities'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

const hit = (id, index = 'banana-papers.entities') => ({
  _id: id,
  _index: index,
  _source: { entityId: id.replace('ftm_', ''), model: 'ftm', entityType: 'Person', properties: {} }
})

const response = (hits = [], total = hits.length) => ({ hits: { hits, total: { value: total } } })

describe('useEntityStore', () => {
  let spy

  beforeEach(() => {
    setActivePinia(createPinia())
    spy = vi.spyOn(elasticsearch, 'searchEntities')
    // No ontology unless a test provides one: the link lookup then has nothing to resolve.
    vi.spyOn(useStructuredEntityModelStore(), 'fetchOnce').mockResolvedValue(null)
    vi.spyOn(elasticsearch, 'getEdgesTo').mockResolvedValue(response())
  })

  afterEach(() => vi.restoreAllMocks())

  it('searches every selected project at once', async () => {
    spy.mockResolvedValue(response())
    const store = useEntityStore()
    store.projects = ['banana-papers', 'flowera']
    await store.search()
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls[0][0].indices).toEqual(['banana-papers', 'flowera'])
  })

  it('performs no request when the user has no project', async () => {
    spy.mockResolvedValue(response())
    const store = useEntityStore()
    store.projects = []
    await store.search()
    expect(spy).not.toHaveBeenCalled()
    expect(store.isReady).toBe(true)
    expect(store.hits).toEqual([])
  })

  it('drops a search still in flight once the user has no project', async () => {
    let release
    spy.mockImplementationOnce(() => new Promise((resolve) => {
      release = resolve
    }))
    const store = useEntityStore()
    store.projects = ['banana-papers']
    const stale = store.search()
    await vi.waitFor(() => expect(spy).toHaveBeenCalled())
    store.projects = []
    await store.search()
    release(response([hit('ftm_NK-1')]))
    await stale
    expect(store.hits).toEqual([])
  })

  it('forgets the facets and the links of the previous search once the user has no project', async () => {
    spy.mockResolvedValue({ ...response([hit('ftm_NK-1')]), aggregations: { entityType: { buckets: { buckets: [{ key: 'Person', doc_count: 1 }] } } } })
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    store.linkedHits = [hit('ftm_addr-1')]
    store.edgeHits = [hit('ftm_emp-1')]
    store.edgeTotals = { key: 1 }
    store.projects = []
    await store.search()
    expect(store.facets).toEqual({ entityType: [], project: [], path: [], contentType: [], creationDate: [], language: [], indexingDate: [], extractionLevel: [], createdAt: [], creators: [] })
    expect(store.linkedHits).toEqual([])
    expect(store.edgeHits).toEqual([])
    expect(store.edgeTotals).toEqual({})
  })

  it('exposes the hits with their index', async () => {
    spy.mockResolvedValue(response([hit('ftm_NK-1')]))
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    expect(store.hits[0]._index).toBe('banana-papers.entities')
  })

  it('stores the error and still becomes ready when the search fails', async () => {
    spy.mockRejectedValue(new Error('index_not_found_exception'))
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    expect(store.error).toBeTruthy()
    expect(store.isReady).toBe(true)
    expect(store.hits).toEqual([])
  })

  it('is empty rather than erroring when every index is missing', async () => {
    spy.mockResolvedValue(response([], 0))
    const store = useEntityStore()
    store.projects = ['never-ingested']
    await store.search()
    expect(store.isEmpty).toBe(true)
    expect(store.error).toBeNull()
  })

  it('reports no hits for a page past the end of the results', async () => {
    spy.mockResolvedValue(response([], 12))
    const store = useEntityStore()
    store.projects = ['banana-papers']
    store.from = 2450
    await store.search()
    expect(store.hits).toEqual([])
    expect(store.total).toBe(12)
    expect(store.error).toBeNull()
  })

  // Two searches overlap whenever a user paginates and then changes the sort. Without ordering,
  // the slower first response lands last and the list shows results for a query nobody asked for.
  it('discards a slow response that lands after a newer one', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    let releaseStale
    spy.mockImplementationOnce(() => new Promise((resolve) => {
      releaseStale = () => resolve(response([hit('ftm_STALE')]))
    }))
    spy.mockImplementationOnce(() => Promise.resolve(response([hit('ftm_FRESH')])))
    const stale = store.search()
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1))
    await store.search()
    releaseStale()
    await stale
    expect(store.hits.map(({ _id }) => _id)).toEqual(['ftm_FRESH'])
  })

  it('aborts the previous search when a new one starts', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    spy.mockImplementationOnce(() => new Promise(() => {}))
    spy.mockResolvedValue(response([hit('ftm_FRESH')]))
    store.search()
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1))
    await store.search()
    expect(spy.mock.calls[0][0].signal.aborted).toBe(true)
    expect(spy.mock.calls[1][0].signal.aborted).toBe(false)
    expect(store.error).toBeNull()
  })

  it('aborts the search in flight when the user has no project left', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    let releaseStale
    spy.mockImplementationOnce(() => new Promise((resolve) => {
      releaseStale = () => resolve(response([hit('ftm_STALE')]))
    }))
    const stale = store.search()
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1))
    store.projects = []
    await store.search()
    expect(spy.mock.calls[0][0].signal.aborted).toBe(true)
    releaseStale()
    await stale
    expect(store.hits).toEqual([])
  })

  it('aborts the search in flight on reset', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    let releaseStale
    spy.mockImplementationOnce(() => new Promise((resolve) => {
      releaseStale = () => resolve(response([hit('ftm_STALE')]))
    }))
    const stale = store.search()
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1))
    store.reset()
    expect(spy.mock.calls[0][0].signal.aborted).toBe(true)
    releaseStale()
    await stale
    expect(store.hits).toEqual([])
  })

  it('clears the previous error when a later search succeeds', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    spy.mockRejectedValueOnce(new Error('boom'))
    await store.search()
    expect(store.error).toBeTruthy()
    spy.mockResolvedValue(response([hit('ftm_NK-1')]))
    await store.search()
    expect(store.error).toBeNull()
    expect(store.hits).toHaveLength(1)
  })

  describe('links', () => {
    const ONTOLOGY = {
      types: {
        Person: { name: 'Person', properties: { addressEntity: { label: 'Address', range: 'Address', stub: false } } },
        Address: { name: 'Address', properties: {} }
      }
    }

    const person = (id, addresses, index) => {
      const source = hit(id, index)
      return { ...source, _source: { ...source._source, properties: { ftm_addressEntity: addresses } } }
    }

    const address = (entityId, index = 'banana-papers.entities') => ({
      _id: `ftm_${entityId}`,
      _index: index,
      _source: { entityId, model: 'ftm', entityType: 'Address', properties: { ftm_city: ['Springfield'] } }
    })

    let lookup

    beforeEach(() => {
      const modelStore = useStructuredEntityModelStore()
      modelStore.fetchOnce.mockImplementation(async () => {
        modelStore.model = ONTOLOGY
        return ONTOLOGY
      })
      lookup = vi.spyOn(elasticsearch, 'getEntitiesByIds').mockResolvedValue(response([address('addr-1')]))
    })

    const searched = async (hits) => {
      spy.mockResolvedValue(response(hits))
      const store = useEntityStore()
      store.projects = ['banana-papers', 'flowera']
      await store.search()
      return store
    }

    it('resolves every linked id of the page in one request', async () => {
      await searched([person('ftm_NK-1', ['addr-1']), person('ftm_NK-2', ['addr-2'])])
      expect(lookup).toHaveBeenCalledTimes(1)
      expect(lookup.mock.calls[0][0]).toEqual({ indices: ['banana-papers'], entityIds: ['addr-1', 'addr-2'], signal: spy.mock.calls[0][0].signal })
    })

    it('becomes ready before the links are resolved', async () => {
      lookup.mockReturnValue(new Promise(() => {}))
      spy.mockResolvedValue(response([person('ftm_NK-1', ['addr-1'])]))
      const store = useEntityStore()
      store.projects = ['banana-papers']
      store.search()
      await vi.waitFor(() => expect(lookup).toHaveBeenCalled())
      expect(store.isReady).toBe(true)
      expect(store.hits).toHaveLength(1)
    })

    it('finds a linked entity in the project of the card', async () => {
      const store = await searched([person('ftm_NK-1', ['addr-1'])])
      expect(store.linkedHit('banana-papers', 'addr-1')._source.entityId).toBe('addr-1')
    })

    it('ignores an entity with the same id in another project', async () => {
      lookup.mockResolvedValue(response([address('addr-1', 'flowera.entities')]))
      const store = await searched([person('ftm_NK-1', ['addr-1'])])
      expect(store.linkedHit('banana-papers', 'addr-1')).toBeUndefined()
    })

    it('performs no lookup when no hit links anywhere', async () => {
      await searched([hit('ftm_NK-1')])
      expect(lookup).not.toHaveBeenCalled()
    })

    it('performs no lookup without the ontology', async () => {
      useStructuredEntityModelStore().fetchOnce.mockResolvedValue(null)
      await searched([person('ftm_NK-1', ['addr-1'])])
      expect(lookup).not.toHaveBeenCalled()
    })

    it('drops the links of a search that is no longer the latest', async () => {
      const store = useEntityStore()
      store.projects = ['banana-papers']
      let releaseStale
      lookup.mockImplementationOnce(() => new Promise((resolve) => {
        releaseStale = () => resolve(response([address('addr-stale')]))
      }))
      lookup.mockImplementationOnce(() => Promise.resolve(response([address('addr-fresh')])))
      spy.mockResolvedValueOnce(response([person('ftm_NK-1', ['addr-stale'])]))
      spy.mockResolvedValueOnce(response([person('ftm_NK-2', ['addr-fresh'])]))
      const stale = store.search()
      await vi.waitFor(() => expect(lookup).toHaveBeenCalledTimes(1))
      await store.search()
      releaseStale()
      await stale
      expect(store.linkedHits.map(({ _id }) => _id)).toEqual(['ftm_addr-fresh'])
    })

    it('forgets the links of the previous search when the next page links to nothing', async () => {
      lookup.mockResolvedValue(response([address('addr-1')]))
      const store = await searched([person('ftm_NK-1', ['addr-1'])])
      spy.mockResolvedValue(response([person('ftm_NK-2', [])]))
      await store.search()
      expect(store.linkedHits).toEqual([])
    })

    it('keeps the list and reports no error when the lookup fails', async () => {
      lookup.mockRejectedValue(new Error('boom'))
      const store = await searched([person('ftm_NK-1', ['addr-1'])])
      expect(store.hits).toHaveLength(1)
      expect(store.error).toBeNull()
      expect(store.linkedHits).toEqual([])
    })

    // The cards of the previous page stay on screen until the next one lands: clearing their links
    // up front made every link row vanish, then come back, and an opened linked entity fell back to
    // its raw id meanwhile.
    it('keeps the previous links while the next lookup runs', async () => {
      const store = await searched([person('ftm_NK-1', ['addr-1'])])
      lookup.mockReturnValue(new Promise(() => {}))
      store.search()
      await vi.waitFor(() => expect(lookup).toHaveBeenCalledTimes(2))
      expect(store.linkedHit('banana-papers', 'addr-1')).toBeDefined()
    })

    it('keeps the previous links when the next lookup fails', async () => {
      const store = await searched([person('ftm_NK-1', ['addr-1'])])
      lookup.mockRejectedValue(new Error('boom'))
      await store.search()
      expect(store.linkedHit('banana-papers', 'addr-1')).toBeDefined()
    })

    it('finds an open entity among the hits or the linked hits', async () => {
      const store = await searched([person('ftm_NK-1', ['addr-1'])])
      expect(store.hitById('banana-papers', 'ftm_NK-1')._id).toBe('ftm_NK-1')
      expect(store.hitById('banana-papers', 'ftm_addr-1')._id).toBe('ftm_addr-1')
      expect(store.hitById('flowera', 'ftm_addr-1')).toBeUndefined()
    })
  })

  // A Person card shows the city of its address, but the Person holds only the id of the Address.
  // The list first finds the entities matching the query, then the entities linking to them.
  describe('linked matches', () => {
    const ONTOLOGY = {
      types: {
        Person: { name: 'Person', properties: { addressEntity: { label: 'Address', range: 'Address', stub: false } } },
        Address: { name: 'Address', properties: {} },
        Ownership: { name: 'Ownership', edge: { source: 'owner', target: 'asset' }, properties: {} }
      }
    }

    let matching

    beforeEach(() => {
      const modelStore = useStructuredEntityModelStore()
      modelStore.fetchOnce.mockImplementation(async () => {
        modelStore.model = ONTOLOGY
        return ONTOLOGY
      })
      matching = vi.spyOn(elasticsearch, 'getEntityIdsMatching').mockResolvedValue(response([hit('ftm_addr-1')]))
      vi.spyOn(elasticsearch, 'getEntitiesByIds').mockResolvedValue(response())
      spy.mockResolvedValue(response())
    })

    const searched = async (query) => {
      const store = useEntityStore()
      store.projects = ['banana-papers']
      store.query = query
      await store.search()
      return store
    }

    // The list starts a crossing search without awaiting it: a rejection would go unhandled.
    it('never rejects, even when every request after the hits fails', async () => {
      const linking = { ...hit('ftm_NK-1'), _source: { ...hit('ftm_NK-1')._source, properties: { ftm_addressEntity: ['addr-1'] } } }
      spy.mockResolvedValue(response([linking]))
      matching.mockRejectedValue(new Error('boom'))
      elasticsearch.getEdgesTo.mockRejectedValue(new Error('boom'))
      elasticsearch.getEntitiesByIds.mockRejectedValue(new Error('boom'))
      const store = useEntityStore()
      store.projects = ['banana-papers']
      store.query = 'Greenville'
      await expect(store.search()).resolves.toBeUndefined()
      expect(elasticsearch.getEntitiesByIds).toHaveBeenCalled()
    })

    it('looks the matching ids up first, capped', async () => {
      await searched('Greenville')
      expect(matching).toHaveBeenCalledWith({ indices: ['banana-papers'], query: 'Greenville', size: 100, signal: spy.mock.calls[0][0].signal })
    })

    it('searches the entities linking to the matching ids', async () => {
      await searched('Greenville')
      expect(spy.mock.calls[0][0]).toMatchObject({ query: 'Greenville', linkedIds: ['addr-1'], linkProperties: ['ftm_addressEntity'] })
    })

    it('keeps the links of the last search', async () => {
      const store = await searched('Greenville')
      expect(store.links).toEqual({ linkedIds: ['addr-1'], linkProperties: ['ftm_addressEntity'], edgeTypes: ['Ownership'] })
    })

    it('passes the edge types along with the link properties', async () => {
      await searched('Greenville')
      expect(spy.mock.calls[0][0].edgeTypes).toEqual(['Ownership'])
    })

    it('performs no lookup for a blank query', async () => {
      await searched('*')
      await searched('')
      expect(matching).not.toHaveBeenCalled()
      expect(spy.mock.calls.map(([options]) => options.linkedIds)).toEqual([undefined, undefined])
    })

    // The lookup ids are OR'ed with the whole query: `-acme` would find whatever links to the
    // entities not matching "acme".
    it('performs no lookup for a fielded, negated or boolean query', async () => {
      for (const query of ['-acme', 'entityType:Person', 'acme AND bank', 'NOT acme', '!acme', '(-acme)', 'acme (-bank)']) {
        await searched(query)
      }
      expect(matching).not.toHaveBeenCalled()
    })

    it('still looks up a wildcard, a quoted phrase or a hyphenated name', async () => {
      await searched('acm*')
      await searched('"acme holdings"')
      await searched('Jean-Pierre')
      expect(matching).toHaveBeenCalledTimes(3)
    })

    it('performs no lookup without the ontology', async () => {
      useStructuredEntityModelStore().fetchOnce.mockResolvedValue(null)
      await searched('Greenville')
      expect(matching).not.toHaveBeenCalled()
    })

    it('falls back to the direct search when the lookup fails', async () => {
      matching.mockRejectedValue(new Error('boom'))
      spy.mockResolvedValue(response([hit('ftm_NK-1')]))
      const store = await searched('Greenville')
      expect(spy.mock.calls[0][0].linkedIds).toBeUndefined()
      expect(store.hits).toHaveLength(1)
      expect(store.error).toBeNull()
    })

    it('drops a search whose lookup lands after a newer search', async () => {
      const store = useEntityStore()
      store.projects = ['banana-papers']
      let releaseStale
      matching.mockImplementationOnce(() => new Promise((resolve) => {
        releaseStale = () => resolve(response([hit('ftm_addr-stale')]))
      }))
      spy.mockResolvedValue(response([hit('ftm_FRESH')]))
      store.query = 'stale'
      const stale = store.search()
      await vi.waitFor(() => expect(matching).toHaveBeenCalledTimes(1))
      store.query = 'fresh'
      await store.search()
      releaseStale()
      await stale
      expect(spy).toHaveBeenCalledTimes(1)
      expect(store.hits.map(({ _id }) => _id)).toEqual(['ftm_FRESH'])
      expect(store.isReady).toBe(true)
    })
  })

  describe('reverse links', () => {
    const ONTOLOGY = {
      types: {
        Person: { name: 'Person', properties: { addressEntity: { label: 'Address', range: 'Address', stub: false } } },
        Address: { name: 'Address', properties: {} },
        Company: { name: 'Company', properties: {} },
        Employment: {
          name: 'Employment',
          edge: { source: 'employee', target: 'employer' },
          properties: { employee: { label: 'Employee', range: 'Person' }, employer: { label: 'Employer', range: 'Company' } }
        }
      }
    }

    const entityHit = (entityId, entityType, properties = {}, index = 'banana-papers.entities') => ({
      _id: `ftm_${entityId}`,
      _index: index,
      _source: { entityId, model: 'ftm', entityType, properties }
    })

    const employment = (id, employee, employer, index) => entityHit(id, 'Employment', { ftm_employee: [employee], ftm_employer: [employer] }, index)

    // The edges response: one bucket per project, then per entity id of the page on each end
    // property, then per edge type, each bucket holding the edges of that project and type whose
    // end is that id.
    const edgeBuckets = (byProperty = {}) => {
      const allHits = Object.values(byProperty).flatMap(byId => Object.values(byId).flat())
      const indices = [...new Set(allHits.map(hit => hit._index))]
      const typeBuckets = (hits) => {
        const types = [...new Set(hits.map(hit => hit._source.entityType))]
        return types.map((type) => {
          const ofType = hits.filter(hit => hit._source.entityType === type)
          return { key: type, doc_count: ofType.length, edges: { hits: { hits: ofType } } }
        })
      }
      const idBuckets = (byId, index) => Object.entries(byId).map(([key, hits]) => {
        return { key, types: { buckets: typeBuckets(hits.filter(hit => hit._index === index)) } }
      })
      const project = index => ({
        key: index,
        ...Object.fromEntries(Object.entries(byProperty).map(([property, byId]) => [property, { buckets: idBuckets(byId, index) }]))
      })
      return { ...response(), aggregations: { projects: { buckets: indices.map(project) } } }
    }

    const edgesOf = (id, hits) => edgeBuckets({ ftm_employee: { [id]: hits } })

    const jane = entityHit('NK-1', 'Person', { ftm_name: ['Jane Doe'], ftm_addressEntity: ['addr-1'] })
    const acme = entityHit('co-1', 'Company', { ftm_name: ['Acme Holdings'] })
    const blueRiver = entityHit('co-2', 'Company', { ftm_name: ['Blue River Trading'] })

    let edges
    let lookup

    beforeEach(() => {
      const modelStore = useStructuredEntityModelStore()
      modelStore.fetchOnce.mockImplementation(async () => {
        modelStore.model = ONTOLOGY
        return ONTOLOGY
      })
      edges = elasticsearch.getEdgesTo.mockResolvedValue(edgesOf('NK-1', [employment('job-1', 'NK-1', 'co-1'), employment('job-2', 'NK-1', 'co-2')]))
      lookup = vi.spyOn(elasticsearch, 'getEntitiesByIds').mockResolvedValue(response([acme, blueRiver]))
    })

    const searched = async (hits = [jane]) => {
      spy.mockResolvedValue(response(hits))
      const store = useEntityStore()
      store.projects = ['banana-papers']
      await store.search()
      return store
    }

    it('asks for the edges pointing at the hits, then resolves their far ends with the direct links in one lookup', async () => {
      await searched()
      expect(edges).toHaveBeenCalledTimes(1)
      expect(edges.mock.calls[0][0]).toMatchObject({
        indices: ['banana-papers'],
        entityIds: ['NK-1'],
        types: ['Employment'],
        properties: ['ftm_employee', 'ftm_employer'],
        sizePerRow: 10
      })
      expect(lookup).toHaveBeenCalledTimes(1)
      expect(lookup.mock.calls[0][0].entityIds).toEqual(['addr-1', 'NK-1', 'co-1', 'co-2'])
    })

    it('gives the edge request the signal of the search', async () => {
      await searched()
      expect(edges.mock.calls[0][0].signal).toBe(spy.mock.calls[0][0].signal)
    })

    it('still resolves the direct links when the edge request fails', async () => {
      edges.mockRejectedValue(new Error('boom'))
      const store = await searched()
      expect(lookup).toHaveBeenCalledTimes(1)
      expect(lookup.mock.calls[0][0].entityIds).toEqual(['addr-1'])
      expect(store.edgeHits).toEqual([])
      expect(store.error).toBeNull()
    })

    it('forgets the edges of the previous search when the next edge request fails', async () => {
      const store = await searched()
      edges.mockRejectedValue(new Error('boom'))
      await store.search()
      expect(store.edgeHits).toEqual([])
      expect(store.reverseLinks('banana-papers', 'NK-1')).toEqual([])
    })

    it('forgets the edges of the previous search when the next page has no entity id', async () => {
      const store = await searched()
      spy.mockResolvedValue(response([entityHit(undefined, 'Person')]))
      await store.search()
      expect(store.edgeHits).toEqual([])
      expect(store.reverseLinks('banana-papers', 'NK-1')).toEqual([])
    })

    it('asks for no edge without an edge schema in the ontology', async () => {
      const modelStore = useStructuredEntityModelStore()
      const withoutEdges = { types: { Person: ONTOLOGY.types.Person, Address: ONTOLOGY.types.Address } }
      modelStore.fetchOnce.mockImplementation(async () => {
        modelStore.model = withoutEdges
        return withoutEdges
      })
      await searched()
      expect(edges).not.toHaveBeenCalled()
    })

    it('drops the edges of a search that is no longer the latest', async () => {
      const store = useEntityStore()
      store.projects = ['banana-papers']
      let releaseStale
      edges.mockImplementationOnce(() => new Promise((resolve) => {
        releaseStale = () => resolve(edgesOf('NK-1', [employment('job-stale', 'NK-1', 'co-1')]))
      }))
      edges.mockImplementationOnce(() => Promise.resolve(edgesOf('NK-2', [employment('job-fresh', 'NK-2', 'co-2')])))
      spy.mockResolvedValueOnce(response([jane]))
      spy.mockResolvedValueOnce(response([entityHit('NK-2', 'Person')]))
      const stale = store.search()
      await vi.waitFor(() => expect(edges).toHaveBeenCalledTimes(1))
      await store.search()
      releaseStale()
      await stale
      expect(store.edgeHits.map(({ _id }) => _id)).toEqual(['ftm_job-fresh'])
    })

    it('groups the far ends of a card into rows', async () => {
      const store = await searched()
      expect(store.reverseLinks('banana-papers', 'NK-1')).toEqual([
        { key: 'Employment.employer', edgeType: 'Employment', property: 'employer', linked: [acme, blueRiver], leftOut: 0 }
      ])
    })

    it('lists a far end once when two edges lead to it', async () => {
      edges.mockResolvedValue(edgesOf('NK-1', [employment('job-1', 'NK-1', 'co-1'), employment('job-2', 'NK-1', 'co-1')]))
      const store = await searched()
      expect(store.reverseLinks('banana-papers', 'NK-1')).toEqual([
        { key: 'Employment.employer', edgeType: 'Employment', property: 'employer', linked: [acme], leftOut: 0 }
      ])
    })

    // The cap itself is elasticsearch's, per bucket (see getEdgesTo): the store must read every
    // bucket, so a card next to a very connected one still gets its row.
    it('reads the edges of every card from its own bucket', async () => {
      const hubEdges = Array.from({ length: 10 }, (_, i) => employment(`job-hub-${i}`, `NK-${i + 100}`, 'co-1'))
      edges.mockResolvedValue(edgeBuckets({
        ftm_employee: { 'NK-1': [employment('job-1', 'NK-1', 'co-2')] },
        ftm_employer: { 'co-1': hubEdges }
      }))
      const store = await searched([jane, acme])
      expect(store.edgeHits).toHaveLength(11)
      expect(store.reverseLinks('banana-papers', 'NK-1')).toEqual([
        { key: 'Employment.employer', edgeType: 'Employment', property: 'employer', linked: [blueRiver], leftOut: 0 }
      ])
    })

    // Each edge type sharing an end gets its own bucket, so its own cap: the store reads them all.
    it('reads the edges of every edge type sharing an end', async () => {
      const modelStore = useStructuredEntityModelStore()
      const membership = { name: 'Membership', edge: { source: 'employee', target: 'employer' }, properties: {} }
      modelStore.fetchOnce.mockImplementation(async () => {
        modelStore.model = { types: { ...ONTOLOGY.types, Membership: membership } }
        return modelStore.model
      })
      const job = employment('job-1', 'NK-1', 'co-1')
      const member = entityHit('member-1', 'Membership', { ftm_employee: ['NK-1'], ftm_employer: ['co-2'] })
      edges.mockResolvedValue(edgesOf('NK-1', [job, member]))
      const store = await searched()
      expect(store.edgeHits).toEqual([job, member])
    })

    // A bucket per end property matches every edge type holding that property, as an end or not:
    // Payment holds `employee` here without it being one of its ends.
    it('looks up no end of an edge holding the card in a property that is not one of its ends', async () => {
      const modelStore = useStructuredEntityModelStore()
      const payment = { name: 'Payment', edge: { source: 'payer', target: 'beneficiary' }, properties: { payer: { label: 'Payer', range: 'Person' }, beneficiary: { label: 'Beneficiary', range: 'Company' }, employee: { label: 'Employee', range: 'Person' } } }
      modelStore.fetchOnce.mockImplementation(async () => {
        modelStore.model = { types: { ...ONTOLOGY.types, Payment: payment } }
        return modelStore.model
      })
      const job = employment('job-1', 'NK-1', 'co-1')
      const pay = entityHit('pay-1', 'Payment', { ftm_employee: ['NK-1'], ftm_payer: ['p-9'], ftm_beneficiary: ['co-9'] })
      edges.mockResolvedValue(edgesOf('NK-1', [job, pay]))
      const store = await searched()
      expect(store.edgeHits).toEqual([job])
      expect(lookup.mock.calls[0][0].entityIds).toEqual(['addr-1', 'NK-1', 'co-1'])
    })

    it('asks for no edge when no hit of the page has an entity id', async () => {
      await searched([{ ...jane, _source: { ...jane._source, entityId: undefined } }])
      expect(edges).not.toHaveBeenCalled()
    })

    it('keeps an edge once when it links two cards of the page', async () => {
      const job = employment('job-1', 'NK-1', 'co-1')
      edges.mockResolvedValue(edgeBuckets({ ftm_employee: { 'NK-1': [job] }, ftm_employer: { 'co-1': [job] } }))
      const store = await searched([jane, acme])
      expect(store.edgeHits).toEqual([job])
    })

    it('keeps the same edge once in each project', async () => {
      const job = employment('job-1', 'NK-1', 'co-1')
      const flowera = employment('job-1', 'NK-1', 'co-1', 'flowera.entities')
      edges.mockResolvedValue(edgesOf('NK-1', [job, flowera]))
      const store = await searched()
      expect(store.edgeHits).toEqual([job, flowera])
    })

    // The type bucket counts every edge of the row, while its top_hits holds at most the cap.
    it('counts the edges of a row left out by the cap', async () => {
      const result = edgesOf('NK-1', [employment('job-1', 'NK-1', 'co-1'), employment('job-2', 'NK-1', 'co-2')])
      result.aggregations.projects.buckets[0].ftm_employee.buckets[0].types.buckets[0].doc_count = 25
      edges.mockResolvedValue(result)
      const store = await searched()
      const [row] = store.reverseLinks('banana-papers', 'NK-1')
      expect(row.leftOut).toBe(23)
    })

    it('reads the other end when the card is the target', async () => {
      edges.mockResolvedValue(edgeBuckets({ ftm_employer: { 'co-1': [employment('job-1', 'NK-1', 'co-1')] } }))
      lookup.mockResolvedValue(response([jane]))
      const store = await searched([acme])
      expect(store.reverseLinks('banana-papers', 'co-1')).toEqual([
        { key: 'Employment.employee', edgeType: 'Employment', property: 'employee', linked: [jane], leftOut: 0 }
      ])
    })

    it('uses only the edges and far ends of the card project', async () => {
      edges.mockResolvedValue(edgesOf('NK-1', [employment('job-1', 'NK-1', 'co-1', 'flowera.entities')]))
      const store = await searched()
      expect(store.reverseLinks('banana-papers', 'NK-1')).toEqual([])
    })

    it('gives no row for an edge whose two ends are the card', async () => {
      edges.mockResolvedValue(edgesOf('NK-1', [employment('job-self', 'NK-1', 'NK-1')]))
      const store = await searched()
      expect(store.reverseLinks('banana-papers', 'NK-1')).toEqual([])
    })
  })
})

describe('useEntityStore filters', () => {
  let spy

  const facetResponse = () => ({
    ...response(),
    aggregations: {
      entityType: { buckets: { buckets: [{ key: 'Person', doc_count: 12 }] } },
      project: { buckets: { buckets: [{ key: 'banana-papers.entities', doc_count: 3 }] } }
    }
  })

  beforeEach(() => {
    setActivePinia(createPinia())
    spy = vi.spyOn(elasticsearch, 'searchEntities').mockResolvedValue(facetResponse())
    vi.spyOn(useStructuredEntityModelStore(), 'fetchOnce').mockResolvedValue(null)
    vi.spyOn(elasticsearch, 'getEdgesTo').mockResolvedValue(response())
  })

  afterEach(() => vi.restoreAllMocks())

  it('starts with no selection and no contextualized facet', () => {
    const store = useEntityStore()
    expect(store.values).toEqual({})
    expect(store.excludeFilters).toEqual([])
    expect(store.contextualizeFilters).toEqual([])
    expect(store.facets).toEqual({ entityType: [], project: [], path: [], contentType: [], creationDate: [], language: [], indexingDate: [], extractionLevel: [], createdAt: [], creators: [] })
  })

  it('instantiates the project and entity type filters, in their order', () => {
    const store = useEntityStore()
    const names = store.instantiatedFilters.map(filter => filter.name)
    expect(names).toEqual(['project', 'entityType', 'createdAt', 'creators', 'path', 'contentType', 'creationDate', 'language', 'indexingDate', 'extractionLevel'])
  })

  it('files the creation date and the creator filters under the entity info section', () => {
    const store = useEntityStore()
    const createdAt = store.instantiatedFilters.find(filter => filter.name === 'createdAt')
    const creators = store.instantiatedFilters.find(filter => filter.name === 'creators')
    expect(createdAt).toBeInstanceOf(EntityFilterDate)
    expect(createdAt).toMatchObject({ key: 'createdAt', order: 20, section: 'entityInfo', hideSearch: true })
    expect(createdAt.icon).toBeTruthy()
    expect(creators).toBeInstanceOf(EntityFilterCreators)
    expect(creators).toMatchObject({ key: 'creators', order: 30, section: 'entityInfo', hideSearch: false })
    expect(creators.icon).toBeTruthy()
  })

  it('sends the selection and the contextualized facets with the search', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    store.values = { entityType: ['Person'] }
    store.excludeFilters = ['entityType']
    store.contextualizeFilters = ['project']
    await store.search()
    expect(spy.mock.calls[0][0].filters).toEqual(store.instantiatedFilters)
    expect(spy.mock.calls[0][0].values).toEqual({ entityType: ['Person'] })
    expect(spy.mock.calls[0][0].excludeFilters).toEqual(['entityType'])
    expect(spy.mock.calls[0][0].contextualizeFilters).toEqual(['project'])
  })

  it('reads the facets from the aggregations, naming a project rather than its index', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    expect(store.facets.entityType).toEqual([{ value: 'Person', count: 12 }])
    expect(store.facets.project).toEqual([{ value: 'banana-papers', count: 3 }])
  })

  it('lists a selected value the buckets do not hold with a zero count', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    store.values = { entityType: ['Person', 'Vessel'] }
    await store.search()
    expect(store.facets.entityType).toEqual([{ value: 'Person', count: 12 }, { value: 'Vessel', count: 0 }])
  })

  it('counts a contextualized facet again for another query', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    store.contextualizeFilters = ['entityType']
    await store.search()
    store.query = 'acme'
    await store.search()
    expect(spy.mock.calls.at(-1)[0].facets).toBe(true)
  })

  it('keeps the facets of another query when no facet is contextualized', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    store.query = 'acme'
    await store.search()
    expect(spy.mock.calls.at(-1)[0].facets).toBe(false)
  })

  it('keeps the facets of another query when only the path filter is contextualized', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    store.contextualizeFilters = ['path']
    await store.search()
    store.query = 'acme'
    await store.search()
    expect(spy.mock.calls.at(-1)[0].facets).toBe(false)
  })

  it('does not count the facets again when only the path filter gets contextualized', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    const calls = spy.mock.calls.length
    store.contextualizeFilters = ['path']
    await store.countFacets()
    expect(spy.mock.calls).toHaveLength(calls)
  })

  it('keeps the facets of another selection when no facet is contextualized', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    store.values = { entityType: ['Person'] }
    store.excludeFilters = ['entityType']
    await store.search()
    expect(spy.mock.calls.at(-1)[0].facets).toBe(false)
  })

  it('lists a newly selected value the buckets do not hold with a zero count, without counting again', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    store.values = { entityType: ['Person', 'Vessel'] }
    await store.search()
    expect(spy.mock.calls.at(-1)[0].facets).toBe(false)
    expect(store.facets.entityType).toEqual([{ value: 'Person', count: 12 }, { value: 'Vessel', count: 0 }])
  })

  it('counts only the facets, keeping the hits', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    const previous = store.response
    store.contextualizeFilters = ['entityType']
    await store.countFacets()
    expect(spy.mock.calls.at(-1)[0]).toMatchObject({ perPage: 0, facets: true, contextualizeFilters: ['entityType'] })
    expect(store.response).toBe(previous)
  })

  it('flags the facets while it counts them', async () => {
    let release
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    spy.mockImplementationOnce(() => new Promise((resolve) => {
      release = resolve
    }))
    store.contextualizeFilters = ['entityType']
    const counting = store.countFacets()
    await vi.waitFor(() => expect(store.isCountingFacets).toBe(true))
    release(facetResponse())
    await counting
    expect(store.isCountingFacets).toBe(false)
  })

  it('does not flag the facets on a page turn', async () => {
    let release
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    spy.mockImplementationOnce(() => new Promise((resolve) => {
      release = resolve
    }))
    store.from = 25
    const turning = store.search()
    await vi.waitFor(() => expect(store.isReady).toBe(false))
    expect(store.isCountingFacets).toBe(false)
    release(facetResponse())
    await turning
  })

  it('keeps the facets of the previous page rather than count them again', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    spy.mockResolvedValue({ hits: { hits: [], total: { value: 0 } } })
    store.from = 25
    await store.search()
    expect(spy.mock.calls.at(-1)[0].facets).toBe(false)
    expect(store.facets.entityType).toEqual([{ value: 'Person', count: 12 }])
  })

  it('keeps the previous facets when the search fails', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    await store.search()
    spy.mockRejectedValue(new Error('boom'))
    await store.search()
    expect(store.facets.entityType).toEqual([{ value: 'Person', count: 12 }])
  })

  it('forgets the selection, the contextualized facets and the facets on reset', async () => {
    const store = useEntityStore()
    store.projects = ['banana-papers']
    store.values = { project: ['banana-papers'] }
    store.excludeFilters = ['project']
    store.contextualizeFilters = ['entityType']
    await store.search()
    store.reset()
    expect(store.values).toEqual({})
    expect(store.excludeFilters).toEqual([])
    expect(store.contextualizeFilters).toEqual([])
    expect(store.facets).toEqual({ entityType: [], project: [], path: [], contentType: [], creationDate: [], language: [], indexingDate: [], extractionLevel: [], createdAt: [], creators: [] })
  })

  it('drops a search still in flight on reset', async () => {
    let release
    spy.mockImplementationOnce(() => new Promise((resolve) => {
      release = resolve
    }))
    const store = useEntityStore()
    store.projects = ['banana-papers']
    const stale = store.search()
    await vi.waitFor(() => expect(spy).toHaveBeenCalled())
    store.reset()
    release(facetResponse())
    await stale
    expect(store.response).toBeNull()
    expect(store.facets).toEqual({ entityType: [], project: [], path: [], contentType: [], creationDate: [], language: [], indexingDate: [], extractionLevel: [], createdAt: [], creators: [] })
  })
})

describe('useEntityStore addFilter and removeFilter', () => {
  let spy

  const country = { type: 'EntityFilterText', options: { name: 'country', key: 'properties.ftm_country', order: 20 } }

  beforeEach(() => {
    setActivePinia(createPinia())
    spy = vi.spyOn(elasticsearch, 'searchEntities').mockResolvedValue({
      ...response(),
      aggregations: { country: { buckets: { buckets: [{ key: 'fr', doc_count: 4 }] } } }
    })
    vi.spyOn(useStructuredEntityModelStore(), 'fetchOnce').mockResolvedValue(null)
    vi.spyOn(elasticsearch, 'getEdgesTo').mockResolvedValue(response())
  })

  afterEach(() => vi.restoreAllMocks())

  it('throws on a type that is not an entity filter class, naming it', () => {
    const store = useEntityStore()
    const documentFilter = { ...country, type: 'FilterText' }
    expect(() => store.addFilter(documentFilter)).toThrow(UnknownEntityFilterTypeError)
    expect(() => store.addFilter(documentFilter)).toThrow('FilterText')
    expect(store.filters.map(filter => filter.options.name)).not.toContain('country')
  })

  it('adds a filter declaration and its instance', () => {
    const store = useEntityStore()
    store.addFilter(country)
    expect(store.filters).toContainEqual(country)
    expect(store.instantiatedFilters.map(filter => filter.name)).toContain('country')
  })

  it('adds a filter with an existing name only once', () => {
    const store = useEntityStore()
    store.addFilter(country)
    store.addFilter(country)
    const names = store.filters.map(filter => filter.options.name)
    expect(names.filter(name => name === 'country')).toHaveLength(1)
  })

  it('inserts a filter at the given position', () => {
    const store = useEntityStore()
    store.addFilter({ ...country, position: 0 })
    expect(store.filters[0].options.name).toBe('country')
  })

  it('searches and counts an added filter', async () => {
    const store = useEntityStore()
    store.addFilter(country)
    store.projects = ['banana-papers']
    store.values = { country: ['fr'] }
    await store.search()
    const names = spy.mock.calls[0][0].filters.map(filter => filter.name)
    expect(names).toContain('country')
    expect(store.facets.country).toEqual([{ value: 'fr', count: 4 }])
  })

  it('replaces the selection rather than change it in place when removing a filter', () => {
    const store = useEntityStore()
    store.addFilter(country)
    const selection = { country: ['fr'] }
    store.values = selection
    store.removeFilter('country')
    expect(selection).toHaveProperty('country')
    expect(store.values).not.toHaveProperty('country')
  })

  it('removes a filter with its selection, its exclusion, its contextualization and its facet', async () => {
    const store = useEntityStore()
    store.addFilter(country)
    store.projects = ['banana-papers']
    store.values = { country: ['fr'] }
    store.excludeFilters = ['country']
    store.contextualizeFilters = ['country']
    await store.search()
    store.removeFilter('country')
    expect(store.filters.map(filter => filter.options.name)).not.toContain('country')
    expect(store.values).not.toHaveProperty('country')
    expect(store.excludeFilters).not.toContain('country')
    expect(store.contextualizeFilters).not.toContain('country')
    expect(store.facets).not.toHaveProperty('country')
  })
})

describe('edge buckets', () => {
  const schemaByType = { Employment: { type: 'Employment', source: 'employee', target: 'employer' } }

  it('skips the self-edge count when reading the type buckets', () => {
    const result = { aggregations: { projects: { buckets: [{ key: 'flowera.entities', selfEdges: { buckets: { Employment: { doc_count: 1 } } }, ftm_employee: { buckets: [] } }] } } }
    expect(edgeTypeBuckets(result, schemaByType)).toEqual([])
  })

  it('reads the self-edge count per project and type', () => {
    const result = { aggregations: { projects: { buckets: [{ key: 'flowera.entities', selfEdges: { buckets: { Employment: { doc_count: 2 } } } }] } } }
    expect(selfEdgeCounts(result)).toEqual({ 'flowera.entities': { Employment: 2 } })
    expect(selfEdgeCounts({})).toEqual({})
  })
})
