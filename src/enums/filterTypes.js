// Each value is the name a filter class is exported under: the search and entity stores resolve
// a filter type through that export.
export const DOCUMENT_FILTER_TYPE = Object.freeze({
  CONTENT_TYPE: 'DocumentFilterContentType',
  CONTENT_TYPE_CATEGORY: 'DocumentFilterContentTypeCategory',
  DATE: 'DocumentFilterDate',
  DATE_RANGE: 'DocumentFilterDateRange',
  DOCUMENT: 'DocumentFilterDocument',
  ENTITY: 'DocumentFilterEntity',
  EXTRACTION_LEVEL: 'DocumentFilterExtractionLevel',
  LANGUAGE: 'DocumentFilterLanguage',
  PATH: 'DocumentFilterPath',
  PROJECT: 'DocumentFilterProject',
  RECOMMENDED_BY: 'DocumentFilterRecommendedBy',
  STARRED: 'DocumentFilterStarred',
  TAG: 'DocumentFilterTag',
  TEXT: 'DocumentFilterText',
  TYPE: 'DocumentFilterType'
})

export const ENTITY_FILTER_TYPE = Object.freeze({
  CONTENT_TYPE: 'EntityFilterContentType',
  CREATORS: 'EntityFilterCreators',
  DATE: 'EntityFilterDate',
  DATE_RANGE: 'EntityFilterDateRange',
  EXTRACTION_LEVEL: 'EntityFilterExtractionLevel',
  LANGUAGE: 'EntityFilterLanguage',
  PATH: 'EntityFilterPath',
  PROJECT: 'EntityFilterProject',
  TEXT: 'EntityFilterText'
})
