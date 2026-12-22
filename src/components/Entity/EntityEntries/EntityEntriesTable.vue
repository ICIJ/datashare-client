<script setup>
import uniq from 'lodash/uniq'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import DisplayDatetime from '@/components/Display/DisplayDatetime'
import EntityCardProperties from '@/components/Entity/EntityCard/EntityCardProperties'
import EntityTypeBadge from '@/components/Entity/EntityTypeBadge/EntityTypeBadge'
import PageTable from '@/components/PageTable/PageTable'
import PageTableTh from '@/components/PageTable/PageTableTh'
import PageTableTr from '@/components/PageTable/PageTableTr'
import PageTableTrPlaceholder from '@/components/PageTable/PageTableTrPlaceholder'
import ProjectButton from '@/components/Project/ProjectButton'
import RowPaginationEntities from '@/components/RowPagination/RowPaginationEntities'
import { entityCaption, entityPropertyValues, featuredProperties } from '@/composables/useEntityProperties'
import { EMPTY_VALUE } from '@/enums/placeholders'

const props = defineProps({
  /**
   * The entries to show, each `{ hit, project, to }`: the elasticsearch hit, the project read
   * from its index, and the route its row opens.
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
  /**
   * Adds a column with the creation date (a list setting).
   */
  showCreatedAt: {
    type: Boolean,
    default: false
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

const COLUMNS = computed(() => {
  const dates = props.showCreatedAt ? ['createdAt'] : []
  return ['name', 'type', 'project', 'sourceDocuments', ...dates, 'properties']
})

const sourceDocumentCount = entity => uniq(entityPropertyValues(entity, 'documentIds')).length
</script>

<template>
  <div class="entity-entries-table">
    <div class="entity-entries-table__header d-flex align-items-center">
      <row-pagination-entities
        v-model="page"
        :total-rows="total"
        :per-page="perPage"
        compact
      />
    </div>
    <page-table
      v-if="loading || entries.length"
      :loading="loading"
    >
      <template #thead>
        <page-table-th
          v-for="column in COLUMNS"
          :key="column"
          :label="t(`entity.table.${column}`)"
        />
      </template>
      <template #waiting>
        <page-table-tr-placeholder
          :properties="COLUMNS"
          :repeat="5"
        />
      </template>
      <page-table-tr
        v-for="entry in entries"
        :key="`${entry.hit._index}/${entry.hit._id}`"
        class="entity-entries-table__row position-relative"
      >
        <td>
          <router-link
            :to="entry.to"
            class="entity-entries-table__row__name fw-medium stretched-link"
          >
            {{ entityCaption(entry.hit._source) }}
          </router-link>
        </td>
        <td>
          <entity-type-badge
            :model="entry.hit._source?.model"
            :entity-type="entry.hit._source?.entityType"
          />
        </td>
        <td>
          <project-button
            :project="entry.project"
            size="sm"
            no-link
            disabled
          />
        </td>
        <td class="text-nowrap">
          {{ sourceDocumentCount(entry.hit._source) }}
        </td>
        <td
          v-if="showCreatedAt"
          class="entity-entries-table__row__created-at text-nowrap"
        >
          <display-datetime
            v-if="entry.hit._source?.createdAt"
            :value="entry.hit._source.createdAt"
          />
          <template v-else>
            {{ EMPTY_VALUE }}
          </template>
        </td>
        <td>
          <!-- The source documents have their own column. -->
          <entity-card-properties
            :entity="entry.hit._source"
            :properties="featuredProperties(entry.hit._source)"
            :index="entry.project"
            :project="entry.project"
            :to="entry.to"
            no-source
          />
        </td>
      </page-table-tr>
    </page-table>
    <p
      v-else-if="error !== null"
      class="entity-entries-table__error p-3 text-secondary text-center"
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
.entity-entries-table {
  &__header {
    height: calc(2.875rem + #{$spacer * 2});
  }
}
</style>
