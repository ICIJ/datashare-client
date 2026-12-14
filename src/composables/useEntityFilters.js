import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import castArray from 'lodash/castArray'
import zipObject from 'lodash/zipObject'

import { batchQueryParamUpdate } from '@/composables/useUrlParam'

export const ENTITY_FILTER_NAMES = Object.freeze(['entityType', 'project'])

const ENTITY_LIST_ROUTE = Object.freeze({ name: 'entity.list' })

export const includeKey = name => `f[${name}]`
export const excludeKey = name => `f[-${name}]`

export const ENTITY_FILTER_QUERY_KEYS = Object.freeze(ENTITY_FILTER_NAMES.flatMap(name => [includeKey(name), excludeKey(name)]))

// A lone value comes back from the router as a string, a repeated key as an array, a bare key as null.
function valuesOf(query, key) {
  return castArray(query[key] ?? []).filter(value => typeof value === 'string' && value !== '')
}

function selectionOf(query, name) {
  const included = valuesOf(query, includeKey(name))
  const excluded = valuesOf(query, excludeKey(name))
  return included.length || !excluded.length ? { values: included, exclude: false } : { values: excluded, exclude: true }
}

/**
 * The selection of the entities list filters, held by the URL as `f[name]` (included) and
 * `f[-name]` (excluded), like the document search.
 */
export function useEntityFilters() {
  const route = useRoute()
  const router = useRouter()

  const filters = computed(() => {
    const selections = ENTITY_FILTER_NAMES.map(name => selectionOf(route.query, name))
    return zipObject(ENTITY_FILTER_NAMES, selections)
  })

  /**
   * A new selection is a new list: it goes back to the first page and closes the open entity.
   * @param {'entityType'|'project'} name - The filter
   * @param {{values: string[], exclude: boolean}} selection - The new selection
   */
  function setFilter(name, { values, exclude }) {
    const selected = values.length ? values : undefined
    const included = exclude ? undefined : selected
    const excluded = exclude ? selected : undefined
    const keys = [includeKey(name), excludeKey(name), 'page']
    batchQueryParamUpdate(router, route, ENTITY_LIST_ROUTE, keys, [included, excluded, undefined])
  }

  return { filters, setFilter }
}
