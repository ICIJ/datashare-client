import { EntityFilterDateRange } from '@/store/filters/entities'

describe('EntityFilterDateRange.js', () => {
  const range = new EntityFilterDateRange({ name: 'creationDate', key: 'sourceDocuments.metadata.tika_metadata_dcterms_created' })

  it('counts the documents per year', () => {
    expect(range.bucketAggregations().buckets.date_histogram.calendar_interval).toBe('1y')
  })

  it('renders as a range picker', () => {
    expect(range.component).toBe('EntityFilterDateRange')
  })

  it('matches the range whichever order its bounds come in', () => {
    const expected = { range: { [range.key]: { gte: 100, lte: 200, format: 'epoch_millis' } } }
    expect(range.clause(['200:100'])).toEqual(expected)
  })

  it('matches nothing for a range whose bounds are not numbers', () => {
    expect(range.clause(['foo'])).toEqual({ match_none: {} })
    expect(range.clause(['100:bar'])).toEqual({ match_none: {} })
  })

  it('adds no zero row for the selected range', () => {
    const result = { aggregations: { creationDate: { buckets: { buckets: [{ key: 1577836800000, doc_count: 4 }] } } } }
    expect(range.facet(result, ['100:200'])).toEqual([{ value: '1577836800000', count: 4 }])
  })
})
