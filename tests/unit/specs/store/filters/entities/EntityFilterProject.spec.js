import { EntityFilterProject } from '@/store/filters/entities'

describe('EntityFilterProject.js', () => {
  it('lists a searched project without entities at zero', () => {
    const filter = new EntityFilterProject({ name: 'project', key: '_index' })
    const result = { aggregations: { project: { buckets: { buckets: [{ key: 'banana.entities', doc_count: 3 }] } } } }
    const entries = filter.facet(result, [], ['banana', 'apple'])
    expect(entries).toEqual([{ value: 'banana', count: 3 }, { value: 'apple', count: 0 }])
  })
})
