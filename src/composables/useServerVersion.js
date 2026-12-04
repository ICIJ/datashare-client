import { onMounted, ref } from 'vue'

import { apiInstance as api } from '@/api/apiInstance'

let serverVersionPromise = null

/**
 * Fetches the server version once for every caller.
 * @returns {Ref<string|null>}
 */
export function useServerVersion() {
  const serverVersion = ref(null)

  const fetchServerVersion = async () => {
    try {
      serverVersionPromise ??= api.getVersionSilently()
      const version = await serverVersionPromise
      serverVersion.value = version['git.tag'] || version['git.build.version']
    }
    catch {
      serverVersionPromise = null
      // The backend may be the very thing that failed: callers stay useful without its version.
    }
  }

  onMounted(fetchServerVersion)

  return serverVersion
}
