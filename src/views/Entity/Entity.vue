<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { until } from '@vueuse/core'
import { ButtonIcon } from '@icij/murmur'
import isNil from 'lodash/isNil'
import iteratee from 'lodash/iteratee'
import omitBy from 'lodash/omitBy'
import without from 'lodash/without'
import zipObject from 'lodash/zipObject'

import IPhCaretLeft from '~icons/ph/caret-left'

import searchEmpty from '@/assets/images/illustrations/search-empty-light.svg'
import searchEmptyDark from '@/assets/images/illustrations/search-empty-dark.svg'
import searchError from '@/assets/images/illustrations/app-modal-alert-naming-light.svg'
import searchErrorDark from '@/assets/images/illustrations/app-modal-alert-naming-dark.svg'
import EntityEntriesGrid from '@/components/Entity/EntityEntries/EntityEntriesGrid'
import EntityEntriesList from '@/components/Entity/EntityEntries/EntityEntriesList'
import EntityEntriesTable from '@/components/Entity/EntityEntries/EntityEntriesTable'
import EntityToolbar from '@/components/Entity/EntityToolbar/EntityToolbar'
import ItemSearchNav from '@/components/Item/ItemSearchNav/ItemSearchNav'
import EmptyState from '@/components/EmptyState/EmptyState'
import PageContainer from '@/components/PageContainer/PageContainer'
import { hitProject } from '@/api/elasticsearch/entities'
import { useCore } from '@/composables/useCore'
import { useEntityBack } from '@/composables/useEntityBack'
import { useEntityFilters } from '@/composables/useEntityFilters'
import { useToast } from '@/composables/useToast'
import { PAGE_QUERY_KEY, useUrlPageParam } from '@/composables/useUrlPageParam'
import { useUrlParam } from '@/composables/useUrlParam'
import { useViews } from '@/composables/useViews'
import { DISPLAY as ENTRIES_DISPLAY } from '@/enums/documentFloating'
import { ENTITY_FIELD } from '@/enums/entityFields'
import { ENTITY_LIST_ROUTE, ENTITY_LIST_VIEW as VIEW } from '@/enums/entityList'
import { LAYOUTS } from '@/enums/layouts'
import { ORDER_BY } from '@/enums/pathTree'
import { useEntityStore } from '@/store/modules/entity'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'
import { useAppStore } from '@/store/modules'
import { parsePageSize } from '@/utils/pageSize'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { toast } = useToast()
const { core } = useCore()
const appStore = useAppStore()
const entityStore = useEntityStore()
const modelStore = useStructuredEntityModelStore()
const { toggleSidebar, toggleSettings, toggleFilters } = useViews()
const { values: filterValues, excludeFilters, queryKeys, setFilter } = useEntityFilters()

// The URL parameters this page owns: they describe the list, whichever entity is open.
// The filter keys follow the filters of the entity store, a plugin's included.
const ownedQueryKeys = computed(() => ['q', PAGE_QUERY_KEY, 'perPage', 'sort', 'order', ...queryKeys.value])

// Each hit's project comes from its own `_index` (hitProject): the list is cross-project, so it
// cannot come from a page-level selection. A hit outside an entities index yields null and is
// dropped rather than rendered pointing at a project that does not exist. The card takes the
// project, not `_index`: its source-document links resolve against `<project>`, and
// `<project>.entities` holds no documents.

// Only the parameters this page owns, and joined into a string rather than collected into an
// array: a getter returning a fresh array is a new identity on every route change, so watch fires
// even when every value is unchanged.
const listQueryKey = query => JSON.stringify(ownedQueryKeys.value.map(key => query[key]))
const watchedQuery = computed(() => listQueryKey(route.query))

// Derived from the string above, so it keeps its identity while only the open entity changes:
// every card link built from it stays the same object and no card re-renders for nothing.
const listQuery = computed(() => {
  const values = JSON.parse(watchedQuery.value)
  const query = zipObject(ownedQueryKeys.value, values)
  return omitBy(query, isNil)
})

/**
 * The route a card opens. It carries the list query so opening an entity neither refreshes nor
 * resets the list next to it.
 */
function entityRoute(hit, project) {
  return { name: 'entity.view', params: { project, id: hit._id }, query: listQuery.value }
}

// The back: the entity a panel link left, named, or the list. On the full page it always shows;
// next to the list only with a trail, the list being already in view. With the list's own keys
// only, so a panel's keys stay behind.
const back = useEntityBack({ listQuery: () => listQuery.value })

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

// The projects dropdown is a second view of the "Projects" filter, so both always agree. No
// selection is every project, an excluded one every other project; picking them all clears it.
const selectedProjects = computed({
  get() {
    const values = filterValues.value[ENTITY_FIELD.PROJECT] ?? []
    if (!values.length) {
      return userProjects.value
    }
    if (excludeFilters.value.includes(ENTITY_FIELD.PROJECT)) {
      return without(userProjects.value, ...values)
    }
    return values
  },
  set(projects) {
    const isEveryProject = userProjects.value.every(project => projects.includes(project))
    const values = isEveryProject ? [] : projects
    setFilter(ENTITY_FIELD.PROJECT, { values, exclude: false })
  }
})

// The page lives in the URL, not in component state: a reload, a browser back, or a shared link
// must open the page it names. `useUrlPageParam` is what every other paginated list here uses.
// A new page is a new list, so it goes back to `entity.list` and closes the open entity, in the
// same single navigation, as document search does with `{ name: 'search' }`.
const page = useUrlPageParam({ to: ENTITY_LIST_ROUTE })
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
  const stored = appStore.getSettings(VIEW, 'perPage')
  return parsePageSize(route.query.perPage, stored)
}

function currentSort() {
  const [storedSort, storedOrder] = appStore.getSettings(VIEW, 'orderBy') ?? ['_score', ORDER_BY.DESC]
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
  entityStore.values = filterValues.value
  entityStore.excludeFilters = excludeFilters.value
  entityStore.perPage = perPage
  entityStore.sort = currentSort()
  entityStore.from = (page.value - 1) * perPage
  return entityStore.search()
}

const isListRoute = computed(() => route.name === 'entity.list')
const isEntityRoute = computed(() => route.name === 'entity.view')

// The list query a page crossing is about to navigate to: it already loaded that page, so that
// route change must not search it again. Keyed on the query, not a boolean, so a navigation that
// never lands cannot swallow a later, unrelated change.
let skipQuery = null

// The route renders this view and this view asks the store: nothing else triggers the first load.
onMounted(refresh)
watch(watchedQuery, (value) => {
  const skip = value === skipQuery
  skipQuery = null
  if (!skip) {
    refresh()
  }
})
// Contextualize lives in the store, not the URL, and only changes the counts: the hits stay.
watch(() => entityStore.contextualizeFilters, entityStore.countFacets)

// Where the open entity sits in the page, then in the whole result list. -1 when it is not on the
// page (deep link, linked entity, list still loading): there is nothing to step from then.
const openPagePosition = computed(() => {
  const { project, id } = route.params
  return entries.value.findIndex(entry => entry.project === project && entry.hit._id === id)
})
const openPosition = computed(() => (openPagePosition.value < 0 ? -1 : entityStore.from + openPagePosition.value))

const isCrossing = ref(false)

/**
 * Opens the entity at `position` in the whole result list. Inside the page it is a navigation;
 * past an edge the store loads that page first, in one search, as document search does.
 */
async function goToPosition(position) {
  if (isCrossing.value || position < 0 || position >= entityStore.total) {
    return
  }
  const neighbour = entries.value[position - entityStore.from]
  if (neighbour) {
    return router.push(neighbour.to)
  }
  isCrossing.value = true
  // The user may open another entity, search or go back while the page loads: then the URL, not
  // this crossing, says what to show.
  const path = route.fullPath
  const listKey = watchedQuery.value
  const perPage = entityStore.perPage
  const targetPage = Math.floor(position / perPage) + 1
  try {
    entityStore.from = (targetPage - 1) * perPage
    // The hits are all a crossing needs: the linked entities of the page fill its cards afterwards.
    // Not awaited, and safe so: search() never rejects, it leaves its failure in entityStore.error.
    entityStore.search()
    await until(() => entityStore.isReady).toBe(true)
    // A new list query was already searched by the list watcher, and the store error is then its
    // own; another entity of the same list needs the page the URL names back. Another page of the
    // app shows no list at all.
    if (route.fullPath !== path) {
      if ((isListRoute.value || isEntityRoute.value) && watchedQuery.value === listKey) {
        refresh()
      }
      return
    }
    if (entityStore.error) {
      throw entityStore.error
    }
    const entry = entries.value[position - entityStore.from]
    // The results shrank since the page was counted: no entity there, back to the page of the URL.
    if (!entry) {
      return refresh()
    }
    const query = { ...listQuery.value, page: String(targetPage) }
    skipQuery = listQueryKey(query)
    // A guard or another navigation can stop this one: the list goes back to the page the URL names.
    if (await router.push({ ...entry.to, query })) {
      skipQuery = null
      refresh()
    }
  }
  catch {
    toast.error(t('entity.view.navigationError'))
    refresh()
  }
  finally {
    isCrossing.value = false
  }
}

// Updated by the results column, which gets it from its DocumentFloating: whether the list and
// the open entity fit side by side.
const enoughFloatingSpace = ref(false)

// The grid and the table have no split view: they leave the page to the open entity. Any other
// value, an unknown one included, is the list.
const layoutEntries = computed(() => ({ [LAYOUTS.GRID]: EntityEntriesGrid, [LAYOUTS.TABLE]: EntityEntriesTable })[appStore.getSettings(VIEW, 'layout')])
const isListLayout = computed(() => !layoutEntries.value)

// A list setting: the cards and the table show the creation date unless it was unchecked.
const showCreatedAt = computed(() => appStore.getSettings(VIEW, 'properties').includes(ENTITY_FIELD.CREATED_AT))

// Same rules as document search, without its modal fallback. In grid and table, an open entity
// takes the whole page, back-to-list button and previous/next included: no modal, since a
// source document opens its own and a modal over a modal loses the user.
const entriesDisplay = computed(() => {
  if (!isListLayout.value && isEntityRoute.value) {
    return ENTRIES_DISPLAY.END
  }
  if (enoughFloatingSpace.value) {
    return ENTRIES_DISPLAY.BOTH
  }
  return isEntityRoute.value ? ENTRIES_DISPLAY.END : ENTRIES_DISPLAY.START
})

const isEndDisplay = computed(() => entriesDisplay.value === ENTRIES_DISPLAY.END)

const isLoading = computed(() => !entityStore.isReady)
// A failed page crossing is told in a toast, then the page of the URL is searched again: the error
// shown is that search's, never the crossing's.
const isErrored = computed(() => !isLoading.value && !isCrossing.value && !!entityStore.error)
// The whole page only when no entity is open: an open entity loads alone, so a failed list must
// leave it in its column and tell the error in the list column instead.
const isPageErrored = computed(() => isListRoute.value && isErrored.value)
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
          v-model:projects="selectedProjects"
          class="entity__toolbar"
          :query="route.query.q ?? ''"
          @submit="searchEntities"
        />
        <empty-state
          v-if="isPageErrored"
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
        <component
          :is="layoutEntries"
          v-else-if="!isListLayout && isListRoute"
          v-model:page="page"
          class="entity__entries"
          :entries="entries"
          :total="entityStore.total"
          :per-page="entityStore.perPage"
          :show-created-at="showCreatedAt"
          :loading="isLoading"
          :error="isErrored ? errorMessage : null"
        />
        <!-- Under a full-page entity (grid and table), the list is only there for its end column: no
             hidden card to render and fetch for. It measures its room only when that changes, so the
             room of a list that leaves is forgotten rather than inherited by the next one. -->
        <entity-entries-list
          v-else
          v-model:page="page"
          class="entity__entries"
          :entries="isListLayout ? entries : []"
          :total="entityStore.total"
          :per-page="entityStore.perPage"
          :show-created-at="showCreatedAt"
          :loading="isLoading"
          :error="isErrored ? errorMessage : null"
          :display="entriesDisplay"
          @update:enough-space="enoughFloatingSpace = $event"
          @vue:before-unmount="enoughFloatingSpace = false"
        >
          <router-view v-slot="{ Component }">
            <component
              :is="Component"
              :back-route="back.route.value"
            >
              <template
                v-if="isEndDisplay || back.hasSource.value"
                #header-start
              >
                <button-icon
                  class="entity__back ps-0 text-truncate"
                  :icon-left="IPhCaretLeft"
                  :label="back.label.value"
                  :title="back.name.value"
                  :to="back.route.value"
                  variant="link"
                />
              </template>
              <template
                v-if="openPosition > -1 || isCrossing"
                #nav
              >
                <item-search-nav
                  :disabled-previous="isCrossing || openPosition === 0"
                  :disabled-next="isCrossing || openPosition === entityStore.total - 1"
                  :previous-label="t('entity.view.previous')"
                  :next-label="t('entity.view.next')"
                  tooltip-placement="bottom"
                  @previous="goToPosition(openPosition - 1)"
                  @next="goToPosition(openPosition + 1)"
                />
              </template>
            </component>
          </router-view>
        </entity-entries-list>
      </div>
    </div>
  </page-container>
</template>
