import { nextTick, ref } from 'vue'

import { useEntityPropertiesFilter } from '@/composables/useEntityPropertiesFilter'

describe('useEntityPropertiesFilter', () => {
  const rows = [
    { key: 'name', label: 'Name', values: [{ text: 'Jane Doe' }] },
    { key: 'address', label: 'Address', values: [{ text: 'Greenville' }] }
  ]
  const edgeRows = [
    { key: 'emp-1/co-1', label: 'Employers', far: { text: 'Acme Holdings' }, details: [{ label: 'Role', values: [{ text: 'Director' }] }] },
    { key: 'emp-2/co-2', label: 'Employers', far: { text: 'Blue River Trading' }, details: [] },
    { key: 'Employment/employer/more', label: 'Employers', leftOut: 10 },
    { key: 'fam-1/p-2', label: 'Relatives', far: { text: 'Tomas Varga' }, details: [] }
  ]

  const filterOf = (initial = '', entityId = ref('NK-1')) => ({ entityId, ...useEntityPropertiesFilter(rows, edgeRows, entityId, initial) })
  const keys = list => list.value.map(row => row.key)

  it('shows every row without a filter', () => {
    const { visibleRows, visibleEdgeRows, hasNoMatch } = filterOf()
    expect(keys(visibleRows)).toEqual(['name', 'address'])
    expect(keys(visibleEdgeRows)).toHaveLength(4)
    expect(hasNoMatch.value).toBe(false)
  })

  it('matches a row on its label or its values, ignoring case and outer spaces', () => {
    expect(keys(filterOf('  greenVILLE ').visibleRows)).toEqual(['address'])
    expect(keys(filterOf('name').visibleRows)).toEqual(['name'])
  })

  it('matches an edge row on its far end and its details', () => {
    expect(keys(filterOf('acme').visibleEdgeRows)).toEqual(['emp-1/co-1', 'Employment/employer/more'])
    expect(keys(filterOf('director').visibleEdgeRows)).toEqual(['emp-1/co-1', 'Employment/employer/more'])
  })

  it('keeps a "+ N more" line only with a shown row of its label', () => {
    expect(keys(filterOf('tomas').visibleEdgeRows)).toEqual(['fam-1/p-2'])
  })

  it('reports no match only when a filter hides every row', () => {
    expect(filterOf('nothing like it').hasNoMatch.value).toBe(true)
    expect(filterOf('jane').hasNoMatch.value).toBe(false)
  })

  it('clears the filter when another entity opens', async () => {
    const { term, entityId, visibleRows } = filterOf('jane')
    entityId.value = 'NK-2'
    await nextTick()
    expect(term.value).toBe('')
    expect(keys(visibleRows)).toEqual(['name', 'address'])
  })
})
