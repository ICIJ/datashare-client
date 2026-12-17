<script setup>
import Hook from '@/components/Hook/Hook'
import RouterLinkDocument from '@/components/RouterLink/RouterLinkDocument'

defineProps({
  document: {
    type: Object
  },
  /**
   * Open the document in the document modal rather than on the search page.
   */
  modal: {
    type: Boolean,
    default: false
  }
})
</script>

<template>
  <td>
    <hook
      name="document-row-title:before"
      :bind="{ document }"
    />
    <router-link-document
      :id="document.id"
      name="document"
      :index="document.index"
      :routing="document.routing"
      :modal="modal"
      class="document-row-title fw-medium stretched-link"
    >
      {{ document.title }}
    </router-link-document>
    <hook
      name="document-row-title:after"
      :bind="{ document }"
    />
  </td>
</template>
