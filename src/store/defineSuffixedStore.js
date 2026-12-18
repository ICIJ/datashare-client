import camelCase from 'lodash/camelCase'
import uniqueId from 'lodash/uniqueId'
import { provide, inject, onUnmounted } from 'vue'
import { defineStore, getActivePinia } from 'pinia'

/**
 * Generate a store id with a suffix. If no suffix is provided the default
 * store id is used instead.
 *
 * @param {string} id - The store id
 * @param {string} suffix - The suffix to append to the store id
 * @returns {string}
 */
export const storeSuffix = (id, suffix) => camelCase(suffix ? `${id}-${suffix}` : id)

/**
 * Creates a `useStore` function that retrieves the store instance with the
 * given id. The store id can be suffixed with the given suffix which
 * allows to create multiple instances of the same store. The prototype
 * of this function is the same as `defineStore` from Pinia.
 *
 * @param id - id of the store (must be unique)
 * @param storeSetup - function that defines the store
 * @param options - extra options
 */
export const defineSuffixedStore = (id, storeSetup, options) => {
  /**
   * Create a new store with the given suffix. If no suffix is provided
   * the default store is used instead.
   *
   * @param {string} suffix - The suffix to append to the store id.
   * @param {object} storeOptions - The options of the store (setup stores only).
   * @returns {Store} - The unique store instance.
   */
  const createSuffixedStore = (suffix, storeOptions = options) => {
    const suffixedId = storeSuffix(id, suffix)
    const useStore = defineStore(suffixedId, storeSetup, storeOptions)
    // Return the store with an additional property to identify it
    // in the store registry. It is important to assign this property
    // after the store is created so Pinia can properly retreive it
    // when using helpers function such as `mapStores` or `mapGetters`.
    return Object.assign(useStore, { $id: suffixedId })
  }

  // Create the default store with the given id.
  const useSuffixedStore = createSuffixedStore()

  // Create a unique provide key for this store
  const defaultProvideKey = camelCase(`${id}Suffix`)

  // Expose the provide key so consumers can inject the active suffix without
  // hardcoding the camelCase(`${id}Suffix`) derivation rule.
  useSuffixedStore.provideKey = defaultProvideKey

  /**
   * Add a closure function to create a new store with the same id
   * and the given suffix. This is useful when you want to pass the
   * store as a function.
   *
   * @param {string} suffix - The suffix to append to the store id.
   * @param {string} provideKey - The key to provide the suffix in the component.
   * @returns {function} - A function that creates a new store with the given suffix.
   */
  useSuffixedStore.withSuffix = (suffix, provideKey = defaultProvideKey) => {
    provide(provideKey, suffix)
    const suffixedId = storeSuffix(useSuffixedStore.$id, suffix)
    const useStore = createSuffixedStore(suffix)
    return Object.assign(useStore, { $id: suffixedId })
  }

  /**
   * Create a new store with the given suffix. If no suffix is provided
   * the default store is used instead.
   *
   * @param {string} suffix - The suffix to append to the store id.
   * @param {string} provideKey - The key to provide the suffix in the component.
   * @returns {Store} - The unique store instance.
   */
  useSuffixedStore.create = (suffix, provideKey = defaultProvideKey) => {
    return useSuffixedStore.withSuffix(suffix, provideKey).call()
  }

  /**
   * Retrieve the store for the given suffix WITHOUT providing the suffix to
   * descendants. Use when a consumer must bind to an externally-determined
   * suffix but must not itself become a provider for it.
   *
   * @param {string} suffix - The suffix to append to the store id (falsy = default store).
   * @returns {Store} - The store instance for the suffix.
   */
  useSuffixedStore.use = (suffix) => {
    if (!suffix) {
      return useSuffixedStore()
    }
    return createSuffixedStore(suffix).call()
  }

  /**
   * Create a new store using the given provide key to inject the suffix.
   *
   * @param provideKey - The key to provide the suffix in the component.
   * @returns {Store} - The unique store instance.
   */
  useSuffixedStore.inject = (provideKey = defaultProvideKey) => {
    const suffix = inject(provideKey, null)
    return suffix ? useSuffixedStore.create(suffix) : useSuffixedStore()
  }

  /**
   * Create a new store with a unique suffix. This is useful when you want
   * to create a store that is disposed when the component is unmounted. This
   * function is a composable and can be used outside a setup function.
   *
   * @param {string} provideKey - The optional key to provide the suffix in the component.
   * @returns {Store} - The unique store instance.
   */
  useSuffixedStore.disposable = (provideKey = defaultProvideKey) => {
    const suffix = uniqueId('disposable')
    // Provide the suffix in the component to allow other components
    // to use the same store instance.
    provide(provideKey, suffix)
    // Suffixes restart at 1 on every page load: a persisted disposable store
    // would hydrate the state of an unrelated store from a previous page.
    const store = createSuffixedStore(suffix, { ...options, persist: false }).call()
    const pinia = getActivePinia()
    // Dispose the store and drop its state when the component is unmounted.
    onUnmounted(() => {
      store.$dispose()
      delete pinia.state.value[store.$id]
    })
    return store
  }

  return useSuffixedStore
}
