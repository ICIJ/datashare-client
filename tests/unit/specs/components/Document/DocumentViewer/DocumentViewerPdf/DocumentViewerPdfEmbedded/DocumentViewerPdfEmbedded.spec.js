import { shallowMount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import DocumentViewerPdfEmbedded from '@/components/Document/DocumentViewer/DocumentViewerPdf/DocumentViewerPdfEmbedded'

describe('DocumentViewerPdfEmbedded.vue', () => {
  const document = { inlineFullUrl: 'http://localhost/doc.pdf?inline=true' }

  function mountAt(page) {
    const { plugins } = CoreSetup.init().useAll()
    return shallowMount(DocumentViewerPdfEmbedded, {
      props: { document, page, blurred: false },
      global: { plugins }
    })
  }

  it('opens the browser viewer at the page shown', () => {
    const wrapper = mountAt(3)
    expect(wrapper.find('iframe').attributes('src')).toBe('http://localhost/doc.pdf?inline=true#page=3')
  })

  it('opens the browser viewer without a page on page 1', () => {
    const wrapper = mountAt(1)
    expect(wrapper.find('iframe').attributes('src')).toBe('http://localhost/doc.pdf?inline=true')
  })
})
