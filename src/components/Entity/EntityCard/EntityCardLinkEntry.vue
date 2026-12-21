<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import omit from 'lodash/omit'

import CardPropertiesEntry from '@/components/Card/CardPropertiesEntry'
import { entityCaption, entityTypeFamily, propertyLabel, MAX_VALUES } from '@/composables/useEntityProperties'
import { ENTITY_VIEW_QUERY_KEYS } from '@/enums/entityList'
import { extendEntityTrail } from '@/utils/entityTrail'

const props = defineProps({
  entity: {
    type: Object
  },
  /**
   * The link property the row stands for, which labels the row when `title` is not set: the
   * namespaced property of a direct link (`ftm_addressEntity`), or the far end of the edge of a
   * reverse one (`employer`).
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
  },
  /**
   * How many links of the row were never loaded: the edges a reverse row's cap left out.
   */
  leftOut: {
    type: Number,
    default: 0
  },
  /**
   * The route of the card's entity: its links leave it as their trail, so the back of a linked
   * entity goes to the card's.
   */
  cardRoute: {
    type: Object,
    default: null
  }
})

const { t } = useI18n()
const route = useRoute()

const label = computed(() => props.title ?? propertyLabel(props.entity?.entityType, props.property))

// One icon for the row: the family of the first linked entity, since a property's range is one
// schema and its entities share a family.
const icon = computed(() => {
  const [{ _source: first }] = props.linked
  return entityTypeFamily(first.model, first.entityType).icon
})

// Keeps the list query, so following a link neither refreshes nor resets the list, and only it:
// the panel's tab and trail are not the list's. The trail starts over from the card's entity.
function linkedRoute(hit) {
  const trail = extendEntityTrail({}, props.cardRoute?.params)
  const query = { ...omit(route.query, ENTITY_VIEW_QUERY_KEYS), from: trail.length ? trail : undefined }
  return { name: 'entity.view', params: { project: props.project, id: hit._id }, query }
}

// Capped like a value row: links clipped by the truncation would stay focusable and clickable
// while invisible. The rest go to the ellipsis tooltip and to screen readers.
const captions = computed(() => props.linked.map(hit => entityCaption(hit._source)))
const links = computed(() => {
  return props.linked.slice(0, MAX_VALUES).map((hit, position) => ({ id: hit._id, caption: captions.value[position], to: linkedRoute(hit) }))
})
const isCapped = computed(() => props.linked.length > MAX_VALUES)
const allCaptions = computed(() => captions.value.join(', '))
const hiddenCaptions = computed(() => captions.value.slice(MAX_VALUES).join(', '))
</script>

<template>
  <card-properties-entry
    class="entity-card-link-entry"
    :title="label"
    :icon="icon"
    label
  >
    <span class="d-flex">
      <span class="entity-card-link-entry__values text-truncate">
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
        <span
          v-if="isCapped"
          class="entity-card-link-entry__more above-stretched-link"
          :title="allCaptions"
          aria-hidden="true"
        >&hellip;</span>
      </span>
      <!-- Outside the truncated values, so a long row never clips its count. -->
      <span
        v-if="leftOut"
        class="entity-card-link-entry__left-out flex-shrink-0 ps-1 text-secondary-emphasis"
      >{{ t('entityCard.moreLinks', { n: leftOut }) }}</span>
    </span>
    <span
      v-if="isCapped"
      class="visually-hidden"
    >{{ hiddenCaptions }}</span>
  </card-properties-entry>
</template>
