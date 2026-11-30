import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import VueScrollTo from 'vue-scrollto'

import CoreSetup from '~tests/unit/CoreSetup'
import Document from '@/api/resources/Document'
import DocumentCardPlaceholder from '@/components/Document/DocumentCard/DocumentCardPlaceholder'
import DocumentEntriesList from '@/components/Document/DocumentEntries/DocumentEntriesList'
import { useDocumentStore, useHooksStore } from '@/store/modules'

vi.mock('vue-scrollto', () => ({ default: { scrollTo: vi.fn() } }))

function createDocument(id) {
  return new Document({ _id: id, _index: 'banana-papers', _routing: id, _source: {} })
}

function hookedComponent(className) {
  return defineComponent({ render: () => h('div', { class: className }) })
}

describe('DocumentEntriesList.vue', () => {
  const { plugins } = CoreSetup.init().useAll().useRouterWithoutGuards()
  const entries = [createDocument('doc-1'), createDocument('doc-2')]
  let documentCardUpdates

  const stubs = { DocumentThumbnail: true, DocumentActionsGroup: true, DocumentCardProperties: true }

  // Counts DocumentCard re-renders, to measure that v-memo skips them on unrelated updates
  const countDocumentCardUpdates = {
    beforeUpdate() {
      if (this.$.type.__name === 'DocumentCard') {
        documentCardUpdates++
      }
    }
  }

  const mountList = ({ props = {}, slots = {} } = {}) => {
    return mount(DocumentEntriesList, {
      global: { plugins, stubs, mixins: [countDocumentCardUpdates] },
      props: { entries, properties: ['title', 'path'], ...props },
      slots
    })
  }

  beforeEach(() => {
    documentCardUpdates = 0
    useHooksStore().reset()
    useDocumentStore().reset?.()
    VueScrollTo.scrollTo.mockClear()
    window.matchMedia = vi.fn(() => ({ matches: false }))
  })

  it('has the document-entries-list root class', () => {
    expect(mountList().classes()).toContain('document-entries-list')
  })

  it('renders one document card per entry with its entry attributes', () => {
    const cards = mountList().findAll('.document-card[data-entry-id][data-entry-index]')
    expect(cards).toHaveLength(2)
    expect(cards[0].attributes('data-entry-id')).toBe('doc-1')
    expect(cards[0].attributes('data-entry-index')).toBe('banana-papers')
  })

  it('renders the placeholder while loading', () => {
    const wrapper = mountList({ props: { loading: true } })
    expect(wrapper.findComponent(DocumentCardPlaceholder).exists()).toBe(true)
    expect(wrapper.find('.document-card').exists()).toBe(false)
  })

  it('renders the no matches text without entries', () => {
    expect(mountList({ props: { entries: [] } }).text()).toContain('No documents matched your search')
  })

  it('renders the before hook above the cards', () => {
    useHooksStore().register({ target: 'document-entries-list:before', definition: hookedComponent('hooked-before') })
    const wrapper = mountList()
    const before = wrapper.find('.hooked-before').element
    const firstCard = wrapper.find('.document-card').element
    expect(before.compareDocumentPosition(firstCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('replaces the header and the list with the replace hook', () => {
    useHooksStore().register({ target: 'document-entries-list:replace', definition: hookedComponent('hooked-replace') })
    const wrapper = mountList({ slots: { header: '<div class="test-header" />' } })
    expect(wrapper.find('.hooked-replace').exists()).toBe(true)
    expect(wrapper.find('.test-header').exists()).toBe(false)
    expect(wrapper.find('.document-card').exists()).toBe(false)
  })

  it('follows the replace hook when it is registered and removed after mount', async () => {
    const wrapper = mountList()
    useHooksStore().register({ target: 'document-entries-list:replace', definition: hookedComponent('hooked-replace') })
    await flushPromises()
    expect(wrapper.find('.hooked-replace').exists()).toBe(true)
    expect(wrapper.find('.document-card').exists()).toBe(false)
    useHooksStore().reset()
    await flushPromises()
    expect(wrapper.find('.hooked-replace').exists()).toBe(false)
    expect(wrapper.find('.document-card').exists()).toBe(true)
  })

  it('renders the header slot and the default slot', () => {
    const wrapper = mountList({ slots: { header: '<div class="test-header" />', default: '<div class="test-end" />' } })
    expect(wrapper.find('.test-header').exists()).toBe(true)
    expect(wrapper.find('.test-end').exists()).toBe(true)
  })

  it('marks the start column in start display', () => {
    expect(mountList().find('[class*="__start--display-start"]').exists()).toBe(false)
    expect(mountList({ props: { display: 'start' } }).find('[class*="__start--display-start"]').exists()).toBe(true)
  })

  it('does not re-render memoized cards when the same entries are reloaded', async () => {
    const wrapper = mountList()
    await wrapper.setProps({ entries: [createDocument('doc-1'), createDocument('doc-2')] })
    expect(documentCardUpdates).toBe(0)
    await wrapper.setProps({ properties: ['title'] })
    expect(documentCardUpdates).toBeGreaterThan(0)
  })

  it('scrolls the active document card into view', async () => {
    mountList()
    useDocumentStore().document = entries[1]
    await flushPromises()
    expect(VueScrollTo.scrollTo).toHaveBeenCalledOnce()
    const [target, duration, { container, offset }] = VueScrollTo.scrollTo.mock.calls[0]
    expect(target.matches('.document-card[data-entry-id="doc-2"]')).toBe(true)
    expect(container).toBe(target.parentElement)
    expect(duration).toBe(500)
    expect(offset).toBe(-200)
  })

  it('does not scroll when the document is not in the list', async () => {
    mountList()
    useDocumentStore().document = createDocument('doc-9')
    await flushPromises()
    expect(VueScrollTo.scrollTo).not.toHaveBeenCalled()
  })
})
