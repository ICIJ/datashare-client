<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import EntityFilterList from '@/components/Entity/EntityFilters/EntityFilterList'
import FiltersPanel from '@/components/FiltersPanel/FiltersPanel'
import FiltersPanelSection from '@/components/FiltersPanel/FiltersPanelSection'
import { entityTypeLabel } from '@/composables/useEntityProperties'
import { useEntityFilters } from '@/composables/useEntityFilters'
import { useViews } from '@/composables/useViews'
import { useEntityStore } from '@/store/modules/entity'

defineOptions({ name: 'EntityFilters' })

// What the design lists but the entity index cannot filter on yet: they describe documents, or
// depend on the properties a project indexed.
const UNAVAILABLE = Object.freeze({
  entityInfo: ['entitySchema', 'creationDate', 'creator'],
  sourceDocument: ['path', 'fileTypes', 'creationDate', 'language', 'indexingDate', 'extractionLevel', 'hasAttachments'],
  userData: ['starred', 'recommendedBy', 'tags', 'withNotes', 'inFolders', 'commentedBy', 'boardColumn']
})

const { t } = useI18n()
const entityStore = useEntityStore()
const { filters, setFilter } = useEntityFilters()
const { toggleFilters } = useViews()

const typeOptions = computed(() => {
  return entityStore.facets.entityType.map(({ value, count }) => ({ value, count, label: entityTypeLabel(value) }))
})

const projectOptions = computed(() => {
  return entityStore.facets.project.map(({ value, count }) => ({ value, count, label: value }))
})

// The URL holds no exclude flag while nothing is ticked, so it is kept here until a value is.
const pendingExclude = ref({ entityType: false, project: false })

function excludeOf(name) {
  return computed({
    get: () => (filters.value[name].values.length ? filters.value[name].exclude : pendingExclude.value[name]),
    set: (exclude) => {
      pendingExclude.value[name] = exclude
      setFilter(name, { values: filters.value[name].values, exclude })
    }
  })
}

const typeExclude = excludeOf('entityType')
const projectExclude = excludeOf('project')

function selectedOf(name, exclude) {
  return computed({
    get: () => filters.value[name].values,
    set: values => setFilter(name, { values, exclude: exclude.value })
  })
}

const typeSelected = selectedOf('entityType', typeExclude)
const projectSelected = selectedOf('project', projectExclude)

const unavailableLabel = key => t(`entity.filters.unavailable.${key}`)
</script>

<template>
  <filters-panel
    no-search
    @close="toggleFilters = false"
  >
    <filters-panel-section :title="t('entity.filters.sections.entityInfo')">
      <entity-filter-list
        v-model:selected="typeSelected"
        v-model:exclude="typeExclude"
        v-model:contextualize="entityStore.contextualize.entityType"
        name="entityType"
        :title="t('entity.filters.entityType')"
        :options="typeOptions"
        :loading="!entityStore.isReady"
      />
      <div
        v-for="key in UNAVAILABLE.entityInfo"
        :key="key"
        class="entity-filters__unavailable text-secondary px-3 py-2"
        aria-disabled="true"
      >
        {{ unavailableLabel(key) }}
      </div>
    </filters-panel-section>
    <filters-panel-section :title="t('entity.filters.sections.sourceDocument')">
      <entity-filter-list
        v-model:selected="projectSelected"
        v-model:exclude="projectExclude"
        v-model:contextualize="entityStore.contextualize.project"
        name="project"
        :title="t('entity.filters.project')"
        :options="projectOptions"
        :loading="!entityStore.isReady"
      />
      <div
        v-for="key in UNAVAILABLE.sourceDocument"
        :key="key"
        class="entity-filters__unavailable text-secondary px-3 py-2"
        aria-disabled="true"
      >
        {{ unavailableLabel(key) }}
      </div>
    </filters-panel-section>
    <filters-panel-section :title="t('entity.filters.sections.userData')">
      <div
        v-for="key in UNAVAILABLE.userData"
        :key="key"
        class="entity-filters__unavailable text-secondary px-3 py-2"
        aria-disabled="true"
      >
        {{ unavailableLabel(key) }}
      </div>
    </filters-panel-section>
  </filters-panel>
</template>
