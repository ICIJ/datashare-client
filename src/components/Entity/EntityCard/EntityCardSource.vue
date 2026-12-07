<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import uniq from 'lodash/uniq'
import { AppIcon } from '@icij/murmur'

import IPhBrain from '~icons/ph/brain'
import IPhFile from '~icons/ph/file'

import RouterLinkDocument from '@/components/RouterLink/RouterLinkDocument'
import { entityModelLabel, entityPropertyValues } from '@/composables/useEntityProperties'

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
  }
})

const { t } = useI18n()

const modelLabel = computed(() => entityModelLabel(props.entity?.model))

// ponytail: the mockup shows a document title, which the entities index does not hold. Resolving
// it means a second lookup against <project> for every card on screen. Showing the id is enough
// to navigate; add the lookup when the list can batch it.
//
// No `routing` is passed for the same reason: routing is the ROOT document id and the entities
// index carries none, so this component cannot know it. document.js falls back to `routing || id`,
// which is what an embedded document gets today either way. The same batched lookup can return
// `_routing` per id and fix it properly.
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
      &#8212;
    </template>
    <router-link-document
      v-else-if="isLinkable"
      :id="firstId"
      :index="index"
      class="entity-card-source__link above-stretched-link text-truncate"
    >
      {{ firstId }}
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
