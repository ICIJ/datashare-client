<script setup>
import DocumentCardPropertiesEntry from '@/components/Document/DocumentCard/DocumentCardPropertiesEntry'
import DisplayDatetime from '@/components/Display/DisplayDatetime'
import { EMPTY_VALUE } from '@/enums/placeholders'

defineProps({
  document: {
    type: Object
  },
  property: {
    type: String
  }
})
</script>

<template>
  <document-card-properties-entry
    :document="document"
    :property="property"
  >
    <display-datetime
      v-if="document.creationDate"
      :value="document.creationDate"
    />
    <template v-else>
      {{ EMPTY_VALUE }}
    </template>
  </document-card-properties-entry>
</template>
