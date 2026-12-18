import { shallowRef, toValue } from 'vue'
import { useDebounceFn, useEventListener } from '@vueuse/core'

import { normalizeQuote } from '@/utils/quote'

const CONTAINER_SELECTOR = '.document-content'
const BODY_SELECTOR = '.document-content__body:not(.document-content__body--no-content)'
// Touch selections end with no pointerup, so the bar waits for the selection to stop changing.
const TOUCH_SETTLE_DELAY = 300

function currentRange() {
  const selection = window.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) {
    return null
  }
  return selection.getRangeAt(0)
}

function closestBody(node) {
  const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement
  return element?.closest(BODY_SELECTOR) ?? null
}

function bodyInContainer(range, container) {
  const body = closestBody(range.startContainer)
  const isInContainer = body?.closest(CONTAINER_SELECTOR) === container
  return isInContainer ? body : null
}

function clampToBody(range, body) {
  const clamped = range.cloneRange()
  clamped.setEnd(body, body.childNodes.length)
  return clamped
}

// A triple-click on the last paragraph ends the range at offset 0 of the next
// block, outside the body: keep it when clamping to the body loses no text.
function rangeWithinBody(range, body) {
  if (body.contains(range.endContainer)) {
    return range
  }
  const clamped = clampToBody(range, body)
  const losesText = normalizeQuote(clamped.toString()) !== normalizeQuote(range.toString())
  return losesText ? null : clamped
}

function virtualElementFor({ range, body, selectionRange }) {
  return {
    getBoundingClientRect: () => range.getBoundingClientRect(),
    contextElement: body,
    selectionRange
  }
}

/**
 * Track the text selected inside the body of one DocumentContent.
 *
 * @param {MaybeRefOrGetter<HTMLElement|null>} container - The `.document-content` root whose body scopes the selection.
 * @param {object} [options]
 * @param {MaybeRefOrGetter<boolean>} [options.isVisible=true] - Whether the bar is really on screen. Escape is only caught while it is.
 * @returns {{ quote: ShallowRef<string|null>, reference: ShallowRef<object|null>, isTouch: ShallowRef<boolean> }} The normalized quote, a floating-ui virtual element on the selection, and whether the last pointer was not a mouse (touch or pen).
 */
export function useQuoteSelection(container, { isVisible = true } = {}) {
  const quote = shallowRef(null)
  const reference = shallowRef(null)
  const isTouch = shallowRef(false)

  function readSelectionInBody() {
    const range = currentRange()
    const containerElement = toValue(container)
    if (!range || !containerElement) {
      return null
    }
    const body = bodyInContainer(range, containerElement)
    return body ? { range, body } : null
  }

  function readQuoteRange() {
    const selected = readSelectionInBody()
    const range = selected ? rangeWithinBody(selected.range, selected.body) : null
    if (!range) {
      return null
    }
    const normalizedQuote = normalizeQuote(range.toString())
    return normalizedQuote ? { range, body: selected.body, selectionRange: selected.range, quote: normalizedQuote } : null
  }

  function hide() {
    quote.value = null
  }

  let isDismissed = false

  function show() {
    if (isDismissed) {
      return
    }
    const match = readQuoteRange()
    if (!match) {
      return hide()
    }
    const isSameRange = match.selectionRange === reference.value?.selectionRange
    if (isSameRange && match.quote === quote.value) {
      return
    }
    reference.value = virtualElementFor(match)
    quote.value = match.quote
  }

  // Capture phase on document, so the window-level "back" shortcut never sees this Escape.
  function dismissOnEscape(event) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      isDismissed = true
      hide()
    }
  }

  const showWhenSettled = useDebounceFn(show, TOUCH_SETTLE_DELAY)

  function onSelectionChange() {
    isDismissed = false
    if (!currentRange()) {
      return hide()
    }
    if (isTouch.value) {
      showWhenSettled()
    }
  }

  function trackPointerType(event) {
    isTouch.value = event.pointerType !== 'mouse'
  }

  const escapeTarget = () => (quote.value && toValue(isVisible) ? window.document : null)

  useEventListener(window.document, 'pointerdown', trackPointerType)
  useEventListener(window.document, 'pointerup', show)
  useEventListener(window.document, 'keyup', show)
  useEventListener(escapeTarget, 'keydown', dismissOnEscape, { capture: true })
  useEventListener(window.document, 'selectionchange', onSelectionChange)

  return { quote, reference, isTouch }
}

export default useQuoteSelection
