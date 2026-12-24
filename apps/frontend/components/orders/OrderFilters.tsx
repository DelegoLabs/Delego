"use client";

import { useEffect, useRef } from "react";
import type { OrderStatus } from "@delegolabs/types";
import { Button } from "@delegolabs/ui";
import { orderStatusLabel } from "../../lib/orders";
import type { OrderSortField, SortDirection } from "../../lib/orders";

const ALL_STATUSES: OrderStatus[] = [
  "draft",
  "pending_approval",
  "approved",
  "escrowed",
  "fulfilled",
  "settled",
  "cancelled",
  "disputed",
];

export interface OrderFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  selectedStatuses: OrderStatus[];
  onToggleStatus: (status: OrderStatus) => void;
  sortField: OrderSortField;
  sortDirection: SortDirection;
  onSortChange: (field: OrderSortField, direction: SortDirection) => void;
  onReset: () => void;
}

/** Search box, status chips, and sort control for the transaction history page. */
export function OrderFilters({
  search,
  onSearchChange,
  selectedStatuses,
  onToggleStatus,
  sortField,
  sortDirection,
  onSortChange,
  onReset,
}: OrderFiltersProps) {
  const sortValue = `${sortField}:${sortDirection}`;
  const hasActiveFilters = search.trim() !== "" || selectedStatuses.length > 0;
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Handle "/" keyboard shortcut to focus search
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Don't trigger if already focused in an input or if typing in another element
      if (
        event.key === "/" &&
        document.activeElement !== searchInputRef.current &&
        !(document.activeElement instanceof HTMLInputElement) &&
        !(document.activeElement instanceof HTMLTextAreaElement)
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleClearSearch = () => {
    onSearchChange("");
    searchInputRef.current?.focus();
  };

  return (
    <div className="order-filters">
      <div className="order-filters-row">
        <div style={{ position: "relative", flex: 1, display: "flex", alignItems: "center" }}>
          <input
            ref={searchInputRef}
            type="search"
            className="order-search focus-visible-ring"
            placeholder="Search by order, merchant, or delegation ID"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search orders"
          />
          {search.trim() !== "" && (
            <button
              type="button"
              className="order-search-clear"
              onClick={handleClearSearch}
              aria-label="Clear search"
              title="Clear search (Ctrl+A, Delete)"
              style={{
                position: "absolute",
                right: "0.5rem",
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: "0.25rem 0.5rem",
                fontSize: "1.25rem",
                color: "var(--color-text-secondary, #6b7280)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                lineHeight: 1,
                borderRadius: "0.25rem",
                transition: "color 0.2s ease",
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.color = "var(--color-text-main, #111827)";
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.color = "var(--color-text-secondary, #6b7280)";
              }}
            >
              ×
            </button>
          )}
        </div>
        <label className="order-sort">
          <span className="order-sort-label">Sort</span>
          <select
            className="focus-visible-ring"
            value={sortValue}
            onChange={(e) => {
              const [field, direction] = e.target.value.split(":") as [
                OrderSortField,
                SortDirection,
              ];
              onSortChange(field, direction);
            }}
            aria-label="Sort orders"
          >
            <option value="createdAt:desc">Newest first</option>
            <option value="createdAt:asc">Oldest first</option>
            <option value="totalStroops:desc">Highest amount</option>
            <option value="totalStroops:asc">Lowest amount</option>
            <option value="updatedAt:desc">Recently updated</option>
          </select>
        </label>
      </div>

      <fieldset className="order-status-filter">
        <legend className="order-status-filter-legend">Filter by status</legend>
        <div className="order-status-chips">
          {ALL_STATUSES.map((status) => {
            const active = selectedStatuses.includes(status);
            return (
              <button
                key={status}
                type="button"
                className={`order-chip focus-visible-ring${active ? " order-chip--active" : ""}`}
                aria-pressed={active}
                onClick={() => onToggleStatus(status)}
              >
                {orderStatusLabel(status)}
              </button>
            );
          })}
        </div>
      </fieldset>

      {hasActiveFilters && (
        <div className="form-actions">
          <Button variant="ghost" onClick={onReset}>
            Clear filters
          </Button>
        </div>
      )}
    </div>
  );
}
