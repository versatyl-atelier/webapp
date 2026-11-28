import { Either, Schema } from "effect";
import { describe, expect, it } from "vitest";

import { SEARCH_QUERY_MAX_LENGTH } from "@/constants/search";
import { SearchKind } from "@/generated/prisma/enums";
import {
  SearchParamsSchema,
  SearchResponseSchema,
} from "@/schemas/search.schemas";

const decodeParams = Schema.decodeUnknownEither(SearchParamsSchema);

describe("SearchParamsSchema", () => {
  it("accepts a query with an optional known scope", () => {
    expect(decodeParams({ q: "saxby " })).toEqual(
      Either.right({ q: "saxby " }),
    );
    expect(decodeParams({ q: "", scope: SearchKind.projet })).toEqual(
      Either.right({ q: "", scope: SearchKind.projet }),
    );
  });

  it("rejects a missing or too long query and an unknown scope", () => {
    expect(Either.isLeft(decodeParams({}))).toBe(true);
    expect(
      Either.isLeft(
        decodeParams({ q: "a".repeat(SEARCH_QUERY_MAX_LENGTH + 1) }),
      ),
    ).toBe(true);
    expect(Either.isLeft(decodeParams({ q: "a", scope: "fichier" }))).toBe(
      true,
    );
  });
});

describe("SearchResponseSchema", () => {
  it("rejects results of unknown kinds", () => {
    const result = {
      kind: "inconnu",
      id: "1",
      title: "x",
      score: 1,
      group: "inconnu",
      actions: [],
    };
    expect(
      Either.isLeft(
        Schema.decodeUnknownEither(SearchResponseSchema)({
          results: [result],
          correction: null,
        }),
      ),
    ).toBe(true);
  });
});
