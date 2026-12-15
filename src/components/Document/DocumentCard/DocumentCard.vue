<script setup>
import { computed } from 'vue'

import DocumentCardProperties from './DocumentCardProperties'
import DocumentCardCheckbox from './DocumentCardCheckbox'

import ItemCard from '@/components/Card/ItemCard'
import DocumentThumbnail from '@/components/Document/DocumentThumbnail/DocumentThumbnail'
import DocumentActionsGroup from '@/components/Document/DocumentActionsGroup/DocumentActionsGroup'
import Hook from '@/components/Hook/Hook'
import RouterLinkDocument from '@/components/RouterLink/RouterLinkDocument'
import { useDocumentModal } from '@/composables/useDocument'

const props = defineProps({
  document: {
    type: Object
  },
  active: {
    type: Boolean
  },
  properties: {
    type: Array,
    default: () => ['title', 'thumbnail', 'path']
  },
  target: {
    type: String,
    default: '_self'
  },
  selectMode: {
    type: Boolean,
    default: false
  },
  selected: {
    type: Boolean
  },
  routeName: {
    type: String,
    default: 'document'
  },
  modal: {
    type: Boolean,
    default: false
  },
  noActions: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['preview', 'update:selected'])

const { show: showDocumentViewerModal } = useDocumentModal(props.document)

const showThumbnail = computed(() => props.properties?.includes('thumbnail'))
const showTitle = computed(() => props.properties?.includes('title'))
</script>

<template>
  <item-card
    class="document-card"
    block="document-card"
    :active="active"
    :select-mode="selectMode"
    :selected="selected"
  >
    <template #before>
      <hook
        name="document-card:before"
        :bind="{ document }"
      />
    </template>
    <template #start="{ hover }">
      <document-card-checkbox
        v-if="selectMode"
        :model-value="selected"
        @update:model-value="emit('update:selected', $event)"
      />
      <document-thumbnail
        v-if="showThumbnail"
        class="document-card__thumbnail"
        :document="document"
        size="xs"
        crop
        lazy
        clickable
        :active="hover"
        @click="showDocumentViewerModal"
      />
    </template>
    <div class="document-card__properties">
      <hook
        name="document-card-properties:before"
        :bind="{ document }"
      />
      <router-link-document
        v-if="showTitle"
        :id="document.id"
        :index="document.index"
        :routing="document.routing"
        :name="routeName"
        :modal="modal"
        :target="target"
        class="document-card__properties__title link-visitable stretched-link"
      >
        {{ document.title }}
      </router-link-document>
      <document-card-properties
        :document="document"
        :properties="properties"
      />
      <hook
        name="document-card-properties:after"
        :bind="{ document }"
      />
    </div>
    <template
      v-if="!noActions"
      #actions
    >
      <slot name="actions">
        <document-actions-group
          tooltip-placement="right-start"
          :document="document"
          vertical
          no-close
        />
      </slot>
    </template>
    <template #after>
      <hook
        name="document-card:after"
        :bind="{ document }"
      />
    </template>
  </item-card>
</template>

<style lang="scss">
.document-card {
  &.item-card--selected &__properties__title,
  &.item-card--active &__properties__title {
    font-weight: 700;
  }

  &__properties__title {
    display: block;
    font-weight: 500;
    margin-bottom: $spacer-xs;
    color: inherit;
    word-break: break-all;
  }
}
</style>
