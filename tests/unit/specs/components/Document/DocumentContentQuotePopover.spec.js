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

  let plugins, container, toolbox, body, otherBody, wrapper

  function buildContainer() {
    const root = window.document.createElement('div')
    root.classList.add('document-content')
    const box = window.document.createElement('div')
    box.classList.add('document-content__toolbox')
    box.textContent = 'Toolbox'
    const content = window.document.createElement('div')
    content.classList.add('document-content__body')
    content.append(window.document.createTextNode('  Hello\n  world '), window.document.createTextNode('  \n '))
    root.append(box, content)
    window.document.body.append(root)
    return { root, box, content }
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

  async function dispatch(type) {
    window.document.dispatchEvent(new Event(type))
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

  beforeEach(() => {
    Range.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 })
    const core = CoreSetup.init().useAll().useRouterWithoutGuards()
    core.mergeI18MurmurMessages('en')
    plugins = core.plugins
    const built = buildContainer()
    container = built.root
    toolbox = built.box
    body = built.content
    otherBody = buildOtherBody()
  })

  afterEach(() => {
    wrapper?.unmount()
    window.getSelection().removeAllRanges()
    window.document.body.innerHTML = ''
    delete Range.prototype.getBoundingClientRect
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
})
