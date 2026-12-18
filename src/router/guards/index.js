import get from 'lodash/get'
import isString from 'lodash/isString'
import isFunction from 'lodash/isFunction'
import isEqual from 'lodash/isEqual'
import omit from 'lodash/omit'
import { useAppStore } from '@/store/modules'
import { useNProgress } from '@/composables/useNProgress'
import { usePolicies } from '@/composables/usePolicies.js'
import useMode from '@/composables/useMode.js'
import { useFeatures } from '@/composables/useFeatures'
import { errorLocation } from '@/router/errorLocation'
import { trackPendingNavigation } from '@/composables/usePageRoute'
import { DOCUMENT_ROUTES } from '@/enums/documentRoutes'

export default (core) => {
  const { router, auth, config, i18n } = core
  const { isServer } = useMode(core)
  const { isExperimental } = useFeatures(core)
  const { getRoleByProject, hasRole } = usePolicies()

  /**
   * Redirects to the error page with the "forbidden" reason.
   * Shared by guards that deny access (checkMode, checkUserRole).
   * @param {import('vue-router').NavigationGuardNext} next
   * @param {import('vue-router').RouteLocationNormalized} to - The denied route.
   */
  function nextForbidden(next, to) {
    const location = errorLocation(to, { reason: 'forbidden' })
    next({ ...location, replace: false })
  }

  /**
   * Returns true if any matched route record has `meta.skipsAuth`.
   * @param {import('vue-router').RouteLocationNormalized} to
   * @returns {boolean}
   */
  function routeSkipsAuth(to) {
    return to.matched.some(r => get(r, 'meta.skipsAuth', false))
  }

  /**
   * Handles navigation for an authenticated user. If a redirect was stored
   * before login, navigates there instead of the original target.
   * @param {import('vue-router').RouteLocationNormalized} to
   * @param {import('vue-router').NavigationGuardNext} next
   */
  function proceedAuthenticated(to, next) {
    const appStore = useAppStore()
    const path = appStore.popRedirectAfterLogin()
    if (path !== null && to.fullPath !== path) {
      next(path)
    }
    else {
      next()
    }
  }

  /**
   * Handles navigation for an unauthenticated user. Stores the intended
   * destination and redirects to the login page, unless already on it.
   * @param {import('vue-router').RouteLocationNormalized} to
   * @param {import('vue-router').RouteLocationNormalized} from
   * @param {import('vue-router').NavigationGuardNext} next
   */
  function proceedUnauthenticated(to, from, next) {
    const appStore = useAppStore()
    if (from.name !== 'login' && to.name !== 'login') {
      appStore.setRedirectAfterLogin(to.fullPath)
      next({ name: 'login' })
    }
    else {
      next()
    }
  }

  /**
   * Verifies the user is authenticated via cookie. Routes with `meta.skipsAuth`
   * bypass this check. Unauthenticated users are redirected to the login page,
   * with their original destination stored for redirect after login.
   * @param {import('vue-router').RouteLocationNormalized} to
   * @param {import('vue-router').RouteLocationNormalized} from
   * @param {import('vue-router').NavigationGuardNext} next
   */
  async function checkUserAuthentication(to, from, next) {
    try {
      // Skip authentication check for routes that declare `skipsAuth` in their meta
      if (routeSkipsAuth(to)) {
        return next()
      }
      const username = await auth.getUsername()
      // If username is returned, user is authenticated; otherwise, not authenticated
      if (username) {
        proceedAuthenticated(to, next)
      }
      else {
        proceedUnauthenticated(to, from, next)
      }
    }
    catch (error) {
      // history.state must be structured-clonable; axios errors carry
      // non-cloneable functions on `error.config`, so forward the message only.
      const message = error?.message ?? String(error)
      next(errorLocation(to, { error: message, reason: 'serverUnreachable' }))
    }
  }

  /**
   * Ensures the user has at least one project assigned. If no projects are
   * configured and the target route is not the error or login page, the user
   * is redirected to an error page.
   * @param {import('vue-router').RouteLocationNormalized} to
   * @param {import('vue-router').RouteLocationNormalized} from
   * @param {import('vue-router').NavigationGuardNext} next
   */
  function checkUserProjects(to, from, next) {
    const projects = config.get('projects', [])
    // No project given for this user
    if (!projects.length && ['error', 'login'].indexOf(to.name) === -1) {
      const location = errorLocation(to, { reason: 'noProjects' })
      next({ ...location, replace: false })
    }
    else {
      next()
    }
  }

  /**
   * Resets the page context and sets the page title from the route's `meta.title`.
   * The title can be a translation key string or an async function receiving the
   * core instance.
   * @param {import('vue-router').RouteLocationNormalized} to
   * @param {import('vue-router').RouteLocationNormalized} _from
   * @param {import('vue-router').NavigationGuardNext} next
   */
  async function preparePageContext({ meta }, _from, next) {
    core.clearPageContext()

    // Use title from the route meta as a function
    if (isFunction(meta?.title)) {
      core.pageTitle = await meta.title(core)
    }

    // Or use the title from the route meta as a translation key
    else if (isString(meta?.title)) {
      core.pageTitle = i18n.global.t(meta.title)
    }
    next()
  }

  /**
   * Resolves the project name from the route using `meta.projectParam`.
   * Returns null if the route doesn't declare a project param or if the
   * param is missing from the URL.
   * @param {import('vue-router').RouteMeta} meta
   * @param {Record<string, string>} params
   * @returns {string|null}
   */
  function getProjectFromRoute(meta, params) {
    const projectParam = meta.projectParam
    if (!projectParam || !params[projectParam]) {
      return null
    }
    return params[projectParam]
  }

  /**
   * Returns true if the user has  at least the required
   * the given project.
   * @param {string[]} allowedRole
   * @param {string} projectName
   * @returns {boolean}
   */
  function hasRequiredRole(allowedRole, projectName) {
    const currentRole = getRoleByProject(projectName)
    return hasRole(currentRole, allowedRole)
  }

  /**
   * Enforces role-based access control on routes in SERVER mode. Routes that
   * require specific roles must declare both `meta.allowedRole` (e.g. `['ADMIN']`)
   * and `meta.projectParam` (the route param name holding the project identifier,
   * e.g. `'name'`). The guard looks up the user's roles for that project and
   * allows access only if at least one role matches. Skipped entirely in
   * LOCAL/EMBEDDED modes where there is no role enforcement.
   * @param {import('vue-router').RouteLocationNormalized} to
   * @param {import('vue-router').RouteLocationNormalized} _from
   * @param {import('vue-router').NavigationGuardNext} next
   */
  function checkUserRole(to, _from, next) {
    const { meta, params } = to
    // Skip role checks in non-server modes where there is no role enforcement
    if (!isServer.value) {
      return next()
    }

    const allowedRole = get(meta, 'allowedRole', '')
    // If no roles are required, allow access without checking
    if (allowedRole.length === 0) {
      return next()
    }

    const projectName = getProjectFromRoute(meta, params)
    // If route requires roles but no project param is found, or user lacks required roles, deny access
    if (!projectName || !hasRequiredRole(allowedRole, projectName)) {
      return nextForbidden(next, to)
    }

    next()
  }

  /**
   * Restricts routes to specific application modes. If a route declares
   * `meta.allowedModes` (e.g. `['LOCAL', 'EMBEDDED']`), navigation is only
   * allowed when the current mode is in that list. Routes without
   * `allowedModes` are accessible in all modes.
   * @param {import('vue-router').RouteLocationNormalized} to
   * @param {import('vue-router').RouteLocationNormalized} _from
   * @param {import('vue-router').NavigationGuardNext} next
   */
  function checkMode(to, _from, next) {
    const { meta } = to
    const currentMode = config.get('mode')
    const allowedModes = get(meta, 'allowedModes', [])
    if (allowedModes.length === 0 || allowedModes.includes(currentMode)) {
      next()
    }
    else {
      nextForbidden(next, to)
    }
  }

  /**
   * Hides the routes still in development. A route whose record, or one of its parents, declares
   * `meta.experimental` only exists when the experimental setting is on: otherwise it is not
   * found, rather than forbidden, since there is nothing to ask access to.
   * @param {import('vue-router').RouteLocationNormalized} to
   * @param {import('vue-router').RouteLocationNormalized} _from
   * @param {import('vue-router').NavigationGuardNext} next
   */
  function checkExperimental(to, _from, next) {
    const isExperimentalRoute = to.matched.some(record => record.meta?.experimental)
    if (!isExperimentalRoute || isExperimental()) {
      return next()
    }
    next({ ...errorLocation(to, { reason: 'notFound' }), replace: false })
  }

  /**
   * Whether a navigation only changes the page of the document shown, as the viewer does while the
   * reader scrolls.
   * @param {import('vue-router').RouteLocationNormalized} to
   * @param {import('vue-router').RouteLocationNormalized} from
   * @returns {boolean}
   */
  function isDocumentPageChange(to, from) {
    const isDocumentRoute = DOCUMENT_ROUTES.includes(to.name)
    const samePath = to.path === from.path
    // The viewer writes its tab next to the first page it writes, which a tab click never does.
    const addsViewerTab = !from.query.tab && to.query.tab === 'viewer' && !!to.query.page
    const ignoredKeys = addsViewerTab ? ['page', 'tab'] : ['page']
    const toQuery = omit(to.query, ignoredKeys)
    const fromQuery = omit(from.query, ignoredKeys)
    const sameQuery = isEqual(toQuery, fromQuery)
    return isDocumentRoute && samePath && sameQuery
  }

  /**
   * Starts the NProgress loading bar at the beginning of each navigation.
   */
  function startProgress(to, from) {
    if (isDocumentPageChange(to, from)) {
      return
    }
    const { start } = useNProgress()
    start()
  }

  /**
   * Completes the NProgress loading bar after navigation settles.
   */
  function endProgress(to, from) {
    if (isDocumentPageChange(to, from)) {
      return
    }
    const { done } = useNProgress()
    setTimeout(done, 200)
  }

  trackPendingNavigation(router)
  router.beforeEach(checkMode)
  router.beforeEach(checkExperimental)
  router.beforeEach(checkUserAuthentication)
  router.beforeEach(checkUserRole)
  router.beforeEach(checkUserProjects)
  router.beforeEach(preparePageContext)
  router.beforeEach(startProgress)
  router.afterEach(endProgress)
}
