import { ENTITY_TRAIL_MAX, extendEntityTrail, readEntityTrail } from '@/utils/entityTrail'

describe('entityTrail', () => {
  describe('readEntityTrail', () => {
    it('reads one entry', () => {
      expect(readEntityTrail({ from: 'a/1' })).toEqual([{ project: 'a', id: '1' }])
    })

    it('reads the entries oldest first, an id keeping its own slashes', () => {
      expect(readEntityTrail({ from: ['a/1', 'b/x/2'] })).toEqual([{ project: 'a', id: '1' }, { project: 'b', id: 'x/2' }])
    })

    it('ignores the values that do not name a project and an id', () => {
      expect(readEntityTrail({ from: ['nope', '/1', 'a/', '', 'a/1'] })).toEqual([{ project: 'a', id: '1' }])
    })

    it('reads no trail without the key', () => {
      expect(readEntityTrail({})).toEqual([])
    })
  })

  describe('extendEntityTrail', () => {
    it('starts a trail', () => {
      expect(extendEntityTrail({}, { project: 'a', id: '1' })).toEqual(['a/1'])
    })

    it('adds the entity at the end', () => {
      expect(extendEntityTrail({ from: 'a/1' }, { project: 'b', id: '2' })).toEqual(['a/1', 'b/2'])
    })

    it('keeps the trail as it is without an entity', () => {
      expect(extendEntityTrail({ from: 'a/1' }, {})).toEqual(['a/1'])
    })

    it('drops the oldest entry past the maximum', () => {
      const from = Array.from({ length: ENTITY_TRAIL_MAX }, (_, i) => `a/${i}`)
      const trail = extendEntityTrail({ from }, { project: 'b', id: 'new' })
      expect(trail).toHaveLength(ENTITY_TRAIL_MAX)
      expect(trail[0]).toBe('a/1')
      expect(trail.at(-1)).toBe('b/new')
    })
  })
})
