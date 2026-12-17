<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFeatures } from '@/composables/useFeatures'
import { useDocument } from '@/composables/useDocument'
import DocumentPathBanners from '@/components/Document/DocumentPathBanners'

const { t } = useI18n()
const { document } = useDocument()
const { hasFeature } = useFeatures()

const previewComponent = computed(() => {
  if (!document.value) {
    return null
  }
  switch (true) {
    case document.value.isPdf:
      return 'DocumentViewerPdf'
    case document.value.isMarkdown:
      return 'DocumentViewerMarkdown'
    case document.value.isDocx:
      return 'DocumentViewerDocx'
    case document.value.isPdfConvertible:
      return 'DocumentViewerConvertedPdf'
    case document.value.isTiff:
      return 'DocumentViewerTiff'
    case document.value.isSpreadsheet && hasFeature('SERVER_RENDERING_SPREADSHEET'):
      return 'DocumentViewerSpreadsheet'
    case document.value.isSpreadsheet:
      return 'DocumentViewerLegacySpreadsheet'
    case document.value.isImage:
      return 'DocumentViewerImage'
    case document.value.isAudio:
      return 'DocumentViewerAudio'
    case document.value.isVideo:
      return 'DocumentViewerVideo'
    case document.value.isCode:
      return 'DocumentViewerCode'
    case document.value.isArchive:
      return 'DocumentViewerArchive'
    default:
      return null
  }
})

const previewKey = computed(() => `${document.value.index}/${document.value.id}`)

const asyncPreviewComponent = computed(() => {
  const componentName = previewComponent.value
  if (componentName) {
    return defineAsyncComponent(() => {
      return import(`@/components/Document/DocumentViewer/${componentName}.vue`)
    })
  }
  return null
})
</script>

<template>
  <div class="d-flex flex-grow-1 flex-column document__preview">
    <document-path-banners
      :document="document"
      class="mt-3"
    />
    <template v-if="previewComponent">
      <suspense>
        <component
          :is="asyncPreviewComponent"
          :key="previewKey"
          :document="document"
        />
      </suspense>
    </template>
    <template v-else>
      <div class="p-3 text-center flex-grow-1">
        {{ t('document.notAvailable') }}
      </div>
    </template>
  </div>
</template>
