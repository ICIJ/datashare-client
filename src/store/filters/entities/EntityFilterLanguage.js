import EntityFilterText from './EntityFilterText'

/**
 * Filter on the language of the source documents, labelled like the document search.
 */
export default class EntityFilterLanguage extends EntityFilterText {
  /**
   * @param {string} value - An ISO language code
   * @returns {string} The i18n key of the language
   */
  itemLabel(value) {
    return `filter.lang.${value}`
  }
}
