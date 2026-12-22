import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SpendVelocityCard } from "./SpendVelocityCard";

vi.mock("../../hooks/useCurrency", () => ({
  useCurrency: () => ({
    currencyId: "XLM",
    rate: { xlmUsdRate: 0.12 },
  }),
}));

describe("SpendVelocityCard", () => {
  it("shows remaining budget, transaction count, and projected exhaustion", () => {
    render(
      <SpendVelocityCard
        spent={250n}
        cap={1000n}
        transactionCount={3}
        projectedExhaustionDate={new Date("2026-02-20T00:00:00Z")}
        burnRatePerDay={25}
        now={new Date("2026-01-11T00:00:00Z")}
      />
    );

    expect(screen.getByTestId("spend-velocity-card")).toBeInTheDocument();
    expect(screen.getByText("Spend Velocity")).toBeInTheDocument();
    expect(screen.getByTestId("transaction-count")).toHaveTextContent("3");
    expect(screen.getByTestId("projected-exhaustion")).toHaveTextContent(
      "Feb 20, 2026"
    );
    expect(screen.getByTestId("burn-rate")).toHaveTextContent("25.00 XLM/day");
    expect(
      screen.getByRole("progressbar", { name: /spend velocity gauge 25%/i })
    ).toHaveAttribute("aria-valuenow", "25");
  });

  it("says not enough data when no projection is available", () => {
    render(
      <SpendVelocityCard
        spent={0n}
        cap={1000n}
        transactionCount={0}
        projectedExhaustionDate={null}
      />
    );

    expect(screen.getByTestId("projected-exhaustion")).toHaveTextContent(
      "Not enough data"
    );
    expect(screen.getByTestId("burn-rate")).toHaveTextContent("—");
  });

  it("shows limit reached when the projected date is in the past", () => {
    render(
      <SpendVelocityCard
        spent={1000n}
        cap={1000n}
        transactionCount={5}
        projectedExhaustionDate={new Date("2026-01-01T00:00:00Z")}
        now={new Date("2026-01-11T00:00:00Z")}
      />
    );

    expect(screen.getByTestId("projected-exhaustion")).toHaveTextContent(
      "Limit reached"
    );
  });
});
