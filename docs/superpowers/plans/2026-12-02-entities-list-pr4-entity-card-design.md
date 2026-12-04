# Entity card design (PR 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `EntityCard` matches the Figma entity ItemCard. From top to bottom:
- the caption as a title;
- labelled property rows;
- a "+ N properties" line;
- a footer with the data model and the source document;
- a row holding the project and a new colored `EntityTypeBadge`.

The card has no actions.

**Architecture:**
- `EntityTypeBadge` is a new presentational component. It reads the schema's label and family from the ontology store, through two helpers added to `useEntityProperties.js`.
- Every mapping lives in one file, `src/enums/entityModels.js`, keyed by data standard (`entity.model`, today only `ftm`). Each standard has its label ("FollowTheMoney") and its ordered families: how a schema resolves to the family, plus the family's icon and color. A standard the client does not know falls back to one generic family, `other`. Neither the components nor their SCSS hold a color, an icon or a standard label.
- Naming follows the Figma variables, `entity-<standard>-<family>` (`entity-ftm-person`). Each family carries that name as its `token`, and the generic fallback is `entity-other`.
- `CardPropertiesEntry` (shared with documents) gains an opt-in `label` prop that shows a visible label column. Document cards keep the default.
- `featuredProperties` returns only the model property rows. The title, footer and badges row become fixed parts of `EntityCard` instead of row keys. The three special entry components (`Name`, `Project`, `SourceDocument`) are deleted. The source document logic moves into a footer component, `EntityCardSource`.

**Tech Stack:** Vue 3 `<script setup>`, Pinia, vue-i18n, unplugin-icons (Phosphor, `~icons/ph/*`), Vitest + @vue/test-utils, Storybook 10.

**Spec:** `docs/superpowers/specs/2026-11-30-entities-list-design.md`, section "PR 4". It lists the Figma nodes, the colors and the calls already made.

**Skills to apply while executing:**
- `icij-style`: JSDoc on props, small named functions, predicate names, guard clauses, BEM. The repo's ESLint wins on formatting.
- `vue-performance`: no `v-memo`, `shallowRef` or `markRaw` without a measurement. A card does a few store lookups per render, which is not a hot path.

## Global Constraints

- **Branch:** `feat/entity-card-design`, created from `feat/entity-toolbar` (#581) in the worktree `/home/dev/Repositories/ICIJ/datashare-client-worktrees/entities-list`. Nothing is pushed without the user's explicit agreement.
- **Commits:** `type(scope): summary ICIJ/datashare#2508`, small and in dependency order. Run `npx eslint --fix <files>` before each commit.
- **Tests:** run only the targeted specs, never the full suite.
- **Example data:** projects `banana-papers` and `flowera`, people like `Jane Doe`. Never `icij`.
- **Characters:** no em dashes, no non-ASCII characters in code or copy. The middle dot of the footer is written `&middot;` in the template.
- **No `ItemActionsGroup`** and no `actions` slot on the card.
- **Document cards must not change.** `CardPropertiesEntry` without `label` renders exactly as today.
- **Family colors**, used verbatim, all in `src/enums/entityModels.js`. They come from the Figma variables in the "Color Styles" collection of the Datashare library, group `color` (code syntax `entity-ftm-*`):
  - `entity-ftm-person` `#7c3aed`, `entity-ftm-company` `#1d63d6`, `entity-ftm-organization` `#0f7c74`, `entity-ftm-public-body` `#a16207`;
  - `entity-ftm-address` `#4d7c0f`, `entity-ftm-asset` `#c2410c`, `entity-ftm-relationship` `#334155`, `entity-ftm-other` `#5b6577`;
  - `entity-other` (unknown standard) `#5b6577`, the same as `entity-ftm-other` until Figma defines it. It does not exist in Figma yet.

## Review Focus

1. **No ontology** (older backend, failed fetch), a schema the model does not know, or a standard the client does not know:
   - the badge shows the raw `entityType`, with `entity-ftm-other` (known standard) or `entity-other` (unknown standard);
   - the card still renders its title and footer.

   Task 1 and Task 4 pin this.
2. **An entity with no featured values, or no properties at all:** no empty rows, and no "+ 0 properties" line. Task 3 pins this.
3. **Many source documents:** the footer stays on one line, shows one id and "+N", and does not overflow the narrow column (about 700 px window). Task 4 pins the count, and the app check covers the width.
4. **A relationship schema with no caption** (Ownership has `caption: []`): the title falls back to the entity id, and the badge is "relationship". Task 1 and Task 5 pin this.
5. **Clicks:** the source document link stays above the stretched link. The badge and the disabled project button sit under it, so a click on them opens the entity. Task 4 pins the link, and Task 5 pins that the badge is not marked `above-stretched-link`.

---

### Task 0: Branch and commit the design

**Files:** the spec section "PR 4" (already written) and this plan.

- [ ] **Step 1:** In the worktree, run `git checkout -b feat/entity-card-design feat/entity-toolbar`.
- [ ] **Step 2: Commit**

```bash
git add docs/superpowers/specs/2026-11-30-entities-list-design.md docs/superpowers/plans/2026-12-02-entities-list-pr4-entity-card-design.md
git commit -m "docs(entity): plan the entity card redesign ICIJ/datashare#2508"
```

### Task 1: EntityTypeBadge

**Files:**
- Create: `src/enums/entityModels.js`
- Modify: `src/composables/useEntityProperties.js` (two exported helpers)
- Create: `src/components/Entity/EntityTypeBadge/EntityTypeBadge.vue`
- Create: `src/stories/components/Entity/EntityTypeBadge/EntityTypeBadge.stories.js`
- Test: `tests/unit/specs/composables/useEntityProperties.spec.js`, `tests/unit/specs/components/Entity/EntityTypeBadge/EntityTypeBadge.spec.js`

**Interfaces:**
- Produces, in `src/enums/entityModels.js` (every object frozen, icons imported from `~icons/ph/*` as `roles.js` does):
  - `ENTITY_MODELS`: `{ ftm: { label: 'FollowTheMoney', families: [...] } }`.

    `families` is an ordered array of `{ name, ancestor, token, icon, color }`:

    | name | ancestor | token | icon | color |
    | --- | --- | --- | --- | --- |
    | `person` | `Person` | `entity-ftm-person` | `IPhUser` | `#7c3aed` |
    | `company` | `Company` | `entity-ftm-company` | `IPhBuildings` | `#1d63d6` |
    | `public-body` | `PublicBody` | `entity-ftm-public-body` | `IPhBank` | `#a16207` |
    | `organization` | `Organization` | `entity-ftm-organization` | `IPhUsersThree` | `#0f7c74` |
    | `address` | `Address` | `entity-ftm-address` | `IPhMapPin` | `#4d7c0f` |
    | `relationship` | `edge` (not an ancestor) | `entity-ftm-relationship` | `IPhArrowsLeftRight` | `#334155` |
    | `asset` | `Asset` | `entity-ftm-asset` | `IPhCoins` | `#c2410c` |
    | `other` | `null` | `entity-ftm-other` | `IPhCircleDashed` | `#5b6577` |

    The last entry, with no ancestor, is the standard's own fallback.
  - `ENTITY_OTHER_FAMILY`: `{ name: 'other', ancestor: null, token: 'entity-other', icon: IPhCircleDashed, color: '#5b6577' }`, for a standard missing from `ENTITY_MODELS`.
- Produces, in `useEntityProperties.js`:
  - `entityTypeFamily(model: string, entityType: string) -> family object`:
    - an unknown standard gives `ENTITY_OTHER_FAMILY`;
    - otherwise, the first family whose `ancestor` is in the schema's `ancestors`;
    - otherwise, the standard's family with `ancestor: null`. That covers a schema with no matching ancestor, an unknown schema, and a missing ontology.
  - `entityTypeLabel(entityType: string) -> string`: the ontology label, else the raw `entityType`, else `''`.
- Produces, the component: `<entity-type-badge :model="String" :entity-type="String" />`, with root class `entity-type-badge entity-type-badge--<token>` (for example `entity-type-badge--entity-ftm-person`).

- [ ] **Step 1: Write the failing composable tests**

Reuse the spec's existing ontology fixture helper and add these schemata:
- `Company`, with ancestors `['Asset','Company','LegalEntity','Organization','Thing','Value']`;
- `PublicBody`, with ancestors `['LegalEntity','Organization','PublicBody','Thing']` and label `'Public body'`;
- `Ownership`, with ancestors `['Interest','Interval','Ownership']`;
- `Vehicle`, with ancestors `['Asset','Thing','Value','Vehicle']`;
- `Address`, with ancestors `['Address','Thing']`;
- `Note`, with ancestors `['Note']`.

```js
describe('entityTypeFamily', () => {
  it.each([
    ['Person', 'entity-ftm-person'], ['Company', 'entity-ftm-company'], ['PublicBody', 'entity-ftm-public-body'],
    ['Address', 'entity-ftm-address'], ['Ownership', 'entity-ftm-relationship'], ['Vehicle', 'entity-ftm-asset'],
    ['Note', 'entity-ftm-other']
  ])('puts the ftm schema %s in %s', (type, token) => {
    expect(entityTypeFamily('ftm', type).token).toBe(token)
  })

  it('puts an unknown ftm schema in the ftm other family', () => {
    expect(entityTypeFamily('ftm', 'Spaceship').token).toBe('entity-ftm-other')
  })

  it('puts every ftm schema in the ftm other family without the ontology', () => {
    useStructuredEntityModelStore().model = null
    expect(entityTypeFamily('ftm', 'Person').token).toBe('entity-ftm-other')
  })

  it('puts an unknown standard in the generic other family', () => {
    expect(entityTypeFamily('acme', 'Person')).toBe(ENTITY_OTHER_FAMILY)
    expect(entityTypeFamily(undefined, 'Person')).toBe(ENTITY_OTHER_FAMILY)
  })
})

describe('ENTITY_MODELS', () => {
  it('ends every standard with exactly one fallback family', () => {
    for (const { families } of Object.values(ENTITY_MODELS)) {
      expect(families.filter(family => family.ancestor === null)).toHaveLength(1)
      expect(families.at(-1).ancestor).toBeNull()
    }
  })

  it('names every token entity-<standard>-<family>', () => {
    for (const [standard, { families }] of Object.entries(ENTITY_MODELS)) {
      families.forEach(family => expect(family.token).toBe(`entity-${standard}-${family.name}`))
    }
  })
})

describe('entityTypeLabel', () => {
  it('reads the label from the ontology', () => expect(entityTypeLabel('PublicBody')).toBe('Public body'))
  it('falls back to the raw schema name', () => expect(entityTypeLabel('Spaceship')).toBe('Spaceship'))
  it('returns an empty string without a schema', () => expect(entityTypeLabel(undefined)).toBe(''))
})
```

- [ ] **Step 2:** Run `npx vitest run tests/unit/specs/composables/useEntityProperties.spec.js`. Expected: FAIL, because `entityModels.js` does not exist.

- [ ] **Step 3:** Write `src/enums/entityModels.js` with the table above. Add three comments:
  - above `ENTITY_MODELS`: one entry per data standard, keyed by `entity.model`. Adding a standard means adding an entry, and nothing else changes.
  - above the `ftm` families: the order matters, because Company also descends from Asset and Organization.
  - above the colors: the Figma source, "Color Styles" variables, group `color`, light mode only. `entity-other` is not in Figma yet.

  Then implement both helpers in `useEntityProperties.js`. The ontology store only holds FtM today, so `entityTypeFamily` reads `ancestors` from it only for `ftm`. Add a `ponytail:` comment saying a second standard needs its own ontology fetch.

- [ ] **Step 4:** Run the same command. Expected: PASS.

- [ ] **Step 5: Write the failing badge spec**

```js
it('shows the schema label', ...)            // text() === 'Public body' for model 'ftm', entityType 'PublicBody'
it('adds the family token modifier', ...)    // classes() contains 'entity-type-badge--entity-ftm-company' for 'Company'
it('renders the icon of its family', ...)    // findComponent(AppIcon).props('name') === the ftm company family icon
it('colors the icon with its family color', ...) // root style '--entity-type-badge-color' === '#1d63d6'
it('falls back to the ftm other family and the raw name without the ontology', ...)
it('falls back to the generic other family for an unknown standard', ...) // class 'entity-type-badge--entity-other'
```

- [ ] **Step 6:** Run `npx vitest run tests/unit/specs/components/Entity/EntityTypeBadge`. Expected: FAIL, because the component is missing.

- [ ] **Step 7: Implement `EntityTypeBadge.vue`**

- Props: `model` (String, default `''`) and `entityType` (String, required).
- One computed, `family = entityTypeFamily(props.model, props.entityType)`.
- Markup: `<span class="entity-type-badge" :class="`entity-type-badge--${family.token}`" :style="{ '--entity-type-badge-color': family.color }">`, then `AppIcon` (`:name="family.icon"`, the way `CardPropertiesEntry` does) and the label.
- Scoped SCSS, taken from the Figma badge:
  - a white body background, `1px solid var(--bs-border-color-translucent)`, and `var(--bs-border-radius)`;
  - padding `10px`, an `$spacer-xs` gap, `$font-size-sm`, inline-flex, and items centered;
  - the label in `var(--bs-body-color)` with `text-truncate`;
  - the icon in `color: var(--entity-type-badge-color)`.

  No color and no icon in the component itself.

- [ ] **Step 8:** Run the badge spec. Expected: PASS.

- [ ] **Step 9: Story.** Add `Components/Entity/EntityTypeBadge/EntityTypeBadge`, with three stories:
  - `Default`;
  - `AllFamilies`, which renders one schema per ftm family side by side;
  - `UnknownStandard`.

  Seed the ontology store in a decorator, the way `EntityCard.stories.js` does.

- [ ] **Step 10: Commit**

```bash
git add src/enums/entityModels.js src/composables/useEntityProperties.js src/components/Entity/EntityTypeBadge src/stories/components/Entity/EntityTypeBadge tests/unit/specs/composables/useEntityProperties.spec.js tests/unit/specs/components/Entity/EntityTypeBadge
git commit -m "feat(entity): add the entity type badge ICIJ/datashare#2508"
```

### Task 2: Label column on card property rows

**Files:**
- Modify: `src/components/Card/CardPropertiesEntry.vue`
- Test: `tests/unit/specs/components/Card/CardPropertiesEntry.spec.js` (create)

**Interfaces:**
- Produces: `CardPropertiesEntry` prop `label: Boolean` (default false). When true:
  - the title is shown in a `.card-properties-entry__label` column, 112 px wide, secondary color, `text-truncate`;
  - the value gets `text-body`;
  - the visually hidden "title:" span is dropped, since the label is now visible;
  - the icon tooltip is dropped too, since it would repeat the label.

- [ ] **Step 1: Write the failing spec**

```js
it('keeps the label visually hidden by default', ...)  // .visually-hidden text 'Nationality:', no .card-properties-entry__label
it('shows a label column with label', ...)            // .card-properties-entry__label text 'Nationality'
it('drops the hidden label and the tooltip title with label', ...)
it('renders the value in the body color with label', ...)  // .card-properties-entry__value has class text-body
```

- [ ] **Step 2:** Run `npx vitest run tests/unit/specs/components/Card/CardPropertiesEntry.spec.js`. Expected: the 3 label tests FAIL, and the default test passes, because it pins today's markup.

- [ ] **Step 3:** Implement the prop. Put the label width in a CSS variable, `--card-properties-entry-label-width: 112px`, so a caller can override it without a new prop.

- [ ] **Step 4:** Run the same spec plus `npx vitest run tests/unit/specs/components/Document`. Expected: PASS, so document cards are unchanged.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(card): show a label column on card property rows ICIJ/datashare#2508"
```

### Task 3: Featured rows only, labelled, with the rest counted

**Files:**
- Modify: `src/composables/useEntityProperties.js` (`featuredProperties`, new `hiddenPropertyCount`)
- Modify: `src/components/Entity/EntityCard/EntityCardPropertiesEntry.vue` (pass `label`)
- Modify: `src/components/Entity/EntityCard/EntityCardProperties.vue` (drop the entry map, add the count line)
- Modify: `src/lang/en.json`
- Test: `tests/unit/specs/composables/useEntityProperties.spec.js`, `tests/unit/specs/components/Entity/EntityCard/EntityCardProperties.spec.js`

**Interfaces:**
- Consumes: `CardPropertiesEntry` `label` (Task 2).
- Produces:
  - `featuredProperties(entity) -> string[]`: only the namespaced featured keys. No `name`, `entityType`, `sourceDocument`, `model` or `project`. `DATASHARE_ROWS` is deleted.
  - `hiddenPropertyCount(entity, shownKeys: string[]) -> number`: how many keys of `entity.properties` hold at least one value, are not in `shownKeys`, and are not the property the caption used.
  - `EntityCardProperties` props: `entity`, `properties`, `index`. `project` is dropped, since no row needs it any more.
  - The i18n key `entityCard.moreProperties`: `"+ {n} properties | + {n} property | + {n} properties"`.

- [ ] **Step 1: Rewrite the `featuredProperties` tests**

The Datashare rows leave the list:
- `returns the schema featured properties, namespaced` now expects `['ftm_nationality', 'ftm_birthDate']` for a Person captioned by name;
- `returns only the datashare rows...` becomes `returns no rows for a type with no featured list`, which expects `[]`;
- the `entityType` assertions at the end are deleted.

Add the `hiddenPropertyCount` tests:

```js
it('counts the properties holding a value that the card does not show', ...)
// person({ ftm_name: ['Jane Doe'], ftm_nationality: ['lu'], ftm_email: ['a@example.org'], ftm_phone: ['1'] }),
// shown ['ftm_nationality'] -> 2 (email, phone; name is the caption)
it('ignores empty properties', ...)          // ftm_email: [] and ftm_phone: [''] are not counted
it('returns 0 for an entity without properties', ...)
```

- [ ] **Step 2:** Run the composable spec. Expected: FAIL.

- [ ] **Step 3:** Implement both helpers. Count with `entityPropertyValues` so a blank value is never counted, and so the count uses the same rule as the rows.

- [ ] **Step 4:** Run the composable spec. Expected: PASS.

- [ ] **Step 5: Rewrite `EntityCardProperties.spec.js`**

- Delete `routes a known key to its own entry component`.
- Delete the `project` half of `leaks neither project nor index`, and keep the `index` half.
- Add:

```js
it('labels every row', ...)                       // each .card-properties-entry has a .card-properties-entry__label
it('shows how many other properties hold a value', ...)   // '.entity-card-properties__more' text '+ 2 properties'
it('shows no count when nothing else holds a value', ...) // no .entity-card-properties__more
```

- [ ] **Step 6:** Run `npx vitest run tests/unit/specs/components/Entity/EntityCard/EntityCardProperties.spec.js`. Expected: FAIL.

- [ ] **Step 7: Implement**

- `EntityCardPropertiesEntry` passes `label` to `CardPropertiesEntry`.
- `EntityCardProperties`:
  - renders one `EntityCardPropertiesEntry` per key;
  - then a `<p class="entity-card-properties__more text-secondary-emphasis ps-1 mb-2">` when `hiddenPropertyCount > 0`, using `t('entityCard.moreProperties', { n }, n)`.
- `EntityCard` stops passing `project` to `EntityCardProperties`. Otherwise an undeclared object prop falls through onto the root as `project="[object Object]"`.
- Do not delete `EntityCardPropertiesEntryName`, `EntityCardPropertiesEntryProject` and `EntityCardPropertiesEntrySourceDocument` yet. They become unreferenced here and are removed in Tasks 4 and 5.

- [ ] **Step 8:** Run `npx vitest run tests/unit/specs/components/Entity/EntityCard tests/unit/specs/composables/useEntityProperties.spec.js`.

Expected: PASS, except for source-document tests in `EntityCardPropertiesEntry.spec.js` that mount through `EntityCardProperties`. Task 4 moves those.

If an `EntityCard.spec.js` test that asserts the old row list fails, update its expectation to the featured rows only. That is the behavior change of this task.

- [ ] **Step 9: Commit**

```bash
git commit -m "feat(entity): label the entity card rows and count the other properties ICIJ/datashare#2508"
```

### Task 4: Footer with data model and source document

**Files:**
- Create: `src/components/Entity/EntityCard/EntityCardSource.vue`
- Delete: `src/components/Entity/EntityCard/EntityCardPropertiesEntrySourceDocument.vue`
- Modify: `src/components/Entity/EntityCard/EntityCardProperties.vue` (render the footer last)
- Modify: `src/composables/useEntityProperties.js` (`entityModelLabel`, reading `ENTITY_MODELS` from Task 1)
- Test: `tests/unit/specs/components/Entity/EntityCard/EntityCardSource.spec.js` (create). Move the source document tests out of `EntityCardPropertiesEntry.spec.js` into it.

**Interfaces:**
- Produces:
  - `entityModelLabel(model: string) -> string`: `ENTITY_MODELS[model].label` (`'FollowTheMoney'` for `'ftm'`), else the raw model, else `''`. Do not hard-code the label anywhere else.
  - `<entity-card-source :entity :index />`, with root class `entity-card-source`.

- [ ] **Step 1: Move and adapt the tests**

The source document tests from `EntityCardPropertiesEntry.spec.js` (lines 72 to 170) go into `EntityCardSource.spec.js`, mounting `EntityCardSource`. Change the cap from three ids to one:
- `links at most three source documents and counts the rest` becomes `links the first source document and counts the rest`: 3 ids give 1 link and `+2`;
- `caps the plain-text ids too...` becomes 1 plain id and `+2`.

Keep the rest as they are:
- dedupe;
- skip blank ids;
- no routing;
- no link without an index;
- a dash without documents;
- the link carries `above-stretched-link`.

Add:

```js
it('shows the data model name', ...)        // entity.model 'ftm' -> text contains 'FollowTheMoney'
it('shows an unknown model as is', ...)     // 'acme' -> 'acme'
it('lists every id in the overflow title', ...) // '.entity-card-source__more' title === ids.join(', ')
```

- [ ] **Step 2:** Run `npx vitest run tests/unit/specs/components/Entity/EntityCard/EntityCardSource.spec.js`. Expected: FAIL, because the component is missing.

- [ ] **Step 3: Implement**

- One line, `d-flex align-items-center gap-1 small text-secondary-emphasis ps-1 pt-1`, holding:
  - `IPhBrain` (14 px) and the model label;
  - `&middot;`;
  - `IPhFile` (14 px) and the first id. The id is a `RouterLinkDocument` when there is an index, plain text otherwise. It has `text-truncate` and `min-width: 0`.
  - then `+N` with its `title`.
- Keep the existing comments on routing and dedupe from the deleted component. They still apply.
- Show the model part only when the entity has a model.
- `EntityCardProperties` renders `<entity-card-source>` after the count line.

- [ ] **Step 4:** Run `npx vitest run tests/unit/specs/components/Entity/EntityCard tests/unit/specs/composables/useEntityProperties.spec.js`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(entity): show the data model and source document in the card footer ICIJ/datashare#2508"
```

### Task 5: Card layout: title and badges row

**Files:**
- Modify: `src/components/Entity/EntityCard/EntityCard.vue`
- Delete: `EntityCardPropertiesEntryName.vue` and `EntityCardPropertiesEntryProject.vue`
- Modify: `src/composables/useEntityProperties.js`: remove `name`, `entityType`, `sourceDocument`, `model` and `project` from `items` only if nothing else reads them. Check first with `grep -rn "propertiesOptions\|items\." src`. If the settings panel reads them, leave `items` alone.
- Modify: `src/stories/components/Entity/EntityCard/EntityCard.stories.js`, `EntityCardProperties.stories.js`
- Test: `tests/unit/specs/components/Entity/EntityCard/EntityCard.spec.js`

**Interfaces:**
- Consumes: `EntityTypeBadge` (Task 1), `EntityCardProperties` without `project` (Task 3), and the footer (Task 4).
- Produces: the `EntityCard` markup:
  - `.entity-card__title`, the caption, `fw-medium` and `text-break`;
  - `EntityCardProperties`;
  - `.entity-card__badges`, a `d-flex flex-wrap gap-2 mt-2` row holding `ProjectButton` (`no-link`, `disabled`, as before) and `EntityTypeBadge`.

  The card's props do not change.

- [ ] **Step 1: Write the failing tests**

```js
it('shows the caption as the title', ...)               // '.entity-card__title' text 'Jane Doe'
it('falls back to the entity id for a schema without caption', ...) // Ownership, no properties -> 'NK-7f3a'
it('shows the project and the entity type badge', ...)  // .entity-card__badges holds ProjectButton and EntityTypeBadge with entityType 'Person'
it('keeps the badges under the stretched link', ...)    // .entity-card__badges and .entity-type-badge have no above-stretched-link class
it('renders no actions', ...)                           // no .item-card__actions
```

Change the index tests (`derives the index...`) to read `findComponent(EntityCardSource).props('index')`, since `EntityCardProperties` no longer takes `project`.

- [ ] **Step 2:** Run `npx vitest run tests/unit/specs/components/Entity/EntityCard/EntityCard.spec.js`. Expected: the new tests FAIL.

- [ ] **Step 3:** Implement the layout and delete the two entry components. Then run `grep -rn "EntityCardPropertiesEntry\(Name\|Project\|SourceDocument\)" src tests`. Expected: no match.

Pass `:model="entity.model"` to `EntityTypeBadge`.

- [ ] **Step 4:** Run `npx vitest run tests/unit/specs/components/Entity tests/unit/specs/components/Card tests/unit/specs/composables/useEntityProperties.spec.js tests/unit/specs/views/Entity`. Expected: PASS.

- [ ] **Step 5: Stories.**
  - `EntityCard.stories.js`: a Person story (Jane Doe, nationality and birth date, 2 more properties, 1 document), a Company story, a story with many documents, and a story without the ontology (the store's model set to null).
  - `EntityCardProperties.stories.js`: drop `name`, `entityType` and `project` from its property lists.
  - Smoke test: run `npx storybook dev -p 6108 --ci --no-open`, then `STORYBOOK_URL=http://localhost:6108 STORYBOOK_IDS=<the EntityCard, EntityCardProperties and EntityTypeBadge story ids> node .storybook/smoke.mjs`. Expected: every story renders with no console error. Stop the server afterwards.

- [ ] **Step 6: App check.** Run against the local backend, at `npx vite --port 9019 --strictPort`, on `#/entities`:
  - the cards show the title, labelled rows, the count, the footer, and the project with a colored badge;
  - a Person and a Company show different badge colors;
  - a click on a badge opens the entity;
  - a click on the source document opens the document;
  - at a 700 px window, no card overflows (measure `scrollWidth > clientWidth` on `.entity-card` with Playwright, as for #573).

- [ ] **Step 7: Commit**

```bash
git commit -m "feat(entity): lay out the entity card like the design ICIJ/datashare#2508"
```

## Left to the executor

- The exact placement of `ps-1`, `mb-2` and the like, as long as it matches the Figma spacing: 8 px between rows, 4 px row padding, and 4 px above the footer.
- Whether `EntityCardPlaceholder` gets a footer line. Leave it unless it looks visibly wrong next to a real card.
