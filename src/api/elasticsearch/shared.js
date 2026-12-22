import { EventBus } from '@/utils/eventBus'

// Default query when none is provided
export const DEFAULT_QUERY = '*'

// Elasticsearch's default index.max_result_window: a larger `size` is refused with a 400.
export const MAX_RESULT_WINDOW = 10000

// Project statistics span projects whose index may not exist yet: elasticsearch
// rejects the whole request when any named index is missing, which would zero out
// the figures of every other project (icij/datashare#2384).
export const IGNORE_MISSING_INDEX = Object.freeze({ ignore_unavailable: true })

export const MATCH_NONE = Object.freeze({ match_none: {} })

/**
 * Emits an error event and re-throws the error.
 * @param {Error} error - The error to handle
 */
export function handleSearchError(error) {
  EventBus.emit('http::error', error)
  throw error
}

/**
 * Forwards an AbortSignal to an in-flight transport request so a superseded or
 * cancelled search stops promptly instead of finishing its long-poll. Returns a
 * teardown that detaches the listener once the request has settled.
 * @param {Promise} request - The transport request promise (exposes `.abort`).
 * @param {AbortSignal} [signal]
 * @returns {Function} Detaches the abort listener.
 */
function forwardAbortSignal(request, signal) {
  const abortRequest = () => request.abort?.()
  if (!signal) {
    return () => {}
  }
  // Already cancelled: abort immediately, nothing left to listen for.
  if (signal.aborted) {
    abortRequest()
    return () => {}
  }
  signal.addEventListener('abort', abortRequest)
  return () => signal.removeEventListener('abort', abortRequest)
}

/**
 * Emits the global search error for genuine failures only. A request the caller
 * has already cancelled must not raise a user-facing error (e.g. the 401
 * "logged out" toast) for a result that will be discarded.
 * @param {Error} error
 * @param {AbortSignal} [signal]
 */
function emitSearchErrorUnlessAborted(error, signal) {
  if (!signal?.aborted) {
    EventBus.emit('http::error', error)
  }
}

/**
 * Awaits an async-search transport request with cancellation wired in: the
 * signal aborts the in-flight request, and only genuine failures surface.
 * @param {Promise} request - The transport request promise (exposes `.abort`).
 * @param {AbortSignal} [signal]
 * @returns {Promise<Object>} The response body.
 */
export async function abortableSearchRequest(request, signal) {
  const stopForwardingAbort = forwardAbortSignal(request, signal)
  try {
    return await request
  }
  catch (error) {
    emitSearchErrorUnlessAborted(error, signal)
    throw error
  }
  finally {
    stopForwardingAbort()
  }
}

export function sharedPlugin(Client) {
  /**
   * Internal search method with error handling.
   * @private
   * @param {Object} params - Search parameters
   * @param {AbortSignal} [params.signal] - Aborts the request
   * @returns {Promise<Object>} Search results
   */
  Client.prototype._search = function ({ signal, ...params } = {}) {
    return abortableSearchRequest(this.search(params), signal)
  }

  /**
   * Submits an async search. Returns the async envelope: either a completed
   * result (is_running:false) or a running handle ({ id, is_running:true }).
   * @param {Object} options
   * @param {string} options.index - Comma-separated index list
   * @param {Object} options.body - The search body (from buildSearchDocsBody)
   * @param {string} options.waitForCompletionTimeout - ES duration, e.g. '1s'
   * @param {string} options.keepAlive - ES duration, e.g. '5m'
   * @param {AbortSignal} [options.signal] - Cancels the in-flight request.
   * @returns {Promise<Object>} The async search envelope
   */
  Client.prototype.submitAsyncSearch = function ({ index, body, waitForCompletionTimeout, keepAlive, signal }) {
    const request = this.transport.request({
      method: 'POST',
      path: `/${index}/_async_search`,
      query: { wait_for_completion_timeout: waitForCompletionTimeout, keep_alive: keepAlive },
      body
    })
    return abortableSearchRequest(request, signal)
  }

  /**
   * Polls a running async search by id.
   * @param {string} id - The async search id
   * @param {Object} [options]
   * @param {string} [options.waitForCompletionTimeout] - ES duration, e.g. '1s'
   * @param {AbortSignal} [options.signal] - Cancels the in-flight request.
   * @returns {Promise<Object>} The async search envelope
   */
  Client.prototype.getAsyncSearch = function (id, { waitForCompletionTimeout, signal } = {}) {
    const request = this.transport.request({
      method: 'GET',
      path: `/_async_search/${encodeURIComponent(id)}`,
      query: { wait_for_completion_timeout: waitForCompletionTimeout }
    })
    return abortableSearchRequest(request, signal)
  }

  /**
   * Deletes a stored async search to free its server-side storage. Used for
   * fire-and-forget cleanup, so it deliberately does NOT emit http::error;
   * callers should swallow rejections.
   * @param {string} id - The async search id
   * @returns {Promise<Object>} The deletion acknowledgement
   */
  Client.prototype.deleteAsyncSearch = function (id) {
    return this.transport.request({
      method: 'DELETE',
      path: `/_async_search/${encodeURIComponent(id)}`
    })
  }
}
