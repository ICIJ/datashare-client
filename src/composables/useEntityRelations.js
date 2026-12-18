import { readonly, ref, shallowRef, toValue, watch } from 'vue'
import keyBy from 'lodash/keyBy'
import sumBy from 'lodash/sumBy'
import uniq from 'lodash/uniq'

import { elasticsearch } from '@/api/elasticsearch'
import { edgeSchemata, linkedEntityIds } from '@/composables/useEntityProperties'
import { edgeEndProperties, edgeTypeBuckets, farEnd, selfEdgeCounts } from '@/store/modules/entity'

/**
 * How many edges of one type and end the panel reads. The rest are counted, not loaded.
 */
const MAX_EDGES_PER_ROW = 50

function fetchEntities(indices, entityIds, signal) {
  if (!entityIds.length) return Promise.resolve([])
  return elasticsearch.getEntitiesByIds({ indices, entityIds, signal }).then(result => result?.hits?.hits ?? [])
}

function fetchEdges(indices, current, schemata, signal) {
  if (!schemata.length || !current?.entityId) return Promise.resolve({ aggregations: null })
  const types = schemata.map(schema => schema.type)
  const properties = edgeEndProperties(schemata)
  const selfOf = { entityId: current.entityId, schemata }
  return elasticsearch.getEdgesTo({ indices, entityIds: [current.entityId], types, properties, sizePerRow: MAX_EDGES_PER_ROW, selfOf, signal })
}

// One row per edge and far end, then one "+ N more" item per bucket the cap cut. An edge holding
// the entity on both ends has no far end: no row, and no place in "+ N more".
function rowsOf(typeBuckets, current, schemaByType, selfCount) {
  return typeBuckets.flatMap((bucket) => {
    const { key: edgeType, doc_count: total, edges } = bucket
    const read = edges?.hits?.hits ?? []
    const resolved = read.map(edge => [edge, farEnd(edge, current.entityId, schemaByType)]).filter(([, far]) => far)
    const rows = resolved.flatMap(([edge, far]) => {
      return far.ids.map(farId => ({ key: `${edge._id}/${farId}`, edgeType, property: far.property, edge, farId }))
    })
    const leftOut = Math.max(0, total - selfCount(bucket) - resolved.length)
    const property = rows[0]?.property
    return leftOut > 0 && property ? [...rows, { key: `${edgeType}/${property}/more`, edgeType, property, leftOut }] : rows
  })
}

/**
 * The linked entities, edge rows and count of `current`, in its project. A failed edge or far end
 * request still leaves the links to resolve: it comes back as `error`. Without the edges, there is
 * no edge row and no count.
 */
async function fetchRelations({ indices, current, schemata, signal }) {
  const linkIds = linkedEntityIds(current)
  const schemaByType = keyBy(schemata, 'type')
  let edgeError = null
  const edgesOrNone = fetchEdges(indices, current, schemata, signal).catch((e) => {
    edgeError = e
    return { aggregations: null }
  })
  const [linked, edgesResult] = await Promise.all([fetchEntities(indices, linkIds, signal), edgesOrNone])
  const typeBuckets = edgeTypeBuckets(edgesResult, schemaByType)
  const selfCounts = selfEdgeCounts(edgesResult)
  // A self-edge sits in the bucket of each of its ends, and comes out of both.
  const selfCount = bucket => selfCounts[bucket.project]?.[bucket.key] ?? 0
  const rows = rowsOf(typeBuckets, current, schemaByType, selfCount)
  const farIds = uniq(rows.map(row => row.farId).filter(id => id && !linkIds.includes(id)))
  let farError = null
  const far = await fetchEntities(indices, farIds, signal).catch((e) => {
    farError = e
    return []
  })
  return {
    hits: keyBy([...linked, ...far], hit => hit._source?.entityId),
    rows,
    total: edgeError ? null : linkIds.length + sumBy(typeBuckets, bucket => bucket.doc_count - selfCount(bucket)),
    error: edgeError ?? farError
  }
}

/**
 * The relations of one entity, for its panel: the entities its link properties point at, and the
 * edges (Employment, Ownership...) pointing at it with the entity at their other end. Everything
 * is looked up in the entity's own project only: FtM ids repeat across projects.
 *
 * Unlike the list store, which resolves a whole page with a shared cap, this fetches for the one
 * open entity, so a deep-linked entity, or one off the list page, has all of them.
 *
 * `edgeRows` holds one item per edge and far end, `{ key, edgeType, property, edge, farId }`, and
 * one per capped group, `{ key, edgeType, property, leftOut }`, `property` being the far end.
 *
 * @param {Ref<string>|string} project - The project of the entity.
 * @param {Ref<object|null>|object} entity - The entity (`_source`), already loaded.
 */
export function useEntityRelations(project, entity) {
  // Keyed by entityId: one project holds each id once.
  const hits = shallowRef({})
  const edgeRows = shallowRef([])
  const isLoading = ref(false)
  const error = ref(null)
  // The links plus every edge, the ones past the cap included, but not the edges holding the
  // entity on both ends, which link it to nothing. Null until known.
  const total = ref(null)
  const count = readonly(total)

  const linkedHit = entityId => hits.value[entityId]

  async function load([projectName], previous, onCleanup) {
    // Aborted when another entity opens or the panel goes: a late response belongs to an entity no
    // longer open.
    const controller = new AbortController()
    const { signal } = controller
    onCleanup(() => controller.abort())
    const current = toValue(entity)
    hits.value = {}
    edgeRows.value = []
    total.value = null
    error.value = null
    isLoading.value = !!current
    if (!current) return
    try {
      const relations = await fetchRelations({ indices: [projectName], current, schemata: edgeSchemata(), signal })
      if (signal.aborted) return
      hits.value = relations.hits
      edgeRows.value = relations.rows
      total.value = relations.total
      error.value = relations.error
    }
    catch (e) {
      if (!signal.aborted) error.value = e
    }
    finally {
      if (!signal.aborted) isLoading.value = false
    }
  }

  // The link ids and the edge schemata are part of the key: both come from the ontology, which can
  // arrive after the entity.
  watch(
    [
      () => toValue(project),
      () => toValue(entity)?.entityId,
      () => linkedEntityIds(toValue(entity)).join(),
      () => edgeSchemata().length
    ],
    load,
    { immediate: true }
  )

  return { linkedHit, edgeRows, count, isLoading, error }
}
