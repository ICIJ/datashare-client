import { useTemplateRef } from 'vue'
import { mount } from '@vue/test-utils'

import { useRovingRows } from '@/composables/useRovingRows'

describe('useRovingRows', () => {
  const Host = {
    props: { keys: { type: Array, default: () => ['a', 'b', 'c'] } },
    setup(props) {
      const root = useTemplateRef('root')
      return useRovingRows(root, ':scope > .row', () => props.keys)
    },
    template: `
      <div ref="root" @keydown="onRowKeydown">
        <input class="outside" />
        <div v-for="key in keys" :key="key" class="row" :data-key="key" :tabindex="tabindex(key)" @focus="focusedKey = key">
          <a href="#" class="link">{{ key }}</a>
        </div>
      </div>`
  }

  let wrapper
  const row = key => wrapper.find(`.row[data-key="${key}"]`)
  const focused = () => document.activeElement?.dataset?.key

  beforeEach(() => {
    wrapper = mount(Host, { attachTo: document.body })
  })

  afterEach(() => wrapper.unmount())

  it('makes the first row the only tab stop', () => {
    expect(['a', 'b', 'c'].map(key => row(key).attributes('tabindex'))).toEqual(['0', '-1', '-1'])
  })

  it('moves the tab stop to the row last focused', async () => {
    await row('b').trigger('focus')
    expect(['a', 'b', 'c'].map(key => row(key).attributes('tabindex'))).toEqual(['-1', '0', '-1'])
  })

  it('moves between rows with the arrows, staying on the first and last', async () => {
    row('a').element.focus()
    await row('a').trigger('keydown', { key: 'ArrowDown' })
    expect(focused()).toBe('b')
    await row('b').trigger('keydown', { key: 'ArrowUp' })
    await row('a').trigger('keydown', { key: 'ArrowUp' })
    expect(focused()).toBe('a')
  })

  it('goes to the first and last row with Home and End', async () => {
    row('b').element.focus()
    await row('b').trigger('keydown', { key: 'End' })
    expect(focused()).toBe('c')
    await row('c').trigger('keydown', { key: 'Home' })
    expect(focused()).toBe('a')
  })

  it('moves from a link inside a row', async () => {
    await row('a').find('.link').trigger('keydown', { key: 'ArrowDown' })
    expect(focused()).toBe('b')
  })

  it('leaves keys from outside the rows alone', async () => {
    const event = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
    wrapper.find('.outside').element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  })

  it('focuses a row by position, within bounds', () => {
    wrapper.vm.focusRow(9)
    expect(focused()).toBe('c')
  })
})
