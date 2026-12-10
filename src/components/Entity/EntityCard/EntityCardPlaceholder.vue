<script setup>
import random from 'lodash/random'

import AppPlaceholder from '@/components/AppPlaceholder/AppPlaceholder'
import ItemCardPlaceholder from '@/components/Card/ItemCardPlaceholder'

defineProps({
  properties: {
    type: Array,
    default: () => ['name', 'entityType', 'sourceDocument', 'model', 'project']
  },
  repeat: {
    type: Number,
    default: 1
  }
})
</script>

<template>
  <item-card-placeholder
    hide-thumbnail
    hide-actions
    :properties="properties"
    :repeat="repeat"
  >
    <template #row>
      <div class="entity-card-placeholder__row d-flex gap-2 align-items-start">
        <app-placeholder width="112px" />
        <app-placeholder :width="random(20, 50)" />
      </div>
    </template>
    <template #footer>
      <div class="entity-card-placeholder__footer d-flex">
        <app-placeholder :width="random(30, 50)" />
      </div>
      <div class="entity-card-placeholder__badges d-flex justify-content-between gap-2">
        <app-placeholder width="80px" />
        <app-placeholder width="80px" />
      </div>
    </template>
  </item-card-placeholder>
</template>
