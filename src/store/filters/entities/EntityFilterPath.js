import trimEnd from 'lodash/trimEnd'

import EntityFilterText from './EntityFilterText'

/**
 * Filter on the folder of the source documents. The panel browses the folders as a tree, so it
 * counts no facet. A folder matches the entities whose documents sit in it or below it.
 */
export default class EntityFilterPath extends EntityFilterText {
  constructor(options = {}) {
    super(options)
    this.component = 'EntityFilterPath'
    this.hideSearch = true
    this.hasFacet = false
  }

  /**
   * @param {string[]} values - The selected folders, with or without a trailing slash
   * @returns {object} The query clause matching the documents in any of them or below
   */
  clause(values) {
    const folders = values.map(value => trimEnd(value, '/'))
    return { terms: { [`${this.key}.tree`]: folders } }
  }

  /**
   * @returns {null} The tree counts the folders itself
   */
  aggregation() {
    return null
  }

  /**
   * @returns {Array} No entry: the panel reads no facet of this filter
   */
  facet() {
    return []
  }
}
