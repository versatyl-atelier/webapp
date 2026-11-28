import { Schema } from "effect";
import { useEffect, useRef, useState } from "react";

import { SEARCH_DEBOUNCE_MS } from "@/constants/search";
import type { SearchKind } from "@/generated/prisma/enums";
import { searchApiPath } from "@/lib/paths";
import {
  SearchResponseSchema,
  type SearchGroupKey,
  type SearchResponse,
  type SearchResult,
} from "@/schemas/search.schemas";

export type ServerSearchStatus = "idle" | "loading" | "ready" | "error";

const EMPTY_RESPONSE: SearchResponse = {
  results: [],
  correction: null,
  totals: [],
};
const decodeResponse = Schema.decodeUnknownSync(SearchResponseSchema);

async function fetchSearch(
  path: string,
  signal: AbortSignal,
): Promise<SearchResponse> {
  const answer = await fetch(path, { signal });
  if (!answer.ok) {
    throw new Error(answer.statusText);
  }
  return decodeResponse(await answer.json());
}

export function useServerSearch(
  value: string,
  scope: SearchKind | undefined,
  enabled: boolean,
): { response: SearchResponse; status: ServerSearchStatus } {
  const [response, setResponse] = useState<SearchResponse>(EMPTY_RESPONSE);
  const [status, setStatus] = useState<ServerSearchStatus>("idle");

  useEffect(() => {
    if (!enabled) {
      setResponse(EMPTY_RESPONSE);
      setStatus("idle");
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    const timer = setTimeout(async () => {
      try {
        setResponse(
          await fetchSearch(searchApiPath(value, scope), controller.signal),
        );
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) {
          setStatus("error");
        }
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, scope, enabled]);

  return { response, status };
}

export type GroupExpansion = {
  status: Exclude<ServerSearchStatus, "idle">;
  /** Every result of the group, once loaded from the server. */
  results: readonly SearchResult[];
};

const NO_EXPANSIONS: ReadonlyMap<string, GroupExpansion> = new Map();

/**
 * Groups opened past their first results, by key. A new query closes them
 * all. `expand` loads the server group's results, or only opens a group that
 * is fully loaded already when it gets none.
 */
export function useGroupExpansions(
  value: string,
  scope: SearchKind | undefined,
) {
  const [expansions, setExpansions] = useState(NO_EXPANSIONS);
  const [expandedValue, setExpandedValue] = useState(value);
  const controllers = useRef(new Map<string, AbortController>());
  if (expandedValue !== value) {
    setExpandedValue(value);
    setExpansions(NO_EXPANSIONS);
  }

  useEffect(() => {
    const pending = controllers.current;
    return () => {
      pending.forEach((controller) => controller.abort());
      pending.clear();
    };
  }, [value, scope]);

  const set = (key: string, expansion: GroupExpansion | null) =>
    setExpansions((current) => {
      const next = new Map(current);
      if (expansion) {
        next.set(key, expansion);
      } else {
        next.delete(key);
      }
      return next;
    });

  const collapse = (key: string) => {
    controllers.current.get(key)?.abort();
    controllers.current.delete(key);
    set(key, null);
  };

  const expand = async (key: string, group?: SearchGroupKey) => {
    if (!group) {
      set(key, { status: "ready", results: [] });
      return;
    }
    const controller = new AbortController();
    controllers.current.set(key, controller);
    set(key, { status: "loading", results: [] });
    try {
      const { results } = await fetchSearch(
        searchApiPath(value, scope, group),
        controller.signal,
      );
      if (!controller.signal.aborted) {
        set(key, { status: "ready", results });
      }
    } catch {
      if (!controller.signal.aborted) {
        set(key, { status: "error", results: [] });
      }
    } finally {
      if (controllers.current.get(key) === controller) {
        controllers.current.delete(key);
      }
    }
  };

  return { expansions, expand, collapse };
}
