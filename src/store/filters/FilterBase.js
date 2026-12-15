/**
 * Fields shared by the document and entity filters: what names the filter
 * and where the filters panel shows it.
 */
export default class FilterBase {
  /**
   * @param {object} [options]
   * @param {string} options.name - Unique filter name (route query key, i18n key).
   * @param {string} options.key - Elasticsearch field (or `_index` / `_id`) aggregated on.
   * @param {object} [options.icon=null] - Icon component rendered next to the filter title.
   * @param {number} [options.order=null] - Display order in the filter panel.
   * @param {string} [options.section=null] - Panel section this filter belongs to.
   */
  constructor({ name, key, icon = null, order = null, section = null } = {}) {
    this.name = name
    this.key = key
    this.icon = icon
    this.order = order
    this.section = section
  }
}
