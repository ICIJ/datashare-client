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
export const MAX_EDGES_PER_ROW = 50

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

// One row per edge of one type and far end, and how many edges had one. An edge holding the entity
// on both ends has no far end: no row, and no place in "+ N more".
function edgeRowsOf(read, edgeType, current, schemaByType) {
  const resolved = read.map(edge => [edge, farEnd(edge, current.entityId, schemaByType)]).filter(([, far]) => far)
  const rows = resolved.flatMap(([edge, far]) => {
    return far.ids.map(farId => ({ key: `${edge._id}/${farId}`, edgeType, property: far.property, edge, farId }))
  })
  return { rows, resolved: resolved.length }
}

// The edge rows, then one "+ N more" item per bucket the cap cut. The item keeps what the next page
// needs: the end holding the entity, and the last edge read.
function rowsOf(typeBuckets, current, schemaByType, selfCount) {
  return typeBuckets.flatMap((bucket) => {
    const { key: edgeType, doc_count: total, edges, property: nearProperty } = bucket
    const read = edges?.hits?.hits ?? []
    const { rows, resolved } = edgeRowsOf(read, edgeType, current, schemaByType)
    const leftOut = Math.max(0, total - selfCount(bucket) - resolved)
    const property = rows[0]?.property
    if (leftOut <= 0 || !property) return rows
    const after = read.at(-1)?._source?.entityId
    return [...rows, { key: `${edgeType}/${property}/more`, edgeType, property, nearProperty, after, leftOut, loading: false }]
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
 * one per capped group, `{ key, edgeType, property, nearProperty, after, leftOut, loading }`,
 * `property` being the far end and `nearProperty` the end holding the entity. `loadMore(item)`
 * appends the next page of a capped group before its item.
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

  // The open entity's: a page loaded past the cap shares it, so it drops with the entity too.
  let controller = null

  async function load([projectName], previous, onCleanup) {
    // Aborted when another entity opens or the panel goes: a late response belongs to an entity no
    // longer open.
    const current = new AbortController()
    controller = current
    const { signal } = current
    onCleanup(() => current.abort())
    const open = toValue(entity)
    hits.value = {}
    edgeRows.value = []
    total.value = null
    error.value = null
    isLoading.value = !!open
    if (!open) return
    try {
      const relations = await fetchRelations({ indices: [projectName], current: open, schemata: edgeSchemata(), signal })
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

  const replaceRow = (row, rows) => {
    edgeRows.value = edgeRows.value.flatMap(item => (item.key === row.key ? rows : [item]))
  }

  /**
   * Appends the next page of a capped group of edges before its "+ N more" item, which goes once
   * every edge is loaded. Rejects when the page fails, leaving the rows as they were.
   * @param {object} row - The "+ N more" item of `edgeRows`.
   */
  async function loadMore(row) {
    const latest = edgeRows.value.find(item => item.key === row.key)
    if (!latest || latest.loading || !controller) return
    const { signal } = controller
    const current = toValue(entity)
    const index = toValue(project)
    replaceRow(latest, [{ ...latest, loading: true }])
    try {
      const result = await elasticsearch.getEdgesOf({
        index,
        entityId: current.entityId,
        type: latest.edgeType,
        property: latest.nearProperty,
        size: Math.min(MAX_EDGES_PER_ROW, latest.leftOut),
        searchAfter: latest.after,
        signal
      })
      if (signal.aborted) return
      const read = result?.hits?.hits ?? []
      const { rows, resolved } = edgeRowsOf(read, latest.edgeType, current, keyBy(edgeSchemata(), 'type'))
      const farIds = uniq(rows.map(item => item.farId).filter(id => !hits.value[id]))
      const far = await fetchEntities([index], farIds, signal)
      if (signal.aborted) return
      hits.value = { ...hits.value, ...keyBy(far, hit => hit._source?.entityId) }
      const leftOut = read.length ? Math.max(0, latest.leftOut - resolved) : 0
      const after = read.at(-1)?._source?.entityId ?? latest.after
      replaceRow(latest, leftOut > 0 ? [...rows, { ...latest, after, leftOut, loading: false }] : rows)
    }
    catch (e) {
      if (signal.aborted) return
      replaceRow(latest, [{ ...latest, loading: false }])
      throw e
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

  return { linkedHit, edgeRows, count, isLoading, error, loadMore }
}
