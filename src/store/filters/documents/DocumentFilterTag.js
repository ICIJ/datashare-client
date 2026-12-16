import DocumentFilterText from './DocumentFilterText'

import DisplayTags from '@/components/Display/DisplayTags'

/**
 * Filter on document `tags`. Inherits the default terms-aggregation
 * behavior from `DocumentFilterText` and only overrides the display component.
 */
export default class DocumentFilterTag extends DocumentFilterText {
  /** @returns {object} Display component used to render selected values. */
  static get display() {
    return DisplayTags
  }
}
