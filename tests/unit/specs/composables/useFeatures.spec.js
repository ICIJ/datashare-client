import useFeatures from '@/composables/useFeatures'

let config = {}

vi.mock('@/composables/useCore', () => ({
  useCore: vi.fn(() => ({
    config: { get: (key, defaultValue) => config[key] ?? defaultValue }
  }))
}))

describe('useFeatures', () => {
  describe('hasFeature', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
      config = {}
    })

    it('is off when the feature is not configured', () => {
      expect(useFeatures().hasFeature('foo')).toBe(false)
    })

    it.each([0, '0', 'false', null])('is off when viteFeatureFoo is %s', (value) => {
      config = { viteFeatureFoo: value }
      expect(useFeatures().hasFeature('foo')).toBe(false)
    })

    it.each(['1', 'true', 1, true])('is on when viteFeatureFoo is %s', (value) => {
      config = { viteFeatureFoo: value }
      expect(useFeatures().hasFeature('foo')).toBe(true)
    })

    it('reads a multi-word feature from its camel-cased config key', () => {
      config = { viteFeatureFooBar: 'true' }
      expect(useFeatures().hasFeature('foo_bar')).toBe(true)
    })

    it('is on when VITE_FEATURE_FOO is set, whatever the config', () => {
      vi.stubEnv('VITE_FEATURE_FOO', 'true')
      config = { viteFeatureFoo: 'false' }
      expect(useFeatures().hasFeature('foo')).toBe(true)
    })

    it('falls back to the config when VITE_FEATURE_FOO is empty', () => {
      vi.stubEnv('VITE_FEATURE_FOO', '')
      config = { viteFeatureFoo: 'false' }
      expect(useFeatures().hasFeature('foo')).toBe(false)
    })
  })

  describe('isExperimental', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
      config = {}
    })

    it.each([undefined, null, '', 'false', 'FALSE', '0', 0, false])('is off for %s', (value) => {
      config = { experimental: value }
      expect(useFeatures().isExperimental()).toBe(false)
    })

    it.each(['true', 'TRUE', true])('is on for %s', (value) => {
      config = { experimental: value }
      expect(useFeatures().isExperimental()).toBe(true)
    })

    it('is on when VITE_FEATURE_EXPERIMENTAL is true, whatever the config', () => {
      vi.stubEnv('VITE_FEATURE_EXPERIMENTAL', 'true')
      config = { experimental: 'false' }
      expect(useFeatures().isExperimental()).toBe(true)
    })
  })
})
