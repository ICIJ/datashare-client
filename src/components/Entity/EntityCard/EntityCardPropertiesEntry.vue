<script setup>
import { computed, toValue } from 'vue'

import CardPropertiesEntry from '@/components/Card/CardPropertiesEntry'
import {
  useEntityProperties,
  entityPropertyValues,
  propertyLabel,
  MAX_VALUES
} from '@/composables/useEntityProperties'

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
  },
  // Declared but unused: EntityCardProperties hands the same props to every row, and an
  // undeclared one falls through onto the root div as an attribute, where a project object
  // serialises to "[object Object]".
  project: {
    type: [Object, String],
    default: undefined
  },
  index: {
    type: String,
    default: undefined
  }
})

const { items, item } = useEntityProperties()

const field = computed(() => item(props.property))
// `item` falls back to a humanized label for any key it does not know, so reading its `text` here
// would make the ontology unreachable. Only the Datashare-level keys in `items` own their label;
// a model property takes the ontology's, and propertyLabel humanizes if that is absent too.
const display = computed(() => {
  return toValue(props.title ?? items[props.property]?.text ?? propertyLabel(props.entity?.entityType, props.property))
})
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
  >
    <slot>
      <span
        class="entity-card-properties-entry__values"
        :class="{ 'above-stretched-link': allValues }"
        :title="allValues"
        :aria-hidden="allValues ? 'true' : undefined"
      >{{ shown ?? '&#8212;' }}</span>
      <!-- `title` is not reliably announced on a non-interactive element, so the hidden values
           are repeated for screen readers rather than left to the tooltip alone. -->
      <span
        v-if="allValues"
        class="visually-hidden"
      >{{ allValues }}</span>
    </slot>
  </card-properties-entry>
</template>
