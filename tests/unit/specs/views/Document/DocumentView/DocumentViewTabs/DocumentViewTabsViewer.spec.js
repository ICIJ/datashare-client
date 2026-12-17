import { flushPromises, shallowMount } from '@vue/test-utils'

import esConnectionHelper from '~tests/unit/specs/utils/esConnectionHelper'
import CoreSetup from '~tests/unit/CoreSetup'
import { IndexedDocument, letData } from '~tests/unit/es_utils'
import DocumentViewTabsViewer from '@/views/Document/DocumentView/DocumentViewTabs/DocumentViewTabsViewer'
import { useDocumentStore } from '@/store/modules'

// Convertible documents lazy-load the PDF viewer, whose pdfjs copies build a DOMMatrix at import (missing in jsdom).
vi.mock('@tato30/vue-pdf', () => ({ VuePDF: {} }))
vi.mock('@/composables/usePDF', () => ({ usePDF: vi.fn() }))

describe('DocumentViewTabsViewer.vue', () => {
  const { index, es } = esConnectionHelper.build()
  const id = 'document'
  const disabled = true
  let core, documentStore

  beforeEach(() => {
    core = CoreSetup.init().useAll()
    documentStore = useDocumentStore()
  })

  afterEach(() => {
    documentStore.reset()
  })

  it('should call the DocumentViewerLegacySpreadsheet component for XLSX document', async () => {
    const document = await letData(es)
      .have(
        new IndexedDocument(id, index).withContentType(
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
      )
      .commitAndGetLastDocument()

    await documentStore.getDocument({ id, index })

    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props: { document, disabled }
    })
    expect(wrapper.vm.previewComponent).toBe('DocumentViewerLegacySpreadsheet')
    wrapper.unmount()
  })

  it('should call the DocumentViewerLegacySpreadsheet component for CSV document', async () => {
    const document = await letData(es)
      .have(new IndexedDocument(id, index).withContentType('text/csv'))
      .commitAndGetLastDocument()
    await documentStore.getDocument({ id, index })

    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props: { document, disabled }
    })
    expect(wrapper.vm.previewComponent).toBe('DocumentViewerLegacySpreadsheet')
    wrapper.unmount()
  })

  it('should call the DocumentViewerConvertedPdf component for Word document', async () => {
    const document = await letData(es)
      .have(new IndexedDocument(id, index).withContentType('application/msword'))
      .commitAndGetLastDocument()
    await documentStore.getDocument({ id, index })

    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props: { document, disabled }
    })
    expect(wrapper.vm.previewComponent).toBe('DocumentViewerConvertedPdf')
    wrapper.unmount()
  })

  it('should call the DocumentViewerDocx component for DOCX document', async () => {
    const contentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    const document = await letData(es)
      .have(new IndexedDocument(id, index).withContentType(contentType))
      .commitAndGetLastDocument()
    await documentStore.getDocument({ id, index })

    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: false,
        stubs: { suspense: true }
      },
      props: { document, disabled }
    })
    expect(wrapper.vm.previewComponent).toBe('DocumentViewerDocx')
    wrapper.unmount()
  })

  it('should call the DocumentViewerConvertedPdf component for PPTX document', async () => {
    const contentType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    const document = await letData(es)
      .have(new IndexedDocument(id, index).withContentType(contentType))
      .commitAndGetLastDocument()
    await documentStore.getDocument({ id, index })

    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props: { document, disabled }
    })
    expect(wrapper.vm.previewComponent).toBe('DocumentViewerConvertedPdf')
    wrapper.unmount()
  })

  it('should call the DocumentViewerConvertedPdf component for RTF document', async () => {
    const document = await letData(es)
      .have(new IndexedDocument(id, index).withContentType('application/rtf'))
      .commitAndGetLastDocument()
    await documentStore.getDocument({ id, index })

    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props: { document, disabled }
    })
    expect(wrapper.vm.previewComponent).toBe('DocumentViewerConvertedPdf')
    wrapper.unmount()
  })

  it('should call the DocumentViewerTiff component for TIFF document', async () => {
    const document = await letData(es)
      .have(new IndexedDocument(id, index).withContentType('image/tiff'))
      .commitAndGetLastDocument()
    await documentStore.getDocument({ id, index })

    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props: { document, disabled }
    })
    expect(wrapper.vm.previewComponent).toBe('DocumentViewerTiff')
    wrapper.unmount()
  })

  it('mounts a new viewer for the next document of the same type', async () => {
    await letData(es).have(new IndexedDocument('first.tiff', index).withContentType('image/tiff')).commit()
    await letData(es).have(new IndexedDocument('second.tiff', index).withContentType('image/tiff')).commit()
    await documentStore.getDocument({ id: 'first.tiff', index })
    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: { plugins: core.plugins, renderStubDefaultSlot: true }
    })
    await flushPromises()
    const viewer = wrapper.find('async-component-wrapper-stub').element
    await documentStore.getDocument({ id: 'second.tiff', index })
    await flushPromises()
    expect(wrapper.find('async-component-wrapper-stub').element).not.toBe(viewer)
    wrapper.unmount()
  })

  it('should call the DocumentViewerAudio component for audio document', async () => {
    const document = await letData(es)
      .have(new IndexedDocument(id, index).withContentType('audio/ogg'))
      .commitAndGetLastDocument()
    await documentStore.getDocument({ id, index })

    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props: { document, disabled }
    })

    expect(wrapper.vm.previewComponent).toBe('DocumentViewerAudio')
    wrapper.unmount()
  })

  it('should call the DocumentViewerVideo component for video document', async () => {
    const document = await letData(es)
      .have(new IndexedDocument(id, index).withContentType('video/mp4'))
      .commitAndGetLastDocument()
    await documentStore.getDocument({ id, index })

    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props: { document, disabled }
    })

    expect(wrapper.vm.previewComponent).toBe('DocumentViewerVideo')
    wrapper.unmount()
  })

  it('should call the DocumentViewerMarkdown component for Markdown document', async () => {
    const document = await letData(es)
      .have(new IndexedDocument(id, index).withContentType('text/x-web-markdown'))
      .commitAndGetLastDocument()
    await documentStore.getDocument({ id, index })

    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props: { document, disabled }
    })

    expect(wrapper.vm.previewComponent).toBe('DocumentViewerMarkdown')
    wrapper.unmount()
  })

  it('should call the DocumentViewerMarkdown component for a text/plain .md document', async () => {
    const mdId = 'notes.md'
    const document = await letData(es)
      .have(new IndexedDocument(mdId, index).withContentType('text/plain'))
      .commitAndGetLastDocument()
    await documentStore.getDocument({ id: mdId, index })

    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: true
      },
      props: { document, disabled }
    })

    expect(wrapper.vm.previewComponent).toBe('DocumentViewerMarkdown')
    wrapper.unmount()
  })

  it.each([
    ['JSON', 'data.json', 'application/json'],
    ['HTML', 'page.html', 'text/html'],
    ['plain text', 'notes.txt', 'text/plain'],
    ['C#', 'Program.cs', 'text/x-csharp']
  ])('should call the DocumentViewerCode component for %s document', async (label, codeId, contentType) => {
    const document = await letData(es)
      .have(new IndexedDocument(codeId, index).withContentType(contentType))
      .commitAndGetLastDocument()
    await documentStore.getDocument({ id: codeId, index })

    const wrapper = shallowMount(DocumentViewTabsViewer, {
      global: {
        plugins: core.plugins,
        renderStubDefaultSlot: false,
        stubs: { suspense: true }
      },
      props: { document, disabled }
    })
    expect(wrapper.vm.previewComponent).toBe('DocumentViewerCode')
    wrapper.unmount()
  })
})
