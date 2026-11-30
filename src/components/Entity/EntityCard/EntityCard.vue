<script setup>
import { computed } from 'vue'

import EntityCardProperties from './EntityCardProperties'

import ItemCard from '@/components/Card/ItemCard'

const props = defineProps({
  entity: {
    type: Object
  },
  /**
   * The project the entity belongs to, shown as a badge and used to resolve source documents.
   */
  project: {
    type: [Object, String],
    required: true
  },
  /**
   * The elasticsearch index holding the source documents. Defaults to the project name.
   */
  index: {
    type: String
  },
  properties: {
    type: Array,
    default: () => ['name', 'entityType', 'sourceDocument', 'model', 'project']
  },
  active: {
    type: Boolean
  },
  selected: {
    type: Boolean
  },
  /**
   * Reserved for the selection the diagram feature will need. The card reflects `selected` but
   * ships no checkbox yet.
   */
  selectMode: {
    type: Boolean,
    default: false
  }
})

// Never undefined: `index` is a required prop downstream and feeds RouterLinkDocument's route
// params, where undefined resolves to a broken document link rather than failing loudly.
const index = computed(() => {
  const fromProject = typeof props.project === 'string' ? props.project : props.project?.name
  return props.index ?? fromProject ?? ''
})
</script>

<template>
  <item-card
    class="entity-card"
    :active="active"
    :select-mode="selectMode"
    :selected="selected"
  >
    <entity-card-properties
      :entity="entity"
      :properties="properties"
      :project="project"
      :index="index"
    />
  </item-card>
</template>
