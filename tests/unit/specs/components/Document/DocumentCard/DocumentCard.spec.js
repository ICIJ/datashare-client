import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import DocumentCard from '@/components/Document/DocumentCard/DocumentCard'
import DocumentCardCheckbox from '@/components/Document/DocumentCard/DocumentCardCheckbox'
import DocumentThumbnail from '@/components/Document/DocumentThumbnail/DocumentThumbnail'
import Hook from '@/components/Hook/Hook'

const document = { id: 'doc-1', index: 'banana-papers', routing: 'doc-1', title: 'report.pdf', path: '/vault/report.pdf' }

const mountCard = ({ props = {}, attrs = {} } = {}) => {
  const core = CoreSetup.init().useAll().useRouterWithoutGuards()
  return mount(DocumentCard, {
    global: {
      plugins: core.plugins,
      stubs: { DocumentThumbnail: true, DocumentActionsGroup: true, DocumentCardProperties: true, Hook: true }
    },
    props: { document, ...props },
    attrs
  })
}

describe('DocumentCard.vue', () => {
  it('keeps the document-card class and entry attributes on the root', () => {
    const wrapper = mountCard({ attrs: { 'data-entry-id': 'doc-1', 'data-entry-index': 'banana-papers' } })
    expect(wrapper.element.matches('.document-card[data-entry-id="doc-1"][data-entry-index="banana-papers"]')).toBe(true)
    expect(wrapper.classes()).toContain('item-card')
  })

  it('keeps the document-card modifiers for plugin stylesheets', () => {
    const wrapper = mountCard({ props: { active: true, selectMode: true, selected: true } })
    expect(wrapper.classes()).toEqual(expect.arrayContaining(['document-card--active', 'document-card--select-mode', 'document-card--selected']))
  })

  it('drops the selected modifier outside select mode', () => {
    const wrapper = mountCard({ props: { selected: true } })
    expect(wrapper.classes()).not.toContain('document-card--selected')
  })

  it('keeps the hover modifier', async () => {
    const wrapper = mountCard()
    await wrapper.trigger('mouseenter')
    expect(wrapper.classes()).toContain('document-card--hover')
  })

  it('activates the thumbnail on hover', async () => {
    const wrapper = mountCard({ props: { properties: ['title', 'thumbnail'] } })
    expect(wrapper.findComponent(DocumentThumbnail).props('active')).toBe(false)
    await wrapper.trigger('mouseenter')
    expect(wrapper.findComponent(DocumentThumbnail).props('active')).toBe(true)
  })

  it('renders no actions column with noActions', () => {
    expect(mountCard().find('.item-card__actions').exists()).toBe(true)
    expect(mountCard({ props: { noActions: true } }).find('.item-card__actions').exists()).toBe(false)
  })

  it('always renders the start column', () => {
    const wrapper = mountCard({ props: { properties: ['title', 'path'] } })
    expect(wrapper.find('.item-card__start').exists()).toBe(true)
    expect(wrapper.find('.item-card__start').element.children).toHaveLength(0)
    const selectable = mountCard({ props: { properties: ['title', 'path'], selectMode: true } })
    expect(selectable.find('.item-card__start').findComponent(DocumentCardCheckbox).exists()).toBe(true)
  })

  it('renders the card hooks as direct children of the root', () => {
    const wrapper = mountCard()
    const hooks = wrapper.findAllComponents(Hook)
    const before = hooks.find(hook => hook.props('name') === 'document-card:before')
    const after = hooks.find(hook => hook.props('name') === 'document-card:after')
    expect(wrapper.element.firstElementChild).toBe(before.element)
    expect(wrapper.element.lastElementChild).toBe(after.element)
  })
})
