<script setup>
import { computed, inject } from 'vue'
import { useRoute } from 'vue-router'

import Hook from '@/components/Hook/Hook'
import ItemViewTabs from '@/components/Item/ItemViewTabs/ItemViewTabs'
import { useSearchNav } from '@/composables/useSearchNav'
import { useAppStore } from '@/store/modules'

const { tabs, noRoute } = defineProps({
  tabs: {
    type: Array,
    default: () => []
  },
  noRoute: {
    type: Boolean,
    default: false
  }
})

const localTab = defineModel('tab', { type: String })

const appStore = useAppStore()
const route = useRoute()
const { searchRouteWithoutRefresh } = useSearchNav()

const modal = inject('modal', undefined)
const routeTab = computed(() => route?.query?.tab || appStore.getSettings('documentView', 'tab'))
const tab = computed(() => noRoute ? localTab.value : routeTab.value)
const tabRoute = computed(() => noRoute ? null : ({ tab }) => ({ query: { tab, modal } }))
// We must close the current document on "escape" key press only if we are in list view (ie. not in a modal)
const backRoute = computed(() => modal ? null : searchRouteWithoutRefresh.value)
</script>

<template>
  <item-view-tabs
    :tabs="tabs"
    :tab="tab"
    :tab-route="tabRoute"
    :back-route="backRoute"
    @update:tab="localTab = $event"
  >
    <template #before="binding">
      <hook
        name="document-view-tabs:before"
        :bind="binding"
      />
    </template>
    <template #after="binding">
      <hook
        name="document-view-tabs:after"
        :bind="binding"
      />
    </template>
  </item-view-tabs>
</template>
