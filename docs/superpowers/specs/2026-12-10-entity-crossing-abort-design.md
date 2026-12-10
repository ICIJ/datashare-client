# Entity page crossing: wait for the hits only, search once, abort stale requests

Follow-up of ICIJ/datashare#2509 (PR #591), from its "Known limits". A small change.

## Why

Stepping past a page edge from an open entity feels slow and wastes requests:

1. The crossing awaits `entityStore.search()`, which resolves only after the linked entities of
   the new page (`resolveLinks`: `getEdgesTo`, then `getEntitiesByIds`). The list already shows
   the new page while the URL, the pager and the panel still name the old one.
2. When the user submits a new query during a crossing, the list watcher searches it, then the
   crossing calls `refresh()` again with the same parameters.
3. A superseded entity request is ignored (`latestRequest`) but still runs to the end, holding a
   connection and elasticsearch for nothing. Same for the panel's `getEntityById` when the open
   entity changes.

## Goals

- A crossing navigates as soon as the hits of the new page are in.
- One search per list query change, crossing or not.
- A superseded list search, its link lookups, and a stale panel fetch are aborted.

## Non-goals

- Document search requests (they already abort through `asyncSearch`).
- The ontology fetch (cached once per session).
- Changing what `entityStore.search()` resolves on: other callers and the store specs rely on
  the links being resolved.

## Approaches

- **A, picked:** in `Entity.vue`, start `entityStore.search()` without awaiting it and wait for
  `entityStore.isReady` with `until` from `@vueuse/core` (already used in the app). Store
  unchanged; `search()` never rejects.
- **B:** make the store resolve `search()` after the hits and resolve the links in the
  background. Changes every caller and several store specs for the same effect.

## Design

- **Crossing:** `entityStore.search()` then `await until(() => entityStore.isReady).toBe(true)`.
- **No duplicate:** capture `watchedQuery.value` with `route.fullPath` at the start; when the
  URL moved meanwhile, call `refresh()` only if `watchedQuery.value` is unchanged (the user
  opened another entity of the same list). A changed list query was already searched by the
  watcher.
- **Abort plumbing:** `_search` takes `signal` out of the params (it must not reach the query
  string) and goes through the existing `abortableSearchRequest`, as `searchDocs` does: the
  signal aborts the transport request, the listener is removed once it settles, and an aborted
  request emits no `http::error`. `searchEntities`,
  `getEntityIdsMatching`, `getEdgesTo`, `getEntitiesByIds` and `getEntityById` take an optional
  `signal` and pass it to `_search`.
- **Store:** each `search()` creates an `AbortController`, aborts the previous one, and passes
  its signal to every request of that search (hits, linked matches, edges, linked entities). An
  aborted request lands in the existing `catch` blocks, already dropped by the
  `request !== latestRequest` checks.
- **Panel:** `EntityView`'s `onCleanup` also aborts its in-flight `getEntityById`.

## Left to the builder

Test layout, comments, exact wording.
