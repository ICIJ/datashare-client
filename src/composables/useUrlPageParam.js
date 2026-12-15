import { useUrlParam } from '@/composables/useUrlParam'

const FIRST_PAGE = 1
export const PAGE_QUERY_KEY = 'page'

/**
 * Creates a reactive page number synchronized with the 'page' URL query parameter.
 *
 * @param {Object} [options={}]
 * @param {Object|string|null} [options.to=null] - The route a page change navigates to, when it
 * must leave the current one (e.g. back to a list from one of its child routes).
 * @returns {ComputedRef<number>} - A computed reactive reference to the current page number.
 */

export function useUrlPageParam({ to = null } = {}) {
  return useUrlParam(PAGE_QUERY_KEY, {
    transform: (value) => {
      const parsed = parseInt(value)
      const page = Number.isNaN(parsed) ? FIRST_PAGE : parsed
      return Math.max(FIRST_PAGE, page)
    },
    initialValue: FIRST_PAGE,
    to
  })
}
