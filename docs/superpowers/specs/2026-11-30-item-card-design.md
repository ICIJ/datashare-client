# ItemCard: a generic card shell for DocumentCard and EntityCard

Branch `feat/item-card`, stacked between #554 (`feat/entity-card`) and #555 (`feat/entities-route`).
Part of ICIJ/datashare#2506.

## Intent

`EntityCard` (#554) copied the layout and state styles of `DocumentCard` almost line for line
(flex row, padding, hover background, `--active` / `--selected` inset borders). Figma models both
as one component, `ItemCard` (file Datashare, frame RESULTS COLUMN, node 2187:80374). Extract that
shell once so both cards share it, and give it Storybook stories that serve two readers:

- the designer, comparing the coded states against the Figma variant matrix;
- a developer, learning how to assemble a new card from the slots.

## Goals

- `ItemCard` holds the shared layout and the states that exist in code today: `active`,
  `selectMode`, `selected`, hover.
- `DocumentCard` and `EntityCard` are rebuilt on it with no visible change.
- One stories file, `Components/Card/ItemCard`, with three kinds of stories (approach A below).

## Non-goals

- The Figma variants with no code behind them: `Size=Small`, `Recommended`, `Hidden`,
  `Preview=False`. The `Variants` story description lists them as not implemented yet.
- Moving the selection checkbox into `ItemCard`. `DocumentCardCheckbox` is labelled "select
  document" and is also used by `DocumentActionsGroup`; it stays in `DocumentCard`.
- `DocumentCardGrid`, the placeholders, `LinkedDocumentCard`.

## Anti-goals

- Any change to how a document card looks or behaves in the search results.
- Breaking `DocumentEntriesList.vue:51`, which scrolls to `.document-card[data-entry-id=...]`:
  `DocumentCard` keeps `document-card` on its root element.

## Approaches considered

- **A. One stories file with three story kinds** (picked): `Default` playground (state controls,
  slots editable via `storybook-addon-vue-slots`), `Variants` grid of the four coded states (hover
  forced with `storybook-addon-pseudo-states`, as `src/stories/layout/Buttons.stories.js` does),
  and `Anatomy` stories, one per filled slot. One sidebar entry, one Docs page for both readers.
- B. Two files (`ItemCard` and `ItemCard/Variants`): cleaner split by reader, but two sidebar
  entries for one component, a split no other story in the project makes.
- C. Matrix in the `DocumentCard` and `EntityCard` stories, `ItemCard` showing slots only: real
  content, but the matrix is duplicated and the Figma variants describe `ItemCard`, not its uses.

Scope: only the coded states (option 1). Implementing the full Figma matrix was rejected because it
turns a pure refactor into a feature PR, and `recommended` / `hidden` have no caller to define them.

## Design

`src/components/Card/ItemCard.vue`, next to `CardPropertiesEntry.vue`:

- Props `active`, `selectMode`, `selected` (Boolean). Hover tracked internally with
  `mouseenter` / `mouseleave`.
- Root `div.item-card` with modifiers `--active`, `--select-mode`, `--selected` (only when
  `selectMode`), `--hover`. Styles moved from `DocumentCard` / `EntityCard`.
- Three slots, each receiving `{ hover }`:
  - `start`: left column, `above-stretched-link`, rendered only when provided (checkbox and
    thumbnail for documents);
  - default: the properties column, `flex: 1`;
  - `actions`: right column, `above-stretched-link`, rendered only when provided.
  - plus `before` / `after`, no wrapper, first / last children of the root, so the
    `document-card:before/after` hooks keep their place in the flex row.
- `DocumentCard` renders `<item-card class="document-card">`, keeps its hooks, title link and
  title styles, and passes `hover` from the slot to `DocumentThumbnail :active`.
- `EntityCard` renders `<item-card class="entity-card">` and loses its duplicated styles.

Stories, `src/stories/components/Card/ItemCard.stories.js`:

- `Default`: state controls, placeholder content in each slot.
- `Variants`: the four coded states side by side; description lists the missing Figma variants
  and links the Figma node.
- `Anatomy`: `Empty` (default slot only), `WithStart`, `WithActions`, `AsDocumentCard`,
  `AsEntityCard`.

Tests: a new `ItemCard.spec.js` (modifier classes, `selected` ignored outside select mode, slots
rendered only when provided, hover slot prop). A new `DocumentCard.spec.js` pins layout parity.
The `EntityCard` selected-state test switches to the `item-card--selected` modifier; nothing outside
the cards reads `document-card--*` / `entity-card--*`, so those modifiers are dropped.

Commits: tiny and dependency-ordered, `type(card): summary ICIJ/datashare#2506`.

## Left to the builder

- Whether anything outside the card reads the `document-card--*` / `entity-card--*` modifiers;
  keep them only if something does.
- Exact placeholder content in the stories.
