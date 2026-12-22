import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../messages/en.json";
import deMessages from "../../../messages/de.json";
import WeeklyReportPage from "./page";

const { reportNow } = vi.hoisted(() => ({
  reportNow: new Date("2026-06-22T12:00:00Z"),
}));

function renderPage(locale: "en" | "en-GB" | "de" = "en-GB") {
  const messages = locale === "de" ? deMessages : enMessages;
  return render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <WeeklyReportPage />
    </NextIntlClientProvider>
  );
}

vi.mock("../../../hooks/useNow", () => ({
  useNow: () => reportNow,
}));

vi.mock("../../../hooks/useOrders", () => ({
  useOrders: () => ({
    orders: [
      {
        id: "o1",
        delegationId: "del-1",
        status: "settled",
        lineItems: [],
        totalStroops: 10_000_000n,
        createdAt: new Date("2026-06-21T12:00:00Z"),
      },
    ],
    loading: false,
  }),
}));

vi.mock("../../../hooks/useQueryParamState", () => ({
  useQueryParamState: () => [1, vi.fn(), { hydrated: true }],
}));

const { downloadCsvMock } = vi.hoisted(() => ({
  downloadCsvMock: vi.fn(),
}));

vi.mock("../../../lib/csv", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../lib/csv")>();
  return { ...actual, downloadCsv: downloadCsvMock };
});

describe("WeeklyReportPage", () => {
  beforeEach(() => {
    downloadCsvMock.mockClear();
  });

  it("renders KPI cards, a daily spend sparkline, and the top delegations table", () => {
    renderPage();
    expect(screen.getByText("Weekly report")).toBeDefined();
    expect(screen.getByText("Total spend")).toBeDefined();
    expect(screen.getAllByText("1.00 XLM").length).toBeGreaterThan(0);
    expect(screen.getByText("del-1")).toBeDefined();
    expect(
      screen.getByRole("img", { name: /daily spend over 7 days/i })
    ).toBeDefined();
  });

  it("downloads the report as CSV", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /download csv/i }));

    expect(downloadCsvMock).toHaveBeenCalledTimes(1);
    const [filename, content] = downloadCsvMock.mock.calls[0];
    expect(filename).toMatch(/^delego-weekly-report-.*\.csv$/);
    expect(content).toContain("Section,Label,Value,Detail");
    expect(content).toContain("del-1");
  });

  it("formats the report period using the active locale", () => {
    renderPage("en-GB");

    expect(screen.getByText("15 Jun 2026 – 22 Jun 2026")).toBeDefined();
  });

  it("renders localized German headings, controls, KPIs, and table headers", () => {
    renderPage("de");

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: deMessages.reports.weekly.title,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(deMessages.reports.weekly.subtitle)
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(deMessages.reports.weekly.controls.period)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: deMessages.reports.weekly.controls.copySummary,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: deMessages.reports.weekly.controls.downloadCsv,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: deMessages.reports.weekly.controls.print,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(deMessages.reports.weekly.kpi.totalSpendTitle)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", {
        name: deMessages.reports.weekly.topDelegations.columns.delegation,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Tägliche Ausgaben über 7 Tage/i })
    ).toBeInTheDocument();
  });
});
