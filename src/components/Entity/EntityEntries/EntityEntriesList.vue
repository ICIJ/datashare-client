<script setup>
import { computed, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import EntityCard from '@/components/Entity/EntityCard/EntityCard'
import EntityCardPlaceholder from '@/components/Entity/EntityCard/EntityCardPlaceholder'
import ItemEntriesList from '@/components/Item/ItemEntriesList'
import RowPaginationEntities from '@/components/RowPagination/RowPaginationEntities'
import { DISPLAY, displayValidator } from '@/enums/documentFloating'

const props = defineProps({
  /**
   * Shows the creation date on each card (a list setting).
   */
  showCreatedAt: {
    type: Boolean,
    default: false
  },
  /**
   * The entries to list, each `{ hit, project, to }`: the elasticsearch hit, the project read
   * from its index, and the route its card opens.
   */
  entries: {
    type: Array,
    default: () => []
  },
  total: {
    type: Number,
    default: 0
  },
  perPage: {
    type: Number,
    default: 25
  },
  loading: {
    type: Boolean
  },
  /**
   * Why the list could not be loaded, shown in place of the empty message.
   */
  error: {
    type: String,
    default: null
  },
  /**
   * Which column of the split view is visible.
   */
  display: {
    type: String,
    default: DISPLAY.BOTH,
    validator: displayValidator
  }
})

const page = defineModel('page', { type: Number, default: 1 })

const { t } = useI18n()
const route = useRoute()
const elementRef = useTemplateRef('element')

const isEntityRoute = computed(() => route.name === 'entity.view')

// An entity id is only unique within its project, so the project is part of what is open.
const activeEntryKey = computed(() => {
  return isEntityRoute.value ? `${route.params.project}/${route.params.id}` : null
})

const entryKey = function ({ project, hit }) {
  return `${project}/${hit._id}`
}

const isActiveEntry = function (entry) {
  return entryKey(entry) === activeEntryKey.value
}

// The route params land inside quoted attribute values, where only a quote or a backslash can
// break the selector. CSS.escape would do it too, but jsdom does not implement it.
const escapeAttributeValue = function (value) {
  return String(value).replace(/["\\]/g, '\\$&')
}

const entityCardSelector = function ({ project, id }) {
  return `.entity-card[data-entry-project="${escapeAttributeValue(project)}"][data-entry-id="${escapeAttributeValue(id)}"]`
}

// Null while the list loads: a deep link names its entity before the cards exist, so the scroll
// waits for them instead of firing once on an empty list.
const scrollTargetKey = computed(() => (props.loading ? null : activeEntryKey.value))

const scrollActiveEntityCardIntoView = function () {
  if (!scrollTargetKey.value) {
    return
  }
  elementRef.value?.scrollIntoView(entityCardSelector(route.params))
}

watch(scrollTargetKey, scrollActiveEntityCardIntoView, { flush: 'post' })
</script>

<template>
  <item-entries-list
    ref="element"
    class="entity-entries-list"
    :entries="entries"
    :loading="loading"
    :display="display"
  >
    <template #header>
      <div class="entity-entries-list__header d-flex align-items-center">
        <row-pagination-entities
          v-model="page"
          :total-rows="total"
          :per-page="perPage"
          compact
        />
      </div>
    </template>
    <template #placeholder>
      <entity-card-placeholder :repeat="5" />
    </template>
    <template #entries>
      <entity-card
        v-for="entry in entries"
        :key="`${entry.hit._index}/${entry.hit._id}`"
        :entity="entry.hit._source"
        :project="entry.project"
        :to="entry.to"
        :show-created-at="showCreatedAt"
        :active="isActiveEntry(entry)"
        :data-entry-project="entry.project"
        :data-entry-id="entry.hit._id"
      />
    </template>
    <template #empty>
      <p
        v-if="error !== null"
        class="entity-entries-list__error p-3 text-secondary text-center"
        role="alert"
      >
        {{ t('entity.errorStateLabel') }}
        <span
          v-if="error"
          class="d-block small text-secondary-emphasis mt-2"
        >{{ error }}</span>
      </p>
      <p
        v-else
        class="p-3 text-secondary text-center"
      >
        {{ t('entity.emptyStateLabel') }}
      </p>
    </template>
    <slot />
  </item-entries-list>
</template>

<style lang="scss" scoped>
.entity-entries-list {
  &__header {
    height: calc(2.875rem + #{$spacer * 2});
  }
}
</style>
