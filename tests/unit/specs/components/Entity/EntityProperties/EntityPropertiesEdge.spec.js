import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityPropertiesEdge from '@/components/Entity/EntityProperties/EntityPropertiesEdge'
import EntityPropertiesEntry from '@/components/Entity/EntityProperties/EntityPropertiesEntry'

describe('EntityPropertiesEdge.vue', () => {
  const routes = [{ path: '/', name: 'home' }, { path: '/:project/:id', name: 'entity.view' }]
  const to = { name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_co-1' } }

  const mountEdge = (props = {}) => {
    const { plugins } = CoreSetup.init().useAll().useRouter(routes)
    const details = [
      { label: 'Role', values: [{ text: 'Director' }] },
      { label: 'Start date', values: [{ text: '2019-03' }] }
    ]
    return mount(EntityPropertiesEdge, { global: { plugins }, props: { label: 'Employers', far: { text: 'Acme Holdings', to }, details, ...props } })
  }

  it('indents a row per detail under the far end', () => {
    const entries = mountEdge().findAllComponents(EntityPropertiesEntry)
    expect(entries.map(entry => entry.props('label'))).toEqual(['Employers', 'Role', 'Start date'])
    expect(entries[1].classes()).toContain('entity-properties-edge__detail')
    expect(entries[0].findComponent({ name: 'RouterLink' }).text()).toBe('Acme Holdings')
  })

  it('shows an unresolved far end as text', () => {
    const wrapper = mountEdge({ far: { text: 'co-404' }, details: [] })
    expect(wrapper.findComponent({ name: 'RouterLink' }).exists()).toBe(false)
    expect(wrapper.find('.entity-properties-entry__values').text()).toBe('co-404')
  })
})
