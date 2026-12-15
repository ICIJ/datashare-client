import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import castArray from 'lodash/castArray'

import { batchQueryParamUpdate } from '@/composables/useUrlParam'
import { PAGE_QUERY_KEY } from '@/composables/useUrlPageParam'
import { ENTITY_LIST_ROUTE } from '@/enums/entityList'
import { useEntityStore } from '@/store/modules/entity'
import { filterQueryKey } from '@/utils/filterQueryKey'

// A lone value comes back from the router as a string, a repeated key as an array, a bare key as null.
function valuesOf(query, key) {
  return castArray(query[key] ?? []).filter(value => typeof value === 'string' && value !== '')
}

function selectionOf(query, name) {
  const included = valuesOf(query, filterQueryKey(name))
  const excluded = valuesOf(query, filterQueryKey(name, { exclude: true }))
  // The included values win: the excluded ones only count on their own.
  if (excluded.length && !included.length) {
    return { values: excluded, exclude: true }
  }
  return { values: included, exclude: false }
}

/**
 * The selection of the entities list filters, held by the URL as `f[name]` (included) and
 * `f[-name]` (excluded), like the document search. Only the filters of the entity store are read,
 * so a filter a plugin registers gets its keys too.
 */
export function useEntityFilters() {
  const route = useRoute()
  const router = useRouter()
  const entityStore = useEntityStore()

  const names = computed(() => entityStore.instantiatedFilters.map(filter => filter.name))

  const queryKeys = computed(() => {
    const keysOf = name => [filterQueryKey(name), filterQueryKey(name, { exclude: true })]
    return names.value.flatMap(keysOf)
  })

  const selections = computed(() => {
    const selectionByName = name => [name, selectionOf(route.query, name)]
    const entries = names.value.map(selectionByName)
    return entries.filter(([, selection]) => selection.values.length)
  })

  const values = computed(() => {
    const entries = selections.value.map(([name, selection]) => [name, selection.values])
    return Object.fromEntries(entries)
  })

  const excludeFilters = computed(() => {
    const excluded = selections.value.filter(([, selection]) => selection.exclude)
    return excluded.map(([name]) => name)
  })

  /**
   * A new selection is a new list: it goes back to the first page and closes the open entity.
   * @param {string} name - The filter name
   * @param {{values: string[], exclude: boolean}} selection - The new selection
   */
  function setFilter(name, { values: picked, exclude }) {
    const selected = picked.length ? picked : undefined
    const included = exclude ? undefined : selected
    const excluded = exclude ? selected : undefined
    const keys = [filterQueryKey(name), filterQueryKey(name, { exclude: true }), PAGE_QUERY_KEY]
    batchQueryParamUpdate(router, route, ENTITY_LIST_ROUTE, keys, [included, excluded, undefined])
  }

  return { values, excludeFilters, queryKeys, setFilter }
}
