<script setup>
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import omit from 'lodash/omit'
import uniq from 'lodash/uniq'

import IPhFile from '~icons/ph/file'
import IPhInfo from '~icons/ph/info'
import IPhListBullets from '~icons/ph/list-bullets'

import searchEmpty from '@/assets/images/illustrations/search-empty-light.svg'
import searchEmptyDark from '@/assets/images/illustrations/search-empty-dark.svg'
import searchError from '@/assets/images/illustrations/app-modal-alert-naming-light.svg'
import searchErrorDark from '@/assets/images/illustrations/app-modal-alert-naming-dark.svg'
import AppPlaceholder from '@/components/AppPlaceholder/AppPlaceholder'
import CardPropertiesEntry from '@/components/Card/CardPropertiesEntry'
import EmptyState from '@/components/EmptyState/EmptyState'
import EntityProperties from '@/components/Entity/EntityProperties/EntityProperties'
import EntitySourceDocuments from '@/components/Entity/EntitySourceDocuments/EntitySourceDocuments'
import EntityTypeBadge from '@/components/Entity/EntityTypeBadge/EntityTypeBadge'
import ItemViewTabs from '@/components/Item/ItemViewTabs/ItemViewTabs'
import ProjectButton from '@/components/Project/ProjectButton'
import { elasticsearch } from '@/api/elasticsearch'
import { entityCaption, entityModelLabel, entityPropertyValues, entityTypeLabel } from '@/composables/useEntityProperties'
import { useEntityRelations } from '@/composables/useEntityRelations'
import { useUrlParamWithStore } from '@/composables/useUrlParamWithStore'
import { ENTITY_VIEW_QUERY_KEYS } from '@/enums/entityList'
import { EMPTY_VALUE } from '@/enums/placeholders'
import { useAppStore } from '@/store/modules'
import { useEntityStore } from '@/store/modules/entity'

const props = defineProps({
  /**
   * The project the entity belongs to, from the route.
   */
  project: {
    type: String,
    required: true
  },
  /**
   * The entity's elasticsearch id, from the route. Only unique within its project.
   */
  id: {
    type: String,
    required: true
  }
})

const { t } = useI18n()
const route = useRoute()
const appStore = useAppStore()
const entityStore = useEntityStore()

const tabs = computed(() => [
  // No count while it loads and none at zero: a "0" would read as a fact before it is one.
  { tab: 'properties', title: t('entity.view.tabs.properties'), icon: IPhListBullets, count: relations.count || null },
  { tab: 'documents', title: t('entity.view.tabs.documents'), icon: IPhFile, count: documentCount.value || null },
  { tab: 'metadata', title: t('entity.view.tabs.metadata'), icon: IPhInfo }
])

const isTab = value => tabs.value.some(entry => entry.tab === value)

// The tab is in the URL and remembered in the settings, so the next entity opens on it. Not a tab
// that comes with a document to open: a source document link opens its tab for one visit only.
const tab = useUrlParamWithStore('tab', {
  get: () => appStore.getSettings('entityView', 'tab'),
  set: (tab) => {
    if (!route.query.document) {
      appStore.setSettings('entityView', { tab })
    }
  }
})
// A tab the panel does not have, from the URL or the settings, falls back to the first one.
const activeTab = computed(() => (isTab(tab.value) ? tab.value : 'properties'))

// Keeps the rest of the query: it is the list's, and wiping it would reload the list.
const tabRoute = ({ tab }) => ({ query: { ...route.query, tab } })
const backRoute = computed(() => ({ name: 'entity.list', query: omit(route.query, ENTITY_VIEW_QUERY_KEYS) }))

// The list already holds every entity of its page and every entity they link to: reading it costs
// no request. Only a deep link, or an entity the list does not show, is fetched.
const listed = computed(() => entityStore.hitById(props.project, props.id) ?? null)
// A raw hit, always replaced whole: no need for deep reactivity on its property arrays.
const fetched = shallowRef(null)
const error = ref(null)
const isLoading = ref(false)

const hit = computed(() => listed.value ?? fetched.value)
const entity = computed(() => hit.value?._source ?? null)
// Here rather than in the tab: the relations count shows on the tab bar, whichever tab is open.
const relations = reactive(useEntityRelations(() => props.project, entity))
// Read off the entity, so the count costs no request: the documents load when their tab opens.
const documentCount = computed(() => uniq(entityPropertyValues(entity.value, 'documentIds')).length)
const isNotFound = computed(() => !hit.value && !isLoading.value && !error.value)

async function load(value, previous, onCleanup) {
  // Aborted when another entity opens or the view unmounts: a late response belongs to an entity
  // no longer open.
  const controller = new AbortController()
  const { signal } = controller
  onCleanup(() => controller.abort())
  // A copy, not read live: the list can move to a page that no longer holds the open entity.
  fetched.value = listed.value
  error.value = null
  isLoading.value = !fetched.value
  if (fetched.value) return
  try {
    const result = await elasticsearch.getEntityById({ project: props.project, id: props.id, signal })
    if (!signal.aborted) fetched.value = result?.hits?.hits?.[0] ?? null
  }
  catch (e) {
    if (!signal.aborted) error.value = e
  }
  finally {
    if (!signal.aborted) isLoading.value = false
  }
}

watch(() => [props.project, props.id], load, { immediate: true })
// Another entity opens at its top, not at the scroll the previous one was left at
watch(() => [props.project, props.id], () => window.scrollTo({ top: 0 }))

const errorMessage = computed(() => error.value?.message ?? String(error.value ?? ''))

const metadata = computed(() => [
  { key: 'entityId', value: entity.value?.entityId },
  { key: 'model', value: entityModelLabel(entity.value?.model) },
  { key: 'modelVersions', value: [].concat(entity.value?.modelVersions ?? []).join(', ') },
  { key: 'entityType', value: entityTypeLabel(entity.value?.entityType) }
])
</script>

<template>
  <div class="entity-view d-flex flex-column">
    <div
      v-if="$slots['header-start'] || $slots.nav"
      class="entity-view__header d-flex gap-2 mb-2"
    >
      <slot name="header-start" />
      <div class="ms-auto">
        <slot name="nav" />
      </div>
    </div>
    <div
      v-if="!hit && isLoading"
      class="entity-view__loading d-flex flex-column gap-2"
    >
      <app-placeholder width="50%" />
      <app-placeholder width="30%" />
    </div>
    <empty-state
      v-else-if="!hit && error"
      class="entity-view__error"
      :image="searchError"
      :image-dark="searchErrorDark"
      :label="t('entity.view.error')"
    >
      <template #label>
        {{ t('entity.view.error') }}
        <span class="d-block small text-secondary-emphasis mt-2">{{ errorMessage }}</span>
      </template>
    </empty-state>
    <empty-state
      v-else-if="isNotFound"
      class="entity-view__not-found"
      :image="searchEmpty"
      :image-dark="searchEmptyDark"
      :label="t('entity.view.notFound')"
    />
    <template v-else>
      <div class="entity-view__title d-flex gap-3 justify-content-between align-items-center">
        <h2 class="entity-view__caption h4 m-0 text-break">
          {{ entityCaption(entity) }}
        </h2>
        <span class="d-flex gap-2 flex-shrink-0">
          <entity-type-badge
            :model="entity.model"
            :entity-type="entity.entityType"
          />
          <project-button :project="project" />
        </span>
      </div>
      <item-view-tabs
        :tab="activeTab"
        :tabs="tabs"
        :tab-route="tabRoute"
        :back-route="backRoute"
      />
      <entity-properties
        v-if="activeTab === 'properties'"
        class="py-3"
        :entity="entity"
        :project="project"
        :relations="relations"
      />
      <entity-source-documents
        v-else-if="activeTab === 'documents'"
        class="py-3"
        :entity="entity"
        :project="project"
      />
      <div
        v-else
        class="entity-view__metadata py-3"
      >
        <card-properties-entry
          v-for="{ key, value } in metadata"
          :key="key"
          :title="t(`entity.view.metadata.${key}`)"
          hide-icon
          label
        >
          <span class="text-break">{{ value || EMPTY_VALUE }}</span>
        </card-properties-entry>
      </div>
    </template>
  </div>
</template>
