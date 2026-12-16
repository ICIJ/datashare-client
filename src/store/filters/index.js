export { default } from './documents'
export * from './documents'
// Plugins still name document filters without the prefix.
export {
  DocumentFilterContentType as FilterContentType,
  DocumentFilterContentTypeCategory as FilterContentTypeCategory,
  DocumentFilterDate as FilterDate,
  DocumentFilterDateRange as FilterDateRange,
  DocumentFilterDocument as FilterDocument,
  DocumentFilterEntity as FilterEntity,
  DocumentFilterExtractionLevel as FilterExtractionLevel,
  DocumentFilterLanguage as FilterLanguage,
  DocumentFilterPath as FilterPath,
  DocumentFilterProject as FilterProject,
  DocumentFilterRecommendedBy as FilterRecommendedBy,
  DocumentFilterStarred as FilterStarred,
  DocumentFilterTag as FilterTag,
  DocumentFilterText as FilterText,
  DocumentFilterType as FilterType
} from './documents'
export {
  PAIRED_DIMENSIONS,
  getCanonicalDimension,
  getPairedDimension,
  getPairedDimensions
} from './pairedDimensions'
