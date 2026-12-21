import { EntityFilterExtractionLevel } from '@/store/filters/entities'

describe('EntityFilterExtractionLevel.js', () => {
  const level = new EntityFilterExtractionLevel({ name: 'extractionLevel', key: 'sourceDocuments.extractionLevel' })

  it('labels a level with its translation key', () => {
    expect(level.itemLabel('1')).toBe('filter.level.level01')
  })

  it('lists the levels as strings, in ascending order, with the selected one at zero', () => {
    const result = { aggregations: { extractionLevel: { buckets: { buckets: [{ key: 1, doc_count: 9 }, { key: 0, doc_count: 3 }] } } } }
    const entries = level.facet(result, ['2'])
    expect(entries).toEqual([{ value: '0', count: 3 }, { value: '1', count: 9 }, { value: '2', count: 0 }])
  })
})
