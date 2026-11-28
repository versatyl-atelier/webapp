import { describe, expect, it } from "vitest";

import { NEW_ACCOUNT_LABEL } from "@/constants/accounts";
import { CHANGE_PASSWORD_LABEL } from "@/constants/auth";
import { NEW_EVENT_LABEL } from "@/constants/calendar";
import { NEW_PROJECT_LABEL } from "@/constants/projects";
import { NEW_SUBTASK_LABEL, NEW_TASK_LABEL } from "@/constants/tasks";
import {
  CLIENT_SEARCH_KIND,
  SEARCH_GROUP_LABELS,
  SEARCH_KIND_WORDS,
} from "@/constants/search";
import { ProjectStage, Role, SearchKind } from "@/generated/prisma/enums";
import { CLIENT_SEARCH_PROVIDERS } from "@/lib/search/providers";
import { parseSearchQuery, searchTokens } from "@/lib/search/query";
import { containsTokens, groupResults } from "@/lib/search/ranking";
import {
  accountResult,
  employeeResult,
  projectResult,
  subtaskResult,
  taskResult,
  type SearchableProjectRow,
} from "@/lib/search/results";
import type {
  SearchCandidate,
  SearchQuery,
  SearchResult,
} from "@/schemas/search.schemas";

const RETRIEVAL_RANK = 0.5;
const KIND_WORDS = Object.values(SEARCH_KIND_WORDS).flat();

const project = (
  id: string,
  name: string,
  stage: ProjectStage | null,
  extra: Partial<SearchableProjectRow> = {},
): SearchableProjectRow => ({
  id,
  name,
  stage,
  color: "#4CAF50",
  address: "",
  isDeleted: false,
  ...extra,
});

const PROJECTS: SearchableProjectRow[] = [
  project("1", "SAXBY - Cuisine", ProjectStage.production),
  project("2", "C: SAXBY - SDB 1", null),
  project("3", "Saxby Lefebvre - Walk-in", ProjectStage.venteDesign, {
    isDeleted: true,
  }),
  project(
    "4",
    "TREMBLAY Julie (LS: mars) - cuisine, pantry",
    ProjectStage.venteDesign,
  ),
  project("5", "Cuisine Robert", ProjectStage.planification),
  project("6", "Dubé-Ménard - Bibliothèque salon", ProjectStage.termine),
  project("7", "Gagnon - Cuisine", ProjectStage.production, {
    isDeleted: true,
  }),
  project("8", "Gagnon - Cuisine phase 2", ProjectStage.production),
  project("9", "F: Maison sur le Lac - SDB 2 (SS)", ProjectStage.production, {
    address: "12 chemin du Lac, Lac-Brome",
  }),
  project("10", "Atelier Punch-Out - Comptoir", ProjectStage.planification),
];

type GoldenDocument = {
  kind: SearchKind;
  id: string;
  title: string;
  body: string;
  result: (candidate: SearchCandidate, query: SearchQuery) => SearchResult;
};

const DOCUMENTS: GoldenDocument[] = [
  ...PROJECTS.map((row) => ({
    kind: SearchKind.projet,
    id: row.id,
    title: row.name,
    body: [row.address, row.stage ?? ""].join(" "),
    result: (candidate: SearchCandidate, query: SearchQuery) =>
      projectResult(row, candidate, query),
  })),
  {
    kind: SearchKind.employe,
    id: "1",
    title: "Julie Tremblay",
    body: "",
    result: (candidate, query) =>
      employeeResult(
        {
          id: 1,
          name: "Julie Tremblay",
          color: "#4A90D9",
          isDeleted: false,
          statut: null,
        },
        candidate,
        query,
      ),
  },
  {
    kind: SearchKind.compte,
    id: "u1",
    title: "Bureau Admin",
    body: "bureau.admin@exemple.com",
    result: (candidate, query) =>
      accountResult(
        {
          id: "u1",
          name: "Bureau Admin",
          email: "bureau.admin@exemple.com",
          role: Role.manager,
          banned: false,
        },
        candidate,
        query,
      ),
  },
  {
    kind: SearchKind.tache,
    id: "1",
    title: "Dîner",
    body: "",
    result: (candidate, query) =>
      taskResult(
        { id: 1, name: "Dîner", color: "#3498db", isDeleted: false },
        candidate,
        query,
      ),
  },
  {
    kind: SearchKind.sousTache,
    id: "s1",
    title: "Sablage",
    body: "",
    result: (candidate, query) =>
      subtaskResult(
        { id: "s1", name: "Sablage", isDeleted: false },
        candidate,
        query,
      ),
  },
];

function retrieve(raw: string): (SearchCandidate & GoldenDocument)[] {
  const query = parseSearchQuery(raw);
  return DOCUMENTS.flatMap((document) => {
    const title = searchTokens(document.title);
    const body = searchTokens([document.body, ...KIND_WORDS].join(" "));
    if (!containsTokens([...title, ...body], query.tokens)) {
      return [];
    }
    const titleTokens = query.tokens.filter(
      (token) => !KIND_WORDS.includes(token),
    );
    return [
      {
        ...document,
        entityId: document.id,
        rank: RETRIEVAL_RANK,
        inTitle: containsTokens(title, titleTokens),
        isArchived: false,
        total: 1,
        isCorrected: false,
      },
    ];
  });
}

function search(raw: string, role: Role = Role.manager) {
  const query = parseSearchQuery(raw);
  const local = CLIENT_SEARCH_PROVIDERS.flatMap((provider) =>
    provider.search(query, { role }),
  );
  const remote =
    query.isCommandsOnly || query.tokens.length === 0
      ? []
      : retrieve(raw).map((candidate) => candidate.result(candidate, query));
  return groupResults([...local, ...remote]);
}

const top = (raw: string, role?: Role) => search(raw, role)[0]?.items[0]?.title;

const GOLDEN: [query: string, expected: string][] = [
  ["saxby", "SAXBY - Cuisine"],
  ["saxby cuisine", "SAXBY - Cuisine"],
  ["SAXBY - cui", "SAXBY - Cuisine"],
  ["cuisine", "Cuisine Robert"],
  ["gagnon cuisine", "Gagnon - Cuisine phase 2"],
  ["bibliotheque", "Dubé-Ménard - Bibliothèque salon"],
  ["sdb", "C: SAXBY - SDB 1"],
  ["brome", "F: Maison sur le Lac - SDB 2 (SS)"],
  ["projet saxby", "SAXBY - Cuisine"],
  ["punch", "Punch"],
  ["nouvel", NEW_EVENT_LABEL],
  ["nouveau projet", NEW_PROJECT_LABEL],
  ["nouvelle tache", NEW_TASK_LABEL],
  ["nouvelle sous tache", NEW_SUBTASK_LABEL],
  ["ajouter compte", NEW_ACCOUNT_LABEL],
  ["julie", "Julie Tremblay"],
  ["diner", "Dîner"],
  ["sablage", "Sablage"],
  ["bureau.admin@", "Bureau Admin"],
  ["admin@exemple", "Bureau Admin"],
  ["mot de passe", CHANGE_PASSWORD_LABEL],
];

describe("golden queries", () => {
  it.each(GOLDEN)("%s → %s", (query, expected) => {
    expect(top(query)).toBe(expected);
  });

  it("puts the archived exact match below the active one", () => {
    const titles = search("gagnon cuisine")[0]?.items.map(({ title }) => title);
    expect(titles).toEqual(["Gagnon - Cuisine phase 2", "Gagnon - Cuisine"]);
  });

  it("shows commands then pages when the query is empty", () => {
    expect(search("").map(({ label }) => label)).toEqual([
      SEARCH_GROUP_LABELS[CLIENT_SEARCH_KIND.commande],
      SEARCH_GROUP_LABELS[CLIENT_SEARCH_KIND.page],
    ]);
  });

  it("lists commands only after a slash", () => {
    expect(search("/").map(({ kind }) => kind)).toEqual([
      CLIENT_SEARCH_KIND.commande,
    ]);
    expect(top("/mot")).toBe(CHANGE_PASSWORD_LABEL);
  });

  it("doesn't offer the atelier role commands it can't use", () => {
    expect(top("nouvel", Role.atelier)).toBeUndefined();
  });
});
