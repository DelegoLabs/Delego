import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ApprovalDecisionRecord } from "../../lib/approvals";
import { ApprovalHistoryTable } from "./ApprovalHistoryTable";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("../../hooks/useCurrency", () => ({
  useCurrency: () => ({
    currencyId: "xlm",
    rate: { xlmUsdRate: 1 },
  }),
}));

vi.mock("@delegolabs/ui", () => ({
  Amount: ({ stroops }: { stroops: bigint }) => (
    <span>{String(stroops)}</span>
  ),
  Badge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

const record: ApprovalDecisionRecord = {
  orderId: "ord-1",
  item: "Product",
  merchantId: "merchant-1",
  amountStroops: 500_000_000n,
  decision: "approved",
  reason: null,
  decidedAt: new Date("2026-06-10T10:00:00Z"),
  delegationId: "del-1",
  agentId: "agent-1",
};

describe("ApprovalHistoryTable", () => {
  it("labels every approval cell for the mobile card layout", () => {
    render(<ApprovalHistoryTable records={[record]} />);

    const row = screen.getAllByRole("row")[1];
    const cells = within(row).getAllByRole("cell");

    expect(cells.map((cell) => cell.getAttribute("data-label"))).toEqual([
      "Order",
      "Item",
      "Merchant",
      "Amount",
      "Decision",
      "Reason",
      "Decided",
      "Agent",
      "Delegation",
    ]);
    expect(within(row).getByRole("link", { name: "ord-1" })).toHaveAttribute(
      "href",
      "/orders/ord-1"
    );
    expect(within(row).getByText("Approved")).toBeVisible();
  });
});
