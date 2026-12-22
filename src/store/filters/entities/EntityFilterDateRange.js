import EntityFilterDate from './EntityFilterDate'

const EPOCH_MILLIS = 'epoch_millis'
const MATCH_NONE = Object.freeze({ match_none: {} })

/**
 * Filter on a range of a date field of the source documents. The histogram counts per year and
 * only feeds the chart of the range picker. A range is held as `"start:end"` in milliseconds.
 */
export default class EntityFilterDateRange extends EntityFilterDate {
  /** The size of a histogram bucket. */
  calendarInterval = '1y'

  /**
   * @param {object} [options] - See `EntityFilterText`.
   */
  constructor(options = {}) {
    super(options)
    this.component = 'EntityFilterDateRange'
    this.hideSearch = true
  }

  /**
   * @param {string[]} values - The selected range, as one `"start:end"` value
   * @returns {object} The query clause matching it, whichever order its bounds come in. Nothing
   * for a bound that is not a number: elasticsearch reads a null bound as an open side.
   */
  clause(values) {
    const [first, second = first] = values[0].split(':').map(Number)
    if (!Number.isFinite(first) || !Number.isFinite(second)) {
      return MATCH_NONE
    }
    const gte = Math.min(first, second)
    const lte = Math.max(first, second)
    return { range: { [this.key]: { gte, lte, format: EPOCH_MILLIS } } }
  }

  /**
   * The years of the chart. A selected range is no year: it gets no zero row.
   * @param {object} result - The raw elasticsearch response
   * @returns {Array<{value: string, count: number}>} The facet entries
   */
  facet(result) {
    return super.facet(result)
  }
}
