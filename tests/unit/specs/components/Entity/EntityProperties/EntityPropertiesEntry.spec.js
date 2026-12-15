import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityPropertiesEntry from '@/components/Entity/EntityProperties/EntityPropertiesEntry'

describe('EntityPropertiesEntry.vue', () => {
  const routes = [{ path: '/', name: 'home' }, { path: '/:project/:id', name: 'entity.view' }]

  const mountEntry = (props = {}, slots = {}) => {
    const { plugins } = CoreSetup.init().useAll().useRouter(routes)
    return mount(EntityPropertiesEntry, { global: { plugins }, props: { label: 'Alias', values: [], ...props }, slots })
  }

  it('shows every value, comma separated', () => {
    const values = ['a', 'b', 'c', 'd'].map(text => ({ text }))
    expect(mountEntry({ values }).find('.entity-properties-entry__values').text()).toBe('a, b, c, d')
  })

  it('links a value with a route', () => {
    const to = { name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_addr-1' } }
    const wrapper = mountEntry({ values: [{ text: 'Greenville', to }, { text: 'addr-2' }] })
    const links = wrapper.findAllComponents({ name: 'RouterLink' })
    expect(links).toHaveLength(1)
    expect(links[0].text()).toBe('Greenville')
    expect(links[0].props('to')).toEqual(to)
  })

  it('shows a placeholder for a loading value', () => {
    const wrapper = mountEntry({ values: [{ text: 'a' }, { text: 'addr-1', loading: true }] })
    expect(wrapper.findAll('.entity-properties-entry__loading')).toHaveLength(1)
    expect(wrapper.find('.entity-properties-entry__values').text()).toBe('a,')
  })

  it('renders its slot under the row', () => {
    const wrapper = mountEntry({ values: [{ text: 'a' }] }, { default: '<p class="nested">detail</p>' })
    expect(wrapper.find('.nested').exists()).toBe(true)
  })
})
