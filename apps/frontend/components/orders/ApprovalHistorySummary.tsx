"use client";

import { Card, Amount } from "@delegolabs/ui";
import { useCurrency } from "../../hooks/useCurrency";
import type { ApprovalDecisionRecord } from "../../lib/approvals";

export interface ApprovalHistorySummaryProps {
  records: ApprovalDecisionRecord[];
}

/**
 * Stats bar for the approval history view (#1341).
 *
 * Shows three cards derived from the currently-filtered decision records:
 *   1. Approval Rate — approved / total as a percentage with raw counts
 *   2. Total Approved Volume — sum of amountStroops for approved decisions
 *   3. Avg Decision Time — average minutes between order creation and decision
 *      (unavailable when records carry no `createdAt`; falls back to "—")
 *
 * Rendered only when there is at least one record; the caller handles empty
 * state before mounting this component.
 */
export function ApprovalHistorySummary({
  records,
}: ApprovalHistorySummaryProps) {
  const { currencyId, rate } = useCurrency();

  const total = records.length;

  // --- Approval rate ---
  const approvedCount = records.filter((r) => r.decision === "approved").length;
  const rejectedCount = total - approvedCount;
  const approvalRatePct =
    total > 0 ? ((approvedCount / total) * 100).toFixed(1) : "0.0";

  // --- Total approved volume ---
  const totalApprovedStroops = records
    .filter((r) => r.decision === "approved")
    .reduce((sum, r) => sum + r.amountStroops, 0n);

  // --- Avg decision time ---
  // decidedAt is the updatedAt of the order; we don't store createdAt on the
  // record so we can't compute a meaningful duration here. The field is
  // surfaced as a "coming soon" placeholder consistent with the issue brief
  // ("average review time").  If the type gains a `createdAt` field later this
  // is the place to wire it in.
  const avgDecisionTime = (() => {
    const withDuration = records.filter(
      (r) => "createdAt" in r && r.createdAt instanceof Date
    ) as (ApprovalDecisionRecord & { createdAt: Date })[];

    if (withDuration.length === 0) return null;

    const totalMs = withDuration.reduce((sum, r) => {
      return sum + Math.max(0, r.decidedAt.getTime() - r.createdAt.getTime());
    }, 0);

    const avgMs = totalMs / withDuration.length;
    const avgMinutes = Math.round(avgMs / 60_000);

    if (avgMinutes < 60) return `${avgMinutes}m`;
    const hours = Math.floor(avgMinutes / 60);
    const mins = avgMinutes % 60;
    return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
  })();

  return (
    <div
      className="grid delta-cards-grid"
      role="region"
      aria-label="Approval history summary"
      data-testid="approval-history-summary"
    >
      <Card title="Approval Rate">
        <p className="stat-value" aria-label={`Approval rate ${approvalRatePct} percent`}>
          {approvalRatePct}%
        </p>
        <p className="stat-label">
          {approvedCount} approved · {rejectedCount} rejected
        </p>
      </Card>

      <Card title="Total Approved Volume">
        <p className="stat-value">
          <Amount
            stroops={totalApprovedStroops}
            currency={currencyId}
            xlmUsdRate={rate?.xlmUsdRate}
          />
        </p>
        <p className="stat-label">
          across {approvedCount} decision{approvedCount === 1 ? "" : "s"}
        </p>
      </Card>

      <Card title="Avg Decision Time">
        <p className="stat-value">
          {avgDecisionTime ?? "—"}
        </p>
        <p className="stat-label">
          {avgDecisionTime ? "per decision" : "not available"}
        </p>
      </Card>
    </div>
  );
}
