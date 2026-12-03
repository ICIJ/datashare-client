import { searchErrorKind } from '@/utils/searchErrorKind'

describe('searchErrorKind', () => {
  it.each([
    [{ status: 400, message: '[query_shard_exception] Failed to parse query [foo"]' }, 'syntax'],
    [{ status: 500, message: '[parse_exception] Cannot parse' }, 'syntax'],
    [{ status: 403, message: 'Request failed with status code 403', response: { data: { error: 'CSRF token wrong or missing' } } }, 'csrf'],
    [{ status: 403, message: 'CSRF token wrong or missing' }, 'csrf'],
    [{ status: 403, message: 'Request failed with status code 403', response: { data: { error: 'forbidden' } } }, 'unknown'],
    [{ status: 401, message: 'Unauthorized' }, 'session'],
    [{ status: 502 }, 'network'],
    [{ status: 503 }, 'network'],
    [{ status: 504 }, 'network'],
    [{ displayName: 'ConnectionFault', message: 'Network Error' }, 'network'],
    [{ displayName: 'RequestTimeout', message: 'timeout of 60000ms exceeded' }, 'timeout'],
    [new Error('Async search exceeded the maximum wait time'), 'timeout'],
    [{ status: 400, message: 'Request failed with status code 400' }, 'unknown'],
    [new TypeError('x is undefined'), 'unknown'],
    ['boom', 'unknown'],
    [null, 'unknown']
  ])('classifies %j as %s', (error, expected) => {
    expect(searchErrorKind(error)).toBe(expected)
  })
})
