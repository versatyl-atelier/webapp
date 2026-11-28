import { Duration, Effect, Schema } from "effect";

import {
  SEARCH_CANDIDATES_PER_KIND,
  SEARCH_RANK_NORMALIZATION,
  SEARCH_STATE,
  SEARCH_TYPO_BELOW_RESULTS,
  SEARCH_TYPO_MIN_SIMILARITY,
} from "@/constants/search";
import { getActiveSession } from "@/effects/auth";
import { getProjectAccess } from "@/effects/projects";
import type { PrismaFindError, PrismaService } from "@/generated/effect-prisma";
import { Prisma } from "@/generated/prisma/client";
import { SearchKind } from "@/generated/prisma/enums";
import type {
  EmployeeWhereInput,
  ProjectWhereInput,
  SubtaskWhereInput,
  TaskWhereInput,
  UserWhereInput,
} from "@/generated/prisma/models";
import {
  isEveryRow,
  searchAccess,
  searchFiltersSql,
  SEARCH_WHERE,
} from "@/lib/search/access";
import {
  parseSearchQuery,
  tsqueryTerms,
  typoCandidates,
  withCorrections,
} from "@/lib/search/query";
import { capPerGroup, rankResults } from "@/lib/search/ranking";
import {
  accountResult,
  employeeResult,
  projectResult,
  subtaskResult,
  taskResult,
} from "@/lib/search/results";
import type { AppSession } from "@/schemas/auth.schemas";
import {
  SearchCandidateSchema,
  SearchCorrectionSchema,
  type SearchAccess,
  type SearchCandidate,
  type SearchGroupKey,
  type SearchGroupTotal,
  type SearchKindFilter,
  type SearchKindFilters,
  type SearchParams,
  type SearchProvider,
  type SearchQuery,
  type SearchResponse,
  type SearchResult,
} from "@/schemas/search.schemas";

type DatabaseSearchContext = {
  prisma: PrismaService;
  access: SearchAccess;
  scope: SearchKind | undefined;
  group: SearchGroupKey | undefined;
};

const candidateKey = ({ kind, entityId }: { kind: string; entityId: string }) =>
  `${kind}:${entityId}`;

const tsqueriesSql = (query: SearchQuery) => {
  const { terms, titleTerms } = tsqueryTerms(query);
  return Prisma.sql`
    WITH terms AS (
      SELECT t.ord,
        to_tsquery('search_french', t.term) AS french,
        to_tsquery('search_simple', t.term) AS simple,
        to_tsquery('search_french', t.title_term) AS title_french,
        to_tsquery('search_simple', t.title_term) AS title_simple
      FROM unnest(${terms}::text[], ${titleTerms}::text[]) WITH ORDINALITY AS t(term, title_term, ord)
    )
    -- Terms without a lexeme (e.g. "²") are left out: an empty "()" is not a valid tsquery.
    SELECT
      coalesce(
        (SELECT string_agg(format('(%s)', french || simple), ' & ' ORDER BY ord) FROM terms WHERE numnode(french) > 0),
        (SELECT string_agg(format('(%s)', simple), ' & ' ORDER BY ord) FROM terms WHERE numnode(simple) > 0)
      )::tsquery AS everywhere,
      coalesce(
        (SELECT string_agg(format('(%s)', title_french || title_simple), ' & ' ORDER BY ord) FROM terms WHERE numnode(french) > 0),
        (SELECT string_agg(format('(%s)', title_simple), ' & ' ORDER BY ord) FROM terms WHERE numnode(title_simple) > 0)
      )::tsquery AS in_title
  `;
};

type RetrievalOptions = {
  /** Leaves out what this query matches, so both retrievals count disjoint sets. */
  exclude?: SearchQuery;
  /** The group that keeps every candidate instead of `perKind`. */
  uncapped?: SearchGroupKey;
};

export const retrieveCandidates = Effect.fn("retrieveSearchCandidates")(
  function* (
    prisma: PrismaService,
    query: SearchQuery,
    filters: SearchKindFilters,
    perKind: number = SEARCH_CANDIDATES_PER_KIND,
    { exclude, uncapped }: RetrievalOptions = {},
  ) {
    const accessSql = searchFiltersSql(filters);
    if (!accessSql) {
      return [];
    }
    const rows = yield* prisma.$queryRaw(Prisma.sql`
    WITH query AS (${tsqueriesSql(query)})${
      exclude
        ? Prisma.sql`,
    excluded AS (${tsqueriesSql(exclude)})`
        : Prisma.empty
    }
    SELECT kind, "entityId", rank, "inTitle", "isArchived", total
    FROM (
      SELECT
        d.kind,
        d."entityId",
        ts_rank_cd(d.document, q.everywhere, ${SEARCH_RANK_NORMALIZATION}::int) AS rank,
        d.document @@ q.in_title AS "inTitle",
        d."isArchived",
        count(*) OVER (PARTITION BY d.kind, d."isArchived")::int AS total,
        row_number() OVER (
          PARTITION BY d.kind, d."isArchived"
          ORDER BY ts_rank_cd(d.document, q.everywhere, ${SEARCH_RANK_NORMALIZATION}::int) DESC, d."entityId"
        ) AS position
      FROM "searchDocuments" d CROSS JOIN query q${
        exclude ? Prisma.sql` CROSS JOIN excluded x` : Prisma.empty
      }
      WHERE d.document @@ q.everywhere${
        exclude
          ? Prisma.sql` AND NOT coalesce(d.document @@ x.everywhere, false)`
          : Prisma.empty
      } AND ${accessSql}
    ) candidates
    WHERE position <= ${perKind}${
      uncapped
        ? Prisma.sql` OR (kind = ${uncapped.kind}::"SearchKind" AND "isArchived" = ${uncapped.isArchived})`
        : Prisma.empty
    }
    ORDER BY rank DESC
  `);
    return yield* Schema.decodeUnknown(Schema.Array(SearchCandidateSchema))(
      rows,
    ).pipe(Effect.orDie);
  },
);

const findCorrections = Effect.fn("findSearchCorrections")(function* (
  prisma: PrismaService,
  query: SearchQuery,
) {
  const { tokens, partial } = typoCandidates(query);
  if (tokens.length === 0) {
    return new Map<string, string>();
  }
  const rows = yield* prisma.$queryRaw(Prisma.sql`
    SELECT t.token, (
      SELECT w.word FROM "searchWords" w
      WHERE w.word % t.token
        AND similarity(w.word, t.token) >= ${SEARCH_TYPO_MIN_SIMILARITY}::real
      ORDER BY similarity(w.word, t.token) DESC, w.word
      LIMIT 1
    ) AS correction
    FROM unnest(${tokens}::text[], ${partial}::boolean[]) AS t(token, partial)
    WHERE NOT EXISTS (
      SELECT 1 FROM "searchWords" w
      WHERE w.word = t.token OR (t.partial AND w.word LIKE t.token || '%')
    )
  `);
  const corrections = yield* Schema.decodeUnknown(
    Schema.Array(SearchCorrectionSchema),
  )(rows).pipe(Effect.orDie);
  return new Map(
    corrections.flatMap(({ token, correction }) =>
      correction ? [[token, correction] as const] : [],
    ),
  );
});

const correctedCandidates = Effect.fn("correctedSearchCandidates")(function* (
  prisma: PrismaService,
  query: SearchQuery,
  filters: SearchKindFilters,
  uncapped: SearchGroupKey | undefined,
) {
  const corrections = yield* findCorrections(prisma, query);
  if (corrections.size === 0) {
    return { candidates: [], text: null };
  }
  const corrected = withCorrections(query, corrections);
  const candidates = (yield* retrieveCandidates(
    prisma,
    corrected,
    filters,
    SEARCH_CANDIDATES_PER_KIND,
    { exclude: query, uncapped },
  )).map((candidate) => ({ ...candidate, isCorrected: true }));
  return { candidates, text: corrected.text };
});

function matchRows<Row extends { id: string | number }>(
  rows: readonly Row[],
  candidates: readonly SearchCandidate[],
  query: SearchQuery,
  toResult: (
    row: Row,
    candidate: SearchCandidate,
    query: SearchQuery,
  ) => SearchResult,
): SearchResult[] {
  const byId = new Map(
    candidates.map((candidate) => [candidate.entityId, candidate]),
  );
  return rows.flatMap((row) => {
    const candidate = byId.get(String(row.id));
    return candidate ? [toResult(row, candidate, query)] : [];
  });
}

const entityIds = (candidates: readonly SearchCandidate[]) =>
  candidates.map(({ entityId }) => entityId);

const numericIds = (candidates: readonly SearchCandidate[]) =>
  entityIds(candidates).map(Number).filter(Number.isInteger);

type SearchAuthorizer = (
  prisma: PrismaService,
  candidates: readonly SearchCandidate[],
  query: SearchQuery,
  access: SearchAccess,
) => Effect.Effect<SearchResult[], PrismaFindError>;

type SearchKindAccess = {
  filter: (
    prisma: PrismaService,
    access: SearchAccess,
  ) => Effect.Effect<SearchKindFilter | null, PrismaFindError>;
  authorize: SearchAuthorizer;
};

const searchKindAccess = <Where extends object>(spec: {
  where: (access: SearchAccess) => Where | null;
  ids: (
    prisma: PrismaService,
    where: Where,
  ) => Effect.Effect<readonly { id: string | number }[], PrismaFindError>;
  authorize: (
    prisma: PrismaService,
    where: Where,
    candidates: readonly SearchCandidate[],
    query: SearchQuery,
  ) => Effect.Effect<SearchResult[], PrismaFindError>;
}): SearchKindAccess => ({
  filter: (prisma, access) => {
    const where = spec.where(access);
    if (!where) {
      return Effect.succeed(null);
    }
    if (isEveryRow(where)) {
      return Effect.succeed({ isAll: true });
    }
    return spec.ids(prisma, where).pipe(
      Effect.map((rows) => ({
        isAll: false,
        ids: rows.map(({ id }) => String(id)),
      })),
    );
  },
  authorize: (prisma, candidates, query, access) => {
    const where = spec.where(access);
    return where
      ? spec.authorize(prisma, where, candidates, query)
      : Effect.succeed([]);
  },
});

const authorizeProjects = Effect.fn("authorizeProjectResults")(function* (
  prisma: PrismaService,
  where: ProjectWhereInput,
  candidates: readonly SearchCandidate[],
  query: SearchQuery,
) {
  const projects = yield* prisma.project.findMany({
    where: { AND: [where, { id: { in: entityIds(candidates) } }] },
    select: {
      id: true,
      name: true,
      stage: true,
      color: true,
      address: true,
      isDeleted: true,
    },
  });
  return matchRows(projects, candidates, query, projectResult);
});

const authorizeEmployees = Effect.fn("authorizeEmployeeResults")(function* (
  prisma: PrismaService,
  where: EmployeeWhereInput,
  candidates: readonly SearchCandidate[],
  query: SearchQuery,
) {
  const employees = yield* prisma.employee.findMany({
    where: { AND: [where, { id: { in: numericIds(candidates) } }] },
    select: {
      id: true,
      name: true,
      color: true,
      isDeleted: true,
      statut: { select: { description: true } },
    },
  });
  return matchRows(employees, candidates, query, employeeResult);
});

const authorizeAccounts = Effect.fn("authorizeAccountResults")(function* (
  prisma: PrismaService,
  where: UserWhereInput,
  candidates: readonly SearchCandidate[],
  query: SearchQuery,
) {
  const accounts = yield* prisma.user.findMany({
    where: { AND: [where, { id: { in: entityIds(candidates) } }] },
    select: { id: true, name: true, email: true, role: true, banned: true },
  });
  return matchRows(accounts, candidates, query, accountResult);
});

const authorizeTasks = Effect.fn("authorizeTaskResults")(function* (
  prisma: PrismaService,
  where: TaskWhereInput,
  candidates: readonly SearchCandidate[],
  query: SearchQuery,
) {
  const tasks = yield* prisma.task.findMany({
    where: { AND: [where, { id: { in: numericIds(candidates) } }] },
    select: { id: true, name: true, color: true, isDeleted: true },
  });
  return matchRows(tasks, candidates, query, taskResult);
});

const authorizeSubtasks = Effect.fn("authorizeSubtaskResults")(function* (
  prisma: PrismaService,
  where: SubtaskWhereInput,
  candidates: readonly SearchCandidate[],
  query: SearchQuery,
) {
  const subtasks = yield* prisma.subtask.findMany({
    where: { AND: [where, { id: { in: entityIds(candidates) } }] },
    select: { id: true, name: true, isDeleted: true },
  });
  return matchRows(subtasks, candidates, query, subtaskResult);
});

const ID_ONLY = { id: true } as const;

export const SEARCH_KIND_ACCESS: Record<SearchKind, SearchKindAccess> = {
  [SearchKind.projet]: searchKindAccess({
    where: SEARCH_WHERE[SearchKind.projet],
    ids: (prisma, where) => prisma.project.findMany({ where, select: ID_ONLY }),
    authorize: authorizeProjects,
  }),
  [SearchKind.employe]: searchKindAccess({
    where: SEARCH_WHERE[SearchKind.employe],
    ids: (prisma, where) =>
      prisma.employee.findMany({ where, select: ID_ONLY }),
    authorize: authorizeEmployees,
  }),
  [SearchKind.compte]: searchKindAccess({
    where: SEARCH_WHERE[SearchKind.compte],
    ids: (prisma, where) => prisma.user.findMany({ where, select: ID_ONLY }),
    authorize: authorizeAccounts,
  }),
  [SearchKind.tache]: searchKindAccess({
    where: SEARCH_WHERE[SearchKind.tache],
    ids: (prisma, where) => prisma.task.findMany({ where, select: ID_ONLY }),
    authorize: authorizeTasks,
  }),
  [SearchKind.sousTache]: searchKindAccess({
    where: SEARCH_WHERE[SearchKind.sousTache],
    ids: (prisma, where) => prisma.subtask.findMany({ where, select: ID_ONLY }),
    authorize: authorizeSubtasks,
  }),
};

export const getSearchFilters = Effect.fn("getSearchFilters")(function* (
  prisma: PrismaService,
  access: SearchAccess,
  scope: SearchKind | undefined,
) {
  const kinds = Object.values(SearchKind).filter(
    (kind) => scope === undefined || kind === scope,
  );
  const filters = yield* Effect.forEach(
    kinds,
    (kind) =>
      SEARCH_KIND_ACCESS[kind]
        .filter(prisma, access)
        .pipe(Effect.map((filter) => [kind, filter] as const)),
    { concurrency: "unbounded" },
  );
  const result: SearchKindFilters = Object.fromEntries(
    filters.flatMap(([kind, filter]) => (filter ? [[kind, filter]] : [])),
  );
  yield* Effect.annotateLogsScoped({
    searchFilterIds: Object.fromEntries(
      filters.flatMap(([kind, filter]) =>
        filter && !filter.isAll ? [[kind, filter.ids.length]] : [],
      ),
    ),
  });
  return result;
});

const authorizeCandidates = (
  prisma: PrismaService,
  candidates: readonly SearchCandidate[],
  query: SearchQuery,
  access: SearchAccess,
) =>
  Effect.forEach(
    Object.values(SearchKind),
    (kind) => {
      const ofKind = candidates.filter((candidate) => candidate.kind === kind);
      return ofKind.length === 0
        ? Effect.succeed({ kind, results: [], dropped: 0 })
        : SEARCH_KIND_ACCESS[kind]
            .authorize(prisma, ofKind, query, access)
            .pipe(
              Effect.map((results) => ({
                kind,
                results,
                dropped: ofKind.length - results.length,
              })),
            );
    },
    { concurrency: "unbounded" },
  );

export const getSearchAccess = Effect.fn("getSearchAccess")(function* (
  prisma: PrismaService,
  session: Pick<AppSession, "role" | "employeeId">,
) {
  const projects = yield* getProjectAccess(prisma, session);
  return searchAccess(session, projects);
});

const groupKey = ({ kind, isArchived }: SearchGroupKey) =>
  `${kind}:${isArchived}`;

const isInGroup =
  (group: SearchGroupKey) =>
  ({ kind, state }: Pick<SearchResult, "kind" | "state">) =>
    kind === group.kind &&
    (state === SEARCH_STATE.archived) === group.isArchived;

// Every candidate carries its retrieval's exact group total. The corrected
// retrieval leaves out what the original matched, so the two add up.
function groupTotals(
  candidates: readonly SearchCandidate[],
): SearchGroupTotal[] {
  const byRetrieval = new Map(
    candidates.map(({ kind, isArchived, isCorrected, total }) => [
      `${groupKey({ kind, isArchived })}:${isCorrected}`,
      { kind, isArchived, count: total },
    ]),
  );
  const totals = new Map<string, SearchGroupTotal>();
  for (const total of byRetrieval.values()) {
    const key = groupKey(total);
    totals.set(key, {
      ...total,
      count: (totals.get(key)?.count ?? 0) + total.count,
    });
  }
  return [...totals.values()];
}

const searchDatabase = Effect.fn("searchDatabase")(function* (
  query: SearchQuery,
  { prisma, access, scope, group }: DatabaseSearchContext,
) {
  const filters = yield* getSearchFilters(prisma, access, scope);
  const found = yield* retrieveCandidates(
    prisma,
    query,
    filters,
    SEARCH_CANDIDATES_PER_KIND,
    { uncapped: group },
  );
  // Uncapping a group only adds candidates past SEARCH_CANDIDATES_PER_KIND,
  // so it never changes this decision.
  const activeCount = found.filter(({ isArchived }) => !isArchived).length;
  const corrected =
    activeCount < SEARCH_TYPO_BELOW_RESULTS
      ? yield* correctedCandidates(prisma, query, filters, group)
      : { candidates: [], text: null };
  const candidates = [
    ...found.map((candidate) => ({ ...candidate, isCorrected: false })),
    ...corrected.candidates,
  ];
  yield* Effect.annotateLogsScoped({ searchCandidates: candidates.length });
  const authorized = yield* authorizeCandidates(
    prisma,
    candidates,
    query,
    access,
  );
  const results = authorized.flatMap(({ results }) => results);
  const dropped = Object.fromEntries(
    authorized.flatMap(({ kind, dropped }) =>
      dropped > 0 ? [[kind, dropped] as const] : [],
    ),
  );
  const correctedKeys = new Set(corrected.candidates.map(candidateKey));
  const isCorrected = ({ kind, id }: SearchResult) =>
    correctedKeys.has(candidateKey({ kind, entityId: id }));
  return {
    results,
    correction: results.some(isCorrected) ? corrected.text : null,
    totals: groupTotals(candidates),
    authorizationDropped: dropped,
  };
});

const databaseSearchProvider = {
  id: "database",
  kinds: Object.values(SearchKind),
  search: searchDatabase,
} satisfies SearchProvider<
  ReturnType<typeof searchDatabase>,
  DatabaseSearchContext
>;

const SERVER_SEARCH_PROVIDERS = [databaseSearchProvider];

const emptySearch = {
  body: {
    results: [],
    correction: null,
    totals: [],
  } satisfies SearchResponse,
  authorizationDropped: 0,
};

export const searchEffect = Effect.fn("search")(function* (
  prisma: PrismaService,
  params: SearchParams,
) {
  const session = yield* getActiveSession();
  const query = parseSearchQuery(params.q);
  yield* Effect.annotateLogsScoped({
    searchQuery: params.q,
    searchScope: params.scope ?? null,
    searchGroup: params.group
      ? groupKey({ kind: params.group, isArchived: params.archived ?? false })
      : null,
  });
  if (query.isCommandsOnly || query.tokens.length === 0) {
    return emptySearch;
  }
  const access = yield* getSearchAccess(prisma, session);
  const group = params.group && {
    kind: params.group,
    isArchived: params.archived ?? false,
  };
  const outputs = yield* Effect.forEach(
    SERVER_SEARCH_PROVIDERS,
    (provider) =>
      provider
        .search(query, { prisma, access, scope: params.scope, group })
        .pipe(
          Effect.timed,
          Effect.map(([duration, output]) => ({
            ...output,
            id: provider.id,
            durationMs: Duration.toMillis(duration),
          })),
        ),
    { concurrency: "unbounded" },
  );
  const ranked = rankResults(outputs.flatMap((output) => output.results));
  const results = group ? ranked.filter(isInGroup(group)) : capPerGroup(ranked);
  const totals = outputs.flatMap((output) => output.totals);
  const correction =
    outputs.find((output) => output.correction !== null)?.correction ?? null;
  const droppedByKind = Object.fromEntries(
    outputs.flatMap((output) => Object.entries(output.authorizationDropped)),
  );
  const authorizationDropped = Object.values(droppedByKind).reduce(
    (total, count) => total + count,
    0,
  );
  const archivedCount = totals
    .filter(({ isArchived }) => isArchived)
    .reduce((total, { count }) => total + count, 0);
  yield* Effect.annotateLogsScoped({
    searchResultCounts: Object.fromEntries(
      Object.entries(Object.groupBy(results, ({ kind }) => kind)).map(
        ([kind, items]) => [kind, items?.length ?? 0],
      ),
    ),
    searchProviderDurationsMs: Object.fromEntries(
      outputs.map(({ id, durationMs }) => [id, durationMs]),
    ),
    searchCorrection: correction,
    searchZeroResults: results.every(
      ({ state }) => state === SEARCH_STATE.archived,
    ),
    searchArchivedCount: archivedCount,
    searchAuthorizationDropped: authorizationDropped,
    searchAuthorizationDroppedByKind: droppedByKind,
  });
  return {
    body: { results, correction, totals } satisfies SearchResponse,
    authorizationDropped,
  };
});
