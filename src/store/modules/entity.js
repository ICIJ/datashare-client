import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

import uniq from 'lodash/uniq'

import { elasticsearch, entitiesIndex } from '@/api/elasticsearch'
import { linkedEntityIds } from '@/composables/useEntityProperties'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

const INDEX_SUFFIX = entitiesIndex('')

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
  // The entities the hits of the page link to, resolved after the hits themselves.
  const linkedHits = ref([])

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
    linkedHits.value = []
    try {
      const result = await elasticsearch.searchEntities({
        indices: projects.value,
        query: query.value,
        from: from.value,
        perPage: perPage.value,
        sort: sort.value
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
   * Looks every entity the page links to up in one request. The ids need the ontology, which
   * says which properties are links.
   */
  const resolveLinks = async (request) => {
    await useStructuredEntityModelStore().fetchOnce()
    const entityIds = uniq(hits.value.flatMap(hit => linkedEntityIds(hit._source)))
    if (request !== latestRequest || !entityIds.length) return
    try {
      const result = await elasticsearch.getEntitiesByIds({ indices: hitProjects(hits.value), entityIds })
      if (request !== latestRequest) return
      linkedHits.value = result?.hits?.hits ?? []
    }
    catch {
      // Deliberate fallback: without the lookup a card shows no link row and keeps counting the
      // link in "+ N properties". The list itself loaded, so this is not the page's error.
      linkedHits.value = []
    }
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
    search,
    reset,
    linkedHit,
    hitById
  }
})

// The projects the hits come from, read from their `<project>.entities` index.
function hitProjects(hits) {
  return uniq(hits.map(hit => hit._index ?? '').filter(index => index.endsWith(INDEX_SUFFIX)).map(index => index.slice(0, -INDEX_SUFFIX.length)))
}
