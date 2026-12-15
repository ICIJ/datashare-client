import FilterBase from '@/store/filters/FilterBase'
import { EntityFilterText } from '@/store/filters/entities'

describe('EntityFilterText.js', () => {
  it('extends FilterBase', () => {
    expect(EntityFilterText.prototype).toBeInstanceOf(FilterBase)
  })

  it('lists a value selected twice without a bucket once', () => {
    const filter = new EntityFilterText({ name: 'entityType', key: 'entityType' })
    const entries = filter.facet({}, ['Vessel', 'Vessel'])
    expect(entries).toEqual([{ value: 'Vessel', count: 0 }])
  })
})
