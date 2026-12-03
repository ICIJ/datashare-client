import { mount, flushPromises } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import { apiInstance as api } from '@/api/apiInstance'

vi.mock('@/api/apiInstance', () => ({
  apiInstance: {
    getVersionSilently: vi.fn()
  }
}))

describe('useTroubleshootingDetails', () => {
  let core, useTroubleshootingDetails

  beforeEach(async () => {
    vi.resetModules()
    api.getVersionSilently.mockReset()
    core = CoreSetup.init().useAll().useRouterWithoutGuards()
    const module = await import('@/composables/useTroubleshootingDetails')
    useTroubleshootingDetails = module.useTroubleshootingDetails
  })

  const factory = () => {
    const component = {
      setup() {
        return useTroubleshootingDetails({})
      },
      template: '<pre>{{ text }}</pre>'
    }
    return mount(component, { global: { plugins: core.plugins } })
  }

  it('fetches the server version once for every mount', async () => {
    api.getVersionSilently.mockResolvedValue({ 'git.tag': 'X.Y.Z' })
    factory()
    const wrapper = factory()
    await flushPromises()
    expect(api.getVersionSilently).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('Server: X.Y.Z')
  })

  it('fetches the server version again after a failure', async () => {
    api.getVersionSilently.mockRejectedValueOnce(new Error('down'))
    api.getVersionSilently.mockResolvedValue({ 'git.tag': 'X.Y.Z' })
    factory()
    await flushPromises()
    const wrapper = factory()
    await flushPromises()
    expect(api.getVersionSilently).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('Server: X.Y.Z')
  })
})
