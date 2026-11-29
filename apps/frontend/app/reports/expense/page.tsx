"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button, Card } from "@delegolabs/ui";
import { useOrders } from "../../../hooks/useOrders";
import { formatDate } from "../../../lib/intl";
import { formatXlm } from "../../../lib/orders";
import { downloadBlob } from "../../../lib/download";
import { downloadCsv } from "../../../lib/csv";
import {
  availableCategories,
  availableMerchants,
  buildExpenseReport,
  expenseReportFilename,
  expenseReportToCsv,
  expenseReportToJson,
  type ExpenseReportFilter,
} from "../../../lib/expenseReportBuilder";
import { generateExpenseReportPdf } from "../../../lib/expenseReportPdf";

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type DateRangePreset =
  | "last-7-days"
  | "last-30-days"
  | "this-month"
  | "quarter-to-date";

function getDateRange(preset: DateRangePreset, now = new Date()) {
  const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let startDate = new Date(endDate);

  switch (preset) {
    case "last-7-days":
      startDate.setDate(startDate.getDate() - 6);
      break;
    case "last-30-days":
      startDate.setDate(startDate.getDate() - 29);
      break;
    case "this-month":
      startDate = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
      break;
    case "quarter-to-date":
      startDate = new Date(
        endDate.getFullYear(),
        Math.floor(endDate.getMonth() / 3) * 3,
        1
      );
      break;
  }

  return {
    startDate: toDateInputValue(startDate),
    endDate: toDateInputValue(endDate),
  };
}

function toggleValue(list: string[], value: string): string[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}

/**
 * Custom expense report builder for corporate buyers (#793). Filters the
 * loaded orders by date range, category, and merchant, previews the matching
 * rows, and downloads the result as a client-side generated CSV, JSON, or PDF.
 */
export default function ExpenseReportPage() {
  const t = useTranslations("reports.expense");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { orders, loading } = useOrders();
  const [startDate, setStartDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 29);
    return toDateInputValue(date);
  });
  const [endDate, setEndDate] = useState(() => toDateInputValue(new Date()));
  const [format, setFormat] = useState<"csv" | "json">("csv");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedMerchants, setSelectedMerchants] = useState<string[]>([]);
  const [downloaded, setDownloaded] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const downloadedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  useEffect(() => {
    return () => {
      if (downloadedTimeoutRef.current) {
        clearTimeout(downloadedTimeoutRef.current);
      }
    };
  }, []);

  const categories = useMemo(() => availableCategories(orders), [orders]);
  const merchants = useMemo(() => availableMerchants(orders), [orders]);

  const filter = useMemo<ExpenseReportFilter>(
    () => ({
      startDate: new Date(`${startDate}T00:00:00`),
      endDate: new Date(`${endDate}T23:59:59.999`),
      categories: selectedCategories,
      merchants: selectedMerchants,
      format,
    }),
    [startDate, endDate, selectedCategories, selectedMerchants, format]
  );

  const report = useMemo(
    () => buildExpenseReport(orders, filter),
    [orders, filter]
  );

  function scheduleDownloadedReset() {
    if (downloadedTimeoutRef.current) {
      clearTimeout(downloadedTimeoutRef.current);
    }
    downloadedTimeoutRef.current = setTimeout(() => {
      setDownloaded(false);
      downloadedTimeoutRef.current = null;
    }, 2000);
  }

  function handleDownload() {
    setDownloadError("");
    const filename = expenseReportFilename(report, format);
    if (format === "json") {
      downloadBlob(
        filename,
        new Blob([expenseReportToJson(report)], { type: "application/json" })
      );
    } else {
      downloadCsv(filename, expenseReportToCsv(report));
    }
    setDownloaded(true);
    scheduleDownloadedReset();
  }

  async function handleDownloadPdf() {
    setDownloadError("");
    try {
      await generateExpenseReportPdf(report);
      setDownloaded(true);
      scheduleDownloadedReset();
    } catch {
      setDownloadError(t("controls.pdfError"));
    }
  }

  function applyDateRange(preset: DateRangePreset) {
    const range = getDateRange(preset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  }

  if (loading) {
    return <div className="settings-page">{tCommon("loading")}</div>;
  }

  return (
    <div className="settings-page expense-report-page">
      <header className="header no-print">
        <h1>{t("title")}</h1>
        <p>{t("subtitle")}</p>
      </header>

      <div
        className="expense-report-presets no-print"
        role="group"
        aria-label={t("presets.ariaLabel")}
      >
        <Button
          variant="secondary"
          type="button"
          onClick={() => applyDateRange("last-7-days")}
        >
          {t("presets.last7Days")}
        </Button>
        <Button
          variant="secondary"
          type="button"
          onClick={() => applyDateRange("last-30-days")}
        >
          {t("presets.last30Days")}
        </Button>
        <Button
          variant="secondary"
          type="button"
          onClick={() => applyDateRange("this-month")}
        >
          {t("presets.thisMonth")}
        </Button>
        <Button
          variant="secondary"
          type="button"
          onClick={() => applyDateRange("quarter-to-date")}
        >
          {t("presets.quarterToDate")}
        </Button>
      </div>

      <div className="report-controls no-print">
        <div className="expense-report-field">
          <label htmlFor="report-start-date">{t("controls.from")}</label>
          <input
            id="report-start-date"
            type="date"
            value={startDate}
            max={endDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </div>
        <div className="expense-report-field">
          <label htmlFor="report-end-date">{t("controls.to")}</label>
          <input
            id="report-end-date"
            type="date"
            value={endDate}
            min={startDate}
            onChange={(event) => setEndDate(event.target.value)}
          />
        </div>
        <div className="expense-report-field">
          <label htmlFor="report-format">{t("controls.format")}</label>
          <select
            id="report-format"
            value={format}
            onChange={(event) =>
              setFormat(event.target.value === "json" ? "json" : "csv")
            }
          >
            <option value="csv">{t("controls.formatCsv")}</option>
            <option value="json">{t("controls.formatJson")}</option>
          </select>
        </div>
        <Button variant="primary" type="button" onClick={handleDownload}>
          {t("controls.downloadFormat", { format: format.toUpperCase() })}
        </Button>
        <Button variant="secondary" type="button" onClick={handleDownloadPdf}>
          {t("controls.downloadPdf")}
        </Button>
        <span role="status" aria-live="polite" className="sr-only">
          {downloaded ? t("controls.downloaded") : ""}
        </span>
        {downloadError && (
          <span role="alert" className="expense-report-error">
            {downloadError}
          </span>
        )}
      </div>

      <div className="expense-report-filters no-print">
        <Card title={t("filters.categoriesTitle")}>
          {categories.length === 0 ? (
            <p className="stat-label">{t("filters.noCategories")}</p>
          ) : (
            <ul className="expense-report-checkboxes">
              {categories.map((category) => (
                <li key={category}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selectedCategories.includes(category)}
                      onChange={() =>
                        setSelectedCategories((prev) =>
                          toggleValue(prev, category)
                        )
                      }
                    />
                    {category}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t("filters.merchantsTitle")}>
          {merchants.length === 0 ? (
            <p className="stat-label">{t("filters.noMerchants")}</p>
          ) : (
            <ul className="expense-report-checkboxes">
              {merchants.map((merchant) => (
                <li key={merchant}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selectedMerchants.includes(merchant)}
                      onChange={() =>
                        setSelectedMerchants((prev) =>
                          toggleValue(prev, merchant)
                        )
                      }
                    />
                    {merchant}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title={t("preview.title", { count: report.orderCount })}>
        {report.rows.length === 0 ? (
          <p className="stat-label">{t("preview.empty")}</p>
        ) : (
          <table className="comparison-table">
            <thead>
              <tr>
                <th scope="col">{t("preview.columns.order")}</th>
                <th scope="col">{t("preview.columns.date")}</th>
                <th scope="col">{t("preview.columns.merchant")}</th>
                <th scope="col">{t("preview.columns.category")}</th>
                <th scope="col">{t("preview.columns.amount")}</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row) => (
                <tr key={row.orderId}>
                  <td>{row.orderId}</td>
                  <td>{formatDate(new Date(row.date), locale)}</td>
                  <td>{row.merchantId}</td>
                  <td>{row.category}</td>
                  <td>{formatXlm(BigInt(row.amountStroops), locale)} XLM</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="expense-report-total">
          {t("preview.total", { amount: formatXlm(report.totalStroops, locale) })}
        </p>
      </Card>
    </div>
  );
}
