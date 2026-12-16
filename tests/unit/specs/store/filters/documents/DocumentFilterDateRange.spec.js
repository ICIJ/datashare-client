import DocumentFilterDateRange from '@/store/filters/documents/DocumentFilterDateRange'

describe('DocumentFilterDateRange.js', () => {
  it('buckets by year without an interval', () => {
    expect(DocumentFilterDateRange.getIntervalAgg().calendar_interval).toBe('1y')
  })
})
