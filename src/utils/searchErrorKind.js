import { SEARCH_ERROR_KIND } from '@/enums/searchErrorKinds'

const SYNTAX_PATTERN = /Failed to parse query|Cannot parse/
const MISSING_INDEX = '[index_not_found_exception]'
const NETWORK_STATUSES = [502, 503]
const STATUS_KINDS = Object.freeze({
  400: SEARCH_ERROR_KIND.REJECTED,
  403: SEARCH_ERROR_KIND.FORBIDDEN,
  500: SEARCH_ERROR_KIND.SERVER
})
const ASYNC_SEARCH_TIMEOUT = 'Async search exceeded the maximum wait time'

export function bodyError(error) {
  const value = error?.response?.data?.error
  return typeof value === 'string' ? value : ''
}

function isCsrf(error) {
  const message = error?.message ?? ''
  return message.includes('CSRF') || bodyError(error).includes('CSRF')
}

function isTimeout(error) {
  const message = error?.message ?? ''
  const isRequestTimeout = error?.displayName === 'RequestTimeout'
  const isAsyncTimeout = message.includes(ASYNC_SEARCH_TIMEOUT)
  return isRequestTimeout || isAsyncTimeout || error?.status === 504
}

function isNetwork(error) {
  const isGatewayError = NETWORK_STATUSES.includes(error?.status) && !error?.response?.data?.error
  return isGatewayError || error?.displayName === 'ConnectionFault'
}

export function searchErrorKind(error) {
  const status = error?.status
  const message = error?.message ?? ''
  if (SYNTAX_PATTERN.test(message)) {
    return SEARCH_ERROR_KIND.SYNTAX
  }
  if (status === 403 && isCsrf(error)) {
    return SEARCH_ERROR_KIND.CSRF
  }
  if (status === 401) {
    return SEARCH_ERROR_KIND.SESSION
  }
  if (isTimeout(error)) {
    return SEARCH_ERROR_KIND.TIMEOUT
  }
  if (isNetwork(error)) {
    return SEARCH_ERROR_KIND.NETWORK
  }
  if (status === 404 && message.includes(MISSING_INDEX)) {
    return SEARCH_ERROR_KIND.MISSING
  }
  if (NETWORK_STATUSES.includes(status)) {
    return SEARCH_ERROR_KIND.SERVER
  }
  return STATUS_KINDS[status] ?? SEARCH_ERROR_KIND.UNKNOWN
}
