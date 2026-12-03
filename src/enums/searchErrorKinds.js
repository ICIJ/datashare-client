export const SEARCH_ERROR_KIND = Object.freeze({
  SYNTAX: 'syntax',
  CSRF: 'csrf',
  SESSION: 'session',
  NETWORK: 'network',
  TIMEOUT: 'timeout',
  REJECTED: 'rejected',
  FORBIDDEN: 'forbidden',
  MISSING: 'missing',
  SERVER: 'server',
  UNKNOWN: 'unknown'
})

export const SEARCH_ERROR_ACTION = Object.freeze({
  RELOAD: 'reload',
  LOGIN: 'login',
  RETRY: 'retry'
})
