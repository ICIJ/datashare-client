# Entity detail panel: shell, entity fetch, Metadata tab, navigation (ICIJ/datashare#2509)

Date: 2026-12-09. Follows the entities list (`docs/superpowers/specs/2026-11-30-entities-list-design.md`),
merged with the entity stack #574 and gated behind the `experimental` setting.

Mockup: Figma file `zuUb7ndAVzky62jhRP1edJ`, page UX-UI, frames "23.d0 - I explore entities in Entities"
(node `15262:88512`) and "23.d1 - I select entities in Entities" (node `15274:92173`).

## Intent

Clicking an entity card opens the right column (`entity.view`, `entities/:project/:id`), which today renders
`EntityViewPlaceholder`: caption, project, "details come later". It does not fetch the entity, so a deep link to
an entity outside the current list page shows its raw id.

This story turns the placeholder into the panel the other detail stories hang on: it loads its own entity, shows
a header and the three tabs, fills the Metadata tab, and lets the user step from one entity of the list to the
next. The other tabs are filled by their own stories, one PR each, so the panel grows step by step (the user's
choice, "plus progressif").

## Goals

- The panel shows its entity whatever the list shows: from the list store when it holds it, otherwise fetched
  from `<project>.entities` by `_id` (deep link, linked entity, list not loaded).
- Header: entity caption, schema badge, project badge.
- One tab, Metadata: `entityId`, `model`, `modelVersions`, `entityType`. Properties and relations (#2511) and
  Source document (#2524) each add their own tab in their story (user's decision after the UX review: no empty
  tab ships).
- Previous / next buttons step through the entities of the list, across pages, like the document view.
- Before that, a separate refactor PR renames `DocumentSearchNav` to `ItemSearchNav` so documents and entities
  share it.

## Non-goals

- The mockup's top bar (tags / notes / recommended counters, star, share, download, expand): the backend has none
  of these for entities. Left out until it does (user's decision).
- "Similar entities" tab: in the mockup, in no issue.
- Properties and relations tab, its content and its filter input: ICIJ/datashare#2511.
- Source document tab and its content: ICIJ/datashare#2524.
- Tab routing (`?tab=`), remembering the last tab, tab keyboard shortcuts: come with the second tab (#2511).
- Moving the list error into the list column: ICIJ/datashare#2588.
- The mockup's "Creation details" / "Extraction details" tab name: the issue says Metadata, keep Metadata.

## Anti-goals

- Fake data in the panel: no zero counters, no disabled buttons standing in for missing backend features.
- The panel depending on the list: it must render a deep-linked entity even when the list is empty, on another
  page, or still loading. Known exception until ICIJ/datashare#2588: when the list request fails, `Entity.vue`
  replaces the whole column (and its `router-view`) with the error, so the panel is hidden. Fixing that is
  #2588's work, kept out of this story (my call, follows the agreed order).
- Touching document behaviour in the rename PR: it is a pure rename, every document spec stays green unchanged.

## Constraints

- Vue 3 `<script setup>`, existing components first (`TabGroupNavigation`, `EntityTypeBadge`, `ProjectButton`,
  the renamed `ItemSearchNav`), ICIJ style, no new dependency.
- Index facts: `_id` = `<model>_<entityId>`, property values always arrays, `properties.ftm_<prop>`, `documentIds`
  array. `modelVersions` may be a string or an array: render either.
- Entity ids are only unique within a project: every lookup is scoped to `<project>.entities`.
- The list's URL keys (`q`, `page`, `perPage`, `sort`, `order`) are watched by `Entity.vue`
  (`watchedQuery`): any other query key (e.g. `tab`) must not refresh the list.
- Targeted specs only; `npx eslint --fix` on touched files; small commits `type(scope): summary ICIJ/datashare#N`.
- One worktree per branch under `/home/dev/Repositories/ICIJ/datashare-client-worktrees/`.

## Approaches

### Navigation between entities

- **A. Within the current page only.** Disabled at the page edges, hidden when the open entity is not on the page.
  A few lines, no request.
- **B. Across pages, like the document view (picked by the user).** At a page edge, the neighbour is fetched by
  position and opened together with the new page in one navigation; the list reloads on that page.
  Closer to the document, costs one request per page crossing and the race handling.

The user picked B, and asked for a separate preliminary PR renaming the navigation component so it fits both.

### Other calls (mine, accepted with the approach message)

- Fetch in the view, no store change, and only when the list store does not hold the entity (perf review).
- Tabs with `TabGroupNavigation` directly; with a single tab there is no tab state at all.

### Sharing with the document view (user's rule: only where needed)

- Shared now: the prev / next component (`ItemSearchNav`, PR 1).
- Same structure, not a shared component: the header row (`header-start` slot, `nav` slot, as
  `DocumentView.__header`) and the title row (as `DocumentViewTitle`). A few lines of layout; a wrapper component
  would add an indirection for nothing.
- To share in #2511, when a second tab exists: the tab logic of `DocumentViewTabs` (tab in the URL, last tab kept
  in settings, `goToPreviousTab` / `goToNextTab` / `back` shortcuts), extracted into an item-level component then.

## Design

### PR 1: `refactor(item): rename DocumentSearchNav to ItemSearchNav`

- Move `src/components/Document/DocumentSearchNav/{DocumentSearchNav,DocumentSearchNavItem}.vue` to
  `src/components/Item/ItemSearchNav/{ItemSearchNav,ItemSearchNavItem}.vue` (next to `ItemEntriesList`), with
  classes `item-search-nav` / `item-search-nav-item`.
- Update both users (`src/views/Search/SearchNav.vue`, `DocumentViewerModalNav.vue`), the story (move to
  `src/stories/components/Item/ItemSearchNav/`), the `component` field in `src/utils/keyboardShortcuts.json`.
  The previous / next label props land in PR 2 with their first user, so PR 1 is a strict rename.
- Labels: the i18n key `documentSearchNavItem` stays as it is. The `src/lang/*.json` translations come from
  Crowdin (`crowdin.yml`, source `en.json`): renaming the key would drop every translation at the next sync
  (my call).
- No behaviour change. Shortcut action names (`goToPreviousDocument`, `goToNextDocument`) stay as they are in
  this PR.

### PR 2: `feat(entity): ...` the panel (ICIJ/datashare#2509), stacked on PR 1

**Entity source.** `hit = entityStore.hitById(project, id)` when the list store holds it (every card click, every
step inside the page, every page crossing once the store holds the new page: 0 request). Otherwise
`elasticsearch.getEntityById({ project, id })`: a search on `entitiesIndex(project)` with an `ids` query, size 1,
`IGNORE_MISSING_INDEX`. The fetched hit is kept in a `shallowRef` (raw hit, replaced whole), and a response that is
no longer for the current route params is dropped (watcher `onCleanup` flag, which also covers unmount).
States: loading -> a placeholder (no raw id as a heading); no hit -> `EmptyState` "This entity cannot be found."
with the list's empty illustration; request error -> `EmptyState` with the error message, as the list does.

**Component.** `EntityViewPlaceholder.vue` becomes `src/views/Entity/EntityView/EntityView.vue`; the route
`entity.view` points at it; its spec is rewritten as `EntityView.spec.js`. Props stay `project`, `id`. Slots
`header-start` and `nav`, laid out in one row as `DocumentView.__header` does.

**Layout** (from frame 23.d0, without the top bar):

```
[< Back to list]                                          [<] [>]     <- header-start / nav, one row
Elena Varga                                     [Person] [Heads of Mission]
(i) Metadata
-------------------------------------------------------------------
Entity id        3f2a...
Model            FollowTheMoney
Model versions   4.10.2
Entity type      Person
```

- Caption: `entityCaption(hit._source)`.
- Title row as `DocumentViewTitle`: caption grows, badges `flex-shrink-0`, `justify-content-between`.
  `EntityTypeBadge` (`model`, `entityType`) is not in the mockup's title row: kept because a deep-linked entity
  has no card next to it to show its schema; said in the PR body.
- One `TabGroupNavigationEntry` "Metadata" (info icon), active, no route.
- Metadata rows: `CardPropertiesEntry`, values through `entityModelLabel` ("FollowTheMoney") and
  `entityTypeLabel`; `modelVersions` string or array.
- The back button (`entity__back`) moves from above the `router-view` into the `header-start` slot, and its route
  takes `listQuery` (not `route.query`).

**Navigation (B).** The list state lives in `Entity.vue`, so the logic does too, and it reaches the panel through
the `#nav` slot, the way `Search.vue` passes `<search-nav>` into the document view.

- Position of the open entity: index of `(project, id)` in `entries` plus `entityStore.from`. Not on the page
  (deep link, linked entity, list still loading): no buttons.
- Disabled previous at position 0, disabled next at `total - 1`.
- Inside the page (neighbour index within `entries`): push the neighbour's `entityRoute`. No request.
- Crossing a page edge, like `useSearchNav` (one request): set `entityStore.from` to the target page, `await
  entityStore.search()`, then push `entity.view` for the first (next) or last (previous) hit with the list query
  and the new `page`. A one-shot flag makes the list watcher skip the refresh that push would trigger. The panel
  finds the hit in the store: no panel fetch.
- A click while a crossing is in flight is ignored. If `route.fullPath` changed during the search (another card,
  a new query, Back), no push, and `refresh()` reloads what the URL names. A failed search: a toast, the route stays.
- Labels "Previous entity" / "Next entity" via the new props (added in this PR). Keyboard shortcuts: add
  `entity.list` to the `route` of the two shortcut entries. The shortcuts help still says "document" there;
  entity-specific labels are a follow-up.

**For the next stories (decided now so they stay fast).**
- #2511: card link rows (`EntityCardLinkEntry:58-60`) must take the card's list query instead of `route.query`
  once `?tab=` exists, or `tab` leaks into links (and every link row rebuilds on each navigation).
- #2511: the panel's relations come from a panel-level composable for one entity, not from the list store
  (`MAX_EDGES` is shared by the whole page, `linkedHit` is a linear scan): one `getEdgesTo` with `entityIds: [id]`
  and its own cap plus a count per edge type for "+ N more", one `getEntitiesByIds` in parallel, an index by
  `_index/entityId`, an abort signal for fast stepping (`abortableSearchRequest` exists). Each tab mounts lazily
  (active tab only) and owns its fetch keyed on `(project, id)`.
- #2524: document lookup without `content` (`CONTENT_FIELDS` excluded), capped, with "+ N more".

## Commits (PR 2, in order)

1. `feat(entity): fetch an entity by its id ICIJ/datashare#2509` (api helper + spec)
2. `feat(entity): show the open entity in its own panel ICIJ/datashare#2509` (rename to EntityView, store first
   then fetch, header, Metadata tab, loading / not found / error, back button in `header-start`)
3. `feat(entity): step through the list from the open entity ICIJ/datashare#2509`

## Follow-ups (from the UX and perf reviews)

- Remember the last tab, tab shortcuts, Escape back to the list: with #2511 (shared tab logic).
- Focus the caption (or a live region) after a step; reset the panel scroll on entity change: once the panel has
  long content (#2511).
- Keep the previous entity dimmed while a fetched one loads (deep links only): nice to have.
- A `perPage` typed in the URL that does not divide 10000 breaks the last list page (pre-existing, not this PR).

## Left to the builder

- Exact i18n wording, icons, spacing.
- Spec layout and fixtures (no "icij" in example data).
