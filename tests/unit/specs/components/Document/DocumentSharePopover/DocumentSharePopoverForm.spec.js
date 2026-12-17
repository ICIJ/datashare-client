import { shallowMount } from '@vue/test-utils'
import { AdvancedLinkForm } from '@icij/murmur'

import CoreSetup from '~tests/unit/CoreSetup'
import DocumentSharePopoverForm from '@/components/Document/DocumentSharePopover/DocumentSharePopoverForm'

describe('DocumentSharePopoverForm.vue', () => {
  const routes = [
    { path: '/ds/:index/:id/:routing?', name: 'document-standalone', component: { render: () => null } },
    { path: '/search', name: 'search', component: { render: () => null } }
  ]
  const routerParams = { index: 'foo', id: 'doc-id', routing: 'root-id' }
  const document = { ...routerParams, routerParams, title: 'Report' }

  async function linkAt(location) {
    const core = CoreSetup.init().useAll().useRouter(routes)
    await core.router.push(location)
    const wrapper = shallowMount(DocumentSharePopoverForm, { props: { document }, global: { plugins: core.plugins } })
    return wrapper.findComponent(AdvancedLinkForm).props('link')
  }

  it('carries the tab and the page of the document shown', async () => {
    const link = await linkAt('/ds/foo/doc-id/root-id?tab=viewer&page=3&q=leak')
    expect(link).toMatch(/\/ds\/foo\/doc-id\/root-id\?tab=viewer&page=3$/)
  })

  it('carries nothing from the route of another page', async () => {
    const link = await linkAt('/search?tab=viewer&page=3')
    expect(link).toMatch(/\/ds\/foo\/doc-id\/root-id$/)
  })
})
