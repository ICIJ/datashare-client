import EntityFilterText from './EntityFilterText'

import { entitiesIndex, hitProject } from '@/api/elasticsearch/entities'

/**
 * Filter on the `_index` of the entities: it holds index names, so this filter reads and writes
 * project names instead.
 */
export default class EntityFilterProject extends EntityFilterText {
  clause(values) {
    const indices = values.map(entitiesIndex)
    return super.clause(indices)
  }

  // A project bucket per searched index at most, so the size follows the indices.
  bucketSize(indices) {
    return Math.max(indices.length, 1)
  }

  bucketValue(key) {
    return hitProject({ _index: key })
  }

  // A searched project without entities has no bucket, yet the panel still lists it.
  facet(result, selected = [], indices = []) {
    const listed = [...selected, ...indices]
    return super.facet(result, listed)
  }
}
