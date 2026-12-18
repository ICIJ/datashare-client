import omit from 'lodash/omit'
import { useDebounceFn } from '@vueuse/core'
import { inject, onScopeDispose, shallowRef, toValue, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { DOCUMENT_ROUTES } from '@/enums/documentRoutes'

export const DOCUMENT_VIEW_NO_ROUTE_KEY = 'documentViewNoRoute'
// Safari throws after 100 history replacements in a short window, which a fast scroll can reach.
const PAGE_WRITE_DELAY = 300

/**
 * Whether a route shows the given document.
 *
 * @param {object} route - The route to test.
 * @param {object} document - The document, with its `index` and `id`.
 * @returns {boolean}
 */
export function isRouteOfDocument(route, { index, id }) {
  const isDocumentRoute = DOCUMENT_ROUTES.includes(route.name)
  const sameIndex = route.params.index === index
  const sameId = route.params.id === id
  return isDocumentRoute && sameIndex && sameId
}

/**
 * The page held by the `page` query parameter of a route.
 *
 * @param {object} route - The route to read.
 * @returns {number|null} An integer from 1, or `null` when the parameter is absent or malformed.
 */
export function pageFromRoute(route) {
  const value = route.query.page
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    return null
  }
  return Number(value)
}

/**
 * A key for the document shown, available only while the route shows it to the viewer owning
 * that route: a viewer under a `DocumentView` with `noRoute` never owns it.
 *
 * @param {import('vue').MaybeRefOrGetter<{ index: string, id: string }>} document - The document shown.
 * @returns {() => string|null} A getter of the key, `null` while the route does not show the document.
 */
export function useDocumentRouteKey(document) {
  const route = useRoute()
  const noRoute = inject(DOCUMENT_VIEW_NO_ROUTE_KEY, false)

  return () => {
    const { index, id } = toValue(document)
    const isOfDocument = isRouteOfDocument(route, { index, id })
    if (toValue(noRoute) || !isOfDocument) {
      return null
    }
    return `${index}/${id}`
  }
}

const pendingNavigations = new WeakMap()

/**
 * Records the navigation a router is resolving. Installed before the guards of the app, so a
 * navigation is known as soon as it starts, even while an asynchronous guard holds it.
 *
 * @param {import('vue-router').Router} router - The router to watch.
 * @returns {void}
 */
export function trackPendingNavigation(router) {
  router.beforeEach((to) => {
    pendingNavigations.set(router, to)
  })
  router.afterEach((to) => {
    if (pendingNavigations.get(router) === to) {
      pendingNavigations.delete(router)
    }
  })
  // A navigation failing on an error never reaches `afterEach`. Listening to the errors stops the
  // router from logging them, so this listener logs them instead.
  router.onError((error, to) => {
    if (pendingNavigations.get(router) === to) {
      pendingNavigations.delete(router)
    }
    console.error(error)
  })
}

/**
 * Keeps the page of a paginated viewer and the `page` query parameter of its document route in
 * sync: the URL page is applied once the viewer has that many pages, and the page shown is
 * written back to the URL without adding a history entry.
 *
 * @param {import('vue').Ref<number>} page - The page shown by the viewer.
 * @param {import('vue').MaybeRefOrGetter<number>} totalPages - The number of pages of the viewer, `0` until that number is final.
 * @param {import('vue').MaybeRefOrGetter<{ index: string, id: string }>} document - The document shown.
 * @returns {void}
 */
export function usePageRoute(page, totalPages, document) {
  const route = useRoute()
  const router = useRouter()
  const target = shallowRef(null)
  const routeKey = useDocumentRouteKey(document)
  const ownPaths = new Set()
  let hasDeferredPage = false

  const armTarget = (key) => {
    target.value = key === null ? null : pageFromRoute(route)
  }

  // A page beyond the end, from an old link or a re-converted document, lands on the last page.
  const jumpToTarget = () => {
    const total = toValue(totalPages)
    if (target.value === null || total === 0) {
      return
    }
    const value = Math.min(target.value, total)
    if (page.value !== value) {
      page.value = value
    }
    else if (value !== target.value) {
      writePageOnceSettled(value)
    }
    target.value = null
  }

  const writePage = (value) => {
    if (routeKey() === null) {
      return
    }
    // Replacing the route would cancel the navigation under way, so the page waits for it to settle.
    if (pendingNavigations.has(router)) {
      hasDeferredPage = true
      return
    }
    let query = omit(route.query, 'page')
    if (value > 1) {
      const pageParam = String(value)
      query = { tab: 'viewer', ...query, page: pageParam }
    }
    const { fullPath } = router.resolve({ query })
    ownPaths.add(fullPath)
    router.replace({ query })
  }

  const writeDeferredPage = () => {
    if (hasDeferredPage && !pendingNavigations.has(router)) {
      hasDeferredPage = false
      writePage(page.value)
    }
  }

  // Our own writes never move the page: a scroll already past them would snap back.
  const isPageChangeOfDocument = (to, from, failure) => {
    const isOwn = ownPaths.delete(to.fullPath)
    const isOfDocument = routeKey() !== null && isRouteOfDocument(from, toValue(document))
    const pageChanged = pageFromRoute(to) !== pageFromRoute(from)
    return !isOwn && !failure && isOfDocument && pageChanged
  }

  const settleNavigation = (to, from, failure) => {
    if (isPageChangeOfDocument(to, from, failure)) {
      hasDeferredPage = false
      target.value = pageFromRoute(to) ?? 1
      return
    }
    writeDeferredPage()
  }

  const removeAfterEach = router.afterEach(settleNavigation)
  onScopeDispose(removeAfterEach)
  const removeOnError = router.onError(writeDeferredPage)
  onScopeDispose(removeOnError)

  const writePageOnceSettled = useDebounceFn(writePage, PAGE_WRITE_DELAY)
  watch(page, writePageOnceSettled)
  watch(routeKey, armTarget, { immediate: true })
  watch([target, () => toValue(totalPages)], jumpToTarget, { flush: 'post', immediate: true })
}
