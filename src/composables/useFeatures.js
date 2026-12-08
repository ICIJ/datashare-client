import camelCase from 'lodash/camelCase'
import { toValue } from 'vue'

import { useCore } from '@/composables/useCore'

// Takes the core outside a component, like useMode: the router guards have no setup context.
export function useFeatures(coreValue) {
  const core = toValue(coreValue) ?? useCore()

  function hasFeature(name) {
    const value = getConfigFeatureValue(name)
    return [0, '0', 'false', null, undefined].indexOf(value) === -1
  }

  function getConfigFeatureValue(name) {
    return getConfigFeatureValueFromEnv(name) || getConfigFeatureValueFromConfig(name)
  }

  function getConfigFeatureValueFromEnv(name) {
    const key = `VITE_FEATURE_${name.toUpperCase()}`
    return import.meta.env[key] || null
  }

  function getConfigFeatureValueFromConfig(name) {
    const key = camelCase(`VITE_FEATURE_${name.toUpperCase()}`)
    return core?.config?.get(key, null) ?? null
  }

  // Only "true" (any case) is on, like the backend's Boolean.parseBoolean:
  // settings reach the client as strings, and "false" is truthy in JS.
  function isExperimental() {
    const value = getConfigFeatureValueFromEnv('experimental') ?? core?.config?.get('experimental')
    return String(value).toLowerCase() === 'true'
  }

  return {
    hasFeature,
    isExperimental,
    getConfigFeatureValue,
    getConfigFeatureValueFromEnv,
    getConfigFeatureValueFromConfig
  }
}

export default useFeatures
