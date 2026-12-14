<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { ButtonIcon } from '@icij/murmur'
import isNil from 'lodash/isNil'
import iteratee from 'lodash/iteratee'
import omitBy from 'lodash/omitBy'
import zipObject from 'lodash/zipObject'

import IPhCaretLeft from '~icons/ph/caret-left'

import searchEmpty from '@/assets/images/illustrations/search-empty-light.svg'
import searchEmptyDark from '@/assets/images/illustrations/search-empty-dark.svg'
import searchError from '@/assets/images/illustrations/app-modal-alert-naming-light.svg'
import searchErrorDark from '@/assets/images/illustrations/app-modal-alert-naming-dark.svg'
import EntityEntriesList from '@/components/Entity/EntityEntries/EntityEntriesList'
import EntityToolbar from '@/components/Entity/EntityToolbar/EntityToolbar'
import EmptyState from '@/components/EmptyState/EmptyState'
import PageContainer from '@/components/PageContainer/PageContainer'
import { hitProject } from '@/api/elasticsearch/entities'
import { useCore } from '@/composables/useCore'
import { ENTITY_FILTER_QUERY_KEYS, useEntityFilters } from '@/composables/useEntityFilters'
import { useUrlPageParam } from '@/composables/useUrlPageParam'
import { useUrlParam } from '@/composables/useUrlParam'
import { useViews } from '@/composables/useViews'
import { DISPLAY as ENTRIES_DISPLAY } from '@/enums/documentFloating'
import { useEntityStore } from '@/store/modules/entity'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'
import { useAppStore } from '@/store/modules'

const { t } = useI18n()
const route = useRoute()
const { core } = useCore()
const appStore = useAppStore()
const entityStore = useEntityStore()
const modelStore = useStructuredEntityModelStore()
const { toggleSidebar, toggleSettings, toggleFilters } = useViews()
const { filters } = useEntityFilters()

const VIEW = 'entityList'

// The URL parameters this page owns: they describe the list, whichever entity is open.
const LIST_QUERY_KEYS = Object.freeze(['q', 'page', 'perPage', 'sort', 'order', ...ENTITY_FILTER_QUERY_KEYS])
const ENTITY_LIST_ROUTE = Object.freeze({ name: 'entity.list' })

// Each hit's project comes from its own `_index` (hitProject): the list is cross-project, so it
// cannot come from a page-level selection. A hit outside an entities index yields null and is
// dropped rather than rendered pointing at a project that does not exist. The card takes the
// project, not `_index`: its source-document links resolve against `<project>`, and
// `<project>.entities` holds no documents.

// Only the parameters this page owns, and joined into a string rather than collected into an
// array: a getter returning a fresh array is a new identity on every route change, so watch fires
// even when every value is unchanged.
const watchedQuery = computed(() => JSON.stringify(LIST_QUERY_KEYS.map(key => route.query[key])))

// Derived from the string above, so it keeps its identity while only the open entity changes:
// every card link built from it stays the same object and no card re-renders for nothing.
const listQuery = computed(() => omitBy(zipObject(LIST_QUERY_KEYS, JSON.parse(watchedQuery.value)), isNil))

/**
 * The route a card opens. It carries the list query so opening an entity neither refreshes nor
 * resets the list next to it.
 */
function entityRoute(hit, project) {
  return { name: 'entity.view', params: { project, id: hit._id }, query: listQuery.value }
}

const entries = computed(() => {
  return entityStore.hits
    .map(hit => ({ hit, project: hitProject(hit) }))
    .filter(({ project }) => !!project)
    .map(({ hit, project }) => ({ hit, project, to: entityRoute(hit, project) }))
})

/**
 * Every project the user can see. The list is cross-project by design, and an empty list makes
 * the store skip the request rather than let elasticsearch read the whole cluster.
 */
const userProjects = computed(() => core.config.get('projects', []).map(iteratee('name')))

// The page lives in the URL, not in component state: a reload, a browser back, or a shared link
// must open the page it names. `useUrlPageParam` is what every other paginated list here uses.
// A new page is a new list, so it goes back to `entity.list` and closes the open entity, in the
// same single navigation, as document search does with `{ name: 'search' }`.
const page = useUrlPageParam(Infinity, { to: ENTITY_LIST_ROUTE })
// An empty query is undefined, never '' or null: the router omits undefined from the URL, while ''
// leaves `q=` and null leaves a bare `q`. useUrlParam echoes its value back on every URL change,
// so the empty case must go through `transform` rather than be handled only when submitting.
const q = useUrlParam('q', { to: ENTITY_LIST_ROUTE, transform: query => query || undefined })

/**
 * A new query is a new list: it starts from page 1 and closes the open entity. Both parameters
 * target `entity.list`, so they land in one batched navigation and Back restores the previous list.
 */
function searchEntities(query) {
  // The same query on page 1 leaves the URL as it is, so watchedQuery would not refresh: search
  // anyway, or a failed load could only be retried by reloading the page.
  if (isUnchangedList(query)) {
    refresh()
  }
  q.value = query
  page.value = 1
}

function isUnchangedList(query) {
  return q.value === (query || undefined) && route.query.page === '1'
}

/**
 * Sort and page size are read from the URL first and only fall back to the stored settings.
 * Reading them from the app store alone would make the first load depend on EntityListSettings
 * having mounted and synced them, and that panel is a separate lazy chunk which may not be open.
 */
function currentPerPage() {
  const stored = appStore.getSettings(VIEW, 'perPage') ?? 25
  return Math.max(10, parseInt(route.query.perPage ?? stored))
}

function currentSort() {
  const [storedSort, storedOrder] = appStore.getSettings(VIEW, 'orderBy') ?? ['_score', 'desc']
  const sort = route.query.sort ?? storedSort
  const order = route.query.order ?? storedOrder
  return { [sort]: order }
}

function refresh() {
  // Started here, not awaited: a blank query lists its cards without the ontology, which only
  // changes which rows a card picks. A non-blank search does wait for it, in the store, since its
  // link clauses need the link properties; fetchOnce keeps the result, so only the first one waits.
  modelStore.fetchOnce()
  const perPage = currentPerPage()
  entityStore.projects = userProjects.value
  entityStore.query = route.query.q ?? ''
  entityStore.filters = filters.value
  entityStore.perPage = perPage
  entityStore.sort = currentSort()
  entityStore.from = (Math.max(1, page.value) - 1) * perPage
  return entityStore.search()
}

const isListRoute = computed(() => route.name === 'entity.list')
const isEntityRoute = computed(() => route.name === 'entity.view')

// The route renders this view and this view asks the store: nothing else triggers the first load.
onMounted(refresh)
watch(watchedQuery, refresh)
// Contextualize lives in the store, not the URL, so it changes the counts only if it asks for them.
watch(() => entityStore.contextualize, refresh, { deep: true })

// Updated by the results column, which gets it from its DocumentFloating: whether the list and
// the open entity fit side by side.
const enoughFloatingSpace = ref(false)

// Same rules as document search, without its modal fallback.
const entriesDisplay = computed(() => {
  if (enoughFloatingSpace.value) {
    return ENTRIES_DISPLAY.BOTH
  }
  return isEntityRoute.value ? ENTRIES_DISPLAY.END : ENTRIES_DISPLAY.START
})

const isEndDisplay = computed(() => entriesDisplay.value === ENTRIES_DISPLAY.END)

const isLoading = computed(() => !entityStore.isReady)
const isErrored = computed(() => !isLoading.value && !!entityStore.error)
const isEmpty = computed(() => isListRoute.value && !isLoading.value && !isErrored.value && !entries.value.length)

// The spec asks for the message, not a stack: an "it broke" illustration leaves a user with
// nothing to report.
const errorMessage = computed(() => entityStore.error?.message ?? String(entityStore.error ?? ''))
</script>

<template>
  <page-container
    class="entity"
    fluid
  >
    <div class="entity__main d-flex gap-3">
      <slot name="filters" />
      <div class="entity__content flex-grow-1 flex-truncate">
        <entity-toolbar
          v-model:toggle-sidebar="toggleSidebar"
          v-model:toggle-filters="toggleFilters"
          v-model:toggle-settings="toggleSettings"
          class="entity__toolbar"
          :query="route.query.q ?? ''"
          :projects="userProjects"
          @submit="searchEntities"
        />
        <empty-state
          v-if="isErrored"
          :image="searchError"
          :image-dark="searchErrorDark"
          :label="t('entity.errorStateLabel')"
        >
          <template #label>
            {{ t('entity.errorStateLabel') }}
            <span
              v-if="errorMessage"
              class="entity__error-message d-block small text-secondary-emphasis mt-2"
            >{{ errorMessage }}</span>
          </template>
        </empty-state>
        <empty-state
          v-else-if="isEmpty"
          :image="searchEmpty"
          :image-dark="searchEmptyDark"
          :label="t('entity.emptyStateLabel')"
        />
        <entity-entries-list
          v-else
          v-model:page="page"
          class="entity__entries"
          :entries="entries"
          :total="entityStore.total"
          :per-page="entityStore.perPage"
          :loading="isLoading"
          :display="entriesDisplay"
          @update:enough-space="enoughFloatingSpace = $event"
        >
          <button-icon
            v-if="isEndDisplay"
            class="entity__back"
            :icon-left="IPhCaretLeft"
            :label="t('entity.backToList')"
            :to="{ name: 'entity.list', query: route.query }"
            variant="link"
          />
          <router-view />
        </entity-entries-list>
      </div>
    </div>
  </page-container>
</template>
