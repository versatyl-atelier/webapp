import { Option, Schema } from "effect";

import {
  SEARCH_COMMANDS_PREFIX,
  SEARCH_KIND_WORDS,
  SEARCH_PARTIAL_WORD_END,
  SEARCH_QUERY_MAX_LENGTH,
  SEARCH_QUERY_PARAM,
  SEARCH_SCOPE_PARAM,
  SEARCH_SHORT_QUERY_MAX_LENGTH,
  SEARCH_TOKEN_SEPARATOR,
  SEARCH_TSQUERY_PREFIX,
  SEARCH_TSQUERY_TITLE_WEIGHT,
  SEARCH_TYPO_MIN_LENGTH,
} from "@/constants/search";
import { normalize } from "@/lib/text";
import type { SearchKind } from "@/generated/prisma/enums";
import { firstParam, type PageSearchParams } from "@/lib/paths";
import { SearchKindSchema, type SearchQuery } from "@/schemas/search.schemas";

export function searchPageParams(params: PageSearchParams): {
  query: string;
  scope?: SearchKind;
} {
  const scope = Schema.decodeUnknownOption(SearchKindSchema)(
    firstParam(params[SEARCH_SCOPE_PARAM]),
  );
  return {
    query: (firstParam(params[SEARCH_QUERY_PARAM]) ?? "").slice(
      0,
      SEARCH_QUERY_MAX_LENGTH,
    ),
    ...(Option.isSome(scope) ? { scope: scope.value } : {}),
  };
}

export function searchTokens(text: string): string[] {
  return normalize(text).split(SEARCH_TOKEN_SEPARATOR).filter(Boolean);
}

export function parseSearchQuery(raw: string): SearchQuery {
  const start = raw.trimStart();
  const isCommandsOnly = start.startsWith(SEARCH_COMMANDS_PREFIX);
  const text = (
    isCommandsOnly ? start.slice(SEARCH_COMMANDS_PREFIX.length) : start
  ).trim();
  const tokens = searchTokens(text);
  return {
    text,
    tokens,
    isPrefix: tokens.length > 0 && SEARCH_PARTIAL_WORD_END.test(raw),
    isCommandsOnly,
  };
}

export function isShortQuery({ tokens }: SearchQuery): boolean {
  return tokens.join("").length <= SEARCH_SHORT_QUERY_MAX_LENGTH;
}

export function isPartialToken(query: SearchQuery, index: number): boolean {
  return query.isPrefix && index === query.tokens.length - 1;
}

const KIND_WORDS = new Set(Object.values(SEARCH_KIND_WORDS).flat());

export function tsqueryTerms(query: SearchQuery): {
  terms: string[];
  titleTerms: string[];
} {
  const short = isShortQuery(query);
  const pairs = query.tokens.map((token, index) => {
    const prefix =
      short || isPartialToken(query, index) ? SEARCH_TSQUERY_PREFIX : "";
    const weighted = `${token}${prefix || ":"}${SEARCH_TSQUERY_TITLE_WEIGHT}`;
    const term = short ? weighted : `${token}${prefix}`;
    return { term, titleTerm: KIND_WORDS.has(token) ? term : weighted };
  });
  return {
    terms: pairs.map(({ term }) => term),
    titleTerms: pairs.map(({ titleTerm }) => titleTerm),
  };
}

export function withoutKindWords(query: SearchQuery): SearchQuery {
  const tokens = query.tokens.filter((token) => !KIND_WORDS.has(token));
  if (tokens.length === 0 || tokens.length === query.tokens.length) {
    return query;
  }
  const isLastKept = !KIND_WORDS.has(query.tokens.at(-1) ?? "");
  return { ...query, tokens, isPrefix: query.isPrefix && isLastKept };
}

export function typoCandidates(query: SearchQuery): {
  tokens: string[];
  partial: boolean[];
} {
  const candidates = query.tokens
    .map((token, index) => ({ token, partial: isPartialToken(query, index) }))
    .filter(
      // Kind words match through the document's kind, not searchWords.
      ({ token }) =>
        token.length >= SEARCH_TYPO_MIN_LENGTH && !KIND_WORDS.has(token),
    );
  return {
    tokens: candidates.map(({ token }) => token),
    partial: candidates.map(({ partial }) => partial),
  };
}

export function withCorrections(
  query: SearchQuery,
  corrections: ReadonlyMap<string, string>,
): SearchQuery {
  const tokens = query.tokens.map((token) => corrections.get(token) ?? token);
  return { ...query, tokens, text: tokens.join(" ") };
}
