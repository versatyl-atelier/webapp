"use client";

import type { BaseUIEvent } from "@base-ui/react/types";
import { Schema } from "effect";
import { ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useId, useRef, useState, type KeyboardEvent } from "react";

import {
  Autocomplete,
  AutocompleteCollection,
  AutocompleteGroup,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteLabel,
  AutocompleteList,
} from "@/components/ui/autocomplete";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  SEARCH_ARCHIVES_ITEM,
  SEARCH_ARCHIVES_LABEL,
  SEARCH_COMMANDS_HINT,
  SEARCH_DID_YOU_MEAN_LABEL,
  SEARCH_ERROR_LABEL,
  SEARCH_HIDE_ARCHIVES_LABEL,
  SEARCH_INPUT_LABEL,
  SEARCH_ITEM_PRESS_REASON,
  SEARCH_HIDE_MORE_LABEL,
  SEARCH_LOADING_LABEL,
  SEARCH_MORE_ERROR_LABEL,
  SEARCH_MORE_ITEM,
  SEARCH_MORE_LABEL,
  SEARCH_NO_RESULTS_LABEL,
  SEARCH_PLACEHOLDER,
  SEARCH_QUERY_MAX_LENGTH,
  SEARCH_RESULT_PLURAL_LABEL,
  SEARCH_PALETTE_GROUP,
  SEARCH_RESULT_SINGULAR_LABEL,
  SEARCH_RESULTS_PER_GROUP,
  SEARCH_SHOW_ARCHIVES_LABEL,
  SEARCH_SHOW_MORE_LABEL,
  type SearchPaletteGroupVariant,
} from "@/constants/search";
import type { Role } from "@/generated/prisma/enums";
import {
  useGroupExpansions,
  useServerSearch,
  type GroupExpansion,
} from "@/hooks/use-server-search";
import { searchPath } from "@/lib/paths";
import { projectColorStyle } from "@/lib/projects";
import { CLIENT_SEARCH_PROVIDERS } from "@/lib/search/providers";
import { parseSearchQuery, searchPageParams } from "@/lib/search/query";
import { sectionResults, visibleResults } from "@/lib/search/ranking";
import { cn } from "@/lib/utils";
import {
  SearchKindSchema,
  type SearchGroup,
  type SearchGroupKey,
  type SearchGroupTotal,
  type SearchResult,
} from "@/schemas/search.schemas";

type ToggleItem = {
  kind: typeof SEARCH_ARCHIVES_ITEM | typeof SEARCH_MORE_ITEM;
  key: string;
  title: string;
  count: number;
  isOpen: boolean;
  showLabel: string;
  hideLabel: string;
  /** The server group to load on opening, when not all its results are here. */
  load?: SearchGroupKey;
};

type PaletteItem = SearchResult | ToggleItem;

type PaletteGroup = {
  key: string;
  label: string;
  total?: number;
  items: readonly PaletteItem[];
  variant: SearchPaletteGroupVariant;
};

const isToggleItem = (item: PaletteItem): item is ToggleItem =>
  item.kind === SEARCH_ARCHIVES_ITEM || item.kind === SEARCH_MORE_ITEM;

const isSearchKind = Schema.is(SearchKindSchema);

const moreTitle = (expansion: GroupExpansion | undefined) =>
  expansion?.status === "loading"
    ? SEARCH_LOADING_LABEL
    : expansion?.status === "error"
      ? SEARCH_MORE_ERROR_LABEL
      : SEARCH_MORE_LABEL;

function paletteGroups(
  groups: readonly SearchGroup[],
  variant: SearchPaletteGroupVariant,
  totals: readonly SearchGroupTotal[],
  expansions: ReadonlyMap<string, GroupExpansion>,
): PaletteGroup[] {
  const isArchived = variant === SEARCH_PALETTE_GROUP.archived;
  return groups.map(({ kind, label, items }) => {
    const key = `${variant}:${kind}`;
    const serverTotal = totals.find(
      (total) => total.kind === kind && total.isArchived === isArchived,
    )?.count;
    const total = Math.max(serverTotal ?? 0, items.length);
    const expansion = expansions.get(key);
    const { first, others: revealed } = visibleResults(
      items,
      expansion?.status === "ready" ? expansion.results : null,
    );
    const others = total - Math.min(total, SEARCH_RESULTS_PER_GROUP);
    const more: ToggleItem = {
      kind: SEARCH_MORE_ITEM,
      key,
      title: moreTitle(expansion),
      count: others,
      isOpen: expansion?.status === "ready" || expansion?.status === "loading",
      showLabel: SEARCH_SHOW_MORE_LABEL,
      hideLabel: SEARCH_HIDE_MORE_LABEL,
      ...(items.length < total && isSearchKind(kind)
        ? { load: { kind, isArchived } }
        : {}),
    };
    return {
      key,
      label,
      total,
      items: others > 0 ? [...first, more, ...revealed] : first,
      variant,
    };
  });
}

type SearchPaletteProps = {
  role: Role;
  isModal?: boolean;
};

const resultCountLabel = (count: number) =>
  `${count} ${count === 1 ? SEARCH_RESULT_SINGULAR_LABEL : SEARCH_RESULT_PLURAL_LABEL}`;

export function SearchPalette({ role, isModal = false }: SearchPaletteProps) {
  const inputId = useId();
  const { query: initialQuery, scope } = searchPageParams(
    Object.fromEntries(useSearchParams()),
  );
  const [value, setValue] = useState(initialQuery);
  const [isArchivesOpen, setIsArchivesOpen] = useState(false);
  const highlighted = useRef<PaletteItem>(undefined);
  const query = parseSearchQuery(value);
  const hasQuery = query.tokens.length > 0;
  const { response, status } = useServerSearch(
    value,
    scope,
    hasQuery && !query.isCommandsOnly,
  );
  const { expansions, expand, collapse } = useGroupExpansions(value, scope);
  const { groups, archived } = sectionResults([
    ...CLIENT_SEARCH_PROVIDERS.flatMap((provider) =>
      provider.search(query, { role }),
    ),
    ...response.results,
  ]);
  const totals = query.isCommandsOnly ? [] : response.totals;
  const archivedCount = totals
    .filter(({ isArchived }) => isArchived)
    .reduce((sum, { count }) => sum + count, 0);
  const archivesItem: ToggleItem = {
    kind: SEARCH_ARCHIVES_ITEM,
    key: SEARCH_PALETTE_GROUP.archivesToggle,
    title: SEARCH_ARCHIVES_LABEL,
    count: archivedCount,
    isOpen: isArchivesOpen,
    showLabel: SEARCH_SHOW_ARCHIVES_LABEL,
    hideLabel: SEARCH_HIDE_ARCHIVES_LABEL,
  };
  const resultGroups = paletteGroups(
    groups,
    SEARCH_PALETTE_GROUP.results,
    totals,
    expansions,
  );
  const items: PaletteGroup[] = [
    ...resultGroups,
    ...(archivedCount > 0
      ? [
          {
            key: SEARCH_PALETTE_GROUP.archivesToggle,
            label: SEARCH_ARCHIVES_LABEL,
            items: [archivesItem],
            variant: SEARCH_PALETTE_GROUP.archivesToggle,
          },
        ]
      : []),
    ...(isArchivesOpen
      ? paletteGroups(
          archived,
          SEARCH_PALETTE_GROUP.archived,
          totals,
          expansions,
        )
      : []),
  ];
  const count = resultGroups.reduce((sum, { total = 0 }) => sum + total, 0);
  const isSettled = status !== "loading";
  const showNoResults = hasQuery && count === 0 && isSettled;

  const toggle = (item: ToggleItem) => {
    if (item.kind === SEARCH_ARCHIVES_ITEM) {
      setIsArchivesOpen((isOpen) => !isOpen);
      return;
    }
    if (item.isOpen) {
      collapse(item.key);
    } else {
      void expand(item.key, item.load);
    }
  };

  const changeValue = (next: string) => {
    setValue(next);
    window.history.replaceState(null, "", searchPath(next, scope));
  };

  const openInNewTab = (
    event: BaseUIEvent<KeyboardEvent<HTMLInputElement>>,
  ) => {
    const item = highlighted.current;
    const action = item && !isToggleItem(item) ? item.actions[0] : undefined;
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && action) {
      event.preventDefault();
      // Base UI ignores preventDefault; without this it also clicks the item.
      event.preventBaseUIHandler();
      window.open(action.href, "_blank", "noopener");
    }
  };

  return (
    <form
      role="search"
      onSubmit={(event) => event.preventDefault()}
      className="flex min-h-0 w-full flex-1 flex-col"
    >
      <Label htmlFor={inputId} className="sr-only">
        {SEARCH_INPUT_LABEL}
      </Label>
      <Autocomplete
        items={items}
        value={value}
        onValueChange={(next, { reason }) => {
          if (reason !== SEARCH_ITEM_PRESS_REASON) {
            changeValue(next);
          }
        }}
        onItemHighlighted={(item: PaletteItem | undefined) => {
          highlighted.current = item;
        }}
        itemToStringValue={(item: PaletteItem) => item.title}
        mode="none"
        autoHighlight
        inline
        open
      >
        <div className={cn("relative", isModal && "pr-10")}>
          <Search
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2"
          />
          <AutocompleteInput
            id={inputId}
            type="search"
            autoFocus
            autoComplete="off"
            maxLength={SEARCH_QUERY_MAX_LENGTH}
            enterKeyHint="go"
            placeholder={SEARCH_PLACEHOLDER}
            onKeyDown={openInNewTab}
            className="h-12 pl-10 text-base md:text-base"
          />
        </div>
        <p className="sr-only" aria-live="polite">
          {isSettled ? resultCountLabel(count) : SEARCH_LOADING_LABEL}
        </p>
        {response.correction && (
          <p className="text-muted-foreground mt-3 px-2 text-sm">
            {SEARCH_DID_YOU_MEAN_LABEL} «{" "}
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-sm"
              onClick={() => changeValue(response.correction ?? "")}
            >
              {response.correction}
            </Button>{" "}
            » ?
          </p>
        )}
        {status === "error" && (
          <p role="alert" className="text-destructive mt-3 px-2 text-sm">
            {SEARCH_ERROR_LABEL}
          </p>
        )}
        {showNoResults && (
          <p className="text-muted-foreground px-2 py-6 text-center text-sm">
            {SEARCH_NO_RESULTS_LABEL} « {query.text} »
          </p>
        )}
        <AutocompleteList
          className={cn(
            "mt-2 max-h-none min-h-0 flex-1 p-0",
            !isModal && "overflow-visible",
          )}
        >
          {(group: PaletteGroup) =>
            group.variant === SEARCH_PALETTE_GROUP.archivesToggle ? (
              <AutocompleteGroup
                key={group.key}
                items={group.items}
                className={cn(
                  "sticky bottom-0 z-10 border-t py-1",
                  isModal ? "bg-popover" : "bg-background",
                )}
              >
                <AutocompleteLabel className="sr-only">
                  {group.label}
                </AutocompleteLabel>
                <AutocompleteCollection>
                  {(item: ToggleItem) => (
                    <ToggleListItem
                      key={item.key}
                      item={item}
                      onToggle={() => toggle(item)}
                    />
                  )}
                </AutocompleteCollection>
              </AutocompleteGroup>
            ) : (
              <AutocompleteGroup
                key={group.key}
                items={group.items}
                className={cn(
                  "pb-2",
                  group.variant === SEARCH_PALETTE_GROUP.archived && "pl-4",
                )}
              >
                <AutocompleteLabel className="flex items-center gap-2">
                  {group.label}
                  <Badge variant="secondary">{group.total}</Badge>
                </AutocompleteLabel>
                <AutocompleteCollection>
                  {(item: PaletteItem) =>
                    isToggleItem(item) ? (
                      <ToggleListItem
                        key={item.key}
                        item={item}
                        onToggle={() => toggle(item)}
                      />
                    ) : (
                      <SearchResultItem
                        key={`${item.kind}:${item.id}`}
                        result={item}
                      />
                    )
                  }
                </AutocompleteCollection>
              </AutocompleteGroup>
            )
          }
        </AutocompleteList>
        {!hasQuery && !query.isCommandsOnly && (
          <p className="text-muted-foreground px-2 pt-2 text-xs">
            {SEARCH_COMMANDS_HINT}
          </p>
        )}
      </Autocomplete>
    </form>
  );
}

function ToggleListItem({
  item,
  onToggle,
}: {
  item: ToggleItem;
  onToggle: () => void;
}) {
  return (
    <AutocompleteItem
      value={item}
      onClick={onToggle}
      aria-label={`${item.isOpen ? item.hideLabel : item.showLabel} (${item.count})`}
      aria-expanded={item.isOpen}
      className="text-muted-foreground min-h-11 cursor-pointer gap-2 py-2 text-base sm:text-sm"
    >
      <ChevronRight
        aria-hidden
        className={cn(
          "size-4 transition-transform",
          item.isOpen && "rotate-90",
        )}
      />
      <span className="flex-1">{item.title}</span>
      <Badge variant="secondary">{item.count}</Badge>
    </AutocompleteItem>
  );
}

function SearchResultItem({ result }: { result: SearchResult }) {
  const [action] = result.actions;
  return (
    <AutocompleteItem
      value={result}
      nativeButton={false}
      render={<Link href={action?.href ?? result.href ?? ""} />}
      style={result.color ? projectColorStyle(result.color) : undefined}
      className={cn(
        "min-h-11 gap-3 py-2 text-base sm:text-sm",
        result.color && "border-l-4 border-l-(--project-color) pl-2.5",
      )}
    >
      {result.icon && (
        <span aria-hidden className="w-6 shrink-0 text-center text-lg">
          {result.icon}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 sm:line-clamp-1">{result.title}</span>
        {result.subtitle && (
          <span className="text-muted-foreground truncate text-xs">
            {result.subtitle}
          </span>
        )}
      </span>
      {result.badges?.map((badge) => (
        <Badge key={badge} variant="outline">
          {badge}
        </Badge>
      ))}
    </AutocompleteItem>
  );
}
