# Entity card links (PR 5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** an entity card shows one row per direct link to another entity (a Person's `ftm_addressEntity` reads "Address: Madison", linking to the Address), resolved with one batched lookup per page.

**Architecture:**
- The ontology says which properties are links: `range` names a schema. Two helpers in `useEntityProperties.js` list a card's link properties and the ids they hold.
- The entity store resolves every linked id of the page in one request after each search, keeps the linked hits, and answers `linkedHit(project, entityId)`. The list does not wait for it.
- `EntityCardProperties` renders a link row (new `EntityCardLinkEntry`) for each link property with at least one resolved entity, after the featured rows, and leaves the others in "+ N properties".
- The open-entity placeholder also finds linked hits, so following a link shows the linked entity's caption, not its id.

**Tech Stack:** Vue 3 `<script setup>`, Pinia, vue-router, elasticsearch client, Vitest + @vue/test-utils, Storybook 10.

**Spec:** `docs/superpowers/specs/2026-11-30-entities-list-design.md`, section "PR 5".

**Skills to apply while executing:** `icij-style` (JSDoc on props and exports, small named functions, guard clauses, BEM; ESLint wins on formatting). `vue-performance`: no `v-memo`, `shallowRef` or `markRaw` without a measurement; the lookup is one request per page and a row does a `find` over at most a few hundred linked hits.

## Global Constraints

- **Branch:** `feat/entity-card-links`, on `feat/entity-card-design` (#583), worktree `/home/dev/Repositories/ICIJ/datashare-client-worktrees/entities-list`. Nothing is pushed without the user's explicit agreement.
- **Commits:** `type(scope): summary ICIJ/datashare#2508`, small, in dependency order. `npx eslint --fix <files>` before each commit.
- **Tests:** only the targeted specs, never the full suite.
- **Example data:** projects `banana-papers` and `flowera`, people like `Jane Doe`, places like `Springfield`. Never `icij`.
- **Characters:** no em dashes, no non-ASCII characters in code or copy.
- **Direct links only.** No reverse links (Employment pointing at a Person), no lookup across projects, no second hop.
- **Never fill rows** with non-featured, non-link properties.
- **Document cards must not change.**

## Review Focus

1. A second search starts before the first one's lookup answers (fast paging): the old page's linked hits must never land on the new page. Task 3 pins it.
2. The same `entityId` exists in two projects: a card links only to the entity of its own project. Task 3 pins it.
3. The lookup fails: the list stays shown, no error state, no link rows, the links stay counted in "+ N". Task 3 and Task 4 pin it.
4. The ontology is missing (older backend, failed fetch): no link property, no lookup request. Tasks 2 and 3 pin it.
5. A link property holding several ids, some unresolved: the row shows the resolved ones only; none resolved means no row and the property counted in "+ N". Task 4 pins it.

---

### Task 1: Fetch entities by id

**Files:**
- Modify: `src/api/elasticsearch.js` (next to `searchEntities`)
- Test: `tests/unit/specs/api/elasticsearch.entities.spec.js`

**Interfaces:**
- Produces: `elasticsearch.getEntitiesByIds({ indices: string[], entityIds: string[] }) -> Promise<EsResponse>`. `indices` are project names, suffixed with `entitiesIndex`. Body `{ query: { terms: { entityId } } }`, `size: entityIds.length`, `ignore_unavailable` (spread `IGNORE_MISSING_INDEX`), through `_search`.

- [ ] **Step 1: Write the failing tests** in a new `describe('getEntitiesByIds')`, same `search` spy as `searchEntities`:

```js
it('looks the ids up in the entities index of every project', ...) // index 'banana-papers.entities,flowera.entities'
it('matches the entityId field, not the elasticsearch _id', ...)   // body.query.terms.entityId toEqual ['NK-1', 'NK-2']
it('asks for as many hits as ids', ...)                             // size 2
it('tolerates a project whose entities index does not exist', ...) // ignore_unavailable true
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/specs/api/elasticsearch.entities.spec.js`. Expected: the 4 new tests FAIL (`getEntitiesByIds is not a function`).
- [ ] **Step 3: Implement** `getEntitiesByIds`. JSDoc says why `terms` on `entityId`: a link property holds the bare `entityId`, and `_id` adds a model prefix the client should not rebuild.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(entity): fetch entities by id ICIJ/datashare#2508`.

### Task 2: Know which properties are links

**Files:**
- Modify: `src/composables/useEntityProperties.js`
- Test: `tests/unit/specs/composables/useEntityProperties.spec.js`

**Interfaces:**
- Produces:
  - `linkProperties(entity) -> string[]`: namespaced keys (`ftm_addressEntity`) of the schema's properties, in the ontology's order, whose `range` is a type the ontology knows, that are not `stub`, and that hold a value. `[]` without the ontology.
  - `linkedEntityIds(entity) -> string[]`: every value of `linkProperties(entity)`, deduped.
  - `featuredProperties(entity)` no longer returns link properties.
- Ruling carried into the plan: some featured properties are links (Ownership `owner`, `asset`). Today they render the raw id. They now leave the featured rows and become link rows, so a link is never shown twice nor as an id.

- [ ] **Step 1: Write the failing tests.** Extend the test ontology with a `Person.properties.addressEntity { label: 'Address', range: 'Address', stub: false }`, an `employers { range: 'Employment', stub: true }`, an `Address` type and an `Ownership` type with `featured: ['owner', 'percentage']`, `owner { range: 'LegalEntity' }`, `LegalEntity` type.

```js
it('lists the properties that hold the id of another entity', ...)  // Person with ftm_addressEntity ['addr-1'] -> ['ftm_addressEntity']
it('leaves out a stub link', ...)                                    // ftm_employers filled -> not listed
it('leaves out a link property holding no value', ...)               // ftm_addressEntity [] -> []
it('lists no link without the ontology', ...)                        // store.model = null -> []
it('gathers every linked id once', ...)                              // two link props sharing 'addr-1' -> ['addr-1', ...] deduped
it('never lists a link among the featured rows', ...)                // Ownership with owner + percentage -> featured ['ftm_percentage']
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/specs/composables/useEntityProperties.spec.js`. Expected: new tests FAIL, existing ones PASS.
- [ ] **Step 3: Implement** both helpers and the `featuredProperties` filter. A link is detected by `useStructuredEntityModelStore().type(range)` being defined, since the payload has no property type.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(entity): tell link properties apart from the ontology ICIJ/datashare#2508`.

### Task 3: Resolve the links of a page in the entity store

**Files:**
- Modify: `src/store/modules/entity.js`
- Test: `tests/unit/specs/store/modules/entity.spec.js`

**Interfaces:**
- Consumes: `getEntitiesByIds` (Task 1), `linkedEntityIds` (Task 2), `useStructuredEntityModelStore().fetchOnce()`.
- Produces:
  - state `linkedHits: Hit[]`, cleared by `reset()` and at the start of each search;
  - `linkedHit(project, entityId) -> Hit | undefined`: matches `_index === entitiesIndex(project)` and `_source.entityId`;
  - `hitById(project, id) -> Hit | undefined`: a hit of the page or a linked hit with that `_id` in that project's entities index;
  - `search()` sets `isReady` true as soon as the hits arrive, then resolves the links and resolves itself once they are in.
- Lookup rules: await `fetchOnce()` first (the ids need the ontology); gather the ids of every hit; no ids means no request; projects are the hits' projects (`_index` minus the `.entities` suffix), deduped; a stale request drops its links like it drops its hits; a failed lookup leaves `linkedHits` empty and `error` untouched, with a comment naming that fallback (the cards keep counting the links).

- [ ] **Step 1: Write the failing tests.** Spy `getEntitiesByIds` and seed the ontology store with Person/Address as in Task 2.

```js
it('resolves every linked id of the page in one request', ...)      // 2 Person hits, 2 address ids -> 1 call, entityIds both, indices ['banana-papers']
it('becomes ready before the links are resolved', ...)              // lookup pending -> isReady true, hits set
it('finds a linked entity in the project of the card', ...)         // linkedHit('banana-papers', 'addr-1')._source.entityId 'addr-1'
it('ignores an entity with the same id in another project', ...)    // linked hit in flowera.entities -> linkedHit('banana-papers', 'addr-1') undefined
it('performs no lookup when no hit links anywhere', ...)            // not called
it('performs no lookup without the ontology', ...)                  // fetchOnce resolves null -> not called
it('drops the links of a search that is no longer the latest', ...) // first lookup resolves after second search -> linkedHits from the second only
it('keeps the list and reports no error when the lookup fails', ...) // rejected -> hits kept, error null, linkedHits []
it('finds an open entity among the hits or the linked hits', ...)   // hitById on both
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/specs/store/modules/entity.spec.js`. Expected: new tests FAIL, existing ones PASS.
- [ ] **Step 3: Implement** in the store, as small functions (`resolveLinks(request)`, `hitProjects(hits)`).
- [ ] **Step 4: Run** the same command, plus `tests/unit/specs/views/Entity/Entity.spec.js` (it spies `searchEntities`; stub `getEntitiesByIds` there if it now leaks a request). Expected: PASS.
- [ ] **Step 5: Commit** `feat(entity): resolve the entities a page links to in one request ICIJ/datashare#2508`.

### Task 4: Show link rows on the card

**Files:**
- Create: `src/components/Entity/EntityCard/EntityCardLinkEntry.vue`
- Modify: `src/components/Entity/EntityCard/EntityCardProperties.vue`, `src/components/Entity/EntityCard/EntityCard.vue`, `src/stories/components/Entity/EntityCard/EntityCard.stories.js`
- Test: `tests/unit/specs/components/Entity/EntityCard/EntityCardLinkEntry.spec.js` (new), `EntityCardProperties.spec.js`, `EntityCard.spec.js`

**Interfaces:**
- Consumes: `linkProperties` (Task 2), `useEntityStore().linkedHit` (Task 3), `entityCaption`, `propertyLabel`, `entityTypeFamily`.
- Produces:
  - `EntityCardLinkEntry` props: `entity` (Object), `property` (String, required), `linked` (Array of hits, required, non-empty), `project` (String, required). It renders `CardPropertiesEntry` with `label`, title `propertyLabel(entity.entityType, property)`, icon `entityTypeFamily(model, entityType).icon` of the first linked hit, and one `router-link.entity-card-link-entry__link.above-stretched-link` per linked hit, text `entityCaption(hit._source)`, to `{ name: 'entity.view', params: { project, id: hit._id }, query: route.query }`, comma separated, the whole value `text-truncate`.
  - `EntityCardProperties` gets a required `project` (String) prop. Link rows = `linkProperties(entity)` mapped to their resolved hits, rows without any dropped, rendered after the featured rows. `hiddenPropertyCount` receives featured keys plus the rendered link keys.
  - `EntityCard` passes its project name (the string, or `project.name`) to `EntityCardProperties`.

- [ ] **Step 1: Write the failing tests.**

```js
// EntityCardLinkEntry.spec.js
it('labels the row with the ontology label', ...)            // 'Address'
it('shows the caption of every linked entity', ...)          // 'Springfield, Shelbyville'
it('links each caption to its entity, above the card link', ...) // href to entity.view banana-papers/ftm_addr-1, class above-stretched-link
it('uses the family icon of the linked entity', ...)         // icon of the address family

// EntityCardProperties.spec.js
it('adds a row for a link once its entity is resolved', ...) // store.linkedHits seeded -> 1 link entry, '+ N' drops by 1
it('shows only the resolved entities of a link', ...)        // 2 ids, 1 resolved -> 1 caption
it('keeps an unresolved link in the count', ...)             // no linked hit -> no link entry, '+ N' unchanged
it('lists the link rows after the featured rows', ...)

// EntityCard.spec.js
it('resolves link rows in its own project', ...)             // project { name: 'banana-papers' } -> row shown; linked hit in flowera -> none
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/specs/components/Entity/EntityCard`. Expected: new tests FAIL, existing ones PASS.
- [ ] **Step 3: Implement** the component and both changes. Add an `EntityCard` story `WithLink` (Jane Doe, `ftm_addressEntity` resolved to a Springfield Address seeded in the entity store).
- [ ] **Step 4: Run** the same command, then the Storybook smoke test on the `EntityCard` stories (`.storybook/smoke.mjs`). Expected: PASS.
- [ ] **Step 5: Commit** `feat(entity): show the entities a card links to ICIJ/datashare#2508`.

### Task 5: Caption a linked entity once opened

**Files:**
- Modify: `src/views/Entity/EntityView/EntityViewPlaceholder.vue`
- Test: `tests/unit/specs/views/Entity/EntityView/EntityViewPlaceholder.spec.js`

**Interfaces:**
- Consumes: `useEntityStore().hitById(project, id)` (Task 3), replacing the local `isRoutedHit` search.

- [ ] **Step 1: Write the failing test:** `it('captions a linked entity that is not on the page', ...)`: `linkedHits` holds the Address, route params name it, `.entity-view-placeholder__caption` reads `Springfield`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/specs/views/Entity/EntityView/EntityViewPlaceholder.spec.js`. Expected: the new test FAILS (shows the id).
- [ ] **Step 3: Implement** with `hitById`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(entity): caption an opened linked entity ICIJ/datashare#2508`.

### Task 6: Check in the app

- [ ] Against the local backend on port 9019, `/#/entities`:
  - Isabella Lopez shows a row "Address" with "Madison" and "+ 3 properties";
  - clicking "Madison" opens the Address, whose placeholder reads "Madison"; clicking elsewhere on the card opens Isabella;
  - the 6 Address cards are unchanged;
  - the network panel shows one `_search` for the list and one for the links per page;
  - no overflow at 700px, no console error.
- [ ] Run every spec touched: `npx vitest run tests/unit/specs/api/elasticsearch.entities.spec.js tests/unit/specs/composables/useEntityProperties.spec.js tests/unit/specs/store/modules/entity.spec.js tests/unit/specs/components/Entity tests/unit/specs/views/Entity`. Expected: all PASS.
