import { DOCUMENT_FILTER_TYPE } from '@/enums/filterTypes'
import { MODE_NAME } from '@/mode/index'
import { namedEntityCategoryTranslation } from './DocumentFilterEntity'
import { CONTENT_TYPE_CATEGORY_FILTER_NAME } from './DocumentFilterContentTypeCategory'

export { default as DocumentFilterContentType } from './DocumentFilterContentType'
export {
  default as DocumentFilterContentTypeCategory,
  CONTENT_TYPE_CATEGORY_FILTER_NAME
} from './DocumentFilterContentTypeCategory'
export { default as DocumentFilterDate } from './DocumentFilterDate'
export { default as DocumentFilterDateRange } from './DocumentFilterDateRange'
export { default as DocumentFilterDocument } from './DocumentFilterDocument'
export { default as DocumentFilterEntity } from './DocumentFilterEntity'
export { default as DocumentFilterExtractionLevel } from './DocumentFilterExtractionLevel'
export { default as DocumentFilterLanguage } from './DocumentFilterLanguage'
export { default as DocumentFilterPath } from './DocumentFilterPath'
export { default as DocumentFilterProject } from './DocumentFilterProject'
export { default as DocumentFilterRecommendedBy } from './DocumentFilterRecommendedBy'
export { default as DocumentFilterStarred } from './DocumentFilterStarred'
export { default as DocumentFilterTag } from './DocumentFilterTag'
export { default as DocumentFilterText } from './DocumentFilterText'
export { default as DocumentFilterType } from './DocumentFilterType'

export default [
  {
    type: DOCUMENT_FILTER_TYPE.PROJECT,
    options: {
      name: 'project',
      key: '_index',
      order: 0,
      section: 'documentsInfo',
      preference: 'filter-project',
      hideAll: true,
      hideSearch: true,
      hideSort: true,
      hideContextualize: false,
      hideExclude: true,
      hideExpand: true,
      fromElasticSearch: true
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.STARRED,
    options: {
      name: 'starred',
      key: '_id',
      order: 10,
      section: 'userData',
      preference: 'filter-starred',
      hideSearch: true,
      hideSort: true,
      hideContextualize: true,
      hideExclude: true,
      hideExpand: true,
      fromElasticSearch: false
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.TAG,
    options: {
      name: 'tags',
      key: 'tags',
      order: 20,
      section: 'userData',
      preference: 'filter-tags'
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.RECOMMENDED_BY,
    options: {
      name: 'recommendedBy',
      key: '_id',
      modes: [MODE_NAME.SERVER],
      order: 30,
      section: 'userData',
      hideSearch: true,
      hideSort: true,
      hideContextualize: true,
      hideExclude: true,
      hideExpand: true,
      fromElasticSearch: true
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.PATH,
    options: {
      name: 'path',
      key: 'byDirname',
      order: 35,
      section: 'documentsInfo',
      hideAll: true,
      hideSearch: true,
      fromElasticSearch: false,
      preference: 'filter-path'
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.CONTENT_TYPE,
    options: {
      name: 'contentType',
      key: 'contentType',
      order: 40,
      section: 'documentsInfo',
      preference: 'filter-content-type',
      pagelessBucketSize: 1000
    }
  },
  {
    // Hidden companion filter for DocumentFilterContentType: tracks the high-level
    // category selection (AUDIO, VIDEO, ...) so it round-trips through the URL
    // and breadcrumb without appearing in the filters panel.
    type: DOCUMENT_FILTER_TYPE.CONTENT_TYPE_CATEGORY,
    options: {
      name: CONTENT_TYPE_CATEGORY_FILTER_NAME,
      key: CONTENT_TYPE_CATEGORY_FILTER_NAME,
      order: 45,
      section: 'documentsInfo',
      hidden: true
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.DATE_RANGE,
    options: {
      name: 'creationDate',
      key: 'metadata.tika_metadata_dcterms_created',
      order: 50,
      hideAll: true,
      hideSearch: true,
      hideSort: true,
      hideContextualize: true,
      hideExclude: false,
      hideExpand: true,
      section: 'documentsInfo'
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.LANGUAGE,
    options: {
      name: 'language',
      key: 'language',
      order: 60,
      section: 'documentsInfo',
      preference: 'filter-language',
      pagelessBucketSize: 1000
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.ENTITY,
    options: {
      name: 'namedEntityPerson',
      key: 'byMentions',
      category: namedEntityCategoryTranslation.namedEntityPerson,
      order: 70,
      section: 'entities',
      preference: 'filter-named-entity-person'
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.ENTITY,
    options: {
      name: 'namedEntityOrganization',
      key: 'byMentions',
      category: namedEntityCategoryTranslation.namedEntityOrganization,
      order: 80,
      section: 'entities',
      preference: 'filter-named-entity-organization'
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.ENTITY,
    options: {
      name: 'namedEntityLocation',
      key: 'byMentions',
      category: namedEntityCategoryTranslation.namedEntityLocation,
      order: 90,
      section: 'entities',
      preference: 'filter-named-entity-location'
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.ENTITY,
    options: {
      name: 'namedEntityEmail',
      key: 'byMentions',
      category: namedEntityCategoryTranslation.namedEntityEmail,
      order: 100,
      section: 'entities',
      preference: 'filter-named-entity-email'
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.EXTRACTION_LEVEL,
    options: {
      name: 'extractionLevel',
      key: 'extractionLevel',
      hideSearch: true,
      order: 110,
      section: 'documentsInfo',
      preference: 'filter-extraction-level',
      pagelessBucketSize: 10
    }
  },
  {
    type: DOCUMENT_FILTER_TYPE.DATE,
    options: {
      name: 'indexingDate',
      key: 'extractionDate',
      hideSearch: true,
      order: 120,
      section: 'documentsInfo'
    }
  }
]
