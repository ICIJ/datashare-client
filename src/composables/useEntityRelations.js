import { computed, ref, shallowRef, toValue, watch } from 'vue'
import keyBy from 'lodash/keyBy'

import { elasticsearch } from '@/api/elasticsearch'
import { linkedEntityIds } from '@/composables/useEntityProperties'

/**
 * The relations of one entity, for its panel: the entities its link properties point at, looked up
 * in its own project only (FtM ids repeat across projects).
 *
 * Unlike the list store, which resolves the links of a whole page with a shared cap, this fetches
 * for the one open entity, so a deep-linked entity, or one off the list page, has all of them.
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
  const count = computed(() => null)

  const linkedHit = entityId => hits.value[entityId]

  async function load([projectName], previous, onCleanup) {
    // Aborted when another entity opens or the panel goes: a late response belongs to an entity no
    // longer open.
    const controller = new AbortController()
    const { signal } = controller
    onCleanup(() => controller.abort())
    const ids = linkedEntityIds(toValue(entity))
    hits.value = {}
    error.value = null
    isLoading.value = !!ids.length
    if (!ids.length) return
    try {
      const result = await elasticsearch.getEntitiesByIds({ indices: [projectName], entityIds: ids, signal })
      if (!signal.aborted) hits.value = keyBy(result?.hits?.hits ?? [], hit => hit._source?.entityId)
    }
    catch (e) {
      if (!signal.aborted) error.value = e
    }
    finally {
      if (!signal.aborted) isLoading.value = false
    }
  }

  // The link ids are part of the key: they depend on the ontology, which can arrive after the entity.
  watch(
    [() => toValue(project), () => toValue(entity)?.entityId, () => linkedEntityIds(toValue(entity)).join()],
    load,
    { immediate: true }
  )

  return { linkedHit, edgeRows, count, isLoading, error }
}
