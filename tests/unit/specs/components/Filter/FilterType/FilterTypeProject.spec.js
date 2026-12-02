import { shallowMount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import FilterTypeProject from '@/components/Filter/FilterType/FilterTypeProject'
import { useSearchStore } from '@/store/modules'

describe('FilterTypeProject.vue', () => {
  let core, wrapper

  beforeEach(() => {
    core = CoreSetup.init().useAll()
    core.config.set('projects', [
      { name: 'p-1', label: 'Panama Papers' },
      { name: 'p-2', label: 'Pandora Papers' }
    ])
    const filter = useSearchStore().getFilter({ name: 'project' })
    wrapper = shallowMount(FilterTypeProject, { props: { filter }, global: { plugins: core.plugins } })
  })

  it('finds a project by its label', () => {
    wrapper.vm.query = 'Pandora'
    expect(wrapper.vm.projectsWithEntries([]).map(({ id }) => id)).toEqual(['p-2'])
  })

  it('finds a project by its name', () => {
    wrapper.vm.query = 'p-1'
    expect(wrapper.vm.projectsWithEntries([]).map(({ id }) => id)).toEqual(['p-1'])
  })
})
