import { vueRouter } from 'storybook-vue3-router'

import IPhDownloadSimple from '~icons/ph/download-simple'
import IPhFilePdf from '~icons/ph/file-pdf'
import IPhShareNetwork from '~icons/ph/share-network'
import IPhStar from '~icons/ph/star'

import ItemCard from '@/components/Card/ItemCard'
import DocumentCard from '@/components/Document/DocumentCard/DocumentCard'
import EntityCard from '@/components/Entity/EntityCard/EntityCard'
import DocumentCardStories from '../Document/DocumentCard/DocumentCard.stories'
import EntityCardStories from '../Entity/EntityCard/EntityCard.stories'

const FIGMA_URL = 'https://www.figma.com/design/zuUb7ndAVzky62jhRP1edJ/Datashare?node-id=2187-80374'

const routes = [
  { path: '/', name: 'document' },
  { path: '/ds', name: 'document-standalone' },
  { path: '/project/:name', name: 'project.view' }
]

export default {
  title: 'Components/Card/ItemCard',
  decorators: [vueRouter(routes)],
  component: ItemCard,
  tags: ['autodocs'],
  args: {
    active: false,
    selectMode: false,
    selected: false
  },
  parameters: {
    docs: {
      description: {
        component: `The shell shared by \`DocumentCard\` and \`EntityCard\`: layout, hover and the
\`active\` / \`selectMode\` / \`selected\` states. Fill the \`start\`, default and \`actions\` slots
(each receives \`{ hover }\`); \`before\` / \`after\` render as bare children of the root, for hooks.
Design: [ItemCard in Figma](${FIGMA_URL}).`
      }
    }
  }
}

export const Default = {
  args: {
    start: 'Start',
    default: 'Item title',
    actions: 'Actions'
  },
  parameters: {
    slots: {
      start: 'Left column: checkbox, thumbnail',
      default: 'Body: title and properties',
      actions: 'Right column: item actions'
    }
  }
}

const VARIANTS = [
  { label: 'Default', props: {} },
  { label: 'Hover', props: {}, class: 'hover' },
  { label: 'Active', props: { active: true } },
  { label: 'Select mode', props: { selectMode: true } },
  { label: 'Selected', props: { selectMode: true, selected: true } },
  { label: 'Active and selected', props: { active: true, selectMode: true, selected: true } }
]

export const Variants = {
  parameters: {
    controls: { disable: true },
    pseudo: { hover: ['.hover'] },
    docs: {
      description: {
        story: `The states coded today, to compare with the [Figma variants](${FIGMA_URL}).
Not implemented yet: Size=Small, Recommended, Hidden, Preview=False.`
      }
    }
  },
  render: () => ({
    components: { ItemCard, IPhDownloadSimple, IPhFilePdf, IPhShareNetwork, IPhStar },
    setup: () => ({ variants: VARIANTS }),
    template: `
      <table class="table align-middle">
        <tbody>
          <tr v-for="variant in variants" :key="variant.label">
            <th class="text-nowrap">{{ variant.label }}</th>
            <td>
              <item-card v-bind="variant.props" :class="variant.class">
                <template #start><i-ph-file-pdf class="fs-3" /></template>
                <strong class="d-block">Item title</strong>
                <span class="text-secondary">One property row</span>
                <template #actions><i-ph-star /></template>
              </item-card>
            </td>
          </tr>
        </tbody>
      </table>
    `
  })
}

export const Empty = {
  parameters: { docs: { description: { story: 'Default slot only: no start or actions column.' } } },
  render: args => ({
    components: { ItemCard, IPhDownloadSimple, IPhFilePdf, IPhShareNetwork, IPhStar },
    setup: () => ({ args }),
    template: `<item-card v-bind="args"><strong>Item title</strong></item-card>`
  })
}

export const WithStart = {
  parameters: { docs: { description: { story: 'The `start` slot: a left column for a checkbox or a thumbnail.' } } },
  render: args => ({
    components: { ItemCard, IPhDownloadSimple, IPhFilePdf, IPhShareNetwork, IPhStar },
    setup: () => ({ args }),
    template: `
      <item-card v-bind="args">
        <template #start="{ hover }">
          <i-ph-file-pdf class="fs-3" :class="{ 'text-primary': hover }" />
        </template>
        <strong>Item title</strong>
      </item-card>
    `
  })
}

export const WithActions = {
  parameters: { docs: { description: { story: 'The `actions` slot: a right column for item actions.' } } },
  render: args => ({
    components: { ItemCard, IPhDownloadSimple, IPhFilePdf, IPhShareNetwork, IPhStar },
    setup: () => ({ args }),
    template: `
      <item-card v-bind="args">
        <strong>Item title</strong>
        <template #actions>
          <div class="d-flex flex-column gap-2"><i-ph-star /><i-ph-download-simple /><i-ph-share-network /></div>
        </template>
      </item-card>
    `
  })
}

export const AsDocumentCard = {
  parameters: { docs: { description: { story: '`DocumentCard`, built on `ItemCard`.' } } },
  render: args => ({
    components: { DocumentCard },
    setup: () => ({ args: { ...DocumentCardStories.args, ...args } }),
    template: `<document-card v-bind="args" />`
  })
}

export const AsEntityCard = {
  parameters: { docs: { description: { story: '`EntityCard`, built on `ItemCard`.' } } },
  render: args => ({
    components: { EntityCard },
    setup: () => ({ args: { ...EntityCardStories.args, ...args } }),
    template: `<entity-card v-bind="args" />`
  })
}
