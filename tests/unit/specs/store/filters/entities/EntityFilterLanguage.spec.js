import { EntityFilterLanguage } from '@/store/filters/entities'

describe('EntityFilterLanguage.js', () => {
  it('labels a language with its translation key', () => {
    const filter = new EntityFilterLanguage({ name: 'language', key: 'sourceDocuments.language' })
    expect(filter.itemLabel('FRENCH')).toBe('filter.lang.FRENCH')
  })
})
