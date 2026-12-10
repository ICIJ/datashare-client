import ItemCardPlaceholder from '@/components/Card/ItemCardPlaceholder'
import DocumentCardPlaceholder from '@/components/Document/DocumentCard/DocumentCardPlaceholder'
import EntityCardPlaceholder from '@/components/Entity/EntityCard/EntityCardPlaceholder'

export default {
  title: 'Components/Card/ItemCardPlaceholder',
  component: ItemCardPlaceholder,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component: `The loading skeleton shared by \`DocumentCardPlaceholder\` and \`EntityCardPlaceholder\`.
\`properties\` sets the number of rows (and whether a thumbnail shows), \`repeat\` renders several cards.
Override the \`row\` and \`footer\` slots to customize the body.`
      }
    }
  }
}

export const Default = {}

export const HiddenColumns = {
  args: {
    hideThumbnail: true,
    hideActions: true
  }
}

export const VerticalActions = {
  args: {
    verticalActions: true
  }
}

export const AsDocumentCardPlaceholder = {
  parameters: { docs: { description: { story: '`DocumentCardPlaceholder`, built on `ItemCardPlaceholder`.' } } },
  args: { repeat: 3 },
  render: args => ({
    components: { DocumentCardPlaceholder },
    setup: () => ({ args }),
    template: `<document-card-placeholder v-bind="args" />`
  })
}

export const AsEntityCardPlaceholder = {
  parameters: { docs: { description: { story: '`EntityCardPlaceholder`, built on `ItemCardPlaceholder`.' } } },
  args: {
    properties: ['name', 'entityType', 'sourceDocument', 'model', 'project'],
    repeat: 3
  },
  render: args => ({
    components: { EntityCardPlaceholder },
    setup: () => ({ args }),
    template: `<entity-card-placeholder v-bind="args" />`
  })
}
