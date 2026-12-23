import { EntityFilterCreators } from '@/store/filters/entities'

describe('EntityFilterCreators.js', () => {
  const filter = new EntityFilterCreators({ name: 'creators', key: 'creators' })
  const unknown = EntityFilterCreators.UNKNOWN
  const noCreator = { bool: { must_not: { exists: { field: 'creators' } } } }

  it('counts the entities without a creator under the unknown value', () => {
    const { buckets } = filter.bucketAggregations(['a'])
    expect(buckets.terms).toEqual({ field: 'creators', size: 200, missing: unknown })
  })

  it('matches the ticked creators', () => {
    const clause = filter.clause(['jdoe'])
    expect(clause).toEqual({ bool: { should: [{ terms: { creators: ['jdoe'] } }], minimum_should_match: 1 } })
  })

  it('matches the entities without a creator for the unknown value', () => {
    const clause = filter.clause([unknown])
    expect(clause).toEqual({ bool: { should: [noCreator], minimum_should_match: 1 } })
  })

  it('matches a ticked creator or no creator at all', () => {
    const clause = filter.clause(['jdoe', unknown])
    expect(clause.bool.should).toEqual([{ terms: { creators: ['jdoe'] } }, noCreator])
  })

  it('labels the unknown value with its translation key and a creator with its id', () => {
    expect(filter.itemLabel(unknown)).toBe('entity.filters.unknownCreator')
    expect(filter.itemLabel('jdoe')).toBe('jdoe')
  })
})
