import { normalizeQuote, quoteSearchQuery, lockedFiltersQuery, quoteHtml, quotePlain } from '@/utils/quote'

describe('quote', () => {
  describe('normalizeQuote', () => {
    it('trims and collapses whitespace runs to one space', () => {
      expect(normalizeQuote('  foo\n\n  bar\tbaz  ')).toBe('foo bar baz')
    })

    it('returns an empty string for whitespace only', () => {
      expect(normalizeQuote(' \n ')).toBe('')
    })
  })

  describe('quoteSearchQuery', () => {
    it('wraps the quote in double quotes', () => {
      expect(quoteSearchQuery('foo bar')).toBe('"foo bar"')
    })

    it('escapes backslashes and inner double quotes', () => {
      expect(quoteSearchQuery('a "b" C:\\')).toBe('"a \\"b\\" C:\\\\"')
    })
  })

  describe('lockedFiltersQuery', () => {
    it('returns an empty object without entries', () => {
      expect(lockedFiltersQuery([])).toEqual({})
    })

    it('groups values by filter name', () => {
      const entries = [
        { name: 'contentType', value: 'a' },
        { name: 'contentType', value: 'b' },
        { name: '-language', value: 'FRENCH' }
      ]
      expect(lockedFiltersQuery(entries)).toEqual({ 'f[contentType]': ['a', 'b'], 'f[-language]': ['FRENCH'] })
    })
  })

  describe('quoteHtml', () => {
    it('escapes the quote and the url', () => {
      const html = quoteHtml('<b>x</b> & "y"', 'http://h/#/ds/i/d?a=1&b=2')
      expect(html).toBe('"&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;" <a href="http://h/#/ds/i/d?a=1&amp;b=2">http://h/#/ds/i/d?a=1&amp;b=2</a>')
    })
  })

  describe('quotePlain', () => {
    it('keeps the quote and the url raw', () => {
      expect(quotePlain('<b>x</b>', 'http://h/#/ds/i/d')).toBe('"<b>x</b>" http://h/#/ds/i/d')
    })
  })
})
