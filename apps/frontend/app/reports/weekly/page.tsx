"use client";

import { useMemo, useState } from "react";
import { Card, Button } from "@delegolabs/ui";
import { useLocale, useTranslations } from "next-intl";
import { useOrders } from "../../../hooks/useOrders";
import { useNow } from "../../../hooks/useNow";
import { useQueryParamState } from "../../../hooks/useQueryParamState";
import { formatDateTime, formatNumber } from "../../../lib/intl";
import { formatXlm } from "../../../lib/orders";
import { buildWeeklyReport, formatReportAsCsv, formatReportAsText, weeklyReportFilename } from "../../../lib/weeklyReport";
import { DailySpendSparkline } from "../../../components/analytics/DailySpendSparkline";
import { downloadCsv } from "../../../lib/csv";

const WEEK_OPTIONS = [1, 2, 4, 8];

function fmtDate(d: Date, locale: string) {
  return d.toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" });
}

function pctLabel(p: number | null, notAvailable: string) {
  if (p === null) return notAvailable;
  return `${p >= 0 ? "+" : ""}${p.toFixed(1)}%`;
}

export default function WeeklyReportPage() {
  const t = useTranslations("reports.weekly");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const now = useNow();
  const { orders, loading } = useOrders();
  const [weekCount, setWeekCount] = useQueryParamState<number>({
    key: "weeks",
    defaultValue: 1,
  });
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const report = useMemo(
    () => buildWeeklyReport(orders, now, weekCount),
    [orders, now, weekCount]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatReportAsText(report));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable — no-op */
    }
  };

  const handleDownload = () => {
    downloadCsv(weeklyReportFilename(report), formatReportAsCsv(report));
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2000);
  };

  if (loading) {
    return <div className="settings-page">{tCommon("loading")}</div>;
  }

  const notAvailable = t("kpi.notAvailable");

  return (
    <div className="settings-page weekly-report-page">
      <header className="header no-print">
        <h1>{t("title")}</h1>
        <p>{t("subtitle")}</p>
      </header>

      <div className="report-controls no-print">
        <label htmlFor="report-week-count">{t("controls.period")}</label>
        <select
          id="report-week-count"
          value={weekCount}
          onChange={(e) => setWeekCount(Number(e.target.value))}
        >
          {WEEK_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {t("controls.periodOption", { count: n })}
            </option>
          ))}
        </select>
        <Button variant="secondary" onClick={handleCopy}>
          {copied ? t("controls.copied") : t("controls.copySummary")}
        </Button>
        <Button variant="secondary" onClick={handleDownload}>
          {t("controls.downloadCsv")}
        </Button>
        <Button variant="primary" onClick={() => window.print()}>
          {t("controls.print")}
        </Button>
        <span role="status" aria-live="polite" className="sr-only">
          {downloaded ? t("controls.downloaded") : ""}
        </span>
      </div>

      <div className="report-print-area">
        <div className="report-print-header">
          <h2>{t("printHeaderTitle")}</h2>
          <p>
            {fmtDate(report.periodStart, locale)} – {fmtDate(report.periodEnd, locale)}
          </p>
        </div>

        <div className="report-kpi-cards">
          <Card title={t("kpi.totalSpendTitle")}>
            <p className="stat-value">
              {formatNumber(report.totalSpendStroops.current, locale, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{" "}
              XLM
            </p>
            <p className="stat-label">
              {t("kpi.vsPriorPeriod", {
                delta: pctLabel(report.totalSpendStroops.percentChange, notAvailable),
              })}
            </p>
          </Card>
          <Card title={t("kpi.ordersTitle")}>
            <p className="stat-value">{report.orderCount.current}</p>
            <p className="stat-label">
              {t("kpi.vsPriorPeriod", {
                delta: pctLabel(report.orderCount.percentChange, notAvailable),
              })}
            </p>
          </Card>
        </div>

        <Card title={t("dailySpendTitle")}>
          <DailySpendSparkline series={report.dailySpend} />
        </Card>

        <Card title={t("topDelegations.title")}>
          {report.topDelegations.length === 0 ? (
            <p className="stat-label">{t("topDelegations.empty")}</p>
          ) : (
            <table className="comparison-table">
              <thead>
                <tr>
                  <th scope="col">{t("topDelegations.columns.delegation")}</th>
                  <th scope="col">{t("topDelegations.columns.spend")}</th>
                  <th scope="col">{t("topDelegations.columns.orders")}</th>
                </tr>
              </thead>
              <tbody>
                {report.topDelegations.map((row) => (
                  <tr key={row.delegationId}>
                    <td>{row.delegationId}</td>
                    <td>{formatXlm(row.totalStroops, locale)} XLM</td>
                    <td>{row.orderCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title={t("notableEvents.title")}>
          {report.notableEvents.length === 0 ? (
            <p className="stat-label">{t("notableEvents.empty")}</p>
          ) : (
            <ul className="report-events-list">
              {report.notableEvents.map((event) => (
                <li key={event.orderId}>
                  <strong>
                    {event.type === "dispute_opened"
                      ? t("notableEvents.typeDispute")
                      : t("notableEvents.typeRejected")}
                  </strong>{" "}
                  — {t("notableEvents.orderPrefix", { orderId: event.orderId })}: {event.detail}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <p className="report-print-footer">
          {t("generatedAt", { timestamp: formatDateTime(now, locale) })}
        </p>
      </div>
    </div>
  );
}
