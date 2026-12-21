import { createApp } from 'vue'

import CoreSetup from '~tests/unit/CoreSetup'
import { NO_LOCKS, useContentTypeSelection } from '@/composables/useContentTypeSelection'
import { useSearchStore } from '@/store/modules'

describe('useContentTypeSelection', () => {
  const categories = { DOCUMENT: ['application/pdf', 'application/msword'] }
  const filter = { name: 'contentType' }
  let core

  function withSetup(options) {
    let result
    const app = createApp({
      setup() {
        result = useContentTypeSelection({ filter, categories, ...options })
        return {}
      }
    })
    core.plugins.forEach(plugin => app.use(plugin))
    app.mount(document.createElement('div'))
    return result
  }

  function makeSelection({ contentTypes = [], storedCategories = [] } = {}) {
    return {
      contentTypes: vi.fn(() => contentTypes),
      categories: vi.fn(() => storedCategories),
      setContentTypes: vi.fn(),
      setCategories: vi.fn(),
      isExcluded: vi.fn(() => false)
    }
  }

  beforeEach(() => {
    core = CoreSetup.init().useAll()
  })

  it('ticks a type through the given selection', () => {
    const selection = makeSelection()
    const { toggleEntry } = withSetup({ selection, locks: NO_LOCKS })
    toggleEntry('application/pdf', true)
    expect(selection.setContentTypes).toHaveBeenCalledWith(['application/pdf'])
  })

  it('promotes the last type of a category to the category', () => {
    const selection = makeSelection({ contentTypes: ['application/pdf'] })
    const { toggleEntry } = withSetup({ selection, locks: NO_LOCKS })
    toggleEntry('application/msword', true)
    expect(selection.setContentTypes).toHaveBeenCalledWith([])
    expect(selection.setCategories).toHaveBeenCalledWith(['DOCUMENT'])
  })

  it('demotes a stored category when a type is unticked', () => {
    const selection = makeSelection({ storedCategories: ['DOCUMENT'] })
    const { toggleEntry } = withSetup({ selection, locks: NO_LOCKS })
    toggleEntry('application/pdf', false)
    expect(selection.setCategories).toHaveBeenCalledWith([])
    expect(selection.setContentTypes).toHaveBeenCalledWith(['application/msword'])
  })

  it('never locks with NO_LOCKS', () => {
    const selection = makeSelection()
    const { isContentTypeLocked } = withSetup({ selection, locks: NO_LOCKS })
    expect(isContentTypeLocked('application/pdf')).toBe(false)
  })

  it('reads no search store when given a selection and locks', () => {
    const inject = vi.spyOn(useSearchStore, 'inject')
    withSetup({ selection: makeSelection(), locks: NO_LOCKS })
    expect(inject).not.toHaveBeenCalled()
    inject.mockRestore()
  })
})
