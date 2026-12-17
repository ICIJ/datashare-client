<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import pick from 'lodash/pick'
import { AdvancedLinkForm } from '@icij/murmur'

import { useDocumentRouteKey } from '@/composables/usePageRoute'

const { document } = defineProps({
  /**
   * The selected document
   */
  document: {
    type: Object
  }
})

const route = useRoute()
const router = useRouter()
const routeKey = useDocumentRouteKey(() => document)

const link = computed(() => {
  const isOfDocument = routeKey() !== null
  const query = isOfDocument ? pick(route.query, ['tab', 'page']) : {}
  const { href } = router.resolve({ name: 'document-standalone', params: document.routerParams, query })
  return window.location.origin + href
})
</script>

<template>
  <advanced-link-form
    no-fade
    :title="document.title"
    variant="action"
    :model-value="1"
    :link="link"
  />
</template>

<style lang="scss" scoped>
.advanced-link-form {
  &:deep(p) {
    font-size: $font-size-sm;
  }

  &:deep(.nav-tabs) {
    --bs-nav-link-color: var(--bs-secondary-text-emphasis);
    --bs-nav-tabs-link-active-color: var(--bs-body-color);
    --bs-nav-tabs-link-active-bg: transparent;
    --bs-nav-tabs-link-active-border-color: var(--bs-primary);
    --bs-nav-link-padding-y: 10px;
    --bs-nav-link-padding-x: 0.5rem;
    --bs-nav-link-hover-color: var(--bs-body-color);
    --bs-nav-tabs-link-hover-border-color: var(--bs-primary);

    overflow: auto;
    flex-wrap: nowrap;
    gap: 1rem;

    .nav-link {
      border-bottom: 2px solid transparent;
      text-wrap-mode:nowrap;

      &.active,
      &:hover {
        border-bottom-color: var(--bs-primary);
      }

      &.active {
        font-weight: 500;
      }
    }
  }
}
</style>
