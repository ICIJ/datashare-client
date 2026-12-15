<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import omit from 'lodash/omit'

import EntityPropertiesEdge from './EntityPropertiesEdge'
import EntityPropertiesEntry from './EntityPropertiesEntry'

import {
  edgeDetails,
  edgeRowLabel,
  entityCaption,
  entityPropertyValues,
  linkProperties,
  panelProperties,
  propertyLabel,
  useEntityProperties
} from '@/composables/useEntityProperties'
import FormControlSearch from '@/components/Form/FormControl/FormControlSearch'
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
  },
  /**
   * The initial filter. The filter then lives here, not in the URL, and clears when another entity opens.
   */
  filter: {
    type: String,
    default: ''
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

const textValues = (source, key) => entityPropertyValues(source, key).map(text => ({ text }))

function edgeRow(row) {
  const label = edgeRowLabel(props.entity, row.edgeType, row.property)
  if (row.leftOut) {
    return { key: row.key, label, leftOut: row.leftOut }
  }
  const edge = row.edge._source
  const details = edgeDetails(edge).map(key => ({ label: propertyLabel(edge.entityType, key), values: textValues(edge, key) }))
  return { key: row.key, label, far: linkValue(row.farId), details }
}

const term = ref(props.filter)
// Another entity starts unfiltered: a filter kept from the previous one would hide its rows.
watch(() => props.entity.entityId, () => (term.value = ''))
const needle = computed(() => term.value.trim().toLowerCase())

const valuesText = values => values.map(value => value.text)

// Everything a row shows: its label and values, and for an edge row its far end and details.
function rowText(row) {
  const details = (row.details ?? []).flatMap(detail => [detail.label, ...valuesText(detail.values)])
  return [row.label, ...valuesText(row.values ?? []), row.far?.text, ...details].join(' ').toLowerCase()
}

const matches = row => !needle.value || rowText(row).includes(needle.value)

// After the properties, by label; a "+ N more" line closes the rows of its label.
const edgeRows = computed(() => {
  return (props.relations?.edgeRows ?? [])
    .map(edgeRow)
    .sort((a, b) => a.label.localeCompare(b.label) || Number(!!a.leftOut) - Number(!!b.leftOut))
})

const visibleRows = computed(() => rows.value.filter(matches))

// A "+ N more" line shows with the rows of its label.
const visibleEdgeRows = computed(() => {
  const shown = edgeRows.value.filter(row => !row.leftOut && matches(row))
  const labels = shown.map(row => row.label)
  return edgeRows.value.filter(row => (row.leftOut ? labels.includes(row.label) : shown.includes(row)))
})

const hasNoMatch = computed(() => !!needle.value && !visibleRows.value.length && !visibleEdgeRows.value.length)

function values(key) {
  const raw = entityPropertyValues(props.entity, key)
  return links.value.includes(key) ? raw.map(linkValue) : textValues(props.entity, key)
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
    <!-- Typed keys stay here: the panel shortcuts (Escape, "t" then an arrow) listen on the window. -->
    <div
      class="entity-properties__filter mb-3"
      @keydown.stop
    >
      <form-control-search
        v-model="term"
        clear-text
        :label="t('entity.view.filter')"
        :placeholder="t('entity.view.filter')"
      />
    </div>
    <p
      v-if="hasNoMatch"
      class="entity-properties__no-match text-secondary-emphasis"
    >
      {{ t('entity.view.noMatch') }}
    </p>
    <entity-properties-entry
      v-for="row in visibleRows"
      :key="row.key"
      :label="row.label"
      :icon="row.icon"
      :values="row.values"
    />
    <template
      v-for="row in visibleEdgeRows"
      :key="row.key"
    >
      <p
        v-if="row.leftOut"
        class="entity-properties__left-out text-secondary-emphasis"
      >
        {{ t('entityCard.moreLinks', { n: row.leftOut }) }}
      </p>
      <entity-properties-edge
        v-else
        :label="row.label"
        :far="row.far"
        :details="row.details"
      />
    </template>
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

// Under the values it adds to, past the start padding of the rows.
.entity-properties__left-out {
  margin-inline-start: calc(#{$spacer-xxs} + #{$entity-properties-value-offset});
}
</style>
