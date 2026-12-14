<script setup>
import { computed } from 'vue'

import CardPropertiesEntry from '@/components/Card/CardPropertiesEntry'
import {
  useEntityProperties,
  entityPropertyValues,
  propertyLabel,
  MAX_VALUES
} from '@/composables/useEntityProperties'
import { EMPTY_VALUE } from '@/enums/placeholders'

const props = defineProps({
  entity: {
    type: Object
  },
  property: {
    type: String
  },
  title: {
    type: String
  },
  icon: {
    type: [String, Object, Array]
  },
  hideIcon: {
    type: Boolean
  }
})

const { item } = useEntityProperties()

const field = computed(() => item(props.property))
// The ontology's label, not `item`'s: `item` humanizes any key it does not know, which would make
// the ontology unreachable. propertyLabel humanizes too when the ontology has no label.
const display = computed(() => props.title ?? propertyLabel(props.entity?.entityType, props.property))
const icon = computed(() => props.icon ?? field.value.icon)
const values = computed(() => entityPropertyValues(props.entity, props.property))
const capped = computed(() => values.value.length > MAX_VALUES)
const shown = computed(() => {
  if (!values.value.length) {
    return null
  }
  const head = values.value.slice(0, MAX_VALUES).join(', ')
  return capped.value ? `${head}\u2026` : head
})
// Only when something is hidden: a tooltip repeating what is already on screen is noise.
const allValues = computed(() => (capped.value ? values.value.join(', ') : undefined))
</script>

<template>
  <card-properties-entry
    class="entity-card-properties-entry"
    :title="display"
    :icon="icon"
    :hide-icon="hideIcon"
    label
  >
    <slot>
      <span
        class="entity-card-properties-entry__values"
        :class="{ 'above-stretched-link': allValues }"
        :title="allValues"
        :aria-hidden="allValues ? 'true' : undefined"
      >{{ shown ?? EMPTY_VALUE }}</span>
      <!-- `title` is not reliably announced on a non-interactive element, so the hidden values
           are repeated for screen readers rather than left to the tooltip alone. -->
      <span
        v-if="allValues"
        class="visually-hidden"
      >{{ allValues }}</span>
    </slot>
  </card-properties-entry>
</template>
