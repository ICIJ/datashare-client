import sortBy from 'lodash/sortBy'

import EntityFilterText from './EntityFilterText'

import { getExtractionLevelTranslationKey } from '@/utils/utils'

/**
 * Filter on the extraction level of the source documents, from the root documents to the deepest
 * attachments, labelled like the document search.
 */
export default class EntityFilterExtractionLevel extends EntityFilterText {
  /**
   * @param {number} key - A bucket key
   * @returns {string} The level as the selection and the URL hold it
   */
  bucketValue(key) {
    return String(key)
  }

  /**
   * @param {string} value - An extraction level
   * @returns {string} The i18n key of the level
   */
  itemLabel(value) {
    return getExtractionLevelTranslationKey(value)
  }

  /**
   * @param {object} result - The raw elasticsearch response
   * @param {string[]} [selected=[]] - The selected values
   * @returns {Array<{value: string, count: number}>} The facet entries, from the lowest level
   */
  facet(result, selected = []) {
    const entries = super.facet(result, selected)
    return sortBy(entries, entry => Number(entry.value))
  }
}
