import bodybuilder from 'bodybuilder'
import { setActivePinia, createPinia } from 'pinia'
import { setCookie, removeCookie } from 'tiny-cookie'

import { IndexedDocument, letData } from '~tests/unit/es_utils'
import esConnectionHelper from '~tests/unit/specs/utils/esConnectionHelper'
import { elasticsearch, csrfPlugin } from '@/api/elasticsearch'
import { DocumentFilterText, DocumentFilterEntity, DocumentFilterContentTypeCategory } from '@/store/filters'
import { EventBus } from '@/utils/eventBus'
import settings from '@/utils/settings'

describe('elasticsearch', () => {
  const { index, es } = esConnectionHelper.build()

  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('should return backend response to a POST request for searchDocs', async () => {
    const spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ foo: 'bar' })
    const response = await elasticsearch.searchDocs({ index })
    expect(response).toEqual({ foo: 'bar' })
    spy.mockRestore()
  })

  it('should emit an error if the backend response is an error', async () => {
    const spy = vi.spyOn(elasticsearch, 'search').mockRejectedValue(new Error('this is an error'))
    const mockCallback = vi.fn()
    EventBus.on('http::error', mockCallback)

    await expect(elasticsearch.searchDocs({ index })).rejects.toThrow('this is an error')

    expect(mockCallback.mock.calls).toHaveLength(1)
    expect(mockCallback.mock.calls[0][0].message).toEqual('this is an error')
    spy.mockRestore()
  })

  it('propagates a real backend error unchanged, not re-wrapped into a different shape', async () => {
    // No mocking here: goes through the real Transport/axios call so a genuine
    // AxiosError (not a plain Error) is what reaches the caller and the event
    // bus. Nothing in the app depends on this shape today, but a future change
    // that silently re-wraps or swallows errors should fail this test.
    const mockCallback = vi.fn()
    EventBus.on('http::error', mockCallback)

    const body = { query: { this_clause_does_not_exist: {} } }
    const rejection = elasticsearch._search({ index, body })
    await expect(rejection).rejects.toThrow()

    const [emittedError] = mockCallback.mock.calls[0]
    const thrownError = await rejection.catch(error => error)
    expect(emittedError).toBe(thrownError)
    expect(emittedError.isAxiosError).toBe(true)
    expect(emittedError.response.status).toBe(400)

    EventBus.off('http::error', mockCallback)
  })

  it('should build an ES query with filters', async () => {
    const filters = [new DocumentFilterText({ name: 'contentType', key: 'contentType', isSearchable: true })]
    filters[0].values = ['value_01', 'value_02', 'value_03']
    const body = bodybuilder().from(0).size(25)

    await elasticsearch._addFiltersToBody(filters, body)

    expect(body.build()).toEqual({
      from: 0,
      size: 25,
      query: {
        bool: {
          filter: {
            terms: {
              contentType: ['value_01', 'value_02', 'value_03']
            }
          }
        }
      }
    })
  })

  it('OR-combines paired dimensions, matching the category value on both its keyword sub-field and the bare field', () => {
    // contentTypeCategory values are stored uppercase and only match a `terms`
    // query on the raw value: `.keyword` on text+keyword indices, the bare
    // field on pure-keyword indices. The OR-combine must carry both so the
    // paired-dimension query stays correct across heterogeneous mappings.
    const emptyStore = { values: {}, excludeFilters: [], contextualizeFilters: [], sortFilters: {} }
    const contentType = new DocumentFilterText({ name: 'contentType', key: 'contentType' })
    const category = new DocumentFilterContentTypeCategory({ name: 'contentTypeCategory', key: 'contentTypeCategory' })
    contentType.bindStore(emptyStore).setValues(['application/pdf'])
    category.bindStore(emptyStore).setValues(['IMAGE'])

    const body = bodybuilder()
    elasticsearch._applyFilters(body, [contentType, category])
    const should = body.build().query.bool.should

    expect(should).toContainEqual({ terms: { contentType: ['application/pdf'] } })
    expect(should).toContainEqual({ terms: { 'contentTypeCategory.keyword': ['IMAGE'] } })
    expect(should).toContainEqual({ terms: { contentTypeCategory: ['IMAGE'] } })
    expect(body.build().query.bool.minimum_should_match).toBe(1)
  })

  it('should build a simple ES query', async () => {
    const body = bodybuilder().from(0).size(25)

    await elasticsearch._addQueryToBody('*', body)

    expect(body.build()).toEqual({
      from: 0,
      size: 25,
      query: {
        bool: {
          must: [
            {
              match_all: {}
            },
            {
              bool: {
                should: [
                  {
                    query_string: {
                      query: '*',
                      fields: undefined
                    }
                  }
                ]
              }
            }
          ]
        }
      }
    })
  })

  it('should set default_operator to "AND" in ES query when operator is "AND"', async () => {
    const spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ hits: { hits: [] } })
    await elasticsearch.searchDocs({ index, query: 'apple orange', operator: 'AND' })
    const body = spy.mock.calls[0][0].body
    const queryString = body.query.bool.must[1].bool.should[0].query_string
    expect(queryString.default_operator).toBe('AND')
    spy.mockRestore()
  })

  it('should default default_operator to "OR" when no operator is provided', async () => {
    const spy = vi.spyOn(elasticsearch, 'search').mockResolvedValue({ hits: { hits: [] } })
    await elasticsearch.searchDocs({ index, query: 'apple orange' })
    const body = spy.mock.calls[0][0].body
    const queryString = body.query.bool.must[1].bool.should[0].query_string
    expect(queryString.default_operator).toBe('OR')
    spy.mockRestore()
  })

  it('should build a simple ES query and escape slash in it', async () => {
    const body = bodybuilder().from(0).size(25)

    await elasticsearch._addQueryToBody('path:/home/datashare/path/*', body)

    expect(body.build()).toEqual({
      from: 0,
      size: 25,
      query: {
        bool: {
          must: [
            {
              match_all: {}
            },
            {
              bool: {
                should: [
                  {
                    query_string: {
                      query: 'path:/home/datashare/path/*'
                    }
                  }
                ]
              }
            }
          ]
        }
      }
    })
  })

  it('should return only one named entity', async () => {
    await letData(es)
      .have(
        new IndexedDocument('document_01', index).withContent('this is a document mentioning ne_01').withNer('ne_01')
      )
      .commit()

    await letData(es)
      .have(new IndexedDocument('document_02', index).withContent('this is a document').withNer('document'))
      .commit()

    await letData(es)
      .have(new IndexedDocument('document_03', index).withContent('this is another document').withNer('another'))
      .commit()

    const filter = new DocumentFilterEntity({ name: 'namedEntityPerson', key: 'byMentions', category: 'PERSON' })
    const response = await elasticsearch.searchFilter(index, filter, 'document')

    expect(response.aggregations.byMentions.buckets).toHaveLength(1)
  })

  it('should sort by file name', async () => {
    await letData(es).have(new IndexedDocument('document_01', index).withContent('this is a document')).commit()

    await letData(es)
      .have(new IndexedDocument('DOCUMENT_02', index).withContent('this is a different document'))
      .commit()

    await letData(es).have(new IndexedDocument('document_03', index).withContent('this is another document')).commit()

    const response = await elasticsearch.searchDocs({ index, sort: 'titleNorm' })
    expect(response.hits.hits[0]._id).toEqual('document_01')
    expect(response.hits.hits[1]._id).toEqual('DOCUMENT_02')
    expect(response.hits.hits[2]._id).toEqual('document_03')
  })

  it('should sort by file name (reverse)', async () => {
    await letData(es).have(new IndexedDocument('document_01', index).withContent('this is a document')).commit()

    await letData(es)
      .have(new IndexedDocument('DOCUMENT_02', index).withContent('this is a different document'))
      .commit()

    await letData(es).have(new IndexedDocument('document_03', index).withContent('this is another document')).commit()

    const response = await elasticsearch.searchDocs({ index, sort: [{ titleNorm: { order: 'desc' } }] })
    expect(response.hits.hits[0]._id).toEqual('document_03')
    expect(response.hits.hits[1]._id).toEqual('DOCUMENT_02')
    expect(response.hits.hits[2]._id).toEqual('document_01')
  })

  describe('csrfPlugin', () => {
    let originalRequest
    let transport

    beforeEach(() => {
      originalRequest = vi.fn()
      transport = { prototype: { request: originalRequest } }
      csrfPlugin(null, null, { Transport: transport })
    })

    afterEach(() => {
      removeCookie(settings.csrf.cookieName)
    })

    it('should add the CSRF header when the cookie is set', () => {
      setCookie(settings.csrf.cookieName, 'test-csrf-token')
      const params = { method: 'POST', body: '{}' }
      transport.prototype.request(params, vi.fn())
      expect(originalRequest).toHaveBeenCalledOnce()
      expect(params.headers).toEqual({ [settings.csrf.headerName]: 'test-csrf-token' })
    })

    it('should not add the CSRF header when the cookie is absent', () => {
      removeCookie(settings.csrf.cookieName)
      const params = { method: 'GET' }
      transport.prototype.request(params, vi.fn())
      expect(originalRequest).toHaveBeenCalledOnce()
      expect(params.headers).toBeUndefined()
    })

    it('should preserve existing headers when adding the CSRF header', () => {
      setCookie(settings.csrf.cookieName, 'test-csrf-token')
      const params = { method: 'POST', headers: { 'Content-Type': 'application/json' } }
      transport.prototype.request(params, vi.fn())
      expect(params.headers).toEqual({
        'Content-Type': 'application/json',
        [settings.csrf.headerName]: 'test-csrf-token'
      })
    })
  })

  describe('estimateDownloadSize', () => {
    let searchSpy

    beforeEach(() => {
      searchSpy = vi.spyOn(elasticsearch, '_search')
    })

    afterEach(() => {
      searchSpy.mockRestore()
    })

    it('builds a query with size 0, track_total_hits and a sum aggregation on contentLength', async () => {
      searchSpy.mockResolvedValue({
        hits: { total: { value: 0 } },
        aggregations: { total_content_length: { value: 0 } }
      })

      await elasticsearch.estimateDownloadSize(index, [], '*', [])

      expect(searchSpy).toHaveBeenCalledTimes(1)
      const body = searchSpy.mock.calls[0][0].body
      expect(body.size).toBe(0)
      expect(body.track_total_hits).toBe(true)
      expect(body.aggs).toEqual({
        total_content_length: { sum: { field: 'contentLength' } }
      })
    })

    it('returns the estimated count and size from the response', async () => {
      searchSpy.mockResolvedValue({
        hits: { total: { value: 42 } },
        aggregations: { total_content_length: { value: 1024 } }
      })

      const result = await elasticsearch.estimateDownloadSize(index, [], '*', [])

      expect(result).toEqual({ estimatedCount: 42, estimatedSize: 1024 })
    })

    it('defaults estimated count and size to 0 when fields are missing', async () => {
      searchSpy.mockResolvedValue({})

      const result = await elasticsearch.estimateDownloadSize(index, [], '*', [])

      expect(result).toEqual({ estimatedCount: 0, estimatedSize: 0 })
    })

    it('passes operator to default_operator in the query body', async () => {
      searchSpy.mockResolvedValue({
        hits: { total: { value: 0 } },
        aggregations: { total_content_length: { value: 0 } }
      })

      await elasticsearch.estimateDownloadSize(index, [], 'foo bar', [], 'AND')

      const body = searchSpy.mock.calls[0][0].body
      const queryString = body.query.bool.must[1].bool.should[0].query_string
      expect(queryString.default_operator).toBe('AND')
    })
  })

  describe('per-project statistics when an index is missing', () => {
    // A project row can exist without its elasticsearch index, and elasticsearch
    // rejects the whole request when any named index is missing (icij/datashare#2384).
    const missingIndex = 'project-without-an-index'
    const extractionDate = '2026-01-15T10:00:00.000Z'

    beforeEach(async () => {
      await letData(es)
        .have(new IndexedDocument('document_stats_01', index).withIndexingDate(extractionDate))
        .commit()
    })

    it('counts documents by project, skipping the missing index', async () => {
      const query = { match: { type: 'Document' } }
      const { aggregations } = await elasticsearch.countByProject(`${index},${missingIndex}`, query)
      expect(aggregations.index.buckets).toHaveLength(1)
      expect(aggregations.index.buckets[0]).toMatchObject({ key: index, doc_count: 1 })
    })

    it('gets the max extraction date by project, skipping the missing index', async () => {
      const query = { match: { type: 'Document' } }
      const { aggregations } = await elasticsearch.maxExtractionDateByProject(`${index},${missingIndex}`, query)
      expect(aggregations.index.buckets).toHaveLength(1)
      expect(aggregations.index.buckets[0].maxExtractionDate.value).toBe(Date.parse(extractionDate))
    })

    it('counts no document for a missing index', async () => {
      await expect(elasticsearch.countDocuments(missingIndex)).resolves.toBe(0)
    })

    it('counts no tag for a missing index', async () => {
      await expect(elasticsearch.countTags(missingIndex)).resolves.toBe(0)
    })
  })

  describe('getCommonDirname', () => {
    it('returns the deepest folder shared by every document', async () => {
      await letData(es).have(new IndexedDocument('/data/leak/a/x.pdf', index)).commit()
      await letData(es).have(new IndexedDocument('/data/leak/b/y.pdf', index)).commit()
      expect(await elasticsearch.getCommonDirname(index)).toBe('/data/leak')
    })

    it('returns the documents folder when they all sit in the same one', async () => {
      await letData(es).have(new IndexedDocument('/data/leak/a/x.pdf', index)).commit()
      await letData(es).have(new IndexedDocument('/data/leak/a/y.pdf', index)).commit()
      expect(await elasticsearch.getCommonDirname(index)).toBe('/data/leak/a')
    })

    it('returns the root when documents share no folder', async () => {
      await letData(es).have(new IndexedDocument('/data/a/x.pdf', index)).commit()
      await letData(es).have(new IndexedDocument('/home/me/z.pdf', index)).commit()
      expect(await elasticsearch.getCommonDirname(index)).toBe('/')
    })

    it('returns null when the index has no documents', async () => {
      expect(await elasticsearch.getCommonDirname(index)).toBeNull()
    })
  })

  describe('rootSearch', () => {
    it('passes operator to default_operator in the body', () => {
      const body = elasticsearch.rootSearch([], 'foo bar', [], 'AND').build()
      const queryString = body.query.bool.must[1].bool.should[0].query_string
      expect(queryString.default_operator).toBe('AND')
    })

    it('turns a smart-quoted phrase into a straight-quoted one', () => {
      const smartBody = elasticsearch.rootSearch([], '“a b”').build()
      const straightBody = elasticsearch.rootSearch([], '"a b"').build()
      expect(smartBody).toEqual(straightBody)
    })
  })

  describe('addQueryToFilter', () => {
    it('turns a smart-quoted phrase into a straight-quoted one', () => {
      const smartBody = bodybuilder()
      const straightBody = bodybuilder()
      elasticsearch.addQueryToFilter('“a b”', smartBody)
      elasticsearch.addQueryToFilter('"a b"', straightBody)
      expect(smartBody.build()).toEqual(straightBody.build())
    })
  })
})
