import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Order } from "@delegolabs/types";
import { adaptOrder } from "@delegolabs/api-generated";
import OrderDetailPage from "./page";

const mockOrderId = vi.fn<() => string>();
const mockOrders = vi.fn<() => Order[]>();
const mockLoading = vi.fn<() => boolean>();
const mockCopySensitive = vi.fn<(value: string) => Promise<void>>();

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: mockOrderId() }),
}));

vi.mock("../../../hooks/useOrders", () => ({
  useOrders: () => ({ orders: mockOrders(), loading: mockLoading() }),
}));

vi.mock("../../../hooks/useNetwork", () => ({
  useNetwork: () => ({ networkId: "testnet" }),
}));

vi.mock("../../../lib/clipboard", () => ({
  copySensitive: (value: string) => mockCopySensitive(value),
}));

vi.mock("../../../components/orders/ReceiptPanel", () => ({
  ReceiptPanel: ({ order }: { order: Order }) => (
    <div data-testid="receipt-panel">{order.id}</div>
  ),
}));

vi.mock("../../../components/orders/TaxBreakdownPanel", () => ({
  TaxBreakdownPanel: () => <div data-testid="tax-breakdown-panel" />,
}));

vi.mock("../../../components/orders/PathPaymentQuoteVisualizer", () => ({
  PathPaymentQuotePanel: () => <div data-testid="path-payment-quote-panel" />,
}));

vi.mock("../../../components/orders/OrderTrackingCard", () => ({
  OrderTrackingCard: () => <div data-testid="order-tracking-card" />,
}));

vi.mock("../../../components/orders/EscrowTimeline", () => ({
  EscrowTimeline: () => <div data-testid="escrow-timeline" />,
}));

vi.mock("../../../components/escrows/OnChainVerificationPanel", () => ({
  OnChainVerificationPanel: () => <div data-testid="on-chain-verification" />,
}));

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "ord-1452",
    delegationId: "del-1",
    merchantId: "merch-1",
    status: "escrowed",
    totalStroops: 250000000n,
    currency: "USDC",
    lineItems: [
      { productId: "prod-1", quantity: 1, unitPriceStroops: 250000000n },
    ],
    escrowContractId: "escrow-contract-99",
    transactionHash:
      "a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0",
    createdAt: new Date("2026-06-01T12:00:00Z"),
    updatedAt: new Date("2026-06-01T12:05:00Z"),
    ...overrides,
  };
}

describe("OrderDetailPage (#1452)", () => {
  beforeEach(() => {
    mockOrderId.mockReturnValue("ord-1452");
    mockLoading.mockReturnValue(false);
    mockCopySensitive.mockReset();
    mockCopySensitive.mockResolvedValue(undefined);
  });

  it("renders escrow status badge, copyable Stellar transaction hash, and View Escrow Details link", async () => {
    const user = userEvent.setup();
    const order = makeOrder();
    mockOrders.mockReturnValue([order]);

    render(<OrderDetailPage />);

    expect(screen.getByText("Escrowed")).toHaveClass(
      "status-badge",
      "order-status-escrowed"
    );
    expect(screen.getByTestId("order-transaction-hash")).toHaveTextContent(
      order.transactionHash!
    );

    const copyBtn = screen.getByRole("button", {
      name: "Copy transaction hash",
    });
    await user.click(copyBtn);
    expect(mockCopySensitive).toHaveBeenCalledWith(order.transactionHash);
    expect(copyBtn).toHaveTextContent("Copied");

    const escrowLink = screen.getByRole("link", {
      name: "View Escrow Details",
    });
    expect(escrowLink).toHaveAttribute("href", "/escrows/escrow-contract-99");
  });

  it("falls back gracefully when transaction hash and escrow contract ID are absent", () => {
    mockOrders.mockReturnValue([
      makeOrder({
        status: "pending_approval",
        transactionHash: null,
        escrowContractId: null,
      }),
    ]);

    render(<OrderDetailPage />);

    expect(screen.getByText("Pending approval")).toHaveClass(
      "status-badge",
      "order-status-pending_approval"
    );
    expect(screen.getByText("Not available yet")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Copy transaction hash" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Not yet escrowed")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "View Escrow Details" })
    ).not.toBeInTheDocument();
  });

  it("uses metadata.transactionHash when the top-level field is absent", () => {
    mockOrders.mockReturnValue([
      makeOrder({
        transactionHash: undefined,
        metadata: { transactionHash: "metadata-tx-hash" },
      }),
    ]);

    render(<OrderDetailPage />);

    expect(screen.getByTestId("order-transaction-hash")).toHaveTextContent(
      "metadata-tx-hash"
    );
  });

  it("preserves transactionHash in adaptOrder when provided or omitted", () => {
    const adaptedWithHash = adaptOrder({
      id: "ord-1",
      userId: "usr-1",
      delegationId: "del-1",
      merchantId: "merch-1",
      status: "escrowed",
      totalStroops: "10000000",
      lineItems: [],
      escrowContractId: "esc-1",
      transactionHash: "txhash-xyz",
      createdAt: "2026-06-01T00:00:00.000Z",
      updatedAt: "2026-06-01T00:00:00.000Z",
    });
    expect(adaptedWithHash.transactionHash).toBe("txhash-xyz");

    const adaptedWithoutHash = adaptOrder({
      id: "ord-2",
      userId: "usr-1",
      delegationId: "del-1",
      merchantId: "merch-1",
      status: "draft",
      totalStroops: "10000000",
      lineItems: [],
      escrowContractId: null,
      createdAt: "2026-06-01T00:00:00.000Z",
      updatedAt: "2026-06-01T00:00:00.000Z",
    });
    expect(adaptedWithoutHash.transactionHash).toBeUndefined();
  });
});
