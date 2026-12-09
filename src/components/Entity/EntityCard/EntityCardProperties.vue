<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import EntityCardLinkEntry from './EntityCardLinkEntry'
import EntityCardPropertiesEntry from './EntityCardPropertiesEntry'
import EntityCardSource from './EntityCardSource'

import { entityPropertyValues, entityTypeLabel, hiddenPropertyCount, linkProperties, propertyLabel } from '@/composables/useEntityProperties'
import { useEntityStore } from '@/store/modules/entity'

const props = defineProps({
  entity: {
    type: Object
  },
  /**
   * Model property keys to list, one labelled row each.
   */
  properties: {
    type: Array,
    default: () => []
  },
  /**
   * The elasticsearch index holding the source documents.
   */
  index: {
    type: String,
    required: true
  },
  /**
   * The project the entity belongs to. Its links resolve in this project only.
   */
  project: {
    type: String,
    required: true
  }
})

const { t } = useI18n()
const entityStore = useEntityStore()

function resolvedLinks(key) {
  return entityPropertyValues(props.entity, key)
    .map(entityId => entityStore.linkedHit(props.project, entityId))
    .filter(Boolean)
}

// A link with no resolved entity has no row and stays in the "+ N properties" count.
const linkRows = computed(() => {
  return linkProperties(props.entity)
    .map(key => ({ key, linked: resolvedLinks(key) }))
    .filter(row => row.linked.length)
})

// Rows of entities linked through an edge (Jane Doe's employer): named after the far end of the
// edge, then the edge itself, since two edges can share a far end label (a director and a member
// of the same organization). They are not properties of the entity, so the "+ N properties" count
// ignores them.
function reverseRowTitle({ edgeType, property }) {
  const farLabel = propertyLabel(edgeType, [props.entity?.model, property].join('_'))
  return `${farLabel} (${entityTypeLabel(edgeType)})`
}

const reverseRows = computed(() => {
  return entityStore.reverseLinks(props.project, props.entity?.entityId).map(row => ({
    ...row,
    title: reverseRowTitle(row)
  })).sort((a, b) => a.title.localeCompare(b.title))
})

const shownKeys = computed(() => [...props.properties, ...linkRows.value.map(row => row.key)])
const hiddenCount = computed(() => hiddenPropertyCount(props.entity, shownKeys.value))
const hasHidden = computed(() => hiddenCount.value > 0)
</script>

<template>
  <div class="entity-card-properties text-break">
    <entity-card-properties-entry
      v-for="key in properties"
      :key="key"
      :entity="entity"
      :property="key"
    />
    <entity-card-link-entry
      v-for="row in linkRows"
      :key="row.key"
      :entity="entity"
      :property="row.key"
      :linked="row.linked"
      :project="project"
    />
    <entity-card-link-entry
      v-for="row in reverseRows"
      :key="row.key"
      :entity="entity"
      :property="row.property"
      :title="row.title"
      :linked="row.linked"
      :left-out="row.leftOut"
      :project="project"
    />
    <p
      v-if="hasHidden"
      class="entity-card-properties__more text-secondary-emphasis ps-1 mb-2"
    >
      {{ t('entityCard.moreProperties', { n: hiddenCount }, hiddenCount) }}
    </p>
    <entity-card-source
      :entity="entity"
      :index="index"
    />
  </div>
</template>
