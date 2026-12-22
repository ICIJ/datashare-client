import uniq from 'lodash/uniq'

import { FILTER_SECTION } from '@/enums/filterSections'
import FilterBase from '@/store/filters/FilterBase'

const MAX_BUCKETS = 200

/**
 * Base entity filter. Matches a keyword field of the entities index and counts its values with a
 * `terms` aggregation. Unlike the document filters, it binds no store: the selection is passed in,
 * so the elasticsearch client can use it without importing a store.
 */
export default class EntityFilterText extends FilterBase {
  /**
   * @param {object} [options] - See `FilterBase` for `name`, `key`, `icon` and `order`.
   * @param {string} [options.section='entityInfo'] - Panel section this filter belongs to.
   * @param {boolean} [options.hideSearch=false] - Whether the panel hides the search of its values.
   */
  constructor(options = {}) {
    const { section = FILTER_SECTION.ENTITY_INFO, hideSearch = false } = options
    super({ ...options, section })
    this.hideSearch = hideSearch
    this.hasFacet = true
    this.component = 'EntityFilterList'
  }

  /**
   * @param {string[]} values - The selected values
   * @returns {object} The query clause matching any of them
   */
  clause(values) {
    return { terms: { [this.key]: values } }
  }

  /**
   * Counted over the whole index unless a context is given: then within the query and that
   * context, the selection of the other filters.
   * @param {string[]} indices - The searched project names
   * @param {object|null} [context=null] - The query the counts are restricted to
   * @returns {object} The aggregation, its buckets under `buckets`
   */
  aggregation(indices, context = null) {
    const aggs = this.bucketAggregations(indices)
    if (!context) {
      return { global: {}, aggs }
    }
    return { filter: context, aggs }
  }

  /**
   * @param {string[]} indices - The searched project names
   * @returns {object} The aggregations counting the values of this filter, under `buckets`
   */
  bucketAggregations(indices) {
    const size = this.bucketSize(indices)
    return { buckets: { terms: { field: this.key, size } } }
  }

  /**
   * @param {string} value - A value of this filter
   * @returns {string} The label of the value, or the i18n key of it
   */
  itemLabel(value) {
    return value
  }

  /**
   * @param {string[]} indices - The searched project names
   * @returns {number} How many buckets to count
   */
  bucketSize() {
    return MAX_BUCKETS
  }

  /**
   * @param {string} key - A bucket key
   * @returns {string|null} The value the selection and the URL hold for it, null when it has none
   */
  bucketValue(key) {
    return key
  }

  /**
   * The buckets of this filter as `{ value, count }`. A selected value without a bucket is kept at
   * zero, so a value taken from the URL that no entity has can still be unticked. A bucket without
   * a value is left out: the panel has nothing to name it with.
   * @param {object} result - The raw elasticsearch response
   * @param {string[]} [selected=[]] - The selected values
   * @returns {Array<{value: string, count: number}>} The facet entries
   */
  facet(result, selected = []) {
    const buckets = result?.aggregations?.[this.name]?.buckets?.buckets ?? []
    const counted = buckets.map((bucket) => {
      const value = this.bucketValue(bucket.key)
      return { value, count: bucket.doc_count }
    })
    const entries = counted.filter(entry => entry.value !== null)
    const known = entries.map(entry => entry.value)
    const uniqueSelected = uniq(selected)
    const missing = uniqueSelected.filter(value => !known.includes(value))
    const zeroes = missing.map(value => ({ value, count: 0 }))
    return [...entries, ...zeroes]
  }
}
