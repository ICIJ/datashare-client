import get from 'lodash/get'
import DocumentFilterText from './DocumentFilterText'

import DisplayExtractionLevel from '@/components/Display/DisplayExtractionLevel'
import { getExtractionLevelTranslationKey } from '@/utils/utils'
import { ORDER_BY, SORT_BY } from '@/enums/pathTree'

/**
 * Filter by extraction depth (root document, first-level attachment, etc.).
 * Sorts by bucket key ascending by default so levels appear in natural order.
 */
export default class DocumentFilterExtractionLevel extends DocumentFilterText {
  /**
   * @param {{key: number}} item - Bucket whose key is the extraction level.
   * @returns {string} Translation key for the level label.
   */
  itemLabel(item) {
    return getExtractionLevelTranslationKey(item.key)
  }

  /** @returns {string} Sort field, defaulting to `_key` for natural order. */
  get sortBy() {
    return get(this, ['state', 'sortFilters', this.name, 'sortBy'], SORT_BY.KEY)
  }

  /** @returns {string} Sort direction, defaulting to `asc`. */
  get orderBy() {
    return get(this, ['state', 'sortFilters', this.name, 'orderBy'], ORDER_BY.ASC)
  }

  /** @returns {object} Display component used to render selected values. */
  static get display() {
    return DisplayExtractionLevel
  }
}
