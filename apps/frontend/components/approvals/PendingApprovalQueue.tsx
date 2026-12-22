"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Amount, Badge, Button, type BadgeTone } from "@delegolabs/ui";
import {
  canSignPendingApproval,
  formatExpiryLabel,
  pendingApprovalUrgency,
  sortPendingApprovals,
  type PendingApprovalItem,
  type PendingApprovalUrgency,
} from "../../lib/pendingApprovals";
import { runBatch, summarizeBatch, type BatchItemResult } from "../../lib/batchRunner";
import { useCurrency } from "../../hooks/useCurrency";
import { useOsNotifications } from "../../hooks/useOsNotifications";

export interface PendingApprovalQueueProps {
  items: PendingApprovalItem[];
  /** Connected wallet address — the identity that would provide the signature. */
  signerAddress: string | null;
  /** Order IDs with an in-flight signature; their row's button is disabled. */
  signingIds?: ReadonlySet<string>;
  /**
   * Approves + signs `orderId`. Throw to surface a row-level error.
   * Bulk signing passes `{ silent: true }` so the caller can skip its
   * per-item announcement and let the action bar report the batch once.
   */
  onSign: (
    orderId: string,
    options?: { silent?: boolean }
  ) => Promise<unknown> | unknown;
  /** Clock used for expiry countdowns; defaults to the caller passing `useNow()`. */
  now?: Date;
  loading?: boolean;
  /** Shown above the list when the queue couldn't be loaded. */
  error?: string | null;
  onRetry?: () => void;
}

interface RowStatus {
  status: "success" | "error";
  message?: string;
}

interface BulkProgress {
  completed: number;
  total: number;
}

type BulkSummary = { success: number; error: number; skipped: number };

const SIGNING_FAILED_MESSAGE = "Signing failed. Please try again.";

function bulkSummaryText(summary: BulkSummary): string {
  const parts = [`${summary.success} signed`];
  if (summary.error > 0) parts.push(`${summary.error} failed`);
  if (summary.skipped > 0) parts.push(`${summary.skipped} skipped`);
  return `Bulk sign complete: ${parts.join(", ")}.`;
}

const URGENCY_TONES: Record<PendingApprovalUrgency, BadgeTone> = {
  expired: "neutral",
  critical: "error",
  warning: "warning",
  normal: "info",
};

/** `GABCD…WXYZ` for scan-friendly display of Stellar addresses. */
export function shortenAddress(address: string): string {
  return address.length <= 12 ? address : `${address.slice(0, 5)}…${address.slice(-4)}`;
}

/**
 * The multi-sig approval queue (#780): every transaction still waiting on a
 * secondary signature, most urgent first, each with a 1-click "Approve & sign"
 * action. Rows the connected signer can't act on (their own request, or an
 * expired window) stay visible but disabled, with the reason spelled out —
 * hiding them would hide work a colleague still has to do.
 */
export function PendingApprovalQueue({
  items,
  signerAddress,
  signingIds,
  onSign,
  now,
  loading,
  error,
  onRetry,
}: PendingApprovalQueueProps) {
  const { currencyId, rate } = useCurrency();
  const {
    supported: osNotificationsSupported,
    permission: osNotificationPermission,
    enabled: osNotificationsEnabled,
    setEnabled: setOsNotificationsEnabled,
    requestPermission: requestOsNotificationPermission,
  } = useOsNotifications();
  const [rowStatus, setRowStatus] = useState<Record<string, RowStatus>>({});
  const [inFlightId, setInFlightId] = useState<string | null>(null);
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<BulkProgress | null>(null);
  const [bulkSummary, setBulkSummary] = useState<BulkSummary | null>(null);
  const [bulkResults, setBulkResults] = useState<
    BatchItemResult<PendingApprovalItem, unknown>[] | null
  >(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const busyIds = new Set<string>([
    ...(signingIds ?? []),
    ...(inFlightId ? [inFlightId] : []),
  ]);
  const ordered = useMemo(() => sortPendingApprovals(items), [items]);
  const urgentItems = useMemo(
    () =>
      ordered.filter((item) => {
        const urgency = pendingApprovalUrgency(item, now);
        return urgency === "critical" || urgency === "warning";
      }),
    [ordered, now]
  );
  const visible = urgentOnly ? urgentItems : ordered;

  // Only rows the connected signer may actually act on are selectable.
  const eligibleIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of ordered) {
      if (canSignPendingApproval(item, signerAddress, now).allowed) {
        ids.add(item.orderId);
      }
    }
    return ids;
  }, [ordered, signerAddress, now]);

  const visibleEligibleIds = useMemo(
    () =>
      visible
        .filter((item) => eligibleIds.has(item.orderId))
        .map((item) => item.orderId),
    [visible, eligibleIds]
  );
  const allVisibleSelected =
    visibleEligibleIds.length > 0 &&
    visibleEligibleIds.every((id) => selectedIds.has(id));
  const someVisibleSelected = visibleEligibleIds.some((id) => selectedIds.has(id));

  // Drop selections that stop being signable (wallet disconnected, window
  // closed, or the row left the queue after a successful signature).
  useEffect(() => {
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (eligibleIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [eligibleIds]);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected && !allVisibleSelected;
    }
  }, [someVisibleSelected, allVisibleSelected]);

  function toggleSelected(orderId: string) {
    if (!eligibleIds.has(orderId)) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of visibleEligibleIds) {
        if (allVisibleSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  async function handleOsNotificationToggle(checked: boolean) {
    if (!checked) {
      setOsNotificationsEnabled(false);
      return;
    }
    if (osNotificationPermission === "granted") {
      setOsNotificationsEnabled(true);
      return;
    }
    const result = await requestOsNotificationPermission();
    setOsNotificationsEnabled(result === "granted");
  }

  async function handleSign(orderId: string) {
    setInFlightId(orderId);
    setRowStatus((prev) => {
      const next = { ...prev };
      delete next[orderId];
      return next;
    });
    try {
      await onSign(orderId);
      setRowStatus((prev) => ({ ...prev, [orderId]: { status: "success" } }));
    } catch (err) {
      setRowStatus((prev) => ({
        ...prev,
        [orderId]: {
          status: "error",
          message: err instanceof Error ? err.message : SIGNING_FAILED_MESSAGE,
        },
      }));
    } finally {
      setInFlightId(null);
    }
  }

  /**
   * Signs every selected transaction one at a time (concurrency 1) so a
   * failure is isolated to its own row and the bar can report live progress.
   */
  async function handleSignSelected() {
    if (bulkRunning) return;
    const targets = ordered.filter((item) => selectedIds.has(item.orderId));
    if (targets.length === 0) return;

    setBulkRunning(true);
    setBulkSummary(null);
    setBulkResults(null);
    setBulkProgress({ completed: 0, total: targets.length });
    setRowStatus((prev) => {
      const next = { ...prev };
      for (const target of targets) delete next[target.orderId];
      return next;
    });

    const results = await runBatch(
      targets,
      async (item) => {
        const result = await onSign(item.orderId, { silent: true });
        if (result === false) throw new Error(SIGNING_FAILED_MESSAGE);
        return result;
      },
      {
        concurrency: 1,
        isEligible: (item) => {
          const check = canSignPendingApproval(item, signerAddress, now);
          return check.allowed
            ? { eligible: true }
            : { eligible: false, reason: check.reason };
        },
        onItemSettled: (result) => {
          if (result.status !== "skipped") {
            setRowStatus((prev) => ({
              ...prev,
              [result.item.orderId]:
                result.status === "success"
                  ? { status: "success" }
                  : {
                      status: "error",
                      message: result.error ?? SIGNING_FAILED_MESSAGE,
                    },
            }));
          }
          setBulkProgress((prev) =>
            prev ? { ...prev, completed: prev.completed + 1 } : prev
          );
        },
      }
    );

    setBulkSummary(summarizeBatch(results));
    setBulkResults(results);
    setBulkRunning(false);
    setBulkProgress(null);
    setSelectedIds(new Set());
  }

  if (loading && items.length === 0) {
    return (
      <div className="card skeleton" data-testid="pending-approvals-loading">
        <div className="skeleton-title" />
        <div className="skeleton-text" />
        <div className="skeleton-button" />
      </div>
    );
  }

  return (
    <section className="pending-approvals" aria-label="Approvals awaiting your signature">
      {error && (
        <div className="settings-status error" role="alert">
          {error}
          {onRetry && (
            <>
              {" "}
              <button type="button" className="focus-visible-ring" onClick={onRetry}>
                Try again
              </button>
            </>
          )}
        </div>
      )}

      <div className="pending-approvals-toolbar">
        <div className="pending-approvals-toolbar-group">
          <button
            type="button"
            className={`pending-approvals-filter-chip focus-visible-ring${
              urgentOnly ? " pending-approvals-filter-chip-active" : ""
            }`}
            aria-pressed={urgentOnly}
            onClick={() => setUrgentOnly((prev) => !prev)}
            data-testid="pending-approvals-urgent-filter"
          >
            Urgent / Expiring soon
            {urgentItems.length > 0 && (
              <span className="pending-approvals-filter-count">
                {urgentItems.length}
              </span>
            )}
          </button>

          {ordered.length > 0 && (
            <label className="pending-approvals-select-all">
              <input
                ref={selectAllRef}
                type="checkbox"
                checked={allVisibleSelected}
                disabled={visibleEligibleIds.length === 0 || bulkRunning}
                onChange={toggleSelectAll}
                aria-label={
                  allVisibleSelected
                    ? "Deselect all signable approvals"
                    : "Select all signable approvals"
                }
                data-testid="pending-approvals-select-all"
              />
              <span>
                {allVisibleSelected ? "Deselect all" : "Select all"} (
                {visibleEligibleIds.length})
              </span>
            </label>
          )}
        </div>

        {osNotificationsSupported && (
          <label
            className="pending-approvals-notify-toggle"
            data-testid="pending-approvals-os-notify-toggle"
          >
            <input
              type="checkbox"
              checked={osNotificationsEnabled && osNotificationPermission === "granted"}
              disabled={osNotificationPermission === "denied"}
              onChange={(e) => void handleOsNotificationToggle(e.target.checked)}
            />
            <span>
              {osNotificationPermission === "denied"
                ? "OS notifications (blocked in browser)"
                : "OS notifications"}
            </span>
          </label>
        )}
      </div>

      {bulkSummary && (
        <div
          className="pending-approvals-bulk-summary"
          role="status"
          data-testid="pending-approvals-bulk-summary"
        >
          <p style={{ margin: 0 }}>{bulkSummaryText(bulkSummary)}</p>
          {bulkResults && bulkResults.length > 0 && (
            <ul
              className="pending-approvals-bulk-results"
              data-testid="pending-approvals-bulk-results"
            >
              {bulkResults.map((result) => (
                <li key={result.item.orderId}>
                  <strong>{result.item.orderId}</strong>:{" "}
                  {result.status === "success"
                    ? "Signed"
                    : result.status === "error"
                      ? `Failed — ${result.error ?? SIGNING_FAILED_MESSAGE}`
                      : `Skipped — ${result.error ?? "Not eligible"}`}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {ordered.length === 0 ? (
        <p className="pending-approvals-empty" data-testid="pending-approvals-empty">
          Nothing is waiting on a second signature. High-value team requests that still need
          your approval will appear here.
        </p>
      ) : visible.length === 0 ? (
        <div className="pending-approvals-empty" data-testid="pending-approvals-urgent-empty">
          <p style={{ margin: 0 }}>No urgent or expiring approvals right now.</p>
          <button
            type="button"
            className="pending-approvals-filter-chip focus-visible-ring"
            onClick={() => setUrgentOnly(false)}
          >
            Show all
          </button>
        </div>
      ) : (
        <ul className="pending-approvals-list">
          {visible.map((item) => {
            const check = canSignPendingApproval(item, signerAddress, now);
            const urgency = pendingApprovalUrgency(item, now);
            const busy = busyIds.has(item.orderId);
            const reasonId = `pending-approval-reason-${item.orderId}`;
            const isRequester = signerAddress !== null && item.requestedBy === signerAddress;
            return (
              <li
                key={item.orderId}
                className={`pending-approvals-item pending-approvals-item-${urgency}`}
                data-testid={`pending-approval-${item.orderId}`}
              >
                <div className="pending-approvals-item-select">
                  <input
                    type="checkbox"
                    aria-label={`Select ${item.orderId}`}
                    checked={selectedIds.has(item.orderId)}
                    disabled={!check.allowed || bulkRunning}
                    onChange={() => toggleSelected(item.orderId)}
                    aria-describedby={check.reason ? reasonId : undefined}
                  />
                </div>

                <div className="pending-approvals-item-main">
                  <p className="pending-approvals-item-title">
                    <strong>{item.orderId}</strong>
                    <span className="stat-label">
                      {" "}
                      to {shortenAddress(item.recipient)}
                    </span>
                  </p>
                  <p className="stat-label" style={{ margin: 0 }}>
                    Requested by{" "}
                    {isRequester ? "you" : shortenAddress(item.requestedBy)}
                  </p>
                </div>

                <div className="pending-approvals-item-side">
                  <p className="pending-approvals-item-amount">
                    <Amount
                      stroops={item.amountStroops}
                      currency={currencyId}
                      xlmUsdRate={rate?.xlmUsdRate}
                    />
                  </p>
                  <Badge tone={URGENCY_TONES[urgency]}>
                    {formatExpiryLabel(item, now)}
                  </Badge>
                </div>

                <div className="pending-approvals-item-action">
                  <Button
                    variant="primary"
                    onClick={() => void handleSign(item.orderId)}
                    disabled={!check.allowed || busy || bulkRunning}
                    loading={busy || undefined}
                    aria-describedby={check.reason ? reasonId : undefined}
                  >
                    {busy ? "Signing…" : "Approve & sign"}
                  </Button>
                  {check.reason && (
                    <p id={reasonId} className="stat-label" style={{ margin: 0 }}>
                      {check.reason}
                    </p>
                  )}
                  {rowStatus[item.orderId]?.status === "success" && (
                    <p
                      role="status"
                      className="pending-approvals-row-success"
                      style={{ margin: 0 }}
                    >
                      Signed
                    </p>
                  )}
                  {rowStatus[item.orderId]?.status === "error" && (
                    <p role="alert" className="settings-status error" style={{ margin: 0 }}>
                      {rowStatus[item.orderId]?.message}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {selectedIds.size > 0 && (
        <div
          role="region"
          aria-label="Bulk sign actions"
          className="pending-approvals-bulk-bar"
          data-testid="pending-approvals-bulk-bar"
        >
          <div className="pending-approvals-bulk-status">
            <span className="pending-approvals-bulk-count">
              {selectedIds.size} selected
            </span>
            {bulkProgress && (
              <span
                className="pending-approvals-bulk-progress"
                role="status"
                aria-live="polite"
              >
                Signing {bulkProgress.completed} of {bulkProgress.total}…
              </span>
            )}
          </div>
          <div className="pending-approvals-bulk-actions">
            <Button variant="ghost" size="sm" onClick={clearSelection} disabled={bulkRunning}>
              Clear selection
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleSignSelected()}
              disabled={bulkRunning || selectedIds.size === 0}
              loading={bulkRunning || undefined}
            >
              Sign selected ({selectedIds.size})
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
