import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import MerchantCatalogPage from "./page";

const { catalogState } = vi.hoisted(() => ({
  catalogState: {
    products: [
      {
        id: "p1",
        sku: "SKU-1",
        title: "Widget",
        priceStroops: "12500000",
        assetCode: "USDC" as const,
        stockQuantity: 10,
        isListed: true,
        updatedAt: "2025-01-01T00:00:00Z",
      },
      {
        id: "p2",
        sku: "SKU-2",
        title: "Gadget",
        priceStroops: "5000000",
        assetCode: "USDC" as const,
        stockQuantity: 2,
        isListed: true,
        updatedAt: "2025-01-01T00:00:00Z",
      },
    ],
    total: 2,
    loading: false,
    error: null as string | null,
    toggleListed: vi.fn(),
    refresh: vi.fn(),
  },
}));

vi.mock("../../../hooks/useMerchantCatalog", () => ({
  useMerchantCatalog: () => catalogState,
}));

vi.mock("../../../hooks/useCatalogFilters", () => ({
  useCatalogFilters: () => ({
    filters: { categories: [], lowStockOnly: false },
    setFilters: vi.fn(),
    resetFilters: vi.fn(),
    hydrated: true,
  }),
}));

vi.mock("../../../lib/catalogFilters", () => ({
  applyFilters: (products: unknown[]) => products,
  extractCategories: () => [],
  hasActiveFilters: () => false,
}));

vi.mock("../../../components/merchant/InventoryAlerts", () => ({
  InventoryThresholdField: () => null,
  LowStockBadge: () => null,
  LowStockBannerAlert: () => null,
}));

vi.mock("../../../components/filters/CatalogFilterSidebar", () => ({
  CatalogFilterSidebar: () => null,
  MobileCatalogFilterDrawer: () => null,
}));

vi.mock("../../../components/merchant/CatalogCsvImporter", () => ({
  CatalogCsvImporter: () => null,
}));

vi.mock("../../../components/merchant/BulkUpdateProductsModal", () => ({
  BulkUpdateProductsModal: ({
    open,
    products,
  }: {
    open: boolean;
    products: { title: string }[];
  }) =>
    open ? (
      <div role="dialog" aria-label="bulk update">
        {products.map((product) => (
          <span key={product.title}>{product.title}</span>
        ))}
      </div>
    ) : null,
}));

describe("MerchantCatalogPage bulk selection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    catalogState.total = 2;
    catalogState.loading = false;
    catalogState.error = null;
  });

  it("renders a selection checkbox per product", () => {
    render(<MerchantCatalogPage />);
    expect(
      screen.getByRole("checkbox", { name: "Select Widget" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Select Gadget" })
    ).toBeInTheDocument();
  });

  it("enables the bulk action only when products are selected", () => {
    render(<MerchantCatalogPage />);
    const bulkButton = screen.getByRole("button", {
      name: /bulk update stock \/ price \(0\)/i,
    });
    expect(bulkButton).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox", { name: "Select Widget" }));

    const enabled = screen.getByRole("button", {
      name: /bulk update stock \/ price \(1\)/i,
    });
    expect(enabled).toBeEnabled();
  });

  it("opens the bulk modal with only the selected products", () => {
    render(<MerchantCatalogPage />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Gadget" }));
    fireEvent.click(
      screen.getByRole("button", { name: /bulk update stock \/ price \(1\)/i })
    );

    const dialog = screen.getByRole("dialog", { name: "bulk update" });
    expect(dialog).toHaveTextContent("Gadget");
    expect(dialog).not.toHaveTextContent("Widget");
  });

  it("selects and deselects all products on the page", () => {
    render(<MerchantCatalogPage />);
    const selectAll = screen.getByRole("checkbox", {
      name: /select all products on this page/i,
    });

    fireEvent.click(selectAll);
    expect(
      screen.getByRole("button", { name: /bulk update stock \/ price \(2\)/i })
    ).toBeEnabled();

    fireEvent.click(selectAll);
    expect(
      screen.getByRole("button", { name: /bulk update stock \/ price \(0\)/i })
    ).toBeDisabled();
  });

  it("clears selection when changing pages", () => {
    catalogState.total = 60;
    render(<MerchantCatalogPage />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Select Widget" }));
    fireEvent.click(screen.getByRole("button", { name: /next/i }));

    expect(
      screen.getByRole("button", { name: /bulk update stock \/ price \(0\)/i })
    ).toBeDisabled();
  });
});
