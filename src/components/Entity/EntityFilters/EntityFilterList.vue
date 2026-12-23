<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import FiltersPanelSectionFilter from '@/components/FiltersPanel/FiltersPanelSectionFilter'
import FiltersPanelSectionFilterEntry from '@/components/FiltersPanel/FiltersPanelSectionFilterEntry'

defineOptions({ name: 'EntityFilterList' })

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
   * The rows: the value the URL holds, the label shown, the number of entities and, optionally, an icon.
   */
  options: {
    type: Array,
    default: () => []
  },
  loading: {
    type: Boolean
  }
})

const { t } = useI18n()

const search = ref('')

const isAll = computed(() => selected.value.length === 0)

const visibleOptions = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return props.options.filter(option => option.label.toLowerCase().includes(needle))
})

function clear(ticked) {
  if (ticked) {
    selected.value = []
  }
}
</script>

<template>
  <filters-panel-section-filter
    v-model:contextualize="contextualize"
    v-model:exclude="exclude"
    v-model:search="search"
    :title="title"
    :icon="icon"
    :name="name"
    :count="selected.length"
    :loading="loading"
    :search-placeholder="t('entity.filters.search')"
    hide-expand
    hide-sort
  >
    <template
      v-if="$slots.overlay"
      #overlay
    >
      <slot name="overlay" />
    </template>
    <filters-panel-section-filter-entry
      :model-value="isAll"
      :disabled="isAll"
      :label="t('entity.filters.all')"
      hide-count
      @update:model-value="clear"
    />
    <b-form-checkbox-group v-model="selected">
      <filters-panel-section-filter-entry
        v-for="option in visibleOptions"
        :key="option.value"
        :name="`${name}-${option.value}`"
        :label="option.label"
        :count="option.count"
        :value="option.value"
        :icon="option.icon"
      />
    </b-form-checkbox-group>
  </filters-panel-section-filter>
</template>
