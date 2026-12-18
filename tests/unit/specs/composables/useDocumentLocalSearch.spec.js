import { nextTick, ref } from 'vue'

import { useDocumentLocalSearch } from '@/composables/useDocumentLocalSearch'

describe('useDocumentLocalSearch', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // The debounced term is updated by a timer, and the search it triggers is a
  // promise chain: both have to be drained for the state to settle.
  async function settle(ms = 300) {
    await vi.advanceTimersByTimeAsync(ms)
    await nextTick()
  }

  it('calls findMatches once for a settled term', async () => {
    const findMatches = vi.fn().mockResolvedValue([])
    const { term } = useDocumentLocalSearch({ findMatches })
    term.value = 'f'
    term.value = 'fo'
    term.value = 'foo'
    await settle()
    expect(findMatches).toHaveBeenCalledOnce()
    expect(findMatches).toHaveBeenCalledWith('foo')
  })

  it('does not call findMatches before the debounce elapses', async () => {
    const findMatches = vi.fn().mockResolvedValue([])
    const { term } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle(299)
    expect(findMatches).not.toHaveBeenCalled()
  })

  it('activates the first occurrence of a non-empty result', async () => {
    const findMatches = vi.fn().mockResolvedValue([{ page: 2 }, { page: 5 }])
    const { term, activeIndex, occurrences } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    expect(occurrences.value).toBe(2)
    expect(activeIndex.value).toBe(1)
  })

  it('activates nothing when the result is empty', async () => {
    const findMatches = vi.fn().mockResolvedValue([])
    const { term, activeIndex, occurrences } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    expect(occurrences.value).toBe(0)
    expect(activeIndex.value).toBe(0)
  })

  it('reports the page of the active match', async () => {
    const findMatches = vi.fn().mockResolvedValue([{ page: 2 }, { page: 5 }])
    const { term, activeIndex, activePage } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    expect(activePage.value).toBe(2)
    activeIndex.value = 2
    expect(activePage.value).toBe(5)
  })

  it('clears matches as soon as the term is emptied', async () => {
    const findMatches = vi.fn().mockResolvedValue([{ page: 2 }])
    const { term, activeIndex, occurrences } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    findMatches.mockClear()
    term.value = ''
    await nextTick()
    expect(occurrences.value).toBe(0)
    expect(activeIndex.value).toBe(0)
    await settle()
    expect(findMatches).not.toHaveBeenCalled()
  })

  it('keeps the newest result when an older search resolves last', async () => {
    const deferred = []
    const findMatches = vi.fn(() => new Promise(resolve => deferred.push(resolve)))
    const { term, matches } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    term.value = 'bar'
    await settle()
    expect(deferred).toHaveLength(2)
    deferred[1]([{ page: 9 }])
    await nextTick()
    deferred[0]([{ page: 1 }, { page: 2 }])
    await nextTick()
    expect(matches.value).toEqual([{ page: 9 }])
  })

  it('drops the previous matches when the search rejects', async () => {
    const findMatches = vi.fn().mockResolvedValue([{ page: 2 }])
    const { term, matches, occurrences, isLoading } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    expect(occurrences.value).toBe(1)
    findMatches.mockRejectedValue(new Error('backend is down'))
    term.value = 'bar'
    await settle()
    expect(matches.value).toEqual([])
    expect(isLoading.value).toBe(false)
  })

  it('is loading while the term is settling and while the search runs', async () => {
    let resolveMatches
    const findMatches = vi.fn(() => new Promise((resolve) => {
      resolveMatches = resolve
    }))
    const { term, isLoading } = useDocumentLocalSearch({ findMatches })
    expect(isLoading.value).toBe(false)
    term.value = 'foo'
    await nextTick()
    expect(isLoading.value).toBe(true)
    await settle()
    expect(isLoading.value).toBe(true)
    resolveMatches([])
    await nextTick()
    expect(isLoading.value).toBe(false)
  })

  it('searches the unchanged term again on refresh', async () => {
    const source = ref([{ page: 1 }])
    const findMatches = vi.fn(async () => source.value)
    const { term, matches, refresh } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    expect(findMatches).toBeCalledTimes(1)
    source.value = [{ page: 3 }]
    await refresh()
    await nextTick()
    expect(findMatches).toBeCalledTimes(2)
    expect(matches.value).toEqual([{ page: 3 }])
  })

  it('clears the matches when refreshing an empty term', async () => {
    const findMatches = vi.fn(async () => [{ page: 1 }])
    const { term, matches, refresh } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    term.value = ''
    await refresh()
    expect(matches.value).toEqual([])
    expect(findMatches).toBeCalledTimes(1)
  })

  it('accepts a reactive-free findMatches that reads fresh state each call', async () => {
    const source = ref([{ page: 1 }])
    const findMatches = vi.fn(async () => source.value)
    const { term, matches } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    expect(matches.value).toEqual([{ page: 1 }])
    source.value = [{ page: 3 }]
    term.value = 'bar'
    await settle()
    expect(matches.value).toEqual([{ page: 3 }])
  })
  it('stops loading when the term is emptied while a search is in flight', async () => {
    const findMatches = vi.fn(() => new Promise(() => {}))
    const { term, isLoading } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    expect(isLoading.value).toBe(true)
    term.value = ''
    await nextTick()
    expect(isLoading.value).toBe(false)
  })

  it('does not search the same term twice when refreshing inside the debounce window', async () => {
    const findMatches = vi.fn().mockResolvedValue([])
    const { term, refresh } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle(100)
    await refresh()
    await settle()
    expect(findMatches.mock.calls).toEqual([['foo']])
  })

  it('reports the trimmed term the matches were found for', async () => {
    const findMatches = vi.fn().mockResolvedValue([{ page: 1 }])
    const { term, appliedTerm } = useDocumentLocalSearch({ findMatches })
    term.value = ' foo '
    await settle()
    expect(findMatches).toHaveBeenCalledWith('foo')
    expect(appliedTerm.value).toBe('foo')
  })

  it('keeps the applied term on the matches already found while a longer term settles', async () => {
    const findMatches = vi.fn().mockResolvedValue([{ page: 1 }])
    const { term, appliedTerm } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    term.value = 'foobar'
    await nextTick()
    expect(appliedTerm.value).toBe('foo')
  })

  it('applies no term when the search finds nothing', async () => {
    const findMatches = vi.fn().mockResolvedValue([])
    const { term, appliedTerm } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    expect(appliedTerm.value).toBe('')
  })

  it('drops an in-flight search cleared before it resolves', async () => {
    const deferred = []
    const findMatches = vi.fn(() => new Promise(resolve => deferred.push(resolve)))
    const { term, matches, occurrences, isLoading, clear } = useDocumentLocalSearch({ findMatches })
    term.value = 'foo'
    await settle()
    clear()
    expect(occurrences.value).toBe(0)
    expect(isLoading.value).toBe(false)
    deferred[0]([{ page: 1 }, { page: 2 }])
    await nextTick()
    expect(matches.value).toEqual([])
  })

  it('searches a term written to the ref it is given', async () => {
    const findMatches = vi.fn().mockResolvedValue([{ page: 1 }])
    const shared = ref('')
    useDocumentLocalSearch({ findMatches, term: shared })
    shared.value = 'foo'
    await settle()
    expect(findMatches).toHaveBeenCalledWith('foo')
  })

  it('searches the term already in the ref it is given on refresh', async () => {
    const findMatches = vi.fn().mockResolvedValue([{ page: 1 }])
    const shared = ref('foo')
    const { term, refresh, occurrences } = useDocumentLocalSearch({ findMatches, term: shared })
    await refresh()
    expect(term).toBe(shared)
    expect(findMatches).toHaveBeenCalledWith('foo')
    expect(occurrences.value).toBe(1)
  })
})
