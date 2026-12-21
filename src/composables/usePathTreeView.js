import { computed } from 'vue'

import { useAppStore } from '@/store/modules'

const SETTINGS_VIEW = 'search'
const SETTINGS_NAME = 'pathTreeView'

/**
 * Persisted tree (nested) vs list view preference for the path filter. Tree is
 * the default. Stored globally under the `search` settings view so the
 * sidebar and the expanded modal always show the same view, mirroring
 * useContentTypeGroupedView.
 *
 * @returns {import('vue').WritableComputedRef<boolean>}
 */
export function usePathTreeView() {
  const appStore = useAppStore()

  return computed({
    get: () => appStore.getSettings(SETTINGS_VIEW, SETTINGS_NAME) ?? true,
    set: value => appStore.setSettings(SETTINGS_VIEW, SETTINGS_NAME, value)
  })
}
