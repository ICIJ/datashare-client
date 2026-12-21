import { toValue } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityListSettings from '@/views/Entity/EntityListSettings'
import PageSettings from '@/components/PageSettings/PageSettings'
import PageSettingsSection from '@/components/PageSettings/PageSettingsSection'
import { useAppStore } from '@/store/modules'

// The first push to entity.list resolves its lazy route components, and importing the app shell
// and the whole entities view took 15s from a cold transform cache: past the 10s timeout. This
// spec only needs the routes, not the views they render.
vi.mock('@/views/App', () => ({ default: { render: () => null } }))
vi.mock('@/views/Entity/Entity', () => ({ default: { render: () => null } }))

const mountSettings = (props = {}) => {
  const core = CoreSetup.init().useAll().useRouterWithoutGuards()
  return mount(EntityListSettings, { global: { plugins: core.plugins }, props: { visible: true, ...props } })
}

// useUrlParam batches query updates behind a 50ms debounce (src/composables/useUrlParam.js:41),
// so a push queued by a settings change has not landed yet when the emit resolves.
const settleUrl = async () => {
  await new Promise(resolve => setTimeout(resolve, 80))
  await flushPromises()
}

const sectionLabels = wrapper =>
  wrapper.findAllComponents(PageSettingsSection).map(s => s.props('label'))

const section = (wrapper, name) =>
  wrapper.findAllComponents(PageSettingsSection).find(s => s.classes(`entity-list-settings__section--${name}`))

describe('EntityListSettings.vue', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('offers a layout, a sort, a properties and a per-page section', () => {
    expect(sectionLabels(mountSettings())).toHaveLength(4)
  })

  it('labels the per-page section with the entities wording', () => {
    const perPage = section(mountSettings(), 'per-page')
    expect(perPage.text()).toContain('Entities per page')
  })

  it('offers relevance, entity id and creation date as the only sort options', () => {
    const sort = section(mountSettings(), 'sort-by')
    const keys = [...new Set(sort.props('options').map(({ value: [key] }) => key))]
    expect(keys).toEqual(['_score', 'entityId', 'createdAt'])
  })

  // The entity id is an opaque hash, not a name: labelling its sort "Name" promised an
  // alphabetical order the list never had.
  it('labels the entity id sort after the entity id, not the name', () => {
    const sort = section(mountSettings(), 'sort-by')
    const texts = sort.props('options').filter(({ value: [key] }) => key === 'entityId').map(({ text }) => toValue(text))
    expect(texts.join(' ')).toContain('Entity ID')
    expect(texts.join(' ')).not.toContain('Name')
  })

  // A card shows its own schema's featured properties: the section only shows or hides the
  // entity's own fields, never a model property.
  it('offers the creation date as the only property to show', () => {
    const properties = section(mountSettings(), 'properties')
    expect(properties.props('options').map(({ value }) => value)).toEqual(['createdAt'])
  })

  it('shows the creation date by default', () => {
    expect(section(mountSettings(), 'properties').props('modelValue')).toEqual(['createdAt'])
  })

  it('shows the creation date again after a reset', async () => {
    const wrapper = mountSettings()
    await section(wrapper, 'properties').vm.$emit('update:modelValue', [])
    await wrapper.findComponent(PageSettings).vm.$emit('reset')
    expect(section(wrapper, 'properties').props('modelValue')).toEqual(['createdAt'])
  })

  it('hides the creation date once unchecked', async () => {
    await section(mountSettings(), 'properties').vm.$emit('update:modelValue', [])
    expect(useAppStore().getSettings('entityList', 'properties')).toEqual([])
  })

  it('offers the list, grid and table layouts', () => {
    const layout = section(mountSettings(), 'layout')
    expect(layout.props('options').map(({ value }) => value)).toEqual(['list', 'grid', 'table'])
  })

  it('writes the chosen layout into the entityList settings', async () => {
    const layout = section(mountSettings(), 'layout')
    await layout.vm.$emit('update:modelValue', 'table')
    expect(useAppStore().getSettings('entityList', 'layout')).toBe('table')
  })

  // A layout shows the same list differently: unlike the sort or the page size, it is not a new list.
  it('does not change the page when the layout changes', async () => {
    const wrapper = mountSettings()
    await wrapper.vm.$router.push({ name: 'entity.list', query: { page: '3' } })
    await section(wrapper, 'layout').vm.$emit('update:modelValue', 'grid')
    await settleUrl()
    expect(wrapper.vm.$route.query.page).toBe('3')
  })

  it('goes back to the list layout on reset', async () => {
    const wrapper = mountSettings()
    await section(wrapper, 'layout').vm.$emit('update:modelValue', 'grid')
    await wrapper.findComponent(PageSettings).vm.$emit('reset')
    expect(useAppStore().getSettings('entityList', 'layout')).toBe('list')
  })

  // On page 3 of 25, switching to 100 per page would otherwise leave the offset at 50: the list
  // starts mid-results while the pagination control reads page 1. Every sibling settings panel
  // resets the page for the same reason.
  it('returns to the first page when the page size changes', async () => {
    const wrapper = mountSettings()
    await wrapper.vm.$router.push({ name: 'entity.list', query: { page: '3' } })
    const perPage = section(wrapper, 'per-page')
    await perPage.vm.$emit('update:modelValue', 100)
    await settleUrl()
    expect(Number(wrapper.vm.$route.query.page ?? 1)).toBe(1)
  })

  it('returns to the first page when the sort changes', async () => {
    const wrapper = mountSettings()
    await wrapper.vm.$router.push({ name: 'entity.list', query: { page: '3' } })
    const sort = section(wrapper, 'sort-by')
    await sort.vm.$emit('update:modelValue', ['entityId', 'asc'])
    await settleUrl()
    expect(Number(wrapper.vm.$route.query.page ?? 1)).toBe(1)
  })

  it('returns to the first page on reset', async () => {
    const wrapper = mountSettings()
    await wrapper.vm.$router.push({ name: 'entity.list', query: { page: '3' } })
    await wrapper.findComponent(PageSettings).vm.$emit('reset')
    await new Promise(resolve => setTimeout(resolve, 80))
    expect(Number(wrapper.vm.$route.query.page ?? 1)).toBe(1)
  })

  // With an entity open, the store-to-URL watchers skip (they only sync on entity.list) while the
  // view reads the URL first, so resetting the store alone left the list, the URL and the radios
  // where they were.
  it('writes the default sort and page size to the URL on reset with an entity open', async () => {
    const wrapper = mountSettings()
    const query = { sort: 'entityId', order: 'asc', perPage: '50', page: '3' }
    await wrapper.vm.$router.push({ name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_NK-1' }, query })
    await wrapper.findComponent(PageSettings).vm.$emit('reset')
    await settleUrl()
    expect(wrapper.vm.$route.name).toBe('entity.list')
    expect(wrapper.vm.$route.query).toMatchObject({ sort: '_score', order: 'desc', perPage: '25' })
    expect(Number(wrapper.vm.$route.query.page ?? 1)).toBe(1)
  }, 30000)

  it('writes the chosen page size into the entityList settings', async () => {
    const wrapper = mountSettings()
    const perPage = section(wrapper, 'per-page')
    await perPage.vm.$emit('update:modelValue', 50)
    expect(useAppStore().getSettings('entityList', 'perPage')).toBe(50)
  })

  it('falls back to the stored page size for a malformed URL', async () => {
    const wrapper = mountSettings()
    await wrapper.vm.$router.push({ name: 'entity.list', query: { perPage: 'abc' } })
    await flushPromises()
    const perPage = section(wrapper, 'per-page')
    expect(toValue(perPage.props('modelValue'))).toBe(25)
  }, 30000)

  // Like search: a new page size makes a new list, which closes the open entity in one navigation
  // and keeps the panel open.
  it('returns to the list, panel open, when the page size changes with an entity open', async () => {
    const hide = vi.fn()
    const wrapper = mountSettings({ hide })
    await wrapper.vm.$router.push({ name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_NK-1' } })
    const perPage = section(wrapper, 'per-page')
    await perPage.vm.$emit('update:modelValue', 50)
    await settleUrl()
    expect(wrapper.vm.$route.name).toBe('entity.list')
    expect(wrapper.vm.$route.query.perPage).toBe('50')
    expect(hide).not.toHaveBeenCalled()
  })

  it('returns to the list when the sort changes with an entity open', async () => {
    const wrapper = mountSettings()
    await wrapper.vm.$router.push({ name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_NK-1' } })
    const sort = section(wrapper, 'sort-by')
    await sort.vm.$emit('update:modelValue', ['entityId', 'asc'])
    await settleUrl()
    expect(wrapper.vm.$route.name).toBe('entity.list')
    expect(wrapper.vm.$route.query.sort).toBe('entityId')
  })
})
