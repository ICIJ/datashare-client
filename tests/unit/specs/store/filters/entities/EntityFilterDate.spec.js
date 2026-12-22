import { EntityFilterDate } from '@/store/filters/entities'

describe('EntityFilterDate.js', () => {
  const key = 'sourceDocuments.extractionDate'
  const filter = new EntityFilterDate({ name: 'indexingDate', key })
  const july = String(Date.UTC(2020, 6, 1))

  it('counts the documents per month, latest first', () => {
    const histogram = { field: key, calendar_interval: '1M', min_doc_count: 1, order: { _key: 'desc' } }
    expect(filter.bucketAggregations()).toEqual({ buckets: { date_histogram: histogram } })
  })

  it('matches a selected month from its start to the next one', () => {
    const range = { gte: 1593561600000, lt: 1596240000000, format: 'epoch_millis' }
    const expected = { bool: { should: [{ range: { [key]: range } }], minimum_should_match: 1 } }
    expect(filter.clause([july])).toEqual(expected)
  })

  it('ends December on the first of January of the next year', () => {
    const december = String(Date.UTC(2020, 11, 1))
    const [clause] = filter.clause([december]).bool.should
    expect(clause.range[key].lt).toBe(Date.UTC(2021, 0, 1))
  })

  it('matches nothing for a month that is not a number', () => {
    const [clause] = filter.clause(['foo']).bool.should
    expect(clause).toEqual({ match_none: {} })
  })

  it('holds a month as its start in milliseconds', () => {
    expect(filter.bucketValue(1593561600000)).toBe(july)
  })

  it('labels a month with its year', () => {
    expect(filter.itemLabel(july)).toContain('2020')
  })

  describe('west of UTC', () => {
    const timeZone = process.env.TZ

    beforeEach(() => {
      process.env.TZ = 'America/New_York'
    })

    afterEach(() => {
      if (timeZone === undefined) {
        delete process.env.TZ
      }
      else {
        process.env.TZ = timeZone
      }
    })

    it('labels January in January of the same year', () => {
      const january = String(Date.UTC(2020, 0, 1))
      expect(filter.itemLabel(january)).toBe('Jan 2020')
    })
  })

  it('renders as a list', () => {
    expect(filter.component).toBe('EntityFilterList')
  })
})
