<script setup>
import { computed, onWatcherCleanup, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import uniq from 'lodash/uniq'
import { AppIcon } from '@icij/murmur'

import IPhBrain from '~icons/ph/brain'
import IPhFile from '~icons/ph/file'

import { apiInstance as api } from '@/api/apiInstance'
import Document from '@/api/resources/Document'
import RouterLinkDocument from '@/components/RouterLink/RouterLinkDocument'
import { entityModelLabel, entityPropertyValues } from '@/composables/useEntityProperties'
import { EMPTY_VALUE } from '@/enums/placeholders'

const props = defineProps({
  entity: {
    type: Object
  },
  /**
   * The elasticsearch index holding the source documents, i.e. the project name.
   */
  index: {
    type: String,
    default: ''
  },
  /**
   * The route of the card's entity. With it, the source document opens on the entity's Documents
   * tab, in the document modal, rather than on its own page.
   */
  to: {
    type: Object,
    default: null
  }
})

const { t } = useI18n()

const modelLabel = computed(() => entityModelLabel(props.entity?.model))

// Through the composable rather than off the entity, so a blank id cannot reach
// RouterLinkDocument's required `id` prop and resolve to a broken route. Deduped because a
// repeated id would be counted twice, even though the backend already folds them into a Set.
const documentIds = computed(() => uniq(entityPropertyValues(props.entity, 'documentIds')))
const firstId = computed(() => documentIds.value[0])
const hiddenCount = computed(() => documentIds.value.length - 1)
const allIds = computed(() => documentIds.value.join(', '))

// vue-router treats an empty required param as missing and throws while resolving, so a project
// that yields no index cannot produce a document route at all. Show the id as text instead.
const isLinkable = computed(() => !!props.index)

const documentsTabRoute = computed(() => {
  const query = { ...props.to?.query, tab: 'documents', document: firstId.value }
  return { ...props.to, query }
})

// The fields Document builds a title from. Never the whole source: it holds the full text.
const DOCUMENT_TITLE_FIELDS = ['title', 'path', 'extractionLevel', 'metadata.tika_metadata_resourcename']

// The entities index holds neither the routing nor the title of a source document, so the linked
// one is read from the project index. Routing is the ROOT document id: without it an attachment is
// fetched by its own id and lands on the wrong shard of a multi-shard index.
const document = ref(null)
const routing = computed(() => document.value?.routing)
const documentTitle = computed(() => document.value?.title ?? firstId.value)

async function fetchDocument() {
  document.value = null
  if (!isLinkable.value || !firstId.value) {
    return
  }
  let isStale = false
  onWatcherCleanup(() => {
    isStale = true
  })
  try {
    const { hits } = await api.elasticsearch.getDocumentsByIds(props.index, [firstId.value], DOCUMENT_TITLE_FIELDS)
    if (isStale) {
      return
    }
    document.value = hits.hits[0] ? new Document(hits.hits[0]) : null
  }
  catch {
    // Deliberate fallback: the link stays, named after the id and without routing, which still
    // opens any root document.
  }
}

watch([() => props.index, firstId], fetchDocument, { immediate: true })
</script>

<template>
  <div class="entity-card-source d-flex align-items-center gap-1 small text-secondary-emphasis ps-1 pt-1">
    <template v-if="modelLabel">
      <app-icon
        class="flex-shrink-0"
        :name="IPhBrain"
      />
      <span class="visually-hidden">{{ t('entityCard.properties.model') }}:</span>
      <span class="entity-card-source__model flex-shrink-0">{{ modelLabel }}</span>
      <span
        class="flex-shrink-0"
        aria-hidden="true"
      >&middot;</span>
    </template>
    <app-icon
      class="flex-shrink-0"
      :name="IPhFile"
    />
    <span class="visually-hidden">{{ t('entityCard.properties.sourceDocument') }}:</span>
    <template v-if="!firstId">
      {{ EMPTY_VALUE }}
    </template>
    <router-link
      v-else-if="to"
      :to="documentsTabRoute"
      class="entity-card-source__link above-stretched-link text-truncate"
    >
      {{ documentTitle }}
    </router-link>
    <router-link-document
      v-else-if="isLinkable"
      :id="firstId"
      :index="index"
      :routing="routing"
      class="entity-card-source__link above-stretched-link text-truncate"
    >
      {{ documentTitle }}
    </router-link-document>
    <span
      v-else
      class="entity-card-source__id text-truncate"
    >{{ firstId }}</span>
    <span
      v-if="hiddenCount > 0"
      class="entity-card-source__more above-stretched-link flex-shrink-0"
      :title="allIds"
    >
      <span aria-hidden="true">+{{ hiddenCount }}</span>
      <span class="visually-hidden">{{ t('entityCard.moreDocuments', { n: hiddenCount }, hiddenCount) }}</span>
    </span>
  </div>
</template>

<style lang="scss" scoped>
.entity-card-source {
  &__link,
  &__id {
    // Lets the id shrink below its content so it ends with an ellipsis
    min-width: 0;
  }
}
</style>
