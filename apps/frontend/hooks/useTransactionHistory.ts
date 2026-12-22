"use client";

/**
 * Wallet transaction history (#1343).
 *
 * Reads the connected account's operations from Horizon and normalises them
 * into a small, UI-friendly shape. Payments map directly onto Horizon's
 * payment operations; Soroban contract invocations are surfaced as contract
 * calls and tagged as escrow or allowance activity when the operation payload
 * names those concepts.
 */

import { useCallback, useEffect, useMemo, useState } from "react";

export type TransactionFilter = "all" | "payments" | "contract";

export type TransactionCategory =
  "payment" | "escrow" | "allowance" | "contract" | "other";

export interface WalletTransaction {
  id: string;
  /** Raw Horizon operation type, e.g. "payment" or "invoke_host_function". */
  operationType: string;
  category: TransactionCategory;
  direction: "sent" | "received" | "unknown";
  amount?: string;
  assetCode?: string;
  counterparty?: string;
  createdAt: string;
  transactionHash: string;
  successful: boolean;
}

export interface TransactionHistoryState {
  transactions: WalletTransaction[];
  status: "idle" | "loading" | "error";
  error: string | null;
  pageIndex: number;
  hasNext: boolean;
  hasPrevious: boolean;
  nextPage: () => void;
  previousPage: () => void;
  refresh: () => void;
}

export const TRANSACTION_PAGE_SIZE = 20;

const PAYMENT_TYPES = new Set([
  "payment",
  "path_payment_strict_send",
  "path_payment_strict_receive",
  "create_account",
  "account_merge",
]);

interface HorizonOperationRecord {
  id?: string;
  paging_token?: string;
  transaction_hash?: string;
  transaction_successful?: boolean;
  created_at?: string;
  type?: string;
  source_account?: string;
  from?: string;
  to?: string;
  funder?: string;
  account?: string;
  amount?: string;
  starting_balance?: string;
  asset_type?: string;
  asset_code?: string;
  function?: string;
  parameters?: unknown;
  address?: string;
  asset_balance_changes?: {
    amount?: string;
    asset_type?: string;
    asset_code?: string;
  }[];
}

interface HorizonOperationsPage {
  _embedded?: { records?: HorizonOperationRecord[] };
  _links?: {
    next?: { href?: string };
    prev?: { href?: string };
  };
}

function assetCodeFor(
  assetType?: string,
  assetCode?: string
): string | undefined {
  if (assetType === "native") return "XLM";
  return assetCode;
}

/** True when an operation belongs to the "Payments" filter. */
export function isPaymentOperation(category: TransactionCategory): boolean {
  return category === "payment";
}

/** True when an operation belongs to the "Contract Calls" filter. */
export function isContractOperation(category: TransactionCategory): boolean {
  return (
    category === "contract" || category === "escrow" || category === "allowance"
  );
}

/** Classifies a raw Horizon operation into a UI category. */
export function classifyOperation(
  record: HorizonOperationRecord
): TransactionCategory {
  const type = record.type ?? "";
  if (PAYMENT_TYPES.has(type)) return "payment";
  if (type !== "invoke_host_function") return "other";

  const haystack = [
    record.function,
    record.address,
    JSON.stringify(record.parameters ?? ""),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (haystack.includes("escrow")) return "escrow";
  if (haystack.includes("allowance") || haystack.includes("approve")) {
    return "allowance";
  }
  return "contract";
}

/** Converts a Horizon operation record into the normalised UI shape. */
export function mapHorizonOperation(
  record: HorizonOperationRecord,
  account: string
): WalletTransaction {
  const category = classifyOperation(record);

  let direction: WalletTransaction["direction"] = "unknown";
  if (record.from || record.funder) {
    const sender = record.from ?? record.funder;
    if (sender === account) direction = "sent";
    else if ((record.to ?? record.account) === account) direction = "received";
  } else if (record.to === account || record.account === account) {
    direction = "received";
  }

  let amount = record.amount ?? record.starting_balance;
  let assetCode = record.amount
    ? assetCodeFor(record.asset_type, record.asset_code)
    : record.starting_balance
      ? "XLM"
      : assetCodeFor(record.asset_type, record.asset_code);

  if (!amount && record.asset_balance_changes?.length) {
    const change = record.asset_balance_changes[0];
    amount = change.amount;
    assetCode = assetCodeFor(change.asset_type, change.asset_code);
  }

  const counterparty =
    direction === "sent"
      ? (record.to ?? record.account)
      : direction === "received"
        ? (record.from ?? record.funder)
        : record.source_account;

  return {
    id: record.id ?? record.paging_token ?? record.transaction_hash ?? "",
    operationType: record.type ?? "unknown",
    category,
    direction,
    amount,
    assetCode,
    counterparty,
    createdAt: record.created_at ?? "",
    transactionHash: record.transaction_hash ?? "",
    successful: record.transaction_successful !== false,
  };
}

function operationsBaseUrl(horizonUrl: string, address: string): string {
  const horizon = horizonUrl.replace(/\/+$/, "");
  return `${horizon}/accounts/${encodeURIComponent(address)}/operations?order=desc&limit=${TRANSACTION_PAGE_SIZE}`;
}

const IDLE_STATE = {
  transactions: [] as WalletTransaction[],
  status: "idle" as const,
  error: null,
  pageIndex: 0,
  hasNext: false,
  hasPrevious: false,
};

interface Navigation {
  key: string;
  pageUrl: string;
  pageIndex: number;
}

export function useTransactionHistory(
  address: string | null,
  horizonUrl: string,
  enabled: boolean,
  filter: TransactionFilter = "all"
): TransactionHistoryState {
  const baseUrl = useMemo(
    () => (address ? operationsBaseUrl(horizonUrl, address) : ""),
    [address, horizonUrl]
  );

  const [navigation, setNavigation] = useState<Navigation>({
    key: baseUrl,
    pageUrl: baseUrl,
    pageIndex: 0,
  });
  const [records, setRecords] = useState<WalletTransaction[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [links, setLinks] = useState<{
    next: string | null;
    prev: string | null;
  }>({
    next: null,
    prev: null,
  });
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    setNavigation((prev) =>
      prev.key === baseUrl
        ? prev
        : { key: baseUrl, pageUrl: baseUrl, pageIndex: 0 }
    );
  }, [baseUrl]);

  const currentUrl = navigation.key === baseUrl ? navigation.pageUrl : baseUrl;

  useEffect(() => {
    if (!address || !enabled) {
      setRecords([]);
      setStatus("idle");
      setError(null);
      setLinks({ next: null, prev: null });
      return;
    }

    if (navigation.key !== baseUrl) return;

    let active = true;
    setStatus("loading");
    setError(null);

    const load = async () => {
      try {
        const res = await fetch(currentUrl);
        if (res.status === 404) {
          if (!active) return;
          setRecords([]);
          setLinks({ next: null, prev: null });
          setStatus("idle");
          return;
        }
        if (!res.ok) {
          throw new Error(`Horizon operations fetch failed (${res.status}).`);
        }
        const page = (await res.json()) as HorizonOperationsPage;
        const mapped = (page._embedded?.records ?? []).map((record) =>
          mapHorizonOperation(record, address)
        );
        if (!active) return;
        setRecords(mapped);
        setLinks({
          next: page._links?.next?.href ?? null,
          prev: page._links?.prev?.href ?? null,
        });
        setStatus("idle");
      } catch (err) {
        if (!active) return;
        setRecords([]);
        setLinks({ next: null, prev: null });
        setError(
          err instanceof Error
            ? err.message
            : "Could not load transaction history."
        );
        setStatus("error");
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [address, enabled, currentUrl, navigation.key, baseUrl, refreshToken]);

  const nextPage = useCallback(() => {
    setNavigation((prev) => {
      if (prev.key !== baseUrl || !links.next) return prev;
      return {
        key: prev.key,
        pageUrl: links.next,
        pageIndex: prev.pageIndex + 1,
      };
    });
  }, [baseUrl, links.next]);

  const previousPage = useCallback(() => {
    setNavigation((prev) => {
      if (prev.key !== baseUrl || prev.pageIndex === 0) return prev;
      if (!links.prev) {
        return { key: prev.key, pageUrl: baseUrl, pageIndex: 0 };
      }
      return {
        key: prev.key,
        pageUrl: links.prev,
        pageIndex: prev.pageIndex - 1,
      };
    });
  }, [baseUrl, links.prev]);

  const refresh = useCallback(() => setRefreshToken((token) => token + 1), []);

  const transactions = useMemo(() => {
    if (filter === "payments") {
      return records.filter((tx) => isPaymentOperation(tx.category));
    }
    if (filter === "contract") {
      return records.filter((tx) => isContractOperation(tx.category));
    }
    return records;
  }, [records, filter]);

  if (!address || !enabled) {
    return { ...IDLE_STATE, nextPage, previousPage, refresh };
  }

  return {
    transactions,
    status,
    error,
    pageIndex: navigation.pageIndex,
    hasNext: Boolean(links.next),
    hasPrevious: navigation.pageIndex > 0,
    nextPage,
    previousPage,
    refresh,
  };
}
