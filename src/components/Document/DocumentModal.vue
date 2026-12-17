<script setup>
import { computed, defineAsyncComponent, useId, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { useModal } from 'bootstrap-vue-next'

import AppModal from '@/components/AppModal/AppModal'
import DocumentFloating from '@/components/Document/DocumentFloating'
import { onRouteLeaveNotMatch } from '@/composables/onRouteLeaveNotMatch'
import { onRouteUpdateNotMatch } from '@/composables/onRouteUpdateNotMatch'
import { useCompact } from '@/composables/useCompact'
import { DISPLAY } from '@/enums/documentFloating'
import { useDocumentStore } from '@/store/modules'

const modelValue = defineModel({ type: Boolean, default: false })

const props = defineProps({
  /**
   * The document to open. Not `id`: the modal store keys its modals by that name.
   */
  documentId: {
    type: String
  },
  routing: {
    type: String
  },
  index: {
    type: String
  },
  q: {
    type: String,
    default: ''
  }
})

// Lazy so the viewer stays out of the search chunk graph, matching the
// `document` route's own lazy loader (`src/router/index.js`) instead of
// duplicating it into a static import here.
const DocumentView = defineAsyncComponent(() => import('@/views/Document/DocumentView/DocumentView'))

const route = useRoute()
const modalId = useId()
const documentFloatingRef = useTemplateRef('document-floating')
const { hide } = useModal(modalId)
const { compact } = useCompact(documentFloatingRef, { threshold: 660 })
const display = computed(() => compact.value ? DISPLAY.END : DISPLAY.BOTH)
// A document opened by id must not replace the page's one
if (props.documentId) {
  useDocumentStore.disposable()
}

onRouteLeaveNotMatch(route.name, () => hide())
onRouteUpdateNotMatch(route.name, () => hide())
</script>

<template>
  <app-modal
    :id="modalId"
    v-model="modelValue"
    class="document-modal"
    body-class="py-0"
    no-footer
    no-header
    no-header-close
    fullscreen
    lazy
    unmount-lazy
  >
    <document-floating
      ref="document-floating"
      class="my-3"
      :display="display"
      no-reduce
      no-expand
    >
      <slot v-bind="{ compact }">
        <document-view
          :id="documentId"
          :routing="routing"
          :index="index"
          :q="q"
          :compact="compact"
          no-route
        />
      </slot>
      <template #nav>
        <slot name="nav" />
      </template>
    </document-floating>
  </app-modal>
</template>

<style lang="scss">
.document-modal {
  &:not(:has(.document-floating--has-floating)) .document-floating__end {
    padding-left: 0;
  }

  .document-floating--reached-full-width {
    .document-floating__start__floating {
      margin-right: 0;
    }

    .document-floating__separator-line {
      display: none;
    }
  }
}
</style>
