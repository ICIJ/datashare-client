import EntityFilterText from './EntityFilterText'

import { MATCH_NONE } from '@/api/elasticsearch/shared'
import { humanMonthDate } from '@/utils/humanDate'

const EPOCH_MILLIS = 'epoch_millis'

/**
 * Filter on a date field of the source documents, counted per month with a `date_histogram`
 * aggregation. A month is held as its UTC start in milliseconds.
 */
export default class EntityFilterDate extends EntityFilterText {
  /** The size of a histogram bucket. */
  calendarInterval = '1M'

  /**
   * @param {string[]} indices - The searched project names
   * @returns {object} The aggregations counting the documents per bucket, under `buckets`
   */
  bucketAggregations() {
    const histogram = {
      field: this.key,
      calendar_interval: this.calendarInterval,
      min_doc_count: 1,
      order: { _key: 'desc' }
    }
    return { buckets: { date_histogram: histogram } }
  }

  /**
   * @param {string[]} values - The selected months
   * @returns {object} The query clause matching any of them
   */
  clause(values) {
    const should = values.map(value => this.monthClause(value))
    return { bool: { should, minimum_should_match: 1 } }
  }

  /**
   * @param {string} value - A month, as its start in milliseconds
   * @returns {object} The clause matching that month. Nothing for a value that is not a number:
   * elasticsearch reads a null bound as an open side.
   */
  monthClause(value) {
    if (!Number.isFinite(Number(value))) {
      return MATCH_NONE
    }
    return { range: { [this.key]: this.monthRange(value) } }
  }

  /**
   * @param {string} value - A month, as its start in milliseconds
   * @returns {object} The range from the start of the month to the start of the next one
   */
  monthRange(value) {
    const start = new Date(Number(value))
    const year = start.getUTCFullYear()
    const month = start.getUTCMonth()
    const next = Date.UTC(year, month + 1, 1)
    return { gte: start.getTime(), lt: next, format: EPOCH_MILLIS }
  }

  /**
   * @param {number} key - A bucket key
   * @returns {string} The month as the selection and the URL hold it
   */
  bucketValue(key) {
    return String(key)
  }

  /**
   * @param {string} value - A month
   * @returns {string} The month and its year
   */
  itemLabel(value) {
    const locale = localStorage.getItem('locale') ?? 'en'
    const start = new Date(Number(value))
    const year = start.getUTCFullYear()
    const month = start.getUTCMonth()
    const localStart = new Date(year, month, 1)
    return humanMonthDate(localStart, locale)
  }
}
