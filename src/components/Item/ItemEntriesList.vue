<script setup>
import { computed, useTemplateRef } from 'vue'
import VueScrollTo from 'vue-scrollto'

import DocumentFloating from '@/components/Document/DocumentFloating'
import { DISPLAY, displayValidator } from '@/enums/documentFloating'

const SCROLL_OFFSET = -200
const SCROLL_DURATION = 500

const props = defineProps({
  /**
   * Entries of the list. The `entries` slot renders them, so the caller owns the `v-for`, its
   * keys and its `v-memo` (a `v-memo` inside a slot called once per entry would share one cache).
   */
  entries: {
    type: Array,
    default: () => []
  },
  /**
   * Shows the `placeholder` slot instead of the entries.
   */
  loading: {
    type: Boolean
  },
  /**
   * Which column of the split view is visible.
   */
  display: {
    type: String,
    default: DISPLAY.BOTH,
    validator: displayValidator
  }
})

const listRef = useTemplateRef('list')

const hasEntries = computed(() => props.entries.length > 0)
const isDisplayStart = computed(() => props.display === DISPLAY.START)

const startClassList = computed(() => ({
  'item-entries-list__start--display-start': isDisplayStart.value
}))

const findEntryElement = function (selector) {
  return listRef.value?.querySelector(selector)
}

const scrollDuration = function () {
  const prefersReducedMotion = !!window.matchMedia('(prefers-reduced-motion: reduce)')?.matches
  return prefersReducedMotion ? 0 : SCROLL_DURATION
}

const scrollIntoView = function (selector) {
  const target = findEntryElement(selector)
  if (!target) {
    return
  }
  VueScrollTo.scrollTo(target, scrollDuration(), { container: listRef.value, offset: SCROLL_OFFSET })
}

defineExpose({ scrollIntoView })
</script>

<template>
  <document-floating
    class="item-entries-list"
    :display="display"
    no-reduce
    no-expand
    fill
  >
    <template #start>
      <div
        class="item-entries-list__start"
        :class="startClassList"
      >
        <!-- $slots is read at render time: a computed over useSlots() would never update -->
        <!-- @slot Replaces the header and the list, e.g. for a plugin hook -->
        <slot
          v-if="$slots.replace"
          name="replace"
        />
        <template v-else>
          <div class="item-entries-list__start__header">
            <!-- @slot Sticky header of the start column: total, pagination -->
            <slot name="header" />
          </div>
          <div
            ref="list"
            class="item-entries-list__start__list"
          >
            <!-- @slot First child of the list, above the entries -->
            <slot name="before" />
            <!-- @slot Shown instead of the entries while loading -->
            <slot
              v-if="loading"
              name="placeholder"
            />
            <!-- @slot The entries, rendered by the caller with its own v-for, keys and v-memo -->
            <slot
              v-else-if="hasEntries"
              name="entries"
            />
            <!-- @slot Shown when there are no entries and nothing is loading -->
            <slot
              v-else
              name="empty"
            />
          </div>
        </template>
      </div>
    </template>
    <div class="item-entries-list__end py-3">
      <!-- @slot End column: the opened item -->
      <slot />
    </div>
  </document-floating>
</template>

<style lang="scss" scoped>
.item-entries-list {
  &:deep(.document-floating__separator-line) {
    top: $spacer;
    height: calc(100% - #{$spacer * 2});
  }

  &:deep(.document-floating--reached-min-width .document-floating__separator-line),
  &:deep(.document-floating--reached-full-width .document-floating__separator-line) {
    display: none;
  }

  &:deep(.document-floating__start__floating) {
    margin-top: $spacer;
  }

  &__start {
    --item-entries-list-start-max-height: 100vh;
    --item-entries-list-start-position: sticky;
    --item-entries-list-start-display: flex;

    --item-entries-list-start-header-position: static;
    --item-entries-list-start-header-padding-right: #{$spacer};
    --item-entries-list-start-list-padding-right: #{$spacer};

    top: 0;
    position: var(--item-entries-list-start-position);
    max-height: var(--item-entries-list-start-max-height);
    display: var(--item-entries-list-start-display);
    flex-direction: column;

    &__header {
      top: 0;
      min-width: 0;
      max-width: 100%;
      width: 100%;
      flex-shrink: 1;
      position: var(--item-entries-list-start-header-position);
      padding-right: var(--item-entries-list-start-header-padding-right);
      background: var(--bs-body-bg);
      z-index: $zindex-sticky;
    }

    &__list {
      flex-grow: 1;
      display: flex;
      flex-direction: column;
      padding-right: var(--item-entries-list-start-list-padding-right);
      gap: $spacer;
      padding-bottom: $spacer;
      overflow: auto;
    }

    &--display-start {
      --item-entries-list-start-position: static;
      --item-entries-list-start-max-height: none;
      --item-entries-list-start-display: block;
      --item-entries-list-start-header-position: sticky;
      --item-entries-list-start-header-padding-right: 0;
      --item-entries-list-start-list-padding-right: 0;
    }
  }

  &__end {
    width: 100%;
  }
}
</style>
