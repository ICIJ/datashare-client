import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import startCase from 'lodash/startCase'
import uniq from 'lodash/uniq'
import upperFirst from 'lodash/upperFirst'

import IPhIdentificationCard from '~icons/ph/identification-card'
import IPhStack from '~icons/ph/stack'
import IPhFile from '~icons/ph/file'
import IPhDatabase from '~icons/ph/database'
import IPhCirclesThreePlus from '~icons/ph/circles-three-plus'
import IPhTag from '~icons/ph/tag'
import IPhCalendarBlank from '~icons/ph/calendar-blank'

import { useViewProperties } from '@/composables/useViewProperties'
import { ENTITY_FIELD } from '@/enums/entityFields'
import { ENTITY_MODELS, ENTITY_OTHER_FAMILY } from '@/enums/entityModels'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'
import { SORT_TYPE_KEY, useViewSettings } from '@/composables/useViewSettings'

// The backend namespaces a property with an underscore rather than a colon, because a colon is
// the field/value delimiter of elasticsearch's query_string and "properties.ftm:name:Jane" is a
// parse error. See StructuredEntity.NAMESPACE_SEPARATOR.
const NAMESPACE_SEPARATOR = '_'

/**
 * How many values a card row shows before it stops and counts the rest. A property can hold any
 * number of values and an entity can be cited by hundreds of documents; without a cap one verbose
 * row pushes every other row off the card.
 */
export const MAX_VALUES = 3

/**
 * The fallback label, used when the ontology has nothing to say about a key: an older backend with
 * no /api/models route, a failed fetch, or a type the fetched model does not carry. It mangles
 * acronyms (`ftm_vatCode` reads "Vat code"), which is why it is the fallback and not the rule.
 */
export function humanizePropertyKey(key) {
  const [, ...rest] = (key ?? '').split(NAMESPACE_SEPARATOR)
  const bare = rest.length ? rest.join(NAMESPACE_SEPARATOR) : (key ?? '')
  const words = startCase(bare).toLowerCase()
  return upperFirst(words)
}

/**
 * Every value held under `key`, always as an array.
 *
 * Model properties live under `properties`, the entity's own fields at the root, and the index
 * stores every property value as an array even when there is one. Callers get one shape for all
 * three, so no component has to know which kind of key it was handed.
 */
export function entityPropertyValues(entity, key) {
  // Own keys only, and never the containers themselves. A bare `?? entity?.[key]` would hand back
  // the properties bag for `properties`, the whole analyzed blob for `propertiesAll`, and
  // Object.prototype members for `constructor` or `toString`, each of which renders as garbage in
  // a card row. The settings list is hard-coded today but the spec plans to drive it from an
  // index aggregation, so the key reaching here will eventually come from data.
  const values = own(entity?.properties, key) ? entity.properties[key] : rootValues(entity, key)
  return [].concat(values).filter(value => typeof value === 'string' && value !== '')
}

// Fields the entity carries at its root that a card may legitimately render. `properties` and
// `propertiesAll` are containers, not values, so they are not here.
const ROOT_KEYS = Object.freeze([...Object.values(ENTITY_FIELD), 'documentIds', 'modelVersions'])

function own(object, key) {
  return object !== null && typeof object === 'object' && Object.hasOwn(object, key)
}

function rootValues(entity, key) {
  return ROOT_KEYS.includes(key) && own(entity, key) ? entity[key] : []
}

/** The index key a bare ontology property name is stored under: `birthDate` -> `ftm_birthDate`. */
function namespaced(entity, property) {
  return [entity?.model, property].join(NAMESPACE_SEPARATOR)
}

/**
 * The bare property a type captions this entity on: the first of its ordered caption candidates
 * that actually holds a value. `null` when none does.
 */
function captionProperty(entity, type) {
  const candidates = type?.caption?.length ? type.caption : ['name']
  return candidates.find(property => entityPropertyValues(entity, namespaced(entity, property)).length) ?? null
}

/**
 * How an entity is named on screen: the value of its caption property, else the entity id.
 *
 * The type defaults to the ontology's own, so no component has to reach into the store to caption
 * an entity. It is resolved per call rather than captured, which keeps a caller inside a computed
 * reactive to the ontology arriving late.
 */
export function entityCaption(entity, type = undefined) {
  const resolved = type === undefined ? useStructuredEntityModelStore().type(entity?.entityType) : type
  const property = captionProperty(entity, resolved)
  const [value] = property ? entityPropertyValues(entity, namespaced(entity, property)) : []
  return value ?? entity?.entityId ?? ''
}

/**
 * The label for a namespaced property key, from the ontology when it knows the type and the
 * property, and humanized from the key when it does not.
 */
export function propertyLabel(entityType, key) {
  const type = useStructuredEntityModelStore().type(entityType)
  const [, ...rest] = (key ?? '').split(NAMESPACE_SEPARATOR)
  const bare = rest.join(NAMESPACE_SEPARATOR)
  return type?.properties?.[bare]?.label ?? humanizePropertyKey(key)
}

/**
 * The display family of a schema: its icon, color and design token. A standard missing from
 * ENTITY_MODELS gets the generic family; a schema of a known standard that matches none of its
 * families, or the ontology failing to load, gets that standard's own fallback.
 */
export function entityTypeFamily(model, entityType) {
  const families = ENTITY_MODELS[model]?.families
  if (!families) {
    return ENTITY_OTHER_FAMILY
  }
  const schema = standardSchema(model, entityType)
  return families.find(family => matchesSchema(family.match, schema))
}

function matchesSchema(match, schema) {
  if (!match) {
    return true
  }
  if (match.edge) {
    return !!schema?.edge
  }
  return !!schema?.ancestors?.includes(match.ancestor)
}

// The ontology store only fetches FtM, so another standard always lands on its own
// fallback family. A second standard needs its own ontology fetch keyed by model.
function standardSchema(model, entityType) {
  if (model !== 'ftm') {
    return null
  }
  return useStructuredEntityModelStore().type(entityType) ?? null
}

/** The display name of a data standard, e.g. "FollowTheMoney" for `ftm`, else its raw name. */
export function entityModelLabel(model) {
  return ENTITY_MODELS[model]?.label ?? model ?? ''
}

/** The schema's label from the ontology, else its raw name. */
export function entityTypeLabel(entityType) {
  return useStructuredEntityModelStore().type(entityType)?.label ?? entityType ?? ''
}

/**
 * The ordered model property keys a card lists for this entity: its schema's featured properties.
 * The caption, the schema, the source document, the model and the project have their own places
 * on the card, so none of them is a row.
 *
 * Two exclusions. A property holding no value would render a dash row while the "+ N properties"
 * line counts the ones that do. A stub property is inferred from a relation rather than written,
 * so it is never a row even if a dataset fills it. The one property the caption actually used would print the
 * same text twice, since `featured` opens with a caption candidate for most schemata.
 */
export function featuredProperties(entity) {
  const type = useStructuredEntityModelStore().type(entity?.entityType)
  // Only the property the caption actually used, not every candidate. On the live Address,
  // `full` and `city` are both candidates, so excluding all of them hid the city even when it
  // held the only value the entity had.
  const captioned = captionProperty(entity, type)
  // A featured link (Ownership `owner`) holds an id: it is a link row, not a featured one.
  return (type?.featured ?? [])
    .filter(property => property !== captioned)
    .filter(property => !type?.properties?.[property]?.stub)
    .filter(property => !isLinkProperty(type, property))
    .map(property => namespaced(entity, property))
    .filter(key => entityPropertyValues(entity, key).length)
}

/**
 * Every namespaced key of the entity holding a value, in the order the panel lists them: the
 * property the caption used, then the schema's featured ones in the card's order, then the rest of
 * its properties in ontology order, then the keys the ontology does not know. Stubs are inferred
 * from a relation rather than written: never a row.
 */
export function panelProperties(entity) {
  const type = useStructuredEntityModelStore().type(entity?.entityType)
  const properties = type?.properties ?? {}
  const known = Object.keys(properties).filter(property => !properties[property].stub)
  const stubs = Object.keys(properties).filter(property => properties[property].stub).map(property => namespaced(entity, property))
  const caption = captionProperty(entity, type)
  const captioned = caption ? [namespaced(entity, caption)] : []
  const featured = featuredProperties(entity)
  const rest = known.map(property => namespaced(entity, property))
  const ordered = uniq([...captioned, ...featured, ...rest])
  const unknown = Object.keys(entity?.properties ?? {}).filter(key => !ordered.includes(key) && !stubs.includes(key))
  return [...ordered, ...unknown].filter(key => entityPropertyValues(entity, key).length)
}

/**
 * The namespaced keys of the properties holding the id of another entity, in the ontology's
 * order: their `range` names a schema rather than a value type. Stubs are inferred from a
 * relation rather than written, so they are left out, like on the featured rows.
 */
export function linkProperties(entity) {
  const type = useStructuredEntityModelStore().type(entity?.entityType)
  return Object.keys(type?.properties ?? {})
    .filter(property => isLinkProperty(type, property))
    .filter(property => !type.properties[property].stub)
    .map(property => namespaced(entity, property))
    .filter(key => entityPropertyValues(entity, key).length)
}

/** Every entity id the link properties of an entity hold, once each. */
export function linkedEntityIds(entity) {
  return uniq(linkProperties(entity).flatMap(key => entityPropertyValues(entity, key)))
}

/**
 * The bare names of the non-stub link properties of every schema but relationships (Employment,
 * Ownership), once each: a search through links finds people, companies or addresses, not the
 * relationships between them.
 */
export function linkPropertyNames() {
  const types = Object.values(useStructuredEntityModelStore().types).filter(type => !type?.edge)
  return uniq(types.flatMap((type) => {
    return Object.keys(type?.properties ?? {})
      .filter(property => isLinkProperty(type, property))
      .filter(property => !type.properties[property].stub)
  }))
}

/**
 * Every schema that links two entities (Employment, Ownership), with the bare names of its two
 * ends: the edge holds both ids, the entities it links hold neither.
 */
export function edgeSchemata() {
  return Object.values(useStructuredEntityModelStore().types)
    .filter(type => type?.edge)
    .map(({ name, edge }) => ({ type: name, source: edge.source, target: edge.target }))
}

/**
 * The namespaced keys of the details an edge row shows under its far end: the featured properties
 * of the edge schema holding a value, minus its two ends. Unlike `featuredProperties`, the
 * property the caption used is kept: Employment, Directorship and Membership caption on `role`,
 * the main detail.
 */
export function edgeDetails(edge) {
  const type = useStructuredEntityModelStore().type(edge?.entityType)
  const ends = [type?.edge?.source, type?.edge?.target]
  return (type?.featured ?? [])
    .filter(property => !ends.includes(property))
    .map(property => namespaced(edge, property))
    .filter(key => entityPropertyValues(edge, key).length)
}

/**
 * The label of the rows of `entity` reached through edges of `edgeType`, ending on `farProperty`.
 * The ontology names that relation on the entity's own schema with a stub (Person `employers`),
 * but has no `reverse` field to tell two stubs on one edge apart (Family: "Family members",
 * "Relatives"): the stub when it is the only one, else the far end, then the edge schema.
 */
export function edgeRowLabel(entity, edgeType, farProperty) {
  const properties = useStructuredEntityModelStore().type(entity?.entityType)?.properties ?? {}
  const stubs = Object.values(properties).filter(property => property.stub && property.range === edgeType)
  if (stubs.length === 1) {
    return stubs[0].label
  }
  return `${propertyLabel(edgeType, namespaced(entity, farProperty))} (${entityTypeLabel(edgeType)})`
}

// The ontology payload carries no property type, so a property is a link when its range is
// itself a schema the ontology knows.
function isLinkProperty(type, property) {
  const range = type?.properties?.[property]?.range
  return !!range && !!useStructuredEntityModelStore().type(range)
}

/**
 * How many model properties of the entity hold a value but are neither listed in `shownKeys` nor
 * used as its caption: the "+ N properties" a card announces below its rows.
 */
export function hiddenPropertyCount(entity, shownKeys) {
  const type = useStructuredEntityModelStore().type(entity?.entityType)
  const captioned = captionProperty(entity, type)
  const hidden = [...shownKeys, captioned && namespaced(entity, captioned)]
  return Object.keys(entity?.properties ?? {})
    .filter(key => !hidden.includes(key))
    .filter(key => entityPropertyValues(entity, key).length)
    .length
}

export function useEntityProperties() {
  const { t } = useI18n()
  const { propertyItem } = useViewProperties()
  const { fieldsToPropertiesOptions, fieldsToSortByOptions } = useViewSettings()

  // Not sortable: the caption is resolved client side from whichever property the schema
  // captions on, so there is no single indexed field behind it.
  const name = propertyItem({
    icon: IPhIdentificationCard,
    key: ENTITY_FIELD.NAME,
    required: true,
    emphasis: true,
    text: computed(() => t('entityCard.properties.name'))
  })

  // A sort option only, like relevance: the id gives a stable order, not an alphabetical one.
  const entityId = propertyItem({
    key: 'entityId',
    sortable: true,
    sortingKey: 'entityId',
    type: SORT_TYPE_KEY.ALPHA,
    text: computed(() => t('entityCard.properties.entityId'))
  })

  // A sort option only, never a card row, which is why it stays out of `items`.
  const relevance = propertyItem({
    key: 'relevance',
    sortable: true,
    sortingKey: '_score',
    type: SORT_TYPE_KEY.NUMBER,
    text: computed(() => t('entityCard.properties.relevance'))
  })

  // A sort option and a row of its own, which the settings can hide: out of `items`, whose rows
  // are always shown.
  const createdAt = propertyItem({
    icon: IPhCalendarBlank,
    key: ENTITY_FIELD.CREATED_AT,
    sortable: true,
    sortingKey: ENTITY_FIELD.CREATED_AT,
    type: SORT_TYPE_KEY.DATE,
    text: computed(() => t('entityCard.properties.createdAt'))
  })

  const entityType = propertyItem({
    icon: IPhStack,
    key: ENTITY_FIELD.ENTITY_TYPE,
    text: computed(() => t('entityCard.properties.entityType'))
  })

  const sourceDocument = propertyItem({
    icon: IPhFile,
    key: ENTITY_FIELD.SOURCE_DOCUMENT,
    text: computed(() => t('entityCard.properties.sourceDocument'))
  })

  const model = propertyItem({
    icon: IPhDatabase,
    key: ENTITY_FIELD.MODEL,
    text: computed(() => t('entityCard.properties.model'))
  })

  const project = propertyItem({
    icon: IPhCirclesThreePlus,
    key: ENTITY_FIELD.PROJECT,
    text: computed(() => t('entityCard.properties.project'))
  })

  const items = { name, entityType, sourceDocument, model, project }
  const fields = Object.values(items)
  // Lazy: only the settings panel reads it, while every card row calls this composable for
  // `item` alone. Building them eagerly made a row cost the whole options list, which a page of
  // cards pays once per row.
  const sortByOptions = computed(() => fieldsToSortByOptions([relevance, entityId, createdAt, ...fields]))
  // The fields the settings can show or hide on the cards and in the table.
  const propertiesOptions = fieldsToPropertiesOptions([createdAt])

  /**
   * Resolves any key to a property item. A key this composable does not know is a model property
   * from a dataset nobody mapped, which is the normal case while the ontology stays server-side,
   * so it gets a default icon and a humanized label rather than an error.
   */
  const item = (key) => {
    if (items[key]) {
      return items[key]
    }
    if (key === createdAt.key) {
      return createdAt
    }
    const text = humanizePropertyKey(key)
    return propertyItem({ icon: IPhTag, key, text })
  }

  return { items, item, fields, createdAt, sortByOptions, propertiesOptions }
}
