import { computed, ref, toValue } from 'vue'

const MOVES = { ArrowDown: 1, ArrowUp: -1 }

/**
 * One tab stop for a list of rows, on the row last focused (the first by default), then the arrows,
 * Home and End move between rows, like the rows of a grid. What a row holds (links, buttons) stays
 * in the tab order.
 *
 * Bind `tabindex(key)` and `@focus="focusedKey = key"` on each row, and `onRowKeydown` on the root.
 *
 * @param {Ref<HTMLElement|null>} root - The element holding the rows.
 * @param {string} selector - Selects the rows within the root, in order (`:scope > .row`).
 * @param {Ref<Array>|Function} rowKeys - The key of every row, in the same order.
 */
export function useRovingRows(root, selector, rowKeys) {
  const focusedKey = ref(null)
  const tabStop = computed(() => {
    const keys = toValue(rowKeys)
    return keys.includes(focusedKey.value) ? focusedKey.value : keys[0]
  })
  const tabindex = key => (key === tabStop.value ? 0 : -1)

  const rowElements = () => [...(toValue(root)?.querySelectorAll(selector) ?? [])]

  function focusRow(position) {
    const rows = rowElements()
    rows[Math.min(Math.max(position, 0), rows.length - 1)]?.focus()
  }

  function onRowKeydown(event) {
    const rows = rowElements()
    const current = rows.findIndex(row => row.contains(event.target))
    if (current < 0) return
    if (event.key in MOVES) focusRow(current + MOVES[event.key])
    else if (event.key === 'Home') focusRow(0)
    else if (event.key === 'End') focusRow(rows.length - 1)
    else return
    event.preventDefault()
  }

  return { focusedKey, tabindex, focusRow, onRowKeydown }
}
