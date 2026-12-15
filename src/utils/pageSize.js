import { PAGE_SIZE, PAGE_SIZE_OPTIONS } from '@/enums/pageSizes'

const MAX_PAGE_SIZE = Math.max(...PAGE_SIZE_OPTIONS)

/**
 * A page size read from the URL or the settings, within the page size options.
 * @param {string|number} value - The page size to read
 * @param {string|number} fallback - Used when `value` is malformed
 * @returns {number} The page size, or the default one when both are malformed
 */
export function parsePageSize(value, fallback) {
  const pageSize = parseInt(value) || parseInt(fallback) || PAGE_SIZE.DEFAULT
  const raised = Math.max(PAGE_SIZE.MIN, pageSize)
  return Math.min(raised, MAX_PAGE_SIZE)
}
