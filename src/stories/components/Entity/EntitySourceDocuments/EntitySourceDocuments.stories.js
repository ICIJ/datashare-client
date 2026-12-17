import { onUnmounted } from 'vue'
import { vueRouter } from 'storybook-vue3-router'

import { elasticsearch } from '@/api/elasticsearch'
import EntitySourceDocuments from '@/components/Entity/EntitySourceDocuments/EntitySourceDocuments'

const routes = [
  { path: '/', name: 'document' },
  { path: '/ds', name: 'document-standalone' },
  { path: '/project/:name', name: 'project.view' }
]

const hits = [
  {
    _id: 'doc-1',
    _index: 'banana-papers',
    _routing: 'doc-1',
    _source: {
      title: 'Heads_of_Mission_Master_Most.xlsx',
      path: '/vault/missions/Heads_of_Mission_Master_Most.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      metadata: { tika_metadata_dcterms_created: '2019-03-12T09:30:00Z' }
    }
  },
  {
    _id: 'doc-2',
    _index: 'banana-papers',
    _routing: 'doc-1',
    _source: {
      path: '/vault/missions/Heads_of_Mission_Master_Most.xlsx',
      extractionLevel: 1,
      contentType: 'application/pdf',
      metadata: { tika_metadata_resourcename: 'appointment-letter.pdf' }
    }
  }
]

const entity = { entityId: 'NK-7f3a2c91', model: 'ftm', entityType: 'Person', documentIds: ['doc-1', 'doc-2'], properties: {} }

// Answers the one `ids` request with the hits above, or never, or with an error, for the time
// the story is shown.
const withDocuments = getDocumentsByIds => args => ({
  components: { EntitySourceDocuments },
  setup() {
    const original = elasticsearch.getDocumentsByIds
    elasticsearch.getDocumentsByIds = getDocumentsByIds
    onUnmounted(() => (elasticsearch.getDocumentsByIds = original))
    return { args }
  },
  template: '<entity-source-documents v-bind="args" />'
})

export default {
  title: 'Components/Entity/EntitySourceDocuments/EntitySourceDocuments',
  decorators: [vueRouter(routes)],
  component: EntitySourceDocuments,
  tags: ['autodocs'],
  args: { entity, project: 'banana-papers' },
  render: withDocuments(() => Promise.resolve({ hits: { hits } }))
}

// A root document and one of its attachments, which opens with the routing of its root.
export const Default = {}

export const Loading = {
  render: withDocuments(() => new Promise(() => {}))
}

export const NoDocument = {
  args: { entity: { ...entity, documentIds: [] } }
}

export const LoadError = {
  render: withDocuments(() => Promise.reject(new Error('Request failed with status 500')))
}
