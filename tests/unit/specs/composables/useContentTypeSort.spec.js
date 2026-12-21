import { createApp } from 'vue'

import CoreSetup from '~tests/unit/CoreSetup'
import { useContentTypeSort } from '@/composables/useContentTypeSort'

describe('useContentTypeSort', () => {
  const entries = [
    { item: { key: 'a', doc_count: 5 } },
    { item: { key: 'b', doc_count: 5 } }
  ]
  const filter = { name: 'contentType' }
  let core

  function withSetup(options) {
    let result
    const app = createApp({
      setup() {
        result = useContentTypeSort({
          entries,
          filter,
          categoryLabelFor: key => key,
          filteredCategoryPairs: [],
          ...options
        })
        return {}
      }
    })
    core.plugins.forEach(plugin => app.use(plugin))
    app.mount(document.createElement('div'))
    return result
  }

  beforeEach(() => {
    core = CoreSetup.init().useAll()
  })

  it('counts a category from the given counts', () => {
    const { categoryCount } = withSetup({ categoryCounts: { DOCUMENT: 7 } })
    expect(categoryCount(['a', 'b'], 'DOCUMENT')).toBe(7)
  })

  it('sums the types without category counts', () => {
    const { categoryCount } = withSetup()
    expect(categoryCount(['a', 'b'], 'DOCUMENT')).toBe(10)
  })

  it('sorts with the given sort', () => {
    const sort = { sortBy: '_key', orderBy: 'asc' }
    const filteredCategoryPairs = [['ZEBRA', []], ['APPLE', []]]
    const { sortedCategoryEntries } = withSetup({ sort, filteredCategoryPairs })
    const keys = sortedCategoryEntries.value.map(([key]) => key)
    expect(keys).toEqual(['APPLE', 'ZEBRA'])
  })
})
