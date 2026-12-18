# Entity relations "load more" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the "+ N more" line of the entity panel's relations into a button that appends the next 50 edges of that relation in place.

**Architecture:** A new elasticsearch client method pages through the edges of one type and near-end property with `search_after`. `useEntityRelations` exposes `loadMore(row)`, which appends rows and resolves far ends. `EntityProperties.vue` renders a path-tree-style button instead of the `<p>` line.

**Tech Stack:** Vue 3, Pinia, Vitest, `@icij/murmur` `ButtonIcon`, elasticsearch client in `src/api/elasticsearch/entities.js`.

**Spec:** `docs/superpowers/specs/2026-12-18-entity-relations-load-more-design.md`

## Global Constraints

- Page size: `MAX_EDGES_PER_ROW` (50), already in `src/composables/useEntityRelations.js`.
- Queries stay on the entity's own project index (`entitiesIndex(project)`).
- Sort is `entityId` ascending, the same as the `top_hits` of `getEdgesTo`, so `search_after` continues where the first 50 stop.
- Entity cards (`EntityCardLinkEntry`) are untouched.
- Copy (en.json only, under `entity.view`): `moreRelations`: `"Show {n} of {left} more"`, `moreRelationsUnfiltered`: `"Show {n} of {left} more, not filtered"`.
- Run only targeted spec files (`yarn test <file>`), never the full suite. `yarn lint --fix` before each commit. ASCII only, no em dashes.

## Review Focus

1. Double click on the button: the second click must not fetch the same page twice (guarded by the row's `loading` flag). Test in Task 2.
2. Another entity opens while a page loads: the late page must not land in the new entity's rows. Test in Task 2.
3. A page fails: rows stay, the button stays clickable, a toast shows. Tests in Task 2 and Task 3.
4. The last page: `leftOut` reaches 0 and the "more" item disappears. Test in Task 2.
5. A far end already resolved (linked or loaded earlier) is not fetched again. Test in Task 2.

Known, deliberate: under a filter, the button only shows with a matching loaded row of its label (unchanged `useEntityPropertiesFilter` behavior).

---

### Task 1: `getEdgesOf` elasticsearch method

**Files:**
- Modify: `src/api/elasticsearch/entities.js` (after `getEdgesTo`, ~line 257)
- Test: `tests/unit/specs/api/elasticsearch.entities.spec.js`

**Interfaces:**
- Produces: `elasticsearch.getEdgesOf({ index, entityId, type, property, size, searchAfter, signal }) -> Promise<raw ES response>`. `index` is the project name, `property` the near end in `ftm_x` form, `searchAfter` the `entityId` of the last edge already loaded.

- [ ] **Step 1: Write the failing tests** in a new `describe('getEdgesOf')`, spying `elasticsearch.search` like the `getEdgesTo` block:

```js
const edgesOf = (options = {}) => elasticsearch.getEdgesOf({ index: 'banana-papers', entityId: 'NK-1', type: 'Employment', property: 'ftm_employee', size: 50, searchAfter: 'emp-49', ...options })

it('looks in the entities index of the project', async () => {
  await edgesOf()
  expect(lastCall().index).toBe('banana-papers.entities')
})

it('keeps the edges of one type holding the entity in one end', async () => {
  await edgesOf()
  expect(lastCall().body.query.bool.filter).toEqual([
    { term: { entityType: 'Employment' } },
    { term: { 'properties.ftm_employee': 'NK-1' } }
  ])
})

it('continues after the last edge, by entity id', async () => {
  await edgesOf()
  expect(lastCall().body.sort).toEqual([{ entityId: 'asc' }])
  expect(lastCall().body.search_after).toEqual(['emp-49'])
  expect(lastCall().size).toBe(50)
})
```

Also add `'getEdgesOf'` to the `it.each([...])('aborts the search of %s ...')` list (line ~488).

- [ ] **Step 2: Run** `yarn test elasticsearch.entities`. Expected: the new tests FAIL (`getEdgesOf is not a function`).
- [ ] **Step 3: Implement** `Client.prototype.getEdgesOf` with JSDoc like its neighbors, using `ENTITY_FIELD.ENTITY_TYPE`, `propertyField(property)`, `ENTITY_FIELD.ENTITY_ID`, `ORDER_BY.ASC`, `entitiesIndex(index)`, `signal`, and `...IGNORE_MISSING_INDEX`, through `this._search`.
- [ ] **Step 4: Run** `yarn test elasticsearch.entities`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(entity): page through the edges of one type and entity ICIJ/datashare#2623`

### Task 2: `loadMore` in `useEntityRelations`

**Files:**
- Modify: `src/composables/useEntityRelations.js`
- Test: `tests/unit/specs/composables/useEntityRelations.spec.js`

**Interfaces:**
- Consumes: `elasticsearch.getEdgesOf` (Task 1).
- Produces:
  - The "more" item becomes `{ key, edgeType, property, nearProperty, after, leftOut, loading }`: `nearProperty` is the bucket's `property` (`ftm_employee`), `after` the `entityId` of the last edge read, `loading` false.
  - `loadMore(row) -> Promise<void>` returned by `useEntityRelations`. Rejects on failure (the component toasts). Resolves without fetching when `row.loading`.

- [ ] **Step 1: Write the failing tests** in the `through edges` block, with `fetchMore = vi.spyOn(elasticsearch, 'getEdgesOf')` and a helper `page = hits => ({ hits: { hits } })`. Start each from `edges(read, total)` where `read` is 50 `employment('emp-NN', 'co-1')` (zero-padded ids so they sort):

  - `'keeps the end and the last edge on the "+ N more" item'`: more item matches `{ nearProperty: 'ftm_employee', after: 'emp-49', leftOut: 10, loading: false }`.
  - `'loads the next page of a capped relation'`: total 60, `fetchMore` resolves 10 edges `emp-50..emp-59` to `co-2`; after `loadMore(moreRow)`, `fetchMore` was called with `expect.objectContaining({ index: 'flowera', entityId: 'NK-1', type: 'Employment', property: 'ftm_employee', size: 10, searchAfter: 'emp-49' })`; `edgeRows` has 60 edge rows and no item with `leftOut`; `linkedHit('co-2')` resolves.
  - `'keeps the "+ N more" item until the last page'`: total 130, page of 50; more item now has `leftOut: 30, after: 'emp-99'`, and is last in `edgeRows`.
  - `'fetches a page once on a double click'`: call `loadMore(moreRow)` twice before `flushPromises`, using the row read from `edgeRows` after the first call; `fetchMore` called once.
  - `'drops a page that lands after another entity opens'`: `fetchMore` returns a pending promise; change the entity ref; resolve; `edgeRows` holds none of the page's keys.
  - `'keeps the rows and the item when a page fails'`: `fetchMore` rejects; `loadMore` rejects; `edgeRows` still has 50 edge rows and the more item with `leftOut: 10, loading: false`.
  - `'does not fetch a far end already resolved'`: page edges point at `co-1`; `fetch` (getEntitiesByIds) is not called again with `co-1`.

- [ ] **Step 2: Run** `yarn test useEntityRelations`. Expected: new tests FAIL.
- [ ] **Step 3: Implement.**
  - In `rowsOf`, add `nearProperty: property` (the bucket's) and `after: read.at(-1)?._source?.entityId`, `loading: false` to the more item. Destructure `property: nearProperty` from the bucket.
  - Hoist the `AbortController` of `load` to a composable-scope `let controller`, so `loadMore` uses the open entity's signal and a late page is dropped when it aborts.
  - `loadMore(row)`: return if `row.loading`. Replace the item in `edgeRows` with `{ ...row, loading: true }`. Call `getEdgesOf` with `size: Math.min(MAX_EDGES_PER_ROW, row.leftOut)` and the project from `toValue(project)`. Build rows from the page with the same per-edge mapping as `rowsOf` (extract it to a shared `edgeRowsOf(edges, edgeType, current, schemaByType)`), fetch far ids not already in `hits`, merge them into `hits`, then replace the item with the new rows followed by `{ ...row, after, leftOut: row.leftOut - page.length, loading: false }`, dropped when `leftOut` hits 0. On failure, restore `{ ...row, loading: false }` and rethrow. After each await, return if the signal aborted.
  - Add `loadMore` to the return and to the JSDoc of the "more" item shape.
- [ ] **Step 4: Run** `yarn test useEntityRelations`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(entity): load the next page of a capped relation ICIJ/datashare#2623`

### Task 3: The "Show more" button in `EntityProperties`

**Files:**
- Modify: `src/components/Entity/EntityProperties/EntityProperties.vue`
- Modify: `src/lang/en.json` (under `entity.view`, next to `relationsError`)
- Test: `tests/unit/specs/components/Entity/EntityProperties/EntityProperties.spec.js`

**Interfaces:**
- Consumes: `relations.loadMore(row)`, more item `{ leftOut, loading }` (Task 2).

- [ ] **Step 1: Write the failing tests** in `with edges`, replacing `'says how many edges were left out'`. The more item in the fixture gains `nearProperty: 'ftm_employee', after: 'emp-1', loading: false`, and `relations(...)` gets `loadMore: vi.fn().mockResolvedValue()`:
  - `'offers to show the edges left out'`: `.entity-properties__left-out` text is `'Show 10 of 10 more'`.
  - `'loads the edges left out on click'`: click the button; `loadMore` called once with an object matching `{ key: 'Employment/employer/more' }` (the raw relations row, not the mapped one).
  - `'disables the button while a page loads'`: item with `loading: true`; button has `disabled`.
  - `'says the edges left out are not filtered'`: set the filter to `'acme'`; text is `'Show 10 of 10 more, not filtered'`.
  - `'says when a page fails'`: `loadMore` rejects; after click and `flushPromises`, `toast.error` was called (spy the `useToast` composable the way other component specs do).
- [ ] **Step 2: Run** `yarn test EntityProperties.spec`. Expected: new tests FAIL.
- [ ] **Step 3: Implement.**
  - en.json keys from Global Constraints.
  - `edgeRow(row)` keeps `{ key, label, leftOut, loading, source: row }` for the more item.
  - Replace the `<p>` with a `button-icon` like `PathTreeViewEntryMore.vue`: `:icon-left="IPhCaretDown"`, `icon-left-variant="primary"`, `variant="outline-tertiary"`, `size="sm"`, `:disabled="row.loading"`, `:loading="row.loading"` if murmur's `ButtonIcon` supports it, class `entity-properties__left-out`. Label `t(term ? 'entity.view.moreRelationsUnfiltered' : 'entity.view.moreRelations', { n: Math.min(50, row.leftOut), left: row.leftOut })`; import `MAX_EDGES_PER_ROW` instead of 50 (export it from `useEntityRelations.js`).
  - On click: `relations.loadMore(row.source).catch(() => toast.error(t('entity.view.relationsError')))`.
  - Keep the existing `.entity-properties__left-out` margin rule. The roving rows keep excluding the item.
- [ ] **Step 4: Run** `yarn test EntityProperties.spec useEntityPropertiesFilter`. Expected: PASS.
- [ ] **Step 5: Manual check** with the backend on 8080 and `yarn serve`: open entity `ftm_11445a13d01060521ade5a92055993895ab84242eef3937abd33f6c77a24a63389bf27543e6f121fc61034f9fa8b4542` ("Example Megacorp", project `local-datashare`), tab "Properties and relations". Expected: 50 employees, then "Show 50 of 80 more"; click: 100 rows, "Show 30 of 30 more"; click: 130 rows, no button. Filter "Engineer": the button reads "..., not filtered".
- [ ] **Step 6: Commit** `feat(entity): show the relations past the cap from the entity panel ICIJ/datashare#2623`
