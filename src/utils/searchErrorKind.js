const SYNTAX_PATTERN = /Failed to parse query|Cannot parse/
const MISSING_INDEX = '[index_not_found_exception]'
const NETWORK_STATUSES = [502, 503]
const STATUS_KINDS = {
  400: 'rejected',
  403: 'forbidden',
  500: 'server'
}
const ASYNC_SEARCH_TIMEOUT = 'Async search exceeded the maximum wait time'

function bodyError(error) {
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
  const isGatewayError = NETWORK_STATUSES.includes(error?.status) && !bodyError(error)
  return isGatewayError || error?.displayName === 'ConnectionFault'
}

export function searchErrorKind(error) {
  const status = error?.status
  const message = error?.message ?? ''
  if (SYNTAX_PATTERN.test(message)) {
    return 'syntax'
  }
  if (status === 403 && isCsrf(error)) {
    return 'csrf'
  }
  if (status === 401) {
    return 'session'
  }
  if (isTimeout(error)) {
    return 'timeout'
  }
  if (isNetwork(error)) {
    return 'network'
  }
  if (status === 404 && message.includes(MISSING_INDEX)) {
    return 'missing'
  }
  if (status === 502) {
    return 'server'
  }
  return STATUS_KINDS[status] ?? 'unknown'
}
