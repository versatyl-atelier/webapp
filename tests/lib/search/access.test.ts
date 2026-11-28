import { describe, expect, it } from "vitest";

import { ProjectStage, Role, SearchKind } from "@/generated/prisma/enums";
import {
  isEveryRow,
  SEARCH_WHERE,
  searchAccess,
  searchFiltersSql,
} from "@/lib/search/access";
import type { SearchAccess } from "@/schemas/search.schemas";

const manager = searchAccess(
  { role: Role.manager, employeeId: null },
  { isAll: true },
);
const employee = searchAccess(
  { role: Role.employee, employeeId: 7 },
  { isAll: false, stages: [ProjectStage.production] },
);
const atelier = searchAccess({ role: Role.atelier, employeeId: null }, null);

const visibleKinds = (access: SearchAccess) =>
  Object.values(SearchKind).filter(
    (kind) => SEARCH_WHERE[kind](access) !== null,
  );

describe("SEARCH_WHERE", () => {
  it("lets a manager see every kind", () => {
    expect(visibleKinds(manager)).toEqual(Object.values(SearchKind));
  });

  it("limits an employee to their projects and themselves", () => {
    expect(visibleKinds(employee)).toEqual([
      SearchKind.projet,
      SearchKind.employe,
    ]);
    expect(SEARCH_WHERE[SearchKind.employe](employee)).toEqual({ id: 7 });
    expect(SEARCH_WHERE[SearchKind.projet](employee)).toEqual({
      stage: { in: [ProjectStage.production] },
    });
  });

  it("gives the atelier every employee but no project", () => {
    expect(visibleKinds(atelier)).toEqual([SearchKind.employe]);
    expect(SEARCH_WHERE[SearchKind.employe](atelier)).toEqual({});
  });

  it("hides accounts of archived employees", () => {
    const where = SEARCH_WHERE[SearchKind.compte](manager);
    expect(where && isEveryRow(where)).toBe(false);
  });
});

describe("searchFiltersSql", () => {
  it("returns nothing when no kind is visible", () => {
    expect(searchFiltersSql({})).toBeNull();
    expect(
      searchFiltersSql({ [SearchKind.projet]: { isAll: false, ids: [] } }),
    ).toBeNull();
  });

  it("keeps every row of an unrestricted kind", () => {
    const sql = searchFiltersSql({ [SearchKind.tache]: { isAll: true } });
    expect(sql?.sql).not.toContain("ANY");
    expect(sql?.values).toEqual([SearchKind.tache]);
  });

  it("restricts a kind to its allowed ids", () => {
    const sql = searchFiltersSql({
      [SearchKind.projet]: { isAll: false, ids: ["a", "b"] },
      [SearchKind.employe]: { isAll: true },
    });
    expect(sql?.values).toEqual([
      SearchKind.projet,
      ["a", "b"],
      SearchKind.employe,
    ]);
  });

  it("keeps archived items, which the palette shows in their own section", () => {
    expect(
      searchFiltersSql({ [SearchKind.projet]: { isAll: true } })?.sql,
    ).not.toContain(`"isArchived"`);
  });
});
