import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MerchantPayoutsPage from "./page";
import { useMerchantCatalog } from "../../../hooks/useMerchantCatalog";
import { useMerchantEscrowOrders } from "../../../hooks/useMerchantEscrowOrders";
import { useMerchantPayouts } from "../../../hooks/useMerchantPayouts";
import { useNetwork } from "../../../hooks/useNetwork";
import type { MerchantEscrowOrder } from "../../../lib/merchantEscrowOrders";

vi.mock("../../../hooks/useMerchantCatalog", () => ({
  useMerchantCatalog: vi.fn(),
}));
vi.mock("../../../hooks/useMerchantEscrowOrders", () => ({
  useMerchantEscrowOrders: vi.fn(),
}));
vi.mock("../../../hooks/useMerchantPayouts", () => ({
  useMerchantPayouts: vi.fn(),
}));
vi.mock("../../../hooks/useNetwork", () => ({ useNetwork: vi.fn() }));
vi.mock("../../../components/merchant/InventoryAlerts", () => ({
  LowStockBanner: () => null,
}));
vi.mock("../../../components/merchant/RevenueAreaChart", () => ({
  RevenueAreaChart: () => null,
}));
vi.mock("../../../components/PayoutHistoryTable", () => ({
  PayoutHistoryTable: () => null,
}));

const usdcOrder: MerchantEscrowOrder = {
  orderId: "usdc-order",
  escrowId: "usdc-escrow",
  buyerAddress: "buyer",
  amountStroops: "25000000",
  currency: "USDC",
  status: "funded",
  shippingAddress: "",
  fundedAt: "2026-12-22",
  deadline: "2026-12-30",
};

describe("MerchantPayoutsPage projections", () => {
  beforeEach(() => {
    vi.mocked(useMerchantCatalog).mockReturnValue({ products: [] } as never);
    vi.mocked(useMerchantPayouts).mockReturnValue({
      payouts: [],
      loading: false,
      error: null,
    });
    vi.mocked(useMerchantEscrowOrders).mockReturnValue({
      orders: [],
      loading: false,
      error: null,
      refresh: vi.fn(),
    });
    vi.mocked(useNetwork).mockReturnValue({
      network: { id: "testnet" },
    } as never);
  });

  afterEach(() => cleanup());

  it("includes funded USDC order value in its asset card and projected payout", () => {
    vi.mocked(useMerchantEscrowOrders).mockReturnValue({
      orders: [usdcOrder],
      loading: false,
      error: null,
      refresh: vi.fn(),
    });

    render(<MerchantPayoutsPage />);

    expect(screen.getByText("2.5 USDC")).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "USDC projected net payouts" })
    ).toHaveTextContent("2.475 USDC");
  });

  it("keeps projected payout totals separate by asset", () => {
    vi.mocked(useMerchantEscrowOrders).mockReturnValue({
      orders: [
        usdcOrder,
        {
          ...usdcOrder,
          orderId: "xlm-order",
          escrowId: "xlm-escrow",
          currency: "XLM",
        },
      ],
      loading: false,
      error: null,
      refresh: vi.fn(),
    });

    render(<MerchantPayoutsPage />);

    expect(
      screen.getByRole("region", { name: "USDC projected net payouts" })
    ).toHaveTextContent("2.475 USDC");
    expect(
      screen.getByRole("region", { name: "XLM projected net payouts" })
    ).toHaveTextContent("2.475 XLM");
  });

  it("does not show a zero projection while orders are loading or initially failed", () => {
    vi.mocked(useMerchantEscrowOrders).mockReturnValue({
      orders: [],
      loading: true,
      error: null,
      refresh: vi.fn(),
    });
    const { rerender } = render(<MerchantPayoutsPage />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading projected payouts"
    );
    expect(
      screen.queryByRole("region", { name: /projected net payouts/i })
    ).not.toBeInTheDocument();

    vi.mocked(useMerchantEscrowOrders).mockReturnValue({
      orders: [],
      loading: false,
      error: "Orders unavailable",
      refresh: vi.fn(),
    });
    rerender(<MerchantPayoutsPage />);

    expect(screen.getByRole("alert")).toHaveTextContent("Orders unavailable");
    expect(
      screen.queryByRole("region", { name: /projected net payouts/i })
    ).not.toBeInTheDocument();
  });

  it("identifies retained orders when a refresh fails", () => {
    vi.mocked(useMerchantEscrowOrders).mockReturnValue({
      orders: [usdcOrder],
      loading: false,
      error: "Refresh failed",
      refresh: vi.fn(),
    });

    render(<MerchantPayoutsPage />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "previously loaded data"
    );
    expect(
      screen.getByRole("region", { name: "USDC projected net payouts" })
    ).toHaveTextContent("2.475 USDC");
  });
});
