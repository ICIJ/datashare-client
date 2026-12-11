# Entity page crossing: hits only, one search, abort stale requests - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a page crossing navigates once the hits are in, searches once, and stale entity requests are aborted.

**Architecture:** an optional `signal` flows from the store and the panel through the entity API methods to `_search`, which reuses `abortableSearchRequest`; `Entity.vue` waits on `entityStore.isReady` instead of `search()`.

**Tech Stack:** Vue 3, Pinia, axios (fetch adapter), Vitest, `@vueuse/core` `until`.

**Spec:** `docs/superpowers/specs/2026-12-10-entity-crossing-abort-design.md`

## Global Constraints

- Branch `perf/entity-crossing-abort`, stacked on `feat/entity-detail-panel`.
- Commits: `type(scope): summary ICIJ/datashare#2509`; `npx eslint --fix` on touched files first.
- Targeted specs only, never the full suite. No non-ASCII characters. No "icij" in example data.

## Review Focus

- An aborted request must never surface as the list error or a toast (store `catch` paths).
- `signal` must never reach the elasticsearch query string.
- A crossing superseded by a refresh must still finish its `finally` (`isCrossing` back to false).
- `getEdgesTo`'s early return (no indices/ids/types) must keep working without a signal.
- The panel abort must not turn a stale fetch into an error state.

---

### Task 1: _search aborts with a signal

**Files:** Modify `src/api/elasticsearch.js` (`_search`); Test `tests/unit/specs/api/elasticsearch.entities.spec.js`

**Interfaces:** Produces `_search({ signal?, ...params })`, built on the existing `abortableSearchRequest(request, signal)`.

- [ ] Step 1: failing test: `does not report an aborted entity request as an http error` (the spied search rejects when aborted; no `http::error` listener call).
- [ ] Step 2: run the spec. Expected: FAIL.
- [ ] Step 3: `_search` destructures `signal` and returns `abortableSearchRequest(this.search(params), signal)`.
- [ ] Step 4: rerun. Expected: PASS.

### Task 2: entity API methods forward the signal

**Files:** Modify `src/api/elasticsearch.js` (`searchEntities`, `getEntityById`, `getEntityIdsMatching`, `getEdgesTo`, `getEntitiesByIds`); Test `tests/unit/specs/api/elasticsearch.entities.spec.js`

**Interfaces:** Consumes Task 1. Produces each method's options gaining `signal`.

- [ ] Step 1: failing `it.each` over the 5 methods: `aborts the search of <method> when its signal aborts` (the spied search returns a pending promise with an `abort` mock, called once the signal aborts; `getEdgesTo` called with non-empty indices, entityIds, types).
- [ ] Step 2: run the spec. Expected: FAIL.
- [ ] Step 3: add `signal` to each method's options and to its `_search` params.
- [ ] Step 4: rerun. Expected: PASS.

### Task 3: the store and the panel abort stale requests

**Files:** Modify `src/store/modules/entity.js`, `src/views/Entity/EntityView/EntityView.vue`; Test `tests/unit/specs/store/modules/entity.spec.js`, `tests/unit/specs/views/Entity/EntityView/EntityView.spec.js`

**Interfaces:** Consumes Task 2.

- [ ] Step 1: failing tests: store `aborts the previous search when a new one starts` (first `searchEntities` pending; second `search()`; first call's `signal.aborted` is true, and `store.error` is null); store `passes the search signal to the link lookups` (`getEdgesTo` gets the same signal as `searchEntities`, with an ontology holding one edge schema, or the `getEntitiesByIds` call if simpler); panel `aborts the fetch of an entity no longer open` (first `getEntityById` pending, `setProps` to another id, first call's `signal.aborted` true).
- [ ] Step 2: run both specs. Expected: the new cases FAIL.
- [ ] Step 3: store: module-level `let controller = null`; in `search()` after `++latestRequest`: abort the previous, create a new one, pass `signal` to `searchEntities`, `linkedMatches`, `resolveLinks` (and through to `getEntityIdsMatching`, `getEdgesTo`, `getEntitiesByIds`). Panel: an `AbortController` per `load`, aborted in `onCleanup`, its signal given to `getEntityById`.
- [ ] Step 4: rerun. Expected: PASS.

### Task 4: the crossing waits for the hits only and searches once

**Files:** Modify `src/views/Entity/Entity.vue`; Test `tests/unit/specs/views/Entity/Entity.spec.js`

- [ ] Step 1: failing tests: `opens the next page without waiting for its linked entities` (after mount, `useStructuredEntityModelStore().fetchOnce` returns a promise that never settles, so `resolveLinks` hangs; Next on the last entity of page 1 still lands on `ftm_NK-11`, `page` `2`); `searches a new query once when it is submitted during a crossing` (page 2 held; push `entity.list` with `q: 'jane'`; release; exactly one `searchEntities` call has `query: 'jane'`).
- [ ] Step 2: run the spec. Expected: the 2 new cases FAIL.
- [ ] Step 3: `entityStore.search()` then `await until(() => entityStore.isReady).toBe(true)`; capture `const listKey = watchedQuery.value` next to `path`; when `route.fullPath !== path`, `refresh()` only if `watchedQuery.value === listKey`.
- [ ] Step 4: rerun the 4 touched specs plus `ItemSearchNav`. Expected: PASS.
- [ ] Step 5: commit: `perf(entity): abort stale entity requests and wait only for the hits on a page crossing ICIJ/datashare#2509` (Tasks 1 to 4 can be split in 2 commits: abort plumbing, then the crossing).
