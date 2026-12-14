import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import DisplayRoute from '@/components/Display/DisplayRoute'
import ShortcutsView from '@/views/Shortcuts/ShortcutsView/ShortcutsView'

describe('ShortcutsView.vue', () => {
  const { config, plugins } = CoreSetup.init().useAll().useRouterWithoutGuards()

  const routes = () => {
    const wrapper = mount(ShortcutsView, { global: { plugins, stubs: { PageHeader: true } } })
    return wrapper.findAllComponents(DisplayRoute)
  }

  const sections = () => routes().map(route => route.props('value'))
  const titles = () => routes().map(route => route.text())

  afterEach(() => {
    config.set('experimental', undefined)
  })

  it('lists no section for a route still experimental', () => {
    expect(sections()).toContain('search')
    expect(sections()).not.toContain('entity.view')
  })

  it('lists the section once the experimental setting is on', () => {
    config.set('experimental', 'true')
    expect(sections()).toContain('entity.view')
  })

  it('titles the section of a route that needs params', () => {
    config.set('experimental', 'true')
    expect(titles()).toContain('Entities')
  })
})
