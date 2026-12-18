import { flushPromises, mount } from '@vue/test-utils'
import { HapticCopy } from '@icij/murmur'

import CoreSetup from '~tests/unit/CoreSetup'
import DocumentContentQuotePopover from '@/components/Document/DocumentContentQuotePopover'
import { useLockedFiltersStore } from '@/store/modules'
import { quoteHtml, quotePlain } from '@/utils/quote'

describe('DocumentContentQuotePopover.vue', () => {
  const document = {
    index: 'banana',
    id: 'doc-1',
    routing: 'root-1',
    routerParams: { index: 'banana', id: 'doc-1', routing: 'root-1' }
  }

  let plugins, container, toolbox, body, attachments, otherBody, wrapper

  function buildContainer() {
    const root = window.document.createElement('div')
    root.classList.add('document-content')
    const box = window.document.createElement('div')
    box.classList.add('document-content__toolbox')
    box.textContent = 'Toolbox'
    const content = window.document.createElement('div')
    content.classList.add('document-content__body')
    content.tabIndex = -1
    content.append(window.document.createTextNode('  Hello\n  world '), window.document.createTextNode('  \n '))
    const after = window.document.createElement('div')
    after.classList.add('document-attachments')
    after.textContent = 'Attachments'
    root.append(box, content, after)
    window.document.body.append(root)
    return { root, box, content, after }
  }

  function buildOtherBody() {
    const root = window.document.createElement('div')
    root.classList.add('document-content')
    const content = window.document.createElement('div')
    content.classList.add('document-content__body')
    content.textContent = 'Another email'
    root.append(content)
    window.document.body.append(root)
    return content
  }

  function select(startNode, startOffset, endNode, endOffset) {
    const range = window.document.createRange()
    range.setStart(startNode, startOffset)
    range.setEnd(endNode, endOffset)
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
  }

  function selectNode(node) {
    select(node, 0, node, node.textContent.length)
  }

  async function dispatch(type, init = {}) {
    const event = new KeyboardEvent(type, { bubbles: true, ...init })
    window.document.dispatchEvent(event)
    await flushPromises()
  }

  function mountPopover() {
    wrapper = mount(DocumentContentQuotePopover, {
      props: { document, container },
      global: { plugins },
      attachTo: window.document.body
    })
  }

  function findPopover() {
    return wrapper.find('.document-content-quote-popover')
  }

  function searchQuery() {
    const href = wrapper.find('a[target="_blank"]').attributes('href')
    const search = href.split('?')[1]
    return new URLSearchParams(search)
  }

  function mockSelectionRect({ top, left }) {
    const width = 50
    const height = 20
    const rect = { x: left, y: top, top, left, right: left + width, bottom: top + height, width, height }
    Range.prototype.getBoundingClientRect = () => rect
  }

  // jsdom has a 0x0 viewport, where floating-ui sees every selection as scrolled out of view.
  function mockViewport() {
    vi.spyOn(window.document.documentElement, 'clientWidth', 'get').mockReturnValue(1024)
    vi.spyOn(window.document.documentElement, 'clientHeight', 'get').mockReturnValue(768)
  }

  async function dispatchPointerdown(pointerType) {
    const event = new PointerEvent('pointerdown', { bubbles: true, pointerType })
    window.document.dispatchEvent(event)
    await flushPromises()
  }

  beforeEach(() => {
    mockSelectionRect({ top: 100, left: 100 })
    mockViewport()
    const core = CoreSetup.init().useAll().useRouterWithoutGuards()
    core.mergeI18MurmurMessages('en')
    plugins = core.plugins
    const built = buildContainer()
    container = built.root
    toolbox = built.box
    body = built.content
    attachments = built.after
    otherBody = buildOtherBody()
  })

  afterEach(() => {
    wrapper?.unmount()
    window.getSelection().removeAllRanges()
    window.document.body.innerHTML = ''
    delete Range.prototype.getBoundingClientRect
    vi.restoreAllMocks()
  })

  it('shows the bar when a selection ends inside the body', async () => {
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    expect(findPopover().exists()).toBe(true)
  })

  it('links the search to the document project with an exact phrase', async () => {
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    const link = wrapper.find('a[target="_blank"]')
    expect(link.attributes('rel')).toBe('noopener')
    const query = searchQuery()
    expect(query.get('q')).toBe('"Hello world"')
    expect(query.get('indices')).toBe('banana')
  })

  it('adds the locked filters to the search link', async () => {
    const lockedFiltersStore = useLockedFiltersStore()
    lockedFiltersStore.lock({ name: 'contentType', value: 'application/pdf', label: 'PDF' })
    lockedFiltersStore.lock({ name: '-language', value: 'FRENCH', label: 'French' })
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    const query = searchQuery()
    expect(query.get('f[contentType]')).toBe('application/pdf')
    expect(query.get('f[-language]')).toBe('FRENCH')
  })

  it('lets the canonical lock decide the mode of a paired filter in the search link', async () => {
    const lockedFiltersStore = useLockedFiltersStore()
    lockedFiltersStore.lock({ name: 'contentType', value: 'application/pdf', label: 'PDF' })
    lockedFiltersStore.lock({ name: '-contentTypeCategory', value: 'IMAGE', label: 'Image' })
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    const query = searchQuery()
    expect(query.get('f[contentType]')).toBe('application/pdf')
    expect(query.has('f[-contentType]')).toBe(false)
    expect(query.has('f[-contentTypeCategory]')).toBe(false)
  })

  it('copies the quote with an absolute permalink', async () => {
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    const copy = wrapper.findComponent(HapticCopy)
    const prefix = '"Hello world" '
    const url = copy.props('plain').slice(prefix.length)
    expect(url.startsWith('http')).toBe(true)
    expect(url).toContain('/ds/banana/doc-1/root-1')
    expect(copy.props('plain')).toBe(quotePlain('Hello world', url))
    expect(copy.props('text')).toBe(quoteHtml('Hello world', url))
    expect(copy.props('html')).toBe(true)
  })

  it('shows one copy tooltip that turns into "Copied!" after the copy', async () => {
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    const copy = wrapper.findComponent(HapticCopy)
    expect(copy.props('noTooltip')).toBe(true)
    await copy.trigger('mouseenter')
    await flushPromises()
    const tooltips = () => [...window.document.querySelectorAll('.tooltip')].map(node => node.textContent)
    expect(tooltips()).toEqual(['Search in new tab', 'Copy quote'])
    copy.vm.$emit('success')
    await flushPromises()
    expect(tooltips()).toEqual(['Search in new tab', 'Copied!'])
    copy.vm.$emit('hideClipboardTooltip')
    await flushPromises()
    expect(tooltips()).toEqual(['Search in new tab', 'Copy quote'])
  })

  it('turns the copy tooltip into the failure message when the copy fails', async () => {
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    const copy = wrapper.findComponent(HapticCopy)
    await copy.trigger('mouseenter')
    await flushPromises()
    copy.vm.$emit('error', new Error('denied'))
    await flushPromises()
    const tooltips = [...window.document.querySelectorAll('.tooltip')].map(node => node.textContent)
    expect(tooltips).toEqual(['Search in new tab', 'Unable to copy the text'])
  })

  it('shows the bar when a triple-click selection ends at the start of the next block', async () => {
    mountPopover()
    select(body.firstChild, 0, attachments, 0)
    await dispatch('pointerup')
    expect(findPopover().exists()).toBe(true)
  })

  it('ignores a selection that ends outside the body', async () => {
    mountPopover()
    select(body.firstChild, 0, attachments.firstChild, 6)
    await dispatch('pointerup')
    expect(findPopover().exists()).toBe(false)
  })

  it('hides on Escape and keeps the selection', async () => {
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    await dispatch('keydown', { key: 'Escape' })
    expect(findPopover().exists()).toBe(false)
    expect(window.getSelection().isCollapsed).toBe(false)
  })

  it('keeps the Escape that hides the bar away from the window shortcuts', async () => {
    const windowKeydown = vi.fn()
    window.addEventListener('keydown', windowKeydown)
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    await dispatch('keydown', { key: 'Escape' })
    window.removeEventListener('keydown', windowKeydown)
    expect(windowKeydown).not.toHaveBeenCalled()
  })

  it('stays hidden after Escape until the selection changes', async () => {
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    await dispatch('keydown', { key: 'Escape' })
    await dispatch('keyup', { key: 'Escape' })
    await dispatch('keyup', { key: 'Control' })
    expect(findPopover().exists()).toBe(false)
  })

  it('shows again after Escape once a new selection is made', async () => {
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    await dispatch('keydown', { key: 'Escape' })
    select(body.firstChild, 2, body.firstChild, 7)
    await dispatch('selectionchange')
    await dispatch('pointerup')
    expect(findPopover().exists()).toBe(true)
  })

  it('ignores a selection that starts outside the body', async () => {
    mountPopover()
    select(toolbox.firstChild, 0, body.firstChild, 8)
    await dispatch('pointerup')
    expect(findPopover().exists()).toBe(false)
  })

  it('ignores a selection in another DocumentContent', async () => {
    mountPopover()
    selectNode(otherBody.firstChild)
    await dispatch('pointerup')
    expect(findPopover().exists()).toBe(false)
  })

  it('ignores a whitespace-only selection', async () => {
    mountPopover()
    selectNode(body.lastChild)
    await dispatch('pointerup')
    expect(findPopover().exists()).toBe(false)
  })

  it('hides when the selection collapses', async () => {
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    window.getSelection().removeAllRanges()
    await dispatch('selectionchange')
    expect(findPopover().exists()).toBe(false)
  })

  it('does not show on selectionchange alone', async () => {
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('selectionchange')
    expect(findPopover().exists()).toBe(false)
  })

  it('shows the bar once a touch selection settles', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    mountPopover()
    const touch = new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })
    window.document.dispatchEvent(touch)
    selectNode(body.firstChild)
    await dispatch('selectionchange')
    await vi.runAllTimersAsync()
    vi.useRealTimers()
    await flushPromises()
    expect(findPopover().exists()).toBe(true)
  })

  it('updates the search link when a filter is locked while the bar is open', async () => {
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    const lockedFiltersStore = useLockedFiltersStore()
    lockedFiltersStore.lock({ name: 'contentType', value: 'application/pdf', label: 'PDF' })
    await flushPromises()
    const query = searchQuery()
    expect(query.get('f[contentType]')).toBe('application/pdf')
  })

  it('moves the focus back to the body when Escape hides the focused bar', async () => {
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    wrapper.find('a[target="_blank"]').element.focus()
    await dispatch('keydown', { key: 'Escape' })
    expect(window.document.activeElement).toBe(body)
  })

  it('shows the bar once a pen selection settles', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    mountPopover()
    await dispatchPointerdown('pen')
    selectNode(body.firstChild)
    await dispatch('selectionchange')
    await vi.advanceTimersByTimeAsync(300)
    vi.useRealTimers()
    await flushPromises()
    expect(findPopover().exists()).toBe(true)
  })

  it('lets Escape through while the selection is scrolled out of view', async () => {
    mockSelectionRect({ top: -500, left: 100 })
    const windowKeydown = vi.fn()
    window.addEventListener('keydown', windowKeydown)
    mountPopover()
    selectNode(body.firstChild)
    await dispatch('pointerup')
    await dispatch('keydown', { key: 'Escape' })
    window.removeEventListener('keydown', windowKeydown)
    expect(windowKeydown).toHaveBeenCalled()
  })
})
