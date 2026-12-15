import { mount } from '@vue/test-utils'

import ItemCard from '@/components/Card/ItemCard'

describe('ItemCard.vue', () => {
  it('adds the active modifier', () => {
    expect(mount(ItemCard, { props: { active: true } }).classes()).toContain('item-card--active')
  })

  it('marks the card selected only in select mode', () => {
    expect(mount(ItemCard, { props: { selected: true } }).classes()).not.toContain('item-card--selected')
    const classes = mount(ItemCard, { props: { selected: true, selectMode: true } }).classes()
    expect(classes).toContain('item-card--selected')
    expect(classes).toContain('item-card--select-mode')
  })

  it('adds the modifiers of the given block next to its own', async () => {
    const wrapper = mount(ItemCard, { props: { block: 'document-card', active: true, selectMode: true, selected: true } })
    await wrapper.trigger('mouseenter')
    const expected = ['item-card--active', 'document-card--active', 'document-card--select-mode', 'document-card--selected', 'document-card--hover']
    expect(wrapper.classes()).toEqual(expect.arrayContaining(expected))
  })

  it('marks the given block selected only in select mode', () => {
    const wrapper = mount(ItemCard, { props: { block: 'document-card', selected: true } })
    expect(wrapper.classes()).not.toContain('document-card--selected')
  })

  it('renders the start and actions columns only when their slot is given', () => {
    const bare = mount(ItemCard)
    expect(bare.find('.item-card__start').exists()).toBe(false)
    expect(bare.find('.item-card__actions').exists()).toBe(false)
    expect(bare.find('.item-card__body').exists()).toBe(true)

    const full = mount(ItemCard, { slots: { start: 'start content', actions: 'actions content' } })
    expect(full.find('.item-card__start').text()).toBe('start content')
    expect(full.find('.item-card__actions').text()).toBe('actions content')
  })

  it('exposes hover to the slots', async () => {
    const wrapper = mount(ItemCard, { slots: { default: ({ hover }) => String(hover) } })
    expect(wrapper.find('.item-card__body').text()).toBe('false')
    await wrapper.trigger('mouseenter')
    expect(wrapper.find('.item-card__body').text()).toBe('true')
    expect(wrapper.classes()).toContain('item-card--hover')
    await wrapper.trigger('mouseleave')
    expect(wrapper.find('.item-card__body').text()).toBe('false')
  })

  it('renders before and after as direct children of the root', () => {
    const wrapper = mount(ItemCard, { slots: { before: '<i class="b" />', after: '<i class="a" />' } })
    expect(wrapper.element.firstElementChild.matches('.b')).toBe(true)
    expect(wrapper.element.lastElementChild.matches('.a')).toBe(true)
  })

  it('lets attributes fall through to the root', () => {
    const wrapper = mount(ItemCard, { attrs: { 'class': 'document-card', 'data-entry-id': 'x' } })
    expect(wrapper.classes()).toContain('document-card')
    expect(wrapper.attributes('data-entry-id')).toBe('x')
  })
})
