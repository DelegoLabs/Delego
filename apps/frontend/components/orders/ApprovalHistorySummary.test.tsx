import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ApprovalDecisionRecord } from "../../lib/approvals";
import { ApprovalHistorySummary } from "./ApprovalHistorySummary";

vi.mock("../../hooks/useCurrency", () => ({
  useCurrency: () => ({
    currencyId: "xlm",
    rate: { xlmUsdRate: 1 },
  }),
}));

vi.mock("@delegolabs/ui", () => ({
  Card: ({
    title,
    children,
  }: {
    title: string;
    children: React.ReactNode;
  }) => (
    <div data-testid={`card-${title.toLowerCase().replace(/\s+/g, "-")}`}>
      <h3>{title}</h3>
      {children}
    </div>
  ),
  Amount: ({ stroops }: { stroops: bigint }) => (
    <span data-testid="amount">{String(stroops)}</span>
  ),
}));

function makeRecord(
  overrides: Partial<ApprovalDecisionRecord> = {}
): ApprovalDecisionRecord {
  return {
    orderId: "ord-1",
    item: "Widget",
    merchantId: "merchant-1",
    amountStroops: 1_000_000_000n,
    decision: "approved",
    reason: null,
    decidedAt: new Date("2026-06-10T12:00:00Z"),
    delegationId: "del-1",
    agentId: "agent-1",
    ...overrides,
  };
}

describe("ApprovalHistorySummary", () => {
  it("renders all three stat cards", () => {
    render(<ApprovalHistorySummary records={[makeRecord()]} />);

    expect(screen.getByText("Approval Rate")).toBeInTheDocument();
    expect(screen.getByText("Total Approved Volume")).toBeInTheDocument();
    expect(screen.getByText("Avg Decision Time")).toBeInTheDocument();
  });

  it("computes approval rate correctly for a mix of decisions", () => {
    const records = [
      makeRecord({ orderId: "ord-1", decision: "approved" }),
      makeRecord({ orderId: "ord-2", decision: "approved" }),
      makeRecord({ orderId: "ord-3", decision: "rejected" }),
      makeRecord({ orderId: "ord-4", decision: "rejected" }),
    ];
    render(<ApprovalHistorySummary records={records} />);

    // 2 of 4 approved = 50.0%
    expect(screen.getByText("50.0%")).toBeInTheDocument();
    expect(screen.getByText("2 approved · 2 rejected")).toBeInTheDocument();
  });

  it("shows 100% when all decisions are approved", () => {
    const records = [
      makeRecord({ orderId: "ord-1", decision: "approved" }),
      makeRecord({ orderId: "ord-2", decision: "approved" }),
    ];
    render(<ApprovalHistorySummary records={records} />);

    expect(screen.getByText("100.0%")).toBeInTheDocument();
    expect(screen.getByText("2 approved · 0 rejected")).toBeInTheDocument();
  });

  it("shows 0% when all decisions are rejected", () => {
    const records = [
      makeRecord({ orderId: "ord-1", decision: "rejected" }),
      makeRecord({ orderId: "ord-2", decision: "rejected" }),
    ];
    render(<ApprovalHistorySummary records={records} />);

    expect(screen.getByText("0.0%")).toBeInTheDocument();
    expect(screen.getByText("0 approved · 2 rejected")).toBeInTheDocument();
  });

  it("sums only approved stroops for total approved volume", () => {
    const records = [
      makeRecord({
        orderId: "ord-1",
        decision: "approved",
        amountStroops: 2_000_000_000n,
      }),
      makeRecord({
        orderId: "ord-2",
        decision: "rejected",
        amountStroops: 5_000_000_000n,
      }),
      makeRecord({
        orderId: "ord-3",
        decision: "approved",
        amountStroops: 3_000_000_000n,
      }),
    ];
    render(<ApprovalHistorySummary records={records} />);

    // Only the two approved amounts: 2B + 3B = 5_000_000_000
    const amount = screen.getByTestId("amount");
    expect(amount.textContent).toBe("5000000000");
  });

  it("shows the correct singular for a single approved decision", () => {
    render(
      <ApprovalHistorySummary
        records={[makeRecord({ decision: "approved" })]}
      />
    );

    expect(screen.getByText("across 1 decision")).toBeInTheDocument();
  });

  it("shows the correct plural for multiple approved decisions", () => {
    render(
      <ApprovalHistorySummary
        records={[
          makeRecord({ orderId: "ord-1", decision: "approved" }),
          makeRecord({ orderId: "ord-2", decision: "approved" }),
        ]}
      />
    );

    expect(screen.getByText("across 2 decisions")).toBeInTheDocument();
  });

  it("shows — for avg decision time when records have no createdAt", () => {
    render(<ApprovalHistorySummary records={[makeRecord()]} />);

    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("not available")).toBeInTheDocument();
  });

  it("renders the accessible region label", () => {
    render(<ApprovalHistorySummary records={[makeRecord()]} />);

    expect(
      screen.getByRole("region", { name: "Approval history summary" })
    ).toBeInTheDocument();
  });
});
