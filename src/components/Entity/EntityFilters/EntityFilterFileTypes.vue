<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import ButtonToggleContentTypesView from '@/components/Button/ButtonToggleContentTypesView'
import ContentTypesAll from '@/components/ContentTypes/ContentTypesAll'
import ContentTypesCategories from '@/components/ContentTypes/ContentTypesCategories/ContentTypesCategories'
import ContentTypesCategory from '@/components/ContentTypes/ContentTypesCategories/ContentTypesCategory'
import ContentTypesCategoryName from '@/components/ContentTypes/ContentTypesCategories/ContentTypesCategoryName'
import ContentTypesEntry from '@/components/ContentTypes/ContentTypesCategories/ContentTypesEntry'
import FiltersPanelSectionFilter from '@/components/FiltersPanel/FiltersPanelSectionFilter'
import { useContentTypeCategories } from '@/composables/useContentTypeCategories'
import { useContentTypeCategoryCollapse } from '@/composables/useContentTypeCategoryCollapse'
import { useContentTypeCategoryLabel } from '@/composables/useContentTypeCategoryLabel'
import { useContentTypeGroupedView } from '@/composables/useContentTypeGroupedView'
import { useContentTypeSearchFilter } from '@/composables/useContentTypeSearchFilter'
import { NO_LOCKS, useContentTypeSelection } from '@/composables/useContentTypeSelection'
import { useContentTypeSort } from '@/composables/useContentTypeSort'
import { isContentTypeCategory } from '@/store/filters/entities/EntityFilterContentType'
import settings from '@/utils/settings'

defineOptions({ name: 'EntityFilterFileTypes' })

const contextualize = defineModel('contextualize', { type: Boolean })
const exclude = defineModel('exclude', { type: Boolean })
const selected = defineModel('selected', { type: Array, default: () => [] })

const props = defineProps({
  /**
   * The filter name, used to name its rows.
   */
  name: {
    type: String,
    required: true
  },
  title: {
    type: String,
    required: true
  },
  icon: {
    type: [String, Object, Array]
  },
  /**
   * The content types then the categories: the value the URL holds and the number of entities.
   */
  options: {
    type: Array,
    default: () => []
  },
  loading: {
    type: Boolean
  },
  /**
   * The searched projects.
   */
  projects: {
    type: Array,
    default: () => []
  }
})

const { t } = useI18n()
const grouped = useContentTypeGroupedView()
const categoryLabelFor = useContentTypeCategoryLabel()
const { isCollapsed, toggleCollapse } = useContentTypeCategoryCollapse()

const filter = { name: props.name }
const sort = { sortBy: settings.filter.sortBy, orderBy: settings.filter.orderBy }

const typeOptions = computed(() => props.options.filter(option => !isContentTypeCategory(option.value)))
const categoryOptions = computed(() => props.options.filter(option => isContentTypeCategory(option.value)))

const entries = computed(() => {
  return typeOptions.value.map(({ value, count }) => ({ item: { key: value, doc_count: count } }))
})

const categoryCounts = computed(() => {
  const pairs = categoryOptions.value.map(({ value, count }) => [value, count])
  return Object.fromEntries(pairs)
})

const contentTypes = computed(() => typeOptions.value.map(option => option.value))
const groupedContentTypes = computed(() => (grouped.value ? contentTypes.value : []))
const { categories } = useContentTypeCategories(groupedContentTypes)

// A promote or demote writes twice in a tick: the second write builds on this draft, not on the
// selected prop, which the parent has not sent back yet.
const draft = ref(null)

const current = computed(() => draft.value ?? selected.value)

watch(selected, () => {
  draft.value = null
})

function write(values) {
  draft.value = values
  selected.value = values
}

const selection = {
  contentTypes: () => current.value.filter(value => !isContentTypeCategory(value)),
  categories: () => current.value.filter(isContentTypeCategory),
  setContentTypes: values => write([...values, ...selection.categories()]),
  setCategories: values => write([...selection.contentTypes(), ...values]),
  isExcluded: () => false
}

const {
  isEntrySelected,
  isEntryRetainedDuringSearch,
  categoryAllSelected,
  categoryIndeterminate,
  toggleCategory,
  toggleEntry
} = useContentTypeSelection({ filter, categories, hideLock: true, selection, locks: NO_LOCKS })

const {
  query,
  hasQuery,
  visibleTypesFor,
  visibleEntries,
  filteredCategoryPairs
} = useContentTypeSearchFilter({
  contentTypes,
  categories,
  categoryLabelFor,
  isContentTypeRetained: isEntryRetainedDuringSearch
})

const {
  entryCount,
  categoryCount,
  sortedCategoryEntries,
  sortedTypesFor
} = useContentTypeSort({ entries, filter, categoryLabelFor, filteredCategoryPairs, sort, categoryCounts })

const isCategoryExpanded = category => !isCollapsed(category) || hasQuery.value

const isAll = computed(() => current.value.length === 0)

const isLegacyIndex = computed(() => {
  const hasTypes = typeOptions.value.some(option => option.count > 0)
  const hasCategories = categoryOptions.value.some(option => option.count > 0)
  return grouped.value && hasTypes && !hasCategories
})

const legacyDescription = computed(() => {
  const isPlural = props.projects.length > 1
  return isPlural ? t('filter.fileTypes.legacyIndex.descriptionPlural') : t('filter.fileTypes.legacyIndex.description')
})

function clear(ticked) {
  if (ticked) {
    write([])
  }
}
</script>

<template>
  <filters-panel-section-filter
    v-model:contextualize="contextualize"
    v-model:exclude="exclude"
    v-model:search="query"
    :title="title"
    :icon="icon"
    :name="name"
    :count="typeOptions.length"
    :loading="loading"
    :search-placeholder="t('entity.filters.search')"
    :overlay-show="isLegacyIndex"
    hide-expand
    hide-sort
    flush
  >
    <template #overlay>
      <div class="text-center">
        <p class="fw-bold mb-1">
          {{ t('filter.fileTypes.legacyIndex.title') }}
        </p>
        <p class="small mb-0">
          {{ legacyDescription }}
        </p>
      </div>
    </template>
    <content-types-all
      :model-value="isAll"
      @update:model-value="clear"
    />
    <content-types-categories>
      <template v-if="grouped">
        <content-types-category
          v-for="[category, types] in sortedCategoryEntries"
          :key="category"
        >
          <content-types-category-name
            :category="category"
            :count="categoryCount(types, category)"
            :model-value="categoryAllSelected(category, types)"
            :indeterminate="categoryIndeterminate(category, types)"
            :collapse="!isCategoryExpanded(category)"
            hide-lock
            @update:model-value="toggleCategory(category, types, $event)"
            @update:collapse="toggleCollapse(category, $event)"
          />
          <b-collapse :model-value="isCategoryExpanded(category)">
            <content-types-entry
              v-for="contentType in sortedTypesFor(visibleTypesFor(category, types))"
              :key="contentType"
              :content-type="contentType"
              :count="entryCount(contentType)"
              :model-value="isEntrySelected(contentType)"
              hide-lock
              @update:model-value="toggleEntry(contentType, $event)"
            />
          </b-collapse>
        </content-types-category>
      </template>
      <template v-else>
        <content-types-entry
          v-for="entry in visibleEntries(entries)"
          :key="entry.item.key"
          :content-type="entry.item.key"
          :count="entry.item.doc_count"
          :model-value="isEntrySelected(entry.item.key)"
          hide-lock
          @update:model-value="toggleEntry(entry.item.key, $event)"
        />
      </template>
    </content-types-categories>
    <template #actions>
      <button-toggle-content-types-view v-model:grouped="grouped" />
    </template>
  </filters-panel-section-filter>
</template>
