import { markRaw } from 'vue'

import IPhSquaresFour from '~icons/ph/squares-four'
import IPhUsersThree from '~icons/ph/users-three'

import { ENTITY_FIELD } from '@/enums/entityFields'
import { FILTER_SECTION } from '@/enums/filterSections'
import { ENTITY_FILTER_TYPE } from '@/enums/filterTypes'

export { default as EntityFilterProject } from './EntityFilterProject'
export { default as EntityFilterText } from './EntityFilterText'

export default [
  {
    type: ENTITY_FILTER_TYPE.PROJECT,
    options: {
      name: ENTITY_FIELD.PROJECT,
      key: '_index',
      order: 0,
      section: FILTER_SECTION.ENTITY_INFO,
      icon: markRaw(IPhSquaresFour)
    }
  },
  {
    type: ENTITY_FILTER_TYPE.TEXT,
    options: {
      name: ENTITY_FIELD.ENTITY_TYPE,
      key: ENTITY_FIELD.ENTITY_TYPE,
      order: 10,
      section: FILTER_SECTION.ENTITY_INFO,
      icon: markRaw(IPhUsersThree)
    }
  }
]
