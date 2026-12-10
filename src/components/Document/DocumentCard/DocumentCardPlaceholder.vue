<script setup>
import ItemCardPlaceholder from '@/components/Card/ItemCardPlaceholder'

defineProps({
  properties: {
    type: Array,
    default: () => ['title', 'thumbnail', 'contentType']
  },
  verticalActions: {
    type: Boolean,
    default: false
  },
  repeat: {
    type: Number,
    default: 1
  }
})
</script>

<template>
  <item-card-placeholder
    :properties="properties"
    :vertical-actions="verticalActions"
    :repeat="repeat"
  />
</template>
