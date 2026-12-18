<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ButtonIcon } from '@icij/murmur'

import IPhFilePdf from '~icons/ph/file-pdf'

import DismissableContentWarningToggler from '@/components/Dismissable/DismissableContentWarningToggler'

const modelValue = defineModel({ type: Boolean, default: false })
const blurred = defineModel('blurred', { type: Boolean, default: true })

const props = defineProps({
  document: {
    type: Object,
    required: true
  },
  page: {
    type: Number,
    default: 1
  }
})

const { t } = useI18n()

// The PDF open parameters of Chrome, Firefox and Safari read the page from the hash.
const src = computed(() => {
  const url = props.document.inlineFullUrl
  return props.page > 1 ? `${url}#page=${props.page}` : url
})
</script>

<template>
  <div class="document-viewer-pdf-embedded d-flex flex-column gap-3 my-3">
    <button-icon
      class="document-viewer-pdf-embedded__button align-self-end"
      :icon-left="IPhFilePdf"
      :label="t('documentViewerPdfEmbedded.switch')"
      @click="modelValue = false"
    />
    <dismissable-content-warning-toggler
      v-if="blurred"
      v-model="blurred"
    />
    <iframe
      v-else
      :src="src"
      class="document-viewer-pdf-embedded__iframe rounded"
      frameborder="0"
      allowfullscreen
    />
  </div>
</template>

<style scoped lang="scss">
.document-viewer-pdf-embedded {
  width: 100%;

  &__iframe {
    width: 100%;
    height: calc(100vh - #{$spacer});
    min-height: 500px;
    border: none;
  }
}
</style>
