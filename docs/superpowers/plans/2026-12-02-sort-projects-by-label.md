# Sort Projects by Label Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Order projects by their displayed label (not their `name` id) everywhere in the client, following the collation rules of the active i18n locale.

**Architecture:** Fix it once at the source: `core.projects` sorts with a comparator built from the current i18n locale, comparing `displayLabelOf` (label, or title-cased name). Every consumer (dropdown selector, sidebar, search Projects filter, roles modal) inherits the order through `core.projects` / `core.projectIds`. The project list page keeps its `sort=name` URL value but sorts that column with the same comparator. No settings migration.

**Tech Stack:** Vue 3, vue-i18n, `Intl.Collator`, Vitest.

**Spec:** https://github.com/ICIJ/datashare/issues/2579

## Global Constraints

- Work on `display-project-ids`, rebased on an up-to-date `origin/main` (Task 0).
- Collation: `new Intl.Collator(locale)` with the locale's default options (no `sensitivity` override), where `locale` is the active vue-i18n locale (`core.i18n.global.locale.value` in core, `useI18n().locale.value` in components). Case and accent ordering is whatever that locale's rules say.
- Tie-break on `name` with the same collator.
- The comparator is defined once in `src/utils/projects.js`.
- Commit messages: `fix(project): <summary> ICIJ/datashare#2579`.
- Run `yarn lint --fix` before each commit. Run only the spec files listed, never the full suite.
- Test data: no "icij" branding.

## Review Focus

1. Project with no `label`: sorts under `startCase(name)` (e.g. `alpha-docs` as "Alpha Docs"). Tested in Task 1.
2. Locale changes the order: the same labels sort differently under `zh` and `en` (CJK labels are ordered by pinyin in `zh`, by code point otherwise). Tested in Task 1.
3. Locale switch at runtime: `core.projects` reads the reactive locale ref, so computeds built on it re-sort after `setI18nLocale`. Tested in Task 1.
4. Two projects with the same label: deterministic order by `name`. Tested in Task 1.
5. Locales `Intl` does not know (the `ach` pseudo-locale used for translation tooling): `Intl.Collator` falls back to the default locale instead of throwing. Tested in Task 1.

Also intended: with no configured default project, `core.defaultProject` falls back to `projects[0]`, now the first by label. Asserted in Task 1.

---

### Task 0: Rebase the branch

- [x] **Step 1:** `git fetch origin && git rebase origin/main` on `display-project-ids`. Resolve conflicts if any.
- [x] **Step 2:** `git log --oneline origin/main..HEAD` shows only this branch's commits. Do not push.

### Task 1: Sort `core.projects` by display label in the active locale

**Files:**
- Modify: `src/utils/projects.js` (add `projectComparator`)
- Modify: `src/core/ProjectsMixin.js:6,147-149` (drop the `sortBy` import, sort with `projectComparator`)
- Modify: `src/views/Settings/SettingsView/SettingsViewUsersRolesModal.vue:122` (drop the now-redundant `.sort(...)`, and the `displayLabelOf` import if unused)
- Test: `tests/unit/specs/utils/projects.spec.js`, `tests/unit/specs/core/ProjectsMixin.spec.js`

**Interfaces:**
- Produces: `export function projectComparator(locale?: string): (a: Project, b: Project) => number` in `src/utils/projects.js`. Used by Task 2.

- [x] **Step 1: Write the failing tests**

In `tests/unit/specs/utils/projects.spec.js`:

```js
describe('projectComparator', () => {
  it('orders by label, falling back to the title-cased name', () => {
    const projects = [{ name: 'zz', label: 'beta' }, { name: 'mm', label: 'Ecole' }, { name: 'alpha-docs' }, { name: 'b2', label: 'Ébène' }]
    expect(projects.sort(projectComparator('en')).map(p => p.name)).toEqual(['alpha-docs', 'zz', 'b2', 'mm'])
  })

  it('follows the collation rules of the given locale', () => {
    const projects = [{ name: 'sh', label: '上海' }, { name: 'bj', label: '北京' }]
    expect([...projects].sort(projectComparator('zh')).map(p => p.name)).toEqual(['bj', 'sh'])
    expect([...projects].sort(projectComparator('en')).map(p => p.name)).toEqual(['sh', 'bj'])
  })

  it('breaks ties between identical labels by name', () => {
    const projects = [{ name: 'b', label: 'Same' }, { name: 'a', label: 'Same' }]
    expect(projects.sort(projectComparator('en')).map(p => p.name)).toEqual(['a', 'b'])
  })

  it('does not throw on a locale Intl does not know', () => {
    expect(() => [{ name: 'a' }, { name: 'b' }].sort(projectComparator('ach'))).not.toThrow()
  })
})
```

(If the `zh` vs `en` expectation does not hold in the Node ICU build, print both orders and pin a pair of labels that does differ; keep the test asserting a locale-dependent difference.)

In `tests/unit/specs/core/ProjectsMixin.spec.js`:

```js
it('lists projects ordered by label, not by name', () => {
  core.config.set('projects', [{ name: 'a-id', label: 'Zebra' }, { name: 'z-id', label: 'Aardvark' }])
  expect(core.projectIds).toEqual(['z-id', 'a-id'])
})

it('re-sorts projects when the locale changes', () => {
  core.config.set('projects', [{ name: 'sh', label: '上海' }, { name: 'bj', label: '北京' }])
  core.i18n.global.locale.value = 'en'
  expect(core.projectIds).toEqual(['sh', 'bj'])
  core.i18n.global.locale.value = 'zh'
  expect(core.projectIds).toEqual(['bj', 'sh'])
})

it('falls back to the first project by label as default project', () => {
  core.config.set('projects', [{ name: 'a-id', label: 'Zebra' }, { name: 'z-id', label: 'Aardvark' }])
  expect(core.defaultProject).toBe('z-id')
})
```

(Check the default-project test runs with no `defaultProject` in config; clear it the way `config` allows if needed. Restore the locale to `en` in `afterEach` if the spec shares state.)

- [x] **Step 2: Run tests to verify they fail**

Run: `yarn test tests/unit/specs/utils/projects.spec.js tests/unit/specs/core/ProjectsMixin.spec.js`
Expected: FAIL (`projectComparator` is not exported; projectIds come back in id order).

- [x] **Step 3: Implement**

`projectComparator(locale)` builds one `Intl.Collator(locale)` and compares `displayLabelOf`, then `name`. In `ProjectsMixin`, `get projects()` returns `[...this.config.get('projects', [])].sort(projectComparator(this.i18n?.global?.locale?.value))` (copy, never mutate config). Remove the local sort in `SettingsViewUsersRolesModal.vue`.

- [x] **Step 4: Run tests to verify they pass**

Run: `yarn test tests/unit/specs/utils/projects.spec.js tests/unit/specs/core/ProjectsMixin.spec.js tests/unit/specs/views/Settings/SettingsView/SettingsViewUsersRolesModal.spec.js tests/unit/specs/views/Search/SearchFilters.spec.js`
Expected: PASS. If an existing spec asserted id order, update its expectation to label order and say so in the commit body.

- [x] **Step 5: Lint and commit**

```bash
yarn lint --fix
git add src/utils/projects.js src/core/ProjectsMixin.js src/views/Settings/SettingsView/SettingsViewUsersRolesModal.vue tests/unit/specs/utils/projects.spec.js tests/unit/specs/core/ProjectsMixin.spec.js
git commit -m "fix(project): list projects by label in the active locale ICIJ/datashare#2579"
```

### Task 2: Project list "Name" column sorts by label

**Files:**
- Modify: `src/views/Project/ProjectList/ProjectList.vue:101-104`
- Test: `tests/unit/specs/views/Project/ProjectList/ProjectList.spec.js`

**Interfaces:**
- Consumes: `projectComparator` from Task 1.

- [x] **Step 1: Write the failing tests**

Change the spec fixture so ids and labels disagree, then add:

```js
// fixture: { name: 'foo', label: 'Zoo' }, { name: 'bar', label: 'Ant' }, { name: 'baz', label: 'Mole' }
it('sorts projects by label ascending by default', async () => {
  const wrapper = shallowMount(ProjectList, { global: { plugins: core.plugins, renderStubDefaultSlot: true } })
  await flushPromises()
  const names = wrapper.findComponent({ name: 'ProjectEntries' }).props('projects').map(p => p.name)
  expect(names).toEqual(['bar', 'baz', 'foo'])
})

it('sorts projects by label descending', async () => {
  const wrapper = shallowMount(ProjectList, { global: { plugins: core.plugins, renderStubDefaultSlot: true } })
  await core.router.push({ query: { sort: 'name', order: 'desc' } })
  await flushPromises()
  const names = wrapper.findComponent({ name: 'ProjectEntries' }).props('projects').map(p => p.name)
  expect(names).toEqual(['foo', 'baz', 'bar'])
})
```

Adjust the existing "filters projects by name/label" tests to the new fixture (`q: 'foo'` still matches by name; the label test uses `Zoo`).

- [x] **Step 2: Run tests to verify they fail**

Run: `yarn test tests/unit/specs/views/Project/ProjectList/ProjectList.spec.js`
Expected: the descending test FAILS (`orderBy` on `name` gives id order). The ascending one may already pass via Task 1; that is fine.

- [x] **Step 3: Implement**

In `sortedProjects`: when `sort === 'name'`, return `[...filteredProjects.value].sort(projectComparator(locale.value))` (with `locale` from `useI18n()`), reversed when `order === 'desc'`; otherwise keep `orderArrayBy(filteredProjects.value, sort, order)`. Keep the `name` URL value and the `app.js` default unchanged.

- [x] **Step 4: Run tests to verify they pass**

Run: `yarn test tests/unit/specs/views/Project/ProjectList/ProjectList.spec.js`
Expected: PASS.

- [x] **Step 5: Lint and commit**

```bash
yarn lint --fix
git add src/views/Project/ProjectList/ProjectList.vue tests/unit/specs/views/Project/ProjectList/ProjectList.spec.js
git commit -m "fix(project): sort the project list name column by label ICIJ/datashare#2579"
```

### Task 3: Search "Projects" filter matches labels

**Files:**
- Modify: `src/components/Filter/FilterType/FilterTypeProject.vue:42` (`keys: ['name', 'label']`; `id` is not a project field)

- [x] **Step 1: Change the Fuse keys**
- [x] **Step 2: Verify**

Run: `yarn test tests/unit/specs/views/Search/SearchFilters.spec.js`
Expected: PASS. Then in `yarn serve`, type a project label in the Projects filter search and confirm it matches.

- [x] **Step 3: Lint and commit**

```bash
yarn lint --fix
git add src/components/Filter/FilterType/FilterTypeProject.vue
git commit -m "fix(filter): search projects by label in the projects filter ICIJ/datashare#2579"
```
