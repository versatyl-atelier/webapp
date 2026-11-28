import { Prisma } from "@/generated/prisma/client";
import { Role, SearchKind } from "@/generated/prisma/enums";
import type {
  EmployeeWhereInput,
  ProjectWhereInput,
  SubtaskWhereInput,
  TaskWhereInput,
  UserWhereInput,
} from "@/generated/prisma/models";
import {
  employeeAccessWhere,
  hasRole,
  projectAccessWhere,
  type ProjectAccess,
} from "@/lib/permissions";
import type { AppSession } from "@/schemas/auth.schemas";
import type {
  SearchAccess,
  SearchKindFilter,
  SearchKindFilters,
} from "@/schemas/search.schemas";

export function searchAccess(
  session: Pick<AppSession, "role" | "employeeId">,
  projects: ProjectAccess | null,
): SearchAccess {
  return { role: session.role, employeeId: session.employeeId, projects };
}

const isManager = ({ role }: SearchAccess) => hasRole(role, Role.manager);

export const SEARCH_WHERE = {
  [SearchKind.projet]: ({ projects }: SearchAccess): ProjectWhereInput | null =>
    projectAccessWhere(projects),
  [SearchKind.employe]: (access: SearchAccess): EmployeeWhereInput | null =>
    employeeAccessWhere(access),
  [SearchKind.compte]: (access: SearchAccess): UserWhereInput | null =>
    isManager(access)
      ? { OR: [{ employeeId: null }, { employee: { isDeleted: false } }] }
      : null,
  [SearchKind.tache]: (access: SearchAccess): TaskWhereInput | null =>
    isManager(access) ? {} : null,
  [SearchKind.sousTache]: (access: SearchAccess): SubtaskWhereInput | null =>
    isManager(access) ? {} : null,
} satisfies Record<SearchKind, (access: SearchAccess) => object | null>;

export const isEveryRow = (where: object) => Object.keys(where).length === 0;

const kindFilterSql = (kind: SearchKind, filter: SearchKindFilter) =>
  filter.isAll
    ? Prisma.sql`d.kind = ${kind}::"SearchKind"`
    : Prisma.sql`(d.kind = ${kind}::"SearchKind" AND d."entityId" = ANY (${[...filter.ids]}::text[]))`;

export function searchFiltersSql(
  filters: SearchKindFilters,
): Prisma.Sql | null {
  const kinds = Object.values(SearchKind).flatMap((kind) => {
    const filter = filters[kind];
    return filter && (filter.isAll || filter.ids.length > 0)
      ? [kindFilterSql(kind, filter)]
      : [];
  });
  return kinds.length === 0
    ? null
    : Prisma.sql`(${Prisma.join(kinds, " OR ")})`;
}
