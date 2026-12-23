import without from 'lodash/without'

import EntityFilterText from './EntityFilterText'

/**
 * Filter on the creators of an entity. An entity whose statements were written before their
 * user was stored, or by the CLI, has none: it is counted and matched under `UNKNOWN`.
 */
export default class EntityFilterCreators extends EntityFilterText {
  static UNKNOWN = '_unknown'

  /**
   * @param {string[]} indices - The searched project names
   * @returns {object} The aggregations counting the creators, the entities without one under `UNKNOWN`
   */
  bucketAggregations(indices) {
    const size = this.bucketSize(indices)
    const terms = { field: this.key, size, missing: EntityFilterCreators.UNKNOWN }
    return { buckets: { terms } }
  }

  /**
   * @param {string[]} values - The selected creators, `UNKNOWN` for the entities without one
   * @returns {object} The query clause matching any of them
   */
  clause(values) {
    const known = without(values, EntityFilterCreators.UNKNOWN)
    const should = []
    if (known.length) {
      should.push({ terms: { [this.key]: known } })
    }
    if (values.includes(EntityFilterCreators.UNKNOWN)) {
      should.push({ bool: { must_not: { exists: { field: this.key } } } })
    }
    return { bool: { should, minimum_should_match: 1 } }
  }

  /**
   * @param {string} value - A creator id, or `UNKNOWN`
   * @returns {string} The id, or the i18n key of the unknown creator
   */
  itemLabel(value) {
    if (value === EntityFilterCreators.UNKNOWN) {
      return 'entity.filters.unknownCreator'
    }
    return value
  }
}
