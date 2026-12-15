import { readonly, ref, shallowRef, toValue, watch } from 'vue'
import keyBy from 'lodash/keyBy'
import sumBy from 'lodash/sumBy'
import uniq from 'lodash/uniq'

import { elasticsearch } from '@/api/elasticsearch'
import { edgeSchemata, linkedEntityIds } from '@/composables/useEntityProperties'
import { farEnd } from '@/store/modules/entity'

/**
 * How many edges of one type and end the panel reads. The rest are counted, not loaded.
 */
const MAX_EDGES_PER_ROW = 50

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
  // The links plus every edge, the ones past the cap included. Null until known.
  const total = ref(null)
  const count = readonly(total)

  const linkedHit = entityId => hits.value[entityId]

  const fetchEntities = (indices, entityIds, signal) => {
    if (!entityIds.length) return Promise.resolve([])
    return elasticsearch.getEntitiesByIds({ indices, entityIds, signal }).then(result => result?.hits?.hits ?? [])
  }

  const fetchEdges = (indices, current, signal) => {
    const schemata = edgeSchemata()
    if (!schemata.length || !current?.entityId) return Promise.resolve({ aggregations: null })
    const properties = uniq(schemata.flatMap(schema => [schema.source, schema.target])).map(end => `${current.model}_${end}`)
    const types = schemata.map(schema => schema.type)
    return elasticsearch.getEdgesTo({ indices, entityIds: [current.entityId], types, properties, sizePerRow: MAX_EDGES_PER_ROW, signal })
  }

  // One row per edge and far end, then one "+ N more" item per bucket the cap cut.
  // A bucket per end property matches every edge type holding that property, as an end or not
  // (Payment holds `contract`, an end of ContractAward): keep a type only under one of its own ends.
  function typeBucketsOf(result, current) {
    const schemaByType = keyBy(edgeSchemata(), 'type')
    const isEnd = (endKey, type) => [schemaByType[type]?.source, schemaByType[type]?.target].some(end => endKey === `${current.model}_${end}`)
    return (result?.aggregations?.projects?.buckets ?? []).flatMap((projectBucket) => {
      return Object.entries(projectBucket)
        .filter(([, value]) => value?.buckets)
        .flatMap(([endKey, endBucket]) => {
          return endBucket.buckets.flatMap(idBucket => (idBucket.types?.buckets ?? []).filter(typeBucket => isEnd(endKey, typeBucket.key)))
        })
    })
  }

  function rowsOf(typeBuckets, current) {
    const schemaByType = keyBy(edgeSchemata(), 'type')
    return typeBuckets.flatMap(({ key: edgeType, doc_count: total, edges }) => {
      const read = edges?.hits?.hits ?? []
      const rows = read.flatMap((edge) => {
        const far = farEnd(edge, current.entityId, schemaByType)
        return far ? far.ids.map(farId => ({ key: `${edge._id}/${farId}`, edgeType, property: far.property, edge, farId })) : []
      })
      const leftOut = total - read.length
      const property = rows[0]?.property
      return leftOut > 0 && property ? [...rows, { key: `${edgeType}/${property}/more`, edgeType, property, leftOut }] : rows
    })
  }

  async function load([projectName], previous, onCleanup) {
    // Aborted when another entity opens or the panel goes: a late response belongs to an entity no
    // longer open.
    const controller = new AbortController()
    const { signal } = controller
    onCleanup(() => controller.abort())
    const current = toValue(entity)
    const indices = [projectName]
    hits.value = {}
    edgeRows.value = []
    total.value = null
    error.value = null
    isLoading.value = !!current
    if (!current) return
    try {
      const linkIds = linkedEntityIds(current)
      // A failed edge request still leaves the links to resolve.
      let edgesFailed = false
      const edgesOrNone = fetchEdges(indices, current, signal).catch((e) => {
        if (!signal.aborted) {
          error.value = e
        }
        edgesFailed = true
        return { aggregations: null }
      })
      const [linked, edgesResult] = await Promise.all([fetchEntities(indices, linkIds, signal), edgesOrNone])
      const typeBuckets = typeBucketsOf(edgesResult, current)
      const rows = rowsOf(typeBuckets, current)
      const farIds = uniq(rows.map(row => row.farId).filter(id => id && !linkIds.includes(id)))
      const far = await fetchEntities(indices, farIds, signal).catch((e) => {
        if (!signal.aborted) {
          error.value = e
        }
        return []
      })
      if (signal.aborted) return
      hits.value = keyBy([...linked, ...far], hit => hit._source?.entityId)
      edgeRows.value = rows
      total.value = edgesFailed ? null : linkIds.length + sumBy(typeBuckets, 'doc_count')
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
