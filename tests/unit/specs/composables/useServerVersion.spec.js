import { mount, flushPromises } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import { apiInstance as api } from '@/api/apiInstance'

vi.mock('@/api/apiInstance', () => ({
  apiInstance: {
    getVersionSilently: vi.fn()
  }
}))

describe('useServerVersion', () => {
  let core, useServerVersion

  beforeEach(async () => {
    vi.resetModules()
    api.getVersionSilently.mockReset()
    core = CoreSetup.init().useAll().useRouterWithoutGuards()
    const module = await import('@/composables/useServerVersion')
    useServerVersion = module.useServerVersion
  })

  const factory = () => {
    const component = {
      setup() {
        return { version: useServerVersion() }
      },
      template: '<pre>{{ version }}</pre>'
    }
    return mount(component, { global: { plugins: core.plugins } })
  }

  it('fetches the server version once for every mount', async () => {
    api.getVersionSilently.mockResolvedValue({ 'git.tag': 'X.Y.Z' })
    factory()
    const wrapper = factory()
    await flushPromises()
    expect(api.getVersionSilently).toHaveBeenCalledOnce()
    expect(wrapper.text()).toBe('X.Y.Z')
  })

  it('fetches the server version again after a failure', async () => {
    api.getVersionSilently.mockRejectedValueOnce(new Error('down'))
    api.getVersionSilently.mockResolvedValue({ 'git.tag': 'X.Y.Z' })
    factory()
    await flushPromises()
    const wrapper = factory()
    await flushPromises()
    expect(api.getVersionSilently).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toBe('X.Y.Z')
  })
})
