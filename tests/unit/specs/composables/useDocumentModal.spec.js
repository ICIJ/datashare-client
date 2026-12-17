import { mount } from '@vue/test-utils'

import { useDocumentModal } from '@/composables/useDocumentModal'

const createMock = vi.fn(() => ({ show: vi.fn() }))

vi.mock('bootstrap-vue-next', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useModal: () => ({ create: createMock, hide: vi.fn() }) }
})

describe('useDocumentModal', () => {
  beforeEach(() => vi.clearAllMocks())

  function mountComposable() {
    let composable
    mount({ setup: () => (composable = useDocumentModal()) && {}, template: '<div />' })
    return composable
  }

  it('passes the document to the modal', () => {
    mountComposable().show('banana-papers', 'doc-1', 'root', 'jane')
    expect(createMock.mock.calls[0][0]).toMatchObject({ index: 'banana-papers', documentId: 'doc-1', routing: 'root', q: 'jane' })
  })

  // The modal store keys its entries by `id`: a document id there makes the second opening of a
  // document land on the entry of the first one, closed, and show nothing.
  it('leaves the id of the modal to the modal store', () => {
    const { show } = mountComposable()
    show('banana-papers', 'doc-1', 'root')
    show('banana-papers', 'doc-1', 'root')
    expect(createMock).toHaveBeenCalledTimes(2)
    createMock.mock.calls.forEach(([options]) => expect(options).not.toHaveProperty('id'))
  })
})
