<script setup>
import { watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import omit from 'lodash/omit'

import DocumentEntriesTable from '@/components/Document/DocumentEntries/DocumentEntriesTable'
import { useDocumentModal } from '@/composables/useDocumentModal'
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

const route = useRoute()
const router = useRouter()
const { show: showDocumentModal } = useDocumentModal()

// A link can name one of these documents (a card's source document): it opens in the modal over
// the tab, once. The key then leaves the URL, so a reload or Back does not open it again.
function openNamedDocument() {
  const id = route.query.document
  // Not before the entity and its documents are read: the key would go before it could open.
  if (!id || !props.entity || isLoading.value) {
    return
  }
  const document = documents.value.find(document => document.id === id)
  if (document) {
    showDocumentModal(document.index, document.id, document.routing)
  }
  router.replace({ query: omit(route.query, 'document') })
}

// After the render: a new entity's documents have started loading by then, so the previous
// entity's are never searched for the document the new one names.
watch([() => route.query.document, () => props.entity, documents, isLoading], openNamedDocument, {
  immediate: true,
  flush: 'post'
})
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
