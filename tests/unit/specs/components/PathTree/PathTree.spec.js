import { flushPromises, mount } from '@vue/test-utils'

import esConnectionHelper from '~tests/unit/specs/utils/esConnectionHelper'
import CoreSetup from '~tests/unit/CoreSetup'
import { IndexedDocuments, letData } from '~tests/unit/es_utils'
import PathTree from '@/components/PathTree/PathTree'
import PathTreeViewEntry from '@/components/PathTree/PathTreeView/PathTreeViewEntry'
import { useSearchStore } from '@/store/modules'
import { apiInstance as api } from '@/api/apiInstance'

const HOME_TREE = {
  name: '/home/foo',
  type: 'directory',
  prot: 'drwxrwxrwx',
  contents: [
    {
      prot: 'drwxr-xr-x',
      contents: [],
      name: '/home/foo/01FOO',
      type: 'directory'
    }
  ]
}

const HOME_TREE_WIN = {
  name: 'C:\\home\\foo',
  type: 'directory',
  prot: 'dw',
  contents: [
    {
      prot: 'dw',
      contents: [],
      name: 'C:\\home\\foo\\01FOO',
      type: 'directory'
    }
  ]
}

vi.mock('@/api/apiInstance', async (importOriginal) => {
  const { apiInstance } = await importOriginal()

  return {
    apiInstance: {
      ...apiInstance,
      tree: vi.fn()
    }
  }
})

describe('PathTree.vue', () => {
  afterAll(() => {
    vi.resetAllMocks()
  })

  describe('Posix', () => {
    const { index, es } = esConnectionHelper.build()
    let wrapper, core, searchStore

    beforeEach(() => {
      core = CoreSetup.init().useAll()
      core.config.set('dataDir', '/home/foo')
      searchStore = useSearchStore()
      searchStore.setIndex(index)
      api.tree.mockClear()
      api.tree.mockResolvedValue(HOME_TREE)

      wrapper = mount(PathTree, {
        props: {
          projects: [index],
          path: '/home/foo',
          selectedPaths: ['path_01', 'path_02'],
          count: true,
          nested: true,
          infiniteScroll: false,
          noDocuments: true
        },
        global: {
          plugins: core.plugins,
          renderStubDefaultSlot: true
        }
      })
    })

    it('should be a Vue instance', () => {
      expect(wrapper).toBeTruthy()
    })

    it('issues a single search for a burst of keystrokes in the search box', async () => {
      await flushPromises()
      const spy = vi.spyOn(api.elasticsearch, 'search')
      const searches = () => spy.mock.calls.length
      const before = searches()
      for (const typed of ['b', 'ba', 'bar']) {
        wrapper.vm.$emit('update:query', typed)
        await wrapper.setProps({ query: typed })
      }
      await flushPromises()
      expect(searches()).toBe(before)
      await new Promise(resolve => setTimeout(resolve, 500))
      await flushPromises()
      expect(searches()).toBeGreaterThan(before)
      spy.mockRestore()
    })

    it('should display 4 directories including one from the tree', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/bar/doc_01').withIndex(index).count(5))
        .commit()
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/baz/doc_02').withIndex(index).count(5))
        .commit()
      await wrapper.vm.loadData({ clearPages: true })

      expect(wrapper.find('.path-tree-view-entry-stats-documents').exists()).toBeTruthy()
      expect(wrapper.find('.path-tree-view-entry-stats-documents').text()).toBe('10')
      expect(wrapper.findAll('.path-tree-view-entry-stats-documents')).toHaveLength(4)
    })

    it('lists only the folders of the latest reload when two reloads overlap', async () => {
      await vi.waitFor(() => expect(wrapper.vm.isLoading).toBe(false))
      const response = key => ({ aggregations: { dirname: { buckets: [{ key, doc_count: 1 }] } } })
      let resolveStale
      const stale = new Promise((resolve) => {
        resolveStale = resolve
      })
      const spy = vi.spyOn(api.elasticsearch, 'search')
      spy.mockReturnValueOnce(stale).mockResolvedValueOnce(response('/home/foo/fresh'))
      const first = wrapper.vm.loadData({ clearPages: true })
      const second = wrapper.vm.loadData({ clearPages: true })
      await second
      resolveStale(response('/home/foo/stale'))
      await first
      await flushPromises()
      spy.mockRestore()

      const names = wrapper.findAll('.path-tree-view-entry-name__value').map(name => name.text())
      expect(names).toContain('fresh')
      expect(names).not.toContain('stale')
    })

    it('should be a display a correct basename', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/bar/doc_01').withIndex(index).count(5))
        .commit()
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/baz/doc_02').withIndex(index).count(5))
        .commit()
      await wrapper.vm.loadData({ clearPages: true })

      expect(wrapper.findAll('.path-tree-view-entry-name__value').at(0).text()).toBe('foo')
      expect(wrapper.findAll('.path-tree-view-entry-name__value').at(1).text()).toBe('bar')
      expect(wrapper.findAll('.path-tree-view-entry-name__value').at(2).text()).toBe('baz')
      expect(wrapper.findAll('.path-tree-view-entry-name__value').at(3).text()).toBe('01FOO')
    })

    it('should init selected on component creation', () => {
      expect(wrapper.vm.selectedPaths).toEqual(['path_01', 'path_02'])
    })

    it('should show a search bar', async () => {
      await wrapper.setProps({ noSearch: false })
      await flushPromises()
      expect(wrapper.find('.path-tree-view-search').exists()).toBeTruthy()
    })

    it('should not show a search bar', async () => {
      await wrapper.setProps({ noSearch: true })
      await flushPromises()
      expect(wrapper.find('.path-tree-view-search').exists()).toBeFalsy()
    })

    it('counts only descendant folders that contain documents directly (recursive, pass-through excluded)', async () => {
      // /home/foo/deep/leaf is a pass-through folder: its only documents live one level below,
      // in /home/foo/deep/leaf/a and /home/foo/deep/leaf/b. The single-child chain
      // /home/foo/deep -> /home/foo/deep/leaf is folded into one entry.
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/deep/leaf/a/doc_01').withIndex(index).count(3))
        .commit()
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/deep/leaf/b/doc_03').withIndex(index).count(3))
        .commit()
      // /home/foo/bar contains documents directly and has no subfolders.
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/bar/doc_02').withIndex(index).count(3))
        .commit()

      await wrapper.setProps({ noTree: true })
      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      // Entries render in KEY-asc order: [root /home/foo, bar, deep/leaf].
      // Directory-count stat is shown for each (non-compact mode).
      const counts = wrapper.findAll('.path-tree-view-entry-stats-directories')
      // index 1 = bar: no subfolders -> 0
      expect(counts.at(1).text()).toBe('0')
      // index 2 = deep/leaf: two descendant folders with direct docs (a and b), and
      // leaf itself is a pass-through folder so it is not counted -> 2
      expect(counts.at(2).text()).toBe('2')
    })

    it('makes a single Elasticsearch request per level (no empty-directories probe)', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/bar/doc_01').withIndex(index).count(3))
        .commit()

      const searchSpy = vi.spyOn(api.elasticsearch, 'search')
      await wrapper.setProps({ noTree: true })
      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      // noDocuments is true on this wrapper, so the only ES call is the directories aggregation.
      expect(searchSpy).toHaveBeenCalledTimes(1)
      searchSpy.mockRestore()
    })
  })

  describe('root path', () => {
    const { index, es } = esConnectionHelper.build()
    let wrapper, core

    beforeEach(() => {
      core = CoreSetup.init().useAll()
      core.config.set('dataDir', '/home/foo')
      api.tree.mockClear()
      api.tree.mockResolvedValue(HOME_TREE)

      wrapper = mount(PathTree, {
        props: {
          projects: [index],
          path: '/',
          noTree: true
        },
        global: {
          plugins: core.plugins,
          renderStubDefaultSlot: true
        }
      })
    })

    it('lists the first-level directory of documents nested far below the root', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/bar/doc_01').withIndex(index).count(3))
        .commit()
      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      // The whole chain below the root is a single child at every level, so it is
      // folded into one entry instead of one entry per level.
      const names = wrapper.findAll('.path-tree-view-entry-name__value').map(name => name.text())
      expect(names).toContain('home/foo/bar')
    })

    it('lists documents stored directly at the root', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/doc').withIndex(index).count(1))
        .commit()
      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const names = wrapper.findAll('.path-tree-view-entry-name__value').map(name => name.text())
      expect(names).toContain('/doc_1')
    })
  })

  describe('compact mode (filter column)', () => {
    const { index } = esConnectionHelper.build()
    let core, searchSpy

    const fullPageOfBuckets = Array.from({ length: 50 }, (_, i) => ({
      key: `/home/foo/dir${String(i).padStart(2, '0')}`,
      doc_count: 1,
      size: { value: 100 }
    }))

    beforeEach(() => {
      core = CoreSetup.init().useAll()
      core.config.set('dataDir', '/home/foo')
      api.tree.mockClear()
      api.tree.mockResolvedValue(HOME_TREE)
      searchSpy = vi.spyOn(api.elasticsearch, 'search').mockResolvedValue({
        hits: { total: { value: 0 }, hits: [] },
        aggregations: {
          total_directories: { value: 201 },
          dirname: { buckets: fullPageOfBuckets }
        }
      })
    })

    afterEach(() => {
      searchSpy.mockRestore()
    })

    it('includes total_directories in ES query even in compact mode', async () => {
      const wrapper = mount(PathTree, {
        props: { projects: [index], path: '/home/foo', compact: true, noDocuments: true },
        global: { plugins: core.plugins, renderStubDefaultSlot: true }
      })

      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const { body } = searchSpy.mock.calls[0][0]
      expect(body.aggs).toHaveProperty('total_directories')
    })

    it('sets size to 0 so ES does not return full document hits alongside aggregations', async () => {
      const wrapper = mount(PathTree, {
        props: { projects: [index], path: '/home/foo', compact: true, noDocuments: true },
        global: { plugins: core.plugins, renderStubDefaultSlot: true }
      })

      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const { body } = searchSpy.mock.calls[0][0]
      expect(body.size).toBe(0)
    })

    it('shows remaining directory count in "show more" button in compact mode', async () => {
      const wrapper = mount(PathTree, {
        props: { projects: [index], path: '/home/foo', compact: true, noDocuments: true },
        global: { plugins: core.plugins, renderStubDefaultSlot: true }
      })

      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      // Before the fix, compact mode omitted total_directories from ES query,
      // causing totalDirectories=0 -> directoriesLeft=0 -> "No more directories"
      expect(wrapper.find('.path-tree-view-entry-more').text()).toMatch(/Show \d+ of \d+ more director/)
    })
  })

  describe('field prefix and indices', () => {
    let core, searchSpy

    const mountTree = (props) => {
      const wrapper = mount(PathTree, {
        props: { path: '/home/foo', noDocuments: true, noTree: true, ...props },
        global: { plugins: core.plugins, renderStubDefaultSlot: true }
      })
      return wrapper
    }

    const firstSearchCall = async (props) => {
      const wrapper = mountTree(props)
      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()
      const [call] = searchSpy.mock.calls
      return call[0]
    }

    beforeEach(() => {
      core = CoreSetup.init().useAll()
      core.config.set('dataDir', '/home/foo')
      searchSpy = vi.spyOn(api.elasticsearch, 'search').mockResolvedValue({
        hits: { total: { value: 0 }, hits: [] },
        aggregations: {}
      })
    })

    afterEach(() => {
      searchSpy.mockRestore()
    })

    it('queries the prefixed directory fields', async () => {
      const { body } = await firstSearchCall({ projects: ['a'], fieldPrefix: 'sourceDocuments.' })
      const query = JSON.stringify(body.query)
      const aggs = JSON.stringify(body.aggs)
      expect(query).toContain('"term":{"sourceDocuments.dirname.tree":"/home/foo"}')
      expect(query).toContain('"wildcard":{"sourceDocuments.dirname"')
      expect(query).not.toContain('"type"')
      expect(body.aggs.dirname.terms.field).toBe('sourceDocuments.dirname.tree')
      expect(body.aggs.directory_paths.terms.field).toBe('sourceDocuments.dirname')
      expect(body.aggs.total_directories.cardinality.field).toBe('sourceDocuments.dirname')
      expect(aggs).not.toContain('"field":"dirname')
    })

    it('filters top-level extractions on the prefixed field', async () => {
      const { body } = await firstSearchCall({ projects: ['a'], fieldPrefix: 'sourceDocuments.' })
      const query = JSON.stringify(body.query)
      expect(query).toContain('"match":{"sourceDocuments.extractionLevel":0}')
    })

    it('sums the prefixed size field', async () => {
      const { body } = await firstSearchCall({ projects: ['a'], fieldPrefix: 'sourceDocuments.', compact: false })
      expect(body.aggs.dirname.aggs.size.sum.field).toBe('sourceDocuments.contentLength')
      expect(body.aggs.total_size.sum.field).toBe('sourceDocuments.contentLength')
    })

    it('queries the given indices instead of the projects', async () => {
      const { index } = await firstSearchCall({ projects: ['a'], indices: ['a.entities'] })
      expect(index).toBe('a.entities')
    })

    it('gives a nested tree the indices and the field prefix', async () => {
      const bar = {
        hits: { total: { value: 1 }, hits: [] },
        aggregations: { dirname: { buckets: [{ key: '/home/foo/bar', doc_count: 1 }] }, total_directories: { value: 1 } }
      }
      searchSpy.mockResolvedValueOnce(bar).mockResolvedValueOnce(bar)
      const wrapper = mountTree({ indices: ['a.entities'], fieldPrefix: 'sourceDocuments.', openPaths: ['/home/foo/bar'], noFold: true })
      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()
      const [nested] = wrapper.findAllComponents(PathTree)
      expect(nested.props('indices')).toEqual(['a.entities'])
      expect(nested.props('fieldPrefix')).toBe('sourceDocuments.')
      wrapper.unmount()
    })

    it('keeps the plain fields and the project indices by default', async () => {
      const { index, body } = await firstSearchCall({ projects: ['a'] })
      const query = JSON.stringify(body.query)
      expect(index).toBe('a')
      expect(query).toContain('"term":{"dirname.tree":"/home/foo"}')
      expect(query).toContain('"match":{"type":"Document"}')
      expect(body.aggs.dirname.terms.field).toBe('dirname.tree')
    })
  })

  describe('directory_paths aggregation', () => {
    const { index } = esConnectionHelper.build()
    let core, searchSpy

    beforeEach(() => {
      core = CoreSetup.init().useAll()
      core.config.set('dataDir', '/home/foo')
      api.tree.mockClear()
      api.tree.mockResolvedValue(HOME_TREE)
      searchSpy = vi.spyOn(api.elasticsearch, 'search').mockResolvedValue({
        hits: { total: { value: 0 }, hits: [] },
        aggregations: {
          total_directories: { value: 1 },
          total_size: { value: 0 },
          dirname: { buckets: [] },
          directory_paths: { buckets: [] }
        }
      })
    })

    afterEach(() => {
      searchSpy.mockRestore()
    })

    it('requests a keys-only directory_paths terms agg on the exact dirname field', async () => {
      const wrapper = mount(PathTree, {
        props: { projects: [index], path: '/home/foo', noDocuments: true },
        global: { plugins: core.plugins, renderStubDefaultSlot: true }
      })

      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const { body } = searchSpy.mock.calls[0][0]
      expect(body.aggs).toHaveProperty('directory_paths')
      expect(body.aggs.directory_paths.terms.field).toBe('dirname')
      expect(body.aggs.directory_paths.terms.size).toBe(10000)
      // keys only: no metric/bucket sub-aggregations
      expect(body.aggs.directory_paths.aggs).toBeUndefined()
    })

    it('no longer requests a per-bucket cardinality sub-aggregation', async () => {
      const wrapper = mount(PathTree, {
        props: { projects: [index], path: '/home/foo', noDocuments: true },
        global: { plugins: core.plugins, renderStubDefaultSlot: true }
      })

      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const { body } = searchSpy.mock.calls[0][0]
      expect(body.aggs.dirname.aggs).not.toHaveProperty('directories')
    })

    it('skips the directory_paths agg when neither folding nor stats need it', async () => {
      const wrapper = mount(PathTree, {
        props: { projects: [index], path: '/home/foo', noDocuments: true, noFold: true, noStats: true },
        global: { plugins: core.plugins, renderStubDefaultSlot: true }
      })

      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const { body } = searchSpy.mock.calls[0][0]
      expect(body.aggs).not.toHaveProperty('directory_paths')
    })

    it('keeps the directory_paths agg for the stats when folding is off', async () => {
      const wrapper = mount(PathTree, {
        props: { projects: [index], path: '/home/foo', noDocuments: true, noFold: true },
        global: { plugins: core.plugins, renderStubDefaultSlot: true }
      })

      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const { body } = searchSpy.mock.calls[0][0]
      expect(body.aggs).toHaveProperty('directory_paths')
    })
  })

  describe('folded directory chains', () => {
    const { index, es } = esConnectionHelper.build()
    let core, wrapper

    function mountAtHome(props = {}) {
      wrapper = mount(PathTree, {
        props: {
          projects: [index],
          path: '/home/foo',
          noTree: true,
          noDocuments: true,
          // Without this, a still-running load from the immediate `path` watcher
          // swaps the entries for the loading placeholder and the assertions see nothing.
          noPlaceholder: true,
          ...props
        },
        global: {
          plugins: core.plugins,
          renderStubDefaultSlot: true
        }
      })
      return wrapper
    }

    beforeEach(() => {
      core = CoreSetup.init().useAll()
      core.config.set('dataDir', '/home/foo')
      api.tree.mockClear()
      api.tree.mockResolvedValue(HOME_TREE)
    })

    // A left-over tree reacts to the next test's CoreSetup.init() and fetches again,
    // which lands on a deleted index once this block is over.
    afterEach(() => {
      wrapper?.unmount()
      wrapper = null
    })

    it('renders a chain of single-child directories as one entry', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/data/docs/a/b/c/doc_01').withIndex(index).count(2))
        .commit()

      mountAtHome()
      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const names = wrapper.findAll('.path-tree-view-entry-name__value').map(name => name.text())
      expect(names).toEqual(['foo', 'data/docs/a/b/c'])
    })

    it('keeps every directory level when folding is off', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/data/docs/a/b/c/doc_01').withIndex(index).count(2))
        .commit()

      mountAtHome({ noFold: true })
      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const names = wrapper.findAll('.path-tree-view-entry-name__value').map(name => name.text())
      expect(names).toEqual(['foo', 'data'])
    })

    it('stops folding where the chain branches', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/data/docs/a/doc_01').withIndex(index).count(2))
        .commit()
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/data/docs/b/doc_02').withIndex(index).count(2))
        .commit()

      mountAtHome()
      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const names = wrapper.findAll('.path-tree-view-entry-name__value').map(name => name.text())
      expect(names).toEqual(['foo', 'data/docs'])
    })

    it('stops folding on a directory holding documents directly', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/data/doc_01').withIndex(index).count(2))
        .commit()
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/data/docs/a/doc_02').withIndex(index).count(2))
        .commit()

      mountAtHome()
      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const names = wrapper.findAll('.path-tree-view-entry-name__value').map(name => name.text())
      expect(names).toEqual(['foo', 'data'])
    })

    it('folds chains inside an expanded directory, not only at the root of the tree', async () => {
      // /home/foo/bar branches, so it doesn't fold. One of its children is a chain.
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/bar/deep/a/b/doc_01').withIndex(index).count(2))
        .commit()
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/bar/other/doc_02').withIndex(index).count(2))
        .commit()

      mountAtHome({ openPaths: ['/home/foo/bar'] })
      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      // The nested PathTree rendered for /home/foo/bar mounts after its parent and runs
      // its own Elasticsearch round trip, so wait for it rather than a single flush.
      await vi.waitFor(() => {
        const names = wrapper.findAll('.path-tree-view-entry-name__value').map(name => name.text())
        // The nested level runs its own directory_paths aggregation, so the chain
        // deep -> a -> b is folded one level down too.
        expect(names).toEqual(['foo', 'bar', 'deep/a/b', 'other'])
      }, { timeout: 5000 })
    })

    it('gives the folded entry the deepest real directory path', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('/home/foo/data/docs/a/b/c/doc_01').withIndex(index).count(2))
        .commit()

      mountAtHome()
      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const paths = wrapper.findAllComponents(PathTreeViewEntry).map(entry => entry.props('path'))
      expect(paths).toEqual(['/home/foo', '/home/foo/data/docs/a/b/c'])
    })
  })

  describe('folded directory chains on Windows', () => {
    const { index, es } = esConnectionHelper.build('spec', true)
    let core, wrapper

    beforeEach(() => {
      core = CoreSetup.init().useAll()
      core.config.set('dataDir', 'C:\\home\\foo')
      core.config.set('pathSeparator', '\\')
      api.tree.mockClear()
      api.tree.mockResolvedValue(HOME_TREE_WIN)
    })

    afterEach(() => {
      wrapper?.unmount()
      wrapper = null
    })

    it('renders a chain of single-child directories as one entry', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('C:\\home\\foo\\data\\docs\\a\\doc_01').withIndex(index).count(2))
        .commit()

      wrapper = mount(PathTree, {
        props: {
          projects: [index],
          path: 'C:\\home\\foo',
          noTree: true,
          noDocuments: true,
          noPlaceholder: true
        },
        global: {
          plugins: core.plugins,
          renderStubDefaultSlot: true
        }
      })

      await wrapper.vm.loadData({ clearPages: true })
      await flushPromises()

      const names = wrapper.findAll('.path-tree-view-entry-name__value').map(name => name.text())
      expect(names).toEqual(['foo', 'data\\docs\\a'])
    })
  })

  describe('Windows', () => {
    const { index, es } = esConnectionHelper.build('spec', true)
    let wrapper, core, searchStore

    beforeEach(() => {
      core = CoreSetup.init().useAll()
      searchStore = useSearchStore()
      searchStore.setIndex(index)
      core.config.set('dataDir', 'C:\\home\\foo')
      core.config.set('pathSeparator', '\\')

      api.tree.mockClear()
      api.tree.mockResolvedValue(HOME_TREE_WIN)

      wrapper = mount(PathTree, {
        props: {
          projects: [index],
          path: 'C:\\home\\foo',
          count: true,
          nested: true,
          infiniteScroll: false,
          noDocuments: true
        },
        global: {
          plugins: core.plugins,
          renderStubDefaultSlot: true
        }
      })
    })

    it('should be a display a correct basename on windows', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('C:\\home\\foo\\bar\\doc_01').withIndex(index).count(5))
        .commit()
      await letData(es)
        .have(new IndexedDocuments().setBaseName('C:\\home\\foo\\baz\\doc_02').withIndex(index).count(5))
        .commit()
      await wrapper.vm.loadData({ clearPages: true })

      expect(wrapper.findAll('.path-tree-view-entry-name__value').at(0).text()).toBe('foo')
      expect(wrapper.findAll('.path-tree-view-entry-name__value').at(1).text()).toBe('bar')
      expect(wrapper.findAll('.path-tree-view-entry-name__value').at(2).text()).toBe('baz')
      expect(wrapper.findAll('.path-tree-view-entry-name__value').at(3).text()).toBe('01FOO')
    })

    it('should display 3 directories including one from the tree on windows', async () => {
      await letData(es)
        .have(new IndexedDocuments().setBaseName('C:\\home\\foo\\bar\\doc_01').withIndex(index).count(5))
        .commit()
      await letData(es)
        .have(new IndexedDocuments().setBaseName('C:\\home\\foo\\baz\\doc_02').withIndex(index).count(5))
        .commit()
      await wrapper.vm.loadData({ clearPages: true })

      expect(wrapper.find('.path-tree-view-entry-stats-documents').exists()).toBeTruthy()
      expect(wrapper.find('.path-tree-view-entry-stats-documents').text()).toBe('10')
      expect(wrapper.findAll('.path-tree-view-entry')).toHaveLength(4)
    })
  })
})
