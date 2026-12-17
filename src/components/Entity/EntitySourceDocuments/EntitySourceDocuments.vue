<script setup>
import { useI18n } from 'vue-i18n'

import DocumentEntriesTable from '@/components/Document/DocumentEntries/DocumentEntriesTable'
import { useEntityDocuments } from '@/composables/useEntityDocuments'

const props = defineProps({
  /**
   * The entity `_source`, whose `documentIds` are listed.
   */
  entity: {
    type: Object,
    default: null
  },
  /**
   * The project the entity belongs to: its index holds the source documents.
   */
  project: {
    type: String,
    required: true
  }
})

const { t } = useI18n()

// The search page columns, minus what only a search has (highlights).
const PROPERTIES = ['title', 'thumbnail', 'path', 'creationDate', 'project']

const { documentIds, documents, isLoading, error } = useEntityDocuments(() => props.project, () => props.entity)
</script>

<template>
  <div class="entity-source-documents">
    <p
      v-if="!documentIds.length"
      class="entity-source-documents__empty p-3 text-secondary text-center"
    >
      {{ t('entity.view.sourceDocuments.empty') }}
    </p>
    <p
      v-else-if="error"
      class="entity-source-documents__error p-3 text-secondary text-center"
    >
      {{ t('entity.view.sourceDocuments.error') }}
      <span class="d-block small mt-2">{{ error.message }}</span>
    </p>
    <!-- In the modal: opening a document on the search page would close the entity. -->
    <document-entries-table
      v-else
      :entries="documents"
      :loading="isLoading"
      :properties="PROPERTIES"
      modal
    />
  </div>
</template>
