import { defineStore } from 'pinia'
import { ref, computed, shallowRef } from 'vue'

import groupBy from 'lodash/groupBy'
import keyBy from 'lodash/keyBy'
import omit from 'lodash/omit'
import uniq from 'lodash/uniq'
import orderBy from 'lodash/orderBy'
import uniqBy from 'lodash/uniqBy'
import without from 'lodash/without'
import zipObject from 'lodash/zipObject'

import { elasticsearch } from '@/api/elasticsearch'
import { entitiesIndex, hitProject, isBlankEntityQuery } from '@/api/elasticsearch/entities'
import { edgeSchemata, linkedEntityIds, linkPropertyNames } from '@/composables/useEntityProperties'
import { PAGE_SIZE } from '@/enums/pageSizes'
import { ENTITY_FILTER_TYPE } from '@/enums/filterTypes'
import { ORDER_BY } from '@/enums/pathTree'
import entityFilterDefs, * as entityFilterTypes from '@/store/filters/entities'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

// The edges read for each row of a card: per project, entity id, end property (an entity can sit
// on several ends: employee, director, owner) and edge type, within elasticsearch's default
// top_hits cap of 100. A row shows three links, lists the rest on hover, and counts the edges past
// the cap. On a page of 100 very connected entities the far ends can exceed the 10000 ids the
// linked lookup returns, and the rows past it stay empty: lower this cap or page the lookup if
// that shows up.
const MAX_EDGES_PER_ROW = 10

// How many entities matching the query the list also looks for links to. Past the cap, an entity
// linking only to a match left out is not found. Links through an edge are not covered either:
// searching "Acme" does not find Jane, its employee, because Jane holds no link to Acme: the
// Employment edge holds both ids.
const MAX_LINKED_MATCHES = 100

// A field, a negation or a boolean operator: the lookup ids are OR'ed with the whole query, so
// `-acme` would find whatever links to the entities not matching "acme". Only plain free text
// (wildcards and quoted phrases included) is looked up through links.
const QUERY_OPERATOR = /(^|[\s(])[-+!]|:|\b(AND|OR|NOT)\b|&&|\|\|/

export class UnknownEntityFilterTypeError extends Error {
  constructor(type, options) {
    super(`Unknown entity filter type "${type}", expected a class of @/store/filters/entities`, options)
    this.name = 'UnknownEntityFilterTypeError'
    this.type = type
  }
}

function isEntityFilterType(type) {
  return typeof entityFilterTypes[type] === 'function'
}

/**
 * The entities list: a cross-project search over the `<project>.entities` indices.
 *
 * Deliberately not modelled on the search store, which carries operators, breadcrumb and
 * async-search concerns this page does not have. Its filters are the exception: they are declared,
 * instantiated, added and removed the same way, so plugins register them alike.
 */
export const useEntityStore = defineStore('entity', () => {
  const query = ref('')
  const projects = ref([])
  const from = ref(0)
  const perPage = ref(PAGE_SIZE.DEFAULT)
  const sort = ref(null)
  const filters = ref([...entityFilterDefs])
  const values = ref({})
  const excludeFilters = ref([])
  const contextualizeFilters = ref([])
  // The link lookup of the last search, for the requests that must match what the list holds.
  const links = ref({})
  const instantiatedFilters = computed(() => {
    const instances = filters.value.map(instantiateFilter)
    return orderBy(instances, 'order', ORDER_BY.ASC)
  })
  const facets = ref(emptyFacets())
  const response = ref(null)
  const error = ref(null)
  const isReady = ref(true)
  const isCountingFacets = ref(false)
  // The entities the hits of the page link to, resolved after the hits themselves. Shallow: up to
  // thousands of raw hits, always replaced whole, never mutated.
  const linkedHits = shallowRef([])
  // The edge entities (Employment, Ownership) pointing at the hits of the page. Shallow, likewise.
  const edgeHits = shallowRef([])
  // How many edges each row of a card has in all, read from the buckets of the edges request: the
  // row only holds the capped ones.
  const edgeTotals = shallowRef({})
  // Read once per edge of every card: indexed here rather than searched through the ontology.
  const edgeSchemaByType = computed(() => keyBy(edgeSchemata(), 'type'))
  // Read for every link of every card row: indexed once rather than scanned on each read.
  const linkedHitByEntityId = computed(() => keyBy(linkedHits.value, hit => `${hit._index}/${hit._source?.entityId}`))
  const linkedHitById = computed(() => keyBy(linkedHits.value, hit => `${hit._index}/${hit._id}`))
  const edgeHitsByIndex = computed(() => groupBy(edgeHits.value, '_index'))

  // Monotonic: a search that is no longer the latest drops its response rather than overwriting a
  // newer one. Two are in flight whenever a user paginates and then changes the sort.
  let latestRequest = 0
  // Aborts the requests of a search a newer one replaced: their responses would be dropped anyway.
  let controller = null
  // The facets do not depend on the page: a page turn reuses them rather than count them again.
  let countedFacetInputs = null
  // The response holding the last counts, read again by each search: a value selected since then
  // without a bucket still gets its zero row.
  let facetResult = null
  // Monotonic like latestRequest, for the counts alone: a facets count only lands if no newer
  // count started, from countFacets or from a search.
  let latestFacetCount = 0

  const hits = computed(() => response.value?.hits?.hits ?? [])
  const total = computed(() => response.value?.hits?.total?.value ?? 0)
  const isEmpty = computed(() => isReady.value && !error.value && !hits.value.length)

  // Drops the search in flight: its requests are aborted and its responses ignored.
  const supersede = () => {
    controller?.abort()
    controller = new AbortController()
    return { request: ++latestRequest, signal: controller.signal }
  }

  // Also drops a search still in flight, so it cannot write into the cleared store.
  const clearResults = () => {
    supersede()
    countedFacetInputs = null
    facetResult = null
    latestFacetCount++
    isCountingFacets.value = false
    facets.value = emptyFacets()
    response.value = null
    error.value = null
    isReady.value = true
    linkedHits.value = []
    links.value = {}
    clearEdges()
  }

  const reset = () => {
    query.value = ''
    from.value = 0
    sort.value = null
    values.value = {}
    excludeFilters.value = []
    contextualizeFilters.value = []
    clearResults()
  }

  const search = async () => {
    const { request, signal } = supersede()
    // An empty index list means "every index in the cluster" to elasticsearch, which would read
    // projects the user was never granted. No projects means no request.
    if (!projects.value.length) {
      clearResults()
      return
    }
    isReady.value = false
    error.value = null
    const facetInputs = currentFacetInputs()
    const countFacets = facetInputs !== countedFacetInputs
    const facetCount = countFacets ? ++latestFacetCount : latestFacetCount
    if (countFacets) {
      isCountingFacets.value = true
    }
    try {
      const matched = await linkedMatches(signal)
      if (request !== latestRequest) {
        return
      }
      links.value = matched
      const result = await elasticsearch.searchEntities({
        indices: projects.value,
        query: query.value,
        from: from.value,
        perPage: perPage.value,
        sort: sort.value,
        filters: instantiatedFilters.value,
        values: values.value,
        excludeFilters: excludeFilters.value,
        contextualizeFilters: contextualizeFilters.value,
        facets: countFacets,
        ...matched,
        signal
      })
      if (request !== latestRequest) {
        return
      }
      response.value = result
      if (countFacets) {
        facetResult = result
        countedFacetInputs = facetInputs
      }
      facets.value = readFacets(facetResult)
    }
    catch (e) {
      if (request !== latestRequest) {
        return
      }
      response.value = null
      error.value = e
    }
    finally {
      if (request === latestRequest) {
        isReady.value = true
      }
      if (countFacets && facetCount === latestFacetCount) {
        isCountingFacets.value = false
      }
    }
    // After the hits are shown, not before: a card renders its link rows once they arrive.
    await resolveLinks(request, signal)
  }

  /**
   * Counts the facets again without searching the hits, for a change that only touches the counts.
   */
  const countFacets = async () => {
    const facetInputs = currentFacetInputs()
    if (!projects.value.length || facetInputs === countedFacetInputs) {
      return
    }
    const facetCount = ++latestFacetCount
    isCountingFacets.value = true
    try {
      const links = await linkedMatches()
      const result = await elasticsearch.searchEntities({
        indices: projects.value,
        query: query.value,
        perPage: 0,
        filters: instantiatedFilters.value,
        values: values.value,
        excludeFilters: excludeFilters.value,
        contextualizeFilters: contextualizeFilters.value,
        facets: true,
        ...links
      })
      if (facetCount !== latestFacetCount) {
        return
      }
      facetResult = result
      countedFacetInputs = facetInputs
      facets.value = readFacets(facetResult)
    }
    catch {
      // The previous counts stay, like a failed search keeps them.
    }
    finally {
      if (facetCount === latestFacetCount) {
        isCountingFacets.value = false
      }
    }
  }

  // A facet that is not contextualized counts the whole index (a global aggregation): only a
  // contextualized one depends on the query and the selection.
  function currentFacetInputs() {
    const isCounted = ({ name, hasFacet }) => hasFacet && contextualizeFilters.value.includes(name)
    const contextualized = instantiatedFilters.value.filter(isCounted).map(({ name }) => name)
    const scope = [projects.value, filterNames(), contextualized]
    const inputs = contextualized.length ? [...scope, query.value, values.value, excludeFilters.value] : scope
    return JSON.stringify(inputs)
  }

  function emptyFacets() {
    const names = filterNames()
    const empty = names.map(() => [])
    return zipObject(names, empty)
  }

  function filterNames() {
    return instantiatedFilters.value.map(filter => filter.name)
  }

  function readFacets(result) {
    const names = filterNames()
    const read = filter => filter.facet(result, values.value[filter.name], projects.value)
    const entries = instantiatedFilters.value.map(read)
    return zipObject(names, entries)
  }

  /**
   * Instantiate a filter from its declaration.
   * @param {Object} params
   * @param {string} [params.type='EntityFilterText'] - The class name, from `@/store/filters/entities`
   * @param {Object} [params.options] - The options of its constructor
   * @returns {EntityFilterText} The filter instance
   */
  function instantiateFilter({ type = ENTITY_FILTER_TYPE.TEXT, options } = {}) {
    const Type = entityFilterTypes[type]
    return new Type(options)
  }

  /**
   * Add a filter declaration, unless a filter already has its name.
   * @param {Object} params
   * @param {string} [params.type='EntityFilterText'] - The class name, from `@/store/filters/entities`
   * @param {Object} [params.options={}] - The options of its constructor
   * @param {number|null} [params.position=null] - Where to insert it, at the end by default
   * @throws {UnknownEntityFilterTypeError} When no entity filter class has that name
   */
  function addFilter({ type = ENTITY_FILTER_TYPE.TEXT, options = {}, position = null } = {}) {
    if (!isEntityFilterType(type)) {
      throw new UnknownEntityFilterTypeError(type)
    }
    const exists = filters.value.some(filter => filter.options.name === options.name)
    if (exists) {
      return
    }
    const index = position ?? filters.value.length
    filters.value.splice(index, 0, { type, options })
  }

  /**
   * Remove a filter by its name, with its selection, its exclusion, its contextualization and its
   * facet.
   * @param {string} name - The name of the filter to remove
   * @param {Object} [options]
   * @param {boolean} [options.preserveLocks=false] - The filter is only hidden for the searched
   * projects: its contextualization stays for when it comes back
   */
  function removeFilter(name, { preserveLocks = false } = {}) {
    const index = filters.value.findIndex(({ options }) => options.name === name)
    if (index !== -1) {
      filters.value.splice(index, 1)
    }
    values.value = omit(values.value, name)
    facets.value = omit(facets.value, name)
    // Only when the name is there: the list searches again whenever it holds another array.
    if (excludeFilters.value.includes(name)) {
      excludeFilters.value = without(excludeFilters.value, name)
    }
    if (!preserveLocks && contextualizeFilters.value.includes(name)) {
      contextualizeFilters.value = without(contextualizeFilters.value, name)
    }
  }

  /**
   * The ids of the entities matching the query and the link properties that may hold them, for
   * the list to also find a Person by the city of its address: the Person holds the id of the
   * Address, not the city.
   */
  const linkedMatches = async (signal) => {
    if (isBlankEntityQuery(query.value) || QUERY_OPERATOR.test(query.value)) {
      return {}
    }
    await useStructuredEntityModelStore().fetchOnce()
    const linkProperties = linkPropertyNames().map(property => `ftm_${property}`)
    if (!linkProperties.length) {
      return {}
    }
    try {
      const result = await elasticsearch.getEntityIdsMatching({ indices: projects.value, query: query.value, size: MAX_LINKED_MATCHES, signal })
      const matches = result?.hits?.hits ?? []
      const matchIds = matches.map(hit => hit._source?.entityId).filter(Boolean)
      const linkedIds = uniq(matchIds)
      const edgeTypes = edgeSchemata().map(schema => schema.type)
      return { linkedIds, linkProperties, edgeTypes }
    }
    catch {
      // Deliberate fallback: the direct matches only, so the list still loads.
      return {}
    }
  }

  /**
   * Looks every entity the page links to up in one request. The ids need the ontology, which
   * says which properties are links.
   */
  const resolveLinks = async (request, signal) => {
    await useStructuredEntityModelStore().fetchOnce()
    if (request !== latestRequest) {
      return
    }
    const edges = await resolveEdges(request, signal)
    // Every end of every edge, the page's own included: a far end can be another hit of the page,
    // and resolving it here keeps one place to read every linked entity from.
    const directIds = hits.value.flatMap(hit => linkedEntityIds(hit._source))
    const edgeIds = edges.flatMap(edge => edgeEndIds(edge, edgeSchemaByType.value))
    const entityIds = uniq([...directIds, ...edgeIds])
    if (request !== latestRequest) {
      return
    }
    if (!entityIds.length) {
      linkedHits.value = []
      return
    }
    try {
      const result = await elasticsearch.getEntitiesByIds({ indices: hitProjects(hits.value), entityIds, signal })
      if (request !== latestRequest) {
        return
      }
      linkedHits.value = result?.hits?.hits ?? []
    }
    catch {
      // Deliberate fallback: the previous links stay, and a card whose links are not among them
      // shows no link row and keeps counting it in "+ N properties". The list itself loaded, so
      // this is not the page's error.
    }
  }

  /**
   * The edges pointing at any hit of the page. An empty list when the ontology has no edge schema
   * or the request fails, so the direct links still resolve.
   */
  const resolveEdges = async (request, signal) => {
    const schemata = edgeSchemata()
    const entityIds = uniq(hits.value.map(hit => hit._source?.entityId).filter(Boolean))
    if (!schemata.length || !entityIds.length) {
      return clearEdges()
    }
    const properties = edgeEndProperties(schemata)
    try {
      const result = await elasticsearch.getEdgesTo({
        indices: hitProjects(hits.value),
        entityIds,
        types: schemata.map(schema => schema.type),
        properties,
        sizePerRow: MAX_EDGES_PER_ROW,
        signal
      })
      if (request !== latestRequest) {
        return []
      }
      const typeBuckets = edgeTypeBuckets(result, edgeSchemaByType.value)
      const rowBuckets = typeBuckets.map(bucket => ({
        key: edgeTotalKey(bucket.project, bucket.property, bucket.entityId, bucket.key),
        total: bucket.doc_count,
        hits: bucket.edges.hits.hits
      }))
      const totals = rowBuckets.map(bucket => [bucket.key, bucket.total])
      edgeTotals.value = Object.fromEntries(totals)
      // An edge between two cards of the page sits in a bucket of each. The index is part of the
      // key: FtM ids are deterministic, so one dataset loaded into two projects repeats them.
      const edges = rowBuckets.flatMap(bucket => bucket.hits)
      edgeHits.value = uniqBy(edges, hit => `${hit._index}/${hit._id}`)
      return edgeHits.value
    }
    catch {
      // Deliberate fallback: no reverse row. The direct links do not depend on the edges.
      if (request !== latestRequest) {
        return []
      }
      return clearEdges()
    }
  }

  const clearEdges = () => {
    edgeHits.value = []
    edgeTotals.value = {}
    return edgeHits.value
  }

  /**
   * The rows of entities linked to `entityId` through an edge of `project`: one per edge schema
   * and far end property, holding the resolved far entities. Unresolved far ends are dropped, and
   * so is a row left empty. The card orders them, by the label it gives them.
   *
   * `leftOut` counts the edges of the row the cap kept out: the row's total minus the edges read
   * for it, never negative. It counts edges, not far entities: a left-out edge can lead to an
   * entity the row already shows.
   */
  const reverseLinks = (project, entityId) => {
    const index = entitiesIndex(project)
    const rows = {}
    for (const edge of edgeHitsByIndex.value[index] ?? []) {
      const far = farEnd(edge, entityId, edgeSchemaByType.value)
      if (!far) {
        continue
      }
      const edgeType = edge._source.entityType
      const key = `${edgeType}.${far.property}`
      rows[key] ??= { key, edgeType, property: far.property, linked: [], read: 0, total: rowTotal(index, entityId, edgeType, far.property) }
      rows[key].read++
      const linked = far.ids.map(id => linkedHit(project, id))
      const resolved = linked.filter(Boolean)
      rows[key].linked.push(...resolved)
    }
    return Object.values(rows)
      .map(({ read, total, ...row }) => ({ ...row, linked: uniq(row.linked), leftOut: Math.max(0, total - read) }))
      .filter(row => row.linked.length)
  }

  // The bucket of a row is keyed by the card's own end of the edge, the one opposite `farProperty`.
  const rowTotal = (index, entityId, edgeType, farProperty) => {
    const schema = edgeSchemaByType.value[edgeType]
    const nearProperty = farProperty === schema.source ? schema.target : schema.source
    return edgeTotals.value[edgeTotalKey(index, `ftm_${nearProperty}`, entityId, edgeType)] ?? 0
  }

  /** The entity `entityId` links to, searched in the entities index of `project` only. */
  const linkedHit = (project, entityId) => {
    const index = entitiesIndex(project)
    return linkedHitByEntityId.value[`${index}/${entityId}`]
  }

  /** A hit of the page or a linked hit, by its elasticsearch `_id` within `project`. */
  const hitById = (project, id) => {
    const index = entitiesIndex(project)
    const isRouted = hit => hit._index === index && hit._id === id
    return hits.value.find(isRouted) ?? linkedHitById.value[`${index}/${id}`]
  }

  return {
    query,
    projects,
    from,
    perPage,
    sort,
    filters,
    instantiatedFilters,
    values,
    excludeFilters,
    contextualizeFilters,
    links,
    facets,
    response,
    error,
    isReady,
    isCountingFacets,
    hits,
    total,
    isEmpty,
    linkedHits,
    edgeHits,
    edgeTotals,
    search,
    countFacets,
    reset,
    addFilter,
    removeFilter,
    linkedHit,
    hitById,
    reverseLinks
  }
})

function edgeTotalKey(index, property, entityId, edgeType) {
  return [index, property, entityId, edgeType].join('/')
}

// The projects the hits come from, read from their `<project>.entities` index.
function hitProjects(hits) {
  return uniq(hits.map(hitProject).filter(Boolean))
}

// The two ends of an edge, as the ontology names them, with the ids each holds.
function edgeEnds(edge, schemaByType) {
  const schema = schemaByType[edge._source?.entityType]
  if (!schema) {
    return []
  }
  const properties = edge._source.properties ?? {}
  return [schema.source, schema.target].map(property => ({ property, ids: [].concat(properties[`ftm_${property}`] ?? []) }))
}

function edgeEndIds(edge, schemaByType) {
  return edgeEnds(edge, schemaByType).flatMap(end => end.ids)
}

// The end properties of the edge schemata, namespaced: the fields an edge holds its ends in.
export function edgeEndProperties(schemata) {
  return uniq(schemata.flatMap(schema => [schema.source, schema.target])).map(end => `ftm_${end}`)
}

// Every type bucket of an edges response, with the project, end property and entity id it sits
// under. A bucket per end property matches every edge type holding that property, as an end or
// not (Payment holds `contract`, an end of ContractAward): a type is kept only under its own ends.
export function edgeTypeBuckets(result, schemaByType) {
  return (result?.aggregations?.projects?.buckets ?? []).flatMap((projectBucket) => {
    return Object.entries(projectBucket)
      // The self-edge count sits here too; its keyed buckets are an object, not end buckets.
      .filter(([, endBucket]) => Array.isArray(endBucket?.buckets))
      .flatMap(([property, endBucket]) => endBucket.buckets.flatMap((idBucket) => {
        return (idBucket.types?.buckets ?? [])
          .filter(typeBucket => isEndProperty(schemaByType[typeBucket.key], property))
          .map(typeBucket => ({ ...typeBucket, project: projectBucket.key, property, entityId: idBucket.key }))
      }))
  })
}

// How many edges of each type hold the entity on both ends, per project, when `getEdgesTo` was
// asked through `selfOf`. Empty otherwise.
export function selfEdgeCounts(result) {
  return Object.fromEntries((result?.aggregations?.projects?.buckets ?? []).map((projectBucket) => {
    const byType = Object.entries(projectBucket.selfEdges?.buckets ?? {}).map(([type, bucket]) => [type, bucket.doc_count])
    return [projectBucket.key, Object.fromEntries(byType)]
  }))
}

function isEndProperty(schema, property) {
  return !!schema && [schema.source, schema.target].some(end => property === `ftm_${end}`)
}

// The end of `edge` opposite `entityId`. None when the entity is on neither end, or on both: a
// self-relation would only list the card itself.
export function farEnd(edge, entityId, schemaByType) {
  const ends = edgeEnds(edge, schemaByType)
  const near = ends.filter(end => end.ids.includes(entityId))
  return near.length === 1 ? ends.find(end => end !== near[0]) : null
}
