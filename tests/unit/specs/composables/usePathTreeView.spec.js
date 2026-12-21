import { createApp } from 'vue'

import CoreSetup from '~tests/unit/CoreSetup'
import { usePathTreeView } from '@/composables/usePathTreeView'
import { useAppStore } from '@/store/modules'

describe('usePathTreeView', () => {
  // Mount the composable inside a throwaway app so inject()/Pinia work.
  function withSetup(plugins) {
    let result
    const app = createApp({
      setup() {
        result = usePathTreeView()
        return {}
      }
    })
    plugins.forEach(plugin => app.use(plugin))
    app.mount(document.createElement('div'))
    return result
  }

  let core

  beforeEach(() => {
    core = CoreSetup.init().useAll()
  })

  it('defaults to the tree view (true)', () => {
    useAppStore().setSettings('search', 'pathTreeView', undefined)
    const nested = withSetup(core.plugins)
    expect(nested.value).toBe(true)
  })

  it('persists the value to the search settings', () => {
    const nested = withSetup(core.plugins)
    nested.value = false
    expect(useAppStore().getSettings('search', 'pathTreeView')).toBe(false)
  })

  it('shares the value between instances (sidebar and modal)', () => {
    const sidebar = withSetup(core.plugins)
    const modal = withSetup(core.plugins)
    modal.value = false
    expect(sidebar.value).toBe(false)
  })
})
