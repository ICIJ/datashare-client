import { h } from 'vue'
import { useModal } from 'bootstrap-vue-next'

import DocumentModal from '@/components/Document/DocumentModal'

export function useDocumentModal() {
  const { create, hide } = useModal()

  function show(index, id, routing, q = null) {
    // Not `id`: the modal store keys its entries by it, and a document opened twice would land on
    // the closed entry of its first opening and show nothing.
    const props = { index, documentId: id, routing, q }

    return new Promise((resolve) => {
      const component = h(DocumentModal, {
        onOk: resolve,
        onClose: resolve,
        onCancel: resolve
      })

      return create({ component, ...props }).show()
    })
  }

  return { show, hide }
}
