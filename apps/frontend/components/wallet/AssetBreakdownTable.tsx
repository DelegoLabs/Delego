/**
 * AssetBreakdownTable Component
 *
 * Renders an asset breakdown table (Asset Code, Balance, Issuer Domain via TOML lookup, Explorer link).
 * Formats numbers, handles XLM native asset, and links to stellar.expert according to network.
 */

"use client";

import { useMemo, useState } from "react";
import type { HorizonBalance } from "../../hooks/useBalanceHistory";
import { useTomlCache } from "../../hooks/useTomlCache";
import {
  normalizeSep24AssetCode,
  type Sep24Action,
  type Sep24AssetCode,
} from "../../lib/anchor/sep24";

export interface PendingSep24Action {
  assetCode: Sep24AssetCode;
  action: Sep24Action;
}

export interface AssetBreakdownTableProps {
  balances: HorizonBalance[];
  horizonUrl: string;
  isLiveNetwork: boolean;
  /** Invoked when the user triggers a SEP-0024 deposit or withdrawal from an anchor asset row. */
  onSep24Action?: (assetCode: Sep24AssetCode, action: Sep24Action) => void;
  /** Currently initiating SEP-0024 action, used to indicate busy state and prevent duplicate requests. */
  pendingSep24Action?: PendingSep24Action | null;
  /** Disables SEP-0024 row action buttons (e.g. while offline or in demo mode). */
  sep24Disabled?: boolean;
  /** Optional tooltip explaining why SEP-0024 row actions are disabled. */
  sep24DisabledReason?: string;
}

type SortKey = "asset" | "balance" | "domain";
type SortDirection = "asc" | "desc";

interface AssetRow {
  item: HorizonBalance;
  /** Original position, used to keep equal values in a stable order. */
  index: number;
  isNative: boolean;
  code: string;
  issuer?: string;
  domain: string;
  balance: number;
}

const assetCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function compareRows(a: AssetRow, b: AssetRow, key: SortKey): number {
  switch (key) {
    case "asset":
      return (
        assetCollator.compare(a.code, b.code) ||
        assetCollator.compare(a.issuer ?? "", b.issuer ?? "")
      );
    case "balance": {
      const aIsValid = Number.isFinite(a.balance);
      const bIsValid = Number.isFinite(b.balance);
      if (!aIsValid || !bIsValid) {
        return aIsValid === bIsValid ? 0 : aIsValid ? -1 : 1;
      }
      return a.balance - b.balance;
    }
    case "domain":
      return assetCollator.compare(a.domain, b.domain);
  }
}

interface SortableHeaderProps {
  label: string;
  column: SortKey;
  sortKey: SortKey;
  direction: SortDirection;
  onSort: (key: SortKey) => void;
}

function SortableHeader({
  label,
  column,
  sortKey,
  direction,
  onSort,
}: SortableHeaderProps) {
  const isActive = column === sortKey;

  return (
    <th
      scope="col"
      aria-sort={
        isActive ? (direction === "asc" ? "ascending" : "descending") : "none"
      }
    >
      <button
        type="button"
        className="asset-sort-button"
        onClick={() => onSort(column)}
      >
        {label}
        <span className="asset-sort-indicator" aria-hidden="true">
          {isActive ? (direction === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );
}

function getExplorerUrl(
  assetType: string,
  assetCode?: string,
  assetIssuer?: string,
  isLive?: boolean
): string {
  const baseUrl = isLive
    ? "https://stellar.expert/explorer/public"
    : "https://stellar.expert/explorer/testnet";

  if (assetType === "native" || !assetCode || !assetIssuer) {
    return `${baseUrl}/asset/XLM`;
  }

  return `${baseUrl}/asset/${encodeURIComponent(assetCode)}-${encodeURIComponent(assetIssuer)}`;
}

export function AssetBreakdownTable({
  balances,
  horizonUrl,
  isLiveNetwork,
  onSep24Action,
  pendingSep24Action = null,
  sep24Disabled = false,
  sep24DisabledReason,
}: AssetBreakdownTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("asset");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  // Extract issuer IDs for non-native assets
  const issuerIds = balances
    .filter((b) => b.asset_type !== "native" && !!b.asset_issuer)
    .map((b) => b.asset_issuer!);

  const { getIssuerDomain } = useTomlCache(issuerIds, horizonUrl);

  const rows = useMemo<AssetRow[]>(
    () =>
      balances.map((item, index) => {
        const isNative = item.asset_type === "native";
        const code = isNative ? "XLM" : (item.asset_code ?? "Unknown");
        const issuer = item.asset_issuer;
        const domain = isNative
          ? "stellar.org"
          : issuer
            ? getIssuerDomain(issuer)
            : "N/A";

        return {
          item,
          index,
          isNative,
          code,
          issuer,
          domain,
          balance: Number.parseFloat(item.balance),
        };
      }),
    [balances, getIssuerDomain]
  );

  const sortedRows = useMemo(() => {
    const directionMultiplier = sortDirection === "asc" ? 1 : -1;

    return [...rows].sort((a, b) => {
      const comparison = compareRows(a, b, sortKey);
      return comparison === 0
        ? a.index - b.index
        : comparison * directionMultiplier;
    });
  }, [rows, sortKey, sortDirection]);

  const handleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDirection("asc");
  };

  if (!balances || balances.length === 0) {
    return null;
  }

  const showSep24Actions = typeof onSep24Action === "function";
  const isAnySep24Pending = pendingSep24Action !== null;

  return (
    <div className="asset-table-wrap">
      <table className="asset-table" aria-label="Asset balances breakdown">
        <thead>
          <tr>
            <SortableHeader
              label="Asset"
              column="asset"
              sortKey={sortKey}
              direction={sortDirection}
              onSort={handleSort}
            />
            <SortableHeader
              label="Balance"
              column="balance"
              sortKey={sortKey}
              direction={sortDirection}
              onSort={handleSort}
            />
            <SortableHeader
              label="Issuer Domain"
              column="domain"
              sortKey={sortKey}
              direction={sortDirection}
              onSort={handleSort}
            />
            {showSep24Actions && (
              <th scope="col" className="text-right">
                Actions
              </th>
            )}
            <th scope="col" className="text-right">
              Explorer
            </th>
          </tr>
        </thead>
        <tbody>
          {sortedRows.map(({ item, index, isNative, code, issuer, domain }) => {
            const explorerUrl = getExplorerUrl(
              item.asset_type,
              item.asset_code,
              item.asset_issuer,
              isLiveNetwork
            );
            const sep24AssetCode = isNative
              ? null
              : normalizeSep24AssetCode(code);
            const isPendingDeposit =
              sep24AssetCode !== null &&
              pendingSep24Action?.assetCode === sep24AssetCode &&
              pendingSep24Action.action === "deposit";
            const isPendingWithdraw =
              sep24AssetCode !== null &&
              pendingSep24Action?.assetCode === sep24AssetCode &&
              pendingSep24Action.action === "withdraw";
            const actionButtonsDisabled = sep24Disabled || isAnySep24Pending;
            const actionButtonTitle = sep24Disabled
              ? sep24DisabledReason
              : undefined;

            return (
              <tr key={code + (issuer ?? "") + index}>
                <td>
                  <div className="asset-code-cell">
                    <span
                      className={`asset-avatar ${isNative ? "native" : ""}`}
                    >
                      {code.slice(0, 3).toUpperCase()}
                    </span>
                    <div>
                      <span className="asset-code-badge">{code}</span>
                      {isNative && (
                        <span className="asset-subtitle">Native Token</span>
                      )}
                    </div>
                  </div>
                </td>
                <td className="font-mono">
                  {parseFloat(item.balance).toLocaleString(undefined, {
                    maximumFractionDigits: 7,
                    minimumFractionDigits: 2,
                  })}
                </td>
                <td>
                  <span className="asset-issuer-domain">{domain}</span>
                </td>
                {showSep24Actions && (
                  <td className="text-right">
                    {sep24AssetCode ? (
                      <div className="asset-row-actions">
                        <button
                          type="button"
                          className="asset-action-btn asset-action-btn--deposit"
                          onClick={() =>
                            onSep24Action(sep24AssetCode, "deposit")
                          }
                          disabled={actionButtonsDisabled}
                          aria-busy={isPendingDeposit || undefined}
                          aria-label={`Deposit ${code}`}
                          title={actionButtonTitle}
                        >
                          {isPendingDeposit ? "Deposit…" : "Deposit"}
                        </button>
                        <button
                          type="button"
                          className="asset-action-btn asset-action-btn--withdraw"
                          onClick={() =>
                            onSep24Action(sep24AssetCode, "withdraw")
                          }
                          disabled={actionButtonsDisabled}
                          aria-busy={isPendingWithdraw || undefined}
                          aria-label={`Withdraw ${code}`}
                          title={actionButtonTitle}
                        >
                          {isPendingWithdraw ? "Withdraw…" : "Withdraw"}
                        </button>
                      </div>
                    ) : (
                      <span
                        className="asset-actions-unavailable"
                        aria-hidden="true"
                      >
                        —
                      </span>
                    )}
                  </td>
                )}
                <td className="text-right">
                  <a
                    href={explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="asset-explorer-link"
                    title={`View ${code} on Stellar Expert`}
                    aria-label={`View ${code} on Stellar Expert explorer`}
                  >
                    View ↗
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
