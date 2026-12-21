<script setup>
import { computed, h, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import groupBy from 'lodash/groupBy'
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

function extraPropsOf(filter) {
  return filter.component === 'EntityFilterPath' ? { projects: readyProjects.value } : {}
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

function isContextualized(name) {
  return entityStore.contextualizeFilters.includes(name)
}

// A new array rather than a push: the list refreshes when the store holds another array.
function setContextualize(name, contextualize) {
  entityStore.contextualizeFilters = toggled(entityStore.contextualizeFilters, name, contextualize)
}

const readyProjects = ref([])
const entityCount = ref(0)
const isProbed = ref(false)

const isRebuildNeeded = computed(() => {
  return isProbed.value && entityCount.value > 0 && !readyProjects.value.length
})

const isPlural = computed(() => entityStore.projects.length > 1)

let probeController = null

async function probeSourceDocuments() {
  probeController?.abort()
  const controller = new AbortController()
  probeController = controller
  const { signal } = controller
  try {
    const result = await elasticsearch.countEntitySourceDocuments({ indices: entityStore.projects, signal })
    if (signal.aborted) {
      return
    }
    const buckets = result?.aggregations?.ready?.projects?.buckets ?? []
    readyProjects.value = buckets.map(bucket => hitProject({ _index: bucket.key }))
    entityCount.value = result?.hits?.total?.value ?? 0
    isProbed.value = true
  }
  catch {
    if (!signal.aborted) {
      isProbed.value = false
    }
  }
}

function SectionBody(props, { slots }) {
  if (props.section !== FILTER_SECTION.SOURCE_DOCUMENT) {
    return slots.default()
  }
  return h(FilterTypeOverlay, { show: isRebuildNeeded.value }, slots)
}

SectionBody.props = ['section']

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
      <section-body :section="section">
        <component
          :is="components[filter.component]"
          v-for="filter in filters"
          :key="filter.name"
          :selected="selectedOf(filter.name)"
          :exclude="isExcluded(filter.name)"
          :contextualize="isContextualized(filter.name)"
          :name="filter.name"
          :title="translated(`entity.filters.${filter.name}`, filter.name)"
          :icon="filter.icon"
          :options="optionsByName[filter.name]"
          :loading="entityStore.isCountingFacets"
          :hide-search="filter.hideSearch"
          v-bind="extraPropsOf(filter)"
          @update:selected="setSelected(filter.name, $event)"
          @update:exclude="setExclude(filter.name, $event)"
          @update:contextualize="setContextualize(filter.name, $event)"
        />
        <template #overlay>
          <div class="text-center">
            <strong class="d-block">{{ t('entity.filters.rebuild.title') }}</strong>
            {{ t(isPlural ? 'entity.filters.rebuild.descriptionPlural' : 'entity.filters.rebuild.description') }}
          </div>
        </template>
      </section-body>
    </filters-panel-section>
  </filters-panel>
</template>
