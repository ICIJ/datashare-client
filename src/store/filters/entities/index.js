import { markRaw } from 'vue'

import IPhCalendar from '~icons/ph/calendar'
import IPhCalendarBlank from '~icons/ph/calendar-blank'
import IPhCalendarPlus from '~icons/ph/calendar-plus'
import IPhFiles from '~icons/ph/files'
import IPhGlobeHemisphereWest from '~icons/ph/globe-hemisphere-west'
import IPhPaperclip from '~icons/ph/paperclip'
import IPhSquaresFour from '~icons/ph/squares-four'
import IPhTreeStructure from '~icons/ph/tree-structure'
import IPhUserCircle from '~icons/ph/user-circle'
import IPhUsersThree from '~icons/ph/users-three'

import { ENTITY_FIELD } from '@/enums/entityFields'
import { FILTER_SECTION } from '@/enums/filterSections'
import { ENTITY_FILTER_TYPE } from '@/enums/filterTypes'

export { default as EntityFilterContentType } from './EntityFilterContentType'
export { default as EntityFilterCreators } from './EntityFilterCreators'
export { default as EntityFilterDate } from './EntityFilterDate'
export { default as EntityFilterDateRange } from './EntityFilterDateRange'
export { default as EntityFilterExtractionLevel } from './EntityFilterExtractionLevel'
export { default as EntityFilterLanguage } from './EntityFilterLanguage'
export { default as EntityFilterPath } from './EntityFilterPath'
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
    type: ENTITY_FILTER_TYPE.DATE,
    options: {
      name: ENTITY_FIELD.CREATED_AT,
      key: ENTITY_FIELD.CREATED_AT,
      order: 20,
      section: FILTER_SECTION.ENTITY_INFO,
      icon: markRaw(IPhCalendarBlank),
      hideSearch: true
    }
  },
  {
    type: ENTITY_FILTER_TYPE.CREATORS,
    options: {
      name: ENTITY_FIELD.CREATORS,
      key: ENTITY_FIELD.CREATORS,
      order: 30,
      section: FILTER_SECTION.ENTITY_INFO,
      icon: markRaw(IPhUserCircle)
    }
  },
  {
    type: ENTITY_FILTER_TYPE.PATH,
    options: {
      name: 'path',
      key: 'sourceDocuments.dirname',
      order: 100,
      section: FILTER_SECTION.SOURCE_DOCUMENT,
      icon: markRaw(IPhTreeStructure)
    }
  },
  {
    type: ENTITY_FILTER_TYPE.CONTENT_TYPE,
    options: {
      name: 'contentType',
      key: 'sourceDocuments.contentType',
      order: 110,
      section: FILTER_SECTION.SOURCE_DOCUMENT,
      icon: markRaw(IPhFiles)
    }
  },
  {
    type: ENTITY_FILTER_TYPE.DATE_RANGE,
    options: {
      name: 'creationDate',
      key: 'sourceDocuments.metadata.tika_metadata_dcterms_created',
      order: 120,
      section: FILTER_SECTION.SOURCE_DOCUMENT,
      icon: markRaw(IPhCalendar)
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
    type: ENTITY_FILTER_TYPE.DATE,
    options: {
      name: 'indexingDate',
      key: 'sourceDocuments.extractionDate',
      order: 140,
      section: FILTER_SECTION.SOURCE_DOCUMENT,
      icon: markRaw(IPhCalendarPlus),
      hideSearch: true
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
