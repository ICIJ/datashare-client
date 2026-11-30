<script setup>
import { computed, toRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import DocumentCard from '@/components/Document/DocumentCard/DocumentCard'
import DocumentCardPlaceholder from '@/components/Document/DocumentCard/DocumentCardPlaceholder'
import Hook from '@/components/Hook/Hook'
import ItemEntriesList from '@/components/Item/ItemEntriesList'
import { useDocument } from '@/composables/useDocument'
import { useDocumentEntryMemo } from '@/composables/useDocumentEntryMemo'
import { useSelection } from '@/composables/useSelection'
import { DISPLAY, displayValidator } from '@/enums/documentFloating'
import { useHooksStore } from '@/store/modules'

const props = defineProps({
  entries: {
    type: Array
  },
  selectMode: {
    type: Boolean,
    default: false
  },
  properties: {
    type: Array,
    default: () => ['title', 'thumbnail']
  },
  loading: {
    type: Boolean
  },
  display: {
    type: String,
    default: DISPLAY.BOTH,
    validator: displayValidator
  }
})
const { t } = useI18n()
const hooksStore = useHooksStore()
const hasEntriesListReplace = computed(() => hooksStore.filterComponentsByTarget('document-entries-list:replace').length > 0)

const selection = defineModel('selection', { type: Array, default: () => [] })

const elementRef = useTemplateRef('element')
const { isRouteActive, watchDocument } = useDocument()
const { selectionValues } = useSelection(selection)
const { addProperties, addSelectMode, getMemoKey } = useDocumentEntryMemo()
addProperties(toRef(props, 'properties'))
addSelectMode(toRef(props, 'selectMode'))

const documentCardSelector = function ({ id, index }) {
  return `.document-card[data-entry-id="${id}"][data-entry-index="${index}"]`
}

const scrollDocumentCardIntoView = function (document = {}) {
  elementRef.value?.scrollIntoView(documentCardSelector(document))
}

watchDocument(scrollDocumentCardIntoView)
</script>

<template>
  <item-entries-list
    ref="element"
    class="document-entries-list"
    :entries="entries"
    :loading="loading"
    :display="display"
  >
    <template
      v-if="hasEntriesListReplace"
      #replace
    >
      <hook name="document-entries-list:replace" />
    </template>
    <template #header>
      <slot name="header" />
    </template>
    <template #before>
      <hook name="document-entries-list:before" />
    </template>
    <template #placeholder>
      <document-card-placeholder
        :properties="properties"
        :repeat="5"
        vertical-actions
      />
    </template>
    <template #entries>
      <!-- The loop stays in this template so each card gets its own v-memo cache slot -->
      <document-card
        v-for="entry in entries"
        :key="entry.id"
        v-model:selected="selectionValues[entry.id]"
        v-memo="getMemoKey(entry, selectionValues[entry.id], isRouteActive(entry))"
        :active="isRouteActive(entry)"
        :document="entry"
        :select-mode="selectMode"
        :properties="properties"
        :data-entry-id="entry.id"
        :data-entry-index="entry.index"
      />
    </template>
    <template #empty>
      <p class="p-3 text-secondary text-center">
        {{ t('documentEntries.noMatches') }}
      </p>
    </template>
    <slot />
  </item-entries-list>
</template>
