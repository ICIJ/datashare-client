<script setup>
import { computed, ref, toRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import ButtonToggleFilters from '@/components/Button/ButtonToggleFilters'
import ButtonToggleSearchBreadcrumb from '@/components/Button/ButtonToggleSearchBreadcrumb'
import ButtonToggleSettings from '@/components/Button/ButtonToggleSettings'
import ButtonToggleSidebar from '@/components/Button/ButtonToggleSidebar'
import SearchBarInput from '@/components/Search/SearchBar/SearchBarInput'
import SearchBarInputDropdownForProjects from '@/components/Search/SearchBar/SearchBarInputDropdownForProjects'
import { useCompact } from '@/composables/useCompact'

/**
 * The entities page toolbar, laid out like the document search one. It owns no URL or store
 * state: it shows the submitted query and emits what the user submits, and the page navigates.
 * The projects dropdown picks the projects the list shows; the search breadcrumb is shown disabled
 * until entities support it.
 */
defineOptions({ name: 'EntityToolbar' })

const toggleSidebar = defineModel('toggleSidebar', { type: Boolean })
const toggleFilters = defineModel('toggleFilters', { type: Boolean })
const toggleSettings = defineModel('toggleSettings', { type: Boolean })
/**
 * Names of the projects ticked in the projects dropdown.
 */
const projects = defineModel('projects', { type: Array, default: () => [] })

const props = defineProps({
  /**
   * The submitted query, shown in the input. A new value (e.g. after a browser back) replaces
   * whatever is typed.
   */
  query: {
    type: String,
    default: ''
  },
  /**
   * Width under which the toolbar wraps and hides the submit button.
   */
  compactThreshold: {
    type: Number,
    default: 770
  }
})

const emit = defineEmits(['submit'])

const { t } = useI18n()

const elementRef = useTemplateRef('element')
const { compact } = useCompact(elementRef, { threshold: toRef(props, 'compactThreshold') })

const typedQuery = ref('')

watch(() => props.query, (query) => {
  typedQuery.value = query
}, { immediate: true })

const projectOptions = computed({
  get: () => projects.value.map(name => ({ name })),
  set: options => (projects.value = options.map(({ name }) => name))
})

const classList = computed(() => ({
  'entity-toolbar--compact': compact.value
}))

function submit() {
  emit('submit', typedQuery.value.trim())
}

// Clearing a typed but unsubmitted query is local: only a submitted one needs a new search.
function clear() {
  if (!props.query) {
    return
  }
  emit('submit', '')
}
</script>

<template>
  <div
    ref="element"
    class="entity-toolbar"
    :class="classList"
  >
    <button-toggle-sidebar
      v-if="!toggleSidebar"
      v-model:active="toggleSidebar"
    />
    <div class="entity-toolbar__filters">
      <button-toggle-filters
        v-model:active="toggleFilters"
        class="entity-toolbar__filters__toggle-filters"
      />
      <button-toggle-search-breadcrumb
        class="entity-toolbar__filters__toggle-search-breadcrumb"
        disabled
      />
    </div>
    <div class="entity-toolbar__form">
      <search-bar-input
        v-model="typedQuery"
        class="entity-toolbar__form__input flex-grow-1"
        :compact="compact"
        :placeholder="t('entity.toolbar.placeholder')"
        :label="t('entity.toolbar.label')"
        :show-submit="!compact"
        @clear="clear"
        @submit="submit"
      >
        <template #addons>
          <search-bar-input-dropdown-for-projects v-model="projectOptions" />
        </template>
      </search-bar-input>
      <button-toggle-settings v-model:active="toggleSettings" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.entity-toolbar {
  flex-wrap: nowrap;
  padding-top: $spacer;
  display: flex;
  gap: $spacer;
  align-items: flex-start;
  position: relative;
  z-index: 100;

  &__filters {
    display: flex;
    gap: $spacer;
    flex-shrink: 0;
  }

  &__form {
    display: flex;
    gap: $spacer;
    flex-grow: 1;
  }

  &--compact {
    flex-wrap: wrap;

    .entity-toolbar__filters {
      order: 1;
      width: 100%;
      justify-content: space-between;
    }
  }
}
</style>
