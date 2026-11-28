import { describe, expect, it } from "vitest";

import { ARCHIVED_PROJECT_LABEL } from "@/constants/projectHome";
import { PROJECT_STAGE_LABELS } from "@/constants/projects";
import {
  SEARCH_ARCHIVED_LABEL,
  SEARCH_DELETED_LABEL,
  SEARCH_STATE,
  SEARCH_SUBTITLE_SEPARATOR,
} from "@/constants/search";
import { ProjectStage, Role, SearchKind } from "@/generated/prisma/enums";
import { ROLE_LABELS } from "@/constants/auth";
import {
  accountPath,
  employeePath,
  projectPath,
  subtaskPath,
  taskPath,
} from "@/lib/paths";
import { parseSearchQuery } from "@/lib/search/query";
import {
  accountResult,
  employeeResult,
  projectResult,
  subtaskResult,
  taskResult,
  type SearchableProjectRow,
} from "@/lib/search/results";

const project: SearchableProjectRow = {
  id: "p1",
  name: "SAXBY - Cuisine",
  stage: ProjectStage.production,
  color: "#123456",
  address: " 12 rue Fictive ",
  isDeleted: false,
};
const candidate = {
  kind: SearchKind.projet,
  entityId: "p1",
  rank: 0.5,
  inTitle: true,
  isArchived: false,
  total: 1,
  isCorrected: false,
};
const query = parseSearchQuery("saxby");

describe("projectResult", () => {
  it("links to the project with its stage and address", () => {
    expect(projectResult(project, candidate, query)).toMatchObject({
      kind: SearchKind.projet,
      group: SearchKind.projet,
      id: "p1",
      title: "SAXBY - Cuisine",
      subtitle: `${PROJECT_STAGE_LABELS.production}${SEARCH_SUBTITLE_SEPARATOR}12 rue Fictive`,
      href: projectPath("p1"),
      color: "#123456",
      actions: [{ href: projectPath("p1") }],
    });
  });

  it("has no subtitle or badges when there is nothing to show", () => {
    const result = projectResult(
      { ...project, stage: null, address: "" },
      candidate,
      query,
    );
    expect(result.subtitle).toBeUndefined();
    expect(result.badges).toBeUndefined();
  });

  it("badges and demotes archived and done projects", () => {
    const active = projectResult(project, candidate, query);
    const archived = projectResult(
      { ...project, isDeleted: true, stage: ProjectStage.termine },
      candidate,
      query,
    );
    expect(archived.badges).toEqual([
      ARCHIVED_PROJECT_LABEL,
      PROJECT_STAGE_LABELS.termine,
    ]);
    expect(archived.subtitle).toBe("12 rue Fictive");
    expect(archived.score).toBeLessThan(active.score);
  });
});

describe("other kinds", () => {
  it("link employees to their timesheet with their statut", () => {
    expect(
      employeeResult(
        {
          id: 7,
          name: "Julie",
          color: "#123456",
          isDeleted: false,
          statut: { description: "Atelier" },
        },
        { ...candidate, kind: SearchKind.employe, entityId: "7" },
        query,
      ),
    ).toMatchObject({
      kind: SearchKind.employe,
      id: "7",
      subtitle: "Atelier",
      href: employeePath(7),
      color: "#123456",
    });
  });

  it("link accounts to Comptes with their e-mail and role", () => {
    expect(
      accountResult(
        {
          id: "u1",
          name: "Julie",
          email: "j@x.ca",
          role: Role.manager,
          banned: false,
        },
        { ...candidate, kind: SearchKind.compte, entityId: "u1" },
        query,
      ),
    ).toMatchObject({
      kind: SearchKind.compte,
      subtitle: `j@x.ca${SEARCH_SUBTITLE_SEPARATOR}${ROLE_LABELS.manager}`,
      href: accountPath("u1"),
    });
  });

  it("link tasks and subtasks to their edit dialog", () => {
    expect(
      taskResult(
        { id: 3, name: "Dîner", color: "#3498db", isDeleted: false },
        { ...candidate, kind: SearchKind.tache, entityId: "3" },
        query,
      ).href,
    ).toBe(taskPath(3));
    expect(
      subtaskResult(
        { id: "s1", name: "Sablage", isDeleted: false },
        { ...candidate, kind: SearchKind.sousTache, entityId: "s1" },
        query,
      ).href,
    ).toBe(subtaskPath("s1"));
  });

  it("badge and demote archived employees, banned accounts and deleted tasks", () => {
    const employee = employeeResult(
      {
        id: 7,
        name: "Julie",
        color: "#123456",
        isDeleted: true,
        statut: null,
      },
      { ...candidate, kind: SearchKind.employe, entityId: "7" },
      query,
    );
    const account = accountResult(
      { id: "u1", name: "Julie", email: "j@x.ca", role: null, banned: true },
      { ...candidate, kind: SearchKind.compte, entityId: "u1" },
      query,
    );
    const task = taskResult(
      { id: 3, name: "Julie", color: "#3498db", isDeleted: true },
      { ...candidate, kind: SearchKind.tache, entityId: "3" },
      query,
    );
    const subtask = subtaskResult(
      { id: "s1", name: "Julie", isDeleted: true },
      { ...candidate, kind: SearchKind.sousTache, entityId: "s1" },
      query,
    );
    const active = taskResult(
      { id: 4, name: "Julie", color: "#3498db", isDeleted: false },
      { ...candidate, kind: SearchKind.tache, entityId: "4" },
      query,
    );
    expect(employee.badges).toEqual([SEARCH_ARCHIVED_LABEL]);
    expect(account.badges).toEqual([SEARCH_ARCHIVED_LABEL]);
    expect(task.badges).toEqual([SEARCH_DELETED_LABEL]);
    expect(subtask.badges).toEqual([SEARCH_DELETED_LABEL]);
    expect(active.badges).toBeUndefined();
    expect(task.score).toBeLessThan(active.score);
    expect(task.state).toBe(SEARCH_STATE.archived);
    expect(active.state).toBeUndefined();
  });
});
