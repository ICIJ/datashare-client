<script setup>
import { useI18n } from 'vue-i18n'

import IPhCaretLeft from '~icons/ph/caret-left'
import IPhCaretRight from '~icons/ph/caret-right'

import ItemSearchNavItem from './ItemSearchNavItem'

import { useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts'

const { disabledNext, disabledPrevious } = defineProps({
  disabledPrevious: {
    type: Boolean
  },
  disabledNext: {
    type: Boolean
  },
  tooltipPlacement: {
    type: String,
    default: 'top'
  },
  /**
   * The previous button's label. Defaults to the document one.
   */
  previousLabel: {
    type: String,
    default: null
  },
  /**
   * The next button's label. Defaults to the document one.
   */
  nextLabel: {
    type: String,
    default: null
  }
})
const { t } = useI18n()

const emit = defineEmits(['previous', 'next'])

const { wheneverRouteActionShortcut } = useKeyboardShortcuts()

wheneverRouteActionShortcut('goToPreviousDocument', () => {
  if (!disabledPrevious) {
    emit('previous')
  }
})

wheneverRouteActionShortcut('goToNextDocument', () => {
  if (!disabledNext) {
    emit('next')
  }
})
</script>

<template>
  <div class="item-search-nav">
    <slot>
      <item-search-nav-item
        :icon="IPhCaretLeft"
        :label="previousLabel ?? t('documentSearchNavItem.previous')"
        :disabled="disabledPrevious"
        :tooltip-placement="tooltipPlacement"
        @click="$emit('previous')"
      />
      <item-search-nav-item
        :icon="IPhCaretRight"
        :label="nextLabel ?? t('documentSearchNavItem.next')"
        :disabled="disabledNext"
        :tooltip-placement="tooltipPlacement"
        @click="$emit('next')"
      />
    </slot>
  </div>
</template>

<style lang="scss" scoped>
.item-search-nav {
  display: inline-flex;
  padding: $spacer-xxs;
  border-radius: var(--bs-border-radius);
  color: var(--bs-tertiary-color-subtle);
  background: var(--bs-tertiary-bg-subtle);
  min-width: auto;
  gap: $spacer-xxs;
}
</style>
