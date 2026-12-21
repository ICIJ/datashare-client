<script setup>
import noop from 'lodash/noop'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import IPhList from '~icons/ph/list'
import IPhDotsNine from '~icons/ph/dots-nine'
import IPhTable from '~icons/ph/table'

import PageSettings from '@/components/PageSettings/PageSettings'
import PageSettingsSection from '@/components/PageSettings/PageSettingsSection'
import { useEntityProperties } from '@/composables/useEntityProperties'
import { useUrlParamWithStore } from '@/composables/useUrlParamWithStore'
import { useUrlParamsWithStore } from '@/composables/useUrlParamsWithStore'
import { useUrlPageParam } from '@/composables/useUrlPageParam'
import { useViewSettings, INPUT_CHECKBOX, INPUT_RADIO } from '@/composables/useViewSettings'
import { ENTITY_LIST_ROUTE, ENTITY_LIST_VIEW as VIEW } from '@/enums/entityList'
import { LAYOUTS } from '@/enums/layouts'
import { PAGE_SIZE_OPTIONS } from '@/enums/pageSizes'
import { useAppStore } from '@/store/modules'
import { parsePageSize } from '@/utils/pageSize'

const { t } = useI18n()
const appStore = useAppStore()
const { sortByOptions, propertiesOptions } = useEntityProperties()
const { perPageLabel, tLayout } = useViewSettings()

// Every binding below targets `entity.list`, like search's settings target `search`: a new sort or
// page size is a new list, so it closes an open entity in one navigation, and the panel (which
// hides on any other route) stays open. They must all share that one target: batchQueryParamUpdate
// keys its pending batch on the target route name, and mixing targets makes one call cancel the
// other's queued update.
const page = useUrlPageParam({ to: ENTITY_LIST_ROUTE })

// Bound to the sections' own events rather than to the model setters: those setters also run
// during the initial URL-to-store sync, which would throw away the page a deep link asked for.
// The event only fires when someone actually picks a value.
function resetPage() {
  page.value = 1
}

// A layout shows the same list differently: it is not a new list, so it keeps the page and the
// open entity, and lives in the settings only, as search's does.
const layout = ref({
  label: tLayout.label,
  type: INPUT_RADIO,
  open: true,
  modelValue: computed({
    get: () => appStore.getSettings(VIEW, 'layout'),
    set: layout => appStore.setSettings(VIEW, { layout })
  }),
  options: [
    { value: LAYOUTS.LIST, text: tLayout.list, icon: IPhList },
    { value: LAYOUTS.GRID, text: tLayout.grid, icon: IPhDotsNine },
    { value: LAYOUTS.TABLE, text: tLayout.table, icon: IPhTable }
  ]
})

const sortBy = ref({
  label: computed(() => t('viewSettings.sortBy.label')),
  type: INPUT_RADIO,
  open: true,
  options: sortByOptions,
  modelValue: useUrlParamsWithStore(['sort', 'order'], {
    to: ENTITY_LIST_ROUTE,
    get: () => appStore.getSettings(VIEW, 'orderBy'),
    set: (sort = '_score', order = 'desc') => appStore.setSettings(VIEW, { orderBy: [sort, order] })
  })
})

// What the cards and the table show besides the schema's featured properties: the same list shown
// differently, so not in the URL and the page stays.
const properties = ref({
  label: computed(() => t('viewSettings.properties')),
  type: INPUT_CHECKBOX,
  open: true,
  options: propertiesOptions,
  modelValue: computed({
    get: () => appStore.getSettings(VIEW, 'properties'),
    set: properties => appStore.setSettings(VIEW, { properties })
  })
})

const perPage = ref({
  label: perPageLabel('entity.title'),
  type: INPUT_RADIO,
  open: true,
  modelValue: useUrlParamWithStore('perPage', {
    to: ENTITY_LIST_ROUTE,
    transform: (value) => {
      const stored = appStore.getSettings(VIEW, 'perPage')
      return parsePageSize(value, stored)
    },
    get: () => appStore.getSettings(VIEW, 'perPage'),
    set: perPage => appStore.setSettings(VIEW, { perPage })
  }),
  options: PAGE_SIZE_OPTIONS.map(value => ({ value }))
})

defineProps({
  hide: {
    type: Function,
    default: noop
  },
  visible: {
    type: Boolean
  },
  placement: {
    type: String
  }
})

// The store-to-URL watchers only sync on entity.list, so with an entity open the defaults are
// written through the bindings, whose setters push to entity.list from any route.
function reset() {
  appStore.resetSettings(VIEW)
  sortBy.value.modelValue = appStore.getSettings(VIEW, 'orderBy')
  perPage.value.modelValue = appStore.getSettings(VIEW, 'perPage')
  resetPage()
}
</script>

<template>
  <page-settings
    class="entity-list-settings"
    :title="t('entity.settings.title')"
    :hide="hide"
    :visible="visible"
    :placement="placement"
    route="entity.list"
    @reset="reset"
  >
    <page-settings-section
      v-model="layout.modelValue"
      v-model:open="layout.open"
      class="entity-list-settings__section entity-list-settings__section--layout"
      :type="layout.type"
      :options="layout.options"
      :label="layout.label"
    />
    <page-settings-section
      v-model="sortBy.modelValue"
      v-model:open="sortBy.open"
      class="entity-list-settings__section entity-list-settings__section--sort-by"
      :type="sortBy.type"
      :options="sortBy.options"
      :label="sortBy.label"
      @update:model-value="resetPage"
    />
    <page-settings-section
      v-model="properties.modelValue"
      v-model:open="properties.open"
      class="entity-list-settings__section entity-list-settings__section--properties"
      :type="properties.type"
      :options="properties.options"
      :label="properties.label"
    />
    <page-settings-section
      v-model="perPage.modelValue"
      v-model:open="perPage.open"
      class="entity-list-settings__section entity-list-settings__section--per-page"
      :type="perPage.type"
      :options="perPage.options"
      :label="perPage.label"
      @update:model-value="resetPage"
    />
  </page-settings>
</template>
