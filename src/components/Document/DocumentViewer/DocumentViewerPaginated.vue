<template>
  <app-wait
    ref="componentRoot"
    :for="loaderId"
    class="w-100 d-flex flex-column py-3 paginated-viewer"
  >
    <template #waiting>
      <div class="p-3 w-100 text-muted">
        {{ t('document.fetching') }}
      </div>
    </template>
    <div
      v-if="isPreviewable"
      class="d-flex flex-column flex-grow-1"
      :style="toolboxStyle"
    >
      <document-toolbox
        v-if="hasPagination"
        ref="toolbox"
        v-model:page="page"
        no-search
        :document="document"
        :total-pages="meta.pages"
      />
      <div
        class="paginated-viewer__preview flex-grow-1 text-center d-flex flex-column flex-wrap align-items-center gap-5"
      >
        <div
          v-for="index in pagesRange"
          :key="index"
          class="paginated-viewer__preview__page w-100 text-center px-3"
        >
          <document-thumbnail
            v-intersection-observer="[onPageIntersectionObserver, { threshold: 0.5 }]"
            class="border d-inline-block"
            :data-page="index + 1"
            :document="document"
            lazy
            fit
            :page="index"
            size="xl"
            @errored.once="errored = index === 0"
          />
        </div>
      </div>
    </div>
    <div
      v-else
      class="p-3 text-center"
    >
      {{ t('document.notAvailable') }}
    </div>
  </app-wait>
</template>

<script setup>
import { ref, computed, onMounted, useTemplateRef } from 'vue'
import { vIntersectionObserver } from '@vueuse/components'
import get from 'lodash/get'
import range from 'lodash/range'
import axios from 'axios'
import { useI18n } from 'vue-i18n'
import { useConfig } from '@/composables/useConfig'

import { useWait } from '@/composables/useWait'
import { useDocumentPreview } from '@/composables/useDocumentPreview'
import { usePageRoute } from '@/composables/usePageRoute'
import { usePageTracking } from '@/composables/usePageTracking'
import { useToolboxOffset } from '@/composables/useToolboxOffset'
import AppWait from '@/components/AppWait/AppWait'
import DocumentToolbox from '@/components/Document/DocumentToolbox/DocumentToolbox'
import DocumentThumbnail from '@/components/Document/DocumentThumbnail/DocumentThumbnail'

/**
 * Display a paginated preview of a document using the preview server.
 */
const props = defineProps({
  document: {
    type: Object,
    default: () => ({})
  }
})

const { t } = useI18n()
const { getPreviewMetaUrl, sessionIdHeaderName, sessionIdHeaderValue } = useDocumentPreview()
const { waitFor, loaderId, isReady } = useWait()
const config = useConfig()

const errored = ref(false)
const meta = ref({
  pages: 1
})
const isMetaFetched = ref(false)

const hasPreviewHost = computed(() => {
  return !!config.get('previewHost')
})

const pagesRange = computed(() => {
  return range(meta.value.pages)
})

const metaOptions = computed(() => {
  return {
    method: 'GET',
    cache: 'default',
    headers: {
      [sessionIdHeaderName.value]: sessionIdHeaderValue.value
    }
  }
})

const isPreviewable = computed(() => {
  return hasPreviewHost.value && get(meta.value, 'previewable', false) && !errored.value
})

async function fetchMeta() {
  const url = getPreviewMetaUrl(props.document)
  const { data } = await axios({ url, ...metaOptions.value })
  return data
}

const hasPagination = computed(() => meta.value.pages > 1)

const toolbox = useTemplateRef('toolbox')
const { toolboxStyle } = useToolboxOffset(toolbox)

const componentRoot = ref(null)

function getPageElement(value) {
  const previews = componentRoot.value.$el.querySelectorAll('.paginated-viewer__preview__page')
  return previews[value - 1]
}

const { page, trackPage } = usePageTracking({ getPageElement })

const drawnPages = () => {
  const isDrawn = isReady.value && isMetaFetched.value
  return isDrawn ? meta.value.pages : 0
}
usePageRoute(page, drawnPages, () => props.document)

function onPageIntersectionObserver([entry]) {
  const value = parseInt(entry.target.getAttribute('data-page'), 10)
  trackPage(value, entry.intersectionRatio >= 0.5)
}

onMounted(async () => {
  if (hasPreviewHost.value) {
    await waitFor(async () => {
      try {
        meta.value = await fetchMeta()
        isMetaFetched.value = true
      }
      catch {
        throw Error('Unable to fetch the thumbnail informations')
      }
    })()
  }
})
</script>

<style lang="scss">
.paginated-viewer {
  min-height: 90vh;

  &__preview__page {
    scroll-margin-top: var(--document-toolbox-height, 0px);
  }
}
</style>
