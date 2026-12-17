import { computed, ref, toValue, watch } from 'vue'

const valuesText = values => values.map(value => value.text)

// Everything a row shows: its label and values, and for an edge row its far end and details.
function rowText(row) {
  const details = (row.details ?? []).flatMap(detail => [detail.label, ...valuesText(detail.values)])
  return [row.label, ...valuesText(row.values ?? []), row.far?.text, ...details].join(' ').toLowerCase()
}

/**
 * The filter of the entity properties tab, over the property rows and the edge rows the tab builds.
 * The filter lives here, not in the URL.
 *
 * @param {Ref<Array>|Function} rows - The property rows, `{ label, values }`.
 * @param {Ref<Array>|Function} edgeRows - The edge rows, `{ label, far, details }` or `{ label, leftOut }`.
 * @param {Ref<string>|Function} entityId - The open entity: another one clears the filter.
 * @param {string} [initial] - The initial filter.
 */
export function useEntityPropertiesFilter(rows, edgeRows, entityId, initial = '') {
  const term = ref(initial)
  // Another entity starts unfiltered: a filter kept from the previous one would hide its rows.
  watch(() => toValue(entityId), () => (term.value = ''))
  const needle = computed(() => term.value.trim().toLowerCase())

  const matches = row => !needle.value || rowText(row).includes(needle.value)

  const visibleRows = computed(() => toValue(rows).filter(matches))

  // A "+ N more" line shows with the rows of its label.
  const visibleEdgeRows = computed(() => {
    const all = toValue(edgeRows)
    const shown = all.filter(row => !row.leftOut && matches(row))
    const labels = shown.map(row => row.label)
    return all.filter(row => (row.leftOut ? labels.includes(row.label) : shown.includes(row)))
  })

  const hasNoMatch = computed(() => !!needle.value && !visibleRows.value.length && !visibleEdgeRows.value.length)

  return { term, visibleRows, visibleEdgeRows, hasNoMatch }
}
