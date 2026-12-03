import { searchErrorKind } from '@/utils/searchErrorKind'

describe('searchErrorKind', () => {
  it.each([
    [{ status: 400, message: '[query_shard_exception] Failed to parse query [foo"]' }, 'syntax'],
    [{ status: 500, message: '[parse_exception] Cannot parse' }, 'syntax'],
    [{ status: 403, message: 'Request failed with status code 403', response: { data: { error: 'CSRF token wrong or missing' } } }, 'csrf'],
    [{ status: 403, message: 'CSRF token wrong or missing' }, 'csrf'],
    [{ status: 403, message: 'Request failed with status code 403', response: { data: { error: 'forbidden' } } }, 'forbidden'],
    [{ status: 401, message: 'Unauthorized' }, 'session'],
    [{ status: 502 }, 'network'],
    [{ status: 503 }, 'network'],
    [{ status: 504 }, 'timeout'],
    [{ status: 502, response: { data: { error: 'async search submitted but response could not be parsed' } } }, 'server'],
    [{ status: 503, response: { data: { error: { root_cause: [{ type: 'no_shard_available_action_exception' }] } } } }, 'server'],
    [{ status: 503, response: { data: { error: 'search unavailable' } } }, 'server'],
    [{ status: 400, message: '[query_shard_exception] No mapping found for [x] in order to sort on' }, 'rejected'],
    [{ status: 404, message: '[index_not_found_exception] no such index [foo]' }, 'missing'],
    [{ status: 404, message: '[resource_not_found_exception] async search not found' }, 'unknown'],
    [{ displayName: 'ConnectionFault', message: 'Network Error' }, 'network'],
    [{ displayName: 'RequestTimeout', message: 'timeout of 60000ms exceeded' }, 'timeout'],
    [new Error('Async search exceeded the maximum wait time'), 'timeout'],
    [{ status: 400, message: 'Request failed with status code 400' }, 'rejected'],
    [{ status: 404, message: 'Request failed with status code 404' }, 'unknown'],
    [{ status: 500, message: 'Request failed with status code 500' }, 'server'],
    [{ status: 418, message: 'Request failed with status code 418' }, 'unknown'],
    [new TypeError('x is undefined'), 'unknown'],
    ['boom', 'unknown'],
    [null, 'unknown']
  ])('classifies %j as %s', (error, expected) => {
    expect(searchErrorKind(error)).toBe(expected)
  })
})
