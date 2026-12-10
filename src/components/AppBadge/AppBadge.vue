<script setup>
import { VARIANT, variantPlainValidator } from '@/enums/variants'

defineProps({
  label: {
    type: String,
    required: true
  },
  variant: {
    type: String,
    default: VARIANT.INFO,
    validator: variantPlainValidator
  }
})
</script>

<template>
  <span
    class="app-badge"
    :class="[`bg-${variant}-subtle`, `text-${variant}`]"
  >{{ label }}</span>
</template>

<style scoped lang="scss">
.app-badge {
  display: inline-flex;
  align-items: center;
  align-self: center;
  padding: 1px 6px;
  border-radius: $border-radius-pill;
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;

  &.text-warning {
    color: var(--bs-body-color) !important;
  }
}
</style>
