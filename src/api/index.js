import findKey from 'lodash/findKey'
import isNull from 'lodash/isNull'
import join from 'lodash/join'
import omitBy from 'lodash/omitBy'
import toLower from 'lodash/toLower'
import trim from 'lodash/trim'
import settings from '@/utils/settings'

const Method = Object.freeze({
  POST: 'POST',
  PUT: 'PUT',
  UPDATE: 'UPDATE',
  DELETE: 'DELETE',
  GET: 'GET',
  HEAD: 'HEAD'
})

// The only statuses that mean "this document's source will not be served".
// See Api#isDocumentDownloadable.
const DOWNLOAD_REFUSED_STATUSES = [403, 404, 413]

export class Api {
  constructor(_axios, _EventBus, _elasticsearch) {
    this.axios = _axios
    this.eventBus = _EventBus
    this.elasticsearch = _elasticsearch
  }

  tree(path) {
    const segments = trim(path, '/').split(/[\\/]/)
    const encodedPath = segments.map(encodeURIComponent).join('/')
    return this.sendAction('/api/tree/' + encodedPath, { method: Method.GET })
  }

  index({ ocr = false, filter = true, language = null, path = null, defaultProject = null } = {}) {
    const textLanguage = findKey(settings.ocrVariants, codes => codes.includes(language)) ?? language
    const trimedPath = trim(path, '/')
    const options = omitBy(
      { ocr, path: trimedPath, filter, language: textLanguage, ocrLanguage: language, defaultProject },
      isNull
    )
    const data = { options }
    return this.sendActionAsText(`/api/task/batchUpdate/index`, { method: Method.POST, data })
  }

  indexPath(path, options = {}) {
    return this.index({ ...options, path })
  }

  runBatchDownload(options) {
    return this.sendAction('/api/task/batchDownload', { method: Method.POST, data: { options } })
  }

  findNames(pipeline, { syncModels = true, defaultProject = null } = {}) {
    const options = omitBy({ syncModels, defaultProject }, isNull)
    const data = { options }
    return this.sendActionAsText(`/api/task/findNames/${pipeline}`, { method: Method.POST, data })
  }

  stopPendingTasks({ type = null, ...filters } = {}) {
    const params = { ...filters, type }
    return this.sendAction('/api/task/stop', { method: Method.PUT, params })
  }

  stopTask(name) {
    return this.sendActionAsText(`/api/task/stop/${encodeURIComponent(name)}`, { method: Method.PUT })
  }

  removeTask(name) {
    return this.sendAction(`/api/task/clean/${encodeURIComponent(name)}`, { method: Method.DELETE })
  }

  removeDoneTasks({ type = null, ...filters } = {}) {
    const params = { ...filters, type }
    return this.sendAction('/api/task/clean', { method: Method.POST, params })
  }

  getTasks({ type = null, from = 0, size = 10, order = 'asc', sort, ...filters } = {}) {
    const params = { ...filters, type, from, size, order, sort }
    return this.sendAction('/api/task', { params })
  }

  getTask(id) {
    return this.sendAction(`/api/task/${id}`)
  }

  getContentTypeCategories(contentTypes) {
    return this.sendAction('/api/contentType/categories', {
      method: Method.POST,
      data: contentTypes,
    })
  }

  createIndex(index) {
    return this.sendActionAsText(`/api/index/${index}`, { method: Method.PUT })
  }

  createProject(data) {
    return this.sendAction(`/api/project/`, { method: Method.POST, data })
  }

  updateProject(data) {
    const { name } = data
    return this.sendActionAsText(`/api/project/${name}`, { method: Method.PUT, data })
  }

  removeProject(name) {
    return this.sendActionAsText(`/api/project/${name}`, { method: Method.DELETE })
  }

  removeProjects() {
    return this.sendActionAsText(`/api/project/`, { method: Method.DELETE })
  }

  getProject(project) {
    return this.sendAction(`/api/project/${project}`)
  }

  // uid is an exact match and takes precedence over q server-side: use it to resolve one known
  // user, q to search. omitBy drops the nulls, so passing { uid } alone sends no q.
  getUsers({ domain = 'default', index = null, uid = null, q = null, sort = null, desc = null, from = 0, size = 10, noRole = true } = {}) {
    const params = omitBy({ domain, index, uid, q, sort, desc, from, size, noRole }, isNull)
    return this.sendAction('/api/users/admin', { method: Method.GET, params })
  }

  updateUser(uid, data) {
    return this.sendAction(`/api/users/admin/${encodeURIComponent(uid)}`, { method: Method.PUT, data })
  }

  grantUserRole(uid, project, role) {
    return this.sendActionAsText(
      `/api/users/admin/${encodeURIComponent(uid)}/index/${encodeURIComponent(project)}?role=${encodeURIComponent(role)}`,
      { method: Method.PUT }
    )
  }

  revokeUserRole(uid, project, { ifExists = false } = {}) {
    const params = { ifExists }
    return this.sendActionAsText(`/api/users/admin/${encodeURIComponent(uid)}/index/${encodeURIComponent(project)}`, {
      method: Method.DELETE,
      params
    })
  }

  // role is 'domain_admin' or 'instance_admin' (case-insensitive on the backend); domain is only
  // meaningful for domain_admin (ignored for instance_admin) and defaults server-side to 'default'.
  grantInstanceRole(uid, role, domain = null) {
    const params = omitBy({ role, domain }, isNull)
    return this.sendAction(`/api/users/admin/${encodeURIComponent(uid)}/role`, { method: Method.PUT, params })
  }

  revokeInstanceRole(uid, role, domain = null) {
    const params = omitBy({ role, domain }, isNull)
    return this.sendAction(`/api/users/admin/${encodeURIComponent(uid)}/role`, { method: Method.DELETE, params })
  }

  createUser({ uid, email, name, provider, password } = {}) {
    const data = { login: uid, email, name, provider, password }
    return this.sendAction('/api/users', { method: Method.POST, data })
  }

  deleteUser(uid) {
    return this.sendActionAsText(`/api/users/admin/${encodeURIComponent(uid)}`, { method: Method.DELETE })
  }

  getPathBanners(project) {
    return this.sendAction(`/api/${project}/pathBanners`)
  }

  savePathBanner(project, path, data) {
    return this.sendAction(`/api/${project}/pathBanners${path}`, { method: Method.PUT, data })
  }

  deletePathBanner(project, path) {
    return this.sendActionAsText(`/api/${project}/pathBanners${path}`, { method: Method.DELETE })
  }

  getVersion() {
    return this.sendAction('/version')
  }

  /**
   * Same payload as `getVersion`, without `sendAction`'s `http::error` emission.
   *
   * This is a routing probe fired before searches: on a backend where /version
   * fails (older version, blocking proxy, expired session), emitting would
   * toast a global error on every search even though the search itself works.
   * @param {Object} [config={}] - Extra axios request configuration
   * @returns {Promise<Object|null>} The version payload
   */
  async getVersionSilently(config = {}) {
    const response = await this.axios?.request({ url: Api.getFullUrl('/version'), ...config })
    return response ? response.data : null
  }

  getSettings() {
    return this.sendAction('/settings')
  }

  setSettings(settings) {
    const headers = { 'Content-Type': 'application/json; charset=utf-8' }
    const responseType = 'text'
    return this.sendAction('/api/settings', { method: 'PATCH', data: { data: settings }, headers, responseType })
  }

  removeNamedEntitiesByMentionNorm(project, mentionNorm) {
    return this.sendActionAsText(`/api/${project}/namedEntities/hide/${mentionNorm}`, { method: Method.PUT })
  }

  getPages({ index, id, routing }) {
    return this.sendAction(`/api/${index}/documents/pages/${id}`, { method: Method.GET, params: { routing } })
  }

  getSource(document, config = {}) {
    return this.sendAction(document.url, config)
  }

  getStarredDocuments(project) {
    return this.sendAction(`/api/${project}/documents/starred`)
  }

  starDocuments(project, data) {
    return this.sendActionAsText(`/api/${project}/documents/batchUpdate/star`, { method: Method.POST, data })
  }

  unstarDocuments(project, data) {
    return this.sendActionAsText(`/api/${project}/documents/batchUpdate/unstar`, { method: Method.POST, data })
  }

  getTags(project, documentId) {
    return this.sendAction(`/api/${project}/documents/tags/${documentId}`)
  }

  tagDocument(project, documentId, routingId, data) {
    return this.sendActionAsText(`/api/${project}/documents/tag/${documentId}?routing=${routingId}`, {
      method: Method.PUT,
      data
    })
  }

  untagDocument(project, documentId, routingId, data) {
    return this.sendActionAsText(`/api/${project}/documents/untag/${documentId}?routing=${routingId}`, {
      method: Method.PUT,
      data
    })
  }

  tagDocuments(project, docIds, tags) {
    return this.sendActionAsText(`/api/${project}/documents/batchUpdate/tag`, {
      method: Method.POST,
      data: { docIds, tags }
    })
  }

  untagDocuments(project, docIds, tags) {
    return this.sendActionAsText(`/api/${project}/documents/batchUpdate/untag`, {
      method: Method.POST,
      data: { docIds, tags }
    })
  }

  getDocumentSlice(project, documentId, offset, limit, targetLanguage = null, routing = null) {
    const params = { limit, offset, routing, targetLanguage }
    return this.sendAction(`/api/${project}/documents/content/${documentId}`, { method: Method.GET, params })
  }

  searchDocument(project, documentId, query, targetLanguage, routing = null) {
    const params = { query, routing, targetLanguage }
    return this.sendAction(`/api/${project}/documents/searchContent/${documentId}`, { method: Method.GET, params })
  }

  batchSearch(name, csvFile, description, project, phraseMatch, fuzziness, published, queryTemplate, uri) {
    const data = new FormData()
    data.append('name', name)
    data.append('csvFile', csvFile)
    data.append('description', description)
    data.append('phrase_matches', phraseMatch)
    data.append('fuzziness', fuzziness)
    data.append('published', published)
    data.append('query_template', queryTemplate)
    data.append('uri', uri)
    return this.sendActionAsText(`/api/task/batchSearch/${project}`, { method: Method.POST, data })
  }

  getBatchSearch(batchId) {
    return this.sendAction(`/api/batch/search/${batchId}`)
  }

  getBatchSearchQueries(batchId, from = 0, size = 100, search = null, sort = 'query_number', order = 'asc') {
    const params = { from, size, search, sort, order }
    return this.sendAction(`/api/batch/search/${batchId}/queries`, { method: Method.GET, params })
  }

  getBatchSearches(
    from = 0,
    size = 100,
    sort = 'batch_date',
    order = 'asc',
    query = '*',
    field = 'all',
    project = [],
    state = [],
    batchDate = null,
    publishState = null
  ) {
    const searchParams = new URLSearchParams()

    const queryData = {
      from,
      size,
      sort,
      order,
      query,
      field,
      project: project.length ? project : null,
      state: state.length ? state : null,
      batchDate,
      publishState
    }

    for (const q in queryData) {
      if (queryData[q]) {
        searchParams.append(q, queryData[q])
      }
    }

    return this.sendAction('/api/batch/search?' + searchParams, { method: Method.GET })
  }

  getBatchSearchResults(
    batchId,
    from = 0,
    size = 100,
    queries = [],
    sort = 'doc_nb',
    order = 'desc',
    contentTypes = [],
    queriesExcluded = false
  ) {
    const data = { from, size, queries, sort, order, contentTypes, queriesExcluded }
    return this.sendAction(`/api/batch/search/result/${batchId}`, { method: Method.POST, data })
  }

  relaunchBatchSearch(batchId, name, description) {
    const data = { name, description }
    return this.sendActionAsText(`/api/task/batchSearch/copy/${batchId}`, { method: Method.POST, data })
  }

  removeBatchSearch(batchId) {
    return this.sendActionAsText(`/api/batch/search/${batchId}`, { method: Method.DELETE })
  }

  removeBatchSearches() {
    return this.sendActionAsText('/api/batch/search', { method: Method.DELETE })
  }

  updateBatchSearch(batchId, { name, description, published }) {
    const data = { name, description, published }
    return this.sendAction(`/api/batch/search/${batchId}`, { method: 'PATCH', data: { data } })
  }

  static getFullUrl(path) {
    const base = import.meta.env.VITE_DS_HOST || `${window.location.protocol}//${window.location.host}`
    const url = new URL(path, base)
    return url.href
  }

  /**
   * Probe whether a document's source can be downloaded.
   *
   * This deliberately bypasses `sendAction`: 403, 404 and 413 are expected
   * answers from this endpoint, and `sendAction` would emit an `http::error`
   * on the event bus for each one, spraying error notifications across a
   * results page.
   *
   * Only those three statuses count as a refusal. Anything else the probe
   * cannot interpret — a server or proxy that doesn't route HEAD, a 5xx, a
   * transport failure — leaves the document downloadable, so a probe we
   * cannot read never hides a download that would in fact work.
   *
   * @param {string} index - The project index of the document
   * @param {string} id - The document id
   * @param {string} routing - The routing (the root document id)
   * @returns {Promise<boolean>} False only when the backend explicitly refuses
   */
  async isDocumentDownloadable(index, id, routing) {
    const url = Api.getFullUrl(`/api/${index}/documents/src/${id}`)
    const validateStatus = () => true
    try {
      const response = await this.axios.request({ url, method: Method.HEAD, params: { routing }, validateStatus })
      const { status } = response
      // An expired session says nothing about the document. Report it like any
      // other request so the app can offer to log back in, and leave the
      // document downloadable rather than greying out the whole page.
      if (status === 401) {
        this.eventBus?.emit('http::error', { response })
        return true
      }
      return !DOWNLOAD_REFUSED_STATUSES.includes(status)
    }
    catch {
      return true
    }
  }

  /**
   * Probe the structure artifact manifest of a document, or null when there is
   * none.
   *
   * The structure endpoints bypass `sendAction`, which pushes every rejection
   * onto the `http::error` bus: a document with no artifact answers 404, which
   * is the common case and not an error worth a toast. Unlike
   * `isDocumentDownloadable`, a probe we cannot read fails closed, because a
   * button that 404s on click is worse than no button at all.
   */
  async getStructureManifest(index, id, routing) {
    const url = Api.getFullUrl(`/api/${index}/artifacts/structure/${id}`)
    const validateStatus = () => true
    try {
      const response = await this.axios.request({ url, method: Method.GET, params: { routing }, validateStatus })
      const { status, data } = response
      // An expired session says nothing about the artifact. Report it so the
      // app can offer to log back in, and hide the button either way.
      if (status === 401) {
        this.eventBus?.emit('http::error', { response })
        return null
      }
      return status === 200 ? data : null
    }
    catch {
      return null
    }
  }

  /**
   * Fetch one page (1-based) of a document's structure artifact, as Markdown.
   * Bypasses `sendAction` for the reason given on `getStructureManifest`, all
   * the more so as a download fans out one request per page: the caller reports
   * a failure once instead of once per page. The `format` parameter is omitted
   * because `md` is the server-side default.
   */
  async getStructurePage(index, id, page, routing) {
    const url = Api.getFullUrl(`/api/${index}/artifacts/structure/${id}/${page}`)
    const { data } = await this.requestArtifact({ url, params: { routing }, responseType: 'text' })
    return data
  }

  /**
   * Count a query's occurrences in a document's markdown structure pages,
   * per page. Bypasses `sendAction` because it runs on every (throttled)
   * keystroke: the caller degrades a failure to zero occurrences instead of
   * toasting it.
   */
  async searchStructurePages(index, id, query, routing) {
    const url = Api.getFullUrl(`/api/${index}/artifacts/structure/search/${id}`)
    const { data } = await this.requestArtifact({ url, params: { query, routing } })
    return data
  }

  /**
   * Request an artifact endpoint outside `sendAction`, while still reporting an
   * expired session on the error bus. Without this, callers that degrade a
   * failure to "no results" would swallow a 401 and never offer a re-login.
   */
  async requestArtifact(config) {
    try {
      return await this.axios.request({ method: Method.GET, ...config })
    }
    catch (error) {
      if (error.response?.status === 401) {
        this.eventBus?.emit('http::error', error)
      }
      throw error
    }
  }

  login(username, password) {
    return this.sendAction('/auth/login', {
      method: Method.POST,
      data: { username, password }
    })
  }

  getUser() {
    return this.sendAction('/api/users/me')
  }

  getUserPermissions() {
    return this.sendAction('/api/users/me/permissions')
  }

  getHistoryEvents(type, from, size, sort, desc, projects) {
    sort = sort ?? 'modification_date'
    desc = desc ?? true
    const params = { type, from, size, sort, desc, projects }
    return this.sendAction('/api/users/me/history', { method: Method.GET, params })
  }

  addHistoryEvent(projectIds, type, name, uri) {
    const data = { projectIds, type, name, uri }
    return this.sendActionAsText('/api/users/me/history', { method: Method.PUT, data })
  }

  renameHistoryEvent(eventId, name, type = 'SEARCH') {
    return this.sendAction('/api/users/me/history', {
      method: Method.PUT,
      data: { eventId, name, type }
    })
  }

  removeHistoryEvents(type) {
    return this.sendAction('/api/users/me/history', { method: Method.DELETE, params: { type } })
  }

  removeHistoryEvent(id) {
    return this.sendAction('/api/users/me/history/event', { method: Method.DELETE, params: { id } })
  }

  setMarkAsRecommended(project, data) {
    return this.sendActionAsText(`/api/${project}/documents/batchUpdate/recommend`, { method: Method.POST, data })
  }

  setUnmarkAsRecommended(project, data) {
    return this.sendActionAsText(`/api/${project}/documents/batchUpdate/unrecommend`, { method: Method.POST, data })
  }

  getRecommendationsByDocuments(project, docId) {
    return this.sendAction(`/api/users/recommendationsby?project=${project}&docIds=${docId}`)
  }

  getRecommendationsByProject(project) {
    return this.sendAction('/api/users/recommendations', { method: Method.GET, params: { project } })
  }

  getDocumentUserRecommendations(from, size, project) {
    const params = { from, size, project }
    return this.sendAction('/api/document-user-recommendation/', { method: Method.GET, params })
  }

  getDocumentsRecommendedBy(project, users = []) {
    const userids = join(users)
    return this.sendAction(`/api/${project}/documents/recommendations`, { method: Method.GET, params: { userids } })
  }

  getNerPipelines() {
    return this.sendAction('/api/ner/pipelines')
  }

  getApiKeys(userId) {
    return this.sendAction(`/api/key/${userId}/keys`, { method: Method.GET })
  }

  addApiKey(userId, data) {
    return this.sendAction(`/api/key/${userId}/keys`, { method: Method.POST, data })
  }

  removeApiKeyByHash(userId, hashedKey) {
    return this.sendActionAsText(`/api/key/${userId}/keys/${hashedKey}`, { method: Method.DELETE })
  }

  getPlugins(query = '') {
    return this.sendAction(`/api/plugins?filter=.*${toLower(query)}.*`)
  }

  installPluginFromId(pluginId) {
    return this.sendAction(`/api/plugins/install?id=${pluginId}`, { method: Method.PUT })
  }

  installPluginFromUrl(pluginUrl) {
    return this.sendAction(`/api/plugins/install?url=${pluginUrl}`, { method: Method.PUT })
  }

  uninstallPluginFromId(pluginId) {
    return this.sendAction(`/api/plugins/uninstall?id=${pluginId}`, { method: Method.DELETE })
  }

  getExtensions(query = '') {
    return this.sendAction(`/api/extensions?filter=.*${toLower(query)}.*`)
  }

  installExtensionFromId(extensionId) {
    return this.sendAction(`/api/extensions/install?id=${extensionId}`, { method: Method.PUT })
  }

  installExtensionFromUrl(extensionUrl) {
    return this.sendAction(`/api/extensions/install?url=${extensionUrl}`, { method: Method.PUT })
  }

  uninstallExtensionFromId(extensionId) {
    return this.sendAction(`/api/extensions/uninstall?id=${extensionId}`, { method: Method.DELETE })
  }

  ocrLanguages() {
    return this.sendAction('/api/settings/ocr/languages')
  }

  textLanguages() {
    return this.sendAction('/api/settings/text/languages')
  }

  /**
   * The ontology of a structured-entity data model, as the backend reads it from the bundled
   * followthemoney resource: type labels, featured and caption property lists, edge definitions,
   * and a label, range and stub flag per property.
   *
   * Named for the `StructuredEntity` record it describes, not `getModel`, which `useSchema`
   * already uses for content-type models.
   *
   * @param {string} [name='ftm'] - The data model name
   * @returns {Promise<Object>} The ontology
   */
  getStructuredEntityModel(name = 'ftm') {
    return this.sendAction(`/api/models/${name}`)
  }

  getMappingsByFields(projectIds, fields) {
    return this.sendActionAsText(`/api/index/search/${projectIds}/_mapping/field/${fields}`, { method: Method.GET })
  }

  // Elasticsearch info endpoint
  getElasticsearchInfo() {
    return this.sendAction('/api/index')
  }

  // Snapshot Repository endpoints
  getSnapshotRepositories() {
    return this.sendAction('/api/index/_snapshot')
  }

  getSnapshotRepository(repository) {
    return this.sendAction(`/api/index/_snapshot/${encodeURIComponent(repository)}`)
  }

  createSnapshotRepository(repository, config = {}) {
    return this.sendAction(`/api/index/_snapshot/${encodeURIComponent(repository)}`, {
      method: Method.PUT,
      data: config
    })
  }

  deleteSnapshotRepository(repository) {
    return this.sendAction(`/api/index/_snapshot/${encodeURIComponent(repository)}`, {
      method: Method.DELETE
    })
  }

  // Snapshot endpoints
  getSnapshots(repository) {
    return this.sendAction(`/api/index/_snapshot/${encodeURIComponent(repository)}/_all`)
  }

  createSnapshot(repository, snapshot, options = {}) {
    const params = options.waitForCompletion ? { wait_for_completion: true } : {}
    return this.sendAction(`/api/index/_snapshot/${encodeURIComponent(repository)}/${encodeURIComponent(snapshot)}`, {
      method: Method.PUT,
      params,
      data: options.body || {}
    })
  }

  deleteSnapshot(repository, snapshot) {
    return this.sendAction(`/api/index/_snapshot/${encodeURIComponent(repository)}/${encodeURIComponent(snapshot)}`, {
      method: Method.DELETE
    })
  }

  restoreSnapshot(repository, snapshot, options = {}) {
    const params = options.waitForCompletion ? { wait_for_completion: true } : {}
    return this.sendAction(`/api/index/_snapshot/${encodeURIComponent(repository)}/${encodeURIComponent(snapshot)}/_restore`, {
      method: Method.POST,
      params,
      data: options.body || {}
    })
  }

  // Index management endpoints
  closeIndex(index) {
    return this.sendAction(`/api/index/${encodeURIComponent(index)}/_close`, {
      method: Method.POST,
      params: { ignore_unavailable: true }
    })
  }

  openIndex(index) {
    return this.sendAction(`/api/index/${encodeURIComponent(index)}/_open`, {
      method: Method.POST,
      params: { ignore_unavailable: true }
    })
  }

  getClusterNodesSettings() {
    return this.sendAction('/api/index/_nodes/settings')
  }

  async sendAction(url, config = {}) {
    try {
      const r = await this.axios?.request({ url: Api.getFullUrl(url), ...config })
      return r ? r.data : null
    }
    catch (error) {
      this.eventBus?.emit('http::error', error)
      throw error
    }
  }

  async sendActionAsText(url, config = {}) {
    const headers = { 'Content-Type': 'text/plain;charset=UTF-8' }
    const responseType = 'text'
    return this.sendAction(url, { headers, responseType, ...config })
  }
}
