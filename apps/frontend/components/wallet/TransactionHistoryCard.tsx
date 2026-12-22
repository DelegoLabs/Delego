"use client";

import { useState } from "react";
import { Button, Card } from "@delegolabs/ui";
import {
  useTransactionHistory,
  type TransactionFilter,
  type WalletTransaction,
} from "../../hooks/useTransactionHistory";

export interface TransactionHistoryCardProps {
  address: string | null;
  horizonUrl: string;
  networkId: "testnet" | "mainnet";
  isConnected: boolean;
}

const FILTERS: { value: TransactionFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "payments", label: "Payments" },
  { value: "contract", label: "Contract Calls" },
];

const CATEGORY_LABEL: Record<WalletTransaction["category"], string> = {
  payment: "Payment",
  escrow: "Escrow",
  allowance: "Allowance",
  contract: "Contract call",
  other: "Operation",
};

export function stellarExpertTxUrl(
  transactionHash: string,
  networkId: "testnet" | "mainnet"
): string {
  const explorer = networkId === "mainnet" ? "public" : "testnet";
  return `https://stellar.expert/explorer/${explorer}/tx/${transactionHash}`;
}

function formatAmount(tx: WalletTransaction): string {
  if (!tx.amount) return "";
  const value = Number(tx.amount);
  const display = Number.isFinite(value)
    ? value.toLocaleString(undefined, { maximumFractionDigits: 7 })
    : tx.amount;
  return `${display} ${tx.assetCode ?? ""}`.trim();
}

function shortAddress(value?: string): string {
  if (!value) return "—";
  if (value.length <= 12) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

/**
 * Paginated "Recent Transactions" card (#1343). Fetches Horizon operations,
 * filters them by type and deep-links every transaction to Stellar Expert.
 */
export function TransactionHistoryCard({
  address,
  horizonUrl,
  networkId,
  isConnected,
}: TransactionHistoryCardProps) {
  const [filter, setFilter] = useState<TransactionFilter>("all");
  const history = useTransactionHistory(
    address,
    horizonUrl,
    isConnected,
    filter
  );

  if (!isConnected || !address) return null;

  return (
    <Card title="Recent Transactions" ariaLabel="Recent wallet transactions">
      <div
        style={{ display: "flex", flexDirection: "column", gap: "0.875rem" }}
      >
        <div
          role="group"
          aria-label="Filter transactions by type"
          style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}
        >
          {FILTERS.map((option) => {
            const active = filter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(option.value)}
                style={{
                  padding: "0.375rem 0.75rem",
                  borderRadius: "999px",
                  border: active ? "1px solid #2563eb" : "1px solid #d1d5db",
                  background: active ? "#eff6ff" : "#fff",
                  color: active ? "#1d4ed8" : "#374151",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {history.status === "loading" ? (
          <p
            role="status"
            style={{ margin: 0, color: "#6b7280", fontSize: "0.8125rem" }}
          >
            Loading transactions…
          </p>
        ) : history.status === "error" ? (
          <div
            role="alert"
            style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}
          >
            <span style={{ color: "#dc2626", fontSize: "0.8125rem" }}>
              {history.error ?? "Could not load transaction history."}
            </span>
            <Button variant="secondary" onClick={history.refresh}>
              Retry
            </Button>
          </div>
        ) : history.transactions.length === 0 ? (
          <p style={{ margin: 0, color: "#6b7280", fontSize: "0.8125rem" }}>
            No transactions found for this filter.
          </p>
        ) : (
          <ul
            style={{
              listStyle: "none",
              margin: 0,
              padding: 0,
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
            }}
          >
            {history.transactions.map((tx) => {
              const amount = formatAmount(tx);
              return (
                <li
                  key={tx.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.75rem",
                    flexWrap: "wrap",
                    padding: "0.625rem 0.75rem",
                    border: "1px solid #e5e7eb",
                    borderRadius: "0.5rem",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.125rem",
                      minWidth: 0,
                    }}
                  >
                    <span style={{ fontSize: "0.8125rem", fontWeight: 600 }}>
                      {CATEGORY_LABEL[tx.category]}
                      {amount ? ` · ${amount}` : ""}
                      {!tx.successful ? " · Failed" : ""}
                    </span>
                    <span style={{ fontSize: "0.75rem", color: "#6b7280" }}>
                      {tx.direction === "sent"
                        ? "To"
                        : tx.direction === "received"
                          ? "From"
                          : "Account"}{" "}
                      {shortAddress(tx.counterparty)}
                      {tx.createdAt
                        ? ` · ${new Date(tx.createdAt).toLocaleDateString()}`
                        : ""}
                    </span>
                  </div>
                  {tx.transactionHash ? (
                    <a
                      href={stellarExpertTxUrl(tx.transactionHash, networkId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`View transaction ${tx.transactionHash} on Stellar Expert`}
                      style={{
                        fontSize: "0.75rem",
                        color: "#2563eb",
                        fontWeight: 600,
                      }}
                    >
                      Stellar Expert ↗
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        <nav
          aria-label="Transaction history pagination"
          style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
        >
          <button
            type="button"
            onClick={history.previousPage}
            disabled={!history.hasPrevious || history.status === "loading"}
            style={{
              padding: "0.375rem 0.75rem",
              borderRadius: "0.5rem",
              border: "1px solid #d1d5db",
              cursor:
                !history.hasPrevious || history.status === "loading"
                  ? "not-allowed"
                  : "pointer",
            }}
          >
            Previous
          </button>
          <span style={{ fontSize: "0.75rem", color: "#6b7280" }}>
            Page {history.pageIndex + 1}
          </span>
          <button
            type="button"
            onClick={history.nextPage}
            disabled={!history.hasNext || history.status === "loading"}
            style={{
              padding: "0.375rem 0.75rem",
              borderRadius: "0.5rem",
              border: "1px solid #d1d5db",
              cursor:
                !history.hasNext || history.status === "loading"
                  ? "not-allowed"
                  : "pointer",
            }}
          >
            Next
          </button>
        </nav>
      </div>
    </Card>
  );
}
