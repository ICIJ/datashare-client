import cloneDeep from 'lodash/cloneDeep'
import get from 'lodash/get'
import isObject from 'lodash/isObject'
import isString from 'lodash/isString'
import { ref, reactive } from 'vue'
import { defineStore } from 'pinia'

import { LAYOUTS } from '@/enums/layouts'
import { SEARCH_OPERATORS } from '@/enums/searchOperators'

/**
 * Version of the settings schema. Increment this value when making changes to the settings structure which
 * will require resetting user settings to defaults. This is useful if for instance you add new settings
 * or change the structure of existing settings and want to ensure users get the latest defaults.
 */
const SETTINGS_VERSION = 3

/**
 * Defines the application-wide store for managing UI state and user preferences.
 */
export const useAppStore = defineStore(
  'app',
  () => {
    /** Default settings object, immutable. */
    const SETTINGS = Object.freeze({
      version: SETTINGS_VERSION,
      closed: true,
      views: {
        projectList: {
          layout: LAYOUTS.TABLE,
          orderBy: ['name', 'asc'],
          perPage: '25'
        },
        projectUsersList: {
          orderBy: ['name', 'asc'],
          perPage: '10'
        },
        instanceUsersList: {
          orderBy: ['name', 'asc'],
          perPage: '10'
        },
        search: {
          layout: LAYOUTS.LIST,
          orderBy: ['_score', 'desc'],
          perPage: '25',
          properties: ['title', 'thumbnail', 'highlights', 'project'],
          searchOperator: SEARCH_OPERATORS.OR,
          expandedContentTypeCategories: [],
          groupedContentTypeView: false,
          pathTreeView: true
        },
        entityList: {
          layout: LAYOUTS.LIST,
          orderBy: ['_score', 'desc'],
          perPage: '25',
          properties: ['createdAt']
        },
        searchSavedList: {
          orderBy: ['creation_date', 'desc'],
          perPage: '25'
        },
        searchHistoryList: {
          orderBy: ['modification_date', 'desc'],
          perPage: '25',
          properties: ['title', 'thumbnail', 'path', 'creationDate']
        },
        task: {
          orderBy: ['createdAt', 'desc'],
          perPage: '10',
          properties: ['state', 'id', 'name', 'progress', 'createdAt']
        },
        taskBoardLatest: {
          properties: ['taskType', 'state', 'name', 'projects', 'author', 'progress', 'createdAt']
        },
        entities: {
          orderBy: ['createdAt', 'desc'],
          perPage: '10',
          properties: ['state', 'entitiesToFind', 'pipeline', 'project', 'progress', 'createdAt']
        },
        documents: {
          orderBy: ['createdAt', 'desc'],
          perPage: '10',
          properties: ['state', 'name', 'documents', 'project', 'progress', 'createdAt']
        },
        batchDownload: {
          orderBy: ['createdAt', 'desc'],
          perPage: '10',
          properties: ['state', 'name', 'size', 'projects', 'progress', 'createdAt']
        },
        batchSearch: {
          orderBy: ['createdAt', 'desc'],
          perPage: '10',
          properties: [
            'state',
            'privacy',
            'name',
            'queries',
            'documents',
            'projects',
            'author',
            'progress',
            'createdAt'
          ]
        },
        batchSearchQueries: {
          orderBy: ['query', 'asc'],
          perPage: '25',
          properties: ['query', 'count']
        },
        batchSearchResults: {
          orderBy: ['doc_nb', 'asc'],
          perPage: '25',
          properties: ['query', 'documentNumber', 'documentName', 'contentType', 'project']
        },
        documentView: {
          tab: 'text'
        },
        entityView: {
          tab: 'properties'
        },
        documentViewMetadata: {
          pinned: {}
        }
      }
    })

    /** Path to redirect the user after login. */
    const redirectAfterLogin = ref(null)

    /** Filters panel state. */
    const filters = reactive({ closed: true })

    /** Project pinning state (in the app sidebar). */
    const pins = reactive({ projects: [] })

    /** App sidebar state. */
    const sidebar = reactive({ compact: false, closed: false })

    /** Reactive copy of default settings for runtime modification. */
    const settings = reactive(cloneDeep(SETTINGS))

    /**
     * Gets the initial/default setting value for a given view and setting name.
     *
     * @returns {(view: string, name: string) => any}
     */
    const getDefaultSettings = (view, name) => {
      return get(SETTINGS.views, [view, name].join('.'))
    }

    /**
     * Gets the current setting value for a given view and setting name, falling back to its
     * default when settings persisted before that view existed don't have it, so adding a view's
     * defaults doesn't need a SETTINGS_VERSION bump (which resets every saved preference).
     *
     * @returns {(view: string, name: string) => any}
     */
    const getSettings = (view, name) => {
      return get(settings.views, [view, name].join('.')) ?? getDefaultSettings(view, name)
    }

    /**
     * Sets settings for a given view either by passing an object or key-value pair.
     *
     * @param {string} view - The view identifier.
     * @param {Object|string} nameOrvalues - Setting key or object of settings.
     * @param {any} [value=null] - Value to set if a single key is provided.
     */
    const setSettings = (view, nameOrvalues = {}, value = null) => {
      if (isObject(nameOrvalues)) {
        settings.views[view] = { ...settings.views[view], ...nameOrvalues }
      }
      else if (isString(nameOrvalues)) {
        settings.views[view] ||= {}
        settings.views[view][nameOrvalues] = value
      }
    }

    /**
     * Resets the settings to their default values.
     *
     * @returns {void}
     */
    const resetSettings = (view = null) => {
      const defaultSettings = cloneDeep(SETTINGS)
      if (view) {
        // view = all settings sections in a page
        settings.views[view] = defaultSettings.views[view]
      }
      else {
        // all settings
        Object.assign(settings, defaultSettings)
      }
    }

    /**
     * Sets the redirect path to be used after login. Only same-origin relative paths
     * (starting with `/`, but not `//` or `/\` which are protocol-relative) are accepted,
     * and never the login page itself. Any other value (including a falsy one) clears
     * the stored path rather than leaving a stale one behind.
     *
     * @param {string|null} [path=null] - Redirect path.
     */
    const setRedirectAfterLogin = (path = null) => {
      if (!path) {
        redirectAfterLogin.value = null
      }
      else if (path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\') && !path.startsWith('/login')) {
        redirectAfterLogin.value = path
      }
      else {
        redirectAfterLogin.value = null
      }
    }

    /**
     * Retrieves and clears the redirect path set after login.
     *
     * @returns {string|null} Redirect path.
     */
    const popRedirectAfterLogin = () => {
      const path = redirectAfterLogin.value
      setRedirectAfterLogin(null)
      return path
    }

    /**
     * Checks if a project is pinned.
     *
     * @param {string} name - Project name.
     * @return {boolean} True if the project is pinned, false otherwise.
     */
    const isProjectPinned = (name) => {
      return pins.projects.includes(name)
    }

    /**
     * Pins a project by name.
     * @param {string} name - Project name.
     */
    const pinProject = (name) => {
      if (!pins.projects.includes(name)) {
        pins.projects.push(name)
      }
    }

    /**
     * Unpins a project by name.
     *
     * @param {string} name - Project name.
     */
    const unpinProject = (name) => {
      pins.projects = pins.projects.filter(n => n !== name)
    }

    return {
      redirectAfterLogin,
      filters,
      pins,
      sidebar,
      getDefaultSettings,
      settings,
      resetSettings,
      setSettings,
      getSettings,
      setRedirectAfterLogin,
      popRedirectAfterLogin,
      isProjectPinned,
      pinProject,
      unpinProject
    }
  },
  {
    persist: {
      pick: ['redirectAfterLogin', 'pins', 'filters', 'sidebar', 'settings.version', 'settings.views'],
      afterHydrate: (context) => {
        if (context.store.settings.version !== SETTINGS_VERSION) {
          context.store.resetSettings()
        }
      }
    }
  }
)
