import castArray from 'lodash/castArray'

/**
 * The URL key holding the entities followed to reach the open one, oldest first, each as
 * `<project>/<id>`. Only links in an entity's panel extend it.
 */
export const ENTITY_TRAIL_KEY = 'from'

/**
 * Past this many entries the oldest is dropped, so a long walk cannot grow the URL without end.
 */
export const ENTITY_TRAIL_MAX = 10

// Split on the first slash only: a project name holds none, an entity id may.
function parseEntry(value) {
  if (typeof value !== 'string') {
    return null
  }
  const slash = value.indexOf('/')
  const project = value.slice(0, slash)
  const id = value.slice(slash + 1)
  if (slash < 0 || !project || !id) {
    return null
  }
  return { project, id }
}

const formatEntry = ({ project, id }) => `${project}/${id}`

/**
 * @param {Object} query - A route query
 * @returns {Array<{project: string, id: string}>} The trail, oldest first, malformed values left out
 */
export function readEntityTrail(query) {
  return castArray(query[ENTITY_TRAIL_KEY] ?? []).map(parseEntry).filter(Boolean)
}

/**
 * @param {Object} query - The query of the open entity
 * @param {{project: string, id: string}} entity - The open entity, added at the end
 * @returns {string[]} The trail a link from the open entity carries
 */
export function extendEntityTrail(query, { project, id } = {}) {
  const trail = readEntityTrail(query)
  if (project && id) {
    trail.push({ project, id })
  }
  return trail.slice(-ENTITY_TRAIL_MAX).map(formatEntry)
}
