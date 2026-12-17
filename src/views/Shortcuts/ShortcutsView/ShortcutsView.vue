<script setup>
import { computed } from 'vue'
import castArray from 'lodash/castArray'
import groupBy from 'lodash/groupBy'
import isString from 'lodash/isString'
import property from 'lodash/property'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import Fuse from 'fuse.js'

import DisplayRoute from '@/components/Display/DisplayRoute'
import PageHeader from '@/components/PageHeader/PageHeader'
import PageContainer from '@/components/PageContainer/PageContainer'
import FormControlSearch from '@/components/Form/FormControl/FormControlSearch'
import KeyboardShortcutsSection from '@/components/KeyboardShortcuts/KeyboardShortcutsSection/KeyboardShortcutsSection'
import KeyboardShortcutsSectionEntry from '@/components/KeyboardShortcuts/KeyboardShortcutsSection/KeyboardShortcutsSectionEntry'
import { useFeatures } from '@/composables/useFeatures'
import { useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts'
import { useUrlParam } from '@/composables/useUrlParam'

const searchQuery = useUrlParam('q', '')
const { t, te } = useI18n()

const { shortcuts } = useKeyboardShortcuts()
const { isExperimental } = useFeatures()
const router = useRouter()

// The routes still in development, with every route nested under them: the router answers "not
// found" on them while the experimental setting is off, so their shortcuts are not listed either.
function namesUnder(record) {
  return [record.name, ...(record.children ?? []).flatMap(namesUnder)]
}

const hiddenRouteNames = computed(() => {
  if (isExperimental()) {
    return new Set()
  }
  const routes = router.getRoutes()
  const experimentalRoutes = routes.filter(record => record.meta?.experimental)
  const names = experimentalRoutes.flatMap(namesUnder)
  return new Set(names)
})

// A route that needs params (`entity.view`) cannot be resolved by its name alone, so
// display-route gets the title of its record, else of the parent record nesting it.
function sectionTitle(name) {
  const records = router.getRoutes()
  const record = records.find(record => record.name === name)
  const parent = records.find(parent => parent.children?.some(child => child.name === name))
  const titled = record?.meta?.title ? record : parent
  const title = titled?.meta?.title
  return isString(title) ? t(title) : undefined
}

const extendedShortcuts = computed(() => {
  return shortcuts.value
    .filter(({ route }) => !hiddenRouteNames.value.has(castArray(route)[0]))
    .map((shortcut) => {
      const labelI18n = te(shortcut.label) ? t(shortcut.label) : shortcut.label
      return { ...shortcut, labelI18n }
    })
})

const fuse = computed(() => {
  const keys = ['action', 'labelI18n']
  const options = { shouldSort: false, threshold: 0.1, keys }
  return new Fuse(extendedShortcuts.value, options)
})

const filteredShotcuts = computed(() => {
  if (searchQuery.value) {
    return fuse.value.search(searchQuery.value).map(property('item'))
  }
  return extendedShortcuts.value
})

const groupedShortcuts = computed(() => {
  return groupBy(filteredShotcuts.value, ({ route }) => {
    return castArray(route).shift()
  })
})
</script>

<template>
  <page-header no-toggle-settings />
  <page-container fluid>
    <div class="bg-tertiary-subtle rounded-1 pt-4 pb-5 px-5 d-flex flex-column gap-4">
      <form-control-search
        v-model="searchQuery"
        autofocus
        clear-text
        shadow
        :placeholder="t('shortcutsView.searchPlaceholder')"
      />
      <keyboard-shortcuts-section
        v-for="(sectionShortcuts, route) in groupedShortcuts"
        :key="route"
        class="bg-body rounded p-4"
      >
        <template #title>
          <display-route
            :value="route"
            :title="sectionTitle(route)"
          />
        </template>
        <keyboard-shortcuts-section-entry
          v-for="(shortcut, i) in sectionShortcuts"
          :key="i"
          :keys="shortcut.keys.default"
          :mac-keys="shortcut.keys.mac"
          :label="t(shortcut.label)"
        />
      </keyboard-shortcuts-section>
    </div>
  </page-container>
</template>
