import { EntityFilterPath } from '@/store/filters/entities'

describe('EntityFilterPath.js', () => {
  const key = 'sourceDocuments.dirname'
  const filter = new EntityFilterPath({ name: 'path', key })

  it('matches the folders and what sits below them', () => {
    const clause = filter.clause(['/data/leak', '/data/notes'])
    expect(clause).toEqual({ terms: { [`${key}.tree`]: ['/data/leak', '/data/notes'] } })
  })

  it('reads a folder with a trailing slash as the same folder', () => {
    const clause = filter.clause(['/data/leak/'])
    expect(clause).toEqual({ terms: { [`${key}.tree`]: ['/data/leak'] } })
  })

  it('counts no facet', () => {
    expect(filter.aggregation(['a'])).toBeNull()
    expect(filter.aggregation(['a'], { match_all: {} })).toBeNull()
  })

  it('reads no facet from a response', () => {
    expect(filter.facet({}, ['/data/leak'])).toEqual([])
  })

  it('renders as a path tree', () => {
    expect(filter.component).toBe('EntityFilterPath')
  })
})
