<script setup>
import { computed } from 'vue'
import { AppIcon } from '@icij/murmur'

import { entityTypeFamily, entityTypeLabel } from '@/composables/useEntityProperties'

const props = defineProps({
  /**
   * The data standard the entity follows (`entity.model`), e.g. `ftm`.
   */
  model: {
    type: String,
    default: ''
  },
  /**
   * The entity's schema within that standard (`entity.entityType`), e.g. `Person`.
   */
  entityType: {
    type: String,
    default: ''
  }
})

const family = computed(() => entityTypeFamily(props.model, props.entityType))
const label = computed(() => entityTypeLabel(props.entityType))
const classList = computed(() => `entity-type-badge--${family.value.token}`)
const style = computed(() => ({
  '--entity-type-badge-color': family.value.color,
  '--entity-type-badge-color-dark': family.value.darkColor
}))
</script>

<template>
  <span
    class="entity-type-badge"
    :class="classList"
    :style="style"
  >
    <app-icon
      class="entity-type-badge__icon"
      :name="family.icon"
    />
    <span class="entity-type-badge__label text-truncate">{{ label }}</span>
  </span>
</template>

<style lang="scss" scoped>
.entity-type-badge {
  display: inline-flex;
  align-items: center;
  gap: $spacer-xs;
  max-width: 100%;
  // A line box taller than the font, so text-truncate's overflow keeps the descenders of "Company";
  // the padding takes back the difference to keep the height of ProjectButton next to it.
  padding: 8px 10px;
  font-size: $font-size-sm;
  line-height: 1.25;
  background: var(--bs-body-bg);
  // Same border as ProjectButton, which sits next to it on the entity card
  border: 1px solid var(--bs-light);
  border-radius: var(--bs-border-radius);

  &__icon {
    flex-shrink: 0;
    color: var(--entity-type-badge-color);
  }

  &__label {
    color: var(--bs-body-color);
  }
}

@include color-mode(dark) {
  .entity-type-badge__icon {
    color: var(--entity-type-badge-color-dark);
  }
}
</style>
