import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import ItemSearchNav from '@/components/Item/ItemSearchNav/ItemSearchNav'
import ItemSearchNavItem from '@/components/Item/ItemSearchNav/ItemSearchNavItem'

describe('ItemSearchNav.vue', () => {
  const labels = (props) => {
    const { plugins } = CoreSetup.init().useAll().useRouterWithoutGuards()
    const wrapper = mount(ItemSearchNav, { global: { plugins }, props })
    return wrapper.findAllComponents(ItemSearchNavItem).map(item => item.props('label'))
  }

  it('labels the buttons with the given labels', () => {
    expect(labels({ previousLabel: 'Previous entity', nextLabel: 'Next entity' })).toEqual(['Previous entity', 'Next entity'])
  })

  it('labels the buttons with the document labels by default', () => {
    expect(labels({})).toEqual(['Previous document', 'Next document'])
  })
})
