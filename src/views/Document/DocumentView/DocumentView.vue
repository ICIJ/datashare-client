<script setup>
import { computed, inject, markRaw, onBeforeMount, provide, ref, toRef, useTemplateRef, watch } from 'vue'
import { onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import matches from 'lodash/matches'
import property from 'lodash/property'
import { useElementSize, useScroll, useWindowSize } from '@vueuse/core'

import IPhTextAlignLeft from '~icons/ph/text-align-left'
import IPhFile from '~icons/ph/file'
import IPhHeadphones from '~icons/ph/headphones'
import IPhInfo from '~icons/ph/info'
import IPhUsersThree from '~icons/ph/users-three'

import DocumentViewActions from './DocumentViewActions'
import DocumentViewTabs from './DocumentViewTabs/DocumentViewTabs'
import DocumentViewTitle from './DocumentViewTitle'
import DocumentViewUserActions from './DocumentViewUserActions'

import AppWait from '@/components/AppWait/AppWait'
import ButtonToTop from '@/components/Button/ButtonToTop'
import DocumentContentPlaceholder from '@/components/Document/DocumentContentPlaceholder'
import DocumentPlaceholder from '@/components/Document/DocumentPlaceholder'
import ParentOverflow from '@/components/ParentOverflow/ParentOverflow'
import { replaceUrlParamValue } from '@/composables/replaceUrlParamValue'
import { useSearchNav } from '@/composables/useSearchNav'
import { useDocument } from '@/composables/useDocument'
import { DOCUMENT_VIEW_NO_ROUTE_KEY } from '@/composables/usePageRoute'
import { useUrlParamWithStore } from '@/composables/useUrlParamWithStore'
import { useAppStore, useDocumentStore } from '@/store/modules'
import { errorLocation } from '@/router/errorLocation'
import { useWait } from '@/composables/useWait'
import { useScrollParent } from '@/composables/useScrollParent'
import { DOCUMENT_ROUTES } from '@/enums/documentRoutes'
import { SIZE } from '@/enums/sizes'

const props = defineProps({
  id: {
    type: String
  },
  routing: {
    type: String
  },
  index: {
    type: String
  },
  q: {
    type: String,
    default: ''
  },
  compact: {
    type: Boolean,
    default: false
  },
  noRoute: {
    type: Boolean,
    default: false
  }
})

const router = useRouter()
const route = useRoute()
const appStore = useAppStore()
const documentStore = useDocumentStore.inject()

const containerRef = useScrollParent({ topLevelParent: window })
const elementRef = useTemplateRef('element')

const { height: elementHeight } = useElementSize(elementRef)
const { height: windowHeight } = useWindowSize()
const { y: scrollY } = useScroll(containerRef)
const { waitFor: tabWaitFor, loaderId: tabLoaderId } = useWait()
const { whenSearchHasNoEntries } = useSearchNav()
const { document, fetchDocumentOnce, loaderId } = useDocument(elementRef)
const { t } = useI18n()

provide(DOCUMENT_VIEW_NO_ROUTE_KEY, toRef(props, 'noRoute'))

// Ensure legacy tab names are replaced with new ones for backward compatibility
if (!props.noRoute) {
  replaceUrlParamValue({ name: 'tab', oldValue: 'extracted-text', newValue: 'text' })
  replaceUrlParamValue({ name: 'tab', oldValue: 'preview', newValue: 'view' })
  replaceUrlParamValue({ name: 'tab', oldValue: 'details', newValue: 'metadata' })
  replaceUrlParamValue({ name: 'tab', oldValue: 'named-entities', newValue: 'entities' })
}

// We cannot use a <router-view> to display the tabs because the document view must be independent of the router.
// This independence is crucial to allow the document view to be used in various contexts, such as displaying a document
// in a modal on the batch search results page or embedding it in other parts of the application where the router may
// not be involved.

// Instead of relying on <router-view>, we use a custom list of tabs defined in the `tabs` computed property.
// Each tab is associated with a component that is dynamically imported when the tab is activated.
// The "tab" route query parameter is used to determine which tab is currently active.
// This approach allows us to maintain the active tab state in the URL, enabling deep linking and bookmarking of specific tabs.
const isAudioVideo = computed(() => document.value?.isAudio || document.value?.isVideo)

const tabs = computed(() => {
  return [
    {
      title: t('documentViewTabs.text'),
      component: () => import('@/views/Document/DocumentView/DocumentViewTabs/DocumentViewTabsText.vue'),
      icon: IPhTextAlignLeft,
      tab: 'text'
    },
    {
      title: isAudioVideo.value ? t('documentViewTabs.play') : t('documentViewTabs.viewer'),
      component: () => import('@/views/Document/DocumentView/DocumentViewTabs/DocumentViewTabsViewer.vue'),
      icon: isAudioVideo.value ? IPhHeadphones : IPhFile,
      tab: 'viewer'
    },
    {
      title: t('documentViewTabs.metadata'),
      component: () => import('@/views/Document/DocumentView/DocumentViewTabs/DocumentViewTabsMetadata.vue'),
      icon: IPhInfo,
      tab: 'metadata'
    },
    {
      title: t('documentViewTabs.entities'),
      component: () => import('@/views/Document/DocumentView/DocumentViewTabs/DocumentViewTabsEntities.vue'),
      icon: IPhUsersThree,
      tab: 'entities'
    }
  ]
})

// Additionally, the "tab" route query parameter is kept in sync with the `appStore`.
// This synchronization ensures that when switching from one document to another, the active tab remains consistent.
// For example, if the user is viewing the "metadata" tab of one document and navigates to another document,
// the application will automatically display the "metadata" tab for the new document as well.
// Without a route, the tab stays local so the page behind keeps its own.
const useTab = () => {
  if (props.noRoute) {
    const settingsTab = appStore.getSettings('documentView', 'tab')
    return ref(settingsTab ?? 'text')
  }
  return useUrlParamWithStore('tab', {
    initialValue: 'text',
    get: () => appStore.getSettings('documentView', 'tab'),
    set: tab => appStore.setSettings('documentView', { tab })
  })
}

const tab = useTab()

const component = ref(null)

const isDocumentRoute = ({ name }) => DOCUMENT_ROUTES.includes(name)

// Only the document's own route, once reached, holds a history entry worth replacing:
// a modal shows the document over another page, and a pending navigation has no entry yet.
const redirectToError = (failedRoute, details, { pending = false } = {}) => {
  const { message: error, status: code } = documentStore.error ?? {}
  const state = { error, code, details, reason: 'document' }
  const isOwnRoute = !props.noRoute && isDocumentRoute(failedRoute)
  const target = isOwnRoute ? failedRoute : router.resolve({ name: 'document-standalone', params: details })
  const location = errorLocation(target, state)
  const replace = isOwnRoute && !pending
  return router.push({ ...location, replace })
}

const fetchRouteDocument = async (failedRoute = route, options) => {
  const params = props.noRoute ? {} : failedRoute.params
  const { index = props.index, id = props.id, routing = props.routing } = params ?? {}
  await fetchDocumentOnce({ index, id, routing })

  // No document found, redirect to error page
  if (!document.value) {
    await redirectToError(failedRoute, { index, id, routing }, options)
  }
}

const fetchTabComponent = tabWaitFor(async (tab) => {
  const entry = tabs.value.find(matches({ tab }))
  component.value = await entry?.component().then(property('default')).then(markRaw)
})

const redirectToDocumentStandalone = () => {
  if (route.name === 'document') {
    const { index, id, routing } = route.params
    const { tab, page } = route.query
    const params = { index, id, routing }
    const query = { tab, page }
    return router.replace({ name: 'document-standalone', params, query })
  }
}

const showButtonToTop = computed(() => {
  const heightThreshold = windowHeight.value * 0.2
  return scrollY.value > heightThreshold && elementHeight.value > windowHeight.value
})

const modal = inject('modal', undefined)
// Adjust the size of action buttons based on the compact mode.
const actionsSize = computed(() => (props.compact && !modal ? SIZE.SM : SIZE.MD))

function scrollToTop() {
  scrollY.value = 0
}

// Another document opens at its top, not at the scroll the previous one was left at
watch(() => [props.index, props.id], scrollToTop)

// Ensure the selected tab's component is loaded and in sync with the route
watch(tab, fetchTabComponent, { immediate: true })

watch([() => documentStore.idAndRouting, () => props.q], () => {
  documentStore.localSearchTerm = props.q ?? ''
}, { immediate: true })

// Ensure we do not display the document in the context of the search, when there is actually no search
onBeforeMount(whenSearchHasNoEntries(redirectToDocumentStandalone))

// Ensure the document is always in sync with the route
onBeforeMount(fetchRouteDocument)
onBeforeRouteUpdate(to => fetchRouteDocument(to, { pending: true }))
</script>

<template>
  <app-wait
    ref="element"
    class="document-view d-flex flex-column"
    :for="loaderId"
  >
    <template #waiting>
      <document-placeholder />
    </template>

    <template v-if="document">
      <div
        class="document-view__header d-flex gap-2 mb-2"
      >
        <slot
          name="header-start"
          v-bind="{ document }"
        />
        <parent-overflow
          v-if="!compact"
          class="flex-grow-1 d-flex"
        >
          <document-view-user-actions />
          <template #fallback>
            <document-view-user-actions compact />
          </template>
        </parent-overflow>
        <document-view-actions
          :document="document"
          :no-close="compact"
          :size="actionsSize"
          class="ms-auto"
        />
        <slot
          name="nav"
          v-bind="{ document }"
        >
          <router-view name="nav" />
        </slot>
        <slot
          name="header-end"
          v-bind="{ document }"
        />
      </div>
      <slot
        name="header-end"
        v-bind="{ document }"
      />
      <document-view-title
        :document="document"
      />
      <parent-overflow
        v-if="compact"
        class="my-2"
      >
        <document-view-user-actions />
        <template #fallback>
          <document-view-user-actions shorter-labels />
        </template>
      </parent-overflow>
      <document-view-tabs
        v-model:tab="tab"
        :tabs="tabs"
        :no-route="noRoute"
      />
      <app-wait :for="tabLoaderId">
        <component
          :is="component"
          v-if="component"
          :q="q ?? route.query.q"
        />
        <template #waiting>
          <document-content-placeholder class="py-3" />
        </template>
      </app-wait>

      <transition name="fade">
        <button-to-top
          v-if="showButtonToTop"
          class="document-view__to-top"
          @click="scrollToTop"
        />
      </transition>
    </template>
  </app-wait>
</template>

<style lang="scss" scoped>
.document-view {
  width: 0;
  min-width: 100%;
  min-height: calc(70vh);
  flex-basis: 100%;

  &__header {
    max-width: 100%;
    flex-wrap: nowrap;
    overflow: auto;
  }

  &__document-view-tabs{
    flex: 1 1 480px;
  }

  &__to-top.btn {
    position: fixed;
    bottom: $spacer;
    right: $spacer;

    .modal-fullscreen & {
      right: calc(var(--bs-modal-margin) + var(--bs-modal-padding));
    }

    &.fade-enter-active,
    &.fade-leave-active {
      transition: opacity 0.3s;
    }

    &.fade-enter-from,
    &.fade-leave-to {
      opacity: 0;
    }
  }
}
</style>
