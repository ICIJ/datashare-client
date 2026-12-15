<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import omit from 'lodash/omit'

import EntityPropertiesEntry from './EntityPropertiesEntry'

import { entityCaption, entityPropertyValues, linkProperties, panelProperties, propertyLabel, useEntityProperties } from '@/composables/useEntityProperties'
import { ENTITY_VIEW_QUERY_KEYS } from '@/enums/entityList'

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
  },
  /**
   * The relations of the entity, as `useEntityRelations` returns them. Without them, a link shows
   * the raw id it holds.
   */
  relations: {
    type: Object,
    default: null
  }
})

const { t } = useI18n()
const route = useRoute()
const { item } = useEntityProperties()

// Keeps the list query, so following a link neither reloads nor resets the list.
const linkRoute = hit => ({ name: 'entity.view', params: { project: props.project, id: hit._id }, query: omit(route.query, ENTITY_VIEW_QUERY_KEYS) })

// A link resolved in the project is named after its target; one that is not keeps its raw id, shown
// only once the relations are loaded so it does not flash before its caption.
function linkValue(entityId) {
  const hit = props.relations?.linkedHit(entityId)
  if (hit) return { text: entityCaption(hit._source), to: linkRoute(hit) }
  return props.relations?.isLoading ? { text: entityId, loading: true } : { text: entityId }
}

const links = computed(() => linkProperties(props.entity))

function values(key) {
  const raw = entityPropertyValues(props.entity, key)
  return links.value.includes(key) ? raw.map(linkValue) : raw.map(text => ({ text }))
}

const rows = computed(() => {
  return panelProperties(props.entity).map(key => ({
    key,
    label: propertyLabel(props.entity.entityType, key),
    icon: item(key).icon,
    values: values(key)
  }))
})
</script>

<template>
  <div class="entity-properties">
    <p
      v-if="relations?.error"
      class="entity-properties__error text-danger-emphasis"
      role="alert"
    >
      {{ t('entity.view.relationsError') }}
    </p>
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
