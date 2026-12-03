<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import CardPropertiesEntry from '@/components/Card/CardPropertiesEntry'
import { entityCaption, entityTypeFamily, propertyLabel } from '@/composables/useEntityProperties'

const props = defineProps({
  entity: {
    type: Object
  },
  /**
   * The namespaced link property the row stands for, e.g. `ftm_addressEntity`.
   */
  property: {
    type: String,
    required: true
  },
  /**
   * The resolved hits of the entities the property links to. Never empty: an unresolved link
   * has no row.
   */
  linked: {
    type: Array,
    required: true
  },
  /**
   * The project the linked entities belong to, the card's own.
   */
  project: {
    type: String,
    required: true
  },
  /**
   * The row label, when it does not come from `entity` and `property`: a reverse link is named
   * after the far end of its edge.
   */
  title: {
    type: String,
    default: undefined
  }
})

const route = useRoute()

const label = computed(() => props.title ?? propertyLabel(props.entity?.entityType, props.property))

// One icon for the row: the family of the first linked entity, since a property's range is one
// schema and its entities share a family.
const icon = computed(() => {
  const [{ _source: first }] = props.linked
  return entityTypeFamily(first.model, first.entityType).icon
})

// Keeps the list query, so following a link neither refreshes nor resets the list.
function linkedRoute(hit) {
  return { name: 'entity.view', params: { project: props.project, id: hit._id }, query: route.query }
}

const links = computed(() => {
  return props.linked.map(hit => ({ id: hit._id, caption: entityCaption(hit._source), to: linkedRoute(hit) }))
})
</script>

<template>
  <card-properties-entry
    class="entity-card-link-entry"
    :title="label"
    :icon="icon"
    label
  >
    <span class="entity-card-link-entry__values d-block text-truncate">
      <template
        v-for="(link, position) in links"
        :key="link.id"
      >
        <template v-if="position">, </template>
        <router-link
          :to="link.to"
          class="entity-card-link-entry__link above-stretched-link"
        >{{ link.caption }}</router-link>
      </template>
    </span>
  </card-properties-entry>
</template>
