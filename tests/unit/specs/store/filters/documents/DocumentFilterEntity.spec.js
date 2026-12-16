import bodybuilder from 'bodybuilder'

import DocumentFilterEntity from '@/store/filters/documents/DocumentFilterEntity'

describe('DocumentFilterEntity.js', () => {
  it('should filter on existing category', () => {
    const filter = new DocumentFilterEntity({ category: 'LOCATION' })
    const q = filter.queryBuilder(
      bodybuilder(),
      { name: 'namedEntityLocation', reverse: false, values: ['luxembourg'] },
      'query'
    )
    expect(JSON.stringify(q.build())).toContain('{"query_string":{"default_field":"category","query":"LOCATION"}}')
  })

  it('should filter on non existing category', () => {
    const filter = new DocumentFilterEntity({ category: 'LOCATION' })
    const q = filter.queryBuilder(bodybuilder(), { name: 'GPE', reverse: false, values: ['luxembourg'] }, 'query')
    expect(JSON.stringify(q.build())).toContain('{"query_string":{"default_field":"category","query":"GPE"}}')
  })

  it('requires a category even without options', () => {
    expect(() => new DocumentFilterEntity()).toThrow('requires a category')
  })
})
