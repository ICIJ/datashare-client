import { flushPromises, shallowMount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'

import CoreSetup from '~tests/unit/CoreSetup'
import DocumentViewerPdf from '@/components/Document/DocumentViewer/DocumentViewerPdf'
import DocumentToolbox from '@/components/Document/DocumentToolbox/DocumentToolbox'
import DocumentViewerPdfEmbedded from '@/components/Document/DocumentViewer/DocumentViewerPdf/DocumentViewerPdfEmbedded'
import DocumentViewerPdfDropdown from '@/components/Document/DocumentViewer/DocumentViewerPdf/DocumentViewerPdfDropdown/DocumentViewerPdfDropdown'
import { useDocumentViewStore } from '@/store/modules/documentView'
import { useDocumentStore } from '@/store/modules'
import { DOCUMENT_VIEW_NO_ROUTE_KEY } from '@/composables/usePageRoute'

const findHighlights = vi.fn().mockResolvedValue([])
const pdf = ref(null)
const sizes = ref([])
const error = ref(null)
const isPdfLoading = ref(false)
let usePDFSrc = null
let usePDFOptions = null

// @tato30/vue-pdf bundles its own pdfjs-dist copy, which constructs a
// DOMMatrix at module scope; jsdom has no DOMMatrix, so merely importing the
// PDF page component (even stubbed by shallowMount) crashes the test file.
vi.mock('@tato30/vue-pdf', () => ({ VuePDF: {} }))

// The component fetches path banners on mount to decide whether to blur the
// preview; left unmocked it fires a real request that fails in jsdom.
vi.mock('@/api/apiInstance', () => ({
  apiInstance: {
    getPathBanners: vi.fn().mockResolvedValue([])
  }
}))

vi.mock('@/composables/usePDF', () => {
  return {
    usePDF: (src, options) => {
      usePDFSrc = src
      usePDFOptions = options
      return {
        error,
        findHighlights,
        load: vi.fn(),
        isLoading: isPdfLoading,
        loaderId: 'pdf',
        pdf,
        pdfDoc: { value: null },
        numPages: ref(3),
        sizes
      }
    }
  }
})

describe('DocumentViewerPdf.vue', () => {
  const document = {
    index: 'foo',
    id: 'doc-id',
    routing: 'root-id',
    fullUrl: 'http://localhost/doc.pdf',
    source: { metadata: {} },
    tags: []
  }

  function mountViewer(stubs = {}, props = {}) {
    const { plugins } = CoreSetup.init().useAll().useRouter()
    return shallowMount(DocumentViewerPdf, {
      props: { document, ...props },
      global: { plugins, renderStubDefaultSlot: true, stubs: { DocumentToolbox: false, ...stubs } }
    })
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    pdf.value = null
    sizes.value = []
    error.value = null
    isPdfLoading.value = false
    usePDFSrc = null
    findHighlights.mockResolvedValue([])
  })

  afterEach(() => {
    vi.useRealTimers()
    useDocumentStore().reset()
  })

  // The local search debounces the term before it searches it.
  async function search(wrapper, value) {
    wrapper.findComponent(DocumentToolbox).vm.$emit('update:modelValue', value)
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()
  }

  it('renders its header with the shared toolbox', () => {
    const wrapper = mountViewer()
    expect(wrapper.findComponent(DocumentToolbox).exists()).toBe(true)
  })

  it('gives the toolbox the number of PDF pages', () => {
    const wrapper = mountViewer()
    expect(wrapper.findComponent(DocumentToolbox).props('totalPages')).toBe(3)
  })

  it('registers no hook position', () => {
    const wrapper = mountViewer()
    expect(wrapper.findComponent(DocumentToolbox).props('hookPrefix')).toBe(null)
  })

  it('hides the occurrence count of the global search terms', () => {
    const wrapper = mountViewer()
    expect(wrapper.findComponent(DocumentToolbox).props('noCount')).toBe(true)
  })

  it('puts the PDF dropdown in the toolbox dropdown slot', () => {
    const wrapper = mountViewer()
    expect(wrapper.findComponent({ name: 'DocumentViewerPdfDropdown' }).exists()).toBe(true)
  })

  it('searches the shared term once the document is shown', async () => {
    const { plugins } = CoreSetup.init().useAll().useRouter()
    useDocumentStore().localSearchTerm = 'invoice'
    findHighlights.mockResolvedValue([{ page: 1 }])
    const global = { plugins, renderStubDefaultSlot: true, stubs: { DocumentToolbox: false } }
    const wrapper = shallowMount(DocumentViewerPdf, { props: { document }, global })
    pdf.value = {}
    await flushPromises()
    expect(findHighlights).toHaveBeenCalledWith('invoice')
    expect(wrapper.findComponent(DocumentToolbox).props('occurrences')).toBe(1)
  })

  it('searches the term again when another PDF is loaded', async () => {
    const wrapper = mountViewer()
    findHighlights.mockResolvedValue([{ page: 1 }, { page: 2 }])
    await search(wrapper, 'invoice')
    expect(wrapper.findComponent(DocumentToolbox).props('occurrences')).toBe(2)
    findHighlights.mockResolvedValue([{ page: 3 }])
    pdf.value = {}
    await flushPromises()
    expect(wrapper.findComponent(DocumentToolbox).props('occurrences')).toBe(1)
  })

  it('asks the page holding a single highlight to apply it again', async () => {
    const applyHighlight = vi.fn()
    const DocumentViewerPdfPage = defineComponent({
      props: { page: { type: Number, default: 0 } },
      setup(props, { expose }) {
        expose({ applyHighlight: () => applyHighlight(props.page) })
        return () => h('div')
      }
    })
    sizes.value = [{ page: 1 }, { page: 2 }]
    const wrapper = mountViewer({ DocumentViewerPdfPage })
    findHighlights.mockResolvedValue([{ page: 2 }])
    pdf.value = {}
    await search(wrapper, 'invoice')
    await wrapper.findComponent(DocumentToolbox).vm.$emit('reactivate')
    expect(applyHighlight).toHaveBeenCalledExactlyOnceWith(2)
  })

  it('offsets the pages by the height the toolbox reports', async () => {
    const wrapper = mountViewer()
    expect(wrapper.vm.toolboxHeight).toBe(0)
  })

  it('loads the document URL when no src is given', () => {
    mountViewer()
    expect(usePDFSrc.value).toBe('http://localhost/doc.pdf')
  })

  it('loads the given src', () => {
    mountViewer({}, { src: 'http://preview/api/v1/pdf/foo/doc-id?routing=root-id' })
    expect(usePDFSrc.value).toBe('http://preview/api/v1/pdf/foo/doc-id?routing=root-id')
  })

  it('sends no session header for the document URL', () => {
    mountViewer()
    expect(usePDFOptions.httpHeaders.value).toBeNull()
  })

  it('sends the session header with the given src', () => {
    mountViewer({}, { src: 'http://preview/api/v1/pdf/foo/doc-id?routing=root-id' })
    expect(Object.keys(usePDFOptions.httpHeaders.value)[0]).toMatch(/^X-/)
  })

  it('emits error when the PDF fails to load', async () => {
    const wrapper = mountViewer()
    error.value = new Error('415')
    await flushPromises()
    expect(wrapper.emitted('error')[0][0].message).toBe('415')
  })

  describe('in embedded mode', () => {
    afterEach(() => {
      useDocumentViewStore().embeddedPdf = false
    })

    it('renders the embedded viewer for the document URL', () => {
      const { plugins } = CoreSetup.init().useAll().useRouter()
      useDocumentViewStore().embeddedPdf = true
      const wrapper = shallowMount(DocumentViewerPdf, { props: { document }, global: { plugins } })
      expect(wrapper.findComponent(DocumentViewerPdfEmbedded).exists()).toBe(true)
    })

    it('loads the given src with PDF.js instead of embedding it', () => {
      const { plugins } = CoreSetup.init().useAll().useRouter()
      useDocumentViewStore().embeddedPdf = true
      const props = { document, src: 'http://preview/api/v1/pdf/foo/doc-id?routing=root-id' }
      const wrapper = shallowMount(DocumentViewerPdf, { props, global: { plugins } })
      expect(wrapper.findComponent(DocumentViewerPdfEmbedded).exists()).toBe(false)
      expect(usePDFSrc.value).toBe('http://preview/api/v1/pdf/foo/doc-id?routing=root-id')
    })
  })

  describe('with a page in the URL', () => {
    const routes = [{ path: '/ds/:index/:id/:routing?', name: 'document-standalone', component: { render: () => null } }]
    const threePages = [1, 2, 3].map(page => ({ page, width: 10, height: 10, ratio: 1 }))
    let core

    async function mountAt(location, { embeddedPdf = false, noRoute = false } = {}) {
      core = CoreSetup.init().useAll().useRouter(routes)
      useDocumentViewStore().embeddedPdf = embeddedPdf
      await core.router.push(location)
      const wrapper = shallowMount(DocumentViewerPdf, {
        props: { document },
        global: {
          plugins: core.plugins,
          provide: { [DOCUMENT_VIEW_NO_ROUTE_KEY]: noRoute },
          renderStubDefaultSlot: true,
          stubs: { DocumentToolbox: false }
        }
      })
      await flushPromises()
      return wrapper
    }

    async function drawPages() {
      pdf.value = {}
      sizes.value = threePages
      await flushPromises()
    }

    beforeEach(() => {
      Element.prototype.scrollIntoView = vi.fn()
    })

    afterEach(() => {
      useDocumentViewStore().embeddedPdf = false
    })

    it('jumps to the page of the URL once its pages are drawn', async () => {
      const wrapper = await mountAt('/ds/foo/doc-id/root-id?page=2')
      await drawPages()
      expect(wrapper.findComponent(DocumentToolbox).props('page')).toBe(2)
    })

    it('waits for the PDF to finish loading', async () => {
      isPdfLoading.value = true
      const wrapper = await mountAt('/ds/foo/doc-id/root-id?page=2')
      await drawPages()
      expect(wrapper.findComponent(DocumentToolbox).props('page')).toBe(1)
      isPdfLoading.value = false
      await flushPromises()
      expect(wrapper.findComponent(DocumentToolbox).props('page')).toBe(2)
    })

    it('writes the page picked in the toolbox to the URL', async () => {
      const wrapper = await mountAt('/ds/foo/doc-id/root-id')
      await drawPages()
      wrapper.findComponent(DocumentToolbox).vm.$emit('update:page', 3)
      await flushPromises()
      await vi.advanceTimersByTimeAsync(300)
      expect(core.router.currentRoute.value.query).toEqual({ tab: 'viewer', page: '3' })
    })

    describe('and the browser viewer saved', () => {
      const mountEmbeddedAt = location => mountAt(location, { embeddedPdf: true })

      it('shows our viewer so the link lands on its page', async () => {
        const wrapper = await mountEmbeddedAt('/ds/foo/doc-id/root-id?page=2')
        expect(wrapper.findComponent(DocumentViewerPdfEmbedded).exists()).toBe(false)
        expect(usePDFSrc.value).toBe('http://localhost/doc.pdf')
      })

      it('keeps the browser viewer for a link to page 1', async () => {
        const wrapper = await mountEmbeddedAt('/ds/foo/doc-id/root-id?page=1')
        expect(wrapper.findComponent(DocumentViewerPdfEmbedded).exists()).toBe(true)
      })

      it('keeps our viewer once the reader scrolls back to page 1', async () => {
        const wrapper = await mountEmbeddedAt('/ds/foo/doc-id/root-id?page=2')
        await drawPages()
        wrapper.findComponent(DocumentToolbox).vm.$emit('update:page', 1)
        await flushPromises()
        await vi.advanceTimersByTimeAsync(300)
        expect(core.router.currentRoute.value.query).toEqual({})
        expect(wrapper.findComponent(DocumentViewerPdfEmbedded).exists()).toBe(false)
      })

      it('goes to the browser viewer when the reader picks it, without writing the setting', async () => {
        const wrapper = await mountEmbeddedAt('/ds/foo/doc-id/root-id?page=2')
        expect(wrapper.findComponent(DocumentViewerPdfDropdown).props('embed')).toBe(false)
        wrapper.findComponent(DocumentViewerPdfDropdown).vm.$emit('update:embed', true)
        await flushPromises()
        expect(wrapper.findComponent(DocumentViewerPdfEmbedded).exists()).toBe(true)
        expect(useDocumentViewStore().embeddedPdf).toBe(true)
      })

      it('opens the browser viewer at the page shown', async () => {
        const wrapper = await mountEmbeddedAt('/ds/foo/doc-id/root-id?page=2')
        await drawPages()
        wrapper.findComponent(DocumentViewerPdfDropdown).vm.$emit('update:embed', true)
        await flushPromises()
        expect(wrapper.findComponent(DocumentViewerPdfEmbedded).props('page')).toBe(2)
      })

      it('drops the page from the URL in the browser viewer', async () => {
        const wrapper = await mountEmbeddedAt('/ds/foo/doc-id/root-id?page=2')
        await drawPages()
        wrapper.findComponent(DocumentViewerPdfDropdown).vm.$emit('update:embed', true)
        await flushPromises()
        await vi.advanceTimersByTimeAsync(300)
        expect(core.router.currentRoute.value.query.page).toBeUndefined()
      })

      it('writes the page back to the URL when the reader leaves the browser viewer', async () => {
        const wrapper = await mountEmbeddedAt('/ds/foo/doc-id/root-id?page=2')
        await drawPages()
        wrapper.findComponent(DocumentViewerPdfDropdown).vm.$emit('update:embed', true)
        await flushPromises()
        await vi.advanceTimersByTimeAsync(300)
        wrapper.findComponent(DocumentViewerPdfEmbedded).vm.$emit('update:modelValue', false)
        await flushPromises()
        await vi.advanceTimersByTimeAsync(300)
        expect(core.router.currentRoute.value.query.page).toBe('2')
      })

      it('shows our viewer for a link to a page of the document already open', async () => {
        const wrapper = await mountEmbeddedAt('/ds/foo/doc-id/root-id')
        await core.router.push('/ds/foo/doc-id/root-id?page=3')
        await drawPages()
        expect(wrapper.findComponent(DocumentViewerPdfEmbedded).exists()).toBe(false)
        expect(wrapper.findComponent(DocumentToolbox).props('page')).toBe(3)
      })

      it('ends the override on another document', async () => {
        const wrapper = await mountEmbeddedAt('/ds/foo/doc-id/root-id?page=2')
        await wrapper.setProps({ document: { ...document, id: 'other-id' } })
        expect(wrapper.findComponent(DocumentViewerPdfEmbedded).exists()).toBe(true)
      })

      it('shows our viewer for the next document once the route shows it on a page', async () => {
        const wrapper = await mountEmbeddedAt('/ds/foo/doc-id/root-id')
        await wrapper.setProps({ document: { ...document, id: 'other-id' } })
        await core.router.push('/ds/foo/other-id/root-id?page=2')
        await flushPromises()
        expect(wrapper.findComponent(DocumentViewerPdfEmbedded).exists()).toBe(false)
      })

      it('keeps the browser viewer in a viewer that does not own the route', async () => {
        const wrapper = await mountAt('/ds/foo/doc-id/root-id?page=2', { embeddedPdf: true, noRoute: true })
        expect(wrapper.findComponent(DocumentViewerPdfEmbedded).exists()).toBe(true)
      })
    })
  })
})
