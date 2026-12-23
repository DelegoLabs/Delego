/**
 * AssetBreakdownTable Component
 *
 * Renders an asset breakdown table (Asset Code, Balance, Issuer Domain via TOML lookup, Explorer link).
 * Formats numbers, handles XLM native asset, and links to stellar.expert according to network.
 * Anchor-backed assets (e.g. USDC, EURC) get Deposit/Withdraw row actions that start a
 * SEP-0024 transfer and open the interactive anchor modal.
 */

"use client";

import { useMemo, useState } from "react";
import type { Sep0024InteractiveSession } from "@delegolabs/types";
import type { HorizonBalance } from "../../hooks/useBalanceHistory";
import { useTomlCache } from "../../hooks/useTomlCache";
import {
  initiateSep24Transfer,
  isSep24SupportedAsset,
} from "../../lib/anchor/sep24";
import { Sep24InteractiveModal } from "./Sep24InteractiveModal";

export interface AssetBreakdownTableProps {
  balances: HorizonBalance[];
  horizonUrl: string;
  isLiveNetwork: boolean;
  /** Stellar account the SEP-0024 transfer is initiated for. */
  account?: string;
  /** Optional SEP-0024 auth token forwarded to the anchor. */
  authToken?: string;
  /** Called after a deposit/withdrawal completes so balances can be refreshed. */
  onRefreshBalance?: () => Promise<void> | void;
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
  account,
  authToken,
  onRefreshBalance,
}: AssetBreakdownTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("asset");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [session, setSession] = useState<Sep0024InteractiveSession | null>(
    null
  );
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);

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

  const handleTransfer = async (
    assetCode: string,
    action: "deposit" | "withdraw"
  ) => {
    const actionKey = `${assetCode}:${action}`;
    setPendingAction(actionKey);
    setTransferError(null);
    try {
      const nextSession = await initiateSep24Transfer({
        assetCode,
        action,
        account: account ?? "",
        authToken,
      });
      setSession(nextSession);
    } catch (err) {
      setTransferError(
        err instanceof Error
          ? err.message
          : "Could not start the anchor transfer. Please try again."
      );
    } finally {
      setPendingAction(null);
    }
  };

  const closeModal = () => setSession(null);

  // A status check that resolves late must only close the transfer it verified.
  const handleTransferSuccess = (transactionId: string) => {
    setSession((current) =>
      current?.transactionId === transactionId ? null : current
    );
  };

  if (!balances || balances.length === 0) {
    return null;
  }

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
            <th scope="col" className="text-right">
              Explorer
            </th>
            <th scope="col" className="text-right">
              Actions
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
            const supportsTransfer = !isNative && isSep24SupportedAsset(code);
            const depositKey = `${code}:deposit`;
            const withdrawKey = `${code}:withdraw`;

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
                <td className="text-right">
                  {supportsTransfer ? (
                    <div className="asset-row-actions">
                      <button
                        type="button"
                        className="asset-action-button deposit"
                        disabled={pendingAction !== null}
                        aria-label={`Deposit ${code}`}
                        onClick={() => void handleTransfer(code, "deposit")}
                      >
                        {pendingAction === depositKey ? "Opening…" : "Deposit"}
                      </button>
                      <button
                        type="button"
                        className="asset-action-button withdraw"
                        disabled={pendingAction !== null}
                        aria-label={`Withdraw ${code}`}
                        onClick={() => void handleTransfer(code, "withdraw")}
                      >
                        {pendingAction === withdrawKey
                          ? "Opening…"
                          : "Withdraw"}
                      </button>
                    </div>
                  ) : (
                    <span
                      className="asset-action-unavailable"
                      aria-hidden="true"
                    >
                      —
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {transferError && (
        <p className="asset-transfer-error" role="alert">
          {transferError}
        </p>
      )}
      <Sep24InteractiveModal
        // Remount per transfer so a pending check cannot write into the next one.
        key={session?.transactionId ?? "closed"}
        isOpen={session !== null}
        session={session}
        authToken={authToken}
        onClose={closeModal}
        onSuccess={handleTransferSuccess}
        onRefreshBalance={onRefreshBalance}
      />
    </div>
  );
}
