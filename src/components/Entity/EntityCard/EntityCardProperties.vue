<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import EntityCardPropertiesEntry from './EntityCardPropertiesEntry'
import EntityCardSource from './EntityCardSource'

import { hiddenPropertyCount } from '@/composables/useEntityProperties'

const props = defineProps({
  entity: {
    type: Object
  },
  /**
   * Model property keys to list, one labelled row each.
   */
  properties: {
    type: Array,
    default: () => []
  },
  /**
   * The elasticsearch index holding the source documents.
   */
  index: {
    type: String,
    required: true
  }
})

const { t } = useI18n()

const hiddenCount = computed(() => hiddenPropertyCount(props.entity, props.properties))
const hasHidden = computed(() => hiddenCount.value > 0)
</script>

<template>
  <div class="entity-card-properties text-break">
    <entity-card-properties-entry
      v-for="key in properties"
      :key="key"
      :entity="entity"
      :property="key"
    />
    <p
      v-if="hasHidden"
      class="entity-card-properties__more text-secondary-emphasis ps-1 mb-2"
    >
      {{ t('entityCard.moreProperties', { n: hiddenCount }, hiddenCount) }}
    </p>
    <entity-card-source
      :entity="entity"
      :index="index"
    />
  </div>
</template>
