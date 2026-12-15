<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { Api } from '@/api'
import { ERROR_REASONS } from '@/enums/errorReasons'
import ButtonIcon from '@/components/Button/ButtonIcon'
import VersionNumber from '@/components/VersionNumber'
import ErrorLinks from '@/views/Error/ErrorLinks'
import ErrorTroubleshooting from '@/views/Error/ErrorTroubleshooting'
import { useAuth } from '@/composables/useAuth'
import { useMode } from '@/composables/useMode'
import { useServerVersion } from '@/composables/useServerVersion'
import { useTroubleshootingDetails } from '@/composables/useTroubleshootingDetails'
import IPhArrowClockwise from '~icons/ph/arrow-clockwise'
import IPhArrowLeft from '~icons/ph/arrow-left'
import IPhSignOut from '~icons/ph/sign-out'
import IPhSmileySad from '~icons/ph/smiley-sad'

const props = defineProps({
  /**
   * An Error object or the error message directly.
   */
  error: {
    type: [String, Error],
    default: null
  },
  /**
   * Title of the error page.
   */
  title: {
    type: String,
    default: null
  },
  /**
   * Description (below the title) of the error page.
   */
  description: {
    type: String,
    default: null
  },
  /**
   * HTTP error code (if appliable).
   */
  code: {
    type: Number,
    default: null
  },
  /**
   * Known error case (e.g. notFound, forbidden, document) that sets the text and the background.
   */
  reason: {
    type: String,
    default: null
  },
  /**
   * Extra context (e.g. the requested document) listed in the troubleshooting details.
   */
  details: {
    type: Object,
    default: () => ({})
  }
})

const { t } = useI18n()
const { isAuthenticated, isUsernameUnavailable } = useAuth()
const { isServer } = useMode()
const router = useRouter()
const route = useRoute()

const errorMessage = computed(() => {
  return props.error instanceof Error ? props.error.message : props.error
})

const resolvedReason = computed(() => {
  if (props.reason) {
    return props.reason
  }
  return props.title || props.error ? null : 'notFound'
})

const errorCase = computed(() => {
  const key = resolvedReason.value
  return Object.hasOwn(ERROR_REASONS, key) ? ERROR_REASONS[key] : null
})
const resolvedCode = computed(() => {
  if (errorCase.value?.hidesCode) {
    return null
  }
  return errorCase.value?.code ?? props.code
})

const label = computed(() => {
  const parts = []
  if (resolvedCode.value) {
    parts.push(t('error.code', { code: resolvedCode.value }))
  }
  if (errorCase.value) {
    parts.push(t(`error.reasons.${resolvedReason.value}.label`))
  }
  return parts.length ? parts.join(' · ') : t('error.label')
})

const caseTitle = computed(() => errorCase.value ? t(`error.reasons.${resolvedReason.value}.title`) : null)
const caseCause = computed(() => errorCase.value ? t(`error.reasons.${resolvedReason.value}.cause`) : null)

const heading = computed(() => props.title || caseTitle.value || errorMessage.value || t('error.title'))
const cause = computed(() => props.description || caseCause.value || t('error.description'))

const fallbackCase = { retry: true, back: true }
const actionsCase = computed(() => errorCase.value ?? fallbackCase)

const logoutLink = Api.getFullUrl(import.meta.env.VITE_DS_AUTH_SIGNOUT)

// A guard redirect triggered by a URL change keeps the source URL in history,
// so going back to it would only redirect here again.
const backRedirectsHere = (previousPath) => {
  return route.redirectedFrom?.fullPath === previousPath
}

// The previous page can be a URL that redirects to the missing document (e.g. `/d/` to `/ds/`),
// so going back would only reopen this error page.
const backReopensMissingDocument = (previousPath) => {
  const { index, id } = router.resolve(previousPath).params
  return Boolean(id) && index === props.details?.index && id === props.details?.id
}

// history.state is not reactive: reading the route first re-evaluates it on each error URL.
const canGoBack = computed(() => {
  const previousPath = route.fullPath && router.options.history.state.back
  if (!previousPath) {
    return false
  }
  return !backRedirectsHere(previousPath) && !backReopensMissingDocument(previousPath)
})

const showsRetry = computed(() => Boolean(actionsCase.value.retry))
const showsBack = computed(() => Boolean(actionsCase.value.back))
// When the server cannot tell who the user is, offer to log out rather than hide it from a signed-in user.
const mayBeAuthenticated = computed(() => isAuthenticated.value || isUsernameUnavailable.value)
const showsLogout = computed(() => Boolean(actionsCase.value.logout) && isServer.value && mayBeAuthenticated.value)
const showsFooterLogout = computed(() => mayBeAuthenticated.value && !showsLogout.value)
const backVariant = computed(() => showsRetry.value ? 'outline-secondary' : 'outline-primary')

const retry = () => window.location.reload()

const goBack = () => {
  if (canGoBack.value) {
    return router.back()
  }
  return router.push({ name: 'project.list' })
}

const backgroundCode = computed(() => resolvedCode.value)
const backgroundIcon = computed(() => errorCase.value?.icon ?? IPhSmileySad)

const serverVersion = useServerVersion()

const { rows: troubleshootingRows, text: troubleshootingText } = useTroubleshootingDetails({
  code: () => props.code,
  message: errorMessage,
  reason: resolvedReason,
  details: () => props.details,
  server: serverVersion
})
</script>

<template>
  <div
    class="error d-flex flex-column"
    data-bs-theme="dark"
  >
    <div class="error__main">
      <div
        class="error__background"
        aria-hidden="true"
      >
        <template v-if="backgroundCode">
          {{ backgroundCode }}
        </template>
        <component
          :is="backgroundIcon"
          v-else
        />
      </div>
      <div class="error__container">
        <p class="error__label">
          {{ label }}
        </p>
        <h1 class="error__title">
          {{ heading }}
        </h1>
        <p class="error__cause lead">
          {{ cause }}
        </p>
        <div class="error__actions">
          <button-icon
            v-if="showsRetry"
            size="lg"
            class="error__actions__item--retry"
            variant="outline-primary"
            :icon-left="IPhArrowClockwise"
            @click="retry"
          >
            {{ t('error.actions.retry') }}
          </button-icon>
          <button-icon
            v-if="showsBack"
            size="lg"
            class="error__actions__item--back"
            :variant="backVariant"
            :icon-left="IPhArrowLeft"
            @click="goBack"
          >
            {{ t('error.actions.back') }}
          </button-icon>
          <button-icon
            v-if="showsLogout"
            size="lg"
            class="error__actions__item--logout"
            variant="outline-secondary"
            :icon-left="IPhSignOut"
            :href="logoutLink"
          >
            {{ t('error.logout') }}
          </button-icon>
        </div>
      </div>
    </div>
    <footer class="error__footer">
      <error-troubleshooting
        :rows="troubleshootingRows"
        :text="troubleshootingText"
      >
        <version-number tooltip-placement="top" />
      </error-troubleshooting>
      <error-links :is-authenticated="showsFooterLogout" />
    </footer>
  </div>
</template>

<style lang="scss" scoped>
.error {
  --error-gutter: #{$spacer * 1.5};

  position: relative;
  overflow: hidden;
  width: 100%;
  min-height: 100vh;
  background: var(--bs-dark);
  color: var(--bs-light);

  @include media-breakpoint-up(lg) {
    --error-gutter: 12vw;
  }

  &__main {
    position: relative;
    display: flex;
    flex-grow: 1;
    align-items: flex-start;
    padding: $spacer * 3 var(--error-gutter);

    @include media-breakpoint-up(md) {
      align-items: center;
    }
  }

  &__container {
    max-width: 960px;
  }

  &__label {
    margin-bottom: $spacer;
    font-size: $font-size-sm;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: rgba(var(--bs-light-rgb), 0.5);
  }

  &__title {
    margin-bottom: $spacer * 1.25;
    font-size: clamp(2rem, 2.6vw, 3rem);
    font-weight: 800;
    line-height: 1.1;
    letter-spacing: -0.02em;
  }

  &__cause {
    max-width: 36em;
    margin-bottom: $spacer * 2.5;
    color: rgba(var(--bs-light-rgb), 0.85);
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: $spacer * 0.75;

    .btn-lg {
      --bs-btn-font-size: #{$font-size-base};
      white-space: nowrap;

      @include media-breakpoint-down(sm) {
        flex: 1;
      }
    }
  }

  &__background {
    position: absolute;
    top: 0;
    bottom: 0;
    right: var(--error-gutter);
    display: flex;
    align-items: center;
    font-size: min(38vh, 14vw);
    font-weight: 800;
    line-height: 0.8;
    letter-spacing: -0.04em;
    opacity: 0.05;
    pointer-events: none;

    svg {
      max-height: 100%;
    }

    @include media-breakpoint-down(xxl) {
      display: none;
    }
  }

  &__footer {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: $spacer;
    margin: 0 var(--error-gutter) $spacer * 3;
    padding-top: $spacer * 1.25;
    border-top: 1px solid rgba(var(--bs-light-rgb), 0.1);
    color: rgba(var(--bs-light-rgb), 0.5);

    :deep(.error__details__collapse) {
      flex-basis: 100%;
    }
  }
}
</style>
