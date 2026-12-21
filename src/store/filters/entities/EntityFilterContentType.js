import uniq from 'lodash/uniq'

import EntityFilterText from './EntityFilterText'
import contentTypeCategories from '@/utils/contentTypeCategories.json'
import { getDocumentTypeLabel } from '@/utils/utils'

const CATEGORIES = Object.keys(contentTypeCategories)

/**
 * @param {string} value - A value of the file types filter
 * @returns {boolean} Whether it names a content type category rather than a content type
 */
export function isContentTypeCategory(value) {
  return CATEGORIES.includes(value)
}

/**
 * Filter on the content type of the source documents. Its values are content types and content
 * type categories together, matched on their own field and OR-combined.
 */
export default class EntityFilterContentType extends EntityFilterText {
  constructor(options = {}) {
    super(options)
    this.component = 'EntityFilterFileTypes'
    this.categoryKey = `${this.key}Category`
  }

  /**
   * @param {string[]} values - The selected content types and categories
   * @returns {object} The query clause matching any of them
   */
  clause(values) {
    const types = values.filter(value => !isContentTypeCategory(value))
    const categories = values.filter(isContentTypeCategory)
    const clauses = []
    if (types.length) {
      clauses.push({ terms: { [this.key]: types } })
    }
    if (categories.length) {
      clauses.push({ terms: { [this.categoryKey]: categories } })
    }
    if (clauses.length === 1) {
      return clauses[0]
    }
    return { bool: { should: clauses, minimum_should_match: 1 } }
  }

  /**
   * @param {string[]} indices - The searched project names
   * @returns {object} The content type counts under `buckets`, the category counts under `categories`
   */
  bucketAggregations(indices) {
    const aggregations = super.bucketAggregations(indices)
    const categories = { terms: { field: this.categoryKey, size: CATEGORIES.length } }
    return { ...aggregations, categories }
  }

  /**
   * @returns {number} How many content types to count, all of them
   */
  bucketSize() {
    return 1000
  }

  /**
   * @param {string} value - A content type
   * @returns {string} Its label
   */
  itemLabel(value) {
    return getDocumentTypeLabel(value)
  }

  /**
   * The content type entries followed by the category entries. A category counts the entities
   * with a document of it once, whatever the number of its content types.
   * @param {object} result - The raw elasticsearch response
   * @param {string[]} [selected=[]] - The selected content types and categories
   * @returns {Array<{value: string, count: number}>} The facet entries
   */
  facet(result, selected = []) {
    const types = selected.filter(value => !isContentTypeCategory(value))
    const selectedCategories = selected.filter(isContentTypeCategory)
    const typeEntries = super.facet(result, types)
    const buckets = result?.aggregations?.[this.name]?.categories?.buckets ?? []
    const counted = buckets.map(bucket => ({ value: bucket.key, count: bucket.doc_count }))
    const known = counted.map(entry => entry.value)
    const missing = uniq(selectedCategories).filter(value => !known.includes(value))
    const zeroes = missing.map(value => ({ value, count: 0 }))
    return [...typeEntries, ...counted, ...zeroes]
  }
}
