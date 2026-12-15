/* eslint-disable vue/one-component-per-file -- withSetup and a test that needs a resolved route each build an app */
import { createApp, ref } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import { flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'

import { useAppStore } from '@/store/modules'
import { useUrlParam } from '@/composables/useUrlParam'
import { whenIsRoute } from '@/composables/whenIsRoute'
import { whenDifferentRoute } from '@/composables/whenDifferentRoute'
import { useUrlParamWithStore } from '@/composables/useUrlParamWithStore'
import { useUrlParamsWithStore } from '@/composables/useUrlParamsWithStore'
import { useUrlParams } from '@/composables/useUrlParams'
import { useUrlPageFrom } from '@/composables/useUrlPageFrom'
import { useUrlPageParam } from '@/composables/useUrlPageParam'
import { replaceUrlParam } from '@/composables/replaceUrlParam'
import { batchQueryParamUpdate } from '@/composables/useUrlParam'

const { debounceFlags } = vi.hoisted(() => ({ debounceFlags: { useReal: false } }))

vi.mock('lodash/debounce', async (importOriginal) => {
  const { default: actual } = await importOriginal()
  return {
    default: (fn, wait) => {
      const real = actual(fn, wait)
      const wrapper = (...args) => (debounceFlags.useReal ? real(...args) : fn(...args))
      wrapper.cancel = (...args) => real.cancel(...args)
      return wrapper
    }
  }
})

export function withSetup({ composable, routes = [], initialRoute = null }) {
  let result

  // Create a Vue Router instance with memory history for test environment
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      ...routes,
      {
        path: '/', // Add a default root route to match /
        component: {
          template: '<div>Default route</div>'
        }
      }
    ]
  })

  const app = createApp({
    setup() {
      result = composable()
    }
  })

  const pinia = createPinia()
  // Setup Pinia
  app.use(pinia)

  // Provide the Vue Router instance
  app.use(router)

  // Intialize the router with the initial route if any given
  if (initialRoute) {
    router.replace(initialRoute)
  }

  // Mount the app in a virtual DOM element
  app.mount(document.createElement('div'))

  return [result, router]
}

describe('useUrlParam', () => {
  afterAll(() => {
    vi.resetAllMocks()
  })

  it('should sync a single query parameter with the initial value', async () => {
    const [result, router] = withSetup({ composable: () => useUrlParam('q', 'default') })

    await router.push({ query: { q: 'test' } })
    await flushPromises()

    expect(result.value).toBe('test')
    expect(result.value).not.toBe('default')
  })

  it('should fallback to the initial value if query parameter is missing', async () => {
    const [result, router] = withSetup({ composable: () => useUrlParam('q', 'default') })

    await router.push({ query: {} })
    await flushPromises()

    expect(result.value).toBe('default')
  })

  it('should update the query parameter when the value changes', async () => {
    const [result, router] = withSetup({ composable: () => useUrlParam('q', 'default') })

    await router.push({ query: { q: 'default' } })
    await flushPromises()

    result.value = 'new value'
    await flushPromises()

    expect(router.currentRoute.value.query.q).toBe('new value')
  })
})

describe('useUrlParams', () => {
  it('should sync multiple query parameters with the initial values', async () => {
    const [result, router] = withSetup({
      composable: () => useUrlParams(['sort', 'order'], { initialValue: ['defaultSort', 'defaultOrder'] })
    })

    await router.push({ query: { sort: 'date', order: 'asc' } })
    await flushPromises()

    expect(result.value).toEqual(['date', 'asc'])
  })

  it('should fallback to the initial values if query parameters are missing', async () => {
    const [result, router] = withSetup({
      composable: () => useUrlParams(['sort', 'order'], { initialValue: ['defaultSort', 'defaultOrder'] })
    })

    await router.push({ query: {} })
    await flushPromises()

    expect(result.value).toEqual(['defaultSort', 'defaultOrder'])
  })

  it('should update the query parameters when the values change', async () => {
    const [result, router] = withSetup({
      composable: () => useUrlParams(['sort', 'order'], { initialValue: ['defaultSort', 'defaultOrder'] })
    })

    await router.push({ query: {} })
    await flushPromises()

    result.value = ['name', 'desc']
    await flushPromises()

    expect(router.currentRoute.value.query.sort).toBe('name')
    expect(router.currentRoute.value.query.order).toBe('desc')
  })
})

describe('useUrlPageFrom', () => {
  const perPage = 100

  it('should update the page to 2', async () => {
    const [result, router] = withSetup({ composable: () => useUrlPageFrom({ perPage }) })
    await router.push({ query: { from: 100 } })
    expect(result.value).toBe(2)
  })

  it('should update the page to 2, even with a string parameter', async () => {
    const [result, router] = withSetup({ composable: () => useUrlPageFrom({ perPage }) })
    await router.push({ query: { from: '100' } })
    expect(result.value).toBe(2)
  })

  it('should update the page to 11', async () => {
    const [result, router] = withSetup({ composable: () => useUrlPageFrom({ perPage }) })
    await router.push({ query: { from: '1000' } })
    expect(result.value).toBe(11)
  })

  it('should update the from parameter to 100', async () => {
    const [result, router] = withSetup({ composable: () => useUrlPageFrom({ perPage }) })

    result.value = 2
    await flushPromises()

    expect(router.currentRoute.value.query.from).toBe('100')
  })

  it('should update the from parameter to 1900', async () => {
    const [result, router] = withSetup({ composable: () => useUrlPageFrom({ perPage }) })

    result.value = 20
    await flushPromises()

    expect(router.currentRoute.value.query.from).toBe('1900')
  })

  it('should use updated perPage when perPage is a ref', async () => {
    const { ref } = await import('vue')
    const perPageRef = ref(25)
    const [result, router] = withSetup({
      composable: () => useUrlPageFrom({ perPage: perPageRef })
    })

    // Start at page 1
    await router.push({ query: { from: '0' } })
    await flushPromises()
    expect(result.value).toBe(1)

    // Change perPage from 25 to 10
    perPageRef.value = 10

    // Go to page 2 - should use new perPage value (10), so from should be 10
    result.value = 2
    await flushPromises()

    // Bug: before fix, this would be '25' (using old perPage value)
    expect(router.currentRoute.value.query.from).toBe('10')
  })

  it('should calculate correct page number when perPage ref changes', async () => {
    const { ref } = await import('vue')
    const perPageRef = ref(25)
    const [result, router] = withSetup({
      composable: () => useUrlPageFrom({ perPage: perPageRef })
    })

    // Set from=20, with perPage=25, we're on page 1
    await router.push({ query: { from: '20' } })
    await flushPromises()
    expect(result.value).toBe(1)

    // Change perPage to 10, now from=20 should be page 3
    perPageRef.value = 10
    await flushPromises()

    expect(result.value).toBe(3)
  })
})

describe('useUrlPageParam', () => {
  it('falls back to the first page for a page below one', async () => {
    const [result, router] = withSetup({ composable: () => useUrlPageParam() })
    await router.push({ query: { page: '0' } })
    expect(result.value).toBe(1)
  })
})

describe('useUrlParamWithStore', () => {
  let composable

  beforeEach(() => {
    composable = () => {
      const appStore = useAppStore()

      return useUrlParamWithStore('perPage', {
        get: () => appStore.getSettings('search', 'perPage'),
        set: perPage => appStore.setSettings('search', { perPage })
      })
    }
  })

  it('should sync a single query parameter with the store', async () => {
    const [result, router] = withSetup({ composable })

    await router.push({ query: { perPage: '34' } })
    await flushPromises()

    expect(result.value).toBe('34')
  })

  it('should fallback to store value if query parameter is missing', async () => {
    const [result, router] = withSetup({ composable })

    await router.push({ query: {} })
    await flushPromises()

    expect(result.value).toBe('25')
  })

  it('should update store when query parameter changes', async () => {
    const [result, router] = withSetup({ composable })
    const appStore = useAppStore()

    await router.push({ query: {} })
    await flushPromises()

    result.value = '11'
    await flushPromises()

    expect(appStore.getSettings('search', 'perPage')).toBe('11')
  })

  it('should update query parameter when store value changes', async () => {
    const [, router] = withSetup({ composable })
    const appStore = useAppStore()

    appStore.setSettings('search', { perPage: '66' })
    await flushPromises()

    expect(router.currentRoute.value.query.perPage).toBe('66')
  })

  it('should update the store when the query parameter changes to zero', async () => {
    const from = ref(null)
    const [, router] = withSetup({
      composable: () => useUrlParamWithStore('from', { transform: Number, get: () => from.value, set: value => (from.value = value) })
    })

    await router.push({ query: { from: '25' } })
    await flushPromises()
    await router.push({ query: { from: '0' } })
    await flushPromises()

    expect(from.value).toBe(0)
  })
})

describe('useUrlParamsWithStore', () => {
  let composable

  beforeEach(() => {
    composable = () => {
      const appStore = useAppStore()

      return useUrlParamsWithStore(['sort', 'order'], {
        get: () => appStore.getSettings('search', 'orderBy'),
        set: (sort, order) => appStore.setSettings('search', { orderBy: [sort, order] })
      })
    }
  })

  it('should sync multiple query parameters with store getter', async () => {
    const [result, router] = withSetup({ composable })

    await router.push({ query: { sort: 'name', order: 'desc' } })
    await flushPromises()

    expect(result.value).toEqual(['name', 'desc'])
  })

  it('should fallback to store values if query parameters are missing', async () => {
    const [result, router] = withSetup({ composable })

    await router.push({ query: {} })
    await flushPromises()

    expect(result.value).toEqual(['_score', 'desc'])
  })

  it('should update store when query parameters change', async () => {
    const [result, router] = withSetup({ composable })
    const appStore = useAppStore()

    await router.push({ query: {} })
    await flushPromises()

    result.value = ['name', 'desc']
    await flushPromises()

    expect(appStore.settings.views.search.orderBy).toEqual(['name', 'desc'])
  })

  it('should update query parameters when store values change', async () => {
    const [, router] = withSetup({ composable })

    const appStore = useAppStore()
    appStore.settings.views.search.orderBy = ['creationDate', 'desc']

    await flushPromises()

    expect(router.currentRoute.value.query.sort).toBe('creationDate')
    expect(router.currentRoute.value.query.order).toBe('desc')
  })

  it('should not set the store on mount when the query parameters already match it', async () => {
    const set = vi.fn()
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }] })
    await router.replace({ query: { sort: 'name', order: 'asc' } })
    // withSetup mounts before the initial route resolves, so this test builds its own app
    const app = createApp({
      setup: () => useUrlParamsWithStore(['sort', 'order'], { get: () => ['name', 'asc'], set })
    })
    app.use(createPinia()).use(router).mount(document.createElement('div'))

    expect(set).not.toHaveBeenCalled()
    app.unmount()
  })
})

describe('replaceUrlParam', () => {
  beforeEach(() => {
    // Reset the console warnings
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should do nothing if the "from" parameter does not exist', async () => {
    const [, router] = withSetup({
      initialRoute: { path: '/' },
      composable: () => replaceUrlParam({ from: 'oldParam', to: 'newParam' })
    })

    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({})
  })

  it('should replace "from" parameter with "to" when "to" is a string', async () => {
    const [, router] = withSetup({
      initialRoute: { path: '/', query: { oldParam: 'testValue' } },
      composable: () => replaceUrlParam({ from: 'oldParam', to: 'newParam' })
    })

    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ newParam: 'testValue' })
  })

  it('should transform the parameter when "to" is a function', async () => {
    const to = value => ({
      transformedParam: value.toUpperCase()
    })

    const [, router] = withSetup({
      initialRoute: { path: '/', query: { oldParam: 'testValue' } },
      composable: () => replaceUrlParam({ from: 'oldParam', to })
    })

    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ transformedParam: 'TESTVALUE' })
  })

  it('should not change query if "to" function returns null', async () => {
    const to = () => null

    const [, router] = withSetup({
      initialRoute: { path: '/', query: { oldParam: 'testValue' } },
      composable: () => replaceUrlParam({ from: 'oldParam', to })
    })

    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ oldParam: 'testValue' })
  })

  it('should not do anythng if "to" is neither a string nor a function', async () => {
    const [, router] = withSetup({
      initialRoute: { path: '/', query: { oldParam: 'testValue' } },
      composable: () => replaceUrlParam({ from: 'oldParam', to: 42 })
    })

    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ oldParam: 'testValue' })
  })

  it('should handle multiple replacements', async () => {
    const [, router] = withSetup({
      initialRoute: { path: '/', query: { param1: 'value1', param2: 'value2' } },
      composable: () => {
        replaceUrlParam({ from: 'param1', to: 'newParam1' })
        replaceUrlParam({ from: 'param2', to: value => ({ newParam2: value + '_suffix' }) })
      }
    })

    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({
      newParam1: 'value1',
      newParam2: 'value2_suffix'
    })
  })

  it('should not cause infinite loops when replacing', async () => {
    const [, router] = withSetup({
      initialRoute: { path: '/', query: { size: '10' } },
      composable: () => {
        replaceUrlParam({ from: 'size', to: 'perPage' })
      }
    })

    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ perPage: '10' })

    // Simulate the route update that triggers the composable again
    // After the initial replacement, 'size' no longer exists, so no further action is taken
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ perPage: '10' })
  })
})

describe('whenIsRoute', () => {
  let router

  beforeEach(() => {
    router = null
  })

  it('should call the callback when the route name matches', async () => {
    const callback = vi.fn()
    const composable = () => whenIsRoute('test-route', callback)

    const routes = [{ path: '/', name: 'test-route', component: { template: '<div>Home</div>' } }]
    const initialRoute = { name: 'test-route', path: '/' }

    const [fn, testRouter] = withSetup({ composable, routes, initialRoute })
    router = testRouter

    await router.isReady()
    await flushPromises()

    fn()

    expect(callback).toHaveBeenCalled()
  })

  it('should not call the callback when the route name does not match', async () => {
    const callback = vi.fn()
    const composable = () => whenIsRoute('other-route', callback)

    const routes = [{ path: '/', name: 'test-route', component: { template: '<div>Home</div>' } }]
    const initialRoute = { name: 'test-route', path: '/' }

    const [fn, testRouter] = withSetup({ composable, routes, initialRoute })
    router = testRouter

    await router.isReady()
    await flushPromises()

    fn()

    expect(callback).not.toHaveBeenCalled()
  })

  it('should always call the callback when no name is provided', async () => {
    const callback = vi.fn()
    const composable = () => whenIsRoute(null, callback)

    const routes = [{ path: '/', name: 'test-route', component: { template: '<div>Home</div>' } }]
    const initialRoute = { name: 'test-route', path: '/' }

    const [fn, testRouter] = withSetup({ composable, routes, initialRoute })
    router = testRouter

    await router.isReady()
    await flushPromises()

    fn()

    expect(callback).toHaveBeenCalled()
  })
})

describe('whenDifferentRoute', () => {
  let router

  beforeEach(() => {
    router = null
  })

  it('should call the callback when the route name does not match', async () => {
    const callback = vi.fn()
    const composable = () => whenDifferentRoute('other-route', callback)

    const routes = [{ path: '/', name: 'test-route', component: { template: '<div>Home</div>' } }]
    const initialRoute = { name: 'test-route', path: '/' }

    const [fn, testRouter] = withSetup({ composable, routes, initialRoute })
    router = testRouter

    await router.isReady()
    await flushPromises()

    fn()

    expect(callback).toHaveBeenCalled()
  })

  it('should not call the callback when the route name matches', async () => {
    const callback = vi.fn()
    const composable = () => whenDifferentRoute('test-route', callback)

    const routes = [{ path: '/', name: 'test-route', component: { template: '<div>Home</div>' } }]
    const initialRoute = { name: 'test-route', path: '/' }

    const [fn, testRouter] = withSetup({ composable, routes, initialRoute })
    router = testRouter

    await router.isReady()
    await flushPromises()

    fn()

    expect(callback).not.toHaveBeenCalled()
  })

  it('should not call the callback when no name is provided', async () => {
    const callback = vi.fn()
    const composable = () => whenDifferentRoute(null, callback)

    const routes = [{ path: '/', name: 'test-route', component: { template: '<div>Home</div>' } }]
    const initialRoute = { name: 'test-route', path: '/' }

    const [fn, testRouter] = withSetup({ composable, routes, initialRoute })
    router = testRouter

    await router.isReady()
    await flushPromises()

    fn()

    expect(callback).not.toHaveBeenCalled()
  })

  describe('batchQueryParamUpdate', () => {
    let router
    let route

    beforeEach(() => {
      vi.useFakeTimers()
      debounceFlags.useReal = true
      router = { push: vi.fn() }
      route = { query: {}, name: 'current-route' }
    })

    afterEach(() => {
      // Fire any pending debounce to reset module-level state for the next test
      vi.advanceTimersByTime(100)
      debounceFlags.useReal = false
      vi.useRealTimers()
    })

    it('accumulates params from the same route context and pushes them together', () => {
      const to = { name: 'search' }
      batchQueryParamUpdate(router, route, to, ['sort', 'order'], ['_score', 'desc'])
      batchQueryParamUpdate(router, route, to, ['perPage'], ['25'])

      vi.advanceTimersByTime(50)

      expect(router.push).toHaveBeenCalledOnce()
      expect(router.push).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({ sort: '_score', order: 'desc', perPage: '25' })
        })
      )
    })

    it('does not apply params from a previous route context when the context changes', () => {
      // Simulate search page writing sort=_score with a named route context
      batchQueryParamUpdate(router, route, { name: 'search' }, ['sort', 'order'], ['_score', 'desc'])

      // Simulate task page writing perPage=10 with no route context (different context)
      // This resets the debounce with to=null but must NOT inherit sort=_score
      batchQueryParamUpdate(router, route, null, ['perPage'], ['10'])

      vi.advanceTimersByTime(50)

      // Only one push should occur (task context), and it must not carry sort=_score
      expect(router.push).toHaveBeenCalledOnce()
      const [pushArg] = router.push.mock.calls[0]
      expect(pushArg.query).not.toHaveProperty('sort')
      expect(pushArg.query).not.toHaveProperty('order')
      expect(pushArg.query).toHaveProperty('perPage', '10')
    })
  })
})
