import { setActivePinia, createPinia } from 'pinia'

import { elasticsearch } from '@/api/elasticsearch'
import { entitiesIndex, entitySelectionQuery, hitProject } from '@/api/elasticsearch/entities'
import { EntityFilterPath, EntityFilterProject, EntityFilterText } from '@/store/filters/entities'
import { EventBus } from '@/utils/eventBus'

describe('entitiesIndex', () => {
  it('names the entities index of a project', () => {
    expect(entitiesIndex('banana-papers')).toBe('banana-papers.entities')
  })
})

describe('hitProject', () => {
  it('reads the project from the entities index of a hit', () => {
    expect(hitProject({ _index: 'banana-papers.entities' })).toBe('banana-papers')
  })

  it('yields null for a hit outside an entities index', () => {
    expect(hitProject({ _index: 'banana-papers' })).toBeNull()
    expect(hitProject({})).toBeNull()
  })
})

describe('entity filter facets', () => {
  const project = new EntityFilterProject({ name: 'project', key: '_index' })
  const entityType = new EntityFilterText({ name: 'entityType', key: 'entityType' })
  const result = {
    aggregations: {
      entityType: { buckets: { buckets: [{ key: 'Person', doc_count: 3 }] } },
      project: { buckets: { buckets: [{ key: 'banana-papers.entities', doc_count: 2 }] } }
    }
  }

  it('reads the buckets of a facet', () => {
    expect(entityType.facet(result)).toEqual([{ value: 'Person', count: 3 }])
  })

  it('reads the index buckets as project names', () => {
    expect(project.facet(result)).toContainEqual({ value: 'banana-papers', count: 2 })
  })

  it('keeps a selected value without a bucket at zero', () => {
    expect(project.facet(result, ['flowera'])).toContainEqual({ value: 'flowera', count: 0 })
  })

  it('leaves out a bucket that is not an entities index', () => {
    const buckets = [{ key: 'banana-papers.entities', doc_count: 2 }, { key: 'banana-papers', doc_count: 5 }]
    const mixed = { aggregations: { project: { buckets: { buckets } } } }
    expect(project.facet(mixed)).toEqual([{ value: 'banana-papers', count: 2 }])
  })
})

describe('searchEntities', () => {
  let spy

  beforeEach(() => {
    setActivePinia(createPinia())
    spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ hits: { hits: [], total: { value: 0 } } })
  })

  afterEach(() => spy.mockRestore())

  const lastCall = () => spy.mock.calls.at(-1)[0]

  it('sends no request without any index', async () => {
    const result = await elasticsearch.searchEntities({ indices: [] })
    expect(spy).not.toHaveBeenCalled()
    expect(result.hits.hits).toEqual([])
    expect(result.hits.total.value).toBe(0)
  })

  it('suffixes every project with .entities', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers', 'flowera'] })
    expect(lastCall().index).toBe('banana-papers.entities,flowera.entities')
  })

  it('tolerates a project whose entities index does not exist', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'] })
    expect(lastCall().ignore_unavailable).toBe(true)
  })

  it('matches everything when the query is blank', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'], query: '' })
    expect(lastCall().body.query).toEqual({ match_all: {} })
  })

  it('queries propertiesAll when there is a query string', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'], query: 'seryaev' })
    expect(lastCall().body.query.query_string.default_field).toBe('propertiesAll')
    expect(lastCall().body.query.query_string.query).toBe('seryaev')
  })

  it('paginates with from and size', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'], from: 25, perPage: 25 })
    expect(lastCall().body.from).toBe(25)
    expect(lastCall().body.size).toBe(25)
  })

  it('sorts by relevance by default', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'] })
    expect(lastCall().body.sort).toEqual([{ _score: { order: 'desc' } }, { entityId: { order: 'asc' } }])
  })

  // Every hit of a blank query scores the same, so without a tie-breaker elasticsearch may order
  // equal hits differently from one page to the next.
  it('breaks ties on the entity id', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'], sort: { _score: 'asc' } })
    expect(lastCall().body.sort).toEqual([{ _score: { order: 'asc' } }, { entityId: { order: 'asc' } }])
  })

  // An entities index built before the creation date was indexed does not map it: without a type
  // for the missing field, elasticsearch fails the whole search.
  it('sorts on a creation date an older index does not map', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'], sort: { createdAt: 'desc' } })
    expect(lastCall().body.sort).toEqual([{ createdAt: { order: 'desc', unmapped_type: 'date' } }, { entityId: { order: 'asc' } }])
  })

  it('does not repeat the entity id when it is already the sort', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'], sort: { entityId: 'desc' } })
    expect(lastCall().body.sort).toEqual([{ entityId: { order: 'desc' } }])
  })

  // Without a preference, successive pages can be served by different shard replicas, so a
  // tie-broken ordering shifts between pages and a user paging through sees a duplicate or
  // misses an entity entirely.
  it('pins the shard preference so paging stays consistent', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'] })
    expect(lastCall().preference).toBeTruthy()
  })

  // A Person does not hold the city of its address, only the id of the Address entity: matching
  // that id finds the people who live in the searched city.
  it('also matches the entities holding a linked id in a link property', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'], query: 'Greenville', linkedIds: ['addr-1'], linkProperties: ['ftm_addressEntity', 'ftm_owner'] })
    expect(lastCall().body.query).toEqual({
      bool: {
        should: [
          { query_string: { query: 'Greenville', default_field: 'propertiesAll' } },
          {
            bool: {
              should: [
                { terms: { 'properties.ftm_addressEntity': ['addr-1'] } },
                { terms: { 'properties.ftm_owner': ['addr-1'] } }
              ],
              minimum_should_match: 1,
              must_not: [{ terms: { entityType: [] } }],
              boost: 0
            }
          }
        ],
        minimum_should_match: 1
      }
    })
  })

  // An Ownership holds its owner like an Asset does: without the exclusion, searching a company
  // lists the edges it owns through as if they were entities linking to it.
  it('keeps the edge types out of the link clauses', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'], query: 'Northbay', linkedIds: ['co-1'], linkProperties: ['ftm_owner'], edgeTypes: ['Ownership'] })
    expect(lastCall().body.query.bool.should[1].bool.must_not).toEqual([{ terms: { entityType: ['Ownership'] } }])
  })

  // A terms clause scores a constant 1, more than a weak text match: without the zero boost an
  // entity linking to a match could rank above a direct match.
  it('ranks the entities matching through a link after the direct matches', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'], query: 'Greenville', linkedIds: ['addr-1'], linkProperties: ['ftm_addressEntity'] })
    expect(lastCall().body.query.bool.should[1].bool.boost).toBe(0)
  })

  it('keeps the plain text match without a linked id', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'], query: 'Greenville', linkedIds: [], linkProperties: ['ftm_addressEntity'] })
    expect(lastCall().body.query).toEqual({ query_string: { query: 'Greenville', default_field: 'propertiesAll' } })
  })

  it('ignores the linked ids of a blank query', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'], query: '*', linkedIds: ['addr-1'], linkProperties: ['ftm_addressEntity'] })
    expect(lastCall().body.query).toEqual({ match_all: {} })
  })

  it('sorts a named property without an explicit mode', async () => {
    await elasticsearch.searchEntities({ indices: ['banana-papers'], sort: { entityId: 'asc' } })
    const [clause] = lastCall().body.sort
    expect(clause).toEqual({ entityId: { order: 'asc' } })
    expect(clause.entityId.mode).toBeUndefined()
  })
})

describe('searchEntities filters and facets', () => {
  let spy

  beforeEach(() => {
    setActivePinia(createPinia())
    spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ hits: { hits: [], total: { value: 0 } } })
  })

  afterEach(() => spy.mockRestore())

  const lastBody = () => spy.mock.calls.at(-1)[0].body
  const filters = [
    new EntityFilterProject({ name: 'project', key: '_index' }),
    new EntityFilterText({ name: 'entityType', key: 'entityType' })
  ]
  const search = options => elasticsearch.searchEntities({ indices: ['banana-papers', 'flowera'], filters, ...options })

  it('post-filters on the selected entity types', async () => {
    await search({ values: { entityType: ['Person'] } })
    expect(lastBody().post_filter.bool.filter).toContainEqual({ terms: { entityType: ['Person'] } })
  })

  it('post-filters out the excluded entity types', async () => {
    await search({ values: { entityType: ['Person'] }, excludeFilters: ['entityType'] })
    expect(lastBody().post_filter.bool.must_not).toContainEqual({ terms: { entityType: ['Person'] } })
  })

  it('post-filters on the entities index of the selected projects', async () => {
    await search({ values: { project: ['banana-papers'] } })
    expect(lastBody().post_filter.bool.filter).toContainEqual({ terms: { _index: ['banana-papers.entities'] } })
  })

  it('has no post filter without a selection', async () => {
    await search({ values: { entityType: [] } })
    expect(lastBody().post_filter).toBeUndefined()
  })

  it('keeps searching every visible project when a project is selected', async () => {
    await search({ values: { project: ['banana-papers'] } })
    expect(spy.mock.calls.at(-1)[0].index).toBe('banana-papers.entities,flowera.entities')
  })

  it('counts each facet over the whole index unless it is contextualized', async () => {
    await search({})
    expect(lastBody().aggs.entityType.global).toEqual({})
    expect(lastBody().aggs.entityType.aggs.buckets.terms.field).toBe('entityType')
    expect(lastBody().aggs.project.global).toEqual({})
    expect(lastBody().aggs.project.aggs.buckets.terms.field).toBe('_index')
  })

  it('counts no facet when asked not to', async () => {
    await search({ facets: false })
    expect(lastBody().aggs).toBeUndefined()
  })

  it('counts a project bucket per searched project at most', async () => {
    await search({})
    expect(lastBody().aggs.project.aggs.buckets.terms.size).toBe(2)
  })

  it('counts a contextualized facet within the query and the other filter', async () => {
    await search({ values: { project: ['banana-papers'] }, contextualizeFilters: ['entityType'] })
    expect(lastBody().aggs.entityType.filter.bool.filter).toContainEqual({ terms: { _index: ['banana-papers.entities'] } })
    expect(lastBody().aggs.entityType.aggs.buckets.terms.field).toBe('entityType')
  })

  it('counts a contextualized facet within the query when the other filter is empty', async () => {
    await search({ contextualizeFilters: ['project'] })
    expect(lastBody().aggs.project.filter).toEqual({ match_all: {} })
  })

  it('leaves the selection of a facet out of its own counts', async () => {
    await search({ values: { entityType: ['Person'] }, contextualizeFilters: ['entityType'] })
    expect(lastBody().aggs.entityType.filter).toEqual({ match_all: {} })
  })
})

describe('filters without aggregation', () => {
  let spy

  beforeEach(() => {
    setActivePinia(createPinia())
    spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ hits: { hits: [], total: { value: 0 } } })
  })

  afterEach(() => spy.mockRestore())

  const lastBody = () => spy.mock.calls.at(-1)[0].body
  const path = new EntityFilterPath({ name: 'path', key: 'sourceDocuments.dirname' })
  const entityType = new EntityFilterText({ name: 'entityType', key: 'entityType' })
  const filters = [entityType, path]

  it('counts no facet for a filter without aggregation', async () => {
    await elasticsearch.searchEntities({ indices: ['a'], filters, values: { path: ['/data/leak/'] }, contextualizeFilters: ['path'] })
    expect(Object.keys(lastBody().aggs)).toEqual(['entityType'])
    const clause = { terms: { 'sourceDocuments.dirname.tree': ['/data/leak'] } }
    expect(lastBody().post_filter.bool.filter).toContainEqual(clause)
  })

  it('builds the query of the list without one filter', () => {
    const values = { entityType: ['Person'], path: ['/data/leak/'] }
    const selection = entitySelectionQuery({ query: 'jane', filters, values, excludeFilters: [], without: 'path' })
    const queryString = { query_string: { query: 'jane', default_field: 'propertiesAll' } }
    expect(selection).toEqual({ bool: { must: [queryString], filter: [{ terms: { entityType: ['Person'] } }], must_not: [] } })
  })

  it('matches everything for a blank query', () => {
    const selection = entitySelectionQuery({ query: '*', filters, values: {}, excludeFilters: [], without: 'path' })
    expect(selection).toEqual({ bool: { must: [{ match_all: {} }], filter: [], must_not: [] } })
  })

  it('matches the entities found through a link, like the list', () => {
    const links = { linkedIds: ['addr-1'], linkProperties: ['ftm_addressEntity'], edgeTypes: ['Ownership'] }
    const selection = entitySelectionQuery({ query: 'Greenville', filters, values: {}, excludeFilters: [], without: 'path', links })
    const [must] = selection.bool.must
    const [, linked] = must.bool.should
    expect(linked.bool.should).toEqual([{ terms: { 'properties.ftm_addressEntity': ['addr-1'] } }])
    expect(linked.bool.must_not).toEqual([{ terms: { entityType: ['Ownership'] } }])
  })

  it('keeps the excluded values of the other filters out', () => {
    const values = { entityType: ['Person'] }
    const selection = entitySelectionQuery({ query: '', filters, values, excludeFilters: ['entityType'], without: 'path' })
    expect(selection.bool.must_not).toEqual([{ terms: { entityType: ['Person'] } }])
    expect(selection.bool.filter).toEqual([])
  })
})

describe('getEdgesOf', () => {
  let spy

  beforeEach(() => {
    setActivePinia(createPinia())
    spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ hits: { hits: [], total: { value: 0 } } })
  })

  afterEach(() => spy.mockRestore())

  const lastCall = () => spy.mock.calls.at(-1)[0]

  const edgesOf = (options = {}) => elasticsearch.getEdgesOf({
    index: 'banana-papers',
    entityId: 'NK-1',
    type: 'Employment',
    property: 'ftm_employee',
    size: 50,
    searchAfter: 'emp-49',
    ...options
  })

  it('looks in the entities index of the project', async () => {
    await edgesOf()
    expect(lastCall().index).toBe('banana-papers.entities')
  })

  it('keeps the edges of one type holding the entity in one end', async () => {
    await edgesOf()
    expect(lastCall().body.query.bool.filter).toEqual([
      { term: { entityType: 'Employment' } },
      { term: { 'properties.ftm_employee': 'NK-1' } }
    ])
  })

  // The same sort as the top hits of getEdgesTo: the next page starts where the first one stops.
  it('continues after the last edge, by entity id', async () => {
    await edgesOf()
    expect(lastCall().body.sort).toEqual([{ entityId: 'asc' }])
    expect(lastCall().body.search_after).toEqual(['emp-49'])
    expect(lastCall().size).toBe(50)
  })
})

describe('getEntitiesByIds', () => {
  let spy

  beforeEach(() => {
    setActivePinia(createPinia())
    spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ hits: { hits: [], total: { value: 0 } } })
  })

  afterEach(() => spy.mockRestore())

  const lastCall = () => spy.mock.calls.at(-1)[0]

  it('sends no request without any index', async () => {
    const result = await elasticsearch.getEntitiesByIds({ indices: [], entityIds: ['NK-1'] })
    expect(spy).not.toHaveBeenCalled()
    expect(result.hits.hits).toEqual([])
  })

  it('looks the ids up in the entities index of every project', async () => {
    await elasticsearch.getEntitiesByIds({ indices: ['banana-papers', 'flowera'], entityIds: ['NK-1'] })
    expect(lastCall().index).toBe('banana-papers.entities,flowera.entities')
  })

  it('matches the entityId field, not the elasticsearch _id', async () => {
    await elasticsearch.getEntitiesByIds({ indices: ['banana-papers'], entityIds: ['NK-1', 'NK-2'] })
    expect(lastCall().body.query.terms.entityId).toEqual(['NK-1', 'NK-2'])
  })

  it('asks for as many hits as ids', async () => {
    await elasticsearch.getEntitiesByIds({ indices: ['banana-papers'], entityIds: ['NK-1', 'NK-2'] })
    expect(lastCall().size).toBe(2)
  })

  // FtM ids are deterministic: one dataset loaded into two projects gives each id a hit in both.
  // Past elasticsearch's default max_result_window the request is refused with a 400, and every
  // link row of the page would go with it.
  it('never asks for more hits than elasticsearch returns', async () => {
    const entityIds = Array.from({ length: 6000 }, (_, i) => `NK-${i}`)
    await elasticsearch.getEntitiesByIds({ indices: ['banana-papers', 'flowera'], entityIds })
    expect(lastCall().size).toBe(10000)
  })

  it('asks for one hit per id in every project', async () => {
    await elasticsearch.getEntitiesByIds({ indices: ['banana-papers', 'flowera'], entityIds: ['NK-1', 'NK-2'] })
    expect(lastCall().size).toBe(4)
  })

  it('tolerates a project whose entities index does not exist', async () => {
    await elasticsearch.getEntitiesByIds({ indices: ['banana-papers'], entityIds: ['NK-1'] })
    expect(lastCall().ignore_unavailable).toBe(true)
  })
})

describe('getEntityIdsMatching', () => {
  let spy

  beforeEach(() => {
    setActivePinia(createPinia())
    spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ hits: { hits: [], total: { value: 0 } } })
  })

  afterEach(() => spy.mockRestore())

  const lastCall = () => spy.mock.calls.at(-1)[0]

  it('sends no request without any index', async () => {
    const result = await elasticsearch.getEntityIdsMatching({ indices: [], query: 'acme' })
    expect(spy).not.toHaveBeenCalled()
    expect(result.hits.hits).toEqual([])
  })

  it('looks in the entities index of every project', async () => {
    await elasticsearch.getEntityIdsMatching({ indices: ['banana-papers', 'flowera'], query: 'Greenville', size: 1000 })
    expect(lastCall().index).toBe('banana-papers.entities,flowera.entities')
  })

  it('matches the query on propertiesAll, like the list', async () => {
    await elasticsearch.getEntityIdsMatching({ indices: ['banana-papers'], query: ' Greenville ', size: 1000 })
    expect(lastCall().body.query).toEqual({ query_string: { query: 'Greenville', default_field: 'propertiesAll' } })
  })

  it('returns the entity id only, up to the given size', async () => {
    await elasticsearch.getEntityIdsMatching({ indices: ['banana-papers'], query: 'Greenville', size: 1000 })
    expect(lastCall().body._source).toEqual(['entityId'])
    expect(lastCall().size).toBe(1000)
  })

  it('counts no total, since only the ids are read', async () => {
    await elasticsearch.getEntityIdsMatching({ indices: ['banana-papers'], query: 'Greenville', size: 100 })
    expect(lastCall().body.track_total_hits).toBe(false)
  })

  it('tolerates a project whose entities index does not exist', async () => {
    await elasticsearch.getEntityIdsMatching({ indices: ['banana-papers'], query: 'Greenville', size: 1000 })
    expect(lastCall().ignore_unavailable).toBe(true)
  })
})

describe('countEntitySourceDocuments', () => {
  let spy

  beforeEach(() => {
    setActivePinia(createPinia())
    spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ hits: { hits: [], total: { value: 0 } } })
  })

  afterEach(() => spy.mockRestore())

  it('counts the entities holding source documents per project in one request', async () => {
    await elasticsearch.countEntitySourceDocuments({ indices: ['a', 'b'] })
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith({
      index: 'a.entities,b.entities',
      size: 0,
      body: {
        aggs: {
          projects: { terms: { field: '_index', size: 2 } },
          ready: {
            filter: { exists: { field: 'sourceDocuments.dirname' } },
            aggs: { projects: { terms: { field: '_index', size: 2 } } }
          }
        }
      },
      ignore_unavailable: true
    })
  })

  it('sends no request without a project', async () => {
    const result = await elasticsearch.countEntitySourceDocuments({ indices: [] })
    expect(spy).not.toHaveBeenCalled()
    expect(result.hits.total.value).toBe(0)
  })
})

describe('getEdgesTo', () => {
  let spy

  beforeEach(() => {
    setActivePinia(createPinia())
    spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ hits: { hits: [], total: { value: 0 } } })
  })

  afterEach(() => spy.mockRestore())

  const lastCall = () => spy.mock.calls.at(-1)[0]

  const edgesTo = (options = {}) => elasticsearch.getEdgesTo({
    indices: ['banana-papers'],
    entityIds: ['NK-1'],
    types: ['Employment', 'Ownership'],
    properties: ['ftm_employee', 'ftm_employer'],
    sizePerRow: 50,
    ...options
  })

  it('looks in the entities index of every project', async () => {
    await edgesTo({ indices: ['banana-papers', 'flowera'] })
    expect(lastCall().index).toBe('banana-papers.entities,flowera.entities')
  })

  it('counts the edges holding an entity on both ends when asked', async () => {
    await edgesTo({ selfOf: { entityId: 'NK-1', schemata: [{ type: 'Employment', source: 'employee', target: 'employer' }] } })
    expect(lastCall().body.aggs.projects.aggs.selfEdges.filters.filters.Employment.bool.filter).toEqual([
      { term: { entityType: 'Employment' } },
      { term: { 'properties.ftm_employee': 'NK-1' } },
      { term: { 'properties.ftm_employer': 'NK-1' } }
    ])
  })

  it('counts no self-edge unless asked', async () => {
    await edgesTo()
    expect(lastCall().body.aggs.projects.aggs).not.toHaveProperty('selfEdges')
  })

  it('keeps only edge schemata', async () => {
    await edgesTo()
    expect(lastCall().body.query.bool.filter[0].terms.entityType).toEqual(['Employment', 'Ownership'])
  })

  it('matches the ids on any end property', async () => {
    await edgesTo()
    const { should, minimum_should_match: minimum } = lastCall().body.query.bool
    expect(should).toEqual([
      { terms: { 'properties.ftm_employee': ['NK-1'] } },
      { terms: { 'properties.ftm_employer': ['NK-1'] } }
    ])
    expect(minimum).toBe(1)
  })

  it('asks for no top-level hit, since the edges come in the aggregations', async () => {
    await edgesTo()
    expect(lastCall().size).toBe(0)
  })

  // Every edge scores the same: without a sort, which edges an entity keeps past the cap would
  // change from one load to the next.
  // FtM ids repeat across projects: without the project level, the same entity in two projects
  // would share one bucket and its cap. Edge schemata share end properties (`organization` for
  // Directorship and Membership): without the type level, one row could take the cap of another.
  it('caps the edges of each row of each entity in each project, always the same ones', async () => {
    await edgesTo({ indices: ['banana-papers', 'flowera'], entityIds: ['NK-1', 'NK-2'] })
    const bucket = field => ({
      terms: { field, include: ['NK-1', 'NK-2'], size: 2 },
      aggs: {
        types: {
          terms: { field: 'entityType', size: 2 },
          aggs: { edges: { top_hits: { size: 50, sort: [{ entityId: 'asc' }] } } }
        }
      }
    })
    expect(lastCall().body.aggs).toEqual({
      projects: {
        terms: { field: '_index', size: 2 },
        aggs: {
          ftm_employee: bucket('properties.ftm_employee'),
          ftm_employer: bucket('properties.ftm_employer')
        }
      }
    })
  })

  // A terms aggregation of size 0 is refused, and no index at all would search every index of
  // the cluster: nothing to look for means no request.
  it.each([
    ['index', { indices: [] }],
    ['entity id', { entityIds: [] }],
    ['edge schema', { types: [] }]
  ])('sends no request without any %s', async (_, options) => {
    const result = await edgesTo(options)
    expect(spy).not.toHaveBeenCalled()
    expect(result.aggregations.projects.buckets).toEqual([])
  })

  it('tolerates a project whose entities index does not exist', async () => {
    await edgesTo()
    expect(lastCall().ignore_unavailable).toBe(true)
  })
})

describe('getEntityById', () => {
  let spy

  beforeEach(() => {
    setActivePinia(createPinia())
    spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ hits: { hits: [], total: { value: 0 } } })
  })

  afterEach(() => spy.mockRestore())

  const lastCall = () => spy.mock.calls.at(-1)[0]

  it('looks the _id up in the entities index of the project only', async () => {
    await elasticsearch.getEntityById({ project: 'flowera', id: 'ftm_NK-1' })
    expect(lastCall()).toMatchObject({ index: 'flowera.entities', size: 1, ignore_unavailable: true })
    expect(lastCall().body.query).toEqual({ ids: { values: ['ftm_NK-1'] } })
  })
})

describe('the entity requests', () => {
  let spy

  beforeEach(() => {
    spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ hits: { hits: [], total: { value: 0 } } })
  })

  afterEach(() => spy.mockRestore())

  const options = { indices: ['banana-papers'], entityIds: ['NK-1'], types: ['Employment'], index: 'banana-papers', entityId: 'NK-1', type: 'Employment', property: 'ftm_employee', project: 'banana-papers', id: 'ftm_NK-1' }

  const pendingSearch = () => {
    let settle
    const promise = new Promise((resolve) => {
      settle = resolve
    })
    const request = Object.assign(promise, { abort: vi.fn() })
    spy.mockReturnValue(request)
    return { request, resolve: settle }
  }

  it.each(['searchEntities', 'getEntityById', 'getEntityIdsMatching', 'getEdgesTo', 'getEdgesOf', 'getEntitiesByIds', 'countEntitySourceDocuments'])('aborts the search of %s when its signal aborts', async (method) => {
    const { request, resolve } = pendingSearch()
    const controller = new AbortController()
    const call = elasticsearch[method]({ ...options, signal: controller.signal })
    await vi.waitFor(() => expect(spy).toHaveBeenCalled())
    controller.abort()
    expect(request.abort).toHaveBeenCalled()
    resolve({ hits: { hits: [], total: { value: 0 } } })
    await call
  })

  it('does not report an aborted entity request as an http error', async () => {
    let fail
    const promise = new Promise((_resolve, reject) => {
      fail = reject
    })
    const request = Object.assign(promise, { abort: vi.fn(() => fail(new Error('canceled'))) })
    spy.mockReturnValue(request)
    const listener = vi.fn()
    EventBus.on('http::error', listener)
    try {
      const controller = new AbortController()
      const call = elasticsearch.getEdgesTo({ ...options, signal: controller.signal })
      await vi.waitFor(() => expect(spy).toHaveBeenCalled())
      controller.abort()
      await expect(call).rejects.toThrow('canceled')
      expect(listener).not.toHaveBeenCalled()
    }
    finally {
      EventBus.off('http::error', listener)
    }
  })

  it('still reports a failed entity request that was not aborted as an http error', async () => {
    const error = new Error('boom')
    spy.mockRejectedValue(error)
    const listener = vi.fn()
    EventBus.on('http::error', listener)
    try {
      const { signal } = new AbortController()
      await expect(elasticsearch.getEdgesTo({ ...options, signal })).rejects.toThrow('boom')
      expect(listener).toHaveBeenCalledWith(error)
    }
    finally {
      EventBus.off('http::error', listener)
    }
  })

  it('searches with no option at all', async () => {
    await expect(elasticsearch._search()).resolves.toBeDefined()
  })
})
