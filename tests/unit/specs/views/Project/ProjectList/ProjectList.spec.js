import { shallowMount, flushPromises } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import ProjectList from '@/views/Project/ProjectList/ProjectList'
import { apiInstance as api } from '@/api/apiInstance'

vi.mock('@/api/apiInstance', () => {
  return {
    apiInstance: {
      elasticsearch: {
        countByProject: vi.fn(),
        maxExtractionDateByProject: vi.fn()
      }
    }
  }
})

describe('ProjectList.vue', () => {
  let core

  const projects = [
    // Labels disagree with names so sorting by label and by name differ
    { name: 'foo', label: 'Ant', description: 'animals' },
    { name: 'bar', label: 'Zoo', description: 'plants' },
    { name: 'baz', label: 'Mole', description: 'minerals' }
  ]

  beforeEach(async () => {
    // A stub route keeps the first navigation from lazy-loading the app's real views (slow on a cold cache)
    core = CoreSetup.init().useAll().useRouter([{ path: '/', component: {} }])
    core.config.set('projects', projects)

    api.elasticsearch.countByProject.mockResolvedValue({ aggregations: { index: { buckets: [] } } })
    api.elasticsearch.maxExtractionDateByProject.mockResolvedValue({ aggregations: { index: { buckets: [] } } })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  afterAll(() => {
    vi.resetAllMocks()
  })

  it('shows all projects when there is no search query', async () => {
    const wrapper = shallowMount(ProjectList, { global: { plugins: core.plugins, renderStubDefaultSlot: true } })
    await flushPromises()
    const entries = wrapper.findComponent({ name: 'ProjectEntries' })
    expect(entries.props('projects')).toHaveLength(3)
  })

  it('filters projects by name', async () => {
    const wrapper = shallowMount(ProjectList, { global: { plugins: core.plugins, renderStubDefaultSlot: true } })
    await flushPromises()
    await core.router.push({ query: { q: 'foo' } })
    await flushPromises()
    const entries = wrapper.findComponent({ name: 'ProjectEntries' })
    expect(entries.props('projects')).toHaveLength(1)
    expect(entries.props('projects')[0].name).toBe('foo')
  })

  it('filters projects by label', async () => {
    const wrapper = shallowMount(ProjectList, { global: { plugins: core.plugins, renderStubDefaultSlot: true } })
    await flushPromises()
    await core.router.push({ query: { q: 'Zoo' } })
    await flushPromises()
    const entries = wrapper.findComponent({ name: 'ProjectEntries' })
    expect(entries.props('projects')).toHaveLength(1)
    expect(entries.props('projects')[0].name).toBe('bar')
  })

  it('filters projects by description', async () => {
    const wrapper = shallowMount(ProjectList, { global: { plugins: core.plugins, renderStubDefaultSlot: true } })
    await flushPromises()
    await core.router.push({ query: { q: 'minerals' } })
    await flushPromises()
    const entries = wrapper.findComponent({ name: 'ProjectEntries' })
    expect(entries.props('projects')).toHaveLength(1)
    expect(entries.props('projects')[0].name).toBe('baz')
  })

  it('returns no projects when search query matches nothing', async () => {
    const wrapper = shallowMount(ProjectList, { global: { plugins: core.plugins, renderStubDefaultSlot: true } })
    await flushPromises()
    await core.router.push({ query: { q: 'nomatch' } })
    await flushPromises()
    const entries = wrapper.findComponent({ name: 'ProjectEntries' })
    expect(entries.props('projects')).toHaveLength(0)
  })

  it('sorts projects by label ascending by default', async () => {
    const wrapper = shallowMount(ProjectList, { global: { plugins: core.plugins, renderStubDefaultSlot: true } })
    await core.router.push({ query: {} })
    await flushPromises()
    const names = wrapper.findComponent({ name: 'ProjectEntries' }).props('projects').map(({ name }) => name)
    expect(names).toEqual(['foo', 'baz', 'bar'])
  })

  it('sorts projects by label descending', async () => {
    const wrapper = shallowMount(ProjectList, { global: { plugins: core.plugins, renderStubDefaultSlot: true } })
    await core.router.push({ query: { sort: 'name', order: 'desc' } })
    await flushPromises()
    const names = wrapper.findComponent({ name: 'ProjectEntries' }).props('projects').map(({ name }) => name)
    expect(names).toEqual(['bar', 'baz', 'foo'])
  })
})
