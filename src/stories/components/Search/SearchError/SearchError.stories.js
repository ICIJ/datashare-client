import SearchError from '@/views/Search/SearchError'
import { useSearchStore } from '@/store/modules'

const withError = error => ({
  decorators: [
    () => ({
      setup() {
        const searchStore = useSearchStore()
        searchStore.setError(error)
      },
      template: '<story />'
    })
  ]
})

export default {
  title: 'Components/Search/SearchError',
  component: SearchError
}

export const Syntax = withError({ status: 500, message: '[query_shard_exception] Failed to parse query [foo AND (]' })
export const Csrf = withError({ status: 403, message: 'Request failed with status code 403', response: { data: { error: 'CSRF token wrong or missing' } } })
export const Session = withError({ status: 401, message: 'Request failed with status code 401' })
export const Network = withError({ displayName: 'ConnectionFault', message: 'Network Error' })
export const Timeout = withError({ displayName: 'RequestTimeout', message: 'timeout of 30000ms exceeded' })
export const Rejected = withError({ status: 400, message: 'Request failed with status code 400' })
export const Forbidden = withError({ status: 403, message: 'Request failed with status code 403' })
export const Missing = withError({ status: 404, message: '[index_not_found_exception] no such index [local-datashare]' })
export const Server = withError({
  status: 502,
  message: 'Request failed with status code 502',
  response: { data: { error: 'async search submitted but response could not be parsed' } }
})
export const Unknown = withError(new Error('Something unexpected'))
