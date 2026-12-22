import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BulkUpdateProductsModal } from "./BulkUpdateProductsModal";
import type { MerchantProduct } from "../../lib/merchantCatalog";

const { applyMock } = vi.hoisted(() => ({ applyMock: vi.fn() }));

vi.mock("../../lib/bulkProductUpdate", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../lib/bulkProductUpdate")>();
  return {
    ...actual,
    applyBulkProductPatches: (...args: Parameters<typeof applyMock>) =>
      applyMock(...args),
  };
});

const products: MerchantProduct[] = [
  {
    id: "p1",
    sku: "SKU-1",
    title: "Widget",
    priceStroops: "12500000",
    assetCode: "USDC",
    stockQuantity: 10,
    isListed: true,
    updatedAt: "2025-01-01T00:00:00Z",
  },
  {
    id: "p2",
    sku: "SKU-2",
    title: "Gadget",
    priceStroops: "5000000",
    assetCode: "USDC",
    stockQuantity: 2,
    isListed: true,
    updatedAt: "2025-01-01T00:00:00Z",
  },
];

describe("BulkUpdateProductsModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    applyMock.mockResolvedValue({ updatedIds: ["p1"], errors: [] });
  });

  it("renders nothing when closed", () => {
    const { container } = render(
      <BulkUpdateProductsModal
        open={false}
        products={products}
        onClose={() => {}}
        onUpdated={() => {}}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("prefills the selected products and submits only changed fields", async () => {
    const onUpdated = vi.fn();
    render(
      <BulkUpdateProductsModal
        open
        products={products}
        onClose={() => {}}
        onUpdated={onUpdated}
      />
    );

    expect(
      screen.getByRole("dialog", { name: /bulk update/i })
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Price for Widget")).toHaveValue("1.25");

    fireEvent.change(screen.getByLabelText("Price for Widget"), {
      target: { value: "15" },
    });
    fireEvent.change(screen.getByLabelText("Stock quantity for Widget"), {
      target: { value: "3" },
    });
    fireEvent.click(screen.getByRole("button", { name: /apply changes/i }));

    await waitFor(() => expect(applyMock).toHaveBeenCalledTimes(1));
    expect(applyMock).toHaveBeenCalledWith([
      {
        productId: "p1",
        patch: { priceStroops: "150000000", stockQuantity: 3 },
      },
    ]);
    expect(await screen.findByText(/updated 1 product\./i)).toBeInTheDocument();
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it("does not update unselected products", async () => {
    render(
      <BulkUpdateProductsModal
        open
        products={[products[1]]}
        onClose={() => {}}
        onUpdated={() => {}}
      />
    );

    fireEvent.change(screen.getByLabelText("Stock quantity for Gadget"), {
      target: { value: "8" },
    });
    fireEvent.click(screen.getByRole("button", { name: /apply changes/i }));

    await waitFor(() =>
      expect(applyMock).toHaveBeenCalledWith([
        { productId: "p2", patch: { stockQuantity: 8 } },
      ])
    );
  });

  it("validates inputs before submitting", async () => {
    render(
      <BulkUpdateProductsModal
        open
        products={products}
        onClose={() => {}}
        onUpdated={() => {}}
      />
    );

    fireEvent.change(screen.getByLabelText("Price for Widget"), {
      target: { value: "-5" },
    });
    fireEvent.click(screen.getByRole("button", { name: /apply changes/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/valid price/i);
    expect(applyMock).not.toHaveBeenCalled();
  });

  it("reports when there is nothing to change", async () => {
    render(
      <BulkUpdateProductsModal
        open
        products={products}
        onClose={() => {}}
        onUpdated={() => {}}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /apply changes/i }));

    expect(await screen.findByText(/no changes to apply/i)).toBeInTheDocument();
    expect(applyMock).not.toHaveBeenCalled();
  });

  it("surfaces partial failures", async () => {
    applyMock.mockResolvedValue({
      updatedIds: [],
      errors: [{ productId: "p1", message: "Server rejected the update." }],
    });
    const onUpdated = vi.fn();

    render(
      <BulkUpdateProductsModal
        open
        products={[products[0]]}
        onClose={() => {}}
        onUpdated={onUpdated}
      />
    );

    fireEvent.change(screen.getByLabelText("Stock quantity for Widget"), {
      target: { value: "1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /apply changes/i }));

    expect(
      await screen.findByText(/updated 0 of 1 products/i)
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/server rejected the update/i).length
    ).toBeGreaterThan(0);
    expect(onUpdated).not.toHaveBeenCalled();
  });

  it("closes with the Cancel button", () => {
    const onClose = vi.fn();
    render(
      <BulkUpdateProductsModal
        open
        products={products}
        onClose={onClose}
        onUpdated={() => {}}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
