import { getCookie } from 'tiny-cookie'

import { Client, Transport } from '@/api/elasticsearchClient'
import { sharedPlugin } from '@/api/elasticsearch/shared'
import { documentsPlugin } from '@/api/elasticsearch/documents'
import { entitiesPlugin } from '@/api/elasticsearch/entities'

import settings from '@/utils/settings'

/**
 * Custom API plugin for Datashare extending the Elasticsearch client.
 * @see https://www.elastic.co/guide/en/elasticsearch/client/javascript-api/16.x/extending_core_components.html
 */
export function datasharePlugin(Client) {
  sharedPlugin(Client)
  documentsPlugin(Client)
  entitiesPlugin(Client)
}

/**
 * Plugin that injects the CSRF token from the `_ds_csrf_token` cookie
 * as an `X-DS-CSRF-TOKEN` header on every Elasticsearch request.
 *
 * apiInstance's axios.defaults.xsrf* already does this, but only for
 * same-origin requests; keeps a cross-origin VITE_ES_HOST in dev covered too.
 *
 * @param {Object} Client - The Elasticsearch client constructor
 * @param {Object} config - Plugin configuration (not used)
 * @param {Object} components - Elasticsearch client components
 * @param {Object} components.Transport - The transport component to override
 */
export function csrfPlugin(Client, config, components) {
  const originalRequest = components.Transport.prototype.request
  components.Transport.prototype.request = function (params, cb) {
    const token = getCookie(settings.csrf.cookieName)
    if (token) {
      params.headers = { ...params.headers, [settings.csrf.headerName]: token }
    }
    return originalRequest.call(this, params, cb)
  }
}

datasharePlugin(Client)
csrfPlugin(Client, {}, { Transport })

const elasticsearch = new Client({
  host: import.meta.env.VITE_ES_HOST || `${window.location.hostname}:${window.location.port}/api/index/search`,
  requestTimeout: settings.elasticsearch.requestTimeout
})

export { elasticsearch }
