import cloneDeep from 'lodash/cloneDeep'
import findIndex from 'lodash/findIndex'
import noop from 'lodash/noop'
import uniqueId from 'lodash/uniqueId'
import { useSearchStore } from '@/store/modules'

/**
  Mixin class extending the core to add helpers for filters.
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
     */
    registerFilter(...args) {
      this.searchStore.addFilter(...args)
    }

    /**
     * Unregister a filter
     * @memberof FiltersMixin.prototype
     * @param {String} name - Name of the filter to unregister
     * @param {Object} [options] - Forwarded to searchStore.removeFilter (see `preserveLocks`).
     */
    unregisterFilter(name, options) {
      this.searchStore.removeFilter(name, options)
    }

    /**
     * Register a filter only for a specific project
     * @memberof FiltersMixin.prototype
     * @param {String} name - Name of the project
     * @param {...Mixed} args - Filter's options.
     * @param {String} args.name - Name of the filter
     * @param {String} [args.type='DocumentFilterText'] - Type of the filter: a `DocumentFilter*` class name or its alias without the prefix (`FilterText`).
     * @param {Object} args.options - Options to pass to the filter constructor
     */
    registerFilterForProject(project, { type, options = {} } = {}) {
      options = cloneDeep(options)
      options.name = options.name || uniqueId('core:filter-')
      // Watch store mutations
      return this.toggleForProject({
        project,
        // Conditional callbacks
        withFn: () => this.registerFilter({ type, options }),
        // preserveLocks: this filter is only hidden for this project
        // selection, not permanently removed - see unregisterFilterForProject
        // below for the same case reached the other way around.
        withoutFn: () => this.unregisterFilter(options.name, { preserveLocks: true })
      })
    }

    /**
     * Unregister a filter only for a specific project
     * @memberof FiltersMixin.prototype
     * @param {String} name - Name of the project
     * @param {String} name - Name of the filter
     */
    unregisterFilterForProject(project, name) {
      const filters = this.searchStore.filters
      const position = findIndex(filters, ({ options }) => options.name === name)
      // No filter goes by this name, so no project has anything to hide or restore. The caller
      // still gets the same stop function back.
      if (position === -1) {
        return noop
      }
      const { type, options } = filters[position]
      // Watch store mutations
      return this.toggleForProject({
        project,
        // Conditional callbacks
        // preserveLocks: this filter is only hidden for this project
        // selection, not permanently removed - registerFilter below never
        // restores locks, so purging them here would lose them for good.
        withFn: () => this.unregisterFilter(name, { preserveLocks: true }),
        withoutFn: () => this.registerFilter({ type, options, position })
      })
    }
  }

export default FiltersMixin
