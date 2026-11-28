import { Schema } from "effect";

import {
  CLIENT_SEARCH_KIND,
  SEARCH_QUERY_MAX_LENGTH,
  SEARCH_STATE,
  type SearchResultKind,
} from "@/constants/search";
import { SearchKind, type Role } from "@/generated/prisma/enums";
import type { ProjectAccess } from "@/lib/permissions";

export const SearchKindSchema = Schema.Enums(SearchKind);

const SearchResultKindSchema = Schema.Union(
  SearchKindSchema,
  Schema.Enums(CLIENT_SEARCH_KIND),
);

export const SearchGroupKeySchema = Schema.Struct({
  kind: SearchKindSchema,
  isArchived: Schema.Boolean,
});
export type SearchGroupKey = typeof SearchGroupKeySchema.Type;

export const SearchParamsSchema = Schema.Struct({
  q: Schema.String.pipe(Schema.maxLength(SEARCH_QUERY_MAX_LENGTH)),
  scope: Schema.optional(SearchKindSchema),
  /** Asks for every result of this kind, and state with `archived`. */
  group: Schema.optional(SearchKindSchema),
  archived: Schema.optional(Schema.BooleanFromString),
});
export type SearchParams = typeof SearchParamsSchema.Type;

export type SearchAccess = {
  role: Role;
  employeeId: number | null;
  projects: ProjectAccess | null;
};

export type SearchKindFilter =
  { isAll: true } | { isAll: false; ids: readonly string[] };

export type SearchKindFilters = Partial<Record<SearchKind, SearchKindFilter>>;

const SearchActionSchema = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  href: Schema.String,
});
export type SearchAction = typeof SearchActionSchema.Type;

const SearchHighlightSchema = Schema.Struct({
  start: Schema.Number,
  end: Schema.Number,
});

export const SearchResultSchema = Schema.Struct({
  kind: SearchResultKindSchema,
  id: Schema.String,
  title: Schema.String,
  subtitle: Schema.optional(Schema.String),
  href: Schema.optional(Schema.String),
  icon: Schema.optional(Schema.String),
  color: Schema.optional(Schema.String),
  badges: Schema.optional(Schema.Array(Schema.String)),
  highlights: Schema.optional(Schema.Array(SearchHighlightSchema)),
  score: Schema.Number,
  group: SearchResultKindSchema,
  state: Schema.optional(Schema.Literal(SEARCH_STATE.archived)),
  actions: Schema.Array(SearchActionSchema),
});
export type SearchResult = typeof SearchResultSchema.Type;

export const SearchGroupTotalSchema = Schema.Struct({
  ...SearchGroupKeySchema.fields,
  count: Schema.Number,
});
export type SearchGroupTotal = typeof SearchGroupTotalSchema.Type;

export const SearchResponseSchema = Schema.Struct({
  results: Schema.Array(SearchResultSchema),
  correction: Schema.NullOr(Schema.String),
  totals: Schema.Array(SearchGroupTotalSchema),
});
export type SearchResponse = typeof SearchResponseSchema.Type;

export const SearchCandidateSchema = Schema.Struct({
  kind: SearchKindSchema,
  entityId: Schema.String,
  rank: Schema.Number,
  inTitle: Schema.Boolean,
  isArchived: Schema.Boolean,
  total: Schema.Number,
});
export type SearchCandidate = typeof SearchCandidateSchema.Type & {
  isCorrected: boolean;
};

export const SearchCorrectionSchema = Schema.Struct({
  token: Schema.String,
  correction: Schema.NullOr(Schema.String),
});

export type SearchQuery = {
  text: string;
  tokens: readonly string[];
  isPrefix: boolean;
  isCommandsOnly: boolean;
};

export type SearchContext = { role: Role };

export type SearchProvider<
  Output = readonly SearchResult[],
  Context = SearchContext,
> = {
  id: string;
  kinds: readonly SearchResultKind[];
  search: (query: SearchQuery, context: Context) => Output;
};

export type SearchGroup = {
  kind: SearchResultKind;
  label: string;
  items: SearchResult[];
};
