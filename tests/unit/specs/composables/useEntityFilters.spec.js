import { createApp } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'

import { useEntityFilters } from '@/composables/useEntityFilters'
import { useEntityStore } from '@/store/modules/entity'

const settle = () => new Promise(resolve => setTimeout(resolve, 120))

async function setup(query = {}, path = '/entities') {
  const routes = [
    { name: 'entity.list', path: '/entities', component: { template: '<div />' } },
    { name: 'entity.view', path: '/entities/:project/:id', component: { template: '<div />' } }
  ]
  const router = createRouter({ history: createMemoryHistory(), routes })
  let composable
  const app = createApp({
    setup() {
      composable = useEntityFilters()
      return () => null
    }
  })
  app.use(router)
  await router.push({ path, query })
  app.mount(document.createElement('div'))
  return { router, ...composable }
}

describe('useEntityFilters', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('reads an included value from the url', async () => {
    const { values, excludeFilters } = await setup({ 'f[entityType]': 'Person' })
    expect(values.value).toEqual({ entityType: ['Person'] })
    expect(excludeFilters.value).toEqual([])
  })

  it('reads a repeated key as several values', async () => {
    const { values } = await setup({ 'f[entityType]': ['Person', 'Company'] })
    expect(values.value.entityType).toEqual(['Person', 'Company'])
  })

  it('reads an excluded value from the minus key', async () => {
    const { values, excludeFilters } = await setup({ 'f[-project]': 'banana-papers' })
    expect(values.value).toEqual({ project: ['banana-papers'] })
    expect(excludeFilters.value).toEqual(['project'])
  })

  it('reads no selection from a bare key', async () => {
    const { values } = await setup({ 'f[project]': null })
    expect(values.value).toEqual({})
  })

  it('ignores the key of a filter the store does not have', async () => {
    const { values } = await setup({ 'f[country]': 'fr' })
    expect(values.value).toEqual({})
  })

  it('reads the keys of a filter added to the store', async () => {
    const { values, queryKeys } = await setup({ 'f[country]': 'fr' })
    useEntityStore().addFilter({ options: { name: 'country', key: 'properties.ftm_country' } })
    expect(values.value).toEqual({ country: ['fr'] })
    expect(queryKeys.value).toContain('f[-country]')
  })

  it('writes the selection and drops the page', async () => {
    const { router, setFilter } = await setup({ 'page': '3', 'f[-entityType]': 'Vessel' })
    setFilter('entityType', { values: ['Person'], exclude: false })
    await settle()
    expect(router.currentRoute.value.query['f[entityType]']).toEqual(['Person'])
    expect(router.currentRoute.value.query['f[-entityType]']).toBeUndefined()
    expect(router.currentRoute.value.query.page).toBeUndefined()
  })

  it('writes an exclusion under the minus key', async () => {
    const { router, setFilter } = await setup()
    setFilter('project', { values: ['flowera'], exclude: true })
    await settle()
    expect(router.currentRoute.value.query['f[-project]']).toEqual(['flowera'])
    expect(router.currentRoute.value.query['f[project]']).toBeUndefined()
  })

  it('removes both keys for an empty selection', async () => {
    const { router, setFilter } = await setup({ 'f[entityType]': 'Person' })
    setFilter('entityType', { values: [], exclude: false })
    await settle()
    expect(router.currentRoute.value.query['f[entityType]']).toBeUndefined()
    expect(router.currentRoute.value.query['f[-entityType]']).toBeUndefined()
  })

  it('closes the open entity', async () => {
    const { router, setFilter } = await setup({}, '/entities/banana-papers/ftm_NK-1')
    setFilter('entityType', { values: ['Person'], exclude: false })
    await settle()
    expect(router.currentRoute.value.name).toBe('entity.list')
  })
})
