import { useUrlParam } from '@/composables/useUrlParam'

/**
 * Creates a reactive page number synchronized with the 'page' URL query parameter.
 *
 * @param {number} [max=Infinity] - The maximum page number allowed.
 * @param {Object} [options={}]
 * @param {Object|string|null} [options.to=null] - The route a page change navigates to, when it
 * must leave the current one (e.g. back to a list from one of its child routes).
 * @returns {ComputedRef<number>} - A computed reactive reference to the current page number.
 */

export function useUrlPageParam(max = Infinity, { to = null } = {}) {
  return useUrlParam('page', {
    transform: value => Math.min(parseInt(value), max),
    initialValue: 1,
    to
  })
}
