import {
  CLIENT_SEARCH_KIND,
  SEARCH_COMMANDS,
  SEARCH_HOME_ICON,
  SEARCH_OPEN_ACTION,
  type ClientSearchKind,
} from "@/constants/search";
import { HOME_LABEL, HOME_PATH, MANAGER_NAV_ITEMS } from "@/constants/tools";
import { Role } from "@/generated/prisma/enums";
import { hasRole } from "@/lib/permissions";
import {
  containsTokens,
  matchQuality,
  searchScore,
} from "@/lib/search/ranking";
import { searchTokens } from "@/lib/search/query";
import { punchToolsForRole, toolsForRole } from "@/lib/tools";
import type {
  SearchProvider,
  SearchQuery,
  SearchResult,
} from "@/schemas/search.schemas";

export type SearchEntry = {
  id: string;
  title: string;
  icon: string;
  href: string;
  description?: string;
  keywords?: readonly string[];
};

export function pageEntries(role: Role): SearchEntry[] {
  const pages: Omit<SearchEntry, "id">[] = [
    { href: HOME_PATH, icon: SEARCH_HOME_ICON, title: HOME_LABEL },
    ...toolsForRole(role),
    ...punchToolsForRole(role),
    ...(role === Role.manager ? MANAGER_NAV_ITEMS : []),
  ].map(({ href, icon, title, ...rest }) => ({
    href,
    icon,
    title,
    description: "description" in rest ? rest.description : undefined,
  }));
  return pages
    .filter(
      (page, index) =>
        pages.findIndex(({ href }) => href === page.href) === index,
    )
    .map((page) => ({ id: page.href, ...page }));
}

export function commandEntries(role: Role): SearchEntry[] {
  return SEARCH_COMMANDS.filter((command) => hasRole(role, command.role));
}

export function entryResults(
  entries: readonly SearchEntry[],
  query: SearchQuery,
  kind: ClientSearchKind,
): SearchResult[] {
  return entries.flatMap((entry) => {
    const titleWords = searchTokens(entry.title);
    const words = searchTokens(
      [entry.title, entry.description, ...(entry.keywords ?? [])].join(" "),
    );
    if (!containsTokens(words, query.tokens)) {
      return [];
    }
    const quality = matchQuality(entry.title, query, {
      inTitle: containsTokens(titleWords, query.tokens),
      isCorrected: false,
    });
    return [
      {
        kind,
        id: entry.id,
        title: entry.title,
        subtitle: entry.description,
        href: entry.href,
        icon: entry.icon,
        score: searchScore({
          quality,
          textRank: 0,
          kind,
          isArchived: false,
          isDone: false,
        }),
        group: kind,
        actions: [{ ...SEARCH_OPEN_ACTION, href: entry.href }],
      },
    ];
  });
}

export const commandsProvider: SearchProvider = {
  id: CLIENT_SEARCH_KIND.commande,
  kinds: [CLIENT_SEARCH_KIND.commande],
  search: (query, { role }) =>
    entryResults(commandEntries(role), query, CLIENT_SEARCH_KIND.commande),
};

export const pagesProvider: SearchProvider = {
  id: CLIENT_SEARCH_KIND.page,
  kinds: [CLIENT_SEARCH_KIND.page],
  search: (query, { role }) =>
    query.isCommandsOnly
      ? []
      : entryResults(pageEntries(role), query, CLIENT_SEARCH_KIND.page),
};

export const CLIENT_SEARCH_PROVIDERS: readonly SearchProvider[] = [
  commandsProvider,
  pagesProvider,
];
