# Entities list: results column, open entity, toolbar

Implements ICIJ/datashare#2508 (story of epic ICIJ/datashare#2495), in three stacked PRs on top
of `feat/entity-ontology` (#557), gh stack #574.

Mockup: Figma file Datashare, frame "23.0 - 1400 - I see entities" (node 12049:82190).
Results column variants: frame ItemEntriesList (node 4436:38731).

## Intent

Today `/entities` (`src/views/Entity/Entity.vue`) is a plain stack of `EntityCard`s with a
`RowPagination` below. The mockup makes it the same screen as document search: a results column on
the left, the opened entity on the right, a toolbar on top. Users should recognise the search page
and move between the two without relearning anything.

The document results column (`DocumentEntriesList`) is the template. Its generic shell is extracted
once, as `ItemCard` was for cards (PR #573), so documents and entities share one implementation.

## Goals

1. `ItemEntriesList`: the generic results column, extracted from `DocumentEntriesList`;
   `DocumentEntriesList` rebuilt on it with no visible or behavioural change.
2. `EntityEntriesList` on `ItemEntriesList`: entity cards in the column, a header like the
   documents one, clicking a card opens the entity in the right panel (a child route), the open
   card is active and scrolled into view.
3. `EntityToolbar`: the search input ("Type entities") drives `q`; the Filters button, the
   search breadcrumb toggle and the project selector are displayed like on document search but
   inactive.

## Non-goals (set aside, placeholder where they have a visible spot)

| Set aside | Placeholder |
| --- | --- |
| Entity detail panel content (counters, properties, "N documents mention this entity"), ICIJ/datashare#2509 | `EntityViewPlaceholder`: entity caption, project, and a line saying the detail comes later |
| Filters behaviour | `ButtonToggleFilters` rendered disabled |
| Search breadcrumb behaviour | `ButtonToggleSearchBreadcrumb` rendered disabled |
| Project selector behaviour (the list already queries every project of the user) | `SearchBarInputDropdownForProjects` rendered disabled |
| Select mode, checkboxes, batch download | none: the header shows no batch toggle and no download button |
| Card actions (star, share, download, expand) | none |
| Mentions / Documents counters on the card | none (not in the index today) |
| Grid and table layouts | none: list only; the settings panel gains no layout section |
| Modal fallback when the column is too narrow | none: narrow screens show the column or the panel, as `DISPLAY` already does |

"Advanced" (advanced search) is removed from the entities toolbar, not deferred.

## Anti-goals

- Any visible or behavioural change on document search (PR 1 is a pure refactor).
- `SearchBar` / `SearchToolbar` writing to the document search store from the entities page.
- Entity hooks reusing the `document-entries-list:*` names (a document plugin must not show up on
  the entities page).

## Constraints

- Stack: PR 1 on `feat/entity-ontology`, PR 2 on PR 1, PR 3 on PR 2; insert them into gh stack
  #574 with `gh stack unstack` / `init` / `submit --auto` (stacked PRs cannot be retargeted with
  `gh pr edit --base`).
- Commits `type(scope): summary ICIJ/datashare#2508`, small and dependency-ordered.
- `DocumentEntriesList` keeps the `.document-card[data-entry-id][data-entry-index]` scroll
  selector working, its hooks (`document-entries-list:replace`, `document-entries-list:before`),
  its `v-memo` key and its scoped styles' effect.
- The entity list key includes the project: `${hit._index}/${hit._id}` (ES `_id` is only unique
  within an index).
- Each card's project comes from its hit's `_index` (`hitProject` in `Entity.vue`).
- Example data uses `example.com` / `example.org`, never `icij`.

## Approaches considered

- **A. Generic `ItemEntriesList` with thin wrappers** (picked). Mirrors the `ItemCard` extraction;
  document search unchanged; entity pages get their own names and hooks.
- B. Make `DocumentEntriesList` generic in place with an entry slot. Fewer files, but entity pages
  carry "Document" names and `document-entries-list:*` hooks, so document plugins leak onto them.
- C. Reuse `SearchToolbar` / `SearchBar` behind props. Fastest toolbar, but both are wired to the
  document search store (`searchStore.setQuery`, `setIndices`); every behaviour needs a guard.

## Design

### PR 1: `refactor(entries): extract ItemEntriesList`

`src/components/Item/ItemEntriesList.vue` holds what `DocumentEntriesList` has that is not about
documents:

- `DocumentFloating` with `no-reduce no-expand fill`, prop `display` (same validator), and the
  `:deep` separator / floating styles.
- Start column: header slot (sticky as today), list container (`__start__list`, scrolls), a
  `before` slot at the top of the list, then one of three states:
  - `loading` prop true: `#placeholder` slot;
  - `entries.length`: `#entries` slot, once for the whole list; the caller renders the `v-for`,
    keys, `v-memo` and cards in its own template (a `v-memo` inside a slot called once per entry
    shares one compiler cache slot across entries and never hits);
  - otherwise: `#empty` slot.
- A `replace` slot that, when given, replaces the whole start content (for the
  `document-entries-list:replace` hook).
- End column: default slot.
- `scrollIntoView(selector)`: exposed method; scrolls the first match inside the list container
  with the current offset (-200), duration (500, 0 under reduced motion) and `vue-scrollto`.
- Class names move from `document-entries-list__*` to `item-entries-list__*`; the CSS custom
  properties follow (`--item-entries-list-*`).

`DocumentEntriesList` becomes a wrapper: `<item-entries-list class="document-entries-list">`,
passing its hooks into `replace` / `before`, its `DocumentCardPlaceholder` into `placeholder`, the
`documentEntries.noMatches` paragraph into `empty`, and its existing `v-for` of `DocumentCard`
(with `v-model:selected`, `v-memo`, `data-entry-*`) into `entries`. It keeps `watchDocument` and calls the
exposed `scrollIntoView` with the document selector.

### PR 2: `feat(entity): open an entity in the results column`

- Route: child of `entity.list`, `name: 'entity.view'`, `path: ':project/:id'`, `props: true`,
  component `src/views/Entity/EntityView/EntityViewPlaceholder.vue`.
- `src/components/Entity/EntityEntries/EntityEntriesList.vue` on `ItemEntriesList`:
  - header: total and compact pagination, wording "entities" (new i18n key), no batch toggle, no
    download;
  - placeholder: `EntityCardPlaceholder`; empty: the existing `entity.emptyStateLabel` text;
  - entries: a `v-for` keyed `${hit._index}/${hit._id}` of `EntityCard` wrapped in a `router-link` (or with a stretched link) to
    `{ name: 'entity.view', params: { project, id: hit._id } }`, `active` when the current route
    is `entity.view` with the same project and id, `data-entry-id` / `data-entry-project` for the
    scroll selector;
  - scrolls the active card into view when the route params change.
- `Entity.vue` renders `EntityEntriesList` instead of the card stack and `RowPagination`;
  `<router-view>` goes in the end column. `display` follows `Search.vue`'s `entriesDisplay` logic
  (`START` on the list route without enough space, `END` on the entity route without enough
  space, `BOTH` otherwise), without the modal branch.
- **List state while an entity is open** (my call, mirroring document search): the card link
  carries the current list query (`q`, `page`, `perPage`, `sort`, `order`), so opening an entity
  does not refresh or reset the list. Paging, sorting, changing per-page, and submitting a new `q`
  (PR 3) go back to `entity.list` with the new query, closing the open entity, as
  `useUrlPageFromWithStore` with `to: { name: 'search' }` and the `SearchBar` submit do. The
  `watchedQuery` refresh in `Entity.vue` stays keyed on the query only, so switching entities does
  not refetch the list.
- **Back to the list on a narrow screen** (my call, mirroring `ButtonBackToSearch` in `Search.vue`):
  when `display` is `END`, the end column shows a back button to `entity.list` with the current
  query, above the placeholder; new i18n key for its label.
- **Error and empty states** (my call, mirroring `Search.vue`): the toolbar (PR 3) stays visible;
  the error stays a full-page `EmptyState` with the error message, outside the column; the
  illustrated full-page empty state stays for the list route with no results; the column's
  `#empty` text covers the remaining case (an entity route open over an empty page).
- `EntityViewPlaceholder` shows the entity caption (`entityCaption` from `useEntityProperties`)
  and the project from the matching hit in `entityStore.hits`; if the hit is not in the current
  page (deep link), it shows the id. Plus one line saying the details come with the next version.

### PR 3: `feat(entity): add the entities toolbar`

`src/components/Entity/EntityToolbar/EntityToolbar.vue`, laid out like `SearchToolbar`:

- `ButtonToggleFilters` and `ButtonToggleSearchBreadcrumb`, disabled;
- `SearchBarInput` with placeholder "Type entities" (new i18n key), bound to the `q` URL query
  (submitting resets `page` to 1); the existing `watchedQuery` in `Entity.vue` refreshes the list;
- `SearchBarInputDropdownForProjects`, disabled, showing the user's projects;
- `ButtonToggleSettings` opening the existing `EntityListSettings`.

No "Advanced" button.

### PR 4: `feat(entity): lay out the entity card like the design`

Added 2026-12-02, after PR 3, on top of it. Decided by the user: a new PR, no card actions, the
entity type badge shown. Mockup: Figma file `zuUb7ndAVzky62jhRP1edJ`, examples "Example: entity
(person)" (node `17632:91587`) and "Example: entity (company)" (node `17763:93239`), component
`EntityTypeBadge` (node `17833:96973`), `ItemCardProperties` Type=Entity (node `17753:93203`).

The card, top to bottom:

1. **Title:** the entity caption, plain text, medium weight, no icon (today a bold "Name" row).
2. **Property rows:** the schema's featured properties, each as icon, label (fixed-width column,
   secondary color, truncated) and value (body color, truncated). Today rows have an icon and no
   visible label.
3. **"+ N properties":** how many other properties of the entity hold a value. Text only.
4. **Footer line:** data model icon + model name ("FollowTheMoney" for `ftm`), a middle dot, file
   icon + the first source document id (a link, truncated), "+N" when there are more.
5. **Badges row:** the project (`ProjectButton`, as today) and the new `EntityTypeBadge`.

The "Data schema" row is replaced by the badge, the "Data model", "Source document" and "Project"
rows by the footer and the badges row.

`EntityTypeBadge`: a bordered white chip (same look as the project button), an icon colored by
the schema's family and the schema label. Eight families with the Figma `entity-ftm-*` colors:
person `#7c3aed`, company `#1d63d6`, organization `#0f7c74`, public body `#a16207`, address
`#4d7c0f`, asset `#c2410c`, relationship `#334155`, other `#5b6577`. The family comes from the
schema's `ancestors` in the ontology (`/api/models/ftm`).
Every mapping lives in one file, `src/enums/entityModels.js` (asked by the user), keyed by data
standard (`entity.model`). Each standard has its label and its ordered families: the ancestor that
selects the family, plus the family's icon and color. The naming follows the Figma variables,
`entity-<standard>-<family>` (`entity-ftm-person`), so other standards can be added without
renaming. The colors are the variables of the "Color Styles" collection in the Datashare library,
group `color` (code syntax `entity-ftm-*`).

Fallbacks:
- a schema of a known standard that matches no family uses that standard's own `other` family
  (`entity-ftm-other`);
- a standard the client does not know uses a generic `entity-other`. It has the same color as
  `entity-ftm-other` for now, and is still to be added in Figma.

No `ItemActionsGroup`: there is no entity backend for star, share or download.

Calls made while writing the plan (not in the mockup or the user's words):
- The family is read from `ancestors` in this order: Person, Company, PublicBody, Organization,
  Address, relationship (any schema with an `edge`, i.e. linking two entities), Asset; anything
  else, and an unknown schema, is "other". Not the Interval ancestor: Passport, Sanction or Event
  are intervals without being links (found in the final review).
  Company also descends from Asset and Organization, hence the order.
- One icon per family, not per schema (Figma says "icon per schema", planned): person `user`,
  company `buildings`, organization `users-three`, public body `bank`, address `map-pin`, asset
  `coins`, relationship `arrows-left-right`, other `circle-dashed` (Phosphor).
- Property rows keep the generic `tag` icon: the ontology payload carries no property type, so
  the per-property icons of the mockup (globe, calendar) have nothing to derive from.
- The badge colors are the same in dark mode (the Figma variables have no dark value).
- `ENTITY_MODELS` holds `ftm` only. Any other model shows its raw name and the `entity-other`
  badge.

### PR 5: `feat(entity): show the entities a card links to`

Added 2026-12-03, on top of PR 4 (#583). Why: on real data the featured properties are often
empty, and a Person's address only shows up as a "+ N properties" count. The mockup has a
relationship row too ("Employers").

Scope, decided by the user: **direct links only**, the properties whose value is the id of another
entity (`ftm_addressEntity` on a Person holds the `entityId` of an Address). Reverse links
("Employers", which lives on Employment entities pointing at the person) come in the next PR, and
show only when such a link exists. Also decided by the user: the card never fills rows with other
non-featured properties.

Approaches considered:
1. **One batched lookup per page (chosen).** After each search, the entity store gathers the linked
   ids of every hit on the page and resolves them in one request (`terms` on `entityId`, over the
   entities indices of the hits' projects). Cards read the captions from the store.
2. One lookup per card: 25 to 100 requests a page. Rejected.
3. The backend writes the linked caption at indexing time (`EntitiesIndexRebuilder`, Java):
   no request, but another repository and a full reindex. Out of scope.

The rows (proposed by the builder, approved by the user):
- **Which:** every property of the schema whose `range` is a schema name (an entity reference),
  not a stub, holding a value, after the featured rows, in the ontology's order. They no longer
  count in "+ N properties".
- **Label:** the ontology property label ("Address").
- **Value:** the linked entities' captions, comma separated, truncated.
- **Icon:** the family icon of the linked entity's schema (`map-pin` for an Address).
- **Click:** each caption links to the linked entity (`entity.view`), above the card's stretched
  link, like the source document.
- **Not found** (another project, not indexed, or the lookup failed): no row, and the property
  stays counted in "+ N properties". A row appears once the lookup answers; the card does not
  wait for it.

- **Featured links** (call made while writing the plan): a featured property that is a link
  (Ownership `owner`) leaves the featured rows and becomes a link row, rather than showing a raw id.

Non-goals: reverse links, links across projects, lookups beyond one hop.

### PR 6: `feat(entity): show the entities linking to a card`

Added 2026-12-03, on top of PR 5 (#584). Why: a relationship such as an employment is stored on an
edge entity (Employment, `employee` -> `employer`) that points at the person, not on the person.
The mockup shows one ("Employers" on a Person). Decided by the user: a reverse row shows only when
such a link exists.

How (proposed by the builder, the user asked for the plan on this basis):
- **Finding the edges:** after the hits, one request for the edge entities of the hits' projects
  whose source or target property (the ontology's `edge: {source, target}` of every edge schema)
  holds the id of a hit. Then the existing linked-entities lookup resolves, in the same single
  request, the direct links and the entities at the far end of every edge. A page costs three
  requests: list, edges, entities. If the edge request fails, the direct links still resolve.
- **Row label:** the ontology label of the edge property at the far end. Jane Doe, the
  `employee` of an Employment, reads "Employer: Acme Holdings"; Acme Holdings reads "Employee:
  Jane Doe, John Roe, Ana Silva". The ontology payload carries no reverse property names
  (`employers` on Person cannot be matched to `employee` on Employment, and both sides of Family
  are Person), so the far end's label is the only one that is always derivable.
- **Rows:** one per (edge schema, far property), after the direct link rows, sorted by label.
  Value, icon, click and truncation as the direct link rows: the far entities' captions, linking
  to them; unresolved far ends are dropped, and a row with none is not shown.
- Reverse rows are not entity properties, so they do not change "+ N properties".
- An edge whose two ends are the same entity gives no row.

Test data: `.superpowers/fixtures/edges/` (git-ignored) holds a CSV and an FtM mapping producing 4
Person, 5 Company, 5 Employment and 3 Ownership, loaded in `local-datashare`.

Non-goals: rows for the edge entity itself (role, dates), edges across projects, more than one hop.

## Testing

- PR 1: an `ItemEntriesList` spec (slot per state, `replace` wins, `scrollIntoView` targets the
  list container). `DocumentEntriesList` has no spec today (only `DocumentEntriesHeader.spec.js`
  exists), so its parity spec (root class, hooks, placeholder, empty text, entry attributes, scroll
  selector) is written and passing against the current component before the refactor starts.
- PR 2: route resolves `entity.view`; clicking a card navigates and keeps the list query; paging
  from an open entity returns to `entity.list`; the card for the route is active; placeholder shows
  caption and project, and the id for an unknown hit; back button only in `END` display; error
  message still rendered.
- PR 3: typing and submitting sets `q` and `page=1`; the three inactive controls are disabled.
- Storybook: `ItemEntriesList` stories (list, loading, empty), `EntityEntriesList`,
  `EntityToolbar`.

## Left to the builder

- Exact i18n wording ("to 25 of 1,234 entities", "Type entities", the placeholder line).
- Whether the card link is a wrapping `router-link` or a stretched link inside `EntityCard`.
- Whether `ItemEntriesList` lives in `src/components/Item/` or `src/components/Card/` (next to
  `ItemCard`); pick one and keep `ItemCard` where it is.
