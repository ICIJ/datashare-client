const SYNTAX_PATTERN = /\[(query_shard|parse)_exception\]/
const NETWORK_STATUSES = [502, 503, 504]
const STATUS_KINDS = {
  400: 'rejected',
  403: 'forbidden',
  404: 'missing',
  500: 'server'
}
const ASYNC_SEARCH_TIMEOUT = 'Async search exceeded the maximum wait time'

function isCsrf(error) {
  const message = error?.message ?? ''
  const bodyError = error?.response?.data?.error
  const body = typeof bodyError === 'string' ? bodyError : ''
  return message.includes('CSRF') || body.includes('CSRF')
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
  if (error?.displayName === 'RequestTimeout' || message.includes(ASYNC_SEARCH_TIMEOUT)) {
    return 'timeout'
  }
  if (NETWORK_STATUSES.includes(status) || error?.displayName === 'ConnectionFault') {
    return 'network'
  }
  return STATUS_KINDS[status] ?? 'unknown'
}
