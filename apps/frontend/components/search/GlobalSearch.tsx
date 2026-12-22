"use client";

import { useEffect, useMemo, useState } from "react";
import { useDelegations } from "../../hooks/useDelegations";
import { useOrders } from "../../hooks/useOrders";
import {
  DEFAULT_ENTITY_TYPE_FILTERS,
  ENTITY_TYPE_LABELS,
  FilterPanel,
  type EntityTypeFilters,
  type SearchEntityType,
} from "./FilterPanel";
import { useTheme, type ThemeMode } from "../../hooks/useTheme";

const DEBOUNCE_MS = 300;
const RECENT_SEARCHES_KEY = "delego_global_search_recent_v1";
const MAX_RECENT_SEARCHES = 5;

const SEARCH_TABS = [
  { type: "all", label: "All" },
  { type: "delegation", label: "Delegations" },
  { type: "order", label: "Orders" },
  { type: "transaction", label: "Transactions" },
] as const;

type SearchTab = (typeof SEARCH_TABS)[number]["type"];

interface SearchResultItem {
  id: string;
  type: SearchEntityType;
  title: string;
  subtitle: string;
}

interface SearchResultGroup {
  type: SearchEntityType;
  label: string;
  items: SearchResultItem[];
}

function matchesQuery(
  query: string,
  ...fields: (string | null | undefined)[]
): boolean {
  const normalizedQuery = query.toLowerCase();
  return fields.some((field) => field?.toLowerCase().includes(normalizedQuery));
}

function loadRecentSearches(): string[] {
  try {
    const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((search): search is string => typeof search === "string")
      .map((search) => search.trim())
      .filter(Boolean)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

function saveRecentSearches(searches: string[]): void {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(searches));
  } catch {
    // Recent searches are best-effort when browser storage is unavailable.
  }
}

/**
 * The modes `useTheme` can be set to. "scheduled" is time-driven so it is
 * not something a click can select, and high-contrast is toggled separately
 * from the accessibility preferences.
 */
const THEME_CYCLE = ["light", "dark", "system"] as const;
type CycleMode = (typeof THEME_CYCLE)[number];
const THEME_LABELS: Record<CycleMode, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

/** "scheduled" has no entry in the cycle, so it presents as "system" here. */
const asCycleMode = (mode: ThemeMode): CycleMode =>
  mode === "scheduled" ? "system" : mode;

/**
 * Global search accessible from the app header. Queries across
 * delegations, orders, and transactions (escrowed orders), grouping
 * matches by entity type. Input is debounced to avoid filtering on
 * every keystroke.
 */
export function GlobalSearch() {
  const { delegations } = useDelegations();
  const { orders } = useOrders();
  const { mode, resolved, setMode } = useTheme();

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<EntityTypeFilters>(
    DEFAULT_ENTITY_TYPE_FILTERS
  );
  const [selectedTab, setSelectedTab] = useState<SearchTab>("all");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    setRecentSearches(loadRecentSearches());
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!debouncedQuery) return;

    setRecentSearches((previous) => {
      return [
        debouncedQuery,
        ...previous.filter(
          (search) => search.toLowerCase() !== debouncedQuery.toLowerCase()
        ),
      ].slice(0, MAX_RECENT_SEARCHES);
    });
  }, [debouncedQuery]);

  useEffect(() => {
    saveRecentSearches(recentSearches);
  }, [recentSearches]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setQuery("");
        setFiltersOpen(false);
        setSearchFocused(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      setQuery("");
      setFiltersOpen(false);
      setSearchFocused(false);
    }
  };

  const cycleTheme = () => {
    const currentIndex = THEME_CYCLE.indexOf(asCycleMode(mode));
    const nextTheme = THEME_CYCLE[(currentIndex + 1) % THEME_CYCLE.length];
    setMode(nextTheme);
  };

  const groups = useMemo<SearchResultGroup[]>(() => {
    if (!debouncedQuery) return [];

    const items: SearchResultItem[] = [];

    if (filters.delegation) {
      for (const delegation of delegations) {
        if (
          matchesQuery(
            debouncedQuery,
            delegation.id,
            delegation.agentId,
            delegation.status
          )
        ) {
          items.push({
            id: delegation.id,
            type: "delegation",
            title: `Delegation ${delegation.id}`,
            subtitle: `Agent ${delegation.agentId} · ${delegation.status}`,
          });
        }
      }
    }

    if (filters.order) {
      for (const order of orders) {
        if (
          matchesQuery(debouncedQuery, order.id, order.merchantId, order.status)
        ) {
          items.push({
            id: order.id,
            type: "order",
            title: `Order ${order.id}`,
            subtitle: `Merchant ${order.merchantId} · ${order.status}`,
          });
        }
      }
    }

    if (filters.transaction) {
      for (const order of orders) {
        if (!order.escrowContractId) continue;
        if (
          matchesQuery(
            debouncedQuery,
            order.escrowContractId,
            order.id,
            order.status
          )
        ) {
          items.push({
            id: order.escrowContractId,
            type: "transaction",
            title: `Transaction ${order.escrowContractId}`,
            subtitle: `Order ${order.id} · ${order.status}`,
          });
        }
      }
    }

    return (Object.keys(ENTITY_TYPE_LABELS) as SearchEntityType[])
      .map((type) => ({
        type,
        label: ENTITY_TYPE_LABELS[type],
        items: items.filter((item) => item.type === type),
      }))
      .filter((group) => selectedTab === "all" || group.type === selectedTab)
      .filter((group) => group.items.length > 0);
  }, [debouncedQuery, delegations, orders, filters, selectedTab]);

  const showResults = debouncedQuery.length > 0;
  const showRecentSearches =
    searchFocused &&
    !query.trim() &&
    !debouncedQuery &&
    recentSearches.length > 0;

  return (
    <div
      className="global-search"
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setSearchFocused(false);
        }
      }}
    >
      <div className="global-search-input-wrap">
        <label htmlFor="global-search-input" className="sr-only">
          Search delegations, orders, and transactions
        </label>
        <input
          id="global-search-input"
          name="search"
          type="search"
          role="searchbox"
          placeholder="Search delegations, orders, transactions..."
          aria-label="Search delegations, orders, and transactions"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setSearchFocused(true)}
          className="global-search-input focus-visible-ring"
        />
        <button
          type="button"
          className="global-search-filter-toggle"
          onClick={() => setFiltersOpen((open) => !open)}
          aria-expanded={filtersOpen}
          aria-label="Toggle search filters"
        >
          Filters
        </button>
        <button
          type="button"
          className="global-search-theme-toggle"
          onClick={cycleTheme}
          aria-label={`Switch theme (current: ${THEME_LABELS[asCycleMode(mode)]}, resolved: ${resolved})`}
          title={`Theme: ${THEME_LABELS[asCycleMode(mode)]}`}
          data-theme={resolved}
        >
          {THEME_LABELS[asCycleMode(mode)]}
        </button>
      </div>

      {filtersOpen && <FilterPanel filters={filters} onChange={setFilters} />}

      {showResults && (
        <div className="global-search-dropdown">
          <div
            className="global-search-tabs"
            role="tablist"
            aria-label="Search entity type"
          >
            {SEARCH_TABS.map((tab) => (
              <button
                type="button"
                role="tab"
                aria-selected={selectedTab === tab.type}
                aria-controls="global-search-results"
                className="global-search-tab"
                key={tab.type}
                onClick={() => setSelectedTab(tab.type)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div
            id="global-search-results"
            role="tabpanel"
            aria-label={`${SEARCH_TABS.find((tab) => tab.type === selectedTab)?.label} results`}
          >
            <div
              className="global-search-results"
              role="listbox"
              aria-label="Search results"
            >
              {groups.length === 0 ? (
                <p className="global-search-empty">No results found</p>
              ) : (
                groups.map((group) => (
                  <div
                    className="global-search-group focus-visible-ring"
                    key={group.type}
                  >
                    <p className="global-search-group-label">{group.label}</p>
                    {group.items.map((item) => (
                      <div
                        className="global-search-item"
                        role="option"
                        aria-selected={false}
                        key={`${item.type}-${item.id}`}
                      >
                        <span className="global-search-item-title">
                          {item.title}
                        </span>
                        <span className="global-search-item-subtitle">
                          {item.subtitle}
                        </span>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {showRecentSearches && (
        <div className="global-search-dropdown global-search-history">
          <div className="global-search-history-header">
            <span>Recent searches</span>
            <button
              type="button"
              className="global-search-clear-history"
              onClick={() => {
                setRecentSearches([]);
              }}
            >
              Clear history
            </button>
          </div>
          <ul className="global-search-history-list">
            {recentSearches.map((search) => (
              <li key={search}>
                <button
                  type="button"
                  className="global-search-history-item"
                  aria-label={`Search for ${search}`}
                  onClick={() => {
                    setQuery(search);
                    setSearchFocused(false);
                  }}
                >
                  {search}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function SkipToContent() {
  return (
    <a
      href="#main-content"
      className="skip-to-content focus-visible-ring"
    >
      Skip to main content
    </a>
  );
}