/**
 * Fields the entity carries itself, as opposed to the model properties, which are namespaced
 * (`ftm_name`) and depend entirely on what a given project ingested.
 */
export const ENTITY_FIELD = Object.freeze({
  ENTITY_ID: 'entityId',
  CREATED_AT: 'createdAt',
  CREATORS: 'creators',
  NAME: 'name',
  ENTITY_TYPE: 'entityType',
  SOURCE_DOCUMENT: 'sourceDocument',
  MODEL: 'model',
  PROJECT: 'project'
})
