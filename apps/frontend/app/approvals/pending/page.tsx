"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Amount, Button, Card } from "@delegolabs/ui";
import { usePendingApprovals } from "../../../hooks/usePendingApprovals";
import { useWallet } from "../../../hooks/useWallet";
import { useCurrency } from "../../../hooks/useCurrency";
import { useNow } from "../../../hooks/useNow";
import { useAnnounce } from "../../../hooks/useAnnounce";
import {
  activePendingApprovals,
  totalPendingAmountStroops,
} from "../../../lib/pendingApprovals";
import { PendingApprovalQueue } from "../../../components/approvals/PendingApprovalQueue";
import { HelpLink } from "../../../components/help/HelpLink";

const POLL_INTERVAL_MS = 30_000;

/**
 * Multi-sig dual-control approval dashboard (#780) — the queue of team
 * transactions still waiting on a secondary signature, with a 1-click
 * approve-and-sign action per row.
 *
 * Rows are ordered most-urgent-first and the count feeds the navigation badge
 * (see `components/layout/NavPendingBadge`), so signing here also clears the
 * badge without a refetch.
 */
export default function PendingApprovalsPage() {
  const t = useTranslations("approvals");
  const { items, loading, error, signingIds, sign, refresh } = usePendingApprovals({
    pollIntervalMs: POLL_INTERVAL_MS,
  });
  const { address } = useWallet();
  const { currencyId, rate } = useCurrency();
  const { announce } = useAnnounce();
  const now = useNow(30_000);

  const pending = useMemo(() => activePendingApprovals(items, now), [items, now]);
  const pendingValue = useMemo(() => totalPendingAmountStroops(pending), [pending]);

  const handleSign = async (orderId: string, options: { silent?: boolean } = {}) => {
    const ok = await sign(orderId);
    if (!options.silent) {
      announce(
        ok
          ? t("decisions.signSuccess", { orderId })
          : t("decisions.signFailed", { orderId })
      );
    }
    if (!ok) {
      // Surface the failure inline on the row that produced it.
      throw new Error(t("decisions.signingFailed"));
    }
  };

  return (
    <div className="settings-page">
      <header className="header">
        <div className="header-row">
          <div>
            <h1>{t("pendingPageTitle")}</h1>
            <p>
              {t("pendingPageDescription")}
              <HelpLink concept="approval" />
            </p>
          </div>
          <div className="form-actions">
            <Button variant="ghost" onClick={() => void refresh()} ariaLabel={t("refreshAriaLabel")}>
              {t("refresh")}
            </Button>
          </div>
        </div>
      </header>

      <div className="grid">
        <Card title={t("pendingStats.title")}>
          <p className="stat-value stat-neutral">{pending.length}</p>
          <p className="stat-label">{t("pendingStats.label")}</p>
        </Card>
        <Card title={t("valueStats.pending")}>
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

      <PendingApprovalQueue
        items={items}
        signerAddress={address}
        signingIds={signingIds}
        onSign={handleSign}
        now={now}
        loading={loading}
        error={error}
        onRetry={() => void refresh()}
      />

      <p className="stat-label">
        {t("relatedLinks", {
          reviewLink: (
            <Link href="/approvals">{t("reviewLink")}</Link>
          ),
          historyLink: (
            <Link href="/approvals/history">{t("historyLink")}</Link>
          ),
        })}
      </p>
    </div>
  );
}
