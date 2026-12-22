"use client";

import { use, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { Delegation, Order } from "@delegolabs/types";
import { Card } from "@delegolabs/ui";
import { api } from "../../lib/api";
import {
  isNetworkFetchError,
  reportApiUnreachable,
} from "../../lib/apiReachability";
import { getResource } from "../../lib/suspenseResource";
import { spendByRange, type AnalyticsRange } from "../../lib/analytics";
import type { ForecastHorizonDays } from "../../lib/spendForecast";
import {
  adaptOrders,
  type ListOrdersResponse,
} from "@delegolabs/api-generated";
import { SpendingOverview } from "./SpendingOverview";
import { SpendChart } from "./SpendChart";
import { RangeSwitcher } from "./RangeSwitcher";
import { SpendingByCategoryCard } from "./SpendingByCategoryCard";
import { StaleBadge } from "../offline/StaleBadge";
import type { SpendingOverview as SpendingOverviewType } from "../../hooks/useAnalytics";
import type { SpendingCategoryRange } from "../../lib/spendingByCategory";
import { WidgetBoundary } from "../dashboard/WidgetBoundary";
import {
  SAMPLE_ANALYTICS_DELEGATIONS,
  SAMPLE_ANALYTICS_ORDERS,
} from "../../lib/sampleAnalyticsData";

const OVERVIEW_MIN_HEIGHT = "12rem";
const CHART_MIN_HEIGHT = "20rem";
const TABLE_MIN_HEIGHT = "16rem";
const SAMPLE_ORDERS_RESOURCE = Promise.resolve(SAMPLE_ANALYTICS_ORDERS);
const SAMPLE_DELEGATIONS_RESOURCE = Promise.resolve(SAMPLE_ANALYTICS_DELEGATIONS);

function asBigInt(value: bigint | string | number): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(Math.trunc(value));
  return BigInt(value);
}

function loadDelegations(): Promise<Delegation[]> {
  return getResource("analytics:delegations", async () => {
    try {
      const response = await api.getDelegations();
      return response.data ?? [];
    } catch (err) {
      if (isNetworkFetchError(err)) {
        reportApiUnreachable();
        return [];
      }
      throw err;
    }
  });
}

function loadOrders(): Promise<Order[]> {
  return getResource("analytics:orders", async () => {
    try {
      const res = (await api.getOrders()) as ListOrdersResponse;
      if (res.error) throw new Error(res.error.message);
      if (!Array.isArray(res.data)) {
        throw new Error("Analytics orders returned an invalid response.");
      }
      return adaptOrders(res.data);
    } catch (err) {
      if (isNetworkFetchError(err)) {
        reportApiUnreachable();
        return [];
      }
      throw err;
    }
  });
}

function overviewFrom(delegations: Delegation[]): SpendingOverviewType {
  return {
    totalDelegations: delegations.length,
    activeDelegations: delegations.filter((d) => d.status === "active").length,
    pausedDelegations: delegations.filter((d) => d.status === "paused").length,
    totalSpendingLimit: delegations.reduce(
      (sum, d) => sum + asBigInt(d.policy.maxTotal),
      0n
    ),
    averageSpendingLimit:
      delegations.length > 0
        ? delegations.reduce(
            (sum, d) => sum + asBigInt(d.policy.maxTotal),
            0n
          ) / BigInt(delegations.length)
        : 0n,
    delegationsByStatus: delegations.reduce(
      (acc, d) => {
        acc[d.status] = (acc[d.status] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>
    ),
  };
}

function OverviewWidget({ preview }: { preview: boolean }) {
  const delegations = use(
    preview ? SAMPLE_DELEGATIONS_RESOURCE : loadDelegations()
  );
  return (
    <SpendingOverview
      overview={overviewFrom(delegations)}
    />
  );
}

function ChartWidget({
  range,
  locale,
  onRangeChange,
  preview,
}: {
  range: AnalyticsRange;
  locale: string;
  onRangeChange: (range: AnalyticsRange) => void;
  preview: boolean;
}) {
  const orders = use(preview ? SAMPLE_ORDERS_RESOURCE : loadOrders());
  const buckets = useMemo(
    () => spendByRange(orders, range, { locale }),
    [orders, range, locale]
  );
  return (
    <Card
      title="Spending Over Time"
      ariaLabel="Spending over time"
      style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}
    >
      <RangeSwitcher value={range} onChange={onRangeChange} />
      <SpendChart buckets={buckets} locale={locale} />
    </Card>
  );
}

function ComparisonWidget({ preview }: { preview: boolean }) {
  const displayedDelegations = use(
    preview ? SAMPLE_DELEGATIONS_RESOURCE : loadDelegations()
  );
  return (
    <Card title="Delegation Comparison">
      {displayedDelegations.length === 0 ? (
        <p>No delegations to compare.</p>
      ) : (
        <div className="comparison-table-wrapper">
          <table className="comparison-table">
            <thead>
              <tr>
                <th>Agent</th>
                <th>Status</th>
                <th>Max/Transaction</th>
                <th>Total Limit</th>
                <th>Expires</th>
              </tr>
            </thead>
            <tbody>
              {displayedDelegations.map((del) => (
                <tr key={del.id}>
                  <td>{del.agentId}</td>
                  <td>
                    <span className={`status-badge status-${del.status}`}>
                      {del.status}
                    </span>
                  </td>
                  <td>
                    {(
                      Number(asBigInt(del.policy.maxPerTransaction)) /
                      10_000_000
                    ).toFixed(2)}{" "}
                    XLM
                  </td>
                  <td>
                    {(
                      Number(asBigInt(del.policy.maxTotal)) / 10_000_000
                    ).toFixed(2)}{" "}
                    XLM
                  </td>
                  <td>{del.policy.expiresAt ?? "Never"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function UtilizationWidget({ preview }: { preview: boolean }) {
  const displayedDelegations = use(
    preview ? SAMPLE_DELEGATIONS_RESOURCE : loadDelegations()
  );
  return (
    <Card title="Spending Utilization">
      {displayedDelegations.length === 0 ? (
        <p>No spending data to display.</p>
      ) : (
        <div className="utilization-bars">
          {displayedDelegations.map((del) => {
            const maxTotal = asBigInt(del.policy.maxTotal);
            const maxPer = asBigInt(del.policy.maxPerTransaction);
            const utilization =
              maxTotal > 0n ? Number((maxPer * 100n) / maxTotal) : 0;
            return (
              <div key={del.id} className="utilization-row">
                <span className="utilization-label">{del.agentId}</span>
                <div className="utilization-bar-track">
                  <div
                    className="utilization-bar-fill"
                    style={{ width: `${Math.min(utilization, 100)}%` }}
                  />
                </div>
                <span className="utilization-value">{utilization}%</span>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function AnalyticsEmptyState({
  preview,
  onPreviewChange,
}: {
  preview: boolean;
  onPreviewChange: (preview: boolean) => void;
}) {
  const t = useTranslations("analytics.preview");
  const orders = use(loadOrders());

  if (orders.length > 0) return null;

  return (
    <Card>
      <section
        aria-labelledby="analytics-empty-state-title"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "1rem",
          padding: "0.25rem",
        }}
      >
        <div>
          <h2 id="analytics-empty-state-title" style={{ margin: "0 0 0.25rem", fontSize: "1rem" }}>
            {t("title")}
          </h2>
          <p style={{ margin: 0, color: "#6b7280", fontSize: "0.875rem" }}>
            {t("description")}
          </p>
          {preview && (
            <p role="status" style={{ margin: "0.5rem 0 0", color: "#854d0e", fontSize: "0.8125rem" }}>
              {t("activeNotice")}
            </p>
          )}
        </div>
        <button
          type="button"
          aria-pressed={preview}
          onClick={() => onPreviewChange(!preview)}
          style={{
            padding: "0.625rem 0.875rem",
            border: "1px solid #2563eb",
            borderRadius: "0.5rem",
            background: preview ? "#eff6ff" : "#2563eb",
            color: preview ? "#1d4ed8" : "#fff",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {preview ? t("disable") : t("enable")}
        </button>
      </section>
    </Card>
  );
}

export interface AnalyticsDashboardProps {
  range: AnalyticsRange;
  locale: string;
  onRangeChange: (range: AnalyticsRange) => void;
  /** Currently selected forecast horizon, when the forecast widget is shown. */
  forecastHorizon?: ForecastHorizonDays;
  /** Called when the user picks a different forecast horizon. */
  onForecastHorizonChange?: (horizon: ForecastHorizonDays) => void;
  spendingCategoryRange: SpendingCategoryRange;
  onSpendingCategoryRangeChange: (range: SpendingCategoryRange) => void;
  stale?: boolean;
  cachedAt?: number | null;
  ttlMs?: number;
}

/**
 * Independent analytics widgets, each in its own Suspense + error boundary
 * so the slowest query no longer blocks the rest of the dashboard (#625).
 */
export function AnalyticsDashboard({
  range,
  locale,
  onRangeChange,
  spendingCategoryRange,
  onSpendingCategoryRangeChange,
  stale = false,
  cachedAt = null,
  ttlMs,
}: AnalyticsDashboardProps) {
  const [preview, setPreview] = useState(false);

  return (
    <div className="analytics-dashboard">
      <StaleBadge
        family="analytics"
        stale={stale}
        cachedAt={cachedAt}
        ttlMs={ttlMs}
      />
      <WidgetBoundary name="Analytics empty state" minHeight="6rem">
        <AnalyticsEmptyState preview={preview} onPreviewChange={setPreview} />
      </WidgetBoundary>
      <WidgetBoundary name="Spending by category" minHeight={CHART_MIN_HEIGHT}>
        <SpendingByCategoryCard
          range={spendingCategoryRange}
          onRangeChange={onSpendingCategoryRangeChange}
          locale={locale}
          preview={preview}
        />
      </WidgetBoundary>
      <WidgetBoundary name="Spending over time" minHeight={CHART_MIN_HEIGHT}>
        <ChartWidget
          range={range}
          locale={locale}
          onRangeChange={onRangeChange}
          preview={preview}
        />
      </WidgetBoundary>
      <WidgetBoundary name="Spending overview" minHeight={OVERVIEW_MIN_HEIGHT}>
        <OverviewWidget preview={preview} />
      </WidgetBoundary>
      <WidgetBoundary name="Delegation comparison" minHeight={TABLE_MIN_HEIGHT}>
        <ComparisonWidget preview={preview} />
      </WidgetBoundary>
      <WidgetBoundary name="Spending utilization" minHeight={TABLE_MIN_HEIGHT}>
        <UtilizationWidget preview={preview} />
      </WidgetBoundary>
    </div>
  );
}
