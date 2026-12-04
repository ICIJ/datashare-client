import { computed, toValue } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { parseUserAgent } from '@/utils/userAgent'
import { useCore } from '@/composables/useCore'

const hasValue = ([, value]) => value !== null && value !== undefined && value !== ''
const toLine = ([name, value]) => `${name}: ${value}`

/**
 * Collects what a user should send along with an error report: the error
 * itself, where it happened, who saw it and which versions were running.
 * @param {object} error
 * @param {MaybeRefOrGetter<number|null>} error.code - HTTP status code.
 * @param {MaybeRefOrGetter<string|null>} error.message - Error message.
 * @param {MaybeRefOrGetter<string|null>} error.reason - Known error case.
 * @param {MaybeRefOrGetter<object>} error.details - Extra context listed as is.
 * @param {MaybeRefOrGetter<string|null>} error.server - Server version.
 * @returns {{ rows: ComputedRef<Array>, text: ComputedRef<string> }}
 */
export function useTroubleshootingDetails({ code, message, reason, details, server }) {
  const route = useRoute()
  const router = useRouter()
  const core = useCore()

  const occurredAt = new Date().toISOString()
  const clientHash = import.meta.env.VITE_GIT_HASH ?? ''
  const { browser, os } = parseUserAgent(navigator.userAgent)

  const fullUrl = computed(() => {
    if (!route) {
      return null
    }
    const { href } = router.resolve(route.fullPath)
    const url = new URL(href, window.location.href)
    return url.href
  })

  const entries = computed(() => ({
    Code: toValue(code),
    Error: toValue(message),
    Reason: toValue(reason),
    URL: fullUrl.value,
    ...toValue(details),
    Date: occurredAt,
    User: core.auth.me.value,
    Browser: browser,
    OS: os,
    Client: clientHash.substring(0, 7),
    Server: toValue(server)
  }))

  const rows = computed(() => {
    const allRows = Object.entries(entries.value)
    return allRows.filter(hasValue)
  })

  const text = computed(() => {
    const lines = rows.value.map(toLine)
    return lines.join('\n')
  })

  return { rows, text }
}
