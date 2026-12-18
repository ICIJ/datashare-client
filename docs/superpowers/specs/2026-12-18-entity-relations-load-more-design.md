# Entity panel: load the relations past the "+ N more" line

Issue: ICIJ/datashare#2623 (part of #2495, follow-up of ICIJ/datashare-client#608).

## Intent

In the "Properties and relations" tab of the entity panel, a relation type with more than 50 edges
(for example 60 Employment edges) lists 50 and closes them with a plain "+ N more" line. The rest
cannot be reached, and under a filter the line reads as "N more matches" when it is the unfiltered
remainder.

## Goals

- The line becomes a "load more" button, like the path tree's (`PathTreeViewEntryMore.vue`):
  outline-tertiary `button-icon`, caret-down icon, label "Show {n} of {left} more". Each click
  appends the next 50 edges of that relation under the rows already shown. The button disappears
  once everything is loaded.
- While a filter is active the label reads "Show {n} of {left} more, not filtered". Loaded rows go
  through the filter like any other row.
- While a page loads the button is disabled. On failure the button stays and an error toast shows.

## Non-goals

- The "+ N more" text on entity cards (`EntityCardLinkEntry`) stays plain text: cards must not
  grow without bound.
- No relation filter on the entities list.
- No server-side filtering of the remaining edges.

## Constraints

- The first 50 come from `getEdgesTo`, one aggregation for every edge type, with `top_hits`.
  `top_hits` `from + size` is capped by `index.max_inner_result_window` (100 by default), so paging
  through it does not scale. Next pages need their own query.
- FtM ids repeat across projects: the query stays on the entity's own project index.

## Approaches

1. **Load more in the panel (picked).** Contained, reuses the path tree pattern; many clicks for a
   very connected entity.
2. Open the entities list filtered on the relation. Scales, but needs a new relation filter type
   (URL state, chip) and takes the user away from the entity.
3. Raise the `top_hits` size or page through it. Stops at 100 by default.

## Design

- **API:** a new elasticsearch client method next to `getEdgesTo`, fetching the edges of one type
  whose near-end property holds one entity id, `size` 50, sorted by `entityId` ascending (the same
  sort as the `top_hits`), continuing with `search_after` from the last loaded edge.
- **Composable:** `useEntityRelations` exposes `loadMore(row)`. It fetches the next page, resolves
  the far-end entities not already in `hits`, appends the new edge rows before the "more" item and
  lowers its `leftOut` (dropping the item at 0). It aborts when another entity opens or the panel
  goes, like `load`.
- **More item:** keeps the near-end property (the bucket's `property`) and the last loaded edge's
  `entityId`, both needed by the query.
- **Component:** `EntityProperties.vue` renders the button in place of the `<p>` line; the label
  switches wording when the filter term is set. The button is natively focusable; the roving rows
  keep excluding it.
- **i18n:** new keys under `entity.view` in `en.json` only.

## Left to the builder

- Exact key names and test layout.
- `leftOut` counts edges while an edge with several far ends gives several rows; the label counts
  edges, which is fine.
