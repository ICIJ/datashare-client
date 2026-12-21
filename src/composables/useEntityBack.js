import { computed, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import omit from 'lodash/omit'

import { elasticsearch } from '@/api/elasticsearch'
import { entityCaption } from '@/composables/useEntityProperties'
import { ENTITY_VIEW_QUERY_KEYS } from '@/enums/entityList'
import { useEntityStore } from '@/store/modules/entity'
import { readEntityTrail } from '@/utils/entityTrail'

/**
 * Where the back of the open entity goes, and its label: the entity a panel link left, named
 * after it, along the whole trail; otherwise the list. Shared by the back button and the back
 * shortcut so both always go to the same place.
 */
/**
 * @param {Object} [options]
 * @param {Function} [options.listQuery] - The query of the list to go back with; by default the
 *   route query without the open entity's own keys
 */
export function useEntityBack({ listQuery: getListQuery = null } = {}) {
  const { t } = useI18n()
  const route = useRoute()
  const entityStore = useEntityStore()

  const trail = computed(() => readEntityTrail(route.query))
  const source = computed(() => trail.value.at(-1) ?? null)
  const sourceKey = computed(() => (source.value ? `${source.value.project}/${source.value.id}` : null))
  const listQuery = computed(() => (getListQuery ? getListQuery() : omit(route.query, ENTITY_VIEW_QUERY_KEYS)))

  // Read live: the list may land after the open entity, and then holds the source for free.
  const listedHit = computed(() => (source.value ? entityStore.hitById(source.value.project, source.value.id) : null))
  // The fetched hit of the source, `null` while it loads, `false` when it cannot be read.
  const fetchedHit = shallowRef(null)
  const sourceHit = computed(() => listedHit.value ?? fetchedHit.value)

  async function load(key, previous, onCleanup) {
    fetchedHit.value = null
    if (!key || listedHit.value) {
      return
    }
    const { project, id } = source.value
    // Aborted when the trail moves on: a late answer would name an entity no longer the source.
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    try {
      const result = await elasticsearch.getEntityById({ project, id, signal: controller.signal })
      if (!controller.signal.aborted) {
        fetchedHit.value = result?.hits?.hits?.[0] ?? false
      }
    }
    catch {
      if (!controller.signal.aborted) {
        fetchedHit.value = false
      }
    }
  }

  watch(sourceKey, load, { immediate: true })

  // A source that cannot be read is no place to go back to: the list is.
  const hasSource = computed(() => !!source.value && sourceHit.value !== false)
  const name = computed(() => (sourceHit.value ? entityCaption(sourceHit.value._source) : null))

  const backRoute = computed(() => {
    if (!hasSource.value) {
      return { name: 'entity.list', query: listQuery.value }
    }
    const rest = trail.value.slice(0, -1).map(({ project, id }) => `${project}/${id}`)
    const query = rest.length ? { ...listQuery.value, from: rest } : listQuery.value
    return { name: 'entity.view', params: { ...source.value }, query }
  })

  const label = computed(() => {
    if (!hasSource.value) {
      return t('entity.backToList')
    }
    return name.value ? t('entity.backTo', { name: name.value }) : t('entity.back')
  })

  return { route: backRoute, label, name, hasSource }
}
