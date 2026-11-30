import { mount } from '@vue/test-utils'
import VueScrollTo from 'vue-scrollto'

import CoreSetup from '~tests/unit/CoreSetup'
import ItemEntriesList from '@/components/Item/ItemEntriesList'

vi.mock('vue-scrollto', () => ({ default: { scrollTo: vi.fn() } }))

const ENTRIES_SLOT = `
  <template #entries>
    <div v-for="entry in params.entries" :key="entry.id" class="test-entry" :data-id="entry.id" />
  </template>
`

describe('ItemEntriesList.vue', () => {
  const { plugins } = CoreSetup.init().useAll()
  const entries = [{ id: 'a' }, { id: 'b' }]

  // Mounts through a parent template so the entries slot can loop over the entries itself,
  // the way DocumentEntriesList does.
  const mountList = ({ props = {}, slots = '' } = {}) => {
    const params = { entries, ...props }
    const Parent = {
      components: { ItemEntriesList },
      setup: () => ({ params }),
      template: `<item-entries-list ref="list" v-bind="params">${ENTRIES_SLOT}${slots}</item-entries-list>`
    }
    return mount(Parent, { global: { plugins } }).findComponent(ItemEntriesList)
  }

  beforeEach(() => {
    VueScrollTo.scrollTo.mockClear()
    window.matchMedia = vi.fn(() => ({ matches: false }))
  })

  it('renders the entries slot', () => {
    const items = mountList().findAll('.item-entries-list__start__list .test-entry')
    expect(items.map(item => item.attributes('data-id'))).toEqual(['a', 'b'])
  })

  it('renders the placeholder slot while loading, even with entries', () => {
    const slots = '<template #placeholder><div class="test-placeholder" /></template><template #empty><div class="test-empty" /></template>'
    const wrapper = mountList({ props: { loading: true }, slots })
    expect(wrapper.find('.test-placeholder').exists()).toBe(true)
    expect(wrapper.find('.test-entry').exists()).toBe(false)
    expect(wrapper.find('.test-empty').exists()).toBe(false)
  })

  it('renders the empty slot without entries', () => {
    const wrapper = mountList({ props: { entries: [] }, slots: '<template #empty><div class="test-empty" /></template>' })
    expect(wrapper.find('.test-empty').exists()).toBe(true)
  })

  it('renders the before slot first in the list', () => {
    const wrapper = mountList({ slots: '<template #before><div class="test-before" /></template>' })
    const list = wrapper.find('.item-entries-list__start__list').element
    expect(list.firstElementChild.classList).toContain('test-before')
  })

  it('replace slot wins over header and list', () => {
    const slots = '<template #replace><div class="test-replace" /></template><template #header><div class="test-header" /></template>'
    const wrapper = mountList({ slots })
    expect(wrapper.find('.test-replace').exists()).toBe(true)
    expect(wrapper.find('.item-entries-list__start__header').exists()).toBe(false)
    expect(wrapper.find('.item-entries-list__start__list').exists()).toBe(false)
  })

  it('renders the header and default slots', () => {
    const wrapper = mountList({ slots: '<template #header><div class="test-header" /></template><div class="test-end" />' })
    expect(wrapper.find('.item-entries-list__start__header .test-header').exists()).toBe(true)
    expect(wrapper.find('.item-entries-list__end .test-end').exists()).toBe(true)
  })

  it('adds the display-start modifier', () => {
    expect(mountList().find('.item-entries-list__start--display-start').exists()).toBe(false)
    expect(mountList({ props: { display: 'start' } }).find('.item-entries-list__start--display-start').exists()).toBe(true)
  })

  it('scrollIntoView scrolls the match inside the list', () => {
    const wrapper = mountList()
    wrapper.vm.scrollIntoView('[data-id="b"]')
    const [target, duration, { container, offset }] = VueScrollTo.scrollTo.mock.calls[0]
    expect(target.dataset.id).toBe('b')
    expect(container.classList).toContain('item-entries-list__start__list')
    expect(duration).toBe(500)
    expect(offset).toBe(-200)
  })

  it('scrollIntoView does not animate under reduced motion', () => {
    window.matchMedia = vi.fn(() => ({ matches: true }))
    mountList().vm.scrollIntoView('[data-id="b"]')
    expect(VueScrollTo.scrollTo.mock.calls[0][1]).toBe(0)
  })

  it('scrollIntoView ignores a missing match', () => {
    const wrapper = mountList()
    expect(() => wrapper.vm.scrollIntoView('[data-id="zzz"]')).not.toThrow()
    expect(VueScrollTo.scrollTo).not.toHaveBeenCalled()
  })
})
