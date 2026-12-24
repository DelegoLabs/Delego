"use client";

import { useCallback, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { Amount, Button, Card } from "@delegolabs/ui";
import type { RejectionReasonCode } from "@delegolabs/types";
import { useOrders } from "../../hooks/useOrders";
import { useAnnounce } from "../../hooks/useAnnounce";
import { useCurrency } from "../../hooks/useCurrency";
import { useNow } from "../../hooks/useNow";
import { useNotifications } from "../../hooks/useNotifications";
import { useApprovalNotifications } from "../../hooks/useApprovalNotifications";
import { useQueryParamState } from "../../hooks/useQueryParamState";
import {
  HIGH_VALUE_THRESHOLD_STROOPS,
  needsApproval,
  sortOrders,
  sumOrderTotals,
} from "../../lib/orders";
import { STALE_DIGEST_THRESHOLD_HOURS, countStaleApprovals } from "../../lib/approvals";
import { VirtualApprovalList } from "../../components/orders/VirtualApprovalList";
import { CopyViewLinkButton } from "../../components/filters/CopyViewLinkButton";
import { HelpLink } from "../../components/help/HelpLink";

const POLL_INTERVAL_MS = 15_000;

/**
 * The drawer and the offline-conflict cards are code-split so they only reach
 * the browser when they are actually needed (#784).
 *
 * ApprovalDrawer is the single largest module in this route's graph — it drags
 * in the biometric prompt, the yield toggle, and the approval-note UI, none of
 * which matter until an order is focused. It renders `null` while closed, so
 * gating it on `drawerOrder` costs nothing at rest; the same is true of the
 * conflict cards, which only exist while an offline replay is in conflict.
 * Together they were the difference between /approvals and its First Load JS
 * budget.
 */
const ApprovalDrawer = dynamic(() =>
  import("../../components/orders/ApprovalDrawer").then((m) => m.ApprovalDrawer)
);

const ConflictResolutionCard = dynamic(() =>
  import("../../components/offline/ConflictResolutionCard").then(
    (m) => m.ConflictResolutionCard
  )
);

/**
 * Approval workflow — review and approve/reject high-value orders.
 *
 * The queue is rendered via VirtualApprovalList (@tanstack/react-virtual)
 * so DOM node count stays bounded even with hundreds of pending approvals.
 * Hotkey navigation (j/k/a/r/Enter) and selection state live inside the
 * virtual list component, operating on logical indices rather than DOM refs
 * so they work correctly across virtual window edges.
 *
 * Cursor-pagination note: VirtualApprovalList is orthogonal to pagination.
 * Append new pages to `queue` as they arrive; the virtualizer gains rows
 * automatically without any changes to this file.
 */
export default function ApprovalsPage() {
  const t = useTranslations("approvals");
  const { orders, loading, error, pendingIds, pendingOfflineIds, conflictMutations, approveOrder, rejectOrder, refresh } = useOrders({ pollIntervalMs: POLL_INTERVAL_MS });

  const { announce } = useAnnounce();
  const { currencyId, rate } = useCurrency();

  const handleApprove = useCallback(
    async (id: string) => {
      const result = await approveOrder(id);
      announce(result ? t("decisions.approveSuccess", { orderId: id }) : t("decisions.approveFailed", { orderId: id }));
      return result;
    },
    [approveOrder, announce, t]
  );

  const handleReject = useCallback(
    async (id: string, reason?: string, reasonCode?: RejectionReasonCode) => {
      const result = await rejectOrder(id, reason, reasonCode);
      announce(result ? t("decisions.rejectSuccess", { orderId: id }) : t("decisions.rejectFailed", { orderId: id }));
      return result;
    },
    [rejectOrder, announce, t]
  );

  const now = useNow();
  const { add: addNotification } = useNotifications();

  const [oldestFirst, setOldestFirst] = useQueryParamState<boolean>({
    key: "oldestFirst",
    defaultValue: false,
  });

  const [drawerOrderId, setDrawerOrderId] = useQueryParamState<string | null>({
    key: "focus",
    defaultValue: null,
  });

  const queue = useMemo(() => {
    const filtered = orders.filter((order) => needsApproval(order));
    return sortOrders(filtered, "createdAt", oldestFirst ? "asc" : "desc");
  }, [orders, oldestFirst]);

  const pendingValue = useMemo(() => sumOrderTotals(queue), [queue]);

  useApprovalNotifications({ queue, loading });

  // Digest hint: surface a notification-center entry for a stale backlog.
  useEffect(() => {
    if (loading) return;
    const staleCount = countStaleApprovals(queue, now, STALE_DIGEST_THRESHOLD_HOURS);
    if (staleCount === 0) return;
    addNotification({
      id: "approvals-stale-digest",
      type: "warning",
      category: "approvals",
      title: t("staleDraftWarning", { count: staleCount, hours: STALE_DIGEST_THRESHOLD_HOURS }),
      href: "/approvals",
    });
  }, [queue, now, loading, addNotification]);

  const drawerOrder =
    queue.find((order) => order.id === drawerOrderId) ?? null;

  return (
    <div className="settings-page">
      <header className="header">
        <div className="header-row">
          <div>
            <h1>{t("pageTitle")}</h1>
            <p>
              {t("pageDescription", { threshold: <Amount stroops={HIGH_VALUE_THRESHOLD_STROOPS} currency={currencyId} xlmUsdRate={rate?.xlmUsdRate} /> })}
              <HelpLink concept="approval" />
            </p>
          </div>
          <CopyViewLinkButton />
        </div>
      </header>

      {/* Conflict Resolution Cards for HTTP 409 offline replay conflicts (#618) */}
      {conflictMutations.length > 0 && conflictMutations.map((mutation) => (
        <ConflictResolutionCard
          key={mutation.id}
          mutation={mutation}
          onResolved={() => refresh()}
        />
      ))}

      {error && (
        <div className="settings-status error" role="alert">
          {error}
        </div>
      )}

      <div className="grid">
        <Card title={t("valueStats.approvals")} titleLevel={2}>
          <p className="stat-value stat-neutral">{queue.length}</p>
          <p className="stat-label">{t("valueStats.label")}</p>
        </Card>
        <Card title={t("valueStats.approvals")} titleLevel={2}>
          <p className="stat-value">
            <Amount
              stroops={pendingValue}
              currency={currencyId}
              xlmUsdRate={rate?.xlmUsdRate}
            />
          </p>
          <p className="stat-label">{t("valueStats.label")}</p>
        </Card>
      </div>

      <div className="form-actions">
        <Button
          variant="ghost"
          onClick={() => setOldestFirst(!oldestFirst)}
          ariaLabel={t("sort.ariaLabel")}
        >
          {t("sort.button", { order: oldestFirst ? t("sort.oldestFirst") : t("sort.newestFirst") })}
        </Button>
      </div>

      {loading && orders.length === 0 ? (
        <div className="card skeleton">
          <div className="skeleton-title" />
          <div className="skeleton-text" />
          <div className="skeleton-text" />
          <div className="skeleton-button" />
        </div>
      ) : (
        /*
         * VirtualApprovalList handles the empty state internally.
         * Hotkeys, cheat-sheet, undo snackbar, and selection all live
         * inside the component — this page only owns data fetching + sorting.
         *
         * Pagination note: append new pages to `queue` as they arrive via
         * cursor pagination; the virtualizer gains rows automatically.
         * Virtualization is orthogonal to how pages arrive.
         */
        <VirtualApprovalList
          queue={queue}
          pendingIds={pendingIds}
          pendingOfflineIds={pendingOfflineIds}
          onApprove={handleApprove}
          onReject={handleReject}
          onOpenDrawer={setDrawerOrderId}
          drawerOpen={drawerOrderId !== null}
        />
      )}

      {drawerOrder && (
        <ApprovalDrawer
          order={drawerOrder}
          pending={pendingIds.has(drawerOrderId ?? "")}
          onApprove={handleApprove}
          onReject={handleReject}
          onClose={() => setDrawerOrderId(null)}
        />
      )}
    </div>
  );
}
