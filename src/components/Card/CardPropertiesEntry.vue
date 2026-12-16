<script setup>
import { AppIcon } from '@icij/murmur'

defineProps({
  /**
   * Human-readable label for the row: shown in the label column with `label`, otherwise announced
   * to screen readers and shown in the icon tooltip.
   */
  title: {
    type: String
  },
  /**
   * Icon component or name, passed straight to AppIcon.
   */
  icon: {
    type: [String, Object, Array]
  },
  /**
   * Render the row without its leading icon.
   */
  hideIcon: {
    type: Boolean
  },
  /**
   * Show the title in a visible label column before the value, instead of only to screen readers.
   */
  label: {
    type: Boolean
  },
  /**
   * Leave the outer spacing (`px-1 mb-2`) to the list holding the row.
   */
  flush: {
    type: Boolean
  }
})
</script>

<template>
  <div
    class="card-properties-entry d-flex text-secondary-emphasis"
    :class="{ 'px-1 mb-2': !flush }"
  >
    <div
      v-if="!hideIcon"
      v-b-tooltip.body
      class="card-properties-entry__icon pe-2 flex-shrink-0"
      :class="{ 'above-stretched-link': !label }"
      :title="label ? undefined : title"
    >
      <app-icon
        size="1.25em"
        :name="icon"
      />
    </div>
    <span
      v-if="label"
      v-b-tooltip.body
      class="card-properties-entry__label above-stretched-link text-truncate pe-2 flex-shrink-0"
      :title="title"
    >{{ title }}</span>
    <span
      v-else
      class="visually-hidden"
    >{{ title }}:</span>
    <div
      class="card-properties-entry__value"
      :class="{ 'text-body': label }"
    >
      <slot />
    </div>
  </div>
</template>

<style lang="scss" scoped>
.card-properties-entry {
  --card-properties-entry-label-width: 112px;

  &__label {
    width: var(--card-properties-entry-label-width);
  }

  &__value {
    // Lets the value shrink below its content so `text-truncate` values end with an ellipsis
    min-width: 0;
  }
}
</style>
