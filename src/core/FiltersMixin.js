import { watch } from 'vue'
import cloneDeep from 'lodash/cloneDeep'
import findIndex from 'lodash/findIndex'
import noop from 'lodash/noop'
import uniqueId from 'lodash/uniqueId'
import { FILTER_SCOPE, FILTER_SCOPES } from '@/enums/filterScopes'
import { useEntityStore, useSearchStore } from '@/store/modules'

const FILTER_STORES = Object.freeze({
  [FILTER_SCOPE.DOCUMENTS]: useSearchStore,
  [FILTER_SCOPE.ENTITIES]: useEntityStore
})

export class UnknownFilterScopeError extends Error {
  constructor(scope, options) {
    const expected = FILTER_SCOPES.map(name => `"${name}"`).join(' or ')
    super(`Unknown filter scope "${scope}", expected ${expected}`, options)
    this.name = 'UnknownFilterScopeError'
    this.scope = scope
  }
}

function filterStore(scope) {
  if (!Object.hasOwn(FILTER_STORES, scope)) {
    throw new UnknownFilterScopeError(scope)
  }
  return FILTER_STORES[scope]()
}

// Like toggleForProject, but following the projects the entities list searches: the list spans
// several projects at once. Returns the function that stops following them.
function toggleForEntityProjects(entityStore, { project, withFn, withoutFn }) {
  const toggle = projects => (projects.includes(project) ? withFn() : withoutFn())
  return watch(() => entityStore.projects, toggle, { immediate: true })
}

function toggleFilterForProject(core, scope, toggle) {
  const store = filterStore(scope)
  if (scope === FILTER_SCOPE.ENTITIES) {
    return toggleForEntityProjects(store, toggle)
  }
  return core.toggleForProject(toggle)
}

/**
  Mixin class extending the core to add helpers for filters.

  Every method takes a `scope`: `documents` (the default) targets the document search filters,
  `entities` the entities list filters.
  @mixin FiltersMixin
  @typicalname datashare
*/
const FiltersMixin = superclass =>
  class extends superclass {
    /**
     * Get the search store
     * @memberof FiltersMixin.prototype
     * @type {Object}
     */
    get searchStore() {
      return useSearchStore()
    }

    /**
     * Register a filter
     * @memberof FiltersMixin.prototype
     * @param {...Mixed} args - Filter's params.
     * @param {String} [args.type='DocumentFilterText'] - Type of the filter: a `DocumentFilter*` class name or its alias without the prefix (`FilterText`).
     * @param {Object} args.options - Options to pass to the filter constructor.
     * @param {String} args.options.name - Name of the filter.
     * @param {String} args.options.key - Key of the filter. Typically ElasticSearch field name.
     * @param {String} [args.options.icon=null] - Icon of the filter.
     * @param {Boolean} [args.options.hideSearch=false] - Set if this filter should be searchable or not.
     * @param {Number} [args.options.order=null] - Order of the filter. Will be added as last filter by default.
     * @param {Number} [args.position=null] - Position of the filter in the list. Last by default.
     * @param {String} [args.scope='documents'] - `documents` for a document filter (from
     * `@/store/filters`), `entities` for an entities list filter (from `@/store/filters/entities`).
     */
    registerFilter({ scope = FILTER_SCOPE.DOCUMENTS, ...filter } = {}) {
      filterStore(scope).addFilter(filter)
    }

    /**
     * Unregister a filter
     * @memberof FiltersMixin.prototype
     * @param {String} name - Name of the filter to unregister
     * @param {Object} [options] - Forwarded to the store's removeFilter (see `preserveLocks`).
     * @param {String} [options.scope='documents'] - `documents` or `entities`
     */
    unregisterFilter(name, { scope = FILTER_SCOPE.DOCUMENTS, ...options } = {}) {
      filterStore(scope).removeFilter(name, options)
    }

    /**
     * Register a filter only for a specific project
     * @memberof FiltersMixin.prototype
     * @param {String} name - Name of the project
     * @param {...Mixed} args - Filter's options.
     * @param {String} args.name - Name of the filter
     * @param {String} [args.type='DocumentFilterText'] - Type of the filter: a `DocumentFilter*` class name or its alias without the prefix (`FilterText`).
     * @param {Object} args.options - Options to pass to the filter constructor
     * @param {String} [args.scope='documents'] - `documents` follows the selected project,
     * `entities` the projects the entities list searches.
     */
    registerFilterForProject(project, { type, options = {}, scope = FILTER_SCOPE.DOCUMENTS } = {}) {
      options = cloneDeep(options)
      options.name = options.name || uniqueId('core:filter-')
      // Watch store mutations
      return toggleFilterForProject(this, scope, {
        project,
        // Conditional callbacks
        withFn: () => this.registerFilter({ type, options, scope }),
        // preserveLocks: this filter is only hidden for this project
        // selection, not permanently removed - see unregisterFilterForProject
        // below for the same case reached the other way around.
        withoutFn: () => this.unregisterFilter(options.name, { preserveLocks: true, scope })
      })
    }

    /**
     * Unregister a filter only for a specific project
     * @memberof FiltersMixin.prototype
     * @param {String} name - Name of the project
     * @param {String} name - Name of the filter
     * @param {Object} [options]
     * @param {String} [options.scope='documents'] - `documents` or `entities`
     */
    unregisterFilterForProject(project, name, { scope = FILTER_SCOPE.DOCUMENTS } = {}) {
      const filters = filterStore(scope).filters
      const position = findIndex(filters, ({ options }) => options.name === name)
      // No filter goes by this name, so no project has anything to hide or restore. The caller
      // still gets the same stop function back.
      if (position === -1) {
        return noop
      }
      const { type, options } = filters[position]
      // Watch store mutations
      return toggleFilterForProject(this, scope, {
        project,
        // Conditional callbacks
        // preserveLocks: this filter is only hidden for this project
        // selection, not permanently removed - registerFilter below never
        // restores locks, so purging them here would lose them for good.
        withFn: () => this.unregisterFilter(name, { preserveLocks: true, scope }),
        withoutFn: () => this.registerFilter({ type, options, position, scope })
      })
    }
  }

export default FiltersMixin
