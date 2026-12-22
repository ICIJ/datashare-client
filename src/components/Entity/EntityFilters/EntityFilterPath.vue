<script setup>
import { computed, ref, useTemplateRef, watch } from 'vue'
import isEqual from 'lodash/isEqual'
import omit from 'lodash/omit'
import uniq from 'lodash/uniq'
import without from 'lodash/without'

import ButtonTogglePathTreeView from '@/components/Button/ButtonTogglePathTreeView'
import FiltersPanelSectionFilter from '@/components/FiltersPanel/FiltersPanelSectionFilter'
import PathTree from '@/components/PathTree/PathTree'
import { entitiesIndex, entitySelectionQuery } from '@/api/elasticsearch/entities'
import { useCore } from '@/composables/useCore'
import { refWhenever } from '@/composables/refWhenever'
import { usePath } from '@/composables/usePath'
import { LAYOUTS } from '@/enums/pathTree'
import { useEntityStore } from '@/store/modules/entity'

defineOptions({ name: 'EntityFilterPath' })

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
  options: {
    type: Array,
    default: () => []
  },
  loading: {
    type: Boolean
  },
  /**
   * The projects whose entities index the tree browses.
   */
  projects: {
    type: Array,
    default: () => []
  }
})

const core = useCore()
const entityStore = useEntityStore()
const tree = useTemplateRef('tree')
const nested = ref(true)
const path = ref(core.getDefaultDataDir())
const openPaths = ref([])
const { getAncestorPaths } = usePath(selected)

const opened = refWhenever(collapse, value => value === false)

const indices = computed(() => props.projects.map(entitiesIndex))

const layout = computed({
  get: () => (nested.value ? LAYOUTS.TREE : LAYOUTS.LIST),
  set: (value) => {
    nested.value = value === LAYOUTS.TREE
  }
})

watch(selected, (paths, previous) => {
  if (!paths.length || isEqual(paths, previous)) {
    return
  }
  const basePath = path.value
  const ancestorsOf = selectedPath => getAncestorPaths(selectedPath, basePath).slice(0, -1)
  const ancestors = paths.flatMap(ancestorsOf)
  openPaths.value = uniq([...openPaths.value, ...ancestors])
}, { immediate: true })

function preBodyBuild(body) {
  if (!contextualize.value) {
    return body
  }
  const { query, links, values, excludeFilters, instantiatedFilters: filters } = entityStore
  const selection = entitySelectionQuery({ query, links, filters, values, excludeFilters, without: props.name })
  body.andQuery('bool', selection.bool)
  return body
}

function reloadData() {
  tree.value?.reloadData()
}

watch(contextualize, reloadData)

// The tree ignores its own selection: ticking a folder gives the same rows.
function contextInputs() {
  const { query, links, values, excludeFilters } = entityStore
  const otherValues = omit(values, props.name)
  const otherExcludeFilters = without(excludeFilters, props.name)
  return JSON.stringify([query, links, otherValues, otherExcludeFilters])
}

watch(contextInputs, () => {
  if (contextualize.value) {
    reloadData()
  }
})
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
    flush
  >
    <div
      v-if="opened"
      class="filter-type-path__tree"
    >
      <path-tree
        ref="tree"
        v-model:selected-paths="selected"
        v-model:open-paths="openPaths"
        v-model:path="path"
        :indices="indices"
        :layout="layout"
        :pre-body-build="preBodyBuild"
        field-prefix="sourceDocuments."
        include-children-documents
        compact
        no-documents
        no-stats
        no-label
        no-search
        no-search-link
        no-tree
        no-fold
        select-mode
        multiple
      />
    </div>
    <template #actions>
      <button-toggle-path-tree-view v-model:active="nested" />
    </template>
  </filters-panel-section-filter>
</template>

<style lang="scss" src="@/components/Filter/FilterType/FilterTypePathTree.scss"></style>
