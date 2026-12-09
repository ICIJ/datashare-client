# Entity detail panel (PR 1 rename + PR 2 ICIJ/datashare#2509) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the document prev/next component so entities can share it (PR 1), then replace the entity
placeholder with a panel that loads its own entity, shows a header, three tabs (Metadata filled) and
previous / next navigation across list pages (PR 2).

**Architecture:** PR 1 is a strict move/rename. PR 2 adds one elasticsearch helper, renames
`EntityViewPlaceholder` to `EntityView` (fetch + header + tabs + `#nav` slot), and puts the navigation logic in
`Entity.vue`, which owns the list state, passing `<item-search-nav>` into the panel's `#nav` slot the way
`Search.vue` passes `<search-nav>` into the document view.

**Tech Stack:** Vue 3 `<script setup>`, Pinia, vue-router, bootstrap-vue-next, `@icij/murmur`, Vitest + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-09-entity-detail-panel-design.md`

## Global Constraints

- Two stacked branches, one worktree each under `/home/dev/Repositories/ICIJ/datashare-client-worktrees/`:
  `refactor/item-search-nav` (from `main`) and `feat/entity-detail-panel` (from `refactor/item-search-nav`).
  New worktrees need `yarn install --frozen-lockfile`.
- Commits `type(scope): summary ICIJ/datashare#2509`. Never commit `todo.md`, `log.md`, `pr-response-*.md`.
- Commit the spec and this plan in PR 2's first commit (they live untracked in the main checkout until then).
- Before each commit: `npx eslint --fix <touched files>`. Run only the spec files named in the task, never `yarn test`.
- No "icij" in example data: projects `banana-papers`, `flowera`; people "Jane Doe", "John Roe".
- PR 1 changes no behaviour and keeps the i18n key `documentSearchNavItem` (Crowdin owns `src/lang/*.json`).
- No push, no PR, no comment without the user's explicit agreement.
- All new user-facing strings go in `src/lang/en.json` only.

## Review Focus

1. Deep link to an entity not on the list page: panel fetches and renders it, no nav buttons. (Task 3, Task 4)
2. Switching from one entity to another while a fetch is in flight: the late response must not overwrite the
   new entity. (Task 3)
3. Next on the very last entity, previous on the very first: buttons disabled, no request. (Task 4)
4. A page crossing must cost one list search and no panel fetch, and the route change must not search again.
   (Task 4)
5. The user moves on (another card, a new query, Back) while a page crossing is in flight: no push, the list
   shows what the URL names. (Task 4)

---

## PR 1: `refactor/item-search-nav`

### Task 1: Move DocumentSearchNav to ItemSearchNav

**Files:**
- Move: `src/components/Document/DocumentSearchNav/DocumentSearchNav.vue` -> `src/components/Item/ItemSearchNav/ItemSearchNav.vue`
- Move: `src/components/Document/DocumentSearchNav/DocumentSearchNavItem.vue` -> `src/components/Item/ItemSearchNav/ItemSearchNavItem.vue`
- Move: `src/stories/components/Document/DocumentSearchNav/DocumentSearchNav.stories.js` -> `src/stories/components/Item/ItemSearchNav/ItemSearchNav.stories.js`
- Modify: `src/views/Search/SearchNav.vue`, `src/components/Document/DocumentViewerModal/DocumentViewerModalNav.vue`, `src/utils/keyboardShortcuts.json` (`"component": "DocumentSearchNav"` -> `"ItemSearchNav"`, both entries)

**Interfaces:**
- Produces: `ItemSearchNav` (props `disabledPrevious`, `disabledNext`, `tooltipPlacement`; emits `previous`, `next`; default slot), root class `item-search-nav`; `ItemSearchNavItem` (props `icon`, `label`, `disabled`, `tooltipPlacement`), root class `item-search-nav-item`.

- [ ] **Step 1:** Create the worktree: `git worktree add -b refactor/item-search-nav ../datashare-client-worktrees/item-search-nav main`, then `yarn install --frozen-lockfile` in it.
- [ ] **Step 2:** `git mv` the three files, rename classes `document-search-nav*` -> `item-search-nav*` (template and scoped style), update the story `title` to `Components/Item/ItemSearchNav` and its import.
- [ ] **Step 3:** Update the two users and the two `keyboardShortcuts.json` entries. Shortcut action names stay.
- [ ] **Step 4:** `grep -rn "DocumentSearchNav\|document-search-nav" src tests .storybook` returns nothing.
- [ ] **Step 5:** `npx eslint --fix` on touched files is clean (no spec covers these components; Step 4's grep is the check).
- [ ] **Step 6:** Commit: `refactor(item): rename DocumentSearchNav to ItemSearchNav ICIJ/datashare#2509`.

---

## PR 2: `feat/entity-detail-panel` (stacked on PR 1)

### Task 2: Fetch an entity by its id

**Files:**
- Modify: `src/api/elasticsearch.js` (after `getEntitiesByIds`, ~line 380)
- Test: `tests/unit/specs/api/elasticsearch.entities.spec.js`

**Interfaces:**
- Produces: `elasticsearch.getEntityById({ project, id }) -> Promise<EsResponse>`; the hit is `response.hits.hits[0]` or absent.

- [ ] **Step 1:** Create the worktree `feat/entity-detail-panel` from `refactor/item-search-nav`; copy the spec and this plan from the main checkout into it.
- [ ] **Step 2: Failing tests**, new `describe('getEntityById')` with the same `search` spy setup as `getEntitiesByIds`:

```js
it('looks the _id up in the entities index of the project only', async () => {
  await elasticsearch.getEntityById({ project: 'flowera', id: 'ftm_NK-1' })
  expect(lastCall()).toMatchObject({ index: 'flowera.entities', size: 1, ignore_unavailable: true })
  expect(lastCall().body.query).toEqual({ ids: { values: ['ftm_NK-1'] } })
})
```

- [ ] **Step 3:** `yarn test elasticsearch.entities` -> FAIL (`getEntityById is not a function`).
- [ ] **Step 4:** Implement `Client.prototype.getEntityById = function ({ project, id })` with `this._search({ index: entitiesIndex(project), size: 1, body: { query: { ids: { values: [id] } } }, ...IGNORE_MISSING_INDEX })`, JSDoc like its neighbours.
- [ ] **Step 5:** `yarn test elasticsearch.entities` -> PASS.
- [ ] **Step 6:** Commit (with spec + plan): `feat(entity): fetch an entity by its id ICIJ/datashare#2509`.

### Task 3: EntityView shows its entity, header and Metadata tab

**Files:**
- Move: `src/views/Entity/EntityView/EntityViewPlaceholder.vue` -> `src/views/Entity/EntityView/EntityView.vue`
- Move: `tests/unit/specs/views/Entity/EntityView/EntityViewPlaceholder.spec.js` -> `.../EntityView.spec.js`
- Modify: `src/router/index.js:145`, `src/views/Entity/Entity.vue` (back button into `#header-start`, `listQuery`),
  `tests/unit/specs/views/Entity/Entity.spec.js`, `src/lang/en.json` (`entity.view`)

**Interfaces:**
- Consumes: `elasticsearch.getEntityById` (Task 2), `entityStore.hitById(project, id)`, `entityCaption`,
  `entityModelLabel`, `entityTypeLabel`, `EntityTypeBadge` (`model`, `entityType`), `ProjectButton` (`project`),
  `TabGroupNavigation` / `TabGroupNavigationEntry` (`icon`, `active`, `manual`), `CardPropertiesEntry`
  (`title`, `label`), `EmptyState`.
- Produces: `EntityView` props `project: String (required)`, `id: String (required)`; slots `header-start`, `nav`;
  classes `entity-view__header`, `entity-view__caption`, `entity-view__loading`, `entity-view__not-found`,
  `entity-view__error`, `entity-view__metadata`.

- [ ] **Step 1: Failing tests** in `EntityView.spec.js` (`vi.spyOn(elasticsearch, 'getEntityById')`; keep the
  `hit()` factory; mount with `CoreSetup.init().createPinia().useAll().useRouterWithoutGuards()`, since
  `ProjectButton` renders a link; `flushPromises` after mount):
  - `does not fetch an entity the list holds`: store page has "Jane Doe" -> spy not called, caption `Jane Doe`.
  - `fetches a deep-linked entity in its project`: empty store -> spy called with `{ project: 'flowera', id: 'ftm_NK-1' }`, then caption from the response.
  - `shows the schema and the project`: an `EntityTypeBadge` with `entityType` `Person`, a `ProjectButton` with `project` `flowera`.
  - `shows a placeholder, not the id, while loading`: spy pending -> `.entity-view__loading` exists, text has no `ftm_NK-1`.
  - `says the entity cannot be found`: spy resolves `{ hits: { hits: [] } }` -> `.entity-view__not-found` exists.
  - `shows the request error message`: spy rejects `new Error('boom')` -> `.entity-view__error` contains `boom`.
  - `drops a response that is no longer for the open entity`: first call deferred, `setProps({ id: 'ftm_NK-2' })` resolves "John Roe", then the first resolves "Jane Doe" -> caption `John Roe`.
  - `lists the entity id, model, model versions and type`: `{ entityId: 'NK-1', model: 'ftm', modelVersions: ['4.10.2'], entityType: 'Person' }` -> `.entity-view__metadata` contains `NK-1`, `FollowTheMoney`, `4.10.2`, `Person`.
  - `accepts a single model version string`: `modelVersions: '4.10.2'` -> contains `4.10.2`.
- [ ] **Step 2:** `yarn test EntityView.spec` -> FAIL.
- [ ] **Step 3:** Implement `EntityView.vue`: `fetched = shallowRef(null)`, `error`, `isLoading`;
  `listed = computed(() => entityStore.hitById(props.project, props.id))`; `hit = computed(() => listed.value ?? fetched.value)`;
  `watch(() => [props.project, props.id], load, { immediate: true })` where `load(value, old, onCleanup)` resets
  `fetched` / `error`, returns early when `listed.value` exists, and otherwise fetches; a `stale` flag set in
  `onCleanup` drops a late response (covers unmount too, no counter). Header row
  `d-flex gap-2` with `header-start` slot, then `nav` slot `ms-auto`; title row copied from `DocumentViewTitle`
  (`h2` flex, caption, `EntityTypeBadge` + `ProjectButton` `flex-shrink-0`); one manual active tab entry
  (`IPhInfo`); metadata rows with `CardPropertiesEntry`. i18n `entity.view.notFound` "This entity cannot be found.",
  `entity.view.error` "The entity could not be loaded.", `entity.view.tabs.metadata` "Metadata",
  `entity.view.metadata.{entityId,model,modelVersions,entityType}`; drop `entity.view.placeholder`.
- [ ] **Step 4:** In `Entity.vue`, wrap the panel as `<router-view v-slot="{ Component }"><component :is="Component">`
  and move the back button into its `#header-start` template, `:to="{ name: 'entity.list', query: listQuery }"`.
  In `Entity.spec.js`: import `EntityView`; in `mountView` add
  `vi.spyOn(elasticsearch, 'getEntityById').mockResolvedValue(response([]))`; add
  `keeps panel keys out of the back button route` (open with `?q=jane&foo=1` -> back button `to.query` is `{ q: 'jane' }`).
- [ ] **Step 5:** `yarn test EntityView.spec Entity.spec` -> PASS.
- [ ] **Step 6:** Commit: `feat(entity): show the open entity in its own panel ICIJ/datashare#2509`.

### Task 4: Step through the list from the open entity

**Files:**
- Modify: `src/views/Entity/Entity.vue`, `src/components/Item/ItemSearchNav/ItemSearchNav.vue`,
  `src/utils/keyboardShortcuts.json`, `src/lang/en.json`
- Test: `tests/unit/specs/views/Entity/Entity.spec.js`, `tests/unit/specs/components/Item/ItemSearchNav/ItemSearchNav.spec.js` (create)

**Interfaces:**
- Consumes: `EntityView` `#nav` slot (Task 3), `ItemSearchNav` (Task 1), `entityStore.{from, perPage, total, search, response}`,
  `entityRoute`, `listQuery`, `refresh` in `Entity.vue`, `useToast`.
- Produces: `ItemSearchNav` props `previousLabel: String`, `nextLabel: String` (default the current
  `documentSearchNavItem.previous` / `.next` strings).

- [ ] **Step 1: Failing tests**
  - `ItemSearchNav.spec.js`: `labels the buttons with the given labels` (`previousLabel: 'Previous entity'` -> first
    `ItemSearchNavItem` `label`, and `Next document` still on the second when `nextLabel` is not given).
  - `Entity.spec.js`, hits `[NK-1, NK-2, NK-3]`, open `ftm_NK-2`:
    - `shows the navigation for an entity of the page`; `hides it for an entity that is not on the page` (`ftm_NK-9`).
    - `opens the previous entity of the page without a request` (emit `previous`) -> route id `ftm_NK-1`, `searchEntities` called once (the mount), `getEntityById` never.
    - `disables previous on the first entity of the first page`; `disables next on the last entity of the results` (`total` 3, open `ftm_NK-3`).
    - `opens the next page on its first entity with one search`: 10 hits `NK-1..NK-10`, `?perPage=10`, `total` 25, open `ftm_NK-10` (`currentPerPage()` clamps to 10 at least, `Entity.vue:116`); `searchEntities` `mockImplementation` returns `NK-11..NK-20` when `from === 10`. Emit `next` -> route id `ftm_NK-11`, `query.page === '2'`, `searchEntities` called twice in total (mount + crossing), `getEntityById` never.
    - `asks once on a double click` -> two `next` emits, one extra search.
    - `stays where the user went while the next page loads`: crossing search deferred, `router.push` to `ftm_NK-3` (page 1), resolve -> route id `ftm_NK-3`, and the list is searched again for page 1.
    - `tells the user when the next page cannot be loaded`: crossing search rejects -> route unchanged, a toast error (check the way existing specs assert toasts).
- [ ] **Step 2:** `yarn test ItemSearchNav Entity.spec` -> FAIL.
- [ ] **Step 3:** `ItemSearchNav`: `previousLabel` / `nextLabel` with the current i18n strings as fallback.
- [ ] **Step 4:** `Entity.vue`:
  - `openPagePosition` (index in `entries` matching `route.params` project and `hit._id`, `-1` if none) and
    `openPosition` (`entityStore.from + openPagePosition`, `-1` if not on the page).
  - `skipRefresh` (plain `let`, one-shot): set right before the crossing push; the `watch(watchedQuery)` handler
    clears it and returns instead of calling `refresh()`. A crossing always changes `page`, so the watcher fires.
    Reset it if the push throws.
  - `async goToPosition(position)`: no-op when crossing or outside `[0, total)`. Neighbour index inside `entries`
    -> `router.push(entityRoute(...))`. Otherwise: `isCrossing = true`, `const path = route.fullPath`; set
    `entityStore.from = Math.floor(position / perPage) * perPage`, `await entityStore.search()`. If
    `route.fullPath !== path`, call `refresh()` and stop. Else set `skipRefresh` and push `entity.view` for
    `hits[position - from]` with `{ ...listQuery, page: String(target page) }`. On error
    `toast.error(t('entity.view.navigationError'))` ("The next entity could not be loaded.") and `refresh()`.
    `isCrossing = false` in `finally`.
  - `#nav` template: `<item-search-nav v-if="openPosition > -1" ...>` with `t('entity.view.previous')`
    "Previous entity" / `t('entity.view.next')` "Next entity".
- [ ] **Step 5:** `keyboardShortcuts.json`: `"route": "search"` -> `["search", "entity.list"]` on the two
  `ItemSearchNav` entries (PR body: the shortcuts help still says "document" on the entity list).
- [ ] **Step 6:** `yarn test ItemSearchNav Entity.spec EntityView` -> PASS.
- [ ] **Step 7:** By hand (`VITE_FEATURE_EXPERIMENTAL=true npx vite --port 9010 --strictPort`, `local-datashare`,
  perPage 10): last card of page 1, next -> page 2 opens on its first entity, one `_search` in the network tab;
  following a card link to an Address shows no arrows; a deep link URL shows the entity after reload.
- [ ] **Step 8:** Commit: `feat(entity): step through the list from the open entity ICIJ/datashare#2509`.
