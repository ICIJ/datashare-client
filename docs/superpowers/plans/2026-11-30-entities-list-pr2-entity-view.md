# Open an entity in the results column (PR 2 of 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/entities` shows entity cards in the `ItemEntriesList` results column; clicking a card opens the entity (a placeholder for now) in the right panel through a child route, like documents in search.

**Architecture:** A child route `entity.view` (`entities/:project/:id`) renders `EntityViewPlaceholder` in the end column. `EntityEntriesList` wraps `ItemEntriesList` (PR 1, #575) with entity cards, a pagination header, the active card and the scroll. `Entity.vue` keeps the search, URL and store logic and swaps its card stack for `EntityEntriesList`, a `router-view` and the display rules of `Search.vue`.

**Tech Stack:** Vue 3 `<script setup>`, vue-router child routes, Pinia, Vitest + @vue/test-utils, Storybook 10.

**Spec:** `docs/superpowers/specs/2026-11-30-entities-list-design.md` (section "PR 2").

**Skills to apply while executing:** `icij-style` (JSDoc on non-obvious props, small named functions, predicate names, guard clauses, BEM; the repo's ESLint wins on formatting) and `vue-performance` (no `v-memo` / `shallowRef` without a measurement; the render-count test in Task 3 is the measurement for the card list).

## Global Constraints

- Branch `feat/entity-view` on `feat/entities-list` (#575), same worktree `/home/dev/Repositories/ICIJ/datashare-client-worktrees/entities-list`. Nothing is pushed without the user's explicit agreement.
- Commits `type(scope): summary ICIJ/datashare#2508`, small and dependency-ordered; `yarn lint --fix` (or `npx eslint --fix <files>`) before each commit.
- Run only targeted specs, never the full suite.
- Example data: projects `banana-papers` / `flowera`, ids `ftm_NK-1`; never `icij`.
- No em dashes or non-ASCII characters.
- The entity list key is `${hit._index}/${hit._id}`; each card's project comes from its hit's `_index` (`hitProject` in `Entity.vue`).
- Entity hooks must not reuse `document-entries-list:*` names (this PR adds no hook).
- Out of scope: toolbar and `q` input (PR 3), select mode, card actions, counters, grid/table, modal fallback.

## Review Focus

- Switching the open entity must not re-render every card, only the two whose `active` changes: card links must keep their identity while the list query is unchanged (render-count test in Task 3, link stability in Task 4).
- Two projects holding the same entity id: only the card of the routed project is active and scrolled to (tests in Task 3).
- Deep link to `entities/flowera/ftm_NK-9` with the hit absent from the loaded page: placeholder shows the id, no crash (test in Task 1).
- Changing page, sort or per-page while an entity is open: back to `entity.list` with the new query, and opening an entity alone never triggers a new search (tests in Task 4).
- Source-document links inside a card stay clickable above the card's stretched link (test in Task 2).

---

### Task 1: Route `entity.view` and `EntityViewPlaceholder`

**Files:**
- Modify: `src/router/index.js` (the `entity.list` route, around line 128)
- Create: `src/views/Entity/EntityView/EntityViewPlaceholder.vue`
- Modify: `src/lang/en.json` (`entity` block)
- Test: `tests/unit/specs/views/Entity/EntityView/EntityViewPlaceholder.spec.js`, `tests/unit/specs/router/` only if a router spec exists for named routes (check `ls tests/unit/specs/router`; otherwise assert the route in the placeholder spec with `core.router.resolve`)

**Interfaces:**
- Produces: route `{ name: 'entity.view', path: ':project/:id', props: true, component: () => import('@/views/Entity/EntityView/EntityViewPlaceholder') }` as a child of `entity.list`; `EntityViewPlaceholder` props `project: String` (required), `id: String` (required); i18n keys `entity.view.placeholder` ("The details of this entity come with the next version.") and `entity.backToList` ("Back to entities", used in Task 4).

`entity.list` keeps its `components` (`default`, `settings`) and gains `children: [entityView]`. Its own `default` component (Entity.vue) renders the child through `<router-view>` in Task 4.

- [ ] **Step 1: Write the failing spec**

Setup: `CoreSetup.init().createPinia().useAll().useRouterWithoutGuards()`, `useEntityStore().hits = [...]`, stub the ontology call as `Entity.spec.js` does. Tests:
- `resolves entities/:project/:id to entity.view` : `core.router.resolve('/entities/banana-papers/ftm_NK-1')` has `name === 'entity.view'`, `params` `{ project: 'banana-papers', id: 'ftm_NK-1' }`, and `matched.map(r => r.name)` contains `entity.list`.
- `shows the entity caption and its project` : hit `{ _id: 'ftm_NK-1', _index: 'banana-papers.entities', _source: { entityId: 'NK-1', entityType: 'Person', properties: { name: ['Jane Doe'] } } }` (match the caption property `Entity.spec.js` / `useEntityProperties.spec.js` use); text contains `Jane Doe` and `banana-papers` and the placeholder line.
- `matches the hit on project and id` : same `_id` in `flowera.entities` with another name; mounting with `project: 'flowera'` shows the flowera name, not the banana-papers one.
- `shows the id when the hit is not in the loaded page` : no hits; text contains `ftm_NK-9` and `flowera`, no throw.

- [ ] **Step 2: Run it**

Run: `yarn test tests/unit/specs/views/Entity/EntityView/EntityViewPlaceholder.spec.js`
Expected: FAIL, cannot resolve the component.

- [ ] **Step 3: Implement**

`EntityViewPlaceholder.vue`: computed `hit` = the `entityStore.hits` entry with `_id === id` and `_index === entitiesIndex(project)` (`entitiesIndex` from `@/api/elasticsearch`); computed `caption` = `hit ? entityCaption(hit._source) : id`. Renders the caption as a heading, the project, and `t('entity.view.placeholder')` in `text-secondary`. Add the route and the two i18n keys.

- [ ] **Step 4: Run it**

Run: same command. Expected: PASS. Also run `yarn test tests/unit/specs/views/Entity` : PASS (the list route is unchanged).

- [ ] **Step 5: Commit**

`feat(entity): add the entity.view route with a placeholder panel ICIJ/datashare#2508`

### Task 2: `EntityCard` opens its entity

**Files:**
- Modify: `src/components/Entity/EntityCard/EntityCard.vue`
- Modify: `src/components/Entity/EntityCard/EntityCardPropertiesEntrySourceDocument.vue` (the two `router-link-document`-level links, lines ~66-74)
- Test: `tests/unit/specs/components/Entity/EntityCard/EntityCard.spec.js`

**Interfaces:**
- Produces: `EntityCard` prop `to: [Object, String]` (default `undefined`). When set, the card renders `<router-link :to="to" class="entity-card__link stretched-link"><span class="visually-hidden">{{ caption }}</span></router-link>` as the first child of the `ItemCard` default slot, so the whole card is clickable and the link has an accessible name. Without `to`, no link (cards elsewhere stay as today).

Ruling taken here (spec "left to the builder"): a stretched link inside the card, not a wrapping `router-link`. A wrapping anchor would nest the source-document anchors inside another anchor, which is invalid HTML.

- [ ] **Step 1: Write the failing tests**

- `renders no link without to` : `find('.entity-card__link').exists()` false.
- `links the whole card to its entity` : with `to: { name: 'entity.view', params: { project: 'banana-papers', id: 'ftm_NK-1' } }` (router with that route), `.entity-card__link.stretched-link` exists, its `href` ends with `/entities/banana-papers/ftm_NK-1`, its text is the caption.
- `keeps source document links above the stretched link` : every `.entity-card-properties-entry-source-document__link` has class `above-stretched-link`.

- [ ] **Step 2: Run** `yarn test tests/unit/specs/components/Entity/EntityCard/EntityCard.spec.js` : FAIL on the two new link tests.

- [ ] **Step 3: Implement** the `to` prop (JSDoc: "Route the card opens; the whole card becomes the link."), `caption` computed with `entityCaption(props.entity)`, and `above-stretched-link` on the source-document link.

- [ ] **Step 4: Run** the same spec plus `tests/unit/specs/components/Entity` : PASS.

- [ ] **Step 5: Commit** `feat(entity): make an entity card open its entity ICIJ/datashare#2508`

### Task 3: `EntityEntriesList`

**Files:**
- Create: `src/components/RowPagination/RowPaginationEntities.vue`, keys `rowPaginationEntities.{rowRange,rowRangeFewer,rowRangeCompact}` in `src/lang/en.json` (copy of `rowPaginationDocuments` with "entity"/"entities")
- Create: `src/components/Entity/EntityEntries/EntityEntriesList.vue`
- Create: `tests/unit/specs/components/Entity/EntityEntries/EntityEntriesList.spec.js`
- Create: `src/stories/components/Entity/EntityEntries/EntityEntriesList.stories.js`

**Interfaces:**
- Consumes: `ItemEntriesList` (props `entries`, `loading`, `display`; slots `header`, `placeholder`, `entries`, `empty`, default; exposed `scrollIntoView(selector)`), `EntityCard` `to` (Task 2), `EntityCardPlaceholder`.
- Produces: `EntityEntriesList` props `entries: Array` of `{ hit, project, to }` (default `() => []`), `total: Number`, `perPage: Number`, `loading: Boolean`, `display: String` (`displayValidator`, default `DISPLAY.BOTH`); model `page` (`defineModel('page', { type: Number, default: 1 })`); default slot = end column. Root class `entity-entries-list`. Each card carries `data-entry-project` and `data-entry-id`. `update:enoughSpace` falls through to `DocumentFloating` (no re-emit needed).

Active key: `activeEntryKey` = `${route.params.project}/${route.params.id}` when `route.name === 'entity.view'`, else `null`; `entryKey({ project, hit })` = `${project}/${hit._id}`; card `active` = `entryKey(entry) === activeEntryKey`. Header: `<row-pagination-entities v-model="page" :total-rows="total" :per-page="perPage" compact />` in a flex row with the height of `DocumentEntriesHeader` (`calc(2.875rem + #{$spacer * 2})`). Placeholder: `<entity-card-placeholder :repeat="5" />`. Empty: `t('entity.emptyStateLabel')` in the same paragraph classes as documents. Entries: `v-for` keyed `${hit._index}/${hit._id}`, no `v-memo` (see the render-count test). Scroll: `watch(activeEntryKey, key => key && list.value?.scrollIntoView(selectorOf(key)), { flush: 'post' })` with `selectorOf` building `.entity-card[data-entry-project="..."][data-entry-id="..."]`.

- [ ] **Step 1: Write the failing spec**

Router routes `entity.list` (`/entities`) with child `entity.view` (`:project/:id`); entries for `ftm_NK-1` in `banana-papers` and `flowera` and `ftm_NK-2` in `banana-papers`, each with `to` built once in the test. `vi.mock('vue-scrollto')` as in `ItemEntriesList.spec.js`. Tests:
- `renders one card per entry with its entry attributes` : 3 `.entity-card`, first `data-entry-project="banana-papers"`, `data-entry-id="ftm_NK-1"`.
- `marks only the card of the routed project as active` : push `entity.view` `{ project: 'flowera', id: 'ftm_NK-1' }`; exactly one `.item-card--active`, with `data-entry-project="flowera"`.
- `has no active card on the list route` : no `.item-card--active`.
- `scrolls the routed card into view` : after pushing `flowera/ftm_NK-1`, `scrollTo` target matches `[data-entry-project="flowera"][data-entry-id="ftm_NK-1"]`.
- `re-renders only the cards whose active state changes` : count `EntityCard` `beforeUpdate` with a global mixin (as `DocumentEntriesList.spec.js` does); open `banana-papers/ftm_NK-1`, reset the counter, open `banana-papers/ftm_NK-2`; counter is `2`.
- `renders the header pagination with the entity wording` : text contains `of 3 entities` for `total: 3, perPage: 25`.
- `renders placeholders while loading` and `renders the empty text without entries` : `EntityCardPlaceholder` exists / text contains `No entity matches your search`.
- `renders the end column` : default slot `.test-end` inside `.item-entries-list__end`.

- [ ] **Step 2: Run** `yarn test tests/unit/specs/components/Entity/EntityEntries/EntityEntriesList.spec.js` : FAIL, cannot resolve.

- [ ] **Step 3: Implement** `RowPaginationEntities.vue`, the keys, and `EntityEntriesList.vue` per the Interfaces block.

- [ ] **Step 4: Run** the spec : PASS. If the render-count test gives more than 2, find why (`to` or another prop changing identity) and fix the cause; do not add `v-memo` to hide it.

- [ ] **Step 5: Story** `Components/Entity/EntityEntries/EntityEntriesList` (Default with 5 entries reusing `EntityCard.stories.js` args, Loading, Empty), `vueRouter` decorator with the two entity routes. Smoke test on a Storybook started on a free port (`npx storybook dev -p 6108 --ci --no-open`, `STORYBOOK_URL=http://127.0.0.1:6108 STORYBOOK_IDS=... node .storybook/smoke.mjs`); stop it with `kill` on its PID, not `pkill -f` (which matches the calling shell).
Expected: the 3 stories render without errors.

- [ ] **Step 6: Commit** `feat(entity): add EntityEntriesList on ItemEntriesList ICIJ/datashare#2508`

### Task 4: `Entity.vue` uses the column

**Files:**
- Modify: `src/views/Entity/Entity.vue`
- Modify: `tests/unit/specs/views/Entity/Entity.spec.js`

**Interfaces:**
- Consumes: `EntityEntriesList` (Task 3), route `entity.view` and key `entity.backToList` (Task 1), `EntityCard` `to` (Task 2).

Changes:
- `entries` items gain `to: { name: 'entity.view', params: { project, id: hit._id }, query: listQuery.value }`. `listQuery` is a computed parsed from `watchedQuery` (the existing string), so its identity only changes when the list query does; that keeps every `to` stable while the user switches entities (Review Focus 1).
- Template: `isErrored` keeps the full-page error `EmptyState` with its message; `isEmpty && isListRoute` keeps the illustrated empty state; otherwise `<entity-entries-list v-model:page="page" :entries :total="entityStore.total" :per-page="entityStore.perPage" :loading="isLoading" :display="entriesDisplay" @update:enough-space="enoughFloatingSpace = $event">` with, in its default slot, the back button (`v-if="isEndDisplay"`, class `entity__back`, `ButtonIcon` with `IPhCaretLeft`, `t('entity.backToList')`, `:to="{ name: 'entity.list', query: route.query }"`, `variant="link"`) then `<router-view />`. Remove `RowPagination` and the full-page `EntityCardPlaceholder`.
- `isListRoute = route.name === 'entity.list'`, `enoughFloatingSpace = ref(false)`, `entriesDisplay` = `BOTH` when enough space, else `START` on the list route and `END` on `entity.view` (copy of `Search.vue` without the modal branch); `isEndDisplay` predicate.
- Closing the entity on a list change: in the existing `watch(watchedQuery, ...)` callback, after `refresh()`, call `closeOpenEntity()` which does `router.push({ name: 'entity.list', query: route.query })` only when `route.name === 'entity.view'` (guard clause). This covers page, sort, per-page and `q` with one rule, without giving `useUrlPageParam` a named `to` (the `EntityListSettings` comment explains why mixing named and unnamed targets cancels batched updates).
- `PageContainer` becomes `fluid` like `Search.vue`, so the two columns get the page width.

- [ ] **Step 1: Write the failing tests** (add to `Entity.spec.js`; existing tests must keep passing, adapt only selectors that pointed at the removed stack or `RowPagination`, and say which in the commit message body)
- `renders the cards in the results column` : `EntityEntriesList` exists with 2 cards.
- `links each card to its entity with the list query` : with `query: { page: '2', perPage: '10' }`, the first card's `.entity-card__link` `href` contains `/entities/banana-papers/ftm_NK-1` and `page=2`.
- `opening an entity does not search again` : push `entity.view` with the same query; `searchEntities` call count unchanged.
- `changing page from an open entity returns to the list` : on `entity.view`, push the same route with `page=2`; after `flushPromises` the route name is `entity.list` and `query.page === '2'`.
- `renders the open entity in the end column` : on `entity.view`, `EntityViewPlaceholder` is inside `.item-entries-list__end`.
- `shows the back button only in END display` : list route: no `.entity__back`; `entity.view` with `enoughFloatingSpace` false (emit `update:enoughSpace` false from `DocumentFloating`): `.entity__back` exists and links to `entity.list`.
- `keeps the error message outside the column` : existing error test plus `EntityEntriesList` absent.
- `keeps card links stable while switching entities` : record the first entry's `to` object from `wrapper.findAllComponents(EntityCard)[0].props('to')`, push another entity, same object (`toBe`).

- [ ] **Step 2: Run** `yarn test tests/unit/specs/views/Entity/Entity.spec.js` : the new tests FAIL.

- [ ] **Step 3: Implement** the changes above.

- [ ] **Step 4: Run** `yarn test tests/unit/specs/views/Entity tests/unit/specs/components/Entity tests/unit/specs/components/Item tests/unit/specs/components/Document/DocumentEntries` : PASS.

- [ ] **Step 5: Run it in the app** with `yarn serve` against the backend if available (or Storybook if not): open `/#/entities`, click a card, check the panel, the active card, paging back to the list, and the narrow-window back button. Note in the ledger what could not be checked.

- [ ] **Step 6: Commit** `feat(entity): open an entity in the results column ICIJ/datashare#2508`

## After the last task

Final whole-branch review, then report to the user. No push, no PR, no `gh stack link` without their agreement.
