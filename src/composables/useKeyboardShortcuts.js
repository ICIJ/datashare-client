import { computed, watch, ref, toRef } from 'vue'
import { useRoute } from 'vue-router'
import castArray from 'lodash/castArray'
import compact from 'lodash/compact'
import matches from 'lodash/matches'
import noop from 'lodash/noop'
import { useMagicKeys } from '@vueuse/core'

import { getShortkeyOS } from '@/utils/utils'
import allShortcuts from '@/utils/keyboardShortcuts.json'

const NON_TEXT_INPUT_TYPES = ['checkbox', 'button', 'submit', 'reset', 'image', 'file', 'color', 'hidden']
const isTextInput = element => element?.tagName === 'INPUT' && !NON_TEXT_INPUT_TYPES.includes(element.type)
const isTextAreaOrSelect = element => ['TEXTAREA', 'SELECT'].includes(element?.tagName)
const isEditable = element => !!element?.isContentEditable || isTextInput(element) || isTextAreaOrSelect(element)

/**
 * Hook for managing keyboard shortcuts based on the current route.
 *
 * @returns {object} An object containing computed shortcuts and functions to watch for keyboard shortcut events.
 */
export const useKeyboardShortcuts = (magicKeysOptions = {}) => {
  const route = useRoute()
  // Whether the last key went to a text field or a modal rather than the page. Read on the event, not
  // when the watchers run: a field can blur itself on the key (FormControlSearch does on Escape), and
  // the Escape that closes a modal has closed it by then.
  const isElsewhere = ref(false)
  const keys = useMagicKeys({
    ...magicKeysOptions,
    onEventFired(event) {
      if (event.type === 'keydown') {
        isElsewhere.value = isEditable(event.target) || document.body.classList.contains('modal-open')
      }
      magicKeysOptions.onEventFired?.(event)
    }
  })

  /**
   * Computed property returning an array of matched route names.
   * @type {import('vue').ComputedRef<string[]>}
   */
  const matchedRoutes = computed(() => {
    return compact(route.matched.map(match => match.name))
  })

  /**
   * Computed property filtering all available shortcuts based on the current route.
   * @type {import('vue').ComputedRef<Array>}
   */
  const routeShortcuts = computed(() => {
    return allShortcuts.filter(({ route = null }) => {
      return !route || castArray(route).some(name => matchedRoutes.value.includes(name))
    })
  })

  /**
   * A reactive reference to all available keyboard shortcuts.
   * @type {import('vue').Ref<Array>}
   */
  const shortcuts = toRef(allShortcuts)

  /**
   * Finds a shortcut from the route-specific shortcuts based on the provided action.
   *
   * @param {string} action - The action name to search for.
   * @returns {object|undefined} The shortcut object if found; otherwise, undefined.
   */
  function findRouteActionShortcut(action) {
    return routeShortcuts.value.find(matches({ action }))
  }

  /**
   * Finds a shortcut from all shortcuts based on the provided action.
   *
   * @param {string} action - The action name to search for.
   * @returns {object|undefined} The shortcut object if found; otherwise, undefined.
   */
  function findActionShortcut(action) {
    return shortcuts.value.find(matches({ action }))
  }

  /**
   * Retrieves the key combination for a given action from the route-specific shortcuts.
   *
   * @param {string} action - The action name.
   * @returns {Ref<boolean>} A ref set to true if the key is pressed. Unknown key will stay false.
   */
  function findRouteActionKey(action) {
    const os = getShortkeyOS()
    const shortcut = findRouteActionShortcut(action)
    const key = shortcut?.keys?.[os] ?? shortcut?.keys?.default ?? null
    return key ? keys[key.join('+')] : ref(false)
  }

  /**
   * Retrieves the key combination for a given action from all shortcuts.
   *
   * @param {string} action - The action name.
   * @returns {Ref<boolean>} A ref set to true if the key is pressed. Unknown key will stay false.
   */
  function findActionKey(action) {
    const os = getShortkeyOS()
    const shortcut = findActionShortcut(action)
    const key = shortcut?.keys?.[os] ?? shortcut?.keys?.default ?? null
    return key ? keys[key.join('+')] : ref(false)
  }

  /**
   * Watches the route-specific keyboard shortcut and executes the callback when the shortcut is activated.
   *
   * @param {string} action - The action name.
   * @param {Function} [callback=noop] - The callback to execute when the key combination is pressed.
   * @param {object} [options={}] - Options to pass to the Vue watch function.
   * @returns {Function|undefined} The unwatch function if a key exists; otherwise, undefined.
   */
  function watchRouteActionShortcut(action, callback = noop, options = {}) {
    const key = findRouteActionKey(action)
    // `key` is a ref, set to false if the key is not found. A route shortcut moves around the page
    // (back, previous, next, tabs): never while the user types in a text field or works in a modal.
    return watch(key, (...args) => !isElsewhere.value && callback(...args), options)
  }

  /**
   * Watches the keyboard shortcut (from all shortcuts) and executes the callback when the shortcut is activated.
   *
   * @param {string} action - The action name.
   * @param {Function} [callback=noop] - The callback to execute when the key combination is pressed.
   * @param {object} [options={}] - Options to pass to the Vue watch function.
   * @returns {Function|undefined} The unwatch function if a key exists; otherwise, undefined.
   */
  function watchActionShortcut(action, callback = noop, options = {}) {
    const key = findActionKey(action)
    // `key` is a ref, set to false if the key is not found.
    return watch(key, callback, options)
  }

  /**
   * Watches the route-specific keyboard shortcut and calls the callback when the shortcut is activated.
   *
   * @param {string} action - The action name.
   * @param {Function} [callback=noop] - The callback to execute when the shortcut is activated.
   * @param {object} [options={}] - Options to pass to the Vue watch function.
   * @returns {Function|undefined} The unwatch function if a key exists; otherwise, undefined.
   */
  function wheneverRouteActionShortcut(action, callback = noop, options = {}) {
    return watchRouteActionShortcut(action, pressed => pressed && callback(), options)
  }

  /**
   * Watches the keyboard shortcut (from all shortcuts) and calls the callback when the shortcut is activated.
   *
   * @param {string} action - The action name.
   * @param {Function} [callback=noop] - The callback to execute when the shortcut is activated.
   * @param {object} [options={}] - Options to pass to the Vue watch function.
   * @returns {Function|undefined} The unwatch function if a key exists; otherwise, undefined.
   */
  function wheneverActionShortcut(action, callback = noop, options = {}) {
    return watchActionShortcut(action, pressed => pressed && callback(), options)
  }

  return {
    routeShortcuts,
    shortcuts,
    findRouteActionKey,
    findActionKey,
    watchRouteActionShortcut,
    watchActionShortcut,
    wheneverRouteActionShortcut,
    wheneverActionShortcut
  }
}
