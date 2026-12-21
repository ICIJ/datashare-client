import { markRaw } from 'vue'

import IPhGlobeHemisphereWest from '~icons/ph/globe-hemisphere-west'
import IPhPaperclip from '~icons/ph/paperclip'
import IPhSquaresFour from '~icons/ph/squares-four'
import IPhUsersThree from '~icons/ph/users-three'

import { ENTITY_FIELD } from '@/enums/entityFields'
import { FILTER_SECTION } from '@/enums/filterSections'
import { ENTITY_FILTER_TYPE } from '@/enums/filterTypes'

export { default as EntityFilterExtractionLevel } from './EntityFilterExtractionLevel'
export { default as EntityFilterLanguage } from './EntityFilterLanguage'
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
  },
  {
    type: ENTITY_FILTER_TYPE.LANGUAGE,
    options: {
      name: 'language',
      key: 'sourceDocuments.language',
      order: 130,
      section: FILTER_SECTION.SOURCE_DOCUMENT,
      icon: markRaw(IPhGlobeHemisphereWest)
    }
  },
  {
    type: ENTITY_FILTER_TYPE.EXTRACTION_LEVEL,
    options: {
      name: 'extractionLevel',
      key: 'sourceDocuments.extractionLevel',
      order: 150,
      section: FILTER_SECTION.SOURCE_DOCUMENT,
      icon: markRaw(IPhPaperclip),
      hideSearch: true
    }
  }
]
