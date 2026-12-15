<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import TabGroupNavigation from '@/components/TabGroup/TabGroupNavigation/TabGroupNavigation'
import TabGroupNavigationEntry from '@/components/TabGroup/TabGroupNavigation/TabGroupNavigationEntry'
import { useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts'

const props = defineProps({
  /**
   * The tabs, in order: `{ tab, title, icon, count? }`.
   */
  tabs: {
    type: Array,
    default: () => []
  },
  /**
   * Builds the route of a tab. Without it, a tab click only updates the `tab` model. The previous
   * and next tab shortcuts only fire on routes declaring `goToPreviousTab` / `goToNextTab` in
   * keyboardShortcuts.json.
   */
  tabRoute: {
    type: Function,
    default: null
  },
  /**
   * Where the back shortcut leads. Without it, the shortcut does nothing. It only fires on routes
   * declaring `back` in keyboardShortcuts.json.
   */
  backRoute: {
    type: Object,
    default: null
  }
})

const tab = defineModel('tab', { type: String })

const router = useRouter()
const { wheneverRouteActionShortcut } = useKeyboardShortcuts()

const entryRoute = entry => props.tabRoute?.(entry)

const selectTab = (entry) => {
  if (props.tabRoute) {
    return router.push(props.tabRoute(entry))
  }
  tab.value = entry.tab
}

const onEntryClick = (event, entry) => {
  if (!props.tabRoute) {
    event.preventDefault()
    selectTab(entry)
  }
}

const currentTabIndex = computed(() => props.tabs.findIndex(entry => entry.tab === tab.value))

wheneverRouteActionShortcut('back', () => props.backRoute && router.push(props.backRoute))

const previousTabIndex = computed(() => (currentTabIndex.value - 1 + props.tabs.length) % props.tabs.length)
wheneverRouteActionShortcut('goToPreviousTab', () => selectTab(props.tabs[previousTabIndex.value]))

const nextTabIndex = computed(() => (currentTabIndex.value + 1) % props.tabs.length)
wheneverRouteActionShortcut('goToNextTab', () => selectTab(props.tabs[nextTabIndex.value]))
</script>

<template>
  <tab-group-navigation
    class="pb-0"
    nowrap
  >
    <slot
      name="before"
      v-bind="{ tab, tabs }"
    />
    <tab-group-navigation-entry
      v-for="entry in tabs"
      :key="entry.tab"
      :icon="entry.icon"
      :to="entryRoute(entry)"
      :active="entry.tab === tab"
      :count="entry.count"
      manual
      @click="onEntryClick($event, entry)"
    >
      {{ entry.title }}
    </tab-group-navigation-entry>
    <slot
      name="after"
      v-bind="{ tab, tabs }"
    />
  </tab-group-navigation>
</template>
