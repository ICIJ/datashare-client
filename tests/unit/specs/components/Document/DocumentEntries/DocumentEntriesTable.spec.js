import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import Document from '@/api/resources/Document'
import DocumentEntriesTable from '@/components/Document/DocumentEntries/DocumentEntriesTable'
import RouterLinkDocument from '@/components/RouterLink/RouterLinkDocument'

function createDocument(id) {
  return new Document({ _id: id, _index: 'banana-papers', _routing: 'root', _source: {} })
}

describe('DocumentEntriesTable.vue', () => {
  const { plugins } = CoreSetup.init().useAll().useRouterWithoutGuards()
  const entries = [createDocument('doc-1'), createDocument('doc-2')]
  const stubs = { DocumentActionsGroup: true }

  const titles = (props = {}) => {
    const wrapper = mount(DocumentEntriesTable, { global: { plugins, stubs }, props: { entries, properties: ['title'], ...props } })
    return wrapper.findAllComponents(RouterLinkDocument)
  }

  it('links each title to its document on the search page by default', () => {
    const links = titles()
    expect(links.map(link => link.props('modal'))).toEqual([false, false])
    expect(links[0].props()).toMatchObject({ name: 'document', index: 'banana-papers', id: 'doc-1', routing: 'root' })
  })

  it('opens the documents of its rows in the document modal', () => {
    expect(titles({ modal: true }).map(link => link.props('modal'))).toEqual([true, true])
  })
})
