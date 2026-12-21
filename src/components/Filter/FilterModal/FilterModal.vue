<script setup>
import { computed } from 'vue'

import FilterModalTitle from './FilterModalTitle'

import AppModal from '@/components/AppModal/AppModal'
import { useSearchFilter } from '@/composables/useSearchFilter'

const { getFilterComponent } = useSearchFilter()

const modelValue = defineModel({ type: Boolean })
const sort = defineModel('sort', { type: Object })

const { filter, modal } = defineProps({
  filter: {
    type: Object,
    required: true
  },
  modal: {
    type: Boolean
  },
  hideCount: {
    type: Boolean
  },
  hideLock: {
    type: Boolean
  }
})

const hasExpandModal = computed(() => !modal && !filter.hideExpand)
</script>

<template>
  <app-modal
    v-if="hasExpandModal"
    v-model="modelValue"
    lazy
    size="lg"
    no-footer
    header-close-class="d-none"
    title-class="flex-grow-1"
    scrollable
    body-class="filter-modal__body py-0"
  >
    <template #title>
      <filter-modal-title
        v-model:sort="sort"
        :filter="filter"
      >
        <template #actions>
          <slot name="actions" />
        </template>
      </filter-modal-title>
    </template>
    <component
      :is="getFilterComponent(filter)"
      :filter="filter"
      :hide-count="hideCount"
      :hide-lock="hideLock"
      modal
    />
  </app-modal>
</template>

<style lang="scss">
.modal-body.filter-modal__body {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
</style>
