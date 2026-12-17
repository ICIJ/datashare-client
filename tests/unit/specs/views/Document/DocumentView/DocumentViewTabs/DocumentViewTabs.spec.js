import { shallowMount } from '@vue/test-utils'

import DocumentViewTabs from '@/views/Document/DocumentView/DocumentViewTabs/DocumentViewTabs'
import CoreSetup from '~tests/unit/CoreSetup'
import TabGroupNavigationEntry from '@/components/TabGroup/TabGroupNavigation/TabGroupNavigationEntry'

describe('DocumentViewTabs.vue', () => {
  let core

  beforeEach(() => {
    core = CoreSetup.init().useAll().useRouter([])
  })

  it('should display the component', async () => {
    const wrapper = shallowMount(DocumentViewTabs, {
      global: {
        plugins: core.plugins
      }
    })

    expect(wrapper.exists()).toBe(true)
  })

  it('should display 4 entries: text, viewer, metadata and entities', async () => {
    const wrapper = shallowMount(DocumentViewTabs, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true,
        // The entries are rendered by the shared tab bar, which a shallow mount would stub.
        stubs: { ItemViewTabs: false }
      },
      props: {
        tabs: [
          {
            title: 'Text',
            icon: 'text-align-left',
            tab: 'text'
          },
          {
            title: 'View',
            icon: 'file',
            tab: 'viewer'
          },
          {
            title: 'Metadata',
            icon: 'info',
            tab: 'metadata'
          },
          {
            title: 'Entities',
            icon: 'users-three',
            tab: 'entities'
          }
        ]
      }
    })

    const entries = wrapper.findAllComponents(TabGroupNavigationEntry)

    expect(entries).toHaveLength(4)
    expect(entries.at(0).text()).toBe('Text')
    expect(entries.at(1).text()).toBe('View')
    expect(entries.at(2).text()).toBe('Metadata')
    expect(entries.at(3).text()).toBe('Entities')
  })

  it('should drop the page when switching tab', async () => {
    const routes = [{ path: '/ds/:index/:id', name: 'document-standalone', component: { render: () => null } }]
    core = CoreSetup.init().useAll().useRouter(routes)
    const params = { index: 'project', id: 'document' }
    await core.router.push({ name: 'document-standalone', params, query: { tab: 'viewer', page: '3' } })
    const tabs = [
      { title: 'Text', icon: 'text-align-left', tab: 'text' },
      { title: 'View', icon: 'file', tab: 'viewer' },
      { title: 'Metadata', icon: 'info', tab: 'metadata' },
      { title: 'Entities', icon: 'users-three', tab: 'entities' }
    ]
    const global = { plugins: core.plugins, renderStubDefaultSlot: true, stubs: { ItemViewTabs: false } }
    const wrapper = shallowMount(DocumentViewTabs, { global, props: { tabs } })
    const entries = wrapper.findAllComponents(TabGroupNavigationEntry)
    const to = entries.at(2).props('to')
    await core.router.push(to)
    expect(core.router.currentRoute.value.query).toEqual({ tab: 'metadata' })
  })
})
