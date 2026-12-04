# ItemEntriesList (PR 1 of 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract the generic results column `ItemEntriesList` from `DocumentEntriesList` and rebuild `DocumentEntriesList` on it, with no visible or behavioural change on document search.

**Architecture:** Same move as `ItemCard` (PR #573): the shell (split view, sticky header, scrolling list, loading/entries/empty states, scroll helper) goes to `src/components/Item/ItemEntriesList.vue`; everything about documents (hooks, `DocumentCard`, `v-memo`, selection, `watchDocument`) stays in the wrapper. A parity spec pins the current `DocumentEntriesList` before any code moves.

**Tech Stack:** Vue 3 `<script setup>`, Vitest + @vue/test-utils, `vue-scrollto`, Storybook 10.

**Skills to apply while executing:** `icij-style` (Vue, JavaScript, SCSS files: JSDoc on props, small named functions, intention-revealing names, predicates for booleans, BEM, guard clauses; the repo's ESLint config wins on formatting, e.g. no semicolons) and `vue-performance` (no optimisation without a measurement; the `v-memo` hot path below is pinned by a render-count test, not by belief).

**Spec:** `docs/superpowers/specs/2026-11-30-entities-list-design.md` (section "PR 1").

## Global Constraints

- Branch `feat/entities-list` on `feat/entity-ontology` (#557), worktree `/home/dev/Repositories/ICIJ/datashare-client-worktrees/entities-list`. Nothing is pushed without the user's explicit agreement.
- Commits `type(scope): summary ICIJ/datashare#2508`, small and dependency-ordered; `yarn lint --fix` before each commit.
- Run only targeted specs (`yarn test <path>`), never the full suite.
- Example data uses `example.com` / `example.org` and neutral project names (`banana-papers`), never `icij`.
- No em dashes or non-ASCII characters in code, comments, commits.
- `DocumentEntriesList` keeps: root class `document-entries-list`, `.document-card[data-entry-id][data-entry-index]` scroll selector, hooks `document-entries-list:replace` / `document-entries-list:before`, its `v-memo` key, its props and `selection` model.
- Scroll values: offset `-200`, duration `500`, `0` when `prefers-reduced-motion: reduce`.
- `v-memo` on `DocumentCard` must keep working. Measured on the compiler: a `v-memo` inside a scoped slot that the child calls once per entry compiles to `withMemo(..., _cache, 0)`, one cache slot shared by every entry, so the memo misses on every card. The `v-for`, its key and the `v-memo` therefore stay in the wrapper's own template; `ItemEntriesList` exposes one `entries` slot for the whole list, not one slot per entry. This replaces the spec's per-entry `#entry` slot (spec updated in the same commit as this plan).
- Class names move from `document-entries-list__*` to `item-entries-list__*`, custom properties from `--document-entries-list-*` to `--item-entries-list-*` (verified: nothing outside `DocumentEntriesList.vue` reads them).

## Review Focus

- `replace` hook registered: the header and the list must both disappear, exactly as today (test in Task 1 and Task 2).
- `entries` empty array vs `loading` true at the same time: placeholder wins (test in Task 2).
- An unrelated re-render of the list (e.g. `display` changes) must not re-render the cards: the `v-memo` hot path (render-count test in Task 1, kept green in Task 3).
- Scroll target missing (entry not in the current page): no throw, no scroll (test in Task 2).
- `display="start"` keeps the `--display-start` modifier, which switches the column to static/full-height layout on narrow screens (test in Task 2, parity in Task 1).

---

### Task 1: Parity spec for the current `DocumentEntriesList`

**Files:**
- Create: `tests/unit/specs/components/Document/DocumentEntries/DocumentEntriesList.spec.js`

**Interfaces:**
- Consumes: the current `src/components/Document/DocumentEntries/DocumentEntriesList.vue` (unchanged).
- Produces: a spec that must stay green, unchanged, through Task 3. It asserts nothing about `document-entries-list__*` inner class names (they are renamed in Task 3); inner elements are found structurally or by `document-card` / hook names.

Setup: `CoreSetup.init().useAll().useRouterWithoutGuards()`, `useHooksStore().reset()` in `beforeEach`, `vi.mock('vue-scrollto', () => ({ default: { scrollTo: vi.fn() } }))`. Do not stub `DocumentCard`; stub its children as `DocumentCard.spec.js` does (`DocumentThumbnail`, `DocumentActionsGroup`, `DocumentCardProperties`). Entries are `new Document(...)` built from two hits: `{ _id: 'doc-1', _index: 'banana-papers' }`, `{ _id: 'doc-2', _index: 'banana-papers' }` (use the `createHit` helper pattern from `DocumentModal.spec.js` or `es_utils`).

- [ ] **Step 1: Write the spec**

Tests:
- `has the document-entries-list root class` : `wrapper.classes()` contains `document-entries-list`.
- `renders one document card per entry with its entry attributes` : `wrapper.findAll('.document-card[data-entry-id][data-entry-index]')` has length 2; first has `data-entry-id="doc-1"`, `data-entry-index="banana-papers"`.
- `renders the placeholder while loading` : with `loading: true`, `findComponent(DocumentCardPlaceholder).exists()` is true and no `.document-card`.
- `renders the no matches text without entries` : with `entries: []`, text contains `t('documentEntries.noMatches')` (resolve through the i18n plugin, or assert the English string from `src/lang/en.json`).
- `renders the before hook above the cards` : register a hook `{ target: 'document-entries-list:before', definition }` rendering `.hooked-before`; it exists and precedes the first `.document-card` in document order (`compareDocumentPosition` & `DOCUMENT_POSITION_FOLLOWING`).
- `replaces the header and the list with the replace hook` : register `document-entries-list:replace` rendering `.hooked-replace`, pass a `header` slot `<div class="test-header" />`; `.hooked-replace` exists, `.test-header` and `.document-card` do not.
- `renders the header slot and the default slot` : `.test-header` exists; default slot `<div class="test-end" />` exists.
- `marks the start column in start display` : with `display: 'start'`, an element whose class ends with `__start--display-start` exists (`wrapper.find('[class*="__start--display-start"]')`).
- `does not re-render memoized cards on an unrelated update` : stub `DocumentCardProperties` with a render function that increments a counter (`{ render() { cardPropertiesRenders++; return h('div') } }`), pass `properties: ['title', 'path']`; after mount record the count, then `await wrapper.setProps({ display: 'start' })`; the count is unchanged. Sanity check in the same test: `await wrapper.setProps({ properties: ['title'] })` bumps it (the memo key includes the properties). This is the measurement that guards the `v-memo` hot path.
- `scrolls the active document card into view` : set `useDocumentStore().document = entries[1]` after mount, `await flushPromises()`; `VueScrollTo.scrollTo` called once with `(target, 500, { container, offset: -200 })` where `target.matches('.document-card[data-entry-id="doc-2"]')` and `container === target.parentElement`. Mock `window.matchMedia` to return `{ matches: false }`.
- `does not scroll when the document is not in the list` : document `doc-9`; `scrollTo` not called.

- [ ] **Step 2: Run it against the current component**

Run: `yarn test tests/unit/specs/components/Document/DocumentEntries/DocumentEntriesList.spec.js`
Expected: all PASS. A failure here is a spec bug (the component has not changed): fix the spec, not the component.

- [ ] **Step 3: Commit**

```bash
git add tests/unit/specs/components/Document/DocumentEntries/DocumentEntriesList.spec.js
git commit -m "test(document): pin DocumentEntriesList rendering before the refactor ICIJ/datashare#2508"
```

### Task 2: `ItemEntriesList`

**Files:**
- Create: `src/components/Item/ItemEntriesList.vue`
- Create: `tests/unit/specs/components/Item/ItemEntriesList.spec.js`
- Create: `src/stories/components/Item/ItemEntriesList.stories.js`

**Interfaces:**
- Consumes: `DocumentFloating`, `DISPLAY` / `displayValidator` from `@/enums/documentFloating`, `vue-scrollto`.
- Produces (used by Task 3 and PR 2's `EntityEntriesList`):
  - props (each with a JSDoc line): `entries: Array` (default `() => []`), `loading: Boolean`, `display: String` (default `DISPLAY.BOTH`, `displayValidator`).
  - slots: `header`, `before`, `placeholder` (when `loading`), `entries` (when not loading and `entries.length`; the caller renders the `v-for`, keys and `v-memo`), `empty` (otherwise), `replace` (when provided, replaces header and list), default (end column).
  - computed predicates: `hasEntries`, `hasReplace`, `isDisplayStart`.
  - exposed: `scrollIntoView(selector: string): void`.
  - root class `item-entries-list`; inner classes `item-entries-list__start`, `__start--display-start`, `__start__header`, `__start__list`, `__end` (with `py-3`).

- [ ] **Step 1: Write the failing spec**

Mount with `CoreSetup.init().useAll()` plugins, `vi.mock('vue-scrollto', ...)` as in Task 1. Entries `[{ id: 'a' }, { id: 'b' }]`, `entries` slot `<div v-for="entry in entries" :key="entry.id" class="test-entry" :data-id="entry.id" />`, with `entries` passed through the slot's scope or a test wrapper component.

Tests:
- `renders the entries slot` : 2 `.test-entry`, ids `a`, `b`, both inside `.item-entries-list__start__list`.
- `renders the placeholder slot while loading, even with entries` : `loading: true` with entries; `.test-placeholder` exists, no `.test-entry`, no `.test-empty`.
- `renders the empty slot without entries` : `entries: []`; `.test-empty` exists.
- `renders the before slot first in the list` : `.item-entries-list__start__list` first element child is `.test-before`.
- `replace slot wins over header and list` : with `replace`, `header`, `entry` slots; `.test-replace` exists, `.item-entries-list__start__header` and `.item-entries-list__start__list` do not.
- `renders the header and default slots` : `.item-entries-list__start__header .test-header`, `.item-entries-list__end .test-end`.
- `adds the display-start modifier` : `display: 'start'` gives `.item-entries-list__start--display-start`; default `both` does not.
- `scrollIntoView scrolls the match inside the list` : `wrapper.vm.scrollIntoView('[data-id="b"]')`; `scrollTo` called with `(target, 500, { container, offset: -200 })`, `container` is `.item-entries-list__start__list`. With `matchMedia` returning `{ matches: true }`, duration is `0`.
- `scrollIntoView ignores a missing match` : `scrollIntoView('[data-id="zzz"]')` does not throw, `scrollTo` not called.

- [ ] **Step 2: Run it**

Run: `yarn test tests/unit/specs/components/Item/ItemEntriesList.spec.js`
Expected: FAIL, cannot resolve `@/components/Item/ItemEntriesList`.

- [ ] **Step 3: Implement `src/components/Item/ItemEntriesList.vue`**

Template and styles are `DocumentEntriesList.vue`'s with the document parts replaced by the slots above and every `document-entries-list` renamed `item-entries-list` (classes and custom properties). The `scoped` style block and its `:deep` rules move as they are. `scrollIntoView(selector)` queries inside the `__start__list` element (template ref), not the whole document; it returns early (guard clause) when nothing matches. Split it into small named functions (`findEntryElement(selector)`, `scrollDuration()` for the reduced-motion rule) and name the magic values (`SCROLL_OFFSET = -200`, `SCROLL_DURATION = 500`).

- [ ] **Step 4: Run it**

Run: `yarn test tests/unit/specs/components/Item/ItemEntriesList.spec.js`
Expected: PASS.

- [ ] **Step 5: Stories**

`src/stories/components/Item/ItemEntriesList.stories.js`, title `Components/Item/ItemEntriesList`, stories `Default` (5 entries rendered as plain `ItemCard`s with a title, a header text, an end column text), `Loading`, `Empty`. Import paths relative or `@/`, no `~storybook/../src`. Smoke check with the Storybook test command used for #573 (`.storybook/smoke.mjs`; copy `mockServiceWorker.js` into `.storybook/static` if missing, already done in this worktree).
Expected: the three stories render without console errors.

- [ ] **Step 6: Commit**

```bash
yarn lint --fix
git add src/components/Item/ItemEntriesList.vue tests/unit/specs/components/Item/ItemEntriesList.spec.js src/stories/components/Item/ItemEntriesList.stories.js
git commit -m "feat(entries): add the generic ItemEntriesList results column ICIJ/datashare#2508"
```

### Task 3: Rebuild `DocumentEntriesList` on `ItemEntriesList`

**Files:**
- Modify: `src/components/Document/DocumentEntries/DocumentEntriesList.vue` (whole file)
- Test: `tests/unit/specs/components/Document/DocumentEntries/DocumentEntriesList.spec.js` (from Task 1, unchanged)

**Interfaces:**
- Consumes: Task 2's props, slots and `scrollIntoView`.
- Produces: same public API as today (props `entries`, `selectMode`, `properties`, `loading`, `display`; model `selection`; slots `header`, default).

- [ ] **Step 1: Rewrite the wrapper**

Root `<item-entries-list ref="element" class="document-entries-list" :entries :loading :display>`. Slots:
- `#replace` only `v-if="hasEntriesListReplace"`: `<hook name="document-entries-list:replace" />`.
- `#header`: forwards `<slot name="header" />`.
- `#before`: `<hook name="document-entries-list:before" />`.
- `#placeholder`: `DocumentCardPlaceholder` with today's props (`:properties`, `:repeat="5"`, `vertical-actions`).
- `#entries`: today's `v-for` of `DocumentCard`, unchanged (`:key="entry.id"`, `v-model:selected`, `v-memo`, `:active`, `:document`, `:select-mode`, `:properties`, `data-entry-id`, `data-entry-index`). The `v-for` lives in this template so each card gets its own memo cache slot.
- `#empty`: the `documentEntries.noMatches` paragraph, same classes.
- default: forwards `<slot />`.

`watchDocument(scrollDocumentCardIntoView)`, where `documentCardSelector({ id, index })` builds `.document-card[data-entry-id="${id}"][data-entry-index="${index}"]` and `scrollDocumentCardIntoView(document)` passes it to the exposed `scrollIntoView`. Delete the style block, `startClassList`, `VueScrollTo` and `DocumentFloating` imports.

- [ ] **Step 2: Run both specs**

Run: `yarn test tests/unit/specs/components/Document/DocumentEntries tests/unit/specs/components/Item`
Expected: PASS, with the Task 1 spec file untouched (`git diff --stat` on it is empty). The render-count test passing is the measurement that the `v-memo` hot path survived.

- [ ] **Step 3: Visual parity in Storybook**

Open `Components/Document/DocumentEntries` stories (existing `DocumentEntries.stories.js`) and the smoke test; compare list layout, sticky header, separator, and the narrow `start` display against `feat/entity-ontology`.
Expected: no difference; smoke test passes.

- [ ] **Step 4: Commit**

```bash
yarn lint --fix
git add src/components/Document/DocumentEntries/DocumentEntriesList.vue
git commit -m "refactor(document): build DocumentEntriesList on ItemEntriesList ICIJ/datashare#2508"
```

## After the last task

Do not push. Report to the user; PR creation and the gh stack #574 insertion (`gh stack unstack` / `init` / `submit --auto`) wait for their agreement. PR 2 and PR 3 get their own plans once PR 1 is reviewed.
