import { flushPromises, mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import ColumnChartPicker from '@/components/ColumnChartPicker'
import EntityFilterDateRange from '@/components/Entity/EntityFilters/EntityFilterDateRange'
import FormControlDateRange from '@/components/Form/FormControl/FormControlDateRange/FormControlDateRange'

describe('EntityFilterDateRange.vue', () => {
  let global

  const options = [
    { value: '1577836800000', count: 4, label: 'Jan 2020' },
    { value: '1609459200000', count: 2, label: 'Jan 2021' }
  ]

  beforeEach(() => {
    const core = CoreSetup.init().useAll()
    global = { plugins: core.plugins }
  })

  const mountRange = async (props = {}) => {
    const wrapper = mount(EntityFilterDateRange, { global, props: { name: 'creationDate', title: 'Creation date', options, selected: [], ...props } })
    await flushPromises()
    return wrapper
  }

  it('reads the selected range as two dates', async () => {
    const wrapper = await mountRange({ selected: ['100:200'] })
    const { modelValue } = wrapper.findComponent(FormControlDateRange).props()
    expect(modelValue).toEqual({ start: new Date(100), end: new Date(200) })
  })

  it('writes a picked range as start and end of day', async () => {
    const wrapper = await mountRange()
    const start = new Date('2019-08-19')
    const end = new Date('2019-08-20')
    wrapper.findComponent(FormControlDateRange).vm.$emit('update:modelValue', { start, end })
    const endOfDay = new Date(end).setUTCHours(23, 59, 59, 999)
    expect(wrapper.emitted('update:selected').at(-1)).toEqual([[`${start.getTime()}:${endOfDay}`]])
  })

  it('ignores a range without an end', async () => {
    const wrapper = await mountRange()
    wrapper.findComponent(FormControlDateRange).vm.$emit('update:modelValue', { start: new Date(100), end: null })
    expect(wrapper.emitted('update:selected')).toBeUndefined()
  })

  it('clears the range from the All row', async () => {
    const wrapper = await mountRange({ selected: ['100:200'] })
    const all = wrapper.find('.filters-panel-section-filter-entry input[type="checkbox"]')
    await all.setValue(true)
    expect(wrapper.emitted('update:selected').at(-1)).toEqual([[]])
  })

  it('does not draw the chart while collapsed', async () => {
    const wrapper = await mountRange({ collapse: true })
    expect(wrapper.findComponent(ColumnChartPicker).exists()).toBe(false)
  })

  it('draws the chart once opened', async () => {
    const wrapper = await mountRange({ collapse: true })
    await wrapper.setProps({ collapse: false })
    await flushPromises()
    expect(wrapper.findComponent(ColumnChartPicker).exists()).toBe(true)
  })

  it('gives the chart one bucket per year', async () => {
    const wrapper = await mountRange()
    const chart = wrapper.findComponent(ColumnChartPicker)
    const expected = [{ key: 1577836800000, doc_count: 4 }, { key: 1609459200000, doc_count: 2 }]
    expect(chart.props('data')).toEqual(expected)
    expect(chart.props('interval')).toBe('year')
  })

  it('shows no chart for a single year', async () => {
    const wrapper = await mountRange({ options: options.slice(0, 1) })
    expect(wrapper.findComponent(ColumnChartPicker).exists()).toBe(false)
  })
})
