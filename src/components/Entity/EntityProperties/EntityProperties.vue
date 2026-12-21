<script setup>
import { computed, nextTick, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import omit from 'lodash/omit'
import { ButtonIcon } from '@icij/murmur'

import IPhCaretDown from '~icons/ph/caret-down'

import EntityPropertiesEdge from './EntityPropertiesEdge'
import EntityPropertiesEntry from './EntityPropertiesEntry'

import {
  edgeDetails,
  edgeRowLabel,
  entityCaption,
  entityPropertyValues,
  entityTypeFamily,
  linkProperties,
  panelProperties,
  propertyLabel,
  useEntityProperties
} from '@/composables/useEntityProperties'
import { useEntityPropertiesFilter } from '@/composables/useEntityPropertiesFilter'
import { MAX_EDGES_PER_ROW } from '@/composables/useEntityRelations'
import { useToast } from '@/composables/useToast'
import { useRovingRows } from '@/composables/useRovingRows'
import FormControlSearch from '@/components/Form/FormControl/FormControlSearch'
import { ENTITY_VIEW_QUERY_KEYS } from '@/enums/entityList'
import { extendEntityTrail } from '@/utils/entityTrail'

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
const { toast } = useToast()
const route = useRoute()
const { item } = useEntityProperties()

// Keeps the list query, so following a link neither reloads nor resets the list, and adds the open
// entity to the trail, so the full page can go back to it.
function linkRoute(hit) {
  const trail = extendEntityTrail(route.query, route.params)
  const query = { ...omit(route.query, ENTITY_VIEW_QUERY_KEYS), from: trail.length ? trail : undefined }
  return { name: 'entity.view', params: { project: props.project, id: hit._id }, query }
}

// A link resolved in the project is named after its target; one that is not keeps its raw id, shown
// only once the relations are loaded so it does not flash before its caption.
function linkValue(entityId) {
  const hit = props.relations?.linkedHit(entityId)
  if (hit) return { text: entityCaption(hit._source), to: linkRoute(hit) }
  return props.relations?.isLoading ? { text: entityId, loading: true } : { text: entityId }
}

const links = computed(() => linkProperties(props.entity))

// A link row takes the family icon of its target, as on the cards: its first resolved one, since
// a property's range is one schema and its entities share a family.
function linkIcon(entityIds) {
  const hit = entityIds.map(entityId => props.relations?.linkedHit(entityId)).find(Boolean)
  return hit ? entityTypeFamily(hit._source.model, hit._source.entityType).icon : undefined
}

const textValues = (source, key) => entityPropertyValues(source, key).map(text => ({ text }))

function edgeRow(row) {
  const label = edgeRowLabel(props.entity, row.edgeType, row.property)
  if (row.leftOut) {
    return { key: row.key, label, leftOut: row.leftOut, loading: row.loading, source: row }
  }
  const edge = row.edge._source
  const details = edgeDetails(edge).map(key => ({ label: propertyLabel(edge.entityType, key), values: textValues(edge, key) }))
  return { key: row.key, label, icon: linkIcon([row.farId]), far: linkValue(row.farId), details }
}

// After the properties, by label; a "+ N more" line closes the rows of its label.
const edgeRows = computed(() => {
  return (props.relations?.edgeRows ?? [])
    .map(edgeRow)
    .sort((a, b) => a.label.localeCompare(b.label) || Number(!!a.leftOut) - Number(!!b.leftOut))
})

function propertyRow(key) {
  const label = propertyLabel(props.entity.entityType, key)
  if (!links.value.includes(key)) {
    return { key, label, icon: item(key).icon, values: textValues(props.entity, key) }
  }
  const raw = entityPropertyValues(props.entity, key)
  return { key, label, icon: linkIcon(raw) ?? item(key).icon, values: raw.map(linkValue) }
}

const rows = computed(() => panelProperties(props.entity).map(propertyRow))

const { term, visibleRows, visibleEdgeRows, hasNoMatch } = useEntityPropertiesFilter(rows, edgeRows, () => props.entity.entityId, props.filter)

// One tab stop for the rows; a "+ N more" line is not a row.
const rowKeys = computed(() => [...visibleRows.value, ...visibleEdgeRows.value.filter(row => !row.leftOut)].map(row => row.key))
const { focusedKey, tabindex, focusRow, onRowKeydown } = useRovingRows(useTemplateRef('root'), ':scope > .entity-properties-entry', rowKeys)

// The filter only sees the rows loaded: past the cap, it says the rest is not filtered.
function moreLabel(row) {
  const key = term.value.trim() ? 'entity.view.moreRelationsUnfiltered' : 'entity.view.moreRelations'
  return t(key, { n: Math.min(MAX_EDGES_PER_ROW, row.leftOut), left: row.leftOut })
}

// Once the last page is in, the button goes: its focus moves on to the first row loaded, or to the
// row above when the filter hides every row loaded, rather than to the body.
async function loadMore(row, event) {
  const before = rowKeys.value
  const hadFocus = event?.currentTarget === document.activeElement
  const position = visibleEdgeRows.value.findIndex(item => item.key === row.key)
  const aboveKey = visibleEdgeRows.value[position - 1]?.key
  try {
    await props.relations.loadMore(row.source)
  }
  catch {
    return toast.error(t('entity.view.relationsError'))
  }
  await nextTick()
  const stillThere = visibleEdgeRows.value.some(item => item.key === row.key)
  const first = rowKeys.value.findIndex(key => !before.includes(key))
  const above = rowKeys.value.indexOf(aboveKey)
  const target = first > -1 ? first : above
  if (hadFocus && !stillThere && target > -1) {
    focusRow(target)
  }
}

// Typed keys stay here: the panel shortcuts (Escape, "t" then an arrow) listen on the window. Down
// goes on to the rows.
function onFilterKeydown(event) {
  event.stopPropagation()
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    focusRow(0)
  }
}
</script>

<template>
  <div
    ref="root"
    class="entity-properties"
    @keydown="onRowKeydown"
  >
    <p
      v-if="relations?.error"
      class="entity-properties__error text-danger-emphasis"
      role="alert"
    >
      {{ t('entity.view.relationsError') }}
    </p>
    <div
      class="entity-properties__filter mb-3"
      @keydown="onFilterKeydown"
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
      :tabindex="tabindex(row.key)"
      @focus="focusedKey = row.key"
    />
    <template
      v-for="row in visibleEdgeRows"
      :key="row.key"
    >
      <div
        v-if="row.leftOut"
        class="entity-properties__more"
      >
        <button-icon
          :icon-left="IPhCaretDown"
          icon-left-variant="primary"
          variant="outline-tertiary"
          size="sm"
          class="entity-properties__left-out text-nowrap"
          :loading="row.loading"
          :aria-disabled="row.loading"
          @click="loadMore(row, $event)"
        >
          {{ moreLabel(row) }}
        </button-icon>
      </div>
      <entity-properties-edge
        v-else
        :label="row.label"
        :icon="row.icon"
        :far="row.far"
        :tabindex="tabindex(row.key)"
        :details="row.details"
        @focus="focusedKey = row.key"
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
.entity-properties__more {
  padding-block: $spacer-xs;
  margin-inline-start: calc(#{$spacer-xxs} + #{$entity-properties-value-offset});
}
</style>
