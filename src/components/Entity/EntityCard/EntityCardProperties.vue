<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import EntityCardLinkEntry from './EntityCardLinkEntry'
import EntityCardPropertiesEntry from './EntityCardPropertiesEntry'
import EntityCardSource from './EntityCardSource'

import DisplayDatetime from '@/components/Display/DisplayDatetime'

import { edgeRowLabel, entityPropertyValues, hiddenPropertyCount, linkProperties } from '@/composables/useEntityProperties'
import { ENTITY_FIELD } from '@/enums/entityFields'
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
  },
  /**
   * Shows the creation date on a row of its own. Off in the table, which has a column for it.
   */
  showCreatedAt: {
    type: Boolean,
    default: false
  },
  /**
   * The route of the card's entity: the source document opens there, and its links leave it as
   * their trail.
   */
  to: {
    type: Object,
    default: null
  },
  /**
   * Leaves the source document out, for a layout that shows it elsewhere (the table has a column).
   */
  noSource: {
    type: Boolean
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

// Rows of entities linked through an edge (Jane Doe's employer), named as in the entity panel.
// They are not properties of the entity, so the "+ N properties" count ignores them.
const reverseRowTitle = ({ edgeType, property }) => edgeRowLabel(props.entity, edgeType, property)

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
      :card-route="to"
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
      :card-route="to"
    />
    <p
      v-if="hasHidden"
      class="entity-card-properties__more text-secondary-emphasis ps-1 mb-2"
    >
      {{ t('entityCard.moreProperties', { n: hiddenCount }, hiddenCount) }}
    </p>
    <entity-card-properties-entry
      v-if="showCreatedAt && entity?.createdAt"
      class="entity-card-properties__created-at"
      :entity="entity"
      :property="ENTITY_FIELD.CREATED_AT"
      :title="t('entityCard.createdAt')"
    >
      <display-datetime :value="entity.createdAt" />
    </entity-card-properties-entry>
    <entity-card-source
      v-if="!noSource"
      :entity="entity"
      :index="index"
      :to="to"
    />
  </div>
</template>
