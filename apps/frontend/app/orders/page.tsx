"use client";

import { useMemo, useState } from "react";
import type { OrderStatus } from "@delegolabs/types";
import { Button, EmptyState, OrdersIcon } from "@delegolabs/ui";
import { useOrders } from "../../hooks/useOrders";
import { useQueryParamState } from "../../hooks/useQueryParamState";
import {
  filterOrders,
  paginate,
  sortOrders,
  type OrderSortField,
  type SortDirection,
} from "../../lib/orders";
import { OrderFilters } from "../../components/orders/OrderFilters";
import { OrderTable } from "../../components/orders/OrderTable";
import { Pagination } from "../../components/orders/Pagination";
import { ExpenseReportExportModal } from "../../components/orders/ExpenseReportExportModal";
import { CopyViewLinkButton } from "../../components/filters/CopyViewLinkButton";
import { StaleBadge } from "../../components/offline/StaleBadge";

const PAGE_SIZE = 10;

/** Transaction history — filterable, sortable, paginated view of all orders. */
export default function OrdersPage() {
  const { orders, loading, error, stale, cachedAt, ttlMs } = useOrders();
  const [exportOpen, setExportOpen] = useState(false);

  const [search, setSearch] = useQueryParamState<string>({
    key: "q",
    defaultValue: "",
  });
  const [selectedStatuses, setSelectedStatuses] = useQueryParamState<OrderStatus[]>({
    key: "status",
    defaultValue: [],
  });
  const [sortField, setSortFieldRaw] = useQueryParamState<OrderSortField>({
    key: "sortField",
    defaultValue: "createdAt",
  });
  const [sortDirection, setSortDirectionRaw] = useQueryParamState<SortDirection>({
    key: "sortDir",
    defaultValue: "desc",
  });
  const [page, setPage] = useQueryParamState<number>({
    key: "page",
    defaultValue: 1,
  });

  // Distinct categories present in the loaded orders, for the export filter.
  const orderCategories = useMemo(() => {
    const seen = new Set<string>();
    for (const order of orders) {
      const category = (order as { category?: string | null }).category;
      if (category) seen.add(category);
    }
    return Array.from(seen).sort();
  }, [orders]);

  // Recompute the derived view whenever the data, filters, or sort change.
  // Resetting to page 1 on filter change is handled by the change callbacks.
  const visible = useMemo(() => {
    const filtered = filterOrders(orders, {
      search,
      statuses: selectedStatuses,
    });
    const sorted = sortOrders(filtered, sortField, sortDirection);
    return paginate(sorted, page, PAGE_SIZE);
  }, [orders, search, selectedStatuses, sortField, sortDirection, page]);

  const toggleStatus = (status: OrderStatus) => {
    setPage(1);
    setSelectedStatuses(
      selectedStatuses.includes(status)
        ? selectedStatuses.filter((s) => s !== status)
        : [...selectedStatuses, status]
    );
  };

  const handleSearch = (value: string) => {
    setPage(1);
    setSearch(value);
  };

  const handleSort = (field: OrderSortField, direction: SortDirection) => {
    setSortFieldRaw(field);
    setSortDirectionRaw(direction);
  };

  const handleReset = () => {
    setSearch("");
    setSelectedStatuses([]);
    setPage(1);
  };

  return (
    <div className="settings-page">
      <header className="header">
        <div className="header-row">
          <div>
            <h1>Transaction History</h1>
            <p>Browse, search, and filter every order across your delegations</p>
            <StaleBadge
              family="orders"
              stale={stale}
              cachedAt={cachedAt}
              ttlMs={ttlMs}
            />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Button variant="secondary" onClick={() => setExportOpen(true)}>
              Export expense report
            </Button>
            <CopyViewLinkButton />
          </div>
        </div>
      </header>

      {error && (
        <div className="settings-status error" role="alert">
          {error}
        </div>
      )}

      <OrderFilters
        search={search}
        onSearchChange={handleSearch}
        selectedStatuses={selectedStatuses}
        onToggleStatus={toggleStatus}
        sortField={sortField}
        sortDirection={sortDirection}
        onSortChange={handleSort}
        onReset={handleReset}
      />

      {loading && orders.length === 0 ? (
        <div className="card skeleton">
          <div className="skeleton-title" />
          <div className="skeleton-text" />
          <div className="skeleton-text" />
          <div className="skeleton-text" />
        </div>
      ) : visible.totalItems === 0 ? (
        <EmptyState
          icon={<OrdersIcon size={28} />}
          title={
            orders.length === 0
              ? "No orders yet"
              : "No orders match the current filters"
          }
          description={
            orders.length === 0
              ? "Orders placed by your agents will appear here."
              : "Try a different search or reset the filters."
          }
          primaryAction={
            orders.length === 0
              ? { label: "Browse the store", href: "/store" }
              : { label: "Reset filters", onClick: handleReset }
          }
        />
      ) : (
        <>
          <OrderTable orders={visible.items} />
          <Pagination
            page={visible.page}
            totalPages={visible.totalPages}
            totalItems={visible.totalItems}
            pageSize={visible.pageSize}
            onPageChange={setPage}
          />
        </>
      )}

      <ExpenseReportExportModal
        isOpen={exportOpen}
        orders={orders}
        categories={orderCategories}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
