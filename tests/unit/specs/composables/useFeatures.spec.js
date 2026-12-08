import useFeatures from '@/composables/useFeatures'

let config = {}

vi.mock('@/composables/useCore', () => ({
  useCore: vi.fn(() => ({
    config: { get: (key, defaultValue) => config[key] ?? defaultValue }
  }))
}))

describe('useFeatures', () => {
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
