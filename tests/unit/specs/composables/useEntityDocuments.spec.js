import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'

import { elasticsearch } from '@/api/elasticsearch'
import { MAX_RESULT_WINDOW } from '@/api/elasticsearch/shared'
import { ENTITY_DOCUMENT_FIELDS, useEntityDocuments } from '@/composables/useEntityDocuments'

const hit = id => ({ _id: id, _index: 'flowera', _routing: `root-${id}`, _source: { path: `/docs/${id}.pdf` } })
const response = (...ids) => ({ hits: { hits: ids.map(hit) } })
const entityOf = (...documentIds) => ({ entityId: 'NK-1', documentIds, properties: {} })

describe('useEntityDocuments', () => {
  afterEach(() => vi.restoreAllMocks())

  it('reads the documents of an entity with one request on its card fields', async () => {
    const getDocumentsByIds = vi.spyOn(elasticsearch, 'getDocumentsByIds').mockResolvedValue(response('a', 'b'))
    useEntityDocuments(() => 'flowera', ref(entityOf('a', 'b', 'a')))
    await flushPromises()
    expect(getDocumentsByIds).toHaveBeenCalledOnce()
    expect(getDocumentsByIds).toHaveBeenCalledWith('flowera', ['a', 'b'], ENTITY_DOCUMENT_FIELDS, expect.any(AbortSignal))
  })

  it('never asks for the whole source', () => {
    expect(ENTITY_DOCUMENT_FIELDS).not.toContain('content')
  })

  it('asks for the size a thumbnail needs to skip downloading a large image', () => {
    expect(ENTITY_DOCUMENT_FIELDS).toContain('contentLength')
  })

  it('reads the documents again only when the ids change', async () => {
    const getDocumentsByIds = vi.spyOn(elasticsearch, 'getDocumentsByIds').mockResolvedValue(response('a'))
    const entity = ref(entityOf('a'))
    const { documents } = useEntityDocuments(() => 'flowera', entity)
    await flushPromises()
    entity.value = entityOf('a')
    await flushPromises()
    expect(getDocumentsByIds).toHaveBeenCalledOnce()
    expect(documents.value.map(({ id }) => id)).toEqual(['a'])
  })

  it('lists the documents in the order of the entity, with their routing, and drops the missing ones', async () => {
    vi.spyOn(elasticsearch, 'getDocumentsByIds').mockResolvedValue(response('c', 'a'))
    const { documents, isLoading } = useEntityDocuments(() => 'flowera', ref(entityOf('a', 'b', 'c')))
    expect(isLoading.value).toBe(true)
    await flushPromises()
    expect(isLoading.value).toBe(false)
    expect(documents.value.map(({ id }) => id)).toEqual(['a', 'c'])
    expect(documents.value[0].routing).toBe('root-a')
  })

  it('reads no more documents than elasticsearch returns in one request', async () => {
    const getDocumentsByIds = vi.spyOn(elasticsearch, 'getDocumentsByIds').mockResolvedValue(response())
    const ids = Array.from({ length: MAX_RESULT_WINDOW + 1 }, (_, position) => `doc-${position}`)
    useEntityDocuments(() => 'flowera', ref(entityOf(...ids)))
    await flushPromises()
    expect(getDocumentsByIds.mock.calls[0][1]).toEqual(ids.slice(0, MAX_RESULT_WINDOW))
  })

  it('sends no request for an entity without documents', async () => {
    const getDocumentsByIds = vi.spyOn(elasticsearch, 'getDocumentsByIds')
    const { documents, isLoading } = useEntityDocuments(() => 'flowera', ref(entityOf()))
    await flushPromises()
    expect(getDocumentsByIds).not.toHaveBeenCalled()
    expect(documents.value).toEqual([])
    expect(isLoading.value).toBe(false)
  })

  it('keeps the error of a failed request', async () => {
    vi.spyOn(elasticsearch, 'getDocumentsByIds').mockRejectedValue(new Error('Boom'))
    const { documents, error, isLoading } = useEntityDocuments(() => 'flowera', ref(entityOf('a')))
    await flushPromises()
    expect(error.value.message).toBe('Boom')
    expect(documents.value).toEqual([])
    expect(isLoading.value).toBe(false)
  })

  it('aborts and ignores the documents of an entity no longer open', async () => {
    let resolveFirst
    const getDocumentsByIds = vi.spyOn(elasticsearch, 'getDocumentsByIds')
      .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve }))
      .mockResolvedValueOnce(response('b'))
    const entity = ref(entityOf('a'))
    const { documents } = useEntityDocuments(() => 'flowera', entity)
    entity.value = entityOf('b')
    await flushPromises()
    resolveFirst(response('a'))
    await flushPromises()
    expect(getDocumentsByIds.mock.calls[0][3].aborted).toBe(true)
    expect(documents.value.map(({ id }) => id)).toEqual(['b'])
  })
})
