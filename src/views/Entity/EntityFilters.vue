<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import difference from 'lodash/difference'
import groupBy from 'lodash/groupBy'
import intersection from 'lodash/intersection'
import isEqual from 'lodash/isEqual'
import omitBy from 'lodash/omitBy'
import without from 'lodash/without'

import EntityFilterDateRange from '@/components/Entity/EntityFilters/EntityFilterDateRange'
import EntityFilterFileTypes from '@/components/Entity/EntityFilters/EntityFilterFileTypes'
import EntityFilterList from '@/components/Entity/EntityFilters/EntityFilterList'
import EntityFilterPath from '@/components/Entity/EntityFilters/EntityFilterPath'
import FilterTypeOverlay from '@/components/Filter/FilterType/FilterTypeOverlay'
import FiltersPanel from '@/components/FiltersPanel/FiltersPanel'
import FiltersPanelSection from '@/components/FiltersPanel/FiltersPanelSection'
import { elasticsearch } from '@/api/elasticsearch'
import { hitProject } from '@/api/elasticsearch/entities'
import { useCore } from '@/composables/useCore'
import { entityTypeFamily, entityTypeLabel } from '@/composables/useEntityProperties'
import { useEntityFilters } from '@/composables/useEntityFilters'
import { useViews } from '@/composables/useViews'
import { ENTITY_FIELD } from '@/enums/entityFields'
import { FILTER_SECTION } from '@/enums/filterSections'
import { useEntityStore } from '@/store/modules/entity'

defineOptions({ name: 'EntityFilters' })

function entityTypeOption(value) {
  const label = entityTypeLabel(value)
  const { icon } = entityTypeFamily('ftm', value)
  return { label, icon }
}

const core = useCore()

function projectOption(value) {
  const project = core.findProject(value)
  return { label: project?.label ?? value }
}

// Here rather than in the registry: the entity type labels and icons read the ontology store,
// which the registry cannot import.
const OPTION_FORMATTERS = Object.freeze({
  [ENTITY_FIELD.ENTITY_TYPE]: entityTypeOption,
  [ENTITY_FIELD.PROJECT]: projectOption
})

const components = { EntityFilterDateRange, EntityFilterFileTypes, EntityFilterList, EntityFilterPath }
// Above the path tree rows (11) and their sticky counts (21), which beat the overlay's default 10.
const REBUILD_OVERLAY_Z_INDEX = 30
// Stored by the same backend change as the source documents, so they need the same rebuild.
const REBUILT_ENTITY_FILTERS = [ENTITY_FIELD.CREATED_AT, ENTITY_FIELD.CREATORS]

function extraPropsOf(filter) {
  if (filter.component === 'EntityFilterPath') {
    return { projects: pathProjects.value }
  }
  if (filter.component === 'EntityFilterFileTypes') {
    return { projects: pickedProjects.value }
  }
  if (REBUILT_ENTITY_FILTERS.includes(filter.name)) {
    return { overlayShow: isRebuildNeeded.value && !selectedOf(filter.name).length }
  }
  return {}
}

const { t, te, fallbackLocale } = useI18n()
const entityStore = useEntityStore()
const { values, excludeFilters, setFilter } = useEntityFilters()
const { toggleFilters } = useViews()

// From the store, so a filter a plugin registers gets its row. A section shows up with its first
// filter, in the order of the filters.
const filtersBySection = computed(() => groupBy(entityStore.instantiatedFilters, 'section'))

// A plugin filter may come without its own translation: its raw name beats an i18n key.
// te only looks at the current locale, while t falls back to the default one.
function translated(key, fallback) {
  const exists = te(key) || te(key, fallbackLocale.value)
  return exists ? t(key) : fallback
}

function optionsOf(filter) {
  const { name } = filter
  const facet = entityStore.facets[name] ?? []
  return facet.map(({ value, count }) => {
    const format = OPTION_FORMATTERS[name]
    if (format) {
      return { value, count, ...format(value) }
    }
    const label = filter.itemLabel(value)
    return { value, count, label: translated(label, label) }
  })
}

const optionsByName = computed(() => {
  const entries = entityStore.instantiatedFilters.map(filter => [filter.name, optionsOf(filter)])
  return Object.fromEntries(entries)
})

// The URL only holds a new selection once its batched update lands: a second tick before then
// would build on the stale one and drop the first.
const pendingSelected = ref({})

function isLanded(selected, name) {
  const current = values.value[name] ?? []
  return isEqual(selected, current)
}

watch(values, () => {
  pendingSelected.value = omitBy(pendingSelected.value, isLanded)
})

function selectedOf(name) {
  return pendingSelected.value[name] ?? values.value[name] ?? []
}

// The URL holds no exclude flag while nothing is ticked, so it is kept here until a value is.
const pendingExcludeFilters = ref([])

// The URL says whether a filter excludes only while it holds a selection the user has not changed since.
function isExcluded(name) {
  const isPending = Object.hasOwn(pendingSelected.value, name)
  const fromUrl = !isPending && values.value[name]?.length
  const excluded = fromUrl ? excludeFilters.value : pendingExcludeFilters.value
  return excluded.includes(name)
}

function toggled(names, name, isOn) {
  const others = without(names, name)
  return isOn ? [...others, name] : others
}

function setExclude(name, exclude) {
  pendingExcludeFilters.value = toggled(pendingExcludeFilters.value, name, exclude)
  const selected = selectedOf(name)
  if (selected.length) {
    pendingSelected.value = { ...pendingSelected.value, [name]: selected }
    setFilter(name, { values: selected, exclude })
  }
}

// Kept here too: once the last value is unticked, the URL no longer says the filter excludes.
function setSelected(name, selected) {
  const exclude = isExcluded(name)
  pendingExcludeFilters.value = toggled(pendingExcludeFilters.value, name, exclude)
  pendingSelected.value = { ...pendingSelected.value, [name]: selected }
  setFilter(name, { values: selected, exclude })
}

// Decided once per filter, like the document filters: unticking the last value keeps it open.
const collapsedFilters = ref({})

function collapseUntouched(filters) {
  const untouched = filters.filter(({ name }) => !Object.hasOwn(collapsedFilters.value, name))
  const entries = untouched.map(({ name }) => [name, !selectedOf(name).length])
  collapsedFilters.value = { ...collapsedFilters.value, ...Object.fromEntries(entries) }
}

function setCollapse(name, collapse) {
  collapsedFilters.value = { ...collapsedFilters.value, [name]: collapse }
}

watch(() => entityStore.instantiatedFilters, collapseUntouched, { immediate: true })

function isContextualized(name) {
  return entityStore.contextualizeFilters.includes(name)
}

// A new array rather than a push: the list refreshes when the store holds another array.
function setContextualize(name, contextualize) {
  entityStore.contextualizeFilters = toggled(entityStore.contextualizeFilters, name, contextualize)
}

const readyProjects = ref([])
const entityProjects = ref([])

// The list searches the projects of the project filter, every project of the user without one.
const pickedProjects = computed(() => {
  const picked = values.value[ENTITY_FIELD.PROJECT] ?? []
  if (!picked.length) {
    return entityStore.projects
  }
  if (excludeFilters.value.includes(ENTITY_FIELD.PROJECT)) {
    return difference(entityStore.projects, picked)
  }
  return picked
})

// The same array while the projects stay the same: the tree reloads whenever it gets another one.
const pathProjects = computed((previous) => {
  const projects = intersection(readyProjects.value, pickedProjects.value)
  return isEqual(previous, projects) ? previous : projects
})

const isRebuildNeeded = computed(() => {
  const hasEntities = pickedProjects.value.some(project => entityProjects.value.includes(project))
  const hasReady = pickedProjects.value.some(project => readyProjects.value.includes(project))
  return hasEntities && !hasReady
})

function isCovered(section) {
  return section === FILTER_SECTION.SOURCE_DOCUMENT && isRebuildNeeded.value
}

const rebuildDescription = computed(() => {
  const isPlural = pickedProjects.value.length > 1
  return isPlural ? t('entity.filters.rebuild.descriptionPlural') : t('entity.filters.rebuild.description')
})

function bucketProject(bucket) {
  const hit = { _index: bucket.key }
  return hitProject(hit)
}

function bucketProjects(aggregation) {
  const buckets = aggregation?.buckets ?? []
  return buckets.map(bucketProject)
}

let probeController = null

async function probeSourceDocuments() {
  probeController?.abort()
  const controller = new AbortController()
  probeController = controller
  const { signal } = controller
  readyProjects.value = []
  entityProjects.value = []
  const request = elasticsearch.countEntitySourceDocuments({ indices: entityStore.projects, signal })
  const result = await request.catch(() => null)
  if (signal.aborted) {
    return
  }
  // Without an answer, the tree tries every project rather than staying empty for the whole visit.
  if (!result) {
    readyProjects.value = [...entityStore.projects]
    return
  }
  const { aggregations } = result
  readyProjects.value = bucketProjects(aggregations?.ready?.projects)
  entityProjects.value = bucketProjects(aggregations?.projects)
}

watch(() => entityStore.projects, probeSourceDocuments, { immediate: true })
onBeforeUnmount(() => probeController?.abort())
</script>

<template>
  <filters-panel
    no-search
    @close="toggleFilters = false"
  >
    <filters-panel-section
      v-for="(filters, section) in filtersBySection"
      :key="section"
      :title="translated(`entity.filters.sections.${section}`, section)"
    >
      <filter-type-overlay
        :show="isCovered(section)"
        :z-index="REBUILD_OVERLAY_Z_INDEX"
      >
        <component
          :is="components[filter.component]"
          v-for="filter in filters"
          :key="filter.name"
          :selected="selectedOf(filter.name)"
          :exclude="isExcluded(filter.name)"
          :contextualize="isContextualized(filter.name)"
          :collapse="collapsedFilters[filter.name]"
          :name="filter.name"
          :title="translated(`entity.filters.${filter.name}`, filter.name)"
          :icon="filter.icon"
          :options="optionsByName[filter.name]"
          :loading="entityStore.isCountingFacets"
          :hide-search="filter.hideSearch"
          :inert="isCovered(section) || null"
          v-bind="extraPropsOf(filter)"
          @update:selected="setSelected(filter.name, $event)"
          @update:exclude="setExclude(filter.name, $event)"
          @update:contextualize="setContextualize(filter.name, $event)"
          @update:collapse="setCollapse(filter.name, $event)"
        >
          <template #overlay>
            <div
              class="text-center"
              role="status"
            >
              <strong class="d-block">{{ t('entity.filters.rebuild.filterTitle') }}</strong>
              {{ rebuildDescription }}
            </div>
          </template>
        </component>
        <template #overlay>
          <div
            class="text-center"
            role="status"
          >
            <strong class="d-block">{{ t('entity.filters.rebuild.title') }}</strong>
            {{ rebuildDescription }}
          </div>
        </template>
      </filter-type-overlay>
    </filters-panel-section>
  </filters-panel>
</template>
