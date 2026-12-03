# Entity card reverse links (PR 6) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** an entity card shows the entities linked to it through edge entities ("Employer: Acme Holdings" on Jane Doe, the `employee` of an Employment), only when such an edge exists.

**Architecture:**
- The ontology lists the edge schemata and their two ends (`edge: {source, target}`). A helper in `useEntityProperties.js` returns them.
- After the hits, the entity store asks for the edges pointing at any hit, then resolves the direct links and the far ends of those edges in the existing single lookup (`linkedHits`). It answers `reverseLinks(project, entityId)`, grouped into rows.
- `EntityCardProperties` renders those rows with `EntityCardLinkEntry` (given a `title`), after the direct link rows.

**Tech Stack:** Vue 3 `<script setup>`, Pinia, vue-router, elasticsearch client, Vitest + @vue/test-utils, Storybook 10.

**Spec:** `docs/superpowers/specs/2026-11-30-entities-list-design.md`, section "PR 6" (and "PR 5" for the direct links it builds on).

**Skills to apply while executing:** `icij-style`, `vue-performance` (no `v-memo`, `shallowRef` or `markRaw` without a measurement).

## Global Constraints

- **Branch:** `feat/entity-card-reverse-links`, on `feat/entity-card-links` (#584), worktree `/home/dev/Repositories/ICIJ/datashare-client-worktrees/entities-list`. Nothing is pushed without the user's explicit agreement.
- **Commits:** `type(scope): summary ICIJ/datashare#2508`, small, in dependency order. `npx eslint --fix <files>` before each commit.
- **Tests:** only the targeted specs, never the full suite.
- **Example data:** projects `banana-papers` and `flowera`; Jane Doe, John Roe, Acme Holdings, Northbay Capital. Never `icij`.
- **Characters:** no em dashes, no non-ASCII characters in code or copy.
- **Requests:** at most three per page (list, edges, entities). An edge request failure must not cost the direct links.
- **Edge cap:** the edge request asks for at most `MAX_EDGES = 1000` hits, marked with a `ponytail:` comment (a page of very connected entities loses some reverse rows; upgrade path: an aggregation per hit).
- **"+ N properties" is unchanged** by reverse rows.

## Review Focus

1. A stale search: neither its edges nor its far ends land on the newer page. Task 3 pins it.
2. The edge request fails: direct link rows still appear, no error state. Task 3 pins it.
3. The same ids in two projects (the fixture is loaded in more than one): a card only uses edges and far ends of its own project. Task 3 pins it.
4. An entity on both ends of one edge (a self-relation): no row, no crash. Task 3 pins it.
5. A far end that does not resolve: dropped from its row, and a row left empty is not shown. Task 4 pins it.

---

### Task 1: Fetch the edges pointing at entities

**Files:**
- Modify: `src/api/elasticsearch.js` (next to `getEntitiesByIds`)
- Test: `tests/unit/specs/api/elasticsearch.entities.spec.js`

**Interfaces:**
- Produces: `elasticsearch.getEdgesTo({ indices: string[], entityIds: string[], types: string[], properties: string[], size: number }) -> Promise<EsResponse>`. `indices` are project names (suffixed with `entitiesIndex`), `types` the edge schema names, `properties` the namespaced end keys (`ftm_employee`). Body: `bool` with `filter: [{ terms: { entityType: types } }]`, `should: properties.map(key => ({ terms: { ['properties.' + key]: entityIds } }))`, `minimum_should_match: 1`. `size` as given, `ignore_unavailable` via `IGNORE_MISSING_INDEX`.

- [ ] **Step 1: Write the failing tests** in `describe('getEdgesTo')`:

```js
it('looks in the entities index of every project', ...)       // index 'banana-papers.entities,flowera.entities'
it('keeps only edge schemata', ...)                            // body.query.bool.filter[0].terms.entityType toEqual ['Employment', 'Ownership']
it('matches the ids on any end property', ...)                // bool.should toEqual [{ terms: { 'properties.ftm_employee': ['NK-1'] } }, { terms: { 'properties.ftm_employer': ['NK-1'] } }], minimum_should_match 1
it('asks for the given number of hits', ...)                  // size 1000
it('tolerates a project whose entities index does not exist', ...)
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/specs/api/elasticsearch.entities.spec.js`. Expected: the 5 new tests FAIL (`getEdgesTo is not a function`).
- [ ] **Step 3: Implement** `getEdgesTo`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(entity): fetch the edges pointing at entities ICIJ/datashare#2508`.

### Task 2: List the edge schemata

**Files:**
- Modify: `src/composables/useEntityProperties.js`
- Test: `tests/unit/specs/composables/useEntityProperties.spec.js`

**Interfaces:**
- Produces: `edgeSchemata() -> Array<{ type: string, source: string, target: string }>`: every ontology type with an `edge`, bare property names. `[]` without the ontology.

- [ ] **Step 1: Write the failing tests** (the fixture's Ownership already has `edge: { source: 'owner', target: 'asset' }`; add an Employment type with `edge: { source: 'employee', target: 'employer' }` and labelled `employee`/`employer` properties):

```js
it('lists every edge schema with its two ends', ...)   // contains { type: 'Ownership', source: 'owner', target: 'asset' } and the Employment one
it('lists no edge without the ontology', ...)          // []
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/specs/composables/useEntityProperties.spec.js`. Expected: new tests FAIL.
- [ ] **Step 3: Implement** `edgeSchemata`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(entity): list the edge schemata of the ontology ICIJ/datashare#2508`.

### Task 3: Resolve the edges of a page in the entity store

**Files:**
- Modify: `src/store/modules/entity.js`
- Test: `tests/unit/specs/store/modules/entity.spec.js`

**Interfaces:**
- Consumes: `getEdgesTo` (Task 1), `edgeSchemata` (Task 2), the PR 5 `resolveLinks` / `linkedHits` / `linkedHit`.
- Produces:
  - state `edgeHits: Hit[]`, cleared with `linkedHits` (start of a search, `reset`);
  - `resolveLinks(request)` becomes: await the ontology; ask `getEdgesTo` for the ids of every hit, in the hits' projects, with `types` and namespaced `properties` (`ftm_` + each end) from `edgeSchemata()`, `size: MAX_EDGES`; then one `getEntitiesByIds` for the direct link ids plus every end id of the edges that is not a hit's own id. A failed edge request leaves `edgeHits` empty and still runs the entity lookup. No edge schema means no edge request. Stale requests drop both results;
  - `reverseLinks(project, entityId) -> Array<{ key: string, edgeType: string, property: string, linked: Hit[] }>`: the edges of `project` with `entityId` on exactly one end; for each, the far end's property and ids; grouped by `edgeType` + far `property` (`key` = `${edgeType}.${property}`), `linked` = far ids resolved with `linkedHit(project, id)`, unresolved dropped, empty groups dropped, sorted by `key`.

- [ ] **Step 1: Write the failing tests.** Seed the ontology with Person, Company, Address and Employment (`edge: { source: 'employee', target: 'employer' }`); spy `getEdgesTo` and `getEntitiesByIds`.

```js
it('asks for the edges pointing at the hits, then resolves their far ends with the direct links in one lookup', ...) // getEdgesTo once with entityIds of the hits, types ['Employment'], properties ['ftm_employee', 'ftm_employer']; getEntitiesByIds once with the address id and the employer id
it('still resolves the direct links when the edge request fails', ...)   // getEdgesTo rejects -> getEntitiesByIds still called, edgeHits [], error null
it('asks for no edge without an edge schema in the ontology', ...)       // getEdgesTo not called
it('drops the edges of a search that is no longer the latest', ...)
it('groups the far ends of a card into rows', ...)                         // two Employment for NK-1 -> one row { key 'Employment.employer', property 'employer', linked: [acme, blueRiver] }
it('reads the other end when the card is the target', ...)                // company: row 'Employment.employee' with the person
it('uses only the edges and far ends of the card project', ...)          // same edge in flowera.entities -> reverseLinks('banana-papers', ...) ignores it
it('gives no row for an edge whose two ends are the card', ...)           // employee and employer both NK-1 -> []
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/specs/store/modules/entity.spec.js`. Expected: new tests FAIL, PR 5 tests PASS.
- [ ] **Step 3: Implement** in small functions (`resolveEdges(request)`, `edgeEnds(edge)`, `farEnd(edge, entityId)`).
- [ ] **Step 4: Run** the same command plus `tests/unit/specs/views/Entity`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(entity): resolve the edges pointing at a page ICIJ/datashare#2508`.

### Task 4: Show reverse rows on the card

**Files:**
- Modify: `src/components/Entity/EntityCard/EntityCardLinkEntry.vue`, `src/components/Entity/EntityCard/EntityCardProperties.vue`, `src/stories/components/Entity/EntityCard/EntityCard.stories.js`, `.storybook/msw/fixtures/structuredEntityModel.json`
- Test: `tests/unit/specs/components/Entity/EntityCard/EntityCardLinkEntry.spec.js`, `EntityCardProperties.spec.js`

**Interfaces:**
- Consumes: `useEntityStore().reverseLinks` (Task 3), `propertyLabel`.
- Produces:
  - `EntityCardLinkEntry` gains an optional `title` (String) that replaces the label it derives from `entity` + `property`;
  - `EntityCardProperties` renders, after the direct link rows, one `EntityCardLinkEntry` per `reverseLinks(project, entity.entityId)` row, `:title="propertyLabel(row.edgeType, 'ftm_' + row.property)"` (namespace from the entity's `model`), `:linked="row.linked"`, keyed by `row.key`. The "+ N properties" count is unchanged.

- [ ] **Step 1: Write the failing tests.**

```js
// EntityCardLinkEntry.spec.js
it('takes the given title over the derived label', ...)        // title 'Employer' -> label 'Employer'

// EntityCardProperties.spec.js (store seeded with edgeHits + linkedHits)
it('adds a row for the entities linked through an edge', ...)  // Jane Doe: row 'Employer' with 'Acme Holdings, Blue River Trading'
it('lists the reverse rows after the direct link rows', ...)
it('leaves the property count alone', ...)                     // '+ N' same with or without the edges
it('drops a far end that is not resolved', ...)               // one of two employers unresolved -> one caption; none -> no row
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/specs/components/Entity/EntityCard`. Expected: new tests FAIL.
- [ ] **Step 3: Implement.** Add Employment (with `edge`) and Company `ancestors` to the MSW ontology fixture, and an `EntityCard` story `WithReverseLink` (Jane Doe, an Employment to Acme Holdings seeded in `edgeHits`, Acme in `linkedHits`).
- [ ] **Step 4: Run** the same command, then the Storybook smoke test on the Entity stories. Expected: PASS.
- [ ] **Step 5: Commit** `feat(entity): show the entities linking to a card ICIJ/datashare#2508`.

### Task 5: Check in the app

- [ ] Against the local backend (fixture loaded in `local-datashare`), `/#/entities`:
  - `?q=Jane` : Jane Doe reads "Employer: Acme Holdings, Blue River Trading" (order may vary);
  - `?q=Acme` : Acme Holdings reads "Employee: ..." (Jane Doe, John Roe, Ana Silva) and "Owner: Northbay Capital";
  - `?q=Northbay` : "Asset: Acme Holdings, Blue River Trading";
  - Isabella Lopez is unchanged (Address row, no reverse row);
  - clicking a reverse caption opens that entity, its placeholder shows the caption;
  - three `_search` per page; no overflow at 700px; no console error.
- [ ] Run every touched spec: `npx vitest run tests/unit/specs/api/elasticsearch.entities.spec.js tests/unit/specs/composables/useEntityProperties.spec.js tests/unit/specs/store/modules/entity.spec.js tests/unit/specs/components/Entity tests/unit/specs/views/Entity`. Expected: all PASS.
