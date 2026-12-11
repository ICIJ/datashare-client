# Entity list error in its column Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On `entity.view`, a failed entities list search keeps the open entity and shows the error in the list column.

**Architecture:** `Entity.vue` keeps its full-page error only on `entity.list`, as `isEmpty` does. Elsewhere it renders the list and hands it the error; `EntityEntriesList` shows it in its `#empty` slot.

**Tech Stack:** Vue 3, vue-router 4, Pinia, Vitest + vue-test-utils.

**Spec:** `docs/superpowers/specs/2026-12-11-entity-list-error-column-design.md`

## Global Constraints

- Copy reused as is: `entity.errorStateLabel` ("We could not load the entities"), then the error message.
- Targeted specs only, `npx eslint --fix` on touched files before committing.

## Review Focus

1. Error then retry with the same query on `entity.view`: the list search runs again (`searchEntities` already refreshes). Like any search, it closes the open entity, in one navigation Back undoes.
2. A failed page crossing whose follow-up refresh also fails: the toast, then the error in the column, the entity still open.

---

### Task 1: Error in the list column on `entity.view`

**Files:**
- Modify: `src/components/Entity/EntityEntries/EntityEntriesList.vue`
- Modify: `src/views/Entity/Entity.vue`
- Test: `tests/unit/specs/components/Entity/EntityEntries/EntityEntriesList.spec.js`
- Test: `tests/unit/specs/views/Entity/Entity.spec.js`

**Interfaces:**
- Produces: `EntityEntriesList` prop `error: { type: String, default: null }`, the message shown under the label.

- [ ] **Step 1: Write the failing tests**

`EntityEntriesList.spec.js`:
- "shows the error in place of the empty message": `error: 'boom'`, no entries, not loading; text contains `We could not load the entities` and `boom`, not `No entity matches your search`.

`Entity.spec.js` (`mountView` gains a `fetched` option, the hits `getEntityById` resolves with):
- Rename "keeps the error message outside the column" to "keeps the error outside the column when no entity is open" (unchanged body).
- "keeps the open entity and shows the error in the list column": `reject: new Error('boom')`, `params`, `fetched: [hit('ftm_NK-1')]`; `EntityEntriesList` exists with `error` `'boom'`, `EntityView` exists with its caption, no full-page `EmptyState`.

- [ ] **Step 2: Run them, expect FAIL**

Run: `npx vitest run tests/unit/specs/components/Entity/EntityEntries/EntityEntriesList.spec.js tests/unit/specs/views/Entity/Entity.spec.js`
Expected: the two new cases fail.

- [ ] **Step 3: Implement**

- `EntityEntriesList.vue`: the `error` prop; the `#empty` slot shows the label and the message when it is set.
- `Entity.vue`: the full-page error branch is `isErrored && isListRoute`; the list gets `:error="isErrored ? errorMessage : null"`.

- [ ] **Step 4: Run them, expect PASS**

Same command. Expected: all pass.

- [ ] **Step 5: Commit**

`feat(entity): keep the open entity when the entities list fails ICIJ/datashare#2588`, with the spec and plan.
