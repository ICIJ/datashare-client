export const ENTITY_LIST_VIEW = 'entityList'
export const ENTITY_LIST_ROUTE = Object.freeze({ name: 'entity.list' })

/**
 * The query keys of the open entity: its tab and the document to open on it. Every other key of
 * the route (the search, the page, the filters, a plugin's included) belongs to the list.
 */
export const ENTITY_VIEW_QUERY_KEYS = Object.freeze(['tab', 'document'])
