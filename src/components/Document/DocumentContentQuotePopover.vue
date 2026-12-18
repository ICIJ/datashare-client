<script setup>
import { computed, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { autoUpdate, flip, hide, offset, shift, useFloating } from '@floating-ui/vue'
import { HapticCopy } from '@icij/murmur'

import { useQuoteSelection } from '@/composables/useQuoteSelection'
import { useLockedFiltersStore, useSearchStore } from '@/store/modules'
import { quoteHtml, quotePlain, quoteSearchQuery } from '@/utils/quote'

const props = defineProps({
  document: {
    type: Object,
    required: true
  },
  /**
   * The `.document-content` root element. Only selections inside its
   * `.document-content__body` show the bar.
   */
  container: {
    type: Object,
    default: null
  }
})

const POPOVER_GAP = 8

const { t } = useI18n()
const router = useRouter()
const searchStore = useSearchStore.disposable()
const lockedFiltersStore = useLockedFiltersStore()

const isVisible = () => !isReferenceHidden.value
const { quote, reference, isTouch } = useQuoteSelection(() => props.container, { isVisible })
const copyStatus = shallowRef(null)
const floating = useTemplateRef('floating')

// Below the selection on touch, so the bar does not cover the native selection menu.
const placement = computed(() => (isTouch.value ? 'bottom' : 'top'))

const { floatingStyles, middlewareData } = useFloating(reference, floating, {
  strategy: 'fixed',
  placement,
  whileElementsMounted: autoUpdate,
  middleware: [offset(POPOVER_GAP), flip(), shift({ padding: POPOVER_GAP }), hide()]
})

const isReferenceHidden = computed(() => middlewareData.value.hide?.referenceHidden ?? false)

const popoverStyle = computed(() => {
  const visibility = isReferenceHidden.value ? 'hidden' : 'visible'
  return { ...floatingStyles.value, visibility }
})

const searchSources = [quote, () => props.document.index, () => lockedFiltersStore.entries]

watch(searchSources, ([value]) => {
  if (!value) {
    return
  }
  searchStore.setIndex(props.document.index)
  searchStore.setQuery(quoteSearchQuery(value))
  searchStore.resetFilterValuesPreservingLocks()
}, { deep: true })

function focusBodyIfBarHasFocus(value) {
  const hasFocus = floating.value?.contains(window.document.activeElement)
  if (value || !hasFocus) {
    return
  }
  const body = props.container?.querySelector('.document-content__body')
  body?.focus({ preventScroll: true })
}

// Before the bar unmounts, so a focused button does not send the focus back to the page.
watch(quote, focusBodyIfBarHasFocus, { flush: 'pre' })

const searchHref = computed(() => {
  const query = searchStore.toBaseRouteQuery
  return router.resolve({ name: 'search', query }).href
})

const permalink = computed(() => {
  const params = props.document.routerParams
  const route = router.resolve({ name: 'document-standalone', params })
  const url = new URL(route.href, window.location.href)
  return url.href
})

const copyHtml = computed(() => quoteHtml(quote.value, permalink.value))
const copyPlain = computed(() => quotePlain(quote.value, permalink.value))

const copyTooltip = computed(() => {
  const key = copyStatus.value ? `haptic-copy.tooltip.${copyStatus.value}` : 'documentContentQuotePopover.copy'
  return { title: t(key) }
})

const copyStatusText = computed(() => {
  if (!copyStatus.value) {
    return ''
  }
  return t(`haptic-copy.tooltip.${copyStatus.value}`)
})

function onCopySuccess() {
  copyStatus.value = 'succeed'
}

function onCopyError() {
  copyStatus.value = 'failed'
}

function onCopyTooltipHide() {
  copyStatus.value = null
}
</script>

<template>
  <div
    v-if="quote"
    ref="floating"
    class="document-content-quote-popover"
    role="toolbar"
    :aria-label="t('documentContentQuotePopover.label')"
    :style="popoverStyle"
    @mousedown.prevent
  >
    <b-button
      v-b-tooltip.hover.focus.top.body
      :title="t('documentContentQuotePopover.search')"
      :aria-label="t('documentContentQuotePopover.search')"
      :variant="null"
      class="document-content-quote-popover__button"
      target="_blank"
      rel="noopener"
      :href="searchHref"
    >
      <i-ph-magnifying-glass />
    </b-button>
    <haptic-copy
      v-b-tooltip.hover.focus.top.body="copyTooltip"
      html
      :text="copyHtml"
      :plain="copyPlain"
      :label="t('documentContentQuotePopover.copy')"
      hide-label
      no-tooltip
      :variant="null"
      class="document-content-quote-popover__button"
      @success="onCopySuccess"
      @error="onCopyError"
      @hide-clipboard-tooltip="onCopyTooltipHide"
    />
    <span
      class="visually-hidden"
      aria-live="polite"
    >{{ copyStatusText }}</span>
  </div>
</template>

<style lang="scss" scoped>
.document-content-quote-popover {
  z-index: $zindex-popover;
  display: flex;
  padding: $spacer * 0.25;
  background: var(--bs-action-bg-subtle);
  border: $border-width solid var(--bs-action-border-subtle);
  border-radius: $border-radius-lg;

  &__button {
    --bs-btn-color: var(--bs-action-text-emphasis);
    --bs-btn-bg: transparent;
    --bs-btn-border-color: transparent;
    --bs-btn-hover-color: var(--bs-white);
    --bs-btn-hover-bg: var(--bs-action);
    --bs-btn-hover-border-color: var(--bs-action);
    --bs-btn-active-color: var(--bs-white);
    --bs-btn-active-bg: var(--bs-action);
    --bs-btn-active-border-color: var(--bs-action);

    display: flex;
    align-items: center;
    justify-content: center;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    font-size: 1.25rem;
    border-radius: $border-radius-lg;
  }
}
</style>
