import { EntityFilterContentType } from '@/store/filters/entities'
import { isContentTypeCategory } from '@/store/filters/entities/EntityFilterContentType'

describe('EntityFilterContentType.js', () => {
  const filter = new EntityFilterContentType({ name: 'contentType', key: 'sourceDocuments.contentType' })

  it('is rendered by the file types component', () => {
    expect(filter.component).toBe('EntityFilterFileTypes')
  })

  it('counts the content types and, next to them, the categories', () => {
    expect(filter.bucketAggregations(['a'])).toEqual({
      buckets: { terms: { field: 'sourceDocuments.contentType', size: 1000 } },
      categories: { terms: { field: 'sourceDocuments.contentTypeCategory', size: 8 } }
    })
  })

  it('wraps both counts in the aggregation', () => {
    const aggregation = filter.aggregation(['a'])
    expect(aggregation.global).toEqual({})
    expect(Object.keys(aggregation.aggs)).toEqual(['buckets', 'categories'])
  })

  it('matches content types on their own field', () => {
    expect(filter.clause(['application/pdf'])).toEqual({ terms: { 'sourceDocuments.contentType': ['application/pdf'] } })
  })

  it('matches categories on the category field', () => {
    expect(filter.clause(['DOCUMENT'])).toEqual({ terms: { 'sourceDocuments.contentTypeCategory': ['DOCUMENT'] } })
  })

  it('matches either when types and categories are mixed', () => {
    expect(filter.clause(['image/png', 'DOCUMENT'])).toEqual({
      bool: {
        should: [
          { terms: { 'sourceDocuments.contentType': ['image/png'] } },
          { terms: { 'sourceDocuments.contentTypeCategory': ['DOCUMENT'] } }
        ],
        minimum_should_match: 1
      }
    })
  })

  it('labels a content type like the document search', () => {
    expect(filter.itemLabel('application/pdf')).toBe('PDF document')
  })

  it('recognizes a category key', () => {
    expect(isContentTypeCategory('DOCUMENT')).toBe(true)
    expect(isContentTypeCategory('application/pdf')).toBe(false)
    expect(isContentTypeCategory('toString')).toBe(false)
  })

  describe('facet', () => {
    const result = {
      aggregations: {
        contentType: {
          buckets: { buckets: [{ key: 'application/pdf', doc_count: 5 }, { key: 'application/msword', doc_count: 5 }] },
          categories: { buckets: [{ key: 'DOCUMENT', doc_count: 7 }] }
        }
      }
    }

    it('lists the types, then the categories, with a zero row for a selected category', () => {
      expect(filter.facet(result, ['IMAGE'])).toEqual([
        { value: 'application/pdf', count: 5 },
        { value: 'application/msword', count: 5 },
        { value: 'DOCUMENT', count: 7 },
        { value: 'IMAGE', count: 0 }
      ])
    })

    it('adds a zero row for a selected type without bucket', () => {
      const facet = filter.facet(result, ['image/png', 'DOCUMENT'])
      expect(facet).toEqual([
        { value: 'application/pdf', count: 5 },
        { value: 'application/msword', count: 5 },
        { value: 'image/png', count: 0 },
        { value: 'DOCUMENT', count: 7 }
      ])
    })

    it('lists no category when the index has none', () => {
      const legacy = { aggregations: { contentType: { buckets: result.aggregations.contentType.buckets } } }
      expect(filter.facet(legacy)).toHaveLength(2)
    })
  })
})
