import { defineStore } from 'pinia'
import { ref, computed, shallowRef } from 'vue'

import keyBy from 'lodash/keyBy'
import uniq from 'lodash/uniq'
import uniqBy from 'lodash/uniqBy'

import { elasticsearch } from '@/api/elasticsearch'
import { entitiesIndex, hitProject, isBlankEntityQuery } from '@/api/elasticsearch/entities'
import { edgeSchemata, linkedEntityIds, linkPropertyNames } from '@/composables/useEntityProperties'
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

/**
 * The entities list: a cross-project search over the `<project>.entities` indices.
 *
 * Deliberately not modelled on the search store, which carries filters, operators, breadcrumb and
 * async-search concerns this page does not have.
 */
export const useEntityStore = defineStore('entity', () => {
  const query = ref('')
  const projects = ref([])
  const from = ref(0)
  const perPage = ref(25)
  const sort = ref(null)
  const filters = ref(emptyFilters())
  const contextualize = ref({ entityType: false, project: false })
  const facets = ref({ entityType: [], project: [] })
  const response = ref(null)
  const error = ref(null)
  const isReady = ref(true)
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

  // Monotonic: a search that is no longer the latest drops its response rather than overwriting a
  // newer one. Two are in flight whenever a user paginates and then changes the sort.
  let latestRequest = 0

  const hits = computed(() => response.value?.hits?.hits ?? [])
  const total = computed(() => response.value?.hits?.total?.value ?? 0)
  const isEmpty = computed(() => isReady.value && !error.value && !hits.value.length)

  const reset = () => {
    query.value = ''
    from.value = 0
    sort.value = null
    filters.value = emptyFilters()
    contextualize.value = { entityType: false, project: false }
    facets.value = { entityType: [], project: [] }
    response.value = null
    error.value = null
    isReady.value = true
    linkedHits.value = []
    edgeHits.value = []
    edgeTotals.value = {}
  }

  const search = async () => {
    // An empty index list means "every index in the cluster" to elasticsearch, which would read
    // projects the user was never granted. No projects means no request.
    if (!projects.value.length) {
      ++latestRequest
      response.value = null
      error.value = null
      isReady.value = true
      return
    }
    const request = ++latestRequest
    isReady.value = false
    error.value = null
    try {
      const links = await linkedMatches()
      if (request !== latestRequest) {
        return
      }
      const result = await elasticsearch.searchEntities({
        indices: projects.value,
        query: query.value,
        from: from.value,
        perPage: perPage.value,
        sort: sort.value,
        filters: filters.value,
        contextualize: contextualize.value,
        ...links
      })
      if (request !== latestRequest) {
        return
      }
      response.value = result
      facets.value = readFacets(result, filters.value)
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
    }
    // After the hits are shown, not before: a card renders its link rows once they arrive.
    await resolveLinks(request)
  }

  /**
   * The ids of the entities matching the query and the link properties that may hold them, for
   * the list to also find a Person by the city of its address: the Person holds the id of the
   * Address, not the city.
   */
  const linkedMatches = async () => {
    if (isBlankEntityQuery(query.value) || QUERY_OPERATOR.test(query.value)) {
      return {}
    }
    await useStructuredEntityModelStore().fetchOnce()
    const linkProperties = linkPropertyNames().map(property => `ftm_${property}`)
    if (!linkProperties.length) {
      return {}
    }
    try {
      const result = await elasticsearch.getEntityIdsMatching({ indices: projects.value, query: query.value, size: MAX_LINKED_MATCHES })
      const linkedIds = uniq((result?.hits?.hits ?? []).map(hit => hit._source?.entityId).filter(Boolean))
      return { linkedIds, linkProperties, edgeTypes: edgeSchemata().map(schema => schema.type) }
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
  const resolveLinks = async (request) => {
    await useStructuredEntityModelStore().fetchOnce()
    if (request !== latestRequest) {
      return
    }
    const edges = await resolveEdges(request)
    // Every end of every edge, the page's own included: a far end can be another hit of the page,
    // and resolving it here keeps one place to read every linked entity from.
    const directIds = hits.value.flatMap(hit => linkedEntityIds(hit._source))
    const edgeIds = edges.flatMap(edge => edgeEndIds(edge, edgeSchemaByType.value))
    const entityIds = uniq([...directIds, ...edgeIds])
    if (request !== latestRequest || !entityIds.length) {
      return
    }
    try {
      const result = await elasticsearch.getEntitiesByIds({ indices: hitProjects(hits.value), entityIds })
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
  const resolveEdges = async (request) => {
    const schemata = edgeSchemata()
    const entityIds = uniq(hits.value.map(hit => hit._source?.entityId).filter(Boolean))
    if (!schemata.length || !entityIds.length) {
      return clearEdges()
    }
    const properties = uniq(schemata.flatMap(schema => [schema.source, schema.target])).map(end => `ftm_${end}`)
    try {
      const result = await elasticsearch.getEdgesTo({
        indices: hitProjects(hits.value),
        entityIds,
        types: schemata.map(schema => schema.type),
        properties,
        sizePerRow: MAX_EDGES_PER_ROW
      })
      if (request !== latestRequest) {
        return []
      }
      const projects = result?.aggregations?.projects?.buckets ?? []
      const rowBuckets = projects.flatMap(project => properties.flatMap(property => projectRowBuckets(project, property)))
      edgeTotals.value = Object.fromEntries(rowBuckets.map(bucket => [bucket.key, bucket.total]))
      // An edge between two cards of the page sits in a bucket of each. The index is part of the
      // key: FtM ids are deterministic, so one dataset loaded into two projects repeats them.
      edgeHits.value = uniqBy(rowBuckets.flatMap(bucket => bucket.hits), hit => `${hit._index}/${hit._id}`)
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
    for (const edge of edgeHits.value.filter(hit => hit._index === index)) {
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
    return linkedHits.value.find(hit => hit._index === index && hit._source?.entityId === entityId)
  }

  /** A hit of the page or a linked hit, by its elasticsearch `_id` within `project`. */
  const hitById = (project, id) => {
    const index = entitiesIndex(project)
    const isRouted = hit => hit._index === index && hit._id === id
    return hits.value.find(isRouted) ?? linkedHits.value.find(isRouted)
  }

  return {
    query,
    projects,
    from,
    perPage,
    sort,
    filters,
    contextualize,
    facets,
    response,
    error,
    isReady,
    hits,
    total,
    isEmpty,
    linkedHits,
    edgeHits,
    edgeTotals,
    search,
    reset,
    linkedHit,
    hitById,
    reverseLinks
  }
})

function emptyFilters() {
  return {
    entityType: { values: [], exclude: false },
    project: { values: [], exclude: false }
  }
}

function facetValue(name, key) {
  return name === 'project' ? hitProject({ _index: key }) : key
}

// The buckets of a facet as `{ value, count }`. A selected value without a bucket is kept at zero,
// so a value taken from the URL that no entity has can still be unticked.
function readFacet(name, result, selected) {
  const buckets = result?.aggregations?.[name]?.buckets?.buckets ?? []
  const facet = buckets.map(bucket => ({ value: facetValue(name, bucket.key), count: bucket.doc_count }))
  const known = facet.map(entry => entry.value)
  const missing = selected.filter(value => !known.includes(value))
  return [...facet, ...missing.map(value => ({ value, count: 0 }))]
}

function readFacets(result, filters) {
  return {
    entityType: readFacet('entityType', result, filters.entityType.values),
    project: readFacet('project', result, filters.project.values)
  }
}

// The rows of one project bucket for one end property: one per entity id and edge type.
function projectRowBuckets(project, property) {
  const idBuckets = project[property]?.buckets ?? []
  return idBuckets.flatMap(idBucket => idBucket.types.buckets.map(typeBucket => ({
    key: edgeTotalKey(project.key, property, idBucket.key, typeBucket.key),
    total: typeBucket.doc_count,
    hits: typeBucket.edges.hits.hits
  })))
}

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

// The end of `edge` opposite `entityId`. None when the entity is on neither end, or on both: a
// self-relation would only list the card itself.
function farEnd(edge, entityId, schemaByType) {
  const ends = edgeEnds(edge, schemaByType)
  const near = ends.filter(end => end.ids.includes(entityId))
  return near.length === 1 ? ends.find(end => end !== near[0]) : null
}
