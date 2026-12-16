import FilterDateRange from '@/store/filters/FilterDateRange'

describe('FilterDateRange.js', () => {
  it('buckets by year without an interval', () => {
    expect(FilterDateRange.getIntervalAgg().calendar_interval).toBe('1y')
  })
})
