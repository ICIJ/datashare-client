import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityFilterList from '@/components/Entity/EntityFilters/EntityFilterList'

describe('EntityFilterList.vue', () => {
  let global

  const options = [
    { value: 'Person', label: 'Person', count: 12 },
    { value: 'Company', label: 'Company', count: 4 },
    { value: 'Vessel', label: 'Vessel', count: 0 }
  ]

  beforeEach(() => {
    const core = CoreSetup.init().useAll()
    global = { plugins: core.plugins }
  })

  const mountList = (props = {}) => {
    return mount(EntityFilterList, { global, props: { name: 'entityType', title: 'Entity types', options, selected: [], ...props } })
  }

  const rows = wrapper => wrapper.findAll('.filters-panel-section-filter-entry')
  const labels = wrapper => rows(wrapper).map(row => row.find('.filters-panel-section-filter-entry__label').text())
  const checkbox = (wrapper, label) => {
    const row = rows(wrapper).find(entry => entry.text().startsWith(label))
    return row.find('input[type="checkbox"]')
  }

  it('renders an All row then one row per option with its count', () => {
    const wrapper = mountList()
    expect(labels(wrapper)).toEqual(['All', 'Person', 'Company', 'Vessel'])
    expect(rows(wrapper)[1].find('.filters-panel-section-filter-entry__count').text()).toBe('12')
  })

  it('ticks All when nothing is selected', () => {
    expect(checkbox(mountList(), 'All').element.checked).toBe(true)
  })

  it('ticks the selected options and not All', () => {
    const wrapper = mountList({ selected: ['Person'] })
    expect(checkbox(wrapper, 'Person').element.checked).toBe(true)
    expect(checkbox(wrapper, 'All').element.checked).toBe(false)
  })

  it('emits the selection with the ticked value added', async () => {
    const wrapper = mountList({ selected: ['Person'] })
    await checkbox(wrapper, 'Company').setValue(true)
    expect(wrapper.emitted('update:selected').at(-1)).toEqual([['Person', 'Company']])
  })

  it('empties the selection when All is ticked', async () => {
    const wrapper = mountList({ selected: ['Person'] })
    await checkbox(wrapper, 'All').setValue(true)
    expect(wrapper.emitted('update:selected').at(-1)).toEqual([[]])
  })

  it('hides the rows that do not match the search, whatever the case', async () => {
    const wrapper = mountList()
    await wrapper.find('input[type="search"], input[type="text"]').setValue('comp')
    expect(labels(wrapper)).toEqual(['All', 'Company'])
  })

  it('keeps a selected option with a zero count visible', () => {
    const wrapper = mountList({ selected: ['Vessel'] })
    expect(labels(wrapper)).toContain('Vessel')
  })
})
