<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { entitiesIndex } from '@/api/elasticsearch'
import { entityCaption } from '@/composables/useEntityProperties'
import { useEntityStore } from '@/store/modules/entity'

const props = defineProps({
  /**
   * The project the entity belongs to, from the route.
   */
  project: {
    type: String,
    required: true
  },
  /**
   * The entity's elasticsearch id, from the route. Only unique within its project.
   */
  id: {
    type: String,
    required: true
  }
})

const { t } = useI18n()
const entityStore = useEntityStore()

const isRoutedHit = function ({ _id: id, _index: index }) {
  return id === props.id && index === entitiesIndex(props.project)
}

// A deep link can name an entity that is not in the loaded page: the id stands in for its name
// until the detail view fetches the entity itself.
const hit = computed(() => entityStore.hits.find(isRoutedHit) ?? null)
const caption = computed(() => (hit.value ? entityCaption(hit.value._source) : props.id))
</script>

<template>
  <div class="entity-view-placeholder p-3">
    <h2 class="entity-view-placeholder__caption h4">
      {{ caption }}
    </h2>
    <p class="entity-view-placeholder__project text-secondary-emphasis">
      {{ project }}
    </p>
    <p class="entity-view-placeholder__notice text-secondary">
      {{ t('entity.view.placeholder') }}
    </p>
  </div>
</template>
