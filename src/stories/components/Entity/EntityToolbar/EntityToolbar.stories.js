import EntityToolbar from '@/components/Entity/EntityToolbar/EntityToolbar'

const FIGMA_URL = 'https://www.figma.com/design/zuUb7ndAVzky62jhRP1edJ/Datashare?node-id=12049-82190'

export default {
  title: 'Components/Entity/EntityToolbar',
  component: EntityToolbar,
  tags: ['autodocs'],
  args: {
    query: '',
    projects: [],
    toggleSidebar: true,
    toggleSettings: false
  },
  parameters: {
    docs: {
      description: {
        component: `The entities page toolbar, laid out like the document search one. The input emits
\`submit\` with the typed query; filters, search breadcrumb and projects are shown disabled.
Design: [I see entities in Figma](${FIGMA_URL}).`
      }
    }
  }
}

export const Default = {}

export const WithQuery = {
  args: {
    query: 'Jane',
    projects: ['banana-papers', 'flowera']
  }
}
