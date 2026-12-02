import { projectComparator, projectDisplayLabel, toProjectList } from '@/utils/projects'

describe('projects', () => {
  describe('toProjectList', () => {
    it('should wrap a bare project name into a list', () => {
      expect(toProjectList('local-datashare')).toEqual(['local-datashare'])
    })

    it('should wrap a project object into a list', () => {
      const project = { name: 'local-datashare' }
      expect(toProjectList(project)).toEqual([project])
    })

    it('should leave a list of project names untouched', () => {
      expect(toProjectList(['foo', 'bar'])).toEqual(['foo', 'bar'])
    })

    it('should return an empty list for undefined', () => {
      expect(toProjectList(undefined)).toEqual([])
    })

    it('should return an empty list for null', () => {
      expect(toProjectList(null)).toEqual([])
    })

    // A task with a blank defaultProject must not surface as a nameless project,
    // and an empty string is not nullish so it needs its own guard.
    it('should return an empty list for an empty string', () => {
      expect(toProjectList('')).toEqual([])
    })

    // Task lists build their project list positionally, as in [item.args?.defaultProject],
    // so a missing project arrives as a hole in an otherwise valid list.
    it('should drop missing entries from a list', () => {
      expect(toProjectList([undefined])).toEqual([])
      expect(toProjectList(['foo', undefined, ''])).toEqual(['foo'])
    })
  })

  describe('projectDisplayLabel', () => {
    const core = { findProject: name => [{ name: 'p-42', label: 'Panama Papers' }].find(p => p.name === name) }

    it('uses the label of a configured project', () => {
      expect(projectDisplayLabel('p-42', core)).toBe('Panama Papers')
    })

    it('falls back to the name in title case without a label', () => {
      expect(projectDisplayLabel('local-datashare', core)).toBe('Local Datashare')
      expect(projectDisplayLabel({ name: 'my-project' }, core)).toBe('My Project')
    })
  })

  describe('projectComparator', () => {
    const namesOf = projects => projects.map(({ name }) => name)

    it('orders by label, falling back to the title-cased name', () => {
      const projects = [{ name: 'zz', label: 'beta' }, { name: 'mm', label: 'Ecole' }, { name: 'alpha-docs' }, { name: 'b2', label: 'Ébène' }]
      expect(namesOf(projects.sort(projectComparator('en')))).toEqual(['alpha-docs', 'zz', 'b2', 'mm'])
    })

    it('follows the collation rules of the given locale', () => {
      const projects = [{ name: 'sh', label: '上海' }, { name: 'bj', label: '北京' }]
      expect(namesOf([...projects].sort(projectComparator('zh')))).toEqual(['bj', 'sh'])
      expect(namesOf([...projects].sort(projectComparator('en')))).toEqual(['sh', 'bj'])
    })

    it('breaks ties between identical labels by name', () => {
      const projects = [{ name: 'b', label: 'Same' }, { name: 'a', label: 'Same' }]
      expect(namesOf(projects.sort(projectComparator('en')))).toEqual(['a', 'b'])
    })

    it('reads each project display label only once per sort', () => {
      let reads = 0
      const projects = Array.from({ length: 100 }, (_, i) => ({
        name: `p-${i}`,
        get label() {
          reads++
          return `Label ${(i * 37) % 100}`
        }
      }))
      projects.sort(projectComparator('en'))
      expect(reads).toBe(100)
    })

    it('does not throw on a locale Intl does not know', () => {
      expect(() => [{ name: 'a' }, { name: 'b' }].sort(projectComparator('ach'))).not.toThrow()
    })
  })
})
