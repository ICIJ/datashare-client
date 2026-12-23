import bodybuilder from 'bodybuilder'

import { DEFAULT_QUERY, IGNORE_MISSING_INDEX, MAX_RESULT_WINDOW } from '@/api/elasticsearch/shared'
import { ENTITY_FIELD } from '@/enums/entityFields'
import { PAGE_SIZE } from '@/enums/pageSizes'
import { ORDER_BY } from '@/enums/pathTree'
import { straightenQuotes } from '@/utils/luceneQuery'

/**
 * The entities index of a project. The projection `EntitiesIndexRebuilder` writes lives beside
 * the document index rather than inside it, so an entity search never touches documents.
 * @param {string} project - The project name
 * @returns {string} The entities index name
 */
export function entitiesIndex(project) {
  return `${project}.entities`
}

const ENTITIES_INDEX_SUFFIX = entitiesIndex('')

/**
 * The project an entity hit belongs to, read from its own `_index`.
 * @param {Object} hit - An elasticsearch hit
 * @returns {string|null} The project name, or null when the hit is not from an entities index
 */
export function hitProject({ _index: index = '' } = {}) {
  return index.endsWith(ENTITIES_INDEX_SUFFIX) ? index.slice(0, -ENTITIES_INDEX_SUFFIX.length) : null
}

/** Whether an entity search matches everything: a blank query or the wildcard. */
export function isBlankEntityQuery(query = '') {
  const trimmed = query.trim()
  return !trimmed || trimmed === DEFAULT_QUERY
}

// `propertiesAll` is the folding-analyzed copy of every property value, which is why the index
// defines it: it is the only field a free-text entity search should target.
function entityQueryString(query) {
  return { query_string: { query: straightenQuotes(query.trim()), default_field: 'propertiesAll' } }
}

const MATCH_ALL = Object.freeze({ match_all: {} })

const propertyField = key => `properties.${key}`

// Zero boost: a terms clause scores a constant 1, more than a weak text match, so the
// entities matching only through a link would otherwise rank above the direct matches.
// The edges are left out: an Ownership holds an `owner` like an Asset does, so searching a
// company would otherwise list the edges it owns through.
function linksQuery({ linkedIds, linkProperties, edgeTypes = [] }) {
  const should = linkProperties.map(key => ({ terms: { [propertyField(key)]: linkedIds } }))
  const mustNot = [{ terms: { [ENTITY_FIELD.ENTITY_TYPE]: edgeTypes } }]
  return { bool: { should, minimum_should_match: 1, must_not: mustNot, boost: 0 } }
}

function hasLinks({ linkedIds = [], linkProperties = [] }) {
  return linkedIds.length > 0 && linkProperties.length > 0
}

// The free-text query, plus the entities holding one of the linked ids in a link property.
function entityQuery(query, links = {}) {
  if (isBlankEntityQuery(query)) {
    return MATCH_ALL
  }
  if (!hasLinks(links)) {
    return entityQueryString(query)
  }
  const should = [entityQueryString(query), linksQuery(links)]
  return { bool: { should, minimum_should_match: 1 } }
}

// The selection of `filters` as one query: the included values must match, the excluded must not.
function filtersQuery(filters, values, excludeFilters) {
  const selected = filters.filter(filter => values[filter.name]?.length)
  if (!selected.length) {
    return null
  }
  const isExcluded = filter => excludeFilters.includes(filter.name)
  const clauseOf = filter => filter.clause(values[filter.name])
  const includedFilters = selected.filter(filter => !isExcluded(filter))
  const excludedFilters = selected.filter(isExcluded)
  const included = includedFilters.map(clauseOf)
  const excluded = excludedFilters.map(clauseOf)
  return { bool: { filter: included, must_not: excluded } }
}

// A contextualized facet counts within the query and the selection of the other filters, never its
// own: a selected value must not zero the other values of its filter.
function facetContext(filter, filters, values, excludeFilters) {
  const others = filters.filter(other => other !== filter)
  return filtersQuery(others, values, excludeFilters) ?? MATCH_ALL
}

/**
 * The query and the selection of every filter but one, as one query: what the list holds when
 * that filter is left out.
 * @param {Object} options
 * @param {string} [options.query=''] - Free-text query, matched against `propertiesAll`
 * @param {Object} [options.links={}] - The `linkedIds`, `linkProperties` and `edgeTypes` of
 * `searchEntities`, so the entities found through a link match too
 * @param {EntityFilterText[]} options.filters - The entity filter instances
 * @param {Object} options.values - The selected values per filter name
 * @param {string[]} options.excludeFilters - The filters whose values are excluded
 * @param {string} options.without - The name of the filter to leave out
 * @returns {Object} A bool query
 */
export function entitySelectionQuery({ query = '', links, filters, values, excludeFilters, without }) {
  const others = filters.filter(filter => filter.name !== without)
  const selection = filtersQuery(others, values, excludeFilters)
  const { filter = [], must_not: mustNot = [] } = selection?.bool ?? {}
  const must = entityQuery(query, links)
  return { bool: { must: [must], filter, must_not: mustNot } }
}

function facetAggregations({ indices, filters, values, excludeFilters, contextualizeFilters }) {
  const aggregationOf = (filter) => {
    const isContextualized = contextualizeFilters.includes(filter.name)
    const context = isContextualized ? facetContext(filter, filters, values, excludeFilters) : null
    return [filter.name, filter.aggregation(indices, context)]
  }
  const entries = filters.map(aggregationOf)
  const counted = entries.filter(([, aggregation]) => aggregation !== null)
  return Object.fromEntries(counted)
}

function withFilters(body, selection, facets) {
  const aggs = facets ? facetAggregations(selection) : undefined
  const postFilter = filtersQuery(selection.filters, selection.values, selection.excludeFilters)
  if (!postFilter) {
    return { ...body, aggs }
  }
  return { ...body, post_filter: postFilter, aggs }
}

function selfEdgesAggregation({ entityId, schemata }) {
  const filters = schemata.map(({ type, source, target }) => [type, {
    bool: {
      filter: [
        { term: { [ENTITY_FIELD.ENTITY_TYPE]: type } },
        { term: { [propertyField(`ftm_${source}`)]: entityId } },
        { term: { [propertyField(`ftm_${target}`)]: entityId } }
      ]
    }
  }])
  return { filters: { filters: Object.fromEntries(filters) } }
}

// An empty index list would search every index of the cluster, so no request is sent for it.
function noHits() {
  return Promise.resolve({ hits: { hits: [], total: { value: 0 } } })
}

// Search preferences for caching
const PREFERENCE = Object.freeze({
  ENTITIES: 'entities-search'
})

export function entitiesPlugin(Client) {
  /**
   * Searches structured entities across several projects at once.
   *
   * `indices` holds project names, not index names: the `.entities` suffix is applied here so no
   * caller has to know how the projection is named. Missing indices are ignored, because a project
   * that never ingested entities has no entities index and elasticsearch would otherwise fail the
   * whole request and zero out every other project's results.
   *
   * @param {Object} options - Search options
   * @param {string[]} options.indices - Project names to search
   * @param {string} [options.query=''] - Free-text query, matched against `propertiesAll`
   * @param {number} [options.from=0] - Starting offset
   * @param {number} [options.perPage=25] - Page size
   * @param {Object} [options.sort] - A single `{ field: order }` pair
   * @param {string[]} [options.linkedIds=[]] - Ids of entities matching the query: an entity
   * holding one of them in a link property matches too, below the direct matches
   * @param {string[]} [options.linkProperties=[]] - The namespaced link properties, e.g. `ftm_owner`
   * @param {string[]} [options.edgeTypes=[]] - The edge schemata (Ownership), never a match through a
   * link: some share a link property name with an entity schema
   * @param {EntityFilterText[]} [options.filters=[]] - The entity filter instances: each one adds
   * its clause to the post filter and its facet to the aggregations
   * @param {Object} [options.values={}] - The selected values per filter name. A project is a name,
   * not an index
   * @param {string[]} [options.excludeFilters=[]] - The filters whose values are excluded
   * @param {string[]} [options.contextualizeFilters=[]] - The facets whose counts follow the query
   * and the selection of the other filters instead of spanning the whole index
   * @param {boolean} [options.facets=true] - Whether to count the facets. They do not depend on the
   * page, so a page turn can skip them
   * @param {AbortSignal} [options.signal] - Aborts the request
   * @returns {Promise<Object>} The raw elasticsearch response, with the facet counts under
   * `aggregations.<facet>.buckets.buckets`
   */
  Client.prototype.searchEntities = function ({ indices = [], query = '', from = 0, perPage = PAGE_SIZE.DEFAULT, sort = null, linkedIds = [], linkProperties = [], edgeTypes = [], filters = [], values = {}, excludeFilters = [], contextualizeFilters = [], facets = true, signal } = {}) {
    if (!indices.length) {
      return noHits()
    }
    const body = bodybuilder().from(from).size(perPage)
    // No `mode` on the sort clause: property values are multi-valued, and elasticsearch's default
    // already picks the first value ascending and the last descending, which is alphabetical.
    const [field, order] = sort ? Object.entries(sort)[0] : ['_score', ORDER_BY.DESC]
    // An entities index built before the creation date was indexed does not map it, and
    // elasticsearch fails a sort on a field no index maps unless it is given its type.
    body.sort(field, field === ENTITY_FIELD.CREATED_AT ? { order, unmapped_type: 'date' } : order)
    // Every hit of a blank query scores the same: the entity id breaks the ties, so a page holds
    // the same entities on every request.
    if (field !== ENTITY_FIELD.ENTITY_ID) {
      body.sort(ENTITY_FIELD.ENTITY_ID, ORDER_BY.ASC)
    }
    // A preference pins the replica set: without it successive pages can be served by different
    // shard copies, and a tie-broken ordering that shifts between pages shows a user the same
    // entity twice or skips one entirely.
    const selection = { indices, filters, values, excludeFilters, contextualizeFilters }
    const links = { linkedIds, linkProperties, edgeTypes }
    const entityClause = entityQuery(query, links)
    const built = { ...body.build(), query: entityClause }
    return this._search({
      index: indices.map(entitiesIndex).join(','),
      body: withFilters(built, selection, facets),
      preference: PREFERENCE.ENTITIES,
      signal,
      ...IGNORE_MISSING_INDEX
    })
  }

  /**
   * Retrieves one entity by its elasticsearch `_id`, which is only unique within its project.
   * @param {Object} options
   * @param {string} options.project - The project name
   * @param {string} options.id - The entity's `_id` (`<model>_<entityId>`)
   * @param {AbortSignal} [options.signal] - Aborts the request
   * @returns {Promise<Object>} The raw elasticsearch response, holding at most one hit
   */
  Client.prototype.getEntityById = function ({ project, id, signal }) {
    return this._search({
      index: entitiesIndex(project),
      size: 1,
      body: { query: { ids: { values: [id] } } },
      signal,
      ...IGNORE_MISSING_INDEX
    })
  }

  /**
   * The ids of the entities matching a free-text query, for the list to also find the entities
   * linking to them.
   * @param {Object} options
   * @param {string[]} [options.indices=[]] - The project names
   * @param {string} [options.query=''] - Free-text query, matched against `propertiesAll`
   * @param {number} [options.size=0] - How many ids to return at most
   * @param {AbortSignal} [options.signal] - Aborts the request
   * @returns {Promise<Object>} The raw elasticsearch response
   */
  Client.prototype.getEntityIdsMatching = function ({ indices = [], query = '', size = 0, signal } = {}) {
    if (!indices.length) {
      return noHits()
    }
    return this._search({
      index: indices.map(entitiesIndex).join(','),
      size,
      body: { _source: [ENTITY_FIELD.ENTITY_ID], track_total_hits: false, query: entityQueryString(query) },
      signal,
      ...IGNORE_MISSING_INDEX
    })
  }

  /**
   * Counts, per project, the entities holding source documents: the entities indexed before
   * the source documents were stored hold none until their index is rebuilt.
   * @param {Object} options
   * @param {string[]} [options.indices=[]] - The project names
   * @param {AbortSignal} [options.signal] - Aborts the request
   * @returns {Promise<Object>} The raw elasticsearch response: `aggregations.projects.buckets` the
   *   projects holding entities, `aggregations.ready.projects.buckets` the projects holding source
   *   documents, both keyed by index
   */
  Client.prototype.countEntitySourceDocuments = function ({ indices = [], signal } = {}) {
    if (!indices.length) {
      return noHits()
    }
    const projects = { terms: { field: '_index', size: indices.length } }
    const ready = { filter: { exists: { field: 'sourceDocuments.dirname' } }, aggs: { projects } }
    return this._search({
      index: indices.map(entitiesIndex).join(','),
      size: 0,
      body: { aggs: { projects, ready } },
      signal,
      ...IGNORE_MISSING_INDEX
    })
  }

  /**
   * Retrieves the edge entities (an Employment, an Ownership) pointing at any of the given
   * entities: an edge stores both of its ends, the entities it links store neither.
   * @param {Object} options
   * @param {string[]} [options.indices=[]] - The project names
   * @param {string[]} [options.entityIds=[]] - The entity ids an end must hold
   * @param {string[]} [options.types=[]] - The edge schema names
   * @param {string[]} [options.properties=[]] - The namespaced end properties, e.g. `ftm_employee`
   * @param {number} [options.sizePerRow=0] - How many edges to return at most for each project,
   *   entity, end property and edge type
   * @param {Object} [options.selfOf] - `{ entityId, schemata }`: also count, per project and edge
   *   type, the edges holding `entityId` on both of their own ends (`aggregations.projects.buckets[].selfEdges`)
   * @param {AbortSignal} [options.signal] - Aborts the request
   * @returns {Promise<Object>} The raw elasticsearch response: the edges sit in the `top_hits` of
   *   one bucket per project (`projects`), then per end property, keyed by the property, then per
   *   entity id, then per edge type (`types`)
   */
  Client.prototype.getEdgesTo = function ({ indices = [], entityIds = [], types = [], properties = [], sizePerRow = 0, selfOf = null, signal } = {}) {
    if (!indices.length || !entityIds.length || !types.length) {
      return Promise.resolve({ aggregations: { projects: { buckets: [] } } })
    }
    const should = properties.map(key => ({ terms: { [propertyField(key)]: entityIds } }))
    const query = { bool: { filter: [{ terms: { [ENTITY_FIELD.ENTITY_TYPE]: types } }], should, minimum_should_match: 1 } }
    // One bucket per row of a card rather than one capped list for the page: a very connected
    // entity cannot take the edges of the others. Per project first, since FtM ids repeat across
    // projects, and per edge type last, since edge schemata share end properties (`organization`
    // for Directorship and Membership).
    const byType = {
      terms: { field: ENTITY_FIELD.ENTITY_TYPE, size: types.length },
      aggs: { edges: { top_hits: { size: sizePerRow, sort: [{ [ENTITY_FIELD.ENTITY_ID]: ORDER_BY.ASC }] } } }
    }
    const endEntries = properties.map(key => [key, {
      terms: { field: propertyField(key), include: entityIds, size: entityIds.length },
      aggs: { types: byType }
    }])
    const byEnd = Object.fromEntries(endEntries)
    // An edge holding `selfOf.entityId` on both of its own ends sits in two end buckets but links
    // the entity to nothing: counted per type so the panel can leave it out.
    const self = selfOf ? { selfEdges: selfEdgesAggregation(selfOf) } : {}
    const aggs = { projects: { terms: { field: '_index', size: indices.length }, aggs: { ...byEnd, ...self } } }
    return this._search({
      index: indices.map(entitiesIndex).join(','),
      size: 0,
      body: { query, aggs },
      signal,
      ...IGNORE_MISSING_INDEX
    })
  }

  /**
   * Retrieves one page of the edges of one type holding the given entity in one end, in one
   * project: the edges past the cap of `getEdgesTo`, whose `top_hits` cannot page far.
   * @param {Object} options
   * @param {string} options.index - The project name
   * @param {string} options.entityId - The entity id the end must hold
   * @param {string} options.type - The edge schema name
   * @param {string} options.property - The namespaced end property, e.g. `ftm_employee`
   * @param {number} [options.size=0] - How many edges to return at most
   * @param {string} [options.searchAfter] - The entity id of the last edge already loaded
   * @param {AbortSignal} [options.signal] - Aborts the request
   * @returns {Promise<Object>} The raw elasticsearch response
   */
  Client.prototype.getEdgesOf = function ({ index, entityId, type, property, size = 0, searchAfter, signal } = {}) {
    const filter = [{ term: { [ENTITY_FIELD.ENTITY_TYPE]: type } }, { term: { [propertyField(property)]: entityId } }]
    // The sort of the top hits of getEdgesTo: the next page starts where they stop.
    const sort = [{ [ENTITY_FIELD.ENTITY_ID]: ORDER_BY.ASC }]
    const after = searchAfter ? { search_after: [searchAfter] } : {}
    return this._search({
      index: entitiesIndex(index),
      size,
      body: { query: { bool: { filter } }, sort, ...after },
      signal,
      ...IGNORE_MISSING_INDEX
    })
  }

  /**
   * Retrieves the entities with the given ids from the entities index of each project.
   *
   * Matches `entityId` rather than `_id`: a link property holds the bare entity id, and the
   * elasticsearch `_id` adds a model prefix the client should not have to rebuild.
   * @param {Object} options
   * @param {string[]} [options.indices=[]] - The project names
   * @param {string[]} [options.entityIds=[]] - The entity ids to retrieve
   * @param {AbortSignal} [options.signal] - Aborts the request
   * @returns {Promise<Object>} The raw elasticsearch response
   */
  Client.prototype.getEntitiesByIds = function ({ indices = [], entityIds = [], signal } = {}) {
    if (!indices.length) {
      return noHits()
    }
    return this._search({
      index: indices.map(entitiesIndex).join(','),
      // One hit per id in every project: FtM ids are deterministic, so one dataset loaded into
      // two projects holds each id twice, and a smaller size would drop a project's own match.
      // Capped at elasticsearch's default max_result_window, past which the request is refused.
      size: Math.min(entityIds.length * indices.length, MAX_RESULT_WINDOW),
      body: { query: { terms: { [ENTITY_FIELD.ENTITY_ID]: entityIds } } },
      signal,
      ...IGNORE_MISSING_INDEX
    })
  }
}
