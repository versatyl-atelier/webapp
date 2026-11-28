import { Effect, Schema, type Scope } from "effect";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  SEARCH_CANDIDATES_PER_KIND,
  SEARCH_RESULTS_PER_GROUP,
  SEARCH_STATE,
} from "@/constants/search";
import { PrismaService } from "@/generated/effect-prisma";
import { Prisma } from "@/generated/prisma/client";
import { Role, SearchKind } from "@/generated/prisma/enums";
import type { AppSession } from "@/schemas/auth.schemas";
import type {
  SearchAccess,
  SearchGroupKey,
  SearchGroupTotal,
  SearchResult,
} from "@/schemas/search.schemas";

const getSession = vi.fn<() => Promise<AppSession | null>>();

vi.mock("@/lib/session", () => ({ getSession: () => getSession() }));
vi.mock("@/lib/auth", () => ({ auth: {} }));

const { getProjectAccess } = await import("@/effects/projects");
const {
  getSearchFilters,
  retrieveCandidates,
  SEARCH_KIND_ACCESS,
  searchEffect,
} = await import("@/effects/search");
const { searchAccess, searchFiltersSql } = await import("@/lib/search/access");
const { parseSearchQuery } = await import("@/lib/search/query");
const { default: prismaClient, PrismaLayer } = await import("@/lib/prisma");

const LETTERS = [..."abcdefghijklmnopqrstuvwxyz"];
const UNLIMITED = 1_000_000;
const MISSING_EMPLOYEE_ID = -1;

type Fixture = { label: string; session: AppSession; access: SearchAccess };

const run = <A, E>(effect: Effect.Effect<A, E, PrismaService | Scope.Scope>) =>
  Effect.runPromise(Effect.scoped(effect).pipe(Effect.provide(PrismaLayer)));

const IdRowsSchema = Schema.Array(Schema.Struct({ entityId: Schema.String }));

const sorted = (ids: Iterable<string>) => [...ids].sort();

function session(
  label: string,
  role: Role,
  employeeId: number | null,
): AppSession {
  return {
    userId: `test-${label}`,
    name: label,
    role,
    employeeId,
    mustChangePassword: false,
  };
}

async function loadSessions(): Promise<AppSession[]> {
  const employees = await prismaClient.employee.findMany({
    distinct: ["statutId"],
    orderBy: [{ statutId: "asc" }, { id: "asc" }],
    select: { id: true, statut: { select: { description: true } } },
  });
  return [
    session("manager", Role.manager, null),
    session("atelier", Role.atelier, null),
    session("employe-sans-fiche", Role.employee, MISSING_EMPLOYEE_ID),
    ...employees.map(({ id, statut }) =>
      session(
        `employe-${statut?.description ?? "sans-statut"}`,
        Role.employee,
        id,
      ),
    ),
  ];
}

const fixtures: Fixture[] = [];

beforeAll(async () => {
  for (const each of await loadSessions()) {
    const projects = await run(
      Effect.gen(function* () {
        return yield* getProjectAccess(yield* PrismaService, each);
      }),
    );
    fixtures.push({
      label: each.name,
      session: each,
      access: searchAccess(each, projects),
    });
  }
});

afterAll(async () => {
  await prismaClient.$disconnect();
});

const visibleIds = (access: SearchAccess, kind: SearchKind) =>
  run(
    Effect.gen(function* () {
      const prisma = yield* PrismaService;
      const filters = yield* getSearchFilters(prisma, access, kind);
      const filter = searchFiltersSql(filters) ?? Prisma.sql`FALSE`;
      const rows = yield* prisma.$queryRaw(
        Prisma.sql`SELECT d."entityId" FROM "searchDocuments" d WHERE ${filter}`,
      );
      return new Set(
        (yield* Schema.decodeUnknown(IdRowsSchema)(rows)).map(
          ({ entityId }) => entityId,
        ),
      );
    }),
  );

const authorizedIds = (access: SearchAccess, kind: SearchKind) =>
  run(
    Effect.gen(function* () {
      const prisma = yield* PrismaService;
      const documents = yield* prisma.searchDocument.findMany({
        where: { kind },
        select: { entityId: true, isArchived: true },
      });
      const candidates = documents.map(({ entityId, isArchived }) => ({
        kind,
        entityId,
        rank: 0,
        inTitle: false,
        isArchived,
        total: documents.length,
        isCorrected: false,
      }));
      const results = yield* SEARCH_KIND_ACCESS[kind].authorize(
        prisma,
        candidates,
        parseSearchQuery(kind),
        access,
      );
      return new Set(results.map(({ id }) => id));
    }),
  );

const retrieve = (access: SearchAccess, letter: string, perKind: number) =>
  run(
    Effect.gen(function* () {
      const prisma = yield* PrismaService;
      return yield* retrieveCandidates(
        prisma,
        parseSearchQuery(letter),
        yield* getSearchFilters(prisma, access, undefined),
        perKind,
      );
    }),
  );

const groupId = ({ kind, isArchived }: SearchGroupKey) =>
  `${kind}:${isArchived}`;

function totalsOf(candidates: readonly SearchGroupKey[]): SearchGroupTotal[] {
  const counts = Map.groupBy(candidates, groupId);
  return [...counts.values()].map(([{ kind, isArchived }, ...rest]) => ({
    kind,
    isArchived,
    count: rest.length + 1,
  }));
}

const sortedTotals = (totals: readonly SearchGroupTotal[]) =>
  [...totals].sort((a, b) => groupId(a).localeCompare(groupId(b)));

describe("search access", () => {
  it("indexes something to check", async () => {
    expect(await prismaClient.searchDocument.count()).toBeGreaterThan(0);
    expect(fixtures.length).toBeGreaterThan(0);
  });

  it("ignores terms that have no lexeme instead of failing", async () => {
    const [{ access }] = fixtures;
    expect(await retrieve(access, "²", UNLIMITED)).toEqual([]);
    expect(await retrieve(access, "² les", UNLIMITED)).toEqual(
      await retrieve(access, "les", UNLIMITED),
    );
  });

  it("retrieves exactly what the authorizers keep, for every role and kind", async () => {
    for (const { label, access } of fixtures) {
      for (const kind of Object.values(SearchKind)) {
        const [sql, prisma] = await Promise.all([
          visibleIds(access, kind),
          authorizedIds(access, kind),
        ]);
        expect(sorted(sql), `${label} · ${kind}`).toEqual(sorted(prisma));
      }
    }
  });

  it("keeps the best candidates of each kind and state, up to the limit", async () => {
    for (const { label, access } of fixtures) {
      for (const letter of LETTERS) {
        const [limited, unlimited] = await Promise.all([
          retrieve(access, letter, SEARCH_CANDIDATES_PER_KIND),
          retrieve(access, letter, UNLIMITED),
        ]);
        for (const kind of Object.values(SearchKind)) {
          const visible = await visibleIds(access, kind);
          for (const isArchived of [false, true]) {
            const context = `${label} · « ${letter} » · ${kind} · archived ${isArchived}`;
            const inPartition = (candidate: (typeof limited)[number]) =>
              candidate.kind === kind && candidate.isArchived === isArchived;
            const all = unlimited.filter(inPartition);
            const kept = limited.filter(inPartition);
            expect(
              all.every(({ entityId }) => visible.has(entityId)),
              context,
            ).toBe(true);
            expect(
              kept.every(({ total }) => total === all.length),
              context,
            ).toBe(true);
            expect(kept.length, context).toBe(
              Math.min(SEARCH_CANDIDATES_PER_KIND, all.length),
            );
            const keptIds = new Set(kept.map(({ entityId }) => entityId));
            const lowestKept = Math.min(...kept.map(({ rank }) => rank));
            expect(
              all.every(
                ({ entityId, rank }) =>
                  keptIds.has(entityId) || rank <= lowestKept,
              ),
              context,
            ).toBe(true);
          }
        }
      }
    }
  });

  it("returns only authorized results and counts archived ones, with nothing dropped", async () => {
    for (const { label, session: active, access } of fixtures) {
      getSession.mockResolvedValue(active);
      const visible = new Map(
        await Promise.all(
          Object.values(SearchKind).map(
            async (kind) => [kind, await visibleIds(access, kind)] as const,
          ),
        ),
      );
      for (const letter of LETTERS) {
        const [{ body, authorizationDropped }, all] = await Promise.all([
          run(
            Effect.gen(function* () {
              return yield* searchEffect(yield* PrismaService, { q: letter });
            }),
          ),
          retrieve(access, letter, UNLIMITED),
        ]);
        const context = `${label} · « ${letter} »`;
        expect(authorizationDropped, context).toBe(0);
        expect(sortedTotals(body.totals), context).toEqual(
          sortedTotals(totalsOf(all)),
        );
        for (const { kind, id, state } of body.results) {
          expect(
            visible.get(kind as SearchKind)?.has(id),
            `${context} · ${kind}:${id}`,
          ).toBe(true);
          const candidate = all.find(
            (each) => each.kind === kind && each.entityId === id,
          );
          expect(state === SEARCH_STATE.archived, `${context} · ${id}`).toBe(
            candidate?.isArchived,
          );
        }
      }
    }
  });

  it("returns every result of a group on request, including the first ones", async () => {
    for (const { label, session: active } of fixtures) {
      getSession.mockResolvedValue(active);
      for (const letter of LETTERS) {
        const search = (group?: SearchGroupKey) =>
          run(
            Effect.gen(function* () {
              return yield* searchEffect(yield* PrismaService, {
                q: letter,
                ...(group && {
                  group: group.kind,
                  archived: group.isArchived,
                }),
              });
            }),
          );
        const { body } = await search();
        const large = body.totals.filter(
          ({ count }) => count > SEARCH_RESULTS_PER_GROUP,
        );
        for (const group of large) {
          const context = `${label} · « ${letter} » · ${groupId(group)}`;
          const inGroup = ({ kind, state }: SearchResult) =>
            kind === group.kind &&
            (state === SEARCH_STATE.archived) === group.isArchived;
          const first = body.results.filter(inGroup);
          const { body: expanded } = await search(group);
          expect(first, context).toHaveLength(SEARCH_RESULTS_PER_GROUP);
          expect(expanded.results.every(inGroup), context).toBe(true);
          expect(expanded.results, context).toHaveLength(group.count);
          const expandedIds = new Set(expanded.results.map(({ id }) => id));
          expect(
            first.every(({ id }) => expandedIds.has(id)),
            context,
          ).toBe(true);
        }
      }
    }
  });

  it("counts corrected results once, on top of the original ones", async () => {
    const [{ session: active, access }] = fixtures;
    getSession.mockResolvedValue(active);
    const words = await prismaClient.searchWord.findMany({
      orderBy: { word: "asc" },
      take: 200,
    });
    let corrected = 0;
    for (const { word } of words.filter(({ word }) => word.length >= 7)) {
      const q = `${word.slice(0, -1)}x`;
      const { body } = await run(
        Effect.gen(function* () {
          return yield* searchEffect(yield* PrismaService, { q });
        }),
      );
      if (!body.correction) {
        continue;
      }
      corrected += 1;
      const [original, fixed] = await Promise.all([
        retrieve(access, q, UNLIMITED),
        retrieve(access, body.correction, UNLIMITED),
      ]);
      const union = new Map(
        [...original, ...fixed].map((each) => [
          `${each.kind}:${each.entityId}`,
          each,
        ]),
      );
      expect(sortedTotals(body.totals), q).toEqual(
        sortedTotals(totalsOf([...union.values()])),
      );
    }
    expect(corrected).toBeGreaterThan(0);
  });
});
