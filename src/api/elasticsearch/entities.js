import bodybuilder from 'bodybuilder'

import { DEFAULT_QUERY, IGNORE_MISSING_INDEX } from '@/api/elasticsearch/shared'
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

// The facets of the entities list: the filter name, and the field it filters and counts on.
const ENTITY_FACET_FIELDS = Object.freeze({ entityType: 'entityType', project: '_index' })
const ENTITY_FACET_NAMES = Object.keys(ENTITY_FACET_FIELDS)
const MAX_ENTITY_TYPE_BUCKETS = 200

function entityFilterClause(name, values) {
  const field = ENTITY_FACET_FIELDS[name]
  const terms = name === 'project' ? values.map(entitiesIndex) : values
  return { terms: { [field]: terms } }
}

function entityFiltersQuery(filters, names) {
  const selected = names.filter(name => filters[name]?.values?.length)
  if (!selected.length) {
    return null
  }
  const clauseOf = name => entityFilterClause(name, filters[name].values)
  const included = selected.filter(name => !filters[name].exclude).map(clauseOf)
  const excluded = selected.filter(name => filters[name].exclude).map(clauseOf)
  return { bool: { filter: included, must_not: excluded } }
}

// Counted over the whole index unless contextualized. Then within the query and the selection of
// the other facets, never its own: a selected value must not zero the other values of its filter.
function entityFacetAggregation(name, filters, contextualized, size) {
  const aggs = { buckets: { terms: { field: ENTITY_FACET_FIELDS[name], size } } }
  if (!contextualized) {
    return { global: {}, aggs }
  }
  const others = ENTITY_FACET_NAMES.filter(other => other !== name)
  const filter = entityFiltersQuery(filters, others) ?? { match_all: {} }
  return { filter, aggs }
}

// Elasticsearch's default index.max_result_window: a larger `size` is refused with a 400.
const MAX_RESULT_WINDOW = 10000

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
   * @param {Object} [options.filters={}] - The selection per facet (`entityType`, `project`):
   * `{ values: string[], exclude: boolean }`. A project is a name, not an index
   * @param {Object} [options.contextualize={}] - Per facet, whether its counts follow the query and
   * the selection of the other facet instead of spanning the whole index
   * @returns {Promise<Object>} The raw elasticsearch response, with the facet counts under
   * `aggregations.<facet>.buckets.buckets`
   */
  Client.prototype.searchEntities = function ({ indices = [], query = '', from = 0, perPage = 25, sort = null, linkedIds = [], linkProperties = [], edgeTypes = [], filters = {}, contextualize = {} } = {}) {
    const body = bodybuilder().from(from).size(perPage)
    if (isBlankEntityQuery(query)) {
      body.query('match_all', {})
    }
    else if (linkedIds.length && linkProperties.length) {
      // Zero boost: a terms clause scores a constant 1, more than a weak text match, so the
      // entities matching only through a link would otherwise rank above the direct matches.
      // The edges are left out: an Ownership holds an `owner` like an Asset does, so searching a
      // company would otherwise list the edges it owns through.
      const should = linkProperties.map(key => ({ terms: { [`properties.${key}`]: linkedIds } }))
      const links = { bool: { should, minimum_should_match: 1, must_not: [{ terms: { entityType: edgeTypes } }], boost: 0 } }
      body.query('bool', { should: [entityQueryString(query), links], minimum_should_match: 1 })
    }
    else {
      body.query('query_string', entityQueryString(query).query_string)
    }
    // No `mode` on the sort clause: property values are multi-valued, and elasticsearch's default
    // already picks the first value ascending and the last descending, which is alphabetical.
    const [field, order] = sort ? Object.entries(sort)[0] : ['_score', 'desc']
    body.sort(field, order)
    // Every hit of a blank query scores the same: the entity id breaks the ties, so a page holds
    // the same entities on every request.
    if (field !== 'entityId') {
      body.sort('entityId', 'asc')
    }
    // A preference pins the replica set: without it successive pages can be served by different
    // shard copies, and a tie-broken ordering that shifts between pages shows a user the same
    // entity twice or skips one entirely.
    const built = body.build()
    const postFilter = entityFiltersQuery(filters, ENTITY_FACET_NAMES)
    if (postFilter) {
      built.post_filter = postFilter
    }
    const sizes = { entityType: MAX_ENTITY_TYPE_BUCKETS, project: Math.max(indices.length, 1) }
    built.aggs = {}
    for (const name of ENTITY_FACET_NAMES) {
      built.aggs[name] = entityFacetAggregation(name, filters, contextualize[name], sizes[name])
    }
    return this._search({
      index: indices.map(entitiesIndex).join(','),
      body: built,
      preference: PREFERENCE.ENTITIES,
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
   * @returns {Promise<Object>} The raw elasticsearch response
   */
  Client.prototype.getEntityIdsMatching = function ({ indices = [], query = '', size = 0 } = {}) {
    return this._search({
      index: indices.map(entitiesIndex).join(','),
      size,
      body: { _source: ['entityId'], track_total_hits: false, query: entityQueryString(query) },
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
   * @returns {Promise<Object>} The raw elasticsearch response: the edges sit in the `top_hits` of
   *   one bucket per project (`projects`), then per end property, keyed by the property, then per
   *   entity id, then per edge type (`types`)
   */
  Client.prototype.getEdgesTo = function ({ indices = [], entityIds = [], types = [], properties = [], sizePerRow = 0 } = {}) {
    if (!indices.length || !entityIds.length || !types.length) {
      return Promise.resolve({ aggregations: { projects: { buckets: [] } } })
    }
    const should = properties.map(key => ({ terms: { [`properties.${key}`]: entityIds } }))
    const query = { bool: { filter: [{ terms: { entityType: types } }], should, minimum_should_match: 1 } }
    // One bucket per row of a card rather than one capped list for the page: a very connected
    // entity cannot take the edges of the others. Per project first, since FtM ids repeat across
    // projects, and per edge type last, since edge schemata share end properties (`organization`
    // for Directorship and Membership).
    const byType = {
      terms: { field: 'entityType', size: types.length },
      aggs: { edges: { top_hits: { size: sizePerRow, sort: [{ entityId: 'asc' }] } } }
    }
    const byEnd = Object.fromEntries(properties.map(key => [key, {
      terms: { field: `properties.${key}`, include: entityIds, size: entityIds.length },
      aggs: { types: byType }
    }]))
    const aggs = { projects: { terms: { field: '_index', size: indices.length }, aggs: byEnd } }
    return this._search({
      index: indices.map(entitiesIndex).join(','),
      size: 0,
      body: { query, aggs },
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
   * @returns {Promise<Object>} The raw elasticsearch response
   */
  Client.prototype.getEntitiesByIds = function ({ indices = [], entityIds = [] } = {}) {
    if (!indices.length) {
      return Promise.resolve({ hits: { hits: [] } })
    }
    return this._search({
      index: indices.map(entitiesIndex).join(','),
      // One hit per id in every project: FtM ids are deterministic, so one dataset loaded into
      // two projects holds each id twice, and a smaller size would drop a project's own match.
      // Capped at elasticsearch's default max_result_window, past which the request is refused.
      size: Math.min(entityIds.length * indices.length, MAX_RESULT_WINDOW),
      body: { query: { terms: { entityId: entityIds } } },
      ...IGNORE_MISSING_INDEX
    })
  }
}
