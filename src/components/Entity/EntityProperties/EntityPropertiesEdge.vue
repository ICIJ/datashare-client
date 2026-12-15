<script setup>
import IPhArrowsLeftRight from '~icons/ph/arrows-left-right'

import EntityPropertiesEntry from './EntityPropertiesEntry'

defineProps({
  /**
   * The row label: how the entity relates to the far end ("Employers").
   */
  label: {
    type: String,
    required: true
  },
  /**
   * The row icon, the relation arrows by default. Its details carry the same icon.
   */
  icon: {
    type: [String, Object, Array],
    default: () => IPhArrowsLeftRight
  },
  /**
   * The entity at the other end of the edge, `{ text, to? }`: a link when it has a route.
   */
  far: {
    type: Object,
    required: true
  },
  /**
   * The edge's own properties (role, dates), `{ label, values }`, each shown under the far end.
   */
  details: {
    type: Array,
    default: () => []
  }
})
</script>

<template>
  <entity-properties-entry
    class="entity-properties-edge"
    :label="label"
    :icon="icon"
    :values="[far]"
  >
    <entity-properties-entry
      v-for="detail in details"
      :key="detail.label"
      class="entity-properties-edge__detail"
      :label="detail.label"
      :icon="icon"
      :values="detail.values"
    />
  </entity-properties-entry>
</template>

<style lang="scss" scoped>
// A detail belongs to the far end above it: it starts where that value starts.
.entity-properties-edge__detail {
  margin-inline-start: $entity-properties-value-offset;
  margin-top: $spacer-xs;

  // Two classes against the entry's one: this beats its own label width.
  &.entity-properties-entry :deep(.card-properties-entry) {
    --card-properties-entry-label-width: #{$entity-properties-detail-label-width};
  }
}
</style>
