import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import { useTroubleshootingDetails } from '@/composables/useTroubleshootingDetails'

describe('useTroubleshootingDetails', () => {
  let core

  beforeEach(() => {
    core = CoreSetup.init().useAll().useRouterWithoutGuards()
  })

  it('lists the given server version', () => {
    const component = {
      setup() {
        return useTroubleshootingDetails({ server: () => 'X.Y.Z' })
      },
      template: '<pre>{{ text }}</pre>'
    }
    const wrapper = mount(component, { global: { plugins: core.plugins } })
    expect(wrapper.text()).toContain('Server: X.Y.Z')
  })
})
