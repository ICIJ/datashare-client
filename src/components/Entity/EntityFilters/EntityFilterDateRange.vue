<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { useI18n } from 'vue-i18n'

import FiltersPanelSectionFilter from '@/components/FiltersPanel/FiltersPanelSectionFilter'
import FiltersPanelSectionFilterEntry from '@/components/FiltersPanel/FiltersPanelSectionFilterEntry'
import FormControlDateRange from '@/components/Form/FormControl/FormControlDateRange/FormControlDateRange'
import { refWhenever } from '@/composables/refWhenever'
import { DATE_INTERVAL } from '@/enums/dateIntervals'

defineOptions({ name: 'EntityFilterDateRange' })

const ColumnChartPicker = defineAsyncComponent(() => import('@/components/ColumnChartPicker'))

const collapse = defineModel('collapse', { type: Boolean })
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
   * The years of the chart: the start of the year in milliseconds, the label and the number of entities.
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

const opened = refWhenever(collapse, value => value === false)

const isAll = computed(() => selected.value.length === 0)

const buckets = computed(() => {
  return props.options.map(option => ({ key: Number(option.value), doc_count: option.count }))
})

const range = computed({
  get() {
    const [value = null] = selected.value
    if (!value) {
      return null
    }
    const [start, end = start] = value.split(':').map(Number)
    return { start: new Date(start), end: new Date(end) }
  },
  set(value) {
    if (!value?.start || !value?.end) {
      return
    }
    const start = new Date(value.start).getTime()
    const end = new Date(value.end).setUTCHours(23, 59, 59, 999)
    selected.value = [`${start}:${end}`]
  }
})

function clear(ticked) {
  if (ticked) {
    selected.value = []
  }
}
</script>

<template>
  <filters-panel-section-filter
    v-model:collapse="collapse"
    v-model:contextualize="contextualize"
    v-model:exclude="exclude"
    :title="title"
    :icon="icon"
    :name="name"
    :count="selected.length"
    :loading="loading"
    hide-search
    hide-sort
    hide-expand
    hide-contextualize
  >
    <filters-panel-section-filter-entry
      :model-value="isAll"
      :disabled="isAll"
      :label="t('entity.filters.all')"
      hide-count
      @update:model-value="clear"
    />
    <form-control-date-range
      v-model="range"
      size="sm"
    />
    <column-chart-picker
      v-if="opened && options.length > 1"
      v-model="range"
      class="mx-1 mt-3"
      :data="buckets"
      :interval="DATE_INTERVAL.YEAR"
    />
  </filters-panel-section-filter>
</template>
