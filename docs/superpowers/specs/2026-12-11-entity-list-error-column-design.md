# Entity list error in its column (ICIJ/datashare#2588)

## Intent

A direct link to an entity (`/entities/<project>/<id>`) must still show that entity when the
entities list search fails. Today `Entity.vue` replaces the whole results area, `router-view`
included, with a full-page error, so the entity requested is never shown.

Since ICIJ/datashare#2509 the detail panel (`EntityView`) fetches an entity the list does not hold,
so it no longer needs the list to succeed.

## Goals

- On `entity.view`, a failed list search leaves the open entity mounted in its column. The list
  column shows the error (label and message) in place of its cards.
- On `entity.list`, nothing changes: the full-page error state, with illustration and message.

## Non-goals

- No retry button: resubmitting the query already searches again (`searchEntities`). Like any
  search, it closes the open entity, in one navigation Back undoes.
- No change to the page crossing toast: a failed crossing still toasts, then refreshes. If that
  refresh fails too, its error now lands in the column like any other list error.

## Approaches

- **A. Mirror the empty state (picked).** The full-page state only on `entity.list`, the list's
  `#empty` slot on `entity.view`. Same rule as `isEmpty`, smallest diff.
- **B. Always in the column.** One rule, but the list route loses its full-page illustration and
  the error no longer matches the empty state.

## Design

- `Entity.vue`: the full-page error branch needs `isListRoute` too, as `isEmpty` does. Otherwise
  the list renders and receives the error.
- `EntityEntriesList.vue`: a new `error` prop (the message to show, or null). When set, its
  `#empty` slot shows `entity.errorStateLabel` and the message instead of `entity.emptyStateLabel`.
- Specs: "keeps the error message outside the column" becomes two cases. On `entity.list` the
  error is outside the column. On `entity.view` the open entity stays and the list column shows
  the error.

## Left to the builder

The markup of the message inside the `#empty` slot (reuse the classes of the empty line).
