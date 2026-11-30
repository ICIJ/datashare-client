import ItemCard from '@/components/Card/ItemCard'
import ItemEntriesList from '@/components/Item/ItemEntriesList'

const FIGMA_URL = 'https://www.figma.com/design/zuUb7ndAVzky62jhRP1edJ/Datashare?node-id=4436-38731'

const ENTRIES = Array.from({ length: 5 }, (_, index) => ({ id: `item-${index + 1}`, title: `Item ${index + 1}` }))

export default {
  title: 'Components/Item/ItemEntriesList',
  component: ItemEntriesList,
  tags: ['autodocs'],
  args: {
    entries: ENTRIES,
    loading: false
  },
  parameters: {
    docs: {
      description: {
        component: `The results column shared by \`DocumentEntriesList\` and \`EntityEntriesList\`: a sticky
\`header\`, a scrolling list that shows \`placeholder\` while loading, \`entries\` when there are some,
\`empty\` otherwise, and the end column in the default slot. The caller renders the entries loop itself.
Design: [ItemEntriesList in Figma](${FIGMA_URL}).`
      }
    }
  },
  render: args => ({
    components: { ItemCard, ItemEntriesList },
    setup: () => ({ args }),
    template: `
      <item-entries-list v-bind="args">
        <template #header>
          <p class="py-3 mb-0 text-secondary">1 to 5 of 5 items</p>
        </template>
        <template #placeholder>
          <p class="p-3 text-secondary">Loading...</p>
        </template>
        <template #entries>
          <item-card v-for="entry in args.entries" :key="entry.id">
            <strong>{{ entry.title }}</strong>
          </item-card>
        </template>
        <template #empty>
          <p class="p-3 text-secondary text-center">No matches</p>
        </template>
        <div class="p-3 text-secondary">End column: the opened item</div>
      </item-entries-list>
    `
  })
}

export const Default = {}

export const Loading = {
  args: { loading: true }
}

export const Empty = {
  args: { entries: [] }
}
