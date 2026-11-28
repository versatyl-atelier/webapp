# Search

The palette at `/recherche` (page, and modal over the current page). Decisions: issue #53.

## Make something searchable

1. Add its kind to `SearchKind` in `schema.prisma`
2. In [`prisma/handwritten/search.sql`](../prisma/handwritten/search.sql): add its branch to `search_sources()` (including `isArchived`) and its `search_index` and `search_clear` triggers
3. Put the new `search.sql` and `SELECT rebuild_search_documents();` in a migration (see [Data](data.md#hand-written-sql))
4. Add its access rule to `SEARCH_WHERE` (`src/lib/search/access.ts`): a Prisma `where` built with the same helper as its pages (e.g. `projectAccessWhere`), `{}` for every row, or `null` when the role can't see the kind. It keeps archived items: the palette shows them in their own section
5. Add its entry to `SEARCH_KIND_ACCESS` (`src/effects/search.ts`): the `ids` query and the `authorize` query that loads its results. Both apply that rule, so it is written once
6. Run `npm run test:db` (see below)
7. Make sure its destination can show archived items, or keep them out of search
8. Add golden queries to `tests/lib/search/golden.test.ts`

The index is maintained by database triggers. `SELECT rebuild_search_documents();` recomputes it.

## Permissions

Each kind's rule is one Prisma `where` in `SEARCH_WHERE`, from the same helpers as the pages. Search applies it twice, without rewriting it:

1. `getSearchAccess` computes a `SearchAccess` once per request: role, employee and project access (`getProjectAccess`, shared with `accessibleProjectsWhere`)
2. `getSearchFilters` turns each rule into a filter for the retrieval query: every row when the `where` is `{}`, nothing when it is `null`, otherwise the ids the `where` allows (one `findMany` per restricted kind; `searchFilterIds` logs their counts)
3. Retrieval keeps the best `SEARCH_CANDIDATES_PER_KIND` candidates of each kind, active and archived separately, so neither hidden items, other kinds nor archives push results out. A request for one group (`group` and `archived` params) keeps all of that group's candidates
4. Loading the results applies the `where` again. The wide event logs `searchAuthorizationDropped` (and `searchAuthorizationDroppedByKind`) at the warning level when that removes anything: a row changed between the two queries, or a bug in the filters

## Groups

Results are grouped by kind, active and archived separately. Each search returns the first `SEARCH_RESULTS_PER_GROUP` results of each group and its exact total (`totals`, from a window count in the retrieval query). A "Did you mean" retrieval leaves out what the original query matched, so its totals add to the original ones.

Every group in the palette shows its total and its first results, then an "Autres résultats" item when there are more. Opening it loads the group's results from the server (`group` and `archived` params) and shows them below it. The first results keep their place above. A new query closes the groups again.

## Archived items

Archived and deleted items (`isArchived` in the index) come back with every search, marked `state: "archived"`. The palette puts them in an "Archives" section, sub-grouped by kind, that:

- shows only when there are some
- sticks to the bottom of the results, and starts closed, with the count
- opens and closes as a list item, so Enter, a click or a tap toggle it

Its open state isn't saved yet. Accounts linked to an archived employee are never shown: the employee's own result covers them.

## Database tests

`npm run test:db` runs `tests/db/` against the local database in `DATABASE_URL` (it refuses any other host). It checks, for every role and kind, that retrieval returns exactly what the rule allows, with the per-kind limit. They are not part of `npm run test:ci`, which has no database. They need an indexed database, e.g. after `npm run db:seed` or `db:prod-to-dev`.
