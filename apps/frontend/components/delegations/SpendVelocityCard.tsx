"use client";

import { Amount } from "@delegolabs/ui";
import { calculateSpendHeadroom } from "../../lib/delegations";
import { useCurrency } from "../../hooks/useCurrency";

export interface SpendVelocityCardProps {
  /** Amount already spent against the delegation cap, in stroops. */
  spent: bigint | number;
  /** Total delegation cap, in stroops. */
  cap: bigint | number;
  /** Number of spend transactions recorded under the delegation. */
  transactionCount: number;
  /** Projected date when the remaining budget runs out, if estimable. */
  projectedExhaustionDate: Date | null;
  /** Average spend per day, if known. */
  burnRatePerDay?: number | null;
  /** Reference time used to tell whether the cap is already exhausted. */
  now?: Date;
}

function formatProjectedDate(
  projectedExhaustionDate: Date | null,
  now: Date
): string {
  if (!projectedExhaustionDate) return "Not enough data";
  if (projectedExhaustionDate.getTime() <= now.getTime()) return "Limit reached";
  return projectedExhaustionDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Spend-velocity summary for a delegation: remaining budget, transaction
 * count, and projected exhaustion date, with a progress gauge.
 */
export function SpendVelocityCard({
  spent,
  cap,
  transactionCount,
  projectedExhaustionDate,
  burnRatePerDay = null,
  now = new Date(),
}: SpendVelocityCardProps) {
  const { currencyId, rate } = useCurrency();
  const headroomInfo = calculateSpendHeadroom(spent, cap);

  const toneColorMap = {
    calm: "var(--color-success, #10b981)",
    amber: "var(--color-warning, #f59e0b)",
    critical: "var(--color-danger, #ef4444)",
  };
  const gaugeColor = toneColorMap[headroomInfo.tone];
  const projectedLabel = formatProjectedDate(projectedExhaustionDate, now);
  const burnRateLabel =
    burnRatePerDay !== null && Number.isFinite(burnRatePerDay)
      ? `${burnRatePerDay.toFixed(2)} XLM/day`
      : "—";

  return (
    <section
      className="spend-velocity-card"
      data-testid="spend-velocity-card"
      aria-label="Spend velocity summary"
      style={{
        padding: "1.25rem",
        borderRadius: "0.75rem",
        backgroundColor: "var(--color-bg-card, #ffffff)",
        border: "1px solid var(--color-border, #e5e7eb)",
        boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
        marginBottom: "1.5rem",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "1rem",
          marginBottom: "0.75rem",
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 600 }}>
            Spend Velocity
          </h3>
          <p
            style={{
              margin: "0.25rem 0 0 0",
              fontSize: "0.875rem",
              color: "var(--color-text-muted, #6b7280)",
            }}
          >
            Remaining budget, transaction count, and projected exhaustion.
          </p>
        </div>
        <span
          style={{
            padding: "0.25rem 0.625rem",
            borderRadius: "9999px",
            fontSize: "0.75rem",
            fontWeight: 600,
            backgroundColor: "var(--color-bg-subtle, #f3f4f6)",
            color: "var(--color-text-main, #111827)",
          }}
        >
          {headroomInfo.pct}% Used
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuenow={headroomInfo.pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Spend velocity gauge ${headroomInfo.pct}% of budget used`}
        style={{
          height: "0.75rem",
          width: "100%",
          backgroundColor: "var(--color-bg-subtle, #e5e7eb)",
          borderRadius: "9999px",
          overflow: "hidden",
          margin: "0.75rem 0 1rem",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${headroomInfo.pct}%`,
            backgroundColor: gaugeColor,
            borderRadius: "9999px",
            transition: "width 0.3s ease-in-out",
          }}
        />
      </div>

      <dl
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: "1rem",
          margin: 0,
        }}
      >
        <div>
          <dt
            style={{
              fontSize: "0.75rem",
              color: "var(--color-text-muted, #6b7280)",
            }}
          >
            Remaining Budget
          </dt>
          <dd
            style={{
              margin: "0.25rem 0 0 0",
              fontSize: "1rem",
              fontWeight: 600,
              color: "var(--color-text-main, #111827)",
            }}
            data-testid="remaining-budget"
          >
            <Amount
              stroops={headroomInfo.headroom}
              currency={currencyId}
              xlmUsdRate={rate?.xlmUsdRate}
            />
          </dd>
        </div>
        <div>
          <dt
            style={{
              fontSize: "0.75rem",
              color: "var(--color-text-muted, #6b7280)",
            }}
          >
            Transactions
          </dt>
          <dd
            style={{
              margin: "0.25rem 0 0 0",
              fontSize: "1rem",
              fontWeight: 600,
              color: "var(--color-text-main, #111827)",
            }}
            data-testid="transaction-count"
          >
            {transactionCount}
          </dd>
        </div>
        <div>
          <dt
            style={{
              fontSize: "0.75rem",
              color: "var(--color-text-muted, #6b7280)",
            }}
          >
            Projected Exhaustion
          </dt>
          <dd
            style={{
              margin: "0.25rem 0 0 0",
              fontSize: "1rem",
              fontWeight: 600,
              color: "var(--color-text-main, #111827)",
            }}
            data-testid="projected-exhaustion"
          >
            {projectedLabel}
          </dd>
        </div>
        <div>
          <dt
            style={{
              fontSize: "0.75rem",
              color: "var(--color-text-muted, #6b7280)",
            }}
          >
            Burn Rate
          </dt>
          <dd
            style={{
              margin: "0.25rem 0 0 0",
              fontSize: "1rem",
              fontWeight: 600,
              color: "var(--color-text-main, #111827)",
            }}
            data-testid="burn-rate"
          >
            {burnRateLabel}
          </dd>
        </div>
      </dl>
    </section>
  );
}
