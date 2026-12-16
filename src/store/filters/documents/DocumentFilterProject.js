import DocumentFilterText from './DocumentFilterText'

import DisplayProject from '@/components/Display/DisplayProject'

/**
 * Filter on the Elasticsearch `_index` so the user can restrict a search
 * to one or more Datashare projects.
 */
export default class DocumentFilterProject extends DocumentFilterText {
  constructor(options) {
    super(options)
    this.component = 'FilterTypeProject'
  }

  /** @returns {object} Display component used to render selected values. */
  static get display() {
    return DisplayProject
  }
}
