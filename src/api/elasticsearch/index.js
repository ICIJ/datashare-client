import isEqual from 'lodash/isEqual'
import replace from 'lodash/replace'
import maxBy from 'lodash/maxBy'
import bodybuilder from 'bodybuilder'
import { getCookie } from 'tiny-cookie'

import { Client, Transport } from '@/api/elasticsearchClient'

import { getPairedDimension, getPairedDimensions } from '@/store/filters/pairedDimensions'
import { EventBus } from '@/utils/eventBus'
import { SEARCH_OPERATORS } from '@/enums/searchOperators'
import { straightenQuotes } from '@/utils/luceneQuery'
import settings from '@/utils/settings'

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

// Elasticsearch's default index.max_result_window: a larger `size` is refused with a 400.
const MAX_RESULT_WINDOW = 10000

// Content fields to exclude from search results (large text fields)
const CONTENT_FIELDS = ['content', 'content_translated']

// Default query when none is provided
const DEFAULT_QUERY = '*'

// Search preferences for caching
const PREFERENCE = Object.freeze({
  DOCUMENTS_COUNT: 'project-documents-count',
  TAGS_COUNT: 'project-tags-count',
  COUNT_BY_PROJECT: 'count-by-project',
  MAX_EXTRACTION_DATE: 'max-extraction-date-by-project',
  ENTITIES: 'entities-search'
})

// Project statistics span projects whose index may not exist yet: elasticsearch
// rejects the whole request when any named index is missing, which would zero out
// the figures of every other project (icij/datashare#2384).
const IGNORE_MISSING_INDEX = Object.freeze({ ignore_unavailable: true })

// Caps how far into long fields the highlighter analyzes, preventing shard
// failures on docs whose content exceeds the index's
// `index.highlight.max_analyzed_offset` limit (default 1,000,000).
const HIGHLIGHT_MAX_OFFSET = 999999

const HIGHLIGHT_FIELDS = Object.freeze({
  'content': {
    fragment_size: 280,
    number_of_fragments: 2,
    pre_tags: ['<mark>'],
    post_tags: ['</mark>']
  },
  'content_translated.content': {
    fragment_size: 280,
    number_of_fragments: 2,
    pre_tags: ['<mark>'],
    post_tags: ['</mark>']
  }
})

/**
 * Highlight configuration for search results. OpenSearch names the offset
 * option `max_analyzer_offset` and rejects the Elasticsearch spelling with a
 * 400 (icij/datashare#2383), even though both share the index setting name.
 * @param {boolean} [isOpenSearch=false] - Whether the index is an OpenSearch distribution
 * @returns {Object} The highlight option for the search body
 */
function highlightConfig(isOpenSearch = false) {
  const offsetField = isOpenSearch ? 'max_analyzer_offset' : 'max_analyzed_offset'
  return { [offsetField]: HIGHLIGHT_MAX_OFFSET, fields: HIGHLIGHT_FIELDS }
}

/**
 * Normalizes a query string, returning the default query for empty values.
 * @param {string} query - The query string to normalize
 * @returns {string} The normalized query
 */
function normalizeQuery(query) {
  return [null, undefined, ''].includes(query) ? DEFAULT_QUERY : query
}

/**
 * Emits an error event and re-throws the error.
 * @param {Error} error - The error to handle
 */
function handleSearchError(error) {
  EventBus.emit('http::error', error)
  throw error
}

/**
 * Forwards an AbortSignal to an in-flight transport request so a superseded or
 * cancelled search stops promptly instead of finishing its long-poll. Returns a
 * teardown that detaches the listener once the request has settled.
 * @param {Promise} request - The transport request promise (exposes `.abort`).
 * @param {AbortSignal} [signal]
 * @returns {Function} Detaches the abort listener.
 */
function forwardAbortSignal(request, signal) {
  const abortRequest = () => request.abort?.()
  if (!signal) {
    return () => {}
  }
  // Already cancelled: abort immediately, nothing left to listen for.
  if (signal.aborted) {
    abortRequest()
    return () => {}
  }
  signal.addEventListener('abort', abortRequest)
  return () => signal.removeEventListener('abort', abortRequest)
}

/**
 * Emits the global search error for genuine failures only. A request the caller
 * has already cancelled must not raise a user-facing error (e.g. the 401
 * "logged out" toast) for a result that will be discarded.
 * @param {Error} error
 * @param {AbortSignal} [signal]
 */
function emitSearchErrorUnlessAborted(error, signal) {
  if (!signal?.aborted) {
    EventBus.emit('http::error', error)
  }
}

/**
 * Awaits an async-search transport request with cancellation wired in: the
 * signal aborts the in-flight request, and only genuine failures surface.
 * @param {Promise} request - The transport request promise (exposes `.abort`).
 * @param {AbortSignal} [signal]
 * @returns {Promise<Object>} The response body.
 */
async function abortableSearchRequest(request, signal) {
  const stopForwardingAbort = forwardAbortSignal(request, signal)
  try {
    return await request
  }
  catch (error) {
    emitSearchErrorUnlessAborted(error, signal)
    throw error
  }
  finally {
    stopForwardingAbort()
  }
}

function isFilterIncludedWithValues(filter) {
  return filter.hasValues() && !filter.excluded && !filter.forceExclude
}

function isFilterExcludedWithValues(filter) {
  return (filter.excluded || filter.forceExclude) && filter.hasValues()
}

/**
 * Custom API plugin for Datashare extending the Elasticsearch client.
 * @see https://www.elastic.co/guide/en/elasticsearch/client/javascript-api/16.x/extending_core_components.html
 */
export function datasharePlugin(Client) {
  /**
   * Retrieves a document by ID.
   * @param {string} index - The index name
   * @param {string} id - The document ID
   * @param {string|null} [routing=null] - Optional routing value
   * @param {Object} [params={}] - Additional parameters
   * @returns {Promise<Object>} The document
   */
  Client.prototype.getDocument = function (index, id, routing = null, params = {}) {
    try {
      return this.get({ index, id, routing, ...params })
    }
    catch (error) {
      handleSearchError(error)
    }
  }

  /**
   * Retrieves a document without its content fields.
   * @param {string} index - The index name
   * @param {string} id - The document ID
   * @param {string|null} [routing=null] - Optional routing value
   * @returns {Promise<Object>} The document without content
   */
  Client.prototype.getDocumentWithoutContent = async function (index, id, routing = null) {
    return this.getDocument(index, id, routing, {
      _source_excludes: CONTENT_FIELDS.join(',')
    })
  }

  /**
   * Retrieves a document with only its content fields.
   * @param {string} index - The index name
   * @param {string} id - The document ID
   * @param {string|null} [routing=null] - Optional routing value
   * @returns {Promise<Object>} The document with content only
   */
  Client.prototype.getDocumentWithContent = async function (index, id, routing = null) {
    return this.getDocument(index, id, routing, {
      _source: CONTENT_FIELDS.join(',')
    })
  }

  /**
   * Retrieves multiple documents by their IDs.
   * @param {string} index - The index name
   * @param {string[]} [ids=[]] - Array of document IDs
   * @param {string|null} [source=null] - Source filtering
   * @returns {Promise<Object>} Search results containing the documents
   */
  Client.prototype.getDocumentsByIds = function (index, ids = [], source = null) {
    const body = { query: { ids: { values: ids } } }
    return this._search({ index, size: ids.length, body, _source: source })
  }

  /**
   * Internal search method with error handling.
   * @private
   * @param {Object} params - Search parameters
   * @param {AbortSignal} [params.signal] - Aborts the request
   * @returns {Promise<Object>} Search results
   */
  Client.prototype._search = function ({ signal, ...params } = {}) {
    return abortableSearchRequest(this.search(params), signal)
  }

  /**
   * Builds the search body for a document search (filters, query, pagination,
   * highlighting). Exposed so async search can reuse the exact same body.
   * @param {Object} options - Same shape as searchDocs options.
   * @returns {Object} The built Elasticsearch search body.
   */
  Client.prototype.buildSearchDocsBody = function ({
    query = DEFAULT_QUERY,
    filters = [],
    from = 0,
    perPage = 25,
    sort = { _score: { order: 'desc' } },
    fields = [],
    operator = SEARCH_OPERATORS.OR,
    isOpenSearch = false
  } = {}) {
    return this._buildSearchBody({
      query: normalizeQuery(query),
      filters,
      fields,
      from,
      size: perPage,
      sort,
      operator,
      isOpenSearch
    })
  }

  /**
   * Searches for documents with filters, pagination, and highlighting.
   * @param {Object} options - Search options
   * @param {string} options.index - The index name
   * @param {string} [options.query='*'] - Query string
   * @param {Array} [options.filters=[]] - Array of filter objects
   * @param {number} [options.from=0] - Starting offset for pagination
   * @param {number} [options.perPage=25] - Number of results per page
   * @param {Object} [options.sort] - Sort configuration
   * @param {string[]} [options.fields=[]] - Fields to search in
   * @param {boolean} [options.isOpenSearch=false] - Whether the index is an OpenSearch distribution
   * @returns {Promise<Object>} Search results
   */
  Client.prototype.searchDocs = function (options, { signal } = {}) {
    const body = this.buildSearchDocsBody(options)
    const request = this.search({ index: options.index, body })
    return abortableSearchRequest(request, signal)
  }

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
   * @param {AbortSignal} [options.signal] - Aborts the request
   * @returns {Promise<Object>} The raw elasticsearch response
   */
  Client.prototype.searchEntities = function ({ indices = [], query = '', from = 0, perPage = 25, sort = null, linkedIds = [], linkProperties = [], edgeTypes = [], signal } = {}) {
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
    return this._search({
      index: indices.map(entitiesIndex).join(','),
      body: body.build(),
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
    return this._search({
      index: indices.map(entitiesIndex).join(','),
      size,
      body: { _source: ['entityId'], track_total_hits: false, query: entityQueryString(query) },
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
   * @param {AbortSignal} [options.signal] - Aborts the request
   * @returns {Promise<Object>} The raw elasticsearch response: the edges sit in the `top_hits` of
   *   one bucket per project (`projects`), then per end property, keyed by the property, then per
   *   entity id, then per edge type (`types`)
   */
  Client.prototype.getEdgesTo = function ({ indices = [], entityIds = [], types = [], properties = [], sizePerRow = 0, signal } = {}) {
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
    return this._search({
      index: indices.map(entitiesIndex).join(','),
      // One hit per id in every project: FtM ids are deterministic, so one dataset loaded into
      // two projects holds each id twice, and a smaller size would drop a project's own match.
      // Capped at elasticsearch's default max_result_window, past which the request is refused.
      size: Math.min(entityIds.length * indices.length, MAX_RESULT_WINDOW),
      body: { query: { terms: { entityId: entityIds } } },
      signal,
      ...IGNORE_MISSING_INDEX
    })
  }

  /**
   * Submits an async search. Returns the async envelope: either a completed
   * result (is_running:false) or a running handle ({ id, is_running:true }).
   * @param {Object} options
   * @param {string} options.index - Comma-separated index list
   * @param {Object} options.body - The search body (from buildSearchDocsBody)
   * @param {string} options.waitForCompletionTimeout - ES duration, e.g. '1s'
   * @param {string} options.keepAlive - ES duration, e.g. '5m'
   * @param {AbortSignal} [options.signal] - Cancels the in-flight request.
   * @returns {Promise<Object>} The async search envelope
   */
  Client.prototype.submitAsyncSearch = function ({ index, body, waitForCompletionTimeout, keepAlive, signal }) {
    const request = this.transport.request({
      method: 'POST',
      path: `/${index}/_async_search`,
      query: { wait_for_completion_timeout: waitForCompletionTimeout, keep_alive: keepAlive },
      body
    })
    return abortableSearchRequest(request, signal)
  }

  /**
   * Polls a running async search by id.
   * @param {string} id - The async search id
   * @param {Object} [options]
   * @param {string} [options.waitForCompletionTimeout] - ES duration, e.g. '1s'
   * @param {AbortSignal} [options.signal] - Cancels the in-flight request.
   * @returns {Promise<Object>} The async search envelope
   */
  Client.prototype.getAsyncSearch = function (id, { waitForCompletionTimeout, signal } = {}) {
    const request = this.transport.request({
      method: 'GET',
      path: `/_async_search/${encodeURIComponent(id)}`,
      query: { wait_for_completion_timeout: waitForCompletionTimeout }
    })
    return abortableSearchRequest(request, signal)
  }

  /**
   * Deletes a stored async search to free its server-side storage. Used for
   * fire-and-forget cleanup, so it deliberately does NOT emit http::error;
   * callers should swallow rejections.
   * @param {string} id - The async search id
   * @returns {Promise<Object>} The deletion acknowledgement
   */
  Client.prototype.deleteAsyncSearch = function (id) {
    return this.transport.request({
      method: 'DELETE',
      path: `/_async_search/${encodeURIComponent(id)}`
    })
  }

  /**
   * Searches within a specific filter context.
   * @param {string} index - The index name
   * @param {Object} filter - The filter object
   * @param {string} [query='*'] - Query string
   * @param {Array} [filters=[]] - Additional filters
   * @param {boolean} [contextualize=true] - Whether to apply context filters
   * @param {Object} [options={}] - Filter options
   * @param {string[]} [fields=[]] - Fields to search in
   * @param {number} [from=0] - Starting offset
   * @param {number} [size=8] - Number of results
   * @returns {Promise<Object>} Search results
   */
  Client.prototype.searchFilter = function (
    index,
    filter,
    query = DEFAULT_QUERY,
    filters = [],
    contextualize = true,
    options = {},
    fields = [],
    from = 0,
    size = 8
  ) {
    const { preference } = filter
    let body = filter.body(bodybuilder(), options, from, size)

    if (contextualize) {
      this._applyFilters(body, this._contextFilters(filter, filters))
      this._applyQueryString(body, normalizeQuery(query), fields)
    }

    body = body.size(0).rawOption('track_total_hits', true).build()
    return this._search({ index, body, preference })
  }

  /**
   * Retrieves named entities for a document filtered by category.
   * @param {string} index - The index name
   * @param {string} docId - The parent document ID
   * @param {string|null} [routing=null] - Optional routing value
   * @param {number} [from=0] - Starting offset for pagination
   * @param {number} [size=200] - Number of results
   * @param {string|null} [category=null] - Entity category filter
   * @param {string|null} [filterToken=null] - Token to filter entity mentions
   * @returns {Promise<Object>} Search results with named entities
   */
  Client.prototype.getDocumentNamedEntitiesInCategory = async function (
    index,
    docId,
    routing = null,
    from = 0,
    size = 200,
    category = null,
    filterToken = null
  ) {
    const frequencySort = {
      _script: {
        type: 'number',
        script: { source: 'doc[\'offsets\'].size()' },
        order: 'desc'
      }
    }

    const mentionSort = { mentionNorm: 'asc' }

    const body = bodybuilder()
      .size(size)
      .from(from)
      .query('parent_id', { type: 'NamedEntity', id: docId })
      .sort([frequencySort, mentionSort])
      .filter('term', 'isHidden', 'false')
      .filter('term', 'category', category)
      .rawOption('track_total_hits', true)

    if (filterToken) {
      const fields = ['mentionNorm', 'mention']
      const query = `*${filterToken}*`
      body.query('query_string', { fields, query })
    }

    return this._search({ index, routing, body: body.build() })
  }

  /**
   * Counts the total number of documents in an index.
   * @param {string} index - The index name
   * @returns {Promise<number>} The document count
   */
  Client.prototype.countDocuments = async function (index) {
    const body = { query: { query_string: { query: 'type:Document' } } }
    const res = await this.count({ index, body, preference: PREFERENCE.DOCUMENTS_COUNT, ...IGNORE_MISSING_INDEX })
    return res?.count ?? 0
  }

  /**
   * Finds the deepest folder containing every document of an index.
   * @param {string} index - The index name
   * @returns {Promise<string|null>} The folder, '/' when documents share none, or null without documents
   */
  Client.prototype.getCommonDirname = async function (index) {
    const body = {
      size: 0,
      track_total_hits: true,
      query: { match: { type: 'Document' } },
      aggs: { dirnames: { terms: { field: 'dirname.tree', size: 100 } } }
    }
    const res = await this.search({ index, body, ...IGNORE_MISSING_INDEX })
    const total = res?.hits?.total?.value ?? 0
    if (!total) {
      return null
    }
    const buckets = res.aggregations.dirnames.buckets
    const shared = buckets.filter(bucket => bucket.doc_count === total)
    const keys = shared.map(bucket => bucket.key)
    const deepest = maxBy(keys, 'length')
    return deepest ?? '/'
  }

  /**
   * Counts the number of unique tags in an index.
   * @param {string} index - The index name
   * @returns {Promise<number>} The unique tag count
   */
  Client.prototype.countTags = async function (index) {
    const body = {
      size: 0,
      aggs: { count: { cardinality: { field: 'tags' } } }
    }
    const res = await this.search({ index, body, preference: PREFERENCE.TAGS_COUNT, ...IGNORE_MISSING_INDEX })
    return res?.aggregations?.count?.value ?? 0
  }

  /**
   * Counts documents grouped by project/index.
   * @param {string} index - The index pattern
   * @param {Object} [query=undefined] - Optional query filter
   * @param {number} [size=1000] - Maximum number of buckets
   * @returns {Promise<Object>} Aggregation results with counts per project
   */
  Client.prototype.countByProject = function (index, query = undefined, size = 1000) {
    const body = {
      size: 0,
      query,
      aggs: { index: { terms: { field: '_index', size } } }
    }
    return this._search({ index, body, preference: PREFERENCE.COUNT_BY_PROJECT, ...IGNORE_MISSING_INDEX })
  }

  /**
   * Gets the maximum extraction date for each project/index.
   * @param {string} index - The index pattern
   * @param {Object} [query=undefined] - Optional query filter
   * @param {number} [size=1000] - Maximum number of buckets
   * @returns {Promise<Object>} Aggregation results with max extraction dates
   */
  Client.prototype.maxExtractionDateByProject = function (index, query = undefined, size = 1000) {
    const body = {
      size: 0,
      query,
      aggs: {
        index: {
          terms: { field: '_index', size },
          aggs: { maxExtractionDate: { max: { field: 'extractionDate' } } }
        }
      }
    }
    return this._search({ index, body, preference: PREFERENCE.MAX_EXTRACTION_DATE, ...IGNORE_MISSING_INDEX })
  }

  /**
   * The filters constraining a bucket aggregation when the filter is
   * contextualized.
   *
   * A paired filter (contentType ↔ contentTypeCategory), when included, drops
   * its own selection: its buckets would otherwise collapse to the values
   * already picked, and its sibling keeps constraining the aggregation
   * anyway. When excluded, its own must_not must stay applied instead - same
   * rule as an unpaired filter below - otherwise its own aggregation is
   * computed as if the exclusion weren't there, producing a real bucket for
   * the excluded value that collides with FilterType's synthetic zero-count
   * row for it
   *
   * Every other filter keeps its own selection, so its buckets describe the
   * current search results, which is what contextualizing is for. Without it,
   * contextualizing a filter that is the only active one is a no-op.
   * @private
   * @param {Object} filter - The filter being aggregated on
   * @param {Array} filters - Every instantiated filter
   * @returns {Array} The filters to apply to the aggregation body
   */
  Client.prototype._contextFilters = function (filter, filters) {
    if (getPairedDimension(filter.name) && !isFilterExcludedWithValues(filter)) {
      return filters.filter(other => other.name !== filter.name)
    }
    return filters
  }

  /**
   * Applies an array of filters to a body builder, OR-combining the include
   * values of paired-dimension filters (e.g. contentType ↔ contentTypeCategory)
   * into a single `bool.should` sub-query. Excluded sides of a pair still
   * apply independently as `must_not`.
   * @private
   */
  Client.prototype._applyFilters = function (body, filters) {
    const filterByName = new Map(filters.map(filter => [filter.name, filter]))
    const handled = new Set()

    filters.forEach((filter) => {
      if (handled.has(filter.name)) {
        return
      }
      const pair = getPairedDimensions(filter.name)
        .map(name => filterByName.get(name))
        .filter(Boolean)
      pair.forEach(member => handled.add(member.name))
      this._applyFilterPair(body, pair)
    })
  }

  /**
   * Applies one paired-dimension group to the body. When both sides contribute
   * include values, they OR-combine; otherwise each filter applies via its own
   * `applyTo`. Excluded sides always apply as `must_not` regardless.
   * @private
   */
  Client.prototype._applyFilterPair = function (body, pair) {
    const included = pair.filter(isFilterIncludedWithValues)
    if (included.length < 2) {
      pair.forEach(filter => filter.applyTo(body))
      return
    }
    this._applyOrCombinedFilters(body, included)
    pair.filter(isFilterExcludedWithValues).forEach(filter => filter.applyTo(body))
  }

  /**
   * Builds a `bool.should` sub-query that OR-combines `terms` clauses for the
   * given filters with `minimum_should_match: 1`.
   * @private
   */
  Client.prototype._applyOrCombinedFilters = function (body, filters) {
    body.query('bool', (combinedQuery) => {
      // Each filter contributes a `terms` clause per candidate field; a document
      // matches when any one of them does.
      filters.forEach((filter) => {
        filter.matchAnyField(combinedQuery, filter.values, 'orQuery')
      })
      return combinedQuery.queryMinimumShouldMatch(1)
    })
  }

  /**
   * Applies a query string to a body builder.
   * @private
   * @param {Object} body - The bodybuilder instance
   * @param {string} query - The query string
   * @param {string[]} [fields=[]] - Fields to search in
   * @param {string} operator - Default search operator for the query string (AND or OR)
   */
  Client.prototype._applyQueryString = function (body, query, fields = [], operator = undefined) {
    query = straightenQuotes(query)
    if (isEqual(fields, ['path'])) {
      query = replace(query, /\//g, '\\/')
    }
    body.query('match_all').addQuery('bool', b =>
      b.orQuery('query_string', {
        query,
        fields: fields.length ? fields : undefined,
        ...(operator ? { default_operator: operator } : {})
      })
    )
  }

  /**
   * Builds a complete search body with filters, query, pagination, and highlighting.
   * @private
   * @param {Object} options - Build options
   * @param {string} options.query - The query string
   * @param {Array} options.filters - Array of filter objects
   * @param {string[]} options.fields - Fields to search in
   * @param {number} options.from - Starting offset
   * @param {number} options.size - Number of results
   * @param {Object} options.sort - Sort configuration
   * @param {string} options.operator - Default search operator for the query string (AND or OR)
   * @param {boolean} options.isOpenSearch - Whether the index is an OpenSearch distribution
   * @returns {Object} The built search body
   */
  Client.prototype._buildSearchBody = function ({ query, filters, fields, from, size, sort, operator, isOpenSearch }) {
    const body = bodybuilder()

    // Apply filters (handles paired-dimension OR combine)
    this._applyFilters(body, filters)

    // Apply query string
    this._applyQueryString(body, query, fields, operator)

    // Filter to documents only
    body.query('match', 'type', 'Document')

    // Pagination and sorting
    body.from(from).size(size).sort(sort)

    // Exclude large content fields from response
    body.rawOption('_source', {
      includes: ['*'],
      excludes: CONTENT_FIELDS
    })

    // Add highlighting
    body.rawOption('highlight', highlightConfig(isOpenSearch))

    // Ensure accurate total hits count (ES 8+ compatibility)
    body.rawOption('track_total_hits', true)

    return body.build()
  }

  /**
   * Estimates the total file count and total size for a search query.
   * Used to compare against batch download limits.
   * @param {string} index - The index name
   * @param {Array} filters - Array of filter objects
   * @param {string} [query='*'] - Query string
   * @param {string[]} [fields=[]] - Fields to search in
   * @param {string} [operator = undefined] - Default search operator
   * @returns {Promise<{estimatedCount: number, estimatedSize: number}>} The estimated count and size
   */
  Client.prototype.estimateDownloadSize = async function (index, filters, query = DEFAULT_QUERY, fields = [], operator = undefined) {
    const body = this.rootSearch(filters, normalizeQuery(query), fields, operator)
    body.size(0)
    body.rawOption('track_total_hits', true)
    body.aggregation('sum', 'contentLength', 'total_content_length')
    const res = await this._search({ index, body: body.build() })
    const estimatedCount = res?.hits?.total?.value ?? 0
    const estimatedSize = res?.aggregations?.total_content_length?.value ?? 0
    return { estimatedCount, estimatedSize }
  }

  /**
   * @deprecated Use getDocumentsByIds instead
   * @alias getDocumentsByIds
   */
  Client.prototype.ids = Client.prototype.getDocumentsByIds

  /**
   * @deprecated Use _applyQueryString instead
   * Wrapper to maintain backward compatibility with old signature (query, body, fields)
   */
  Client.prototype.addQueryToFilter = function (query, body, fields = []) {
    return this._applyQueryString(body, query, fields)
  }

  /**
   * @deprecated Use _applyQueryString instead
   * Wrapper to maintain backward compatibility with old signature (query, body, fields)
   */
  Client.prototype._addQueryToBody = function (query, body, fields = []) {
    return this._applyQueryString(body, query, fields)
  }

  /**
   * Applies filters to a body builder using applyTo method.
   * @deprecated
   * @param {Array} filters - Array of filter objects
   * @param {Object} body - The bodybuilder instance
   */
  Client.prototype._addFiltersToBody = function (filters, body) {
    this._applyFilters(body, filters)
  }

  /**
   * Creates a base search body for documents.
   * @deprecated Use _buildSearchBody instead
   * @param {Array} filters - Array of filter objects
   * @param {string} query - The query string
   * @param {string[]} [fields=[]] - Fields to search in
   * @param {string} [operator = undefined] - Default search operator
   * @returns {Object} The bodybuilder instance
   */
  Client.prototype.rootSearch = function (filters, query, fields = [], operator = undefined) {
    const body = bodybuilder()
    this._addFiltersToBody(filters, body)
    this._applyQueryString(body, query, fields, operator)
    body.query('match', 'type', 'Document')
    return body
  }

  /**
   * Builds a search body with pagination and highlighting.
   * @deprecated Use _buildSearchBody instead
   * @param {number} from - Starting offset
   * @param {number} size - Number of results
   * @param {Array} filters - Array of filter objects
   * @param {string} query - The query string
   * @param {Object} sort - Sort configuration
   * @param {string[]} [fields=[]] - Fields to search in
   * @returns {Object} The bodybuilder instance
   */
  Client.prototype._buildBody = function (from, size, filters, query, sort, fields = []) {
    const body = this.rootSearch(filters, query, fields)
    body.from(from).size(size).sort(sort)
    body.rawOption('_source', { includes: ['*'], excludes: CONTENT_FIELDS })
    body.rawOption('highlight', highlightConfig())
    return body
  }
}

/**
 * Plugin that injects the CSRF token from the `_ds_csrf_token` cookie
 * as an `X-DS-CSRF-TOKEN` header on every Elasticsearch request.
 *
 * apiInstance's axios.defaults.xsrf* already does this, but only for
 * same-origin requests; keeps a cross-origin VITE_ES_HOST in dev covered too.
 *
 * @param {Object} Client - The Elasticsearch client constructor
 * @param {Object} config - Plugin configuration (not used)
 * @param {Object} components - Elasticsearch client components
 * @param {Object} components.Transport - The transport component to override
 */
export function csrfPlugin(Client, config, components) {
  const originalRequest = components.Transport.prototype.request
  components.Transport.prototype.request = function (params, cb) {
    const token = getCookie(settings.csrf.cookieName)
    if (token) {
      params.headers = { ...params.headers, [settings.csrf.headerName]: token }
    }
    return originalRequest.call(this, params, cb)
  }
}

datasharePlugin(Client)
csrfPlugin(Client, {}, { Transport })

const elasticsearch = new Client({
  host: import.meta.env.VITE_ES_HOST || `${window.location.hostname}:${window.location.port}/api/index/search`,
  requestTimeout: settings.elasticsearch.requestTimeout
})

export { elasticsearch }
