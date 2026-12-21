<script setup>
import { useI18n } from 'vue-i18n'

import EntityCard from '@/components/Entity/EntityCard/EntityCard'
import EntityCardPlaceholder from '@/components/Entity/EntityCard/EntityCardPlaceholder'
import RowPaginationEntities from '@/components/RowPagination/RowPaginationEntities'

defineProps({
  /**
   * Shows the creation date on each card (a list setting).
   */
  showCreatedAt: {
    type: Boolean,
    default: false
  },
  /**
   * The entries to show, each `{ hit, project, to }`: the elasticsearch hit, the project read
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
  }
})

const page = defineModel('page', { type: Number, default: 1 })

const { t } = useI18n()
</script>

<template>
  <div class="entity-entries-grid">
    <div class="entity-entries-grid__header d-flex align-items-center">
      <row-pagination-entities
        v-model="page"
        :total-rows="total"
        :per-page="perPage"
        compact
      />
    </div>
    <div
      v-if="loading"
      class="entity-entries-grid__list"
    >
      <entity-card-placeholder :repeat="6" />
    </div>
    <div
      v-else-if="entries.length"
      class="entity-entries-grid__list"
    >
      <entity-card
        v-for="entry in entries"
        :key="`${entry.hit._index}/${entry.hit._id}`"
        class="h-100 border"
        :entity="entry.hit._source"
        :project="entry.project"
        :to="entry.to"
        :show-created-at="showCreatedAt"
      />
    </div>
    <p
      v-else-if="error !== null"
      class="entity-entries-grid__error p-3 text-secondary text-center"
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
  </div>
</template>

<style lang="scss" scoped>
.entity-entries-grid {
  padding-bottom: $spacer;

  &__header {
    height: calc(2.875rem + #{$spacer * 2});
  }

  &__list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: $spacer;
  }
}
</style>
