import { describe, expect, it } from "vitest";

import { NEW_ACCOUNT_PATH } from "@/constants/accounts";
import { CHANGE_PASSWORD_PATH, MANAGER_PATH } from "@/constants/auth";
import { NEW_CALENDAR_EVENT_PATH } from "@/constants/calendar";
import { NEW_PROJECT_PATH } from "@/constants/projects";
import { NEW_TASK_PATH, PUNCH_PATH } from "@/constants/punch";
import {
  CLIENT_SEARCH_KIND,
  SEARCH_MATCH_QUALITY,
  SEARCH_WEIGHTS,
} from "@/constants/search";
import { HOME_PATH } from "@/constants/tools";
import { TRELLO_PAGE_PATH } from "@/constants/trello";
import { Role } from "@/generated/prisma/enums";
import {
  commandEntries,
  commandsProvider,
  entryResults,
  pageEntries,
  pagesProvider,
} from "@/lib/search/providers";
import { parseSearchQuery } from "@/lib/search/query";

const hrefs = (entries: readonly { href: string }[]) =>
  entries.map(({ href }) => href);

describe("pageEntries", () => {
  it("gives the atelier role the home page and Punch only", () => {
    expect(hrefs(pageEntries(Role.atelier))).toEqual([HOME_PATH, PUNCH_PATH]);
  });

  it("hides manager pages from employees", () => {
    const employee = hrefs(pageEntries(Role.employee));
    expect(employee).not.toContain(MANAGER_PATH);
    expect(employee).not.toContain(TRELLO_PAGE_PATH);
  });

  it("lists each manager page once", () => {
    const manager = hrefs(pageEntries(Role.manager));
    expect(manager).toContain(MANAGER_PATH);
    expect(manager).toContain(TRELLO_PAGE_PATH);
    expect(new Set(manager).size).toBe(manager.length);
  });
});

describe("commandEntries", () => {
  it("keeps commands to the roles allowed to use them", () => {
    expect(hrefs(commandEntries(Role.atelier))).toEqual([CHANGE_PASSWORD_PATH]);
    expect(hrefs(commandEntries(Role.employee))).toEqual([
      NEW_CALENDAR_EVENT_PATH,
      NEW_PROJECT_PATH,
      CHANGE_PASSWORD_PATH,
    ]);
    expect(hrefs(commandEntries(Role.manager))).toEqual(
      expect.arrayContaining([NEW_ACCOUNT_PATH, NEW_TASK_PATH]),
    );
  });
});

describe("entryResults", () => {
  const entries = [
    {
      id: "a",
      title: "Nouvel événement",
      icon: "➕",
      href: "/a",
      keywords: ["ajouter"],
    },
    {
      id: "b",
      title: "Feuilles de temps",
      icon: "🕒",
      href: "/b",
      description: "Le temps de chaque employé",
    },
  ];

  it("lists every entry for an empty query", () => {
    expect(
      entryResults(entries, parseSearchQuery(""), CLIENT_SEARCH_KIND.page),
    ).toHaveLength(2);
  });

  it("matches titles, descriptions and keywords, accents aside", () => {
    const titles = (query: string) =>
      entryResults(
        entries,
        parseSearchQuery(query),
        CLIENT_SEARCH_KIND.page,
      ).map(({ title }) => title);
    expect(titles("evene")).toEqual(["Nouvel événement"]);
    expect(titles("ajout")).toEqual(["Nouvel événement"]);
    expect(titles("employe")).toEqual(["Feuilles de temps"]);
    expect(titles("zzz")).toEqual([]);
  });

  it("builds an open action and scores title matches above keyword matches", () => {
    const [byTitle] = entryResults(
      entries,
      parseSearchQuery("nouvel"),
      CLIENT_SEARCH_KIND.commande,
    );
    const [byKeyword] = entryResults(
      entries,
      parseSearchQuery("ajouter "),
      CLIENT_SEARCH_KIND.commande,
    );
    expect(byTitle).toMatchObject({
      kind: CLIENT_SEARCH_KIND.commande,
      group: CLIENT_SEARCH_KIND.commande,
      href: "/a",
      actions: [{ href: "/a" }],
      score:
        SEARCH_WEIGHTS.match[SEARCH_MATCH_QUALITY.prefix] +
        SEARCH_WEIGHTS.kind.commande,
    });
    expect(byKeyword.score).toBeLessThan(byTitle.score);
  });
});

describe("client providers", () => {
  const context = { role: Role.manager };

  it("show only commands after a slash", () => {
    const query = parseSearchQuery("/");
    expect(pagesProvider.search(query, context)).toEqual([]);
    expect(commandsProvider.search(query, context).length).toBeGreaterThan(0);
  });
});
