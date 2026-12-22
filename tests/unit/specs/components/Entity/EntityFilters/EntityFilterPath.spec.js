import { flushPromises, mount } from '@vue/test-utils'
import bodybuilder from 'bodybuilder'
import { setActivePinia, createPinia } from 'pinia'
import { defineComponent, h } from 'vue'

import CoreSetup from '~tests/unit/CoreSetup'
import ButtonTogglePathTreeView from '@/components/Button/ButtonTogglePathTreeView'
import EntityFilterPath from '@/components/Entity/EntityFilters/EntityFilterPath'
import FiltersPanelSectionFilter from '@/components/FiltersPanel/FiltersPanelSectionFilter'
import PathTree from '@/components/PathTree/PathTree'
import { LAYOUTS } from '@/enums/pathTree'
import { useEntityStore } from '@/store/modules/entity'

describe('EntityFilterPath.vue', () => {
  let global
  let store
  let reloadData

  beforeEach(() => {
    setActivePinia(createPinia())
    const core = CoreSetup.init().createPinia().useAll()
    reloadData = vi.fn()
    const stub = defineComponent({
      name: 'PathTree',
      props: PathTree.props,
      setup(props, { expose }) {
        expose({ reloadData })
        return () => h('div')
      }
    })
    global = { plugins: core.plugins, stubs: { PathTree: stub } }
    store = useEntityStore()
  })

  const mountPath = async (props = {}) => {
    const defaults = { name: 'path', title: 'Path', selected: [], projects: ['a'] }
    const wrapper = mount(EntityFilterPath, { global, props: { ...defaults, ...props } })
    await flushPromises()
    return wrapper
  }

  const bodyOf = (wrapper) => {
    const { preBodyBuild } = wrapper.findComponent(PathTree).props()
    const body = bodybuilder()
    return preBodyBuild(body).build()
  }

  it('browses the entities indices of the ready projects under the prefix', async () => {
    const wrapper = await mountPath({ projects: ['a', 'b'] })
    const props = wrapper.findComponent(PathTree).props()
    expect(props.indices).toEqual(['a.entities', 'b.entities'])
    expect(props.fieldPrefix).toBe('sourceDocuments.')
    expect(props.selectMode).toBe(true)
    expect(props.multiple).toBe(true)
  })

  it('asks for no documents, no stats and the children documents', async () => {
    const wrapper = await mountPath()
    const props = wrapper.findComponent(PathTree).props()
    expect(props.includeChildrenDocuments).toBe(true)
    expect(props.noDocuments).toBe(true)
    expect(props.noStats).toBe(true)
  })

  it('shows every folder level, like the document filter tree', async () => {
    const wrapper = await mountPath()
    expect(wrapper.findComponent(PathTree).props('noFold')).toBe(true)
  })

  it('lets long folder names scroll like the document filter tree', async () => {
    const wrapper = await mountPath()
    expect(wrapper.find('.filter-type-path__tree').exists()).toBe(true)
  })

  it('writes the ticked folders to the selection', async () => {
    const wrapper = await mountPath()
    wrapper.findComponent(PathTree).vm.$emit('update:selectedPaths', ['/data/leak/'])
    expect(wrapper.emitted('update:selected').at(-1)).toEqual([['/data/leak/']])
  })

  it('gives the tree the selection', async () => {
    const wrapper = await mountPath({ selected: ['/data/leak/'] })
    expect(wrapper.findComponent(PathTree).props('selectedPaths')).toEqual(['/data/leak/'])
  })

  it('restricts the tree to the list when contextualized', async () => {
    store.query = 'jane'
    store.values = { entityType: ['Person'], path: ['/data/leak/'] }
    const wrapper = await mountPath({ contextualize: true })
    const body = bodyOf(wrapper)
    const text = JSON.stringify(body)
    expect(text).toContain('jane')
    expect(text).toContain('"entityType":["Person"]')
    expect(text).not.toContain('/data/leak')
  })

  it('restricts the tree to the entities found through a link when contextualized', async () => {
    store.query = 'Greenville'
    store.links = { linkedIds: ['addr-1'], linkProperties: ['ftm_addressEntity'], edgeTypes: ['Ownership'] }
    const wrapper = await mountPath({ contextualize: true })
    const text = JSON.stringify(bodyOf(wrapper))
    expect(text).toContain('"properties.ftm_addressEntity":["addr-1"]')
  })

  it('reloads the tree when the links land while contextualized', async () => {
    store.query = 'Greenville'
    await mountPath({ contextualize: true })
    store.links = { linkedIds: ['addr-1'], linkProperties: ['ftm_addressEntity'], edgeTypes: [] }
    await flushPromises()
    expect(reloadData).toHaveBeenCalledTimes(1)
  })

  it('does not reload the tree when its own selection changes while contextualized', async () => {
    await mountPath({ contextualize: true })
    store.values = { path: ['/data/leak/'] }
    store.excludeFilters = ['path']
    await flushPromises()
    expect(reloadData).not.toHaveBeenCalled()
  })

  it('counts the ticked folders on its title', async () => {
    const wrapper = await mountPath({ selected: ['/data/leak/', '/data/other/'] })
    expect(wrapper.findComponent(FiltersPanelSectionFilter).props('count')).toBe(2)
  })

  it('leaves the tree request as is otherwise', async () => {
    store.query = 'jane'
    store.values = { entityType: ['Person'] }
    const wrapper = await mountPath()
    expect(bodyOf(wrapper)).toEqual(bodybuilder().build())
  })

  it('reloads the tree when contextualized', async () => {
    const wrapper = await mountPath()
    await wrapper.setProps({ contextualize: true })
    expect(reloadData).toHaveBeenCalledTimes(1)
  })

  it('reloads the tree when the query changes while contextualized', async () => {
    await mountPath({ contextualize: true })
    store.query = 'jane'
    await flushPromises()
    expect(reloadData).toHaveBeenCalledTimes(1)
  })

  it('does not reload the tree when an equal selection is assigned while contextualized', async () => {
    store.values = { entityType: ['Person'] }
    await mountPath({ contextualize: true })
    store.values = { entityType: ['Person'] }
    store.excludeFilters = []
    await flushPromises()
    expect(reloadData).not.toHaveBeenCalled()
  })

  it('does not reload the tree when the query changes otherwise', async () => {
    await mountPath()
    store.query = 'jane'
    await flushPromises()
    expect(reloadData).not.toHaveBeenCalled()
  })

  it('keeps the open folders when the selection is emptied again', async () => {
    const wrapper = await mountPath()
    const openPaths = wrapper.findComponent(PathTree).props('openPaths')
    await wrapper.setProps({ selected: [] })
    expect(wrapper.findComponent(PathTree).props('openPaths')).toBe(openPaths)
  })

  it('keeps a closed folder closed when the same selection comes back in a new array', async () => {
    const wrapper = await mountPath({ selected: ['/data/leak/a/'] })
    const tree = wrapper.findComponent(PathTree)
    const [closed, ...others] = tree.props('openPaths')
    expect(closed).toBeDefined()
    tree.vm.$emit('update:openPaths', others)
    await wrapper.setProps({ selected: ['/data/leak/a/'] })
    expect(wrapper.findComponent(PathTree).props('openPaths')).not.toContain(closed)
  })

  it('does not mount the tree while collapsed', async () => {
    const wrapper = await mountPath({ collapse: true })
    expect(wrapper.findComponent(PathTree).exists()).toBe(false)
  })

  it('keeps the tree once opened, even collapsed again', async () => {
    const wrapper = await mountPath({ collapse: true })
    await wrapper.setProps({ collapse: false })
    await wrapper.setProps({ collapse: true })
    expect(wrapper.findComponent(PathTree).exists()).toBe(true)
  })

  it('toggles between the tree and the list', async () => {
    const wrapper = await mountPath()
    expect(wrapper.findComponent(PathTree).props('layout')).toBe(LAYOUTS.TREE)
    wrapper.findComponent(ButtonTogglePathTreeView).vm.$emit('update:active', false)
    await flushPromises()
    expect(wrapper.findComponent(PathTree).props('layout')).toBe(LAYOUTS.LIST)
  })
})
