import { defineStore } from 'pinia'
import { ref, computed, shallowRef } from 'vue'

import keyBy from 'lodash/keyBy'
import uniq from 'lodash/uniq'

import { elasticsearch, entitiesIndex, hitProject, isBlankEntityQuery } from '@/api/elasticsearch'
import { edgeSchemata, linkedEntityIds, linkPropertyNames } from '@/composables/useEntityProperties'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

// ponytail: the cap holds for the whole page, not per card, so one very connected hit (a company
// with thousands of employees) can take every edge and leave the other cards with no reverse row.
// Upgrade path: one capped request per hit (an msearch) instead of one for the page.
const MAX_EDGES = 1000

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
  const response = ref(null)
  const error = ref(null)
  const isReady = ref(true)
  // The entities the hits of the page link to, resolved after the hits themselves. Shallow: up to
  // thousands of raw hits, always replaced whole, never mutated.
  const linkedHits = shallowRef([])
  // The edge entities (Employment, Ownership) pointing at the hits of the page. Shallow, likewise.
  const edgeHits = shallowRef([])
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
    response.value = null
    error.value = null
    isReady.value = true
    linkedHits.value = []
    edgeHits.value = []
  }

  const search = async () => {
    // An empty index list means "every index in the cluster" to elasticsearch, which would read
    // projects the user was never granted. No projects means no request.
    if (!projects.value.length) {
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
      if (request !== latestRequest) return
      const result = await elasticsearch.searchEntities({
        indices: projects.value,
        query: query.value,
        from: from.value,
        perPage: perPage.value,
        sort: sort.value,
        ...links
      })
      if (request !== latestRequest) return
      response.value = result
    }
    catch (e) {
      if (request !== latestRequest) return
      response.value = null
      error.value = e
    }
    finally {
      if (request === latestRequest) isReady.value = true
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
    if (isBlankEntityQuery(query.value) || QUERY_OPERATOR.test(query.value)) return {}
    await useStructuredEntityModelStore().fetchOnce()
    const linkProperties = linkPropertyNames().map(property => `ftm_${property}`)
    if (!linkProperties.length) return {}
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
    if (request !== latestRequest) return
    const edges = await resolveEdges(request)
    // Every end of every edge, the page's own included: a far end can be another hit of the page,
    // and resolving it here keeps one place to read every linked entity from.
    const entityIds = uniq([...hits.value.flatMap(hit => linkedEntityIds(hit._source)), ...edges.flatMap(edge => edgeEndIds(edge, edgeSchemaByType.value))])
    if (request !== latestRequest || !entityIds.length) return
    try {
      const result = await elasticsearch.getEntitiesByIds({ indices: hitProjects(hits.value), entityIds })
      if (request !== latestRequest) return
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
    if (!schemata.length || !hits.value.length) return []
    try {
      const result = await elasticsearch.getEdgesTo({
        indices: hitProjects(hits.value),
        entityIds: uniq(hits.value.map(hit => hit._source?.entityId).filter(Boolean)),
        types: schemata.map(schema => schema.type),
        properties: uniq(schemata.flatMap(schema => [schema.source, schema.target])).map(end => `ftm_${end}`),
        size: MAX_EDGES
      })
      if (request !== latestRequest) return []
      edgeHits.value = result?.hits?.hits ?? []
      return edgeHits.value
    }
    catch {
      // Deliberate fallback: no reverse row. The direct links do not depend on the edges.
      return []
    }
  }

  /**
   * The rows of entities linked to `entityId` through an edge of `project`: one per edge schema
   * and far end property, holding the resolved far entities. Unresolved far ends are dropped, and
   * so is a row left empty. The card orders them, by the label it gives them.
   */
  const reverseLinks = (project, entityId) => {
    const index = entitiesIndex(project)
    const rows = {}
    for (const edge of edgeHits.value.filter(hit => hit._index === index)) {
      const far = farEnd(edge, entityId, edgeSchemaByType.value)
      if (!far) continue
      const key = `${edge._source.entityType}.${far.property}`
      rows[key] ??= { key, edgeType: edge._source.entityType, property: far.property, linked: [] }
      rows[key].linked.push(...far.ids.map(id => linkedHit(project, id)).filter(Boolean))
    }
    return Object.values(rows)
      .map(row => ({ ...row, linked: uniq(row.linked) }))
      .filter(row => row.linked.length)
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
    response,
    error,
    isReady,
    hits,
    total,
    isEmpty,
    linkedHits,
    edgeHits,
    search,
    reset,
    linkedHit,
    hitById,
    reverseLinks
  }
})

// The projects the hits come from, read from their `<project>.entities` index.
function hitProjects(hits) {
  return uniq(hits.map(hitProject).filter(Boolean))
}

// The two ends of an edge, as the ontology names them, with the ids each holds.
function edgeEnds(edge, schemaByType) {
  const schema = schemaByType[edge._source?.entityType]
  if (!schema) return []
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
