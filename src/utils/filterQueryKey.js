/**
 * The URL query key holding the values of a filter: `f[name]`, or `f[-name]` when they are excluded.
 * @param {string} name - The filter name
 * @param {Object} [options]
 * @param {boolean} [options.exclude=false] - Whether the values are excluded
 * @returns {string} The query key
 */
export function filterQueryKey(name, { exclude = false } = {}) {
  const prefix = exclude ? '-' : ''
  return `f[${prefix}${name}]`
}
