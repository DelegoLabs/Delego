"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import type { Escrow } from "@delegolabs/types";
import { useEscrows } from "../../hooks/useEscrows";
import { useQueryParamState } from "../../hooks/useQueryParamState";
import { EscrowCard } from "../../components/escrows/EscrowCard";
import { EscrowFilters } from "../../components/escrows/EscrowFilters";
import { EscrowSummary } from "../../components/escrows/EscrowSummary";
import { CopyViewLinkButton } from "../../components/filters/CopyViewLinkButton";
import { Button, EmptyState, WalletIcon } from "@delegolabs/ui";

type EscrowStatus = Escrow["status"];

export default function EscrowsPage() {
  const t = useTranslations("escrows");
  const { escrows, loading, error } = useEscrows();
  const [search, setSearch] = useQueryParamState<string>({
    key: "q",
    defaultValue: "",
  });
  const [selectedStatuses, setSelectedStatuses] = useQueryParamState<
    EscrowStatus[]
  >({
    key: "status",
    defaultValue: [],
  });

  const visibleEscrows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return escrows.filter((escrow) => {
      const matchesSearch =
        term === "" ||
        escrow.escrowId.toLowerCase().includes(term) ||
        escrow.orderId.toLowerCase().includes(term) ||
        escrow.buyer.toLowerCase().includes(term) ||
        escrow.seller.toLowerCase().includes(term);
      const matchesStatus =
        selectedStatuses.length === 0 ||
        selectedStatuses.includes(escrow.status);
      return matchesSearch && matchesStatus;
    });
  }, [escrows, search, selectedStatuses]);

  const toggleStatus = (status: EscrowStatus) => {
    setSelectedStatuses(
      selectedStatuses.includes(status)
        ? selectedStatuses.filter((s) => s !== status)
        : [...selectedStatuses, status]
    );
  };

  const clearFilters = () => {
    setSearch("");
    setSelectedStatuses([]);
  };

  return (
    <main className="container">
      <header className="header">
        <div className="header-row">
          <div>
            <h1>{t("pageTitle")}</h1>
            <p>{t("pageDescription")}</p>
          </div>
          <CopyViewLinkButton />
        </div>
      </header>

      {escrows.length > 0 && <EscrowSummary escrows={escrows} />}

      {escrows.length > 0 && (
        <EscrowFilters
          search={search}
          onSearchChange={setSearch}
          selectedStatuses={selectedStatuses}
          onToggleStatus={toggleStatus}
          onClearFilters={clearFilters}
        />
      )}

      {/* Loading skeleton */}
      {loading && (
        <section className="grid" aria-busy="true" aria-label={t("loading")}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              style={{
                border: "1px solid #e5e7eb",
                borderRadius: "0.5rem",
                padding: "1rem",
                background: "#fff",
                minHeight: "10rem",
                animation: "pulse 1.5s ease-in-out infinite",
              }}
            />
          ))}
        </section>
      )}

      {/* Error state */}
      {!loading && error && (
        <div
          style={{
            textAlign: "center",
            padding: "3rem 1rem",
            color: "#991b1b",
          }}
        >
          <p style={{ margin: "0 0 1rem", fontWeight: 500 }}>
            {t("error.title")}
          </p>
          <p
            style={{
              margin: "0 0 1.5rem",
              fontSize: "0.875rem",
              color: "#6b7280",
            }}
          >
            {error}
          </p>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            {t("error.tryAgain")}
          </Button>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && visibleEscrows.length === 0 && (
        <EmptyState
          icon={<WalletIcon size={28} />}
          title={
            escrows.length === 0
              ? t("empty.noEscrows")
              : t("empty.noResults")
          }
          description={
            escrows.length === 0
              ? t("empty.noEscrowsDescription")
              : t("empty.noResultsDescription")
          }
          primaryAction={
            escrows.length === 0
              ? { label: "Browse the store", href: "/store" }
              : { label: "Reset filters", onClick: clearFilters }
          }
          secondaryAction={
            escrows.length === 0
              ? { label: "View orders", href: "/orders" }
              : undefined
          }
        />
      )}

      {/* Escrow list */}
      {!loading && !error && visibleEscrows.length > 0 && (
        <section className="grid" aria-label={t("list")}>
          {visibleEscrows.map((escrow) => (
            <EscrowCard
              key={escrow.escrowId}
              escrow={escrow}
              href={`/escrows/${escrow.escrowId}`}
            />
          ))}
        </section>
      )}
    </main>
  );
}
