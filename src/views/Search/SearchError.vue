<script setup>
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'

import searchError from '@/assets/images/illustrations/app-modal-alert-naming-light.svg'
import searchErrorDark from '@/assets/images/illustrations/app-modal-alert-naming-dark.svg'
import ButtonIcon from '@/components/Button/ButtonIcon'
import EmptyState from '@/components/EmptyState/EmptyState'
import ErrorTroubleshooting from '@/views/Error/ErrorTroubleshooting'
import { useSigninUrl } from '@/composables/useAuth'
import { useCore } from '@/composables/useCore'
import { useTroubleshootingDetails } from '@/composables/useTroubleshootingDetails'
import { SEARCH_ERROR_ACTION, SEARCH_ERROR_KIND } from '@/enums/searchErrorKinds'
import { bodyError, searchErrorKind } from '@/utils/searchErrorKind'

const ACTIONS = Object.freeze({
  [SEARCH_ERROR_KIND.CSRF]: SEARCH_ERROR_ACTION.RELOAD,
  [SEARCH_ERROR_KIND.SESSION]: SEARCH_ERROR_ACTION.LOGIN,
  [SEARCH_ERROR_KIND.NETWORK]: SEARCH_ERROR_ACTION.RETRY,
  [SEARCH_ERROR_KIND.TIMEOUT]: SEARCH_ERROR_ACTION.RETRY
})

const props = defineProps({
  /**
   * The error the search failed with.
   */
  error: {
    type: [Object, Error],
    default: null
  },
  /**
   * The query that failed, listed in the troubleshooting details.
   */
  query: {
    type: String,
    default: null
  },
  /**
   * The server version, listed in the troubleshooting details.
   */
  serverVersion: {
    type: String,
    default: null
  }
})

const emit = defineEmits(['retry'])

const { t } = useI18n()
const core = useCore()
const signinUrl = useSigninUrl()
const error = toRef(props, 'error')

const kind = computed(() => searchErrorKind(error.value))
// The browser prompts for basic auth credentials again on reload, and has no sign-in page to link to.
const isBasicAuth = computed(() => core.config.get('auth') === 'basic')
const actionFor = (kind) => {
  if (kind === SEARCH_ERROR_KIND.SESSION && isBasicAuth.value) {
    return SEARCH_ERROR_ACTION.RELOAD
  }
  return ACTIONS[kind]
}
const action = computed(() => actionFor(kind.value))
const actionHref = computed(() => (action.value === SEARCH_ERROR_ACTION.LOGIN ? signinUrl.value : undefined))

const errorMessage = () => {
  const backendReason = bodyError(error.value)
  return backendReason || (error.value?.message ?? String(error.value))
}

const { rows, text } = useTroubleshootingDetails({
  code: () => error.value?.status,
  message: errorMessage,
  reason: kind,
  details: () => ({ Query: props.query }),
  server: () => props.serverVersion
})

const runAction = () => {
  if (action.value === SEARCH_ERROR_ACTION.RELOAD) {
    window.location.reload()
  }
  if (action.value === SEARCH_ERROR_ACTION.RETRY) {
    emit('retry')
  }
}
</script>

<template>
  <div class="search-error">
    <empty-state
      :image="searchError"
      :image-dark="searchErrorDark"
      :label="t(`search.errors.${kind}`, { status: error?.status })"
    />
    <div
      v-if="action"
      class="search-error__actions"
    >
      <button-icon
        class="search-error__action"
        variant="outline-primary"
        :href="actionHref"
        @click="runAction"
      >
        {{ t(`search.errors.actions.${action}`) }}
      </button-icon>
    </div>
    <error-troubleshooting
      :rows="rows"
      :text="text"
    />
  </div>
</template>

<style lang="scss" scoped>
.search-error {
  display: flex;
  flex-direction: column;
  gap: $spacer;
  max-width: 500px;
  margin: 0 auto;

  &__actions {
    display: flex;
    justify-content: center;
  }

  :deep(.error__details) {
    justify-content: center;
  }
}
</style>
