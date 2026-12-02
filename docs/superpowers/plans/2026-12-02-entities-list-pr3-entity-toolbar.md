# Entities toolbar (PR 3 of 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/entities` gets a toolbar laid out like document search. Its "Type entities" input drives the `q` URL query. Filters, search breadcrumb and project selector are shown but disabled, and a settings toggle opens `EntityListSettings`.

**Architecture:** `EntityToolbar` is presentational:
- it mirrors a `query` prop into its input and emits `submit` with the typed text;
- it owns no URL or store state.

`Entity.vue` owns the navigation: a `useUrlParam('q')` bound to `entity.list`, like `page`. On submit it writes `q` and resets `page` to 1 in one batched navigation. The existing `watchedQuery` watch refreshes the list. No new store or composable.

**Tech Stack:** Vue 3 `<script setup>`, vue-router, Pinia, Vitest + @vue/test-utils, Storybook 10.

**Spec:** `docs/superpowers/specs/2026-11-30-entities-list-design.md` (section "PR 3"). Mockup: Figma file `zuUb7ndAVzky62jhRP1edJ`, frame "23.0 - 1400 - I see entities" (node `12049:82190`).

**Skills to apply while executing:**
- `icij-style`: JSDoc on props, small named functions, predicate names, guard clauses, BEM. The repo's ESLint wins on formatting.
- `vue-performance`: no `v-memo`, `shallowRef` or `markRaw` without a measurement. Nothing in this PR is a hot path.

## Global Constraints

- **Branch:** `feat/entity-toolbar` on `feat/entity-view` (#576), in the worktree `/home/dev/Repositories/ICIJ/datashare-client-worktrees/entities-list`. Nothing is pushed without the user's explicit agreement.
- **Commits:** `type(scope): summary ICIJ/datashare#2508`, small and in dependency order. Run `npx eslint --fix <files>` before each commit.
- **Tests:** run only the targeted specs, never the full suite.
- **Example data:** projects `banana-papers` and `flowera`, query `Jane`. Never `icij`.
- **Characters:** no em dashes, no non-ASCII characters.
- **Anti-goal:** the toolbar must never read or write the document search store. That rules out `SearchBar` and `SearchToolbar`, which call `searchStore.setQuery` and `setIndices`. Use `SearchBarInput` and `SearchBarInputDropdownForProjects` directly.
- **No "Advanced" button.** It is removed, not deferred.
- **One navigation target for list parameters:** every list parameter targets `{ name: 'entity.list' }` (the `ENTITY_LIST_ROUTE` constant already in `Entity.vue`). `batchQueryParamUpdate` keys its pending batch on the target route name, so mixing targets makes one update cancel the other.

## Review Focus

- **Whitespace-only or empty submit:** it clears the query, so the URL has no `q` and the list shows everything. Never `q=%20%20` (Task 1 test, Task 2 test).
- **Resubmitting the same query from page 3:** back to page 1, which triggers one new search (Task 2 test).
- **Submitting while an entity is open:** back to `entity.list` in one navigation, so browser Back reopens the entity (Task 2 test).
- **Browser Back after a search:** the input shows the previous `q` again, because it mirrors the prop and is not frozen at mount (Task 1 test).
- **Sidebar closed:** the entities page has no page header, so the toolbar is the only place to reopen the sidebar (Task 1 test).

---

### Task 1: `EntityToolbar`

**Files:**
- Create: `src/components/Entity/EntityToolbar/EntityToolbar.vue`
- Modify: `src/lang/en.json` (add `entity.toolbar.placeholder`)
- Create: `src/stories/components/Entity/EntityToolbar/EntityToolbar.stories.js`
- Test: `tests/unit/specs/components/Entity/EntityToolbar/EntityToolbar.spec.js`

**Interfaces:**
- Consumes: `SearchBarInput` (v-model string; the native form `submit` falls through to `FormControlSearch`, which emits `submit`; emits `clear`), `SearchBarInputDropdownForProjects` (v-model array of `{ name }`, prop `disabled`; `no-caret` falls through), `ButtonToggleFilters` (no `disabled` prop: the attribute falls through to `ButtonIcon`), `ButtonToggleSearchBreadcrumb` (prop `disabled`), `ButtonToggleSettings` and `ButtonToggleSidebar` (v-model `active`), `useCompact` (same use as `SearchToolbar`).
- Produces: `<entity-toolbar :query :projects v-model:toggle-sidebar v-model:toggle-settings @submit>`.
  - Prop `query: String` (default `''`) is the submitted query to show.
  - Prop `projects: Array` of project names (default `[]`).
  - Models `toggleSidebar` and `toggleSettings` are Booleans.
  - Event `submit(query: string)` emits the trimmed text, `''` when it is blank.

- [ ] **Step 1: Write the failing spec**

Mount with `mount` (not shallow: the disabled assertions read rendered buttons), `CoreSetup.init().useAll()` plugins, and `useCompact` mocked as in `tests/unit/specs/components/Search/SearchToolbar/SearchToolbar.spec.js`. Tests:

```js
it('shows the submitted query in the input', ...)            // props { query: 'Jane' } -> input element value 'Jane'
it('follows a new query, e.g. after browser back', ...)      // setProps({ query: 'John' }) -> input value 'John'
it('emits the typed query on submit', ...)                   // input.setValue('Jane'); form.trigger('submit') -> emitted('submit') toEqual [['Jane']]
it('emits an empty query for a blank submit', ...)           // setValue('   '); submit -> [['']]
it('emits an empty query when a query is cleared', ...)      // props { query: 'Jane' }; SearchBarInput emits 'clear' -> [['']]
it('does not submit on clear without a query', ...)          // props { query: '' }; emit 'clear' -> emitted('submit') undefined
it('uses the entities placeholder', ...)                     // input attributes('placeholder') toBe 'Type entities'
it('disables filters, search breadcrumb and projects', ...)  // '.button-toggle-filters', '.button-toggle-search-breadcrumb' and the projects dropdown toggle button have attribute 'disabled'
it('shows the user projects in the projects dropdown', ...)  // props { projects: ['banana-papers', 'flowera'] } -> SearchBarInputDropdownForProjects props('modelValue') toEqual [{ name: 'banana-papers' }, { name: 'flowera' }]
it('toggles the settings', ...)                              // click '.button-toggle-settings' -> emitted('update:toggleSettings') toEqual [[true]]
it('shows the sidebar toggle only when the sidebar is closed', ...) // toggleSidebar false -> ButtonToggleSidebar exists; true -> not
it('has no advanced search button', ...)                     // findComponent({ name: 'ButtonToggleAdvancedSearch' }).exists() toBe false
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/unit/specs/components/Entity/EntityToolbar`
Expected: FAIL, the component cannot be resolved.

- [ ] **Step 3: Add the i18n key and implement `EntityToolbar.vue`**

`en.json`: `entity.toolbar.placeholder` = `"Type entities"`, placed after `entity.backToList`.

The template follows `SearchToolbar`:
- **Root:** `.entity-toolbar`, with the `--compact` modifier from `useCompact` (threshold 770).
- **Sidebar toggle:** `ButtonToggleSidebar`, only when `!toggleSidebar`, as in `SearchToolbar`.
- **`.entity-toolbar__filters`:** `ButtonToggleFilters` and `ButtonToggleSearchBreadcrumb`, both `disabled`, with no `v-model`.
- **`.entity-toolbar__form`:** `SearchBarInput` (local `query` ref, `:placeholder="t('entity.toolbar.placeholder')"`, `:compact`, `:show-submit="!compact"`), then `ButtonToggleSettings` (`v-model:active="toggleSettings"`).
- **Input `#addons`:** `SearchBarInputDropdownForProjects` (`disabled`, `no-caret`, `:model-value="projectOptions"`).

Script:
- **Mirroring:** the local `query` ref mirrors `props.query` through `watch(() => props.query, ..., { immediate: true })`. This is what makes Back show the previous query.
- **Named functions:**
  - `submit()`: `emit('submit', query.value.trim())`;
  - `clear()`: guard `if (!props.query) return`, then `emit('submit', '')`;
  - `projectOptions`: a computed mapping names to `{ name }`.
- **Styles:** copy `SearchToolbar`'s scoped styles, renamed to `.entity-toolbar`, without `--no-search-filters`.

Story `Components/Entity/EntityToolbar` has 2 stories: Default, and WithQuery (`query: 'Jane'`, `projects: ['banana-papers', 'flowera']`).

- [ ] **Step 4: Run the spec**

Run: `npx vitest run tests/unit/specs/components/Entity/EntityToolbar`
Expected: PASS, 12/12.

- [ ] **Step 5: Smoke-test the story**

Run `npx storybook dev -p 6108 --ci --no-open` in the background, then `STORYBOOK_URL=http://127.0.0.1:6108 STORYBOOK_IDS=components-entity-entitytoolbar--default,components-entity-entitytoolbar--with-query node .storybook/smoke.mjs`. Stop the server with `kill` on the pid from `ss -ltnp`; never use `pkill -f`.
Expected: both stories render with no error.

- [ ] **Step 6: Commit**

```bash
npx eslint --fix src/components/Entity/EntityToolbar/EntityToolbar.vue src/stories/components/Entity/EntityToolbar/EntityToolbar.stories.js tests/unit/specs/components/Entity/EntityToolbar/EntityToolbar.spec.js
git add src/components/Entity/EntityToolbar src/lang/en.json src/stories/components/Entity/EntityToolbar tests/unit/specs/components/Entity/EntityToolbar
git commit -m "feat(entity): add the entities toolbar ICIJ/datashare#2508"
```

### Task 2: Search entities from the toolbar in `Entity.vue`

**Files:**
- Modify: `src/views/Entity/Entity.vue`
- Test: `tests/unit/specs/views/Entity/Entity.spec.js`

**Interfaces:**
- Consumes: `EntityToolbar` from Task 1; `useUrlParam(name, { to })` from `@/composables/useUrlParam`; `useViews()` (`toggleSidebar`, `toggleSettings`); the existing `page`, `ENTITY_LIST_ROUTE`, `userProjects` and `watchedQuery` in `Entity.vue`.
- Produces: nothing consumed later.

- [ ] **Step 1: Write the failing tests in `Entity.spec.js`**

Drive the toolbar through `wrapper.findComponent(EntityToolbar).vm.$emit(...)`. After each emit, wait 120 ms and run `flushPromises()`, as the existing paging test does, to let the 50 ms batch push.

```js
it('passes the URL query and the user projects to the toolbar', ...)
// mountView({ query: { q: 'Jane' } }) -> toolbar props('query') 'Jane', props('projects') ['banana-papers', 'flowera']
it('searches the submitted query from page 1', ...)
// mountView({ query: { page: '3' } }); emit('submit', 'Jane') -> route.query.q 'Jane', route.query.page '1', store.query 'Jane', store.from 0
it('goes back to page 1 when the same query is submitted again', ...)
// mountView({ query: { q: 'Jane', page: '3' } }); emit('submit', 'Jane') -> route.query.page '1', search called twice in total
it('drops q from the URL for an empty query', ...)
// mountView({ query: { q: 'Jane' } }); emit('submit', '') -> route.query.q undefined
it('closes the open entity in one navigation when searching', ...)
// mountView with params; emit('submit', 'Jane') -> route name 'entity.list'; router.back() -> name 'entity.view'
it('keeps the toolbar on the error and empty states', ...)
// mountView({ reject: new Error('boom') }) and mountView({ hits: [] }) -> EntityToolbar exists
it('opens the settings from the toolbar', ...)
// emit('update:toggleSettings', true) -> useAppStore().settings.closed false
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run tests/unit/specs/views/Entity/Entity.spec.js`
Expected: the 7 new tests FAIL, because there is no `EntityToolbar` in the view. The existing tests still pass.

- [ ] **Step 3: Implement the wiring in `Entity.vue`**

- **Bindings:**
  - `const q = useUrlParam('q', { to: ENTITY_LIST_ROUTE })`, next to `page`;
  - `const { toggleSidebar, toggleSettings } = useViews()`.
- **`searchEntities(query)`:** a named function with JSDoc saying why `q` and `page` are written together (one batched navigation to `entity.list`).
  - It sets `q.value = query || undefined`. `undefined` drops the key from the URL, while `''` would leave `q=`.
  - It sets `page.value = 1`.
- **Template:** `<entity-toolbar class="entity__toolbar" :query="route.query.q ?? ''" :projects="userProjects" v-model:toggle-sidebar="toggleSidebar" v-model:toggle-settings="toggleSettings" @submit="searchEntities" />` is the first child of `page-container`, above the error and empty states, so it stays visible in both.
- **Unchanged:** `refresh` and the `watchedQuery` watch. `q` is already one of `LIST_QUERY_KEYS`.

- [ ] **Step 4: Run the view and settings specs**

Run: `npx vitest run tests/unit/specs/views/Entity tests/unit/specs/components/Entity`
Expected: PASS, every test including the 7 new ones.

- [ ] **Step 5: Check it in the app**

Run `npx vite --port 9019 --strictPort` against the backend on `localhost:8080`, then drive it with a Playwright script in `.superpowers/sdd/`, which is gitignored. Check:
- the toolbar renders;
- typing a word and pressing Enter shows `#/entities?q=<word>&page=1` with a filtered list;
- clearing it shows the full list again;
- the settings toggle opens the "Entities settings" panel;
- filters, breadcrumb and projects are disabled.

Take a screenshot at 1400 px and one at 700 px. Then stop vite with `kill` on its pid.
Expected: all five checks hold, and the toolbar wraps without overflowing at 700 px.

- [ ] **Step 6: Commit**

```bash
npx eslint --fix src/views/Entity/Entity.vue tests/unit/specs/views/Entity/Entity.spec.js
git add src/views/Entity/Entity.vue tests/unit/specs/views/Entity/Entity.spec.js
git commit -m "feat(entity): search entities from the toolbar ICIJ/datashare#2508"
```
