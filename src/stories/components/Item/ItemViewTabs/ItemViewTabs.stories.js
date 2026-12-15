import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { vueRouter } from 'storybook-vue3-router'

import IPhInfo from '~icons/ph/info'
import IPhListBullets from '~icons/ph/list-bullets'

import ItemViewTabs from '@/components/Item/ItemViewTabs/ItemViewTabs'

const tabs = [
  { tab: 'properties', title: 'Properties and relations', icon: IPhListBullets },
  { tab: 'metadata', title: 'Creation details', icon: IPhInfo }
]

export default {
  title: 'Components/Item/ItemViewTabs/ItemViewTabs',
  decorators: [vueRouter([{ path: '/', name: 'home' }])],
  component: ItemViewTabs,
  tags: ['autodocs'],
  args: {
    tabs,
    tab: 'properties',
    tabRoute: ({ tab }) => ({ query: { tab } })
  }
}

// Each tab is a link: the active tab lives in the URL, and the parent reads `?tab=` back into
// `tab`, as EntityView does.
export const WithRoutes = {
  render: args => ({
    components: { ItemViewTabs },
    setup() {
      const route = useRoute()
      const tab = computed(() => route.query.tab ?? 'properties')
      return { args, tab }
    },
    template: '<item-view-tabs v-bind="args" :tab="tab" />'
  })
}

// No route: a click only changes the active tab, as in a modal.
export const WithoutRoute = {
  args: { tabRoute: null }
}

// A tab can announce how many items it holds.
export const WithCount = {
  args: { tabs: [{ ...tabs[0], count: 12 }, tabs[1]] }
}
