import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import MerchantOrdersPage from "./page";
import type { MerchantEscrowOrder } from "../../../lib/merchantEscrowOrders";

const { ordersState, exportMock } = vi.hoisted(() => ({
  ordersState: {
    orders: [] as MerchantEscrowOrder[],
    loading: false,
    error: null as string | null,
    refresh: vi.fn(),
  },
  exportMock: vi.fn((_orders: MerchantEscrowOrder[]) => true),
}));

vi.mock("../../../hooks/useMerchantEscrowOrders", () => ({
  useMerchantEscrowOrders: () => ordersState,
}));

vi.mock("../../../hooks/useNow", () => ({
  useNow: () => new Date("2025-01-01T00:00:00Z"),
}));

vi.mock("../../../components/delegations/ExpiryCountdown", () => ({
  ExpiryCountdown: () => null,
}));

vi.mock("../../../components/orders/ShipmentUploadModal", () => ({
  ShipmentUploadModal: () => null,
}));

vi.mock("../../../components/escrows/DeliveryEvidenceUploader", () => ({
  DeliveryEvidenceUploader: () => null,
}));

vi.mock("../../../components/orders/VirtualTable", () => ({
  VirtualTable: ({
    data,
    renderRow,
  }: {
    data: MerchantEscrowOrder[];
    renderRow: (item: MerchantEscrowOrder) => React.ReactNode;
  }) => <div>{data.map((item) => renderRow(item))}</div>,
}));

vi.mock("../../../lib/merchantOrdersCsv", () => ({
  exportMerchantOrdersCsv: exportMock,
}));

function order(
  orderId: string,
  status: MerchantEscrowOrder["status"]
): MerchantEscrowOrder {
  return {
    orderId,
    escrowId: `esc-${orderId}`,
    buyerAddress: "GBUYER",
    amountStroops: "10000000",
    currency: "USDC",
    status,
    shippingAddress: "1 Main St",
    fundedAt: "2025-01-01T00:00:00Z",
    deadline: "2025-01-05T00:00:00Z",
  };
}

describe("MerchantOrdersPage CSV export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ordersState.loading = false;
    ordersState.error = null;
    ordersState.orders = [
      order("funded-1", "funded"),
      order("shipped-1", "shipped"),
      order("delivered-1", "delivered"),
    ];
    exportMock.mockReturnValue(true);
  });

  it("exports only the orders in the active filter", () => {
    render(<MerchantOrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: /export orders csv/i }));

    expect(exportMock).toHaveBeenCalledTimes(1);
    const exported = exportMock.mock.calls[0][0];
    expect(exported.map((item) => item.orderId)).toEqual(["funded-1"]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Exported 1 order to CSV."
    );
  });

  it("switches tabs before exporting", () => {
    render(<MerchantOrdersPage />);

    fireEvent.click(screen.getByRole("tab", { name: /shipped/i }));
    fireEvent.click(screen.getByRole("button", { name: /export orders csv/i }));

    const exported = exportMock.mock.calls[0][0];
    expect(exported.map((item) => item.orderId)).toEqual(["shipped-1"]);
  });

  it("disables export when the active queue is empty", () => {
    ordersState.orders = [order("shipped-1", "shipped")];
    render(<MerchantOrdersPage />);

    expect(
      screen.getByRole("button", { name: /export orders csv/i })
    ).toBeDisabled();
  });
});
