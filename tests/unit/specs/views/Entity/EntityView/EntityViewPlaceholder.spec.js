import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityViewPlaceholder from '@/views/Entity/EntityView/EntityViewPlaceholder'
import { useEntityStore } from '@/store/modules/entity'

const hit = (id, project, name) => ({
  _id: id,
  _index: `${project}.entities`,
  _source: { entityId: id.replace('ftm_', ''), model: 'ftm', entityType: 'Person', properties: { ftm_name: [name] } }
})

describe('EntityViewPlaceholder.vue', () => {
  const mountPlaceholder = ({ hits = [], project = 'banana-papers', id = 'ftm_NK-1' } = {}) => {
    const core = CoreSetup.init().createPinia().useAll()
    useEntityStore().response = { hits: { hits, total: { value: hits.length } } }
    return mount(EntityViewPlaceholder, { global: { plugins: core.plugins }, props: { project, id } })
  }

  it('shows the entity caption and its project', () => {
    const wrapper = mountPlaceholder({ hits: [hit('ftm_NK-1', 'banana-papers', 'Jane Doe')] })
    expect(wrapper.text()).toContain('Jane Doe')
    expect(wrapper.text()).toContain('banana-papers')
    expect(wrapper.text()).toContain('The details of this entity come with the next version.')
  })

  it('matches the hit on project and id', () => {
    const hits = [hit('ftm_NK-1', 'banana-papers', 'Jane Doe'), hit('ftm_NK-1', 'flowera', 'John Roe')]
    const wrapper = mountPlaceholder({ hits, project: 'flowera' })
    expect(wrapper.text()).toContain('John Roe')
    expect(wrapper.text()).not.toContain('Jane Doe')
  })

  it('shows the id when the hit is not in the loaded page', () => {
    const wrapper = mountPlaceholder({ project: 'flowera', id: 'ftm_NK-9' })
    expect(wrapper.text()).toContain('ftm_NK-9')
    expect(wrapper.text()).toContain('flowera')
  })

  // Following a link on a card opens an entity that is usually not on the page.
  it('captions a linked entity that is not on the page', () => {
    const core = CoreSetup.init().createPinia().useAll()
    useEntityStore().linkedHits = [hit('ftm_addr-1', 'banana-papers', 'Springfield')]
    const wrapper = mount(EntityViewPlaceholder, { global: { plugins: core.plugins }, props: { project: 'banana-papers', id: 'ftm_addr-1' } })
    expect(wrapper.find('.entity-view-placeholder__caption').text()).toBe('Springfield')
  })
})
