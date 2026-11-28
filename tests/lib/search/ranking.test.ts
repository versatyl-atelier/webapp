import { describe, expect, it } from "vitest";

import {
  CLIENT_SEARCH_KIND,
  SEARCH_GROUP_LABELS,
  SEARCH_MATCH_QUALITY,
  SEARCH_STATE,
  SEARCH_WEIGHTS,
} from "@/constants/search";
import { SearchKind } from "@/generated/prisma/enums";
import { parseSearchQuery } from "@/lib/search/query";
import {
  capPerGroup,
  containsTokens,
  groupResults,
  matchQuality,
  rankResults,
  searchScore,
  sectionResults,
  visibleResults,
  type SearchSignals,
} from "@/lib/search/ranking";
import type { SearchResult } from "@/schemas/search.schemas";

const plain = { inTitle: false, isCorrected: false };
const inTitle = { inTitle: true, isCorrected: false };

describe("matchQuality", () => {
  it("is exact when the title has exactly the query's words", () => {
    expect(
      matchQuality("SAXBY - Cuisine", parseSearchQuery("saxby cuisine"), plain),
    ).toBe(SEARCH_MATCH_QUALITY.exact);
    expect(matchQuality("Punch", parseSearchQuery("punch"), plain)).toBe(
      SEARCH_MATCH_QUALITY.exact,
    );
  });

  it("ignores case and accents", () => {
    expect(
      matchQuality("Bibliothèque", parseSearchQuery("BIBLIOTHEQUE "), plain),
    ).toBe(SEARCH_MATCH_QUALITY.exact);
  });

  it("is a prefix when the title starts with the query", () => {
    expect(
      matchQuality("SAXBY - Cuisine", parseSearchQuery("saxby cui"), plain),
    ).toBe(SEARCH_MATCH_QUALITY.prefix);
    expect(
      matchQuality("SAXBY - Cuisine", parseSearchQuery("saxby"), plain),
    ).toBe(SEARCH_MATCH_QUALITY.prefix);
  });

  it("ignores kind words", () => {
    expect(
      matchQuality(
        "SAXBY - Cuisine",
        parseSearchQuery("projet saxby"),
        inTitle,
      ),
    ).toBe(SEARCH_MATCH_QUALITY.prefix);
  });

  it("requires complete words before the partial one", () => {
    expect(
      matchQuality("SAXBY - Cuisine", parseSearchQuery("sax cuisine"), inTitle),
    ).toBe(SEARCH_MATCH_QUALITY.title);
  });

  it("falls back to the title or body signal from the database", () => {
    expect(matchQuality("C: SAXBY", parseSearchQuery("saxby"), inTitle)).toBe(
      SEARCH_MATCH_QUALITY.title,
    );
    expect(matchQuality("C: SAXBY", parseSearchQuery("brome"), plain)).toBe(
      SEARCH_MATCH_QUALITY.body,
    );
  });

  it("marks typo-corrected matches whatever the title", () => {
    expect(
      matchQuality("Cuisine", parseSearchQuery("cuisine"), {
        inTitle: true,
        isCorrected: true,
      }),
    ).toBe(SEARCH_MATCH_QUALITY.corrected);
  });
});

describe("containsTokens", () => {
  it("needs every token to start some word", () => {
    expect(containsTokens(["saxby", "cuisine"], ["cui", "sax"])).toBe(true);
    expect(containsTokens(["saxby", "cuisine"], ["cui", "sdb"])).toBe(false);
    expect(containsTokens(["saxby"], [])).toBe(true);
  });
});

describe("searchScore", () => {
  const base: SearchSignals = {
    quality: SEARCH_MATCH_QUALITY.title,
    textRank: 0,
    kind: SearchKind.projet,
    isArchived: false,
    isDone: false,
  };

  it("orders match qualities from exact to corrected", () => {
    const scores = Object.values(SEARCH_MATCH_QUALITY).map((quality) =>
      searchScore({ ...base, quality }),
    );
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  it("uses the text rank as a tie-breaker within a quality", () => {
    expect(searchScore({ ...base, textRank: 0.5 })).toBeGreaterThan(
      searchScore(base),
    );
    expect(searchScore({ ...base, textRank: 0.99 })).toBeLessThan(
      searchScore({ ...base, quality: SEARCH_MATCH_QUALITY.prefix }),
    );
  });

  it("demotes archived and done items below active ones of the next quality", () => {
    const exact = { ...base, quality: SEARCH_MATCH_QUALITY.exact };
    expect(searchScore({ ...exact, isArchived: true })).toBeLessThan(
      searchScore(base),
    );
    expect(searchScore({ ...exact, isDone: true })).toBeLessThan(
      searchScore({ ...base, quality: SEARCH_MATCH_QUALITY.prefix }),
    );
  });

  it("adds the kind prior and accepts other weights", () => {
    expect(
      searchScore({ ...base, kind: CLIENT_SEARCH_KIND.commande }) -
        searchScore(base),
    ).toBe(SEARCH_WEIGHTS.kind.commande - SEARCH_WEIGHTS.kind.projet);
    expect(
      searchScore(base, {
        ...SEARCH_WEIGHTS,
        match: { ...SEARCH_WEIGHTS.match, title: 1 },
      }),
    ).toBe(1);
  });
});

const result = (
  title: string,
  score: number,
  kind: SearchResult["kind"] = SearchKind.projet,
): SearchResult => ({
  kind,
  id: title,
  title,
  score,
  group: kind,
  actions: [],
});

describe("rankResults", () => {
  it("sorts by score, then by title in French order", () => {
    expect(
      rankResults([
        result("Zèbre", 50),
        result("élan", 50),
        result("Bureau 10", 50),
        result("Bureau 9", 50),
        result("Atelier", 10),
        result("Zinc", 90),
      ]).map(({ title }) => title),
    ).toEqual(["Zinc", "Bureau 9", "Bureau 10", "élan", "Zèbre", "Atelier"]);
  });
});

describe("capPerGroup", () => {
  it("keeps the first results of each kind", () => {
    const ranked = [
      result("a", 9),
      result("b", 8, CLIENT_SEARCH_KIND.page),
      result("c", 7),
      result("d", 6),
    ];
    expect(capPerGroup(ranked, 2).map(({ title }) => title)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("caps archived results separately", () => {
    const ranked = [
      { ...result("a", 9), state: SEARCH_STATE.archived },
      result("b", 8),
      result("c", 7),
    ];
    expect(capPerGroup(ranked, 1).map(({ title }) => title)).toEqual([
      "a",
      "b",
    ]);
  });
});

describe("visibleResults", () => {
  const item = (id: string) => ({ kind: SearchKind.projet, id });
  const ids = ({
    first,
    others,
  }: {
    first: { id: string }[];
    others: { id: string }[];
  }) => ({
    first: first.map(({ id }) => id),
    others: others.map(({ id }) => id),
  });

  it("shows the first results until expanded", () => {
    expect(
      ids(visibleResults([item("a"), item("b"), item("c")], null, 2)),
    ).toEqual({ first: ["a", "b"], others: [] });
  });

  it("keeps the first results in place and reveals the others once", () => {
    const loaded = [item("b"), item("x"), item("a"), item("y")];
    expect(ids(visibleResults([item("a"), item("b")], loaded, 2))).toEqual({
      first: ["a", "b"],
      others: ["x", "y"],
    });
  });

  it("reveals results it already has when expanded without loading any", () => {
    expect(
      ids(visibleResults([item("a"), item("b"), item("c")], [], 2)),
    ).toEqual({ first: ["a", "b"], others: ["c"] });
  });
});

describe("sectionResults", () => {
  it("moves archived results to their own groups", () => {
    const { groups, archived } = sectionResults([
      result("Actif", 50),
      { ...result("Archivé", 90), state: SEARCH_STATE.archived },
      { ...result("Page", 10, CLIENT_SEARCH_KIND.page) },
    ]);
    expect(groups.map(({ items }) => items.map(({ title }) => title))).toEqual([
      ["Actif"],
      ["Page"],
    ]);
    expect(archived.map(({ kind, items }) => [kind, items.length])).toEqual([
      [SearchKind.projet, 1],
    ]);
  });
});

describe("groupResults", () => {
  it("orders groups by their best result and labels them", () => {
    const groups = groupResults([
      result("Projet faible", 10),
      result("Page", 50, CLIENT_SEARCH_KIND.page),
      result("Projet fort", 90),
    ]);
    expect(
      groups.map(({ kind, label, items }) => [
        kind,
        label,
        items.map(({ title }) => title),
      ]),
    ).toEqual([
      [
        SearchKind.projet,
        SEARCH_GROUP_LABELS.projet,
        ["Projet fort", "Projet faible"],
      ],
      [CLIENT_SEARCH_KIND.page, SEARCH_GROUP_LABELS.page, ["Page"]],
    ]);
  });

  it("returns no group without results", () => {
    expect(groupResults([])).toEqual([]);
  });
});
