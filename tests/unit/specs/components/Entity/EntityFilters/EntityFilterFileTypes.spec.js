import { flushPromises, mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import { apiInstance as api } from '@/api/apiInstance'
import EntityFilterFileTypes from '@/components/Entity/EntityFilters/EntityFilterFileTypes'
import ContentTypesCategoryName from '@/components/ContentTypes/ContentTypesCategories/ContentTypesCategoryName'
import ContentTypesEntry from '@/components/ContentTypes/ContentTypesCategories/ContentTypesEntry'
import FiltersPanelSectionFilter from '@/components/FiltersPanel/FiltersPanelSectionFilter'
import { useAppStore } from '@/store/modules'

vi.mock('@/api/apiInstance', async (importOriginal) => {
  const { apiInstance } = await importOriginal()
  return { apiInstance: { ...apiInstance, getContentTypeCategories: vi.fn() } }
})

describe('EntityFilterFileTypes.vue', () => {
  let global
  let onSelected

  const pdf = 'application/pdf'
  const msword = 'application/msword'
  const options = [
    { value: pdf, count: 5 },
    { value: msword, count: 5 },
    { value: 'DOCUMENT', count: 7 }
  ]

  beforeEach(() => {
    api.getContentTypeCategories.mockResolvedValue({ DOCUMENT: [pdf, msword] })
    const core = CoreSetup.init().useAll()
    global = { plugins: core.plugins }
    onSelected = vi.fn()
    useAppStore().setSettings('search', 'groupedContentTypeView', false)
  })

  const mountFileTypes = async ({ grouped = false, ...props } = {}) => {
    useAppStore().setSettings('search', 'groupedContentTypeView', grouped)
    const defaults = { name: 'contentType', title: 'File types', options, selected: [] }
    const handlers = { 'onUpdate:selected': onSelected }
    const wrapper = mount(EntityFilterFileTypes, { global, props: { ...defaults, ...handlers, ...props } })
    await flushPromises()
    return wrapper
  }

  const entry = (wrapper, contentType) => {
    const entries = wrapper.findAllComponents(ContentTypesEntry)
    return entries.find(row => row.props('contentType') === contentType)
  }

  const tick = async (wrapper, contentType, checked) => {
    entry(wrapper, contentType).vm.$emit('update:modelValue', checked)
    await flushPromises()
  }

  const category = wrapper => wrapper.findComponent(ContentTypesCategoryName)
  const lastSelected = () => onSelected.mock.calls.at(-1)[0]

  it('lists the types flat by default', async () => {
    const wrapper = await mountFileTypes()
    expect(wrapper.findAllComponents(ContentTypesEntry)).toHaveLength(2)
    expect(wrapper.findAllComponents(ContentTypesCategoryName)).toHaveLength(0)
  })

  it('groups the types under their category with the category bucket count', async () => {
    const wrapper = await mountFileTypes({ grouped: true })
    expect(category(wrapper).props('count')).toBe(7)
  })

  it('ticks a type', async () => {
    const wrapper = await mountFileTypes()
    await tick(wrapper, pdf, true)
    expect(wrapper.emitted('update:selected')).toEqual([[[pdf]]])
  })

  it('ticks a category as one value', async () => {
    const wrapper = await mountFileTypes({ grouped: true })
    category(wrapper).vm.$emit('update:modelValue', true)
    await flushPromises()
    expect(wrapper.emitted('update:selected')).toEqual([[['DOCUMENT']]])
  })

  it('demotes a ticked category in one final selection', async () => {
    const wrapper = await mountFileTypes({ grouped: true, selected: ['DOCUMENT'] })
    await tick(wrapper, pdf, false)
    expect(lastSelected()).toEqual([msword])
  })

  it('promotes the types of a category once all are ticked', async () => {
    const wrapper = await mountFileTypes({ grouped: true, selected: [pdf] })
    await tick(wrapper, msword, true)
    expect(lastSelected()).toEqual(['DOCUMENT'])
  })

  it('builds the second write of a tick on the first when the parent has not echoed it', async () => {
    const wrapper = await mountFileTypes({ grouped: true, selected: ['DOCUMENT'] })
    await tick(wrapper, pdf, false)
    await tick(wrapper, msword, false)
    expect(lastSelected()).toEqual([])
  })

  it('drops its draft once the parent changes the selection', async () => {
    const wrapper = await mountFileTypes({ grouped: true, selected: ['DOCUMENT'] })
    await tick(wrapper, pdf, false)
    await wrapper.setProps({ selected: [pdf] })
    expect(entry(wrapper, pdf).props('modelValue')).toBe(true)
    expect(entry(wrapper, msword).props('modelValue')).toBe(false)
  })

  it('reads a type and a category from the selection together', async () => {
    const wrapper = await mountFileTypes({ grouped: true, selected: ['DOCUMENT', 'image/png'] })
    expect(category(wrapper).props('modelValue')).toBe(true)
    await tick(wrapper, pdf, false)
    expect(lastSelected()).toEqual(expect.arrayContaining(['image/png', msword]))
    expect(lastSelected()).not.toContain('DOCUMENT')
  })

  it('covers the grouped view when no category was indexed', async () => {
    const wrapper = await mountFileTypes({ grouped: true, options: [options[0], options[1]] })
    expect(wrapper.text()).toContain('Category grouping unavailable')
  })

  it('does not cover the flat view when no category was indexed', async () => {
    const wrapper = await mountFileTypes({ options: [options[0], options[1]] })
    expect(wrapper.text()).not.toContain('Category grouping unavailable')
  })

  it('does not cover the grouped view when a category was indexed', async () => {
    const wrapper = await mountFileTypes({ grouped: true })
    expect(wrapper.text()).not.toContain('Category grouping unavailable')
  })

  it('counts the ticked types in its header', async () => {
    const wrapper = await mountFileTypes({ grouped: true, selected: [pdf] })
    const frame = wrapper.findComponent(FiltersPanelSectionFilter)
    expect(frame.props('count')).toBe(1)
  })

  it('words the legacy description for several searched projects', async () => {
    const wrapper = await mountFileTypes({ grouped: true, options: [options[0], options[1]], projects: ['a', 'b'] })
    expect(wrapper.text()).toContain('these projects')
  })

  it('shows no lock', async () => {
    const wrapper = await mountFileTypes({ grouped: true })
    expect(wrapper.find('.filters-panel-section-filter-entry__lock').exists()).toBe(false)
    expect(wrapper.find('[class*="lock"]').exists()).toBe(false)
  })

  it('empties the selection from All', async () => {
    const wrapper = await mountFileTypes({ selected: [pdf] })
    const all = wrapper.findComponent({ name: 'ContentTypesAll' })
    all.vm.$emit('update:modelValue', true)
    await flushPromises()
    expect(wrapper.emitted('update:selected')).toEqual([[[]]])
  })
})
