import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { LimitUsageBar } from "./LimitUsageBar";
import { formatDate } from "../../lib/intl";

vi.mock("../../hooks/useCurrency", () => ({
  useCurrency: () => ({
    currencyId: "XLM",
    rate: { xlmUsdRate: 0.12 },
  }),
}));

function renderWithLocale(ui: ReactElement, locale = "en") {
  return render(
    <NextIntlClientProvider locale={locale} messages={{}}>
      {ui}
    </NextIntlClientProvider>
  );
}

describe("LimitUsageBar", () => {
  it("renders compact progressbar with calm percentage", () => {
    renderWithLocale(<LimitUsageBar spent={30n} cap={100n} density="compact" />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "30");
    expect(screen.getByText("Period Spending (30%)")).toBeInTheDocument();
  });

  it("renders expanded view with near-limit warning when usage > 90%", () => {
    renderWithLocale(<LimitUsageBar spent={95n} cap={100n} density="expanded" />);
    expect(screen.getByText("Spending Policy Headroom")).toBeInTheDocument();
    expect(screen.getByText("Near Spend Limit (95% Used)")).toBeInTheDocument();
  });

  it("renders daily and total allowance breakdown in expanded view", () => {
    renderWithLocale(
      <LimitUsageBar
        spent={300n}
        cap={1000n}
        dailyCap={400n}
        dailySpent={150n}
        density="expanded"
      />
    );
    expect(screen.getByText("Remaining Total Allowance")).toBeInTheDocument();
    expect(screen.getByTestId("daily-allowance-breakdown")).toBeInTheDocument();
    expect(screen.getByText("Remaining Daily Allowance")).toBeInTheDocument();
    expect(screen.getByText("Daily Allowance Cap")).toBeInTheDocument();
  });

  it("renders spend ledger entries when provided in expanded view", () => {
    const ledger = [
      {
        id: "e-1",
        amount: 20000000n,
        merchant: "Grocery Store",
        timestamp: "2026-08-25T10:00:00Z",
      },
    ];
    renderWithLocale(
      <LimitUsageBar
        spent={20000000n}
        cap={100000000n}
        density="expanded"
        ledgerEntries={ledger}
      />
    );
    expect(screen.getByText("Recent Spend Ledger")).toBeInTheDocument();
    expect(screen.getByText("Grocery Store")).toBeInTheDocument();
  });

  it("formats ledger entry dates (string and Date) using the active next-intl locale", () => {
    const tsString = "2026-08-25T12:00:00Z";
    const tsDate = new Date("2026-09-10T12:00:00Z");
    const ledger = [
      { id: "e-str", amount: 10000000n, merchant: "Shop A", timestamp: tsString },
      { id: "e-date", amount: 20000000n, merchant: "Shop B", timestamp: tsDate },
    ];

    const expectedEnStr = formatDate(new Date(tsString), "en");
    const expectedEnDate = formatDate(tsDate, "en");
    const expectedDeStr = formatDate(new Date(tsString), "de");
    const expectedDeDate = formatDate(tsDate, "de");
    expect(expectedDeStr).not.toBe(expectedEnStr);

    const { unmount } = renderWithLocale(
      <LimitUsageBar spent={30000000n} cap={100000000n} density="expanded" ledgerEntries={ledger} />,
      "en"
    );
    expect(screen.getByText(expectedEnStr)).toBeInTheDocument();
    expect(screen.getByText(expectedEnDate)).toBeInTheDocument();
    unmount();

    renderWithLocale(
      <LimitUsageBar spent={30000000n} cap={100000000n} density="expanded" ledgerEntries={ledger} />,
      "de"
    );
    expect(screen.getByText(expectedDeStr)).toBeInTheDocument();
    expect(screen.getByText(expectedDeDate)).toBeInTheDocument();
  });
});
