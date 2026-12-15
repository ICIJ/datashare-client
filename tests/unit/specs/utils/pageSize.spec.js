import { parsePageSize } from '@/utils/pageSize'

describe('parsePageSize', () => {
  it('reads a page size from a string', () => {
    expect(parsePageSize('50', 25)).toBe(50)
  })

  it('falls back for a malformed value', () => {
    expect(parsePageSize('abc', '50')).toBe(50)
  })

  it('falls back to the default when the fallback is malformed too', () => {
    expect(parsePageSize('abc', 'xyz')).toBe(25)
  })

  it('raises a page size below the minimum', () => {
    expect(parsePageSize('2', 25)).toBe(10)
  })

  it('caps a page size above the largest option', () => {
    expect(parsePageSize('100000', 25)).toBe(100)
  })
})
