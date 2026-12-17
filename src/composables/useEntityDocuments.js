import { computed, ref, shallowRef, toValue, watch } from 'vue'
import uniq from 'lodash/uniq'

import { elasticsearch } from '@/api/elasticsearch'
import { MAX_RESULT_WINDOW } from '@/api/elasticsearch/shared'
import Document from '@/api/resources/Document'
import { entityPropertyValues } from '@/composables/useEntityProperties'

// What a document card shows: title, thumbnail, path, creation date. The size lets a thumbnail
// go through the preview server rather than download a large image whole. Never the whole source:
// it holds the full text.
export const ENTITY_DOCUMENT_FIELDS = Object.freeze([
  'title',
  'path',
  'extractionLevel',
  'contentType',
  'contentLength',
  'metadata.tika_metadata_resourcename',
  'metadata.tika_metadata_dcterms_created'
])

/**
 * The documents an entity was extracted from, read from its project index with one `ids` request.
 * Each hit carries its `_routing`, the root document id an embedded document needs to open on the
 * right shard.
 *
 * @param {Function|Ref<string>} project - The project, whose index holds the documents.
 * @param {Function|Ref<Object|null>} entity - The entity `_source`.
 */
export function useEntityDocuments(project, entity) {
  const documentIds = computed(() => uniq(entityPropertyValues(toValue(entity), 'documentIds')))
  const documents = shallowRef([])
  const isLoading = ref(false)
  const error = ref(null)

  async function load([index], previous, onCleanup) {
    const ids = documentIds.value
    // Aborted when another entity opens: a late response belongs to an entity no longer open.
    const controller = new AbortController()
    const { signal } = controller
    onCleanup(() => controller.abort())
    documents.value = []
    error.value = null
    isLoading.value = !!ids.length
    if (!ids.length) return
    try {
      const cappedIds = ids.slice(0, MAX_RESULT_WINDOW)
      const { hits } = await elasticsearch.getDocumentsByIds(index, cappedIds, ENTITY_DOCUMENT_FIELDS, signal)
      if (signal.aborted) return
      const byId = new Map(hits.hits.map(hit => [hit._id, hit]))
      // In the entity's order. An id the index no longer holds has nothing to show and is dropped.
      documents.value = ids.filter(id => byId.has(id)).map(id => new Document(byId.get(id)))
    }
    catch (e) {
      if (!signal.aborted) error.value = e
    }
    finally {
      if (!signal.aborted) isLoading.value = false
    }
  }

  // On the ids, not the entity: the list hands over a new but equal entity each time it reloads.
  watch([() => toValue(project), () => documentIds.value.join('\n')], load, { immediate: true })

  return { documentIds, documents, isLoading, error }
}
