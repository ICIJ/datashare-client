<script setup>
import { computed, nextTick, useTemplateRef } from 'vue'
import { AppIcon, EllipsisTooltip as vEllipsisTooltip } from '@icij/murmur'

import ButtonToggleLock from '@/components/Button/ButtonToggleLock'
import DisplayNumber from '@/components/Display/DisplayNumber'

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: null
  },
  label: {
    type: String
  },
  icon: {
    type: [String, Object, Array]
  },
  count: {
    type: Number,
    default: 0
  },
  value: {
    type: [String, Number, Date, Boolean],
    default: true
  },
  disabled: {
    type: Boolean
  },
  hideCount: {
    type: Boolean
  },
  indeterminate: {
    type: Boolean
  },
  locked: {
    type: Boolean,
    default: false
  },
  lockable: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:modelValue', 'update:locked'])

const checkboxRef = useTemplateRef('checkboxRef')

// Drive the checkbox as a fully controlled component: when the parent absorbs
// the click (e.g. promoting the last child to a category) the prop stays put,
// but Vue's no-op patch leaves the DOM `el.checked` ahead — manually re-sync.
const onUpdateModelValue = async (value) => {
  emit('update:modelValue', value)
  await nextTick()
  const input = checkboxRef.value?.element
  const expected = Boolean(props.modelValue)
  if (input && input.checked !== expected) {
    input.checked = expected
  }
}

const classList = computed(() => {
  return {
    'filters-panel-section-filter-entry--checked': props.modelValue,
    'filters-panel-section-filter-entry--with-icon': !!props.icon
  }
})

// The lock button's slot is always reserved (visibility handled purely via
// CSS opacity — hidden by default, revealed on hover or when locked) so the
// count pill's position never jitters based on tick/lock state. Gated behind
// `lockable` (opt-in) so consumers that never wire `update:locked` don't
// inherit a dead button on every row.
const showLockButton = computed(() => props.lockable)
const showCount = computed(() => !props.hideCount && !isNaN(props.count))
</script>

<template>
  <div
    class="filters-panel-section-filter-entry"
    :class="classList"
  >
    <b-form-checkbox
      ref="checkboxRef"
      :model-value="props.modelValue"
      :value="value"
      :disabled="disabled"
      :indeterminate="indeterminate"
      @update:model-value="onUpdateModelValue"
    >
      <slot v-bind="{ label }">
        <app-icon
          v-if="icon"
          :name="icon"
          class="me-2"
        />
        <span
          v-ellipsis-tooltip="{ title: label, placement: 'right', offset: 8, teleportTo: 'body' }"
          class="filters-panel-section-filter-entry__label text-truncate"
        >
          {{ label }}
        </span>
      </slot>
    </b-form-checkbox>
    <div class="filters-panel-section-filter-entry__end">
      <button-toggle-lock
        v-if="showLockButton"
        class="filters-panel-section-filter-entry__lock"
        :locked="locked"
        @update:locked="emit('update:locked', $event)"
      />
      <b-badge
        v-if="showCount"
        class="filters-panel-section-filter-entry__count"
        pill
        variant="link"
      >
        <slot
          name="count"
          v-bind="{ count }"
        >
          <display-number :value="Number(count)" />
        </slot>
      </b-badge>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.filters-panel-section-filter-entry {
  display: flex;
  align-items: center;
  margin-bottom: $spacer-xxs;

  &:deep(.form-check) {
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
    margin-right: $spacer-xs;
    margin-bottom: 0;

    .form-check-input {
      margin-right: $spacer-xs;
    }

    .form-check-label {
      max-width: 100%;

      .text-truncate {
        display: block;
        width: 100%;
      }
    }
  }

  &--with-icon:deep(.form-check-label) {
    display: flex;
    align-items: center;

    .app-icon {
      flex-shrink: 0;
    }

    .text-truncate {
      min-width: 0;
    }
  }

  // Lock + count pill, pinned flush to the row's right edge regardless of
  // label length or lock visibility — only the pill's own width (digit
  // count) shifts its left edge.
  &__end {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    gap: $spacer-xs;
    margin-left: auto;
  }

  // Hidden until hover/focus; ButtonToggleLock itself handles the
  // locked-state color, this only controls this row's own reveal-on-hover.
  &__lock {
    flex-shrink: 0;
    transition: opacity 0.15s ease;
    // Hover-reveal only where hovering exists: on touch the row never
    // matches :hover, so an opacity-0 lock stays an invisible tap target.
    @media (hover: hover) {
      opacity: 0;
    }
    &.button-toggle-lock--locked {
      opacity: 1;
    }
  }

  @media (hover: hover) {
    &:hover &__lock,
    &__lock:focus-visible {
      opacity: 1;
    }
  }

  &__count {
    color: var(--bs-body-bg);
    background: var(--bs-secondary);
  }

  &--checked,
  &:has(.form-check-input:checked) {
    .filters-panel-section-filter-entry__count {
      background: var(--bs-action-text-emphasis);
    }
  }
}
</style>
