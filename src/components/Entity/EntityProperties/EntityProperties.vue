<script setup>
import { computed } from 'vue'

import EntityPropertiesEntry from './EntityPropertiesEntry'

import { entityPropertyValues, panelProperties, propertyLabel, useEntityProperties } from '@/composables/useEntityProperties'

const props = defineProps({
  /**
   * The entity whose properties are listed.
   */
  entity: {
    type: Object,
    required: true
  },
  /**
   * The project the entity belongs to.
   */
  project: {
    type: String,
    required: true
  }
})

const { item } = useEntityProperties()

const rows = computed(() => {
  return panelProperties(props.entity).map(key => ({
    key,
    label: propertyLabel(props.entity.entityType, key),
    icon: item(key).icon,
    values: entityPropertyValues(props.entity, key).map(text => ({ text }))
  }))
})
</script>

<template>
  <div class="entity-properties">
    <entity-properties-entry
      v-for="row in rows"
      :key="row.key"
      :label="row.label"
      :icon="row.icon"
      :values="row.values"
    />
  </div>
</template>

<style lang="scss" scoped>
// Striped and hovered with the table tokens, one row per property or relation, its details
// included: one entity reads apart from the next while scrolling.
.entity-properties > .entity-properties-entry {
  padding: $spacer-xs $spacer-xxs;
  border-radius: $border-radius;
  background: var(--entity-properties-row-bg, transparent);

  // Only the variable: `:nth-child(... of .class)` outweighs `:hover`, so setting the background
  // here would hide the hover on these rows.
  &:nth-child(odd of .entity-properties-entry) {
    --entity-properties-row-bg: #{$table-striped-bg};
  }

  &:hover,
  &:focus-visible {
    background: $table-hover-bg;
  }
}
</style>
