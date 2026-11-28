import { describe, expect, it } from "vitest";

import {
  SEARCH_QUERY_MAX_LENGTH,
  SEARCH_TYPO_MIN_LENGTH,
} from "@/constants/search";
import { SearchKind } from "@/generated/prisma/enums";
import {
  isShortQuery,
  parseSearchQuery,
  searchPageParams,
  searchTokens,
  tsqueryTerms,
  typoCandidates,
  withCorrections,
  withoutKindWords,
} from "@/lib/search/query";

describe("searchTokens", () => {
  it("lowercases, removes accents and splits on anything but letters and digits", () => {
    expect(searchTokens("C: SAXBY - Salle d'eau (LS: mars) #2")).toEqual([
      "c",
      "saxby",
      "salle",
      "d",
      "eau",
      "ls",
      "mars",
      "2",
    ]);
    expect(searchTokens("Électrique  Bibliothèque")).toEqual([
      "electrique",
      "bibliotheque",
    ]);
  });

  it("returns nothing for blank or punctuation-only text", () => {
    expect(searchTokens("  ")).toEqual([]);
    expect(searchTokens(" - / : ")).toEqual([]);
  });
});

describe("parseSearchQuery", () => {
  it("treats the last word as partial while it is being typed", () => {
    expect(parseSearchQuery("saxby cuis")).toEqual({
      text: "saxby cuis",
      tokens: ["saxby", "cuis"],
      isPrefix: true,
      isCommandsOnly: false,
    });
  });

  it("treats the last word as complete after a space or punctuation", () => {
    expect(parseSearchQuery("saxby ").isPrefix).toBe(false);
    expect(parseSearchQuery("saxby,").isPrefix).toBe(false);
  });

  it("lists commands only after a leading slash", () => {
    expect(parseSearchQuery(" /nouv")).toEqual({
      text: "nouv",
      tokens: ["nouv"],
      isPrefix: true,
      isCommandsOnly: true,
    });
    expect(parseSearchQuery("/")).toMatchObject({
      tokens: [],
      isPrefix: false,
      isCommandsOnly: true,
    });
  });

  it("keeps a slash inside the query as a separator", () => {
    expect(parseSearchQuery("sept/oct")).toMatchObject({
      tokens: ["sept", "oct"],
      isCommandsOnly: false,
    });
  });
});

describe("isShortQuery", () => {
  it("is true for one or two characters only", () => {
    expect(isShortQuery(parseSearchQuery("s"))).toBe(true);
    expect(isShortQuery(parseSearchQuery("sa"))).toBe(true);
    expect(isShortQuery(parseSearchQuery("sax"))).toBe(false);
    expect(isShortQuery(parseSearchQuery("s 1"))).toBe(true);
  });
});

describe("tsqueryTerms", () => {
  it("adds a prefix to the partial word and restricts title terms to weight A", () => {
    expect(tsqueryTerms(parseSearchQuery("saxby cuis"))).toEqual({
      terms: ["saxby", "cuis:*"],
      titleTerms: ["saxby:A", "cuis:*A"],
    });
  });

  it("has no prefix once the last word is complete", () => {
    expect(tsqueryTerms(parseSearchQuery("saxby "))).toEqual({
      terms: ["saxby"],
      titleTerms: ["saxby:A"],
    });
  });

  it("matches title prefixes only for short queries", () => {
    expect(tsqueryTerms(parseSearchQuery("sa"))).toEqual({
      terms: ["sa:*A"],
      titleTerms: ["sa:*A"],
    });
  });

  it("doesn't require kind words to be in the title", () => {
    expect(tsqueryTerms(parseSearchQuery("projet saxby "))).toEqual({
      terms: ["projet", "saxby"],
      titleTerms: ["projet", "saxby:A"],
    });
  });
});

describe("withoutKindWords", () => {
  it("drops kind words, unless nothing else is left", () => {
    expect(
      withoutKindWords(parseSearchQuery("projet saxby cui")),
    ).toMatchObject({
      tokens: ["saxby", "cui"],
      isPrefix: true,
    });
    expect(withoutKindWords(parseSearchQuery("projets"))).toMatchObject({
      tokens: ["projets"],
    });
  });

  it("completes the last kept word when the dropped one was last", () => {
    expect(withoutKindWords(parseSearchQuery("saxby projet"))).toMatchObject({
      tokens: ["saxby"],
      isPrefix: false,
    });
  });
});

describe("typoCandidates", () => {
  it("keeps long enough words and flags the partial one", () => {
    const short = "a".repeat(SEARCH_TYPO_MIN_LENGTH - 1);
    expect(
      typoCandidates(parseSearchQuery(`${short} cuisne bombadier`)),
    ).toEqual({ tokens: ["cuisne", "bombadier"], partial: [false, true] });
  });

  it("never corrects kind words", () => {
    expect(typoCandidates(parseSearchQuery("projets fabriqx"))).toEqual({
      tokens: ["fabriqx"],
      partial: [true],
    });
  });
});

describe("withCorrections", () => {
  it("replaces corrected words and rebuilds the text", () => {
    const query = parseSearchQuery("Cuisne saxby");
    expect(withCorrections(query, new Map([["cuisne", "cuisine"]]))).toEqual({
      ...query,
      tokens: ["cuisine", "saxby"],
      text: "cuisine saxby",
    });
  });
});

describe("searchPageParams", () => {
  it("reads the query and a known scope", () => {
    expect(searchPageParams({ q: "saxby", scope: SearchKind.projet })).toEqual({
      query: "saxby",
      scope: SearchKind.projet,
    });
  });

  it("ignores an unknown scope and takes the first repeated value", () => {
    expect(searchPageParams({ q: ["a", "b"], scope: "inconnu" })).toEqual({
      query: "a",
    });
    expect(searchPageParams({})).toEqual({ query: "" });
  });

  it("cuts the query to the length the API accepts", () => {
    expect(
      searchPageParams({ q: "a".repeat(SEARCH_QUERY_MAX_LENGTH + 1) }).query,
    ).toHaveLength(SEARCH_QUERY_MAX_LENGTH);
  });
});
