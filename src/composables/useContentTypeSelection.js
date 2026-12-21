import { computed, toValue } from 'vue'
import isEqual from 'lodash/isEqual'
import { useSearchStore, useLockedFiltersStore } from '@/store/modules'
import { useSearchFilter } from '@/composables/useSearchFilter'
import { useContentTypeCategoryLabel } from '@/composables/useContentTypeCategoryLabel'
import { toLockedName } from '@/store/modules/lockedFilters'
import { CONTENT_TYPE_CATEGORY_FILTER_NAME } from '@/store/filters/documents/DocumentFilterContentTypeCategory'
import { getDocumentTypeLabel } from '@/utils/utils'

const sameValueSet = (a, b) => isEqual([...a].sort(), [...b].sort())

const uniqueValues = values => [...new Set(values)]

const without = (list, value) => list.filter(item => item !== value)

/**
 * Selection state and toggle handlers for the content-types filter. Keeps
 * the `contentType` and `contentTypeCategory` dimensions in lockstep, with
 * automatic promote/demote when a category becomes fully or partially
 * ticked.
 */
const searchStoreSelection = (filter) => {
  const searchStore = useSearchStore.inject()
  const { getFilterByName, getFilterValuesByName, isFilterExcluded } = useSearchFilter()
  const filterName = () => toValue(filter)?.name

  return {
    contentTypes: () => getFilterValuesByName(filterName()),
    categories: () => getFilterValuesByName(CONTENT_TYPE_CATEGORY_FILTER_NAME),
    setContentTypes(values) {
      searchStore.setFilterValue({ name: filterName(), value: values })
    },
    setCategories(values) {
      if (!getFilterByName(CONTENT_TYPE_CATEGORY_FILTER_NAME)) {
        return
      }
      searchStore.setFilterValue({ name: CONTENT_TYPE_CATEGORY_FILTER_NAME, value: values })
    },
    isExcluded: name => isFilterExcluded({ name })
  }
}

export const NO_LOCKS = { isLocked: () => false, lock() {}, unlock() {} }

/**
 * Selection state and toggle handlers for the content-types filter. Keeps
 * the `contentType` and `contentTypeCategory` dimensions in lockstep, with
 * automatic promote/demote when a category becomes fully or partially
 * ticked. `selection` and `locks` default to the search store and the locked
 * filters store.
 */
export function useContentTypeSelection({
  filter,
  categories,
  hideLock,
  selection = searchStoreSelection(filter),
  locks = useLockedFiltersStore()
}) {
  const categoryLabelFor = useContentTypeCategoryLabel()

  const filterName = computed(() => toValue(filter)?.name)
  const lockedName = computed(() => toLockedName(filterName.value, selection.isExcluded(filterName.value)))
  const categoryLockedName = computed(() => toLockedName(CONTENT_TYPE_CATEGORY_FILTER_NAME, selection.isExcluded(CONTENT_TYPE_CATEGORY_FILTER_NAME)))

  const isContentTypeLocked = contentType => locks.isLocked({ name: lockedName.value, value: contentType })

  // Guarded by hideLock the same way removeFilterValue's own skipUnlock is,
  // so a disposable/non-live tree (e.g. the batch-search creation form)
  // never touches the user's real lock store.
  const guardedUnlock = (name, value) => {
    if (!toValue(hideLock)) {
      locks.unlock({ name, value })
    }
  }

  // Unticking a content type unlocks it, same as every other filter's
  // checkbox (useSearchFilter's removeFilterValue).
  const unlockContentType = contentType => guardedUnlock(lockedName.value, contentType)

  // Same bypass-of-useSearchFilter reasoning as unlockContentType, for the
  // category's own lock (a separate lock namespace under
  // CONTENT_TYPE_CATEGORY_FILTER_NAME, since the category is stored as its
  // own bulk value rather than as N individual contentType entries).
  const unlockCategory = category => guardedUnlock(categoryLockedName.value, category)

  const lockCategory = (category) => {
    locks.lock({ name: categoryLockedName.value, value: category, label: categoryLabelFor(category) })
  }

  const lockContentType = (contentType) => {
    locks.lock({ name: lockedName.value, value: contentType, label: getDocumentTypeLabel(contentType) })
  }

  const isCategoryLocked = category => locks.isLocked({ name: categoryLockedName.value, value: category })

  /**
   * Resolve the static {category: types[]} mapping to a plain object.
   * @returns {Record<string, string[]>}
   */
  const categoriesMap = () => toValue(categories) ?? {}

  /**
   * Children stored under `category`, or `[]` when the category is unknown.
   * @param {string} category
   * @returns {string[]}
   */
  const typesInCategory = category => categoriesMap()[category] ?? []

  /**
   * Current explicit `contentType` values stored in the search filter.
   * @returns {string[]}
   */
  const currentContentTypes = () => selection.contentTypes()
  /**
   * Current `contentTypeCategory` values stored in the search filter.
   * @returns {string[]}
   */
  const currentCategories = () => selection.categories()

  /**
   * True when `category` is bulk-selected via `contentTypeCategory`.
   * @param {string} category
   * @returns {boolean}
   */
  const isCategoryStored = category => currentCategories().includes(category)

  /**
   * Reverse map giving each child its parent category in O(1).
   * @returns {Map<string, string>}
   */
  const categoryByContentType = computed(() => {
    const map = new Map()
    for (const [category, types] of Object.entries(categoriesMap())) {
      for (const type of types) {
        map.set(type, category)
      }
    }
    return map
  })

  /**
   * Resolve a content type's parent category, or `null` when unknown.
   * @param {string} contentType
   * @returns {string | null}
   */
  const categoryForContentType = contentType => categoryByContentType.value.get(contentType) ?? null

  // Explicit-only set so a category-implied child still renders unchecked.
  /** @returns {Set<string>} */
  const selectedContentTypeSet = computed(() => new Set(currentContentTypes()))

  // Superset including category-implied children, used only by the search
  // box so a category-covered row stays visible when its label stops
  // matching.
  /** @returns {Set<string>} */
  const retainedContentTypeSet = computed(() => {
    const set = new Set(currentContentTypes())
    for (const category of currentCategories()) {
      for (const type of typesInCategory(category)) {
        set.add(type)
      }
    }
    return set
  })

  /**
   * True when the user has explicitly ticked `contentType`.
   * @param {string} contentType
   * @returns {boolean}
   */
  const isEntrySelected = contentType => selectedContentTypeSet.value.has(contentType)
  /**
   * True when `contentType` is selected OR implicitly covered by a stored category.
   * @param {string} contentType
   * @returns {boolean}
   */
  const isEntryRetainedDuringSearch = contentType => retainedContentTypeSet.value.has(contentType)

  /**
   * Number of `types` currently selected explicitly.
   * @param {string[]} types
   * @returns {number}
   */
  const categorySelectedCount = types => types.filter(isEntrySelected).length

  /**
   * True when the category should display as fully checked.
   * @param {string} category
   * @param {string[]} types
   * @returns {boolean}
   */
  const categoryAllSelected = (category, types) => {
    if (isCategoryStored(category)) {
      return true
    }
    const selected = categorySelectedCount(types)
    if (selected === 0) {
      return false
    }
    return selected === types.length
  }

  /**
   * True when the category should display as indeterminate.
   * @param {string} category
   * @param {string[]} types
   * @returns {boolean}
   */
  const categoryIndeterminate = (category, types) => {
    if (isCategoryStored(category)) {
      return false
    }
    const selected = categorySelectedCount(types)
    if (selected === 0) {
      return false
    }
    return selected < types.length
  }

  /**
   * Persist `values` as the new `contentType` filter, skipping no-op writes.
   * @param {string[]} values
   * @returns {void}
   */
  const writeContentTypes = (values) => {
    const next = uniqueValues(values)
    if (sameValueSet(next, currentContentTypes())) {
      return
    }
    selection.setContentTypes(next)
  }

  /**
   * Persist `values` as the new `contentTypeCategory` filter, skipping no-op writes.
   * @param {string[]} values
   * @returns {void}
   */
  const writeCategories = (values) => {
    const next = uniqueValues(values)
    if (sameValueSet(next, currentCategories())) {
      return
    }
    selection.setCategories(next)
  }

  /**
   * Drop `category` and replace any explicit child it covered with
   * `keepFromCategory`. Shared by demote (keep just the clicked child) and
   * uncheck-with-stored-category (keep the surviving siblings). If the
   * category itself was locked and exactly one child survives, that lock
   * transfers to the surviving child rather than being dropped - symmetric
   * with promoteToCategory's own transfer, otherwise demoting a locked
   * category (a plain checkbox tick) would silently destroy the user's lock.
   * With more than one survivor there's no single unambiguous target, so the
   * category's lock is just released.
   * @param {string} category
   * @param {string[]} keepFromCategory
   * @returns {void}
   */
  const dropCategoryAnd = (category, keepFromCategory) => {
    const categoryTypes = typesInCategory(category)
    const others = currentContentTypes().filter(value => !categoryTypes.includes(value))
    const wasLocked = isCategoryLocked(category)
    // Unlock every type this category covered except the ones the caller
    // asks to keep explicit (the clicked child on demote, the surviving
    // siblings on uncheck-with-stored-category).
    categoryTypes.filter(type => !keepFromCategory.includes(type)).forEach(unlockContentType)
    unlockCategory(category)
    if (wasLocked && keepFromCategory.length === 1) {
      lockContentType(keepFromCategory[0])
    }
    writeCategories(without(currentCategories(), category))
    writeContentTypes([...others, ...keepFromCategory])
  }

  /**
   * Promote `category` by removing its explicit children and storing the
   * category itself. If any of those children was locked, that lock is
   * transferred to the category rather than dropped - otherwise completing
   * a category (whether by ticking its last sibling or by locking it
   * directly) would silently destroy a sibling's persisted lock.
   * @param {string} category
   * @returns {void}
   */
  const promoteToCategory = (category) => {
    const categoryTypes = typesInCategory(category)
    const wasLocked = categoryTypes.some(isContentTypeLocked)
    categoryTypes.forEach(unlockContentType)
    if (wasLocked) {
      lockCategory(category)
    }
    writeContentTypes(currentContentTypes().filter(value => !categoryTypes.includes(value)))
    writeCategories([...currentCategories(), category])
  }

  /**
   * True when ticking `contentType` would complete the category.
   * @param {string | null} category
   * @param {string} contentType
   * @param {string[]} currentTypes
   * @returns {boolean}
   */
  const shouldPromoteToCategory = (category, contentType, currentTypes) => {
    if (!category) {
      return false
    }
    if (isCategoryStored(category)) {
      return false
    }
    const siblings = without(typesInCategory(category), contentType)
    if (siblings.length === 0) {
      return false
    }
    return siblings.every(type => currentTypes.includes(type))
  }

  /**
   * Toggle an entire category, clearing any explicit child overlap.
   * @param {string} category
   * @param {string[]} types
   * @param {boolean} checked
   * @returns {void}
   */
  const toggleCategory = (category, types, checked) => {
    types.forEach(unlockContentType)
    writeContentTypes(currentContentTypes().filter(value => !types.includes(value)))
    const remainingCategories = without(currentCategories(), category)
    if (checked) {
      writeCategories([...remainingCategories, category])
      return
    }
    unlockCategory(category)
    writeCategories(remainingCategories)
  }

  /**
   * Handle a check on a child whose category is currently stored.
   * Demotes the category to a single explicit selection.
   * @param {string} category
   * @param {string} contentType
   * @returns {void}
   */
  const checkChildOfStoredCategory = (category, contentType) => {
    dropCategoryAnd(category, [contentType])
  }

  /**
   * Handle a check on a child that completes its category.
   * Replaces the explicit children with the stored category.
   * @param {string} category
   * @returns {void}
   */
  const checkChildThatCompletesCategory = (category) => {
    promoteToCategory(category)
  }

  /**
   * Handle a check on a child without any category interaction.
   * @param {string} contentType
   * @returns {void}
   */
  const checkPlainChild = (contentType) => {
    writeContentTypes([...currentContentTypes(), contentType])
  }

  /**
   * Handle an uncheck on a child whose category is stored. Defensive against
   * URL-tamper / race conditions where both the category and an explicit
   * child are stored — the normal flow demotes earlier.
   * @param {string} category
   * @param {string} contentType
   * @returns {void}
   */
  const uncheckChildOfStoredCategory = (category, contentType) => {
    const siblings = without(typesInCategory(category), contentType)
    dropCategoryAnd(category, siblings)
  }

  /**
   * Handle an uncheck on a plain child (no stored category interaction).
   * @param {string} contentType
   * @returns {void}
   */
  const uncheckPlainChild = (contentType) => {
    unlockContentType(contentType)
    writeContentTypes(without(currentContentTypes(), contentType))
  }

  const handleEntryCheck = (contentType) => {
    const category = categoryForContentType(contentType)
    if (category && isCategoryStored(category)) {
      checkChildOfStoredCategory(category, contentType)
      return
    }
    const currentTypes = currentContentTypes()
    if (shouldPromoteToCategory(category, contentType, currentTypes)) {
      checkChildThatCompletesCategory(category)
      return
    }
    checkPlainChild(contentType)
  }

  const handleEntryUncheck = (contentType) => {
    const category = categoryForContentType(contentType)
    if (category && isCategoryStored(category)) {
      uncheckChildOfStoredCategory(category, contentType)
      return
    }
    uncheckPlainChild(contentType)
  }

  /**
   * Toggle a single content type, with promote/demote against its category.
   * @param {string} contentType
   * @param {boolean} checked
   * @returns {void}
   */
  const toggleEntry = (contentType, checked) => {
    if (checked) {
      handleEntryCheck(contentType)
      return
    }
    handleEntryUncheck(contentType)
  }

  return {
    lockedName,
    isContentTypeLocked,
    isEntrySelected,
    isEntryRetainedDuringSearch,
    isCategoryStored,
    categoryForContentType,
    categoryAllSelected,
    categoryIndeterminate,
    toggleCategory,
    toggleEntry
  }
}
