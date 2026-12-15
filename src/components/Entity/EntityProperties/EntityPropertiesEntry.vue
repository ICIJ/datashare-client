<script setup>
import CardPropertiesEntry from '@/components/Card/CardPropertiesEntry'

defineProps({
  /**
   * The row label.
   */
  label: {
    type: String,
    required: true
  },
  /**
   * The row icon. No icon, no icon column.
   */
  icon: {
    type: [String, Object, Array],
    default: null
  },
  /**
   * Every value of the row, `{ text, to? }`: a value with a route is a link, one without is text.
   */
  values: {
    type: Array,
    required: true
  }
})
</script>

<template>
  <div class="entity-properties-entry">
    <card-properties-entry
      flush
      :title="label"
      :icon="icon"
      :hide-icon="!icon"
      label
    >
      <span class="entity-properties-entry__values text-break">
        <template
          v-for="(value, position) in values"
          :key="position"
        >
          <template v-if="position">, </template>
          <router-link
            v-if="value.to"
            :to="value.to"
            class="entity-properties-entry__link"
          >{{ value.text }}</router-link>
          <template v-else>{{ value.text }}</template>
        </template>
      </span>
    </card-properties-entry>
    <slot />
  </div>
</template>

<style lang="scss" scoped>
// Set on the card entry itself: it defines its own label width, which an inherited value cannot
// override.
.entity-properties-entry :deep(.card-properties-entry) {
  --card-properties-entry-label-width: #{$entity-properties-label-width};
}
</style>
