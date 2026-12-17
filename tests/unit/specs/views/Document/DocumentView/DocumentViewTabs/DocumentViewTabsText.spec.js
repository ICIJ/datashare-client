import { shallowMount } from '@vue/test-utils'

import esConnectionHelper from '~tests/unit/specs/utils/esConnectionHelper'
import CoreSetup from '~tests/unit/CoreSetup'
import { IndexedDocument, letData } from '~tests/unit/es_utils'
import DocumentTranslation from '@/components/Document/DocumentTranslation/DocumentTranslation'
import DocumentViewTabsText from '@/views/Document/DocumentView/DocumentViewTabs/DocumentViewTabsText'
import { useDocumentStore } from '@/store/modules'

describe('DocumentViewTabsText.vue', () => {
  const { index, es } = esConnectionHelper.build()
  const id = 'document'
  let core, documentStore

  beforeEach(() => {
    core = CoreSetup.init().useAll()
    documentStore = useDocumentStore()
  })

  afterEach(() => {
    documentStore.reset()
  })

  it('should share the local search term of the document with the View tab', async () => {
    await letData(es).have(new IndexedDocument(id, index)).commit()
    await documentStore.getDocument({ id, index })
    const wrapper = shallowMount(DocumentViewTabsText, { global: { plugins: core.plugins } })
    expect(wrapper.findComponent(DocumentTranslation).props('shareLocalSearch')).toBe(true)
    wrapper.unmount()
  })
})
