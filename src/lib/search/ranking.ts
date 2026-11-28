import {
  SEARCH_GROUP_LABELS,
  SEARCH_STATE,
  SEARCH_LOCALE,
  SEARCH_MATCH_QUALITY,
  SEARCH_RESULTS_PER_GROUP,
  SEARCH_WEIGHTS,
  type SearchMatchQuality,
  type SearchResultKind,
} from "@/constants/search";
import {
  isPartialToken,
  searchTokens,
  withoutKindWords,
} from "@/lib/search/query";
import type {
  SearchGroup,
  SearchQuery,
  SearchResult,
} from "@/schemas/search.schemas";

export type SearchSignals = {
  quality: SearchMatchQuality;
  textRank: number;
  kind: SearchResultKind;
  isArchived: boolean;
  isDone: boolean;
};

export type SearchWeights = typeof SEARCH_WEIGHTS;

const collator = new Intl.Collator(SEARCH_LOCALE, {
  sensitivity: "base",
  numeric: true,
});

function wordMatches(
  word: string | undefined,
  token: string,
  partial: boolean,
) {
  return (
    word !== undefined && (partial ? word.startsWith(token) : word === token)
  );
}

export function containsTokens(
  words: readonly string[],
  tokens: readonly string[],
): boolean {
  return tokens.every((token) => words.some((word) => word.startsWith(token)));
}

function leadingQuality(
  words: readonly string[],
  query: SearchQuery,
): SearchMatchQuality | null {
  const { tokens } = query;
  const leads =
    tokens.length > 0 &&
    tokens.every((token, index) =>
      wordMatches(words[index], token, isPartialToken(query, index)),
    );
  if (!leads) {
    return null;
  }
  return words.length === tokens.length && words.at(-1) === tokens.at(-1)
    ? SEARCH_MATCH_QUALITY.exact
    : SEARCH_MATCH_QUALITY.prefix;
}

export function matchQuality(
  title: string,
  query: SearchQuery,
  { inTitle, isCorrected }: { inTitle: boolean; isCorrected: boolean },
): SearchMatchQuality {
  if (isCorrected) {
    return SEARCH_MATCH_QUALITY.corrected;
  }
  const words = searchTokens(title);
  return (
    leadingQuality(words, query) ??
    leadingQuality(words, withoutKindWords(query)) ??
    (inTitle ? SEARCH_MATCH_QUALITY.title : SEARCH_MATCH_QUALITY.body)
  );
}

export function searchScore(
  { quality, textRank, kind, isArchived, isDone }: SearchSignals,
  weights: SearchWeights = SEARCH_WEIGHTS,
): number {
  return (
    weights.match[quality] +
    textRank * weights.textRank +
    (isArchived ? weights.archived : 0) +
    (isDone ? weights.done : 0) +
    weights.kind[kind]
  );
}

export function rankResults<T extends Pick<SearchResult, "score" | "title">>(
  results: readonly T[],
): T[] {
  return [...results].sort(
    (a, b) => b.score - a.score || collator.compare(a.title, b.title),
  );
}

export function capPerGroup<T extends Pick<SearchResult, "kind" | "state">>(
  ranked: readonly T[],
  limit: number = SEARCH_RESULTS_PER_GROUP,
): T[] {
  const counts = new Map<string, number>();
  return ranked.filter(({ kind, state }) => {
    const key = `${kind}:${state ?? ""}`;
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    return count <= limit;
  });
}

export function groupResults(results: readonly SearchResult[]): SearchGroup[] {
  const groups = new Map<SearchResultKind, SearchResult[]>();
  for (const result of rankResults(results)) {
    groups.set(result.group, [...(groups.get(result.group) ?? []), result]);
  }
  return [...groups].map(([kind, items]) => ({
    kind,
    label: SEARCH_GROUP_LABELS[kind],
    items,
  }));
}

export function sectionResults(results: readonly SearchResult[]): {
  groups: SearchGroup[];
  archived: SearchGroup[];
} {
  return {
    groups: groupResults(
      results.filter(({ state }) => state !== SEARCH_STATE.archived),
    ),
    archived: groupResults(
      results.filter(({ state }) => state === SEARCH_STATE.archived),
    ),
  };
}

const resultKey = ({ kind, id }: Pick<SearchResult, "kind" | "id">) =>
  `${kind}:${id}`;

/**
 * A group's results as shown: its first `limit`, then, once expanded, the
 * others. The first ones keep their place, so expanding only adds below them.
 */
export function visibleResults<T extends Pick<SearchResult, "kind" | "id">>(
  items: readonly T[],
  expanded: readonly T[] | null,
  limit: number = SEARCH_RESULTS_PER_GROUP,
): { first: T[]; others: T[] } {
  const first = items.slice(0, limit);
  if (!expanded) {
    return { first, others: [] };
  }
  const seen = new Set(first.map(resultKey));
  const others = [...items.slice(limit), ...expanded].filter((result) => {
    const key = resultKey(result);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
  return { first, others };
}
