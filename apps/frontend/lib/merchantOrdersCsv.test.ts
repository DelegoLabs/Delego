import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MERCHANT_ORDERS_CSV_HEADERS,
  buildMerchantOrdersCsv,
  carrierLabel,
  exportMerchantOrdersCsv,
  formatOrderTotal,
  merchantOrdersCsvFilename,
  orderToCsvRow,
} from "./merchantOrdersCsv";
import type { MerchantEscrowOrder } from "./merchantEscrowOrders";

function order(
  overrides: Partial<MerchantEscrowOrder> = {}
): MerchantEscrowOrder {
  return {
    orderId: "ord-1",
    escrowId: "esc-1",
    buyerAddress: "GBUYER123",
    amountStroops: "125000000",
    currency: "USDC",
    status: "shipped",
    shippingAddress: "1 Main St",
    fundedAt: "2025-01-01T00:00:00Z",
    deadline: "2025-01-05T00:00:00Z",
    carrier: "fedex",
    trackingNumber: "123456789012",
    ...overrides,
  };
}

describe("formatOrderTotal", () => {
  it("formats stroops as a decimal amount with currency", () => {
    expect(formatOrderTotal(order())).toBe("12.5 USDC");
    expect(formatOrderTotal(order({ amountStroops: "10000000" }))).toBe(
      "1 USDC"
    );
    expect(formatOrderTotal(order({ amountStroops: "1" }))).toBe(
      "0.0000001 USDC"
    );
  });
});

describe("carrierLabel", () => {
  it("maps known carrier codes and passes unknown values through", () => {
    expect(carrierLabel("fedex")).toBe("FedEx");
    expect(carrierLabel("ups")).toBe("UPS");
    expect(carrierLabel("postmates")).toBe("postmates");
    expect(carrierLabel(undefined)).toBe("");
  });
});

describe("orderToCsvRow", () => {
  it("exports the required columns in order", () => {
    expect(orderToCsvRow(order())).toEqual([
      "ord-1",
      "shipped",
      "12.5 USDC",
      "GBUYER123",
      "FedEx",
      "123456789012",
    ]);
  });

  it("uses empty strings for missing carrier and tracking", () => {
    expect(
      orderToCsvRow(order({ carrier: undefined, trackingNumber: undefined }))
    ).toEqual(["ord-1", "shipped", "12.5 USDC", "GBUYER123", "", ""]);
  });
});

describe("buildMerchantOrdersCsv", () => {
  it("includes headers and escapes CSV-sensitive fields", () => {
    const csv = buildMerchantOrdersCsv([
      order({ buyerAddress: 'G"BUYER",INC\nLINE2' }),
    ]);

    expect(csv.split("\r\n")[0]).toBe(MERCHANT_ORDERS_CSV_HEADERS.join(","));
    expect(csv).toContain('"G""BUYER"",INC\nLINE2"');
  });

  it("returns just the header row for an empty list", () => {
    expect(buildMerchantOrdersCsv([])).toBe(
      MERCHANT_ORDERS_CSV_HEADERS.join(",")
    );
  });
});

describe("exportMerchantOrdersCsv", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("does not download when there are no orders", () => {
    const createObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL,
      revokeObjectURL: vi.fn(),
    });

    expect(exportMerchantOrdersCsv([])).toBe(false);
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it("downloads a CSV for the supplied orders", () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const createObjectURL = vi.fn(() => "blob:test");
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL,
      revokeObjectURL: vi.fn(),
    });

    expect(
      exportMerchantOrdersCsv([order()], new Date("2025-06-01T00:00:00Z"))
    ).toBe(true);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(merchantOrdersCsvFilename(new Date("2025-06-01T00:00:00Z"))).toBe(
      "delego-orders-2025-06-01.csv"
    );
  });
});
