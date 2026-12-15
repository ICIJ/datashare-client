<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  /**
   * Highlights the card as the one currently open.
   */
  active: {
    type: Boolean
  },
  /**
   * Puts the card in selection mode, where `selected` takes effect.
   */
  selectMode: {
    type: Boolean,
    default: false
  },
  /**
   * Marks the card as selected. Ignored outside select mode.
   */
  selected: {
    type: Boolean
  },
  /**
   * Another block whose modifiers are added next to the `item-card` ones, for stylesheets that
   * target it (e.g. `document-card` gives `document-card--hover`).
   */
  block: {
    type: String,
    default: 'item-card'
  }
})

const hover = ref(false)

function modifiersOf(block) {
  return {
    [`${block}--active`]: props.active,
    [`${block}--select-mode`]: props.selectMode,
    [`${block}--selected`]: props.selectMode && props.selected,
    [`${block}--hover`]: hover.value
  }
}

const classList = computed(() => ({ ...modifiersOf('item-card'), ...modifiersOf(props.block) }))
</script>

<template>
  <div
    class="item-card"
    :class="classList"
    @mouseenter="hover = true"
    @mouseleave="hover = false"
  >
    <slot name="before" />
    <div
      v-if="$slots.start"
      class="item-card__start d-flex flex-column align-items-center above-stretched-link"
    >
      <slot
        name="start"
        :hover="hover"
      />
    </div>
    <div class="item-card__body">
      <slot :hover="hover" />
    </div>
    <div
      v-if="$slots.actions"
      class="item-card__actions above-stretched-link"
    >
      <slot
        name="actions"
        :hover="hover"
      />
    </div>
    <slot name="after" />
  </div>
</template>

<style lang="scss">
.item-card {
  display: flex;
  gap: $spacer-sm;
  padding: $spacer;
  background: var(--bs-body);
  border-radius: var(--bs-border-radius);
  position: relative;

  &:hover,
  &--hover {
    background: var(--bs-tertiary-bg-subtle);
  }

  &--selected:not(&--active) {
    box-shadow: 0 0 0 1px var(--bs-action-text-emphasis) inset;
  }

  &--active {
    box-shadow: 0 0 0 1px var(--bs-primary) inset;
  }

  &__body {
    flex: 1;
    // Lets the body shrink below its content so long values truncate instead of overflowing
    min-width: 0;
  }
}
</style>
