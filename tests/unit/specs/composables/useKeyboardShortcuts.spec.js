import { createMemoryHistory, createRouter } from 'vue-router'
import { createApp } from 'vue'
import groupBy from 'lodash/groupBy'
import uniqBy from 'lodash/uniqBy'

import allShortcuts from '@/utils/keyboardShortcuts.json'
import { useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts'

describe('useKeyboardShortcuts', () => {
  function withSetup({ composable }) {
    let result
    // A simplified version of the routes to avoid unecessary complexity
    const routes = [
      { name: 'landing', path: '/' },
      { name: 'search', path: '/search' },
      { name: 'entity.list', path: '/entities', children: [{ name: 'entity.view', path: ':project/:id' }] }
    ]
    // Create a Vue Router instance with memory history for test environment
    const router = createRouter({ history: createMemoryHistory(), routes })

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
})
