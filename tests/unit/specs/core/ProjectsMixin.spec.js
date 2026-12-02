import toLower from 'lodash/toLower'
import { Core } from '@/core'
import { useSearchStore } from '@/store/modules'
import { apiInstance as api } from '@/api/apiInstance'

vi.mock('@/api/apiInstance', () => {
  return {
    apiInstance: {
      createProject: vi.fn()
    }
  }
})

describe('ProjectsMixin', () => {
  const project = toLower('ProjectsMixin')
  const anotherProject = toLower('AnotherProjectsMixin')
  let core, searchStore

  beforeEach(() => {
    core = Core.init().useAll()
    searchStore = useSearchStore()
    searchStore.setIndex(anotherProject)
  })

  afterAll(() => {
    vi.resetAllMocks()
  })

  it('should call a function when a project is selected', async () => {
    const withFn = vi.fn()
    // Bind the function to the project
    core.toggleForProject({ project, withFn })
    // Switch to the project
    searchStore.setIndex(project)
    // And check the function has been called
    expect(withFn).toBeCalled()
  })

  it('should call a function when a project is selected with another', async () => {
    const withFn = vi.fn()
    // Bind the function to the project
    core.toggleForProject({ project, withFn })
    // Switch to the project
    searchStore.setIndices([project, anotherProject])
    // And check the function has been called
    expect(withFn).toBeCalled()
  })

  it('should call a function twice when a project is selected', async () => {
    const withFn = vi.fn()
    // Bind the function to the project
    core.toggleForProject({ project, withFn })
    // Switch between projects
    searchStore.setIndex(project)
    searchStore.setIndex(anotherProject)
    searchStore.setIndex(project)
    // And check the function has been called
    expect(withFn).toBeCalledTimes(2)
  })

  it('should call a function twice when a project is selected with another', async () => {
    const withFn = vi.fn()
    // Bind the function to the project
    core.toggleForProject({ project, withFn })
    // Switch between projects
    searchStore.setIndices([project, anotherProject])
    searchStore.setIndices([anotherProject])
    searchStore.setIndices([project, anotherProject])
    // And check the function has been called
    expect(withFn).toBeCalledTimes(2)
  })

  it('should call a function when a project is unselected', async () => {
    const withoutFn = vi.fn()
    // Bind the function to the project
    core.toggleForProject({ project, withoutFn })
    // Switch to the project
    searchStore.setIndices([anotherProject])
    // And check the function has been called
    expect(withoutFn).toBeCalled()
  })

  it('should call a function twice when a project is unselected', async () => {
    const withoutFn = vi.fn()
    // Bind the function to the project
    core.toggleForProject({ project, withoutFn })
    // Switch between projects
    searchStore.setIndices([anotherProject])
    searchStore.setIndices([project])
    searchStore.setIndices([anotherProject])
    // And check the function has been called
    expect(withoutFn).toBeCalledTimes(3)
  })

  it('should call the function when a project is selected, then call the other when unselected', async () => {
    const withFn = vi.fn()
    const withoutFn = vi.fn()
    // Bind the function to the project
    core.toggleForProject({ project, withFn, withoutFn })
    // Switch between projects
    searchStore.setIndices([project])
    expect(withFn).toBeCalledTimes(1)
    expect(withoutFn).toBeCalledTimes(1)
    searchStore.setIndices([anotherProject])
    expect(withFn).toBeCalledTimes(1)
    expect(withoutFn).toBeCalledTimes(2)
    searchStore.setIndices([project])
    expect(withFn).toBeCalledTimes(2)
    expect(withoutFn).toBeCalledTimes(2)
  })

  it('should create the default project', async () => {
    core = Core.init().useAll()
    const name = 'default-project'
    core.config.set('defaultProject', name)
    await core.createDefaultProject()
    expect(api.createProject).toBeCalledWith(
      expect.objectContaining({
        allowFromMask: '*.*.*.*',
        description: 'Your main project on Datashare',
        label: 'Default',
        name: 'default-project',
        sourcePath: undefined
      })
    )
  })

  it('should add a new project to the settings', () => {
    core.config.set('projects', [])
    core.setProject({ name: 'foo' })
    expect(core.projects).toHaveLength(1)
  })

  it('should add three new projects to the settings', () => {
    core.config.set('projects', [])
    core.setProject({ name: 'riri' })
    core.setProject({ name: 'fifi' })
    core.setProject({ name: 'loulou' })
    expect(core.projects).toHaveLength(3)
  })

  it('should update an existing project in the settings', () => {
    core.config.set('projects', [{ name: 'foo', label: 'Foo' }])
    core.setProject({ name: 'foo', label: 'Foo V2' })
    expect(core.projects).toHaveLength(1)
    expect(core.findProject('foo').label).toBe('Foo V2')
  })

  it('lists projects ordered by label, not by name', () => {
    core.config.set('projects', [{ name: 'a-id', label: 'Zebra' }, { name: 'z-id', label: 'Aardvark' }])
    expect(core.projectIds).toEqual(['z-id', 'a-id'])
  })

  it('finds a project without sorting the list', () => {
    let reads = 0
    const labelled = name => ({
      name,
      get label() {
        reads++
        return name
      }
    })
    core.config.set('projects', [labelled('b'), labelled('a'), labelled('c')])
    expect(core.findProject('a').name).toBe('a')
    expect(reads).toBe(0)
  })

  it('re-sorts projects when the locale changes', () => {
    core.config.set('projects', [{ name: 'sh', label: '上海' }, { name: 'bj', label: '北京' }])
    core.i18n.global.locale.value = 'en'
    expect(core.projectIds).toEqual(['sh', 'bj'])
    core.i18n.global.locale.value = 'zh'
    expect(core.projectIds).toEqual(['bj', 'sh'])
    core.i18n.global.locale.value = 'en'
  })

  it('falls back to the first project by label as default project', () => {
    core.config.set('defaultProject', undefined)
    core.config.set('projects', [{ name: 'a-id', label: 'Zebra' }, { name: 'z-id', label: 'Aardvark' }])
    expect(core.defaultProject).toBe('z-id')
  })
})
