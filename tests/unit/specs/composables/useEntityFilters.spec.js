import { createApp } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'

import { useEntityFilters } from '@/composables/useEntityFilters'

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
  it('reads an included value from the url', async () => {
    const { filters } = await setup({ 'f[entityType]': 'Person' })
    expect(filters.value.entityType).toEqual({ values: ['Person'], exclude: false })
  })

  it('reads a repeated key as several values', async () => {
    const { filters } = await setup({ 'f[entityType]': ['Person', 'Company'] })
    expect(filters.value.entityType.values).toEqual(['Person', 'Company'])
  })

  it('reads an excluded value from the minus key', async () => {
    const { filters } = await setup({ 'f[-project]': 'banana-papers' })
    expect(filters.value.project).toEqual({ values: ['banana-papers'], exclude: true })
  })

  it('reads no selection from a bare key', async () => {
    const { filters } = await setup({ 'f[project]': null })
    expect(filters.value.project).toEqual({ values: [], exclude: false })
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
