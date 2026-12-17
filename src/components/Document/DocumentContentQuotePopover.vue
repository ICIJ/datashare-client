<script setup>
import { computed, ref, shallowRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useEventListener } from '@vueuse/core'
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/vue'
import { HapticCopy } from '@icij/murmur'

import { useLockedFiltersStore } from '@/store/modules'
import { lockedFiltersQuery, normalizeQuote, quoteHtml, quotePlain, quoteSearchQuery } from '@/utils/quote'

const props = defineProps({
  document: {
    type: Object,
    required: true
  },
  container: {
    type: Object,
    default: null
  }
})

const BODY_SELECTOR = '.document-content__body:not(.document-content__body--no-content)'

const { t } = useI18n()
const router = useRouter()
const lockedFiltersStore = useLockedFiltersStore()

const quote = ref(null)
const copyStatus = ref(null)
const reference = shallowRef(null)
const floating = useTemplateRef('floating')

const { floatingStyles } = useFloating(reference, floating, {
  strategy: 'fixed',
  placement: 'top',
  whileElementsMounted: autoUpdate,
  middleware: [offset(8), flip(), shift({ padding: 8 })]
})

const searchHref = computed(() => {
  const q = quoteSearchQuery(quote.value)
  const locks = lockedFiltersQuery(lockedFiltersStore.entries)
  const query = { q, indices: props.document.index, ...locks }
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

function closestBody(node) {
  const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement
  return element?.closest(BODY_SELECTOR) ?? null
}

// A triple-click on the last paragraph ends the range at offset 0 of the next
// block, outside the body: keep it when clamping to the body loses no text.
function rangeWithinBody(range, body) {
  if (body.contains(range.endContainer)) {
    return range
  }
  const clamped = range.cloneRange()
  clamped.setEnd(body, body.childNodes.length)
  const clampedQuote = normalizeQuote(clamped.toString())
  const selectedQuote = normalizeQuote(range.toString())
  return clampedQuote === selectedQuote ? clamped : null
}

function readQuoteRange() {
  const selection = window.getSelection()
  if (!props.container || !selection?.rangeCount || selection.isCollapsed) {
    return null
  }
  const selected = selection.getRangeAt(0)
  const body = closestBody(selected.startContainer)
  if (!body || body.closest('.document-content') !== props.container) {
    return null
  }
  const range = rangeWithinBody(selected, body)
  if (!range) {
    return null
  }
  const text = range.toString()
  const quote = normalizeQuote(text)
  if (!quote) {
    return null
  }
  return { range, body, quote }
}

function show() {
  const match = readQuoteRange()
  if (!match) {
    quote.value = null
    return
  }
  reference.value = {
    getBoundingClientRect: () => match.range.getBoundingClientRect(),
    contextElement: match.body
  }
  quote.value = match.quote
}

function showUnlessEscape(event) {
  if (event.key === 'Escape') {
    quote.value = null
    return
  }
  show()
}

function hideWhenGone() {
  const selection = window.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) {
    quote.value = null
  }
}

useEventListener(window.document, 'pointerup', show)
useEventListener(window.document, 'keyup', showUnlessEscape)
useEventListener(window.document, 'selectionchange', hideWhenGone)
</script>

<template>
  <div
    v-if="quote"
    ref="floating"
    class="document-content-quote-popover"
    :style="floatingStyles"
    @mousedown.prevent
  >
    <b-button
      v-b-tooltip.hover.top.body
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
      v-b-tooltip.hover.top.body="copyTooltip"
      html
      :text="copyHtml"
      :plain="copyPlain"
      :label="t('documentContentQuotePopover.copy')"
      hide-label
      no-tooltip
      :variant="null"
      class="document-content-quote-popover__button"
      @success="copyStatus = 'succeed'"
      @error="copyStatus = 'failed'"
      @hide-clipboard-tooltip="copyStatus = null"
    />
  </div>
</template>

<style lang="scss" scoped>
.document-content-quote-popover {
  z-index: $zindex-popover;
  display: flex;
  padding: $spacer * 0.25;
  background: var(--bs-action-bg-subtle);
  border: 1px solid var(--bs-action-border-subtle);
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
