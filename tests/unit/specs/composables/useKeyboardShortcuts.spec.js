import { createMemoryHistory, createRouter } from 'vue-router'
import { createApp } from 'vue'
import { flushPromises } from '@vue/test-utils'
import groupBy from 'lodash/groupBy'
import uniqBy from 'lodash/uniqBy'

import allShortcuts from '@/utils/keyboardShortcuts.json'
import { useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts'

describe('useKeyboardShortcuts', () => {
  // A simplified version of the routes to avoid unecessary complexity
  const routes = [
    { name: 'landing', path: '/' },
    { name: 'search', path: '/search' },
    { name: 'document', path: '/d/:id' },
    { name: 'entity.list', path: '/entities', children: [{ name: 'entity.view', path: ':project/:id' }] }
  ]

  // A Vue Router instance with memory history for test environment
  const createTestRouter = () => createRouter({ history: createMemoryHistory(), routes })

  function withSetup({ composable, router = createTestRouter() }) {
    let result

    const app = createApp({
      setup() {
        result = composable()
      }
    })

    app.use(router)
    // Mount the app in a virtual DOM element
    app.mount(document.createElement('div'))

    return { result, router }
  }

  it('should get no route shortcuts for the initial route', () => {
    const { result } = withSetup({ composable: useKeyboardShortcuts })
    const { routeShortcuts } = result
    expect(routeShortcuts.value).toHaveLength(0)
  })

  it('should get all the shortcuts with a ref', () => {
    const { result } = withSetup({ composable: useKeyboardShortcuts })
    const { shortcuts } = result
    expect(shortcuts.value).toHaveLength(allShortcuts.length)
  })

  const documentLabels = ['shortkeys.goToPreviousDocument', 'shortkeys.goToNextDocument']
  const entityLabels = ['shortkeys.goToPreviousEntity', 'shortkeys.goToNextEntity']

  it('labels the previous and next shortcuts as documents on the search', async () => {
    const { result, router } = withSetup({ composable: useKeyboardShortcuts })
    const { routeShortcuts } = result
    await router.push({ name: 'search' })
    const labels = routeShortcuts.value.map(shortcut => shortcut.label)
    expect(labels).toEqual(expect.arrayContaining(documentLabels))
    expect(labels).not.toContain(entityLabels[0])
    expect(labels).not.toContain(entityLabels[1])
  })

  it('labels the previous and next shortcuts as entities on an open entity', async () => {
    const { result, router } = withSetup({ composable: useKeyboardShortcuts })
    const { routeShortcuts } = result
    await router.push({ name: 'entity.view', params: { project: 'banana-papers', id: 'NK-1' } })
    const labels = routeShortcuts.value.map(shortcut => shortcut.label)
    expect(labels).toEqual(expect.arrayContaining(entityLabels))
    expect(labels).not.toContain(documentLabels[0])
    expect(labels).not.toContain(documentLabels[1])
  })

  it('names the entity tab shortcuts', async () => {
    const { result, router } = withSetup({ composable: useKeyboardShortcuts })
    await router.push({ name: 'entity.view', params: { project: 'banana-papers', id: 'NK-1' } })
    const labels = result.routeShortcuts.value.map(shortcut => shortcut.label)
    expect(labels).toEqual(expect.arrayContaining(['shortkeys.goToPreviousEntityTab', 'shortkeys.goToNextEntityTab', 'shortkeys.backToEntities']))
  })

  it('names the previous and next actions after neither documents nor entities', () => {
    const actions = allShortcuts.filter(({ component }) => component === 'ItemSearchNav').map(({ action }) => action)
    expect(new Set(actions)).toEqual(new Set(['goToPrevious', 'goToNext']))
  })

  it('gives the shortcuts of one component and action the same keys on every route', () => {
    const byAction = groupBy(allShortcuts, ({ component, action }) => `${component}.${action}`)
    const drifted = Object.values(byAction).filter(group => uniqBy(group, ({ keys }) => JSON.stringify(keys)).length > 1)
    expect(drifted).toEqual([])
  })

  describe('typed in a text field or a modal', () => {
    // Pressed then released on a later tick: a press and a release in the same tick never reach
    // the watchers.
    async function press(element, key) {
      element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      await flushPromises()
      element.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }))
      await flushPromises()
    }

    let input

    beforeEach(() => {
      input = document.createElement('input')
      document.body.appendChild(input)
    })

    afterEach(() => input.remove())

    // Mounted on the document route: a route shortcut takes the keys of the route it mounts on.
    async function onDocument(action, watcher = 'wheneverRouteActionShortcut') {
      const callback = vi.fn()
      const router = createTestRouter()
      await router.push({ name: 'document', params: { id: 'doc-1' } })
      withSetup({ composable: () => useKeyboardShortcuts()[watcher](action, callback), router })
      return callback
    }

    it('goes back on Escape with nothing focused', async () => {
      const back = await onDocument('back')
      await press(document.body, 'Escape')
      expect(back).toHaveBeenCalledOnce()
    })

    it('does not go back on Escape typed in a text field', async () => {
      const back = await onDocument('back')
      input.focus()
      await press(input, 'Escape')
      expect(back).not.toHaveBeenCalled()
    })

    it('goes back on Escape pressed on a checkbox', async () => {
      const back = await onDocument('back')
      input.type = 'checkbox'
      input.focus()
      await press(input, 'Escape')
      expect(back).toHaveBeenCalledOnce()
    })

    it('does not go back on the Escape that closes a modal', async () => {
      const back = await onDocument('back')
      document.body.classList.add('modal-open')
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      document.body.classList.remove('modal-open')
      await flushPromises()
      document.body.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', bubbles: true }))
      await flushPromises()
      expect(back).not.toHaveBeenCalled()
    })

    it('still finds the next occurrence on Enter typed in the search in the document', async () => {
      const next = await onDocument('findNextOccurrence', 'wheneverActionShortcut')
      input.focus()
      await press(input, 'Enter')
      expect(next).toHaveBeenCalledOnce()
    })
  })
})
