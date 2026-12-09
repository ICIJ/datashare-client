<script setup>
import ItemSearchNav from '@/components/Item/ItemSearchNav/ItemSearchNav'
import { useSearchNav } from '@/composables/useSearchNav'

const { isDocumentInPage, disabledPrevious, disabledNext, previous, next } = useSearchNav()
</script>

<template>
  <item-search-nav
    v-if="isDocumentInPage"
    :disabled-previous="disabledPrevious"
    :disabled-next="disabledNext"
    @previous="previous"
    @next="next"
  />
</template>
