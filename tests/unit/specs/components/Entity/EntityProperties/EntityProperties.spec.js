import { flushPromises, mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityProperties from '@/components/Entity/EntityProperties/EntityProperties'
import EntityPropertiesEdge from '@/components/Entity/EntityProperties/EntityPropertiesEdge'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'
import IPhMapPin from '~icons/ph/map-pin'
import IPhBuildings from '~icons/ph/buildings'
import IPhTag from '~icons/ph/tag'

const mockToast = { error: vi.fn() }
vi.mock('@/composables/useToast', () => ({
  useToast: () => ({ toast: mockToast })
}))

const ONTOLOGY = {
  types: {
    Person: {
      name: 'Person',
      label: 'Person',
      caption: ['name'],
      properties: {
        name: { label: 'Name', range: null, stub: false },
        birthDate: { label: 'Birth date', range: null, stub: false },
        addressEntity: { label: 'Address', range: 'Address', stub: false },
        employers: { label: 'Employers', range: 'Employment', stub: true }
      }
    },
    Company: { name: 'Company', label: 'Company', ancestors: ['Company'], caption: ['name'], properties: { name: { label: 'Name', range: null, stub: false } } },
    Employment: {
      name: 'Employment',
      label: 'Employment',
      caption: ['role'],
      featured: ['employer', 'employee', 'role', 'startDate'],
      edge: { source: 'employee', target: 'employer' },
      properties: {
        employee: { label: 'Employee', range: 'Person', stub: false },
        employer: { label: 'Employer', range: 'Company', stub: false },
        role: { label: 'Role', range: null, stub: false },
        startDate: { label: 'Start date', range: null, stub: false }
      }
    },
    Address: { name: 'Address', label: 'Address', ancestors: ['Address'], caption: ['city'], properties: { city: { label: 'City', range: null, stub: false } } }
  }
}

const address = (entityId, city) => ({
  _id: `ftm_${entityId}`,
  _index: 'banana-papers.entities',
  _source: { entityId, model: 'ftm', entityType: 'Address', properties: { ftm_city: [city] } }
})

// The shape useEntityRelations returns, as plain values.
const relations = (hits = [], extra = {}) => ({
  linkedHit: entityId => hits.find(hit => hit._source.entityId === entityId),
  edgeRows: [],
  count: null,
  isLoading: false,
  error: null,
  ...extra
})

const entity = {
  entityId: 'NK-1',
  model: 'ftm',
  entityType: 'Person',
  properties: { ftm_birthDate: ['1970-01-01'], ftm_name: ['Jane Doe'] }
}

describe('EntityProperties.vue', () => {
  const mountProperties = (props = {}, options = {}) => {
    const routes = [{ path: '/', name: 'entity.list' }, { path: '/:project/:id', name: 'entity.view' }]
    const { plugins } = CoreSetup.init().useAll().useRouter(routes)
    useStructuredEntityModelStore().model = ONTOLOGY
    return mount(EntityProperties, { global: { plugins }, props: { entity, project: 'banana-papers', ...props }, ...options })
  }

  it('lists a row per property holding a value', () => {
    const labels = mountProperties().findAll('.card-properties-entry__label').map(label => label.text())
    expect(labels).toEqual(['Name', 'Birth date'])
  })

  describe('with a link to another entity', () => {
    const linked = { ...entity, properties: { ...entity.properties, ftm_addressEntity: ['addr-1', 'addr-2'] } }

    it('links an address to its entity', () => {
      const wrapper = mountProperties({ entity: linked, relations: relations([address('addr-1', 'Greenville')]) })
      const link = wrapper.findComponent({ name: 'RouterLink' })
      expect(link.text()).toBe('Greenville')
      expect(link.props('to')).toEqual({ name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_addr-1' }, query: {} })
    })

    it('keeps the list query, filters included, not the tab, in its links', async () => {
      const routes = [{ path: '/', name: 'entity.list' }, { path: '/:project/:id', name: 'entity.view' }]
      const core = CoreSetup.init().useAll().useRouter(routes)
      useStructuredEntityModelStore().model = ONTOLOGY
      await core.router.push({ name: 'entity.list', query: { 'q': 'jane', 'f[type]': 'Person', 'tab': 'metadata' } })
      const props = { entity: linked, project: 'banana-papers', relations: relations([address('addr-1', 'Greenville')]) }
      const wrapper = mount(EntityProperties, { global: { plugins: core.plugins }, props })
      expect(wrapper.findComponent({ name: 'RouterLink' }).props('to').query).toEqual({ 'q': 'jane', 'f[type]': 'Person' })
    })

    it('puts the open entity at the end of its links trail', async () => {
      const routes = [{ path: '/', name: 'entity.list' }, { path: '/:project/:id', name: 'entity.view' }]
      const core = CoreSetup.init().useAll().useRouter(routes)
      useStructuredEntityModelStore().model = ONTOLOGY
      const query = { q: 'jane', tab: 'properties', from: 'banana-papers/ftm_x' }
      await core.router.push({ name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_emma' }, query })
      const props = { entity: linked, project: 'banana-papers', relations: relations([address('addr-1', 'Greenville')]) }
      const wrapper = mount(EntityProperties, { global: { plugins: core.plugins }, props })
      const expected = { q: 'jane', from: ['banana-papers/ftm_x', 'banana-papers/ftm_emma'] }
      expect(wrapper.findComponent({ name: 'RouterLink' }).props('to').query).toEqual(expected)
    })

    it('shows the icon of the family of its target', () => {
      const wrapper = mountProperties({ entity: linked, relations: relations([address('addr-1', 'Greenville')]) })
      const row = wrapper.findAllComponents({ name: 'EntityPropertiesEntry' }).find(entry => entry.props('label') === 'Address')
      expect(row.props('icon')).toBe(IPhMapPin)
    })

    it('keeps the property icon while no target is resolved', () => {
      const wrapper = mountProperties({ entity: linked, relations: relations([]) })
      const row = wrapper.findAllComponents({ name: 'EntityPropertiesEntry' }).find(entry => entry.props('label') === 'Address')
      expect(row.props('icon')).toBe(IPhTag)
    })

    it('shows a link without a target as its id', () => {
      const wrapper = mountProperties({ entity: linked, relations: relations([address('addr-1', 'Greenville')]) })
      expect(wrapper.find('.entity-properties-entry__values').text()).not.toBe('')
      expect(wrapper.text()).toContain('Greenville, addr-2')
      expect(wrapper.findAllComponents({ name: 'RouterLink' })).toHaveLength(1)
    })

    it('shows a placeholder for a link while the relations load', () => {
      const wrapper = mountProperties({ entity: linked, relations: relations([], { isLoading: true }) })
      expect(wrapper.findAll('.entity-properties-entry__loading')).toHaveLength(2)
      expect(wrapper.text()).not.toContain('addr-1')
    })

    it('shows the id of an unresolved link once the relations loaded', () => {
      const wrapper = mountProperties({ entity: linked, relations: relations([]) })
      expect(wrapper.find('.entity-properties-entry__loading').exists()).toBe(false)
      expect(wrapper.text()).toContain('addr-1, addr-2')
    })

    it('still lists the properties when the relations fail', () => {
      const wrapper = mountProperties({ entity: linked, relations: relations([], { error: new Error('Bad gateway') }) })
      expect(wrapper.find('.entity-properties__error').text()).toBe('The relations of this entity could not be loaded.')
      expect(wrapper.findAll('.card-properties-entry__label').map(label => label.text())).toContain('Name')
    })
  })

  describe('with edges', () => {
    const acme = { _id: 'ftm_co-1', _index: 'banana-papers.entities', _source: { entityId: 'co-1', model: 'ftm', entityType: 'Company', properties: { ftm_name: ['Acme Holdings'] } } }
    const employment = {
      _id: 'ftm_emp-1',
      _index: 'banana-papers.entities',
      _source: { entityId: 'emp-1', model: 'ftm', entityType: 'Employment', properties: { ftm_employee: ['NK-1'], ftm_employer: ['co-1'], ftm_role: ['Director'], ftm_startDate: ['2019-03'] } }
    }
    const edgeRows = [
      { key: 'ftm_emp-1/co-1', edgeType: 'Employment', property: 'employer', edge: employment, farId: 'co-1' },
      { key: 'Employment/employer/more', edgeType: 'Employment', property: 'employer', nearProperty: 'ftm_employee', after: 'emp-1', leftOut: 10, loading: false }
    ]
    const withMore = (extra = {}, rows = edgeRows) => relations([acme], { edgeRows: rows, loadMore: vi.fn().mockResolvedValue(), ...extra })
    const moreButton = wrapper => wrapper.find('.entity-properties__left-out')

    it('shows the role under the employer', () => {
      const edge = mountProperties({ relations: relations([acme], { edgeRows }) }).findComponent(EntityPropertiesEdge)
      expect(edge.props('label')).toBe('Employers')
      expect(edge.props('far').text).toBe('Acme Holdings')
      expect(edge.props('details')).toEqual([
        { label: 'Role', values: [{ text: 'Director' }] },
        { label: 'Start date', values: [{ text: '2019-03' }] }
      ])
    })

    it('shows the icon of the family of the employer', () => {
      const edge = mountProperties({ relations: relations([acme], { edgeRows }) }).findComponent(EntityPropertiesEdge)
      expect(edge.props('icon')).toBe(IPhBuildings)
    })

    it('offers to show the edges left out', () => {
      expect(moreButton(mountProperties({ relations: withMore() })).text()).toBe('Show 10 of 10 more')
    })

    it('loads the edges left out on click', async () => {
      const loadMore = vi.fn().mockResolvedValue()
      await moreButton(mountProperties({ relations: withMore({ loadMore }) })).trigger('click')
      expect(loadMore).toHaveBeenCalledTimes(1)
      expect(loadMore).toHaveBeenCalledWith(expect.objectContaining({ key: 'Employment/employer/more', nearProperty: 'ftm_employee' }))
    })

    // Disabled, the focused button would drop the focus to the body.
    it('keeps the button focusable while a page loads', () => {
      const loading = [edgeRows[0], { ...edgeRows[1], loading: true }]
      const button = moreButton(mountProperties({ relations: withMore({}, loading) }))
      expect(button.attributes()).not.toHaveProperty('disabled')
      expect(button.attributes('aria-disabled')).toBe('true')
    })

    it('moves the focus to the first loaded row once the last page is in', async () => {
      const other = { ...employment, _id: 'ftm_emp-2', _source: { ...employment._source, entityId: 'emp-2' } }
      const loaded = [edgeRows[0], { key: 'ftm_emp-2/co-1', edgeType: 'Employment', property: 'employer', edge: other, farId: 'co-1' }]
      let wrapper = null
      const loadMore = vi.fn(() => wrapper.setProps({ relations: withMore({ loadMore }, loaded) }))
      wrapper = mountProperties({ relations: withMore({ loadMore }) }, { attachTo: document.body })
      moreButton(wrapper).element.focus()
      await moreButton(wrapper).trigger('click')
      await flushPromises()
      const rows = wrapper.findAll('.entity-properties > .entity-properties-entry')
      expect(document.activeElement).toBe(rows.at(-1).element)
      wrapper.unmount()
    })

    it('moves the focus to the row above once a last page brings no match', async () => {
      const globex = { ...acme, _id: 'ftm_co-2', _source: { ...acme._source, entityId: 'co-2', properties: { ftm_name: ['Globex'] } } }
      const other = { ...employment, _id: 'ftm_emp-2', _source: { ...employment._source, entityId: 'emp-2', properties: { ...employment._source.properties, ftm_employer: ['co-2'], ftm_role: ['Clerk'] } } }
      const loaded = [edgeRows[0], { key: 'ftm_emp-2/co-2', edgeType: 'Employment', property: 'employer', edge: other, farId: 'co-2' }]
      let wrapper = null
      const loadMore = vi.fn(() => wrapper.setProps({ relations: relations([acme, globex], { edgeRows: loaded, loadMore }) }))
      wrapper = mountProperties({ relations: withMore({ loadMore }), filter: 'acme' }, { attachTo: document.body })
      moreButton(wrapper).element.focus()
      await moreButton(wrapper).trigger('click')
      await flushPromises()
      const rows = wrapper.findAll('.entity-properties > .entity-properties-entry')
      expect(rows).toHaveLength(1)
      expect(document.activeElement).toBe(rows.at(0).element)
      wrapper.unmount()
    })

    it('says the edges left out are not filtered', () => {
      expect(moreButton(mountProperties({ relations: withMore(), filter: 'acme' })).text()).toBe('Show 10 of 10 more, not filtered')
    })

    it('says when a page fails', async () => {
      mockToast.error.mockClear()
      const loadMore = vi.fn().mockRejectedValue(new Error('Bad gateway'))
      await moreButton(mountProperties({ relations: withMore({ loadMore }) })).trigger('click')
      await flushPromises()
      expect(mockToast.error).toHaveBeenCalledWith('The relations of this entity could not be loaded.')
    })
  })

  describe('filter', () => {
    const acme = { _id: 'ftm_co-1', _index: 'banana-papers.entities', _source: { entityId: 'co-1', model: 'ftm', entityType: 'Company', properties: { ftm_name: ['Acme Holdings'] } } }
    const employment = {
      _id: 'ftm_emp-1',
      _index: 'banana-papers.entities',
      _source: { entityId: 'emp-1', model: 'ftm', entityType: 'Employment', properties: { ftm_employee: ['NK-1'], ftm_employer: ['co-1'], ftm_role: ['Director'], ftm_startDate: ['2019-03'] } }
    }
    const edgeRows = [{ key: 'ftm_emp-1/co-1', edgeType: 'Employment', property: 'employer', edge: employment, farId: 'co-1' }]
    const filtered = filter => mountProperties({ relations: relations([acme], { edgeRows }), filter })
    const labels = wrapper => wrapper.findAll('.card-properties-entry__label').map(label => label.text())

    it('hides the rows that do not match', () => {
      expect(labels(filtered('birth'))).toEqual(['Birth date'])
    })

    it('finds a relation by the caption of its target', () => {
      expect(labels(filtered('acme'))).toEqual(['Employers', 'Role', 'Start date'])
    })

    it('keeps every detail of a matching edge', () => {
      expect(labels(filtered('director'))).toEqual(['Employers', 'Role', 'Start date'])
    })

    it('says when nothing matches', () => {
      const wrapper = filtered('zzz')
      expect(labels(wrapper)).toEqual([])
      expect(wrapper.find('.entity-properties__no-match').text()).toBe('No property or relation matches your filter')
    })

    it('names the filter for screen readers', () => {
      expect(filtered('').find('input').attributes('aria-label')).toBe('Filter properties and relations')
    })

    it('clears the filter when another entity opens', async () => {
      const wrapper = filtered('birth')
      await wrapper.setProps({ entity: { ...entity, entityId: 'NK-2' } })
      expect(wrapper.find('input').element.value).toBe('')
      expect(labels(wrapper)).toContain('Employers')
    })

    it('keeps typed keys away from the shortcuts', async () => {
      const onKeydown = vi.fn()
      window.addEventListener('keydown', onKeydown)
      const wrapper = mount(EntityProperties, {
        attachTo: document.body,
        global: { plugins: CoreSetup.init().useAll().useRouter([{ path: '/', name: 'entity.list' }]).plugins },
        props: { entity, project: 'banana-papers' }
      })
      await wrapper.find('input').trigger('keydown', { key: 'Escape' })
      window.removeEventListener('keydown', onKeydown)
      wrapper.unmount()
      expect(onKeydown).not.toHaveBeenCalled()
    })
  })

  describe('keyboard', () => {
    const mountAttached = () => mount(EntityProperties, {
      attachTo: document.body,
      global: { plugins: CoreSetup.init().useAll().useRouter([{ path: '/', name: 'entity.list' }]).plugins },
      props: { entity, project: 'banana-papers' }
    })
    const rows = wrapper => wrapper.findAll('.entity-properties > .entity-properties-entry')

    it('lets Tab reach the first row only', () => {
      const wrapper = mountAttached()
      expect(rows(wrapper).map(row => row.attributes('tabindex'))).toEqual(['0', '-1'])
      wrapper.unmount()
    })

    it('moves between rows with the arrows', async () => {
      const wrapper = mountAttached()
      rows(wrapper)[0].element.focus()
      await rows(wrapper)[0].trigger('keydown', { key: 'ArrowDown' })
      expect(document.activeElement).toBe(rows(wrapper)[1].element)
      await rows(wrapper)[1].trigger('keydown', { key: 'ArrowUp' })
      expect(document.activeElement).toBe(rows(wrapper)[0].element)
      await rows(wrapper)[0].trigger('keydown', { key: 'End' })
      expect(document.activeElement).toBe(rows(wrapper)[1].element)
      await rows(wrapper)[1].trigger('keydown', { key: 'Home' })
      expect(document.activeElement).toBe(rows(wrapper)[0].element)
      wrapper.unmount()
    })

    it('goes from the filter down to the first row', async () => {
      const wrapper = mountAttached()
      await wrapper.find('input').trigger('keydown', { key: 'ArrowDown' })
      expect(document.activeElement).toBe(rows(wrapper)[0].element)
      wrapper.unmount()
    })
  })
})
