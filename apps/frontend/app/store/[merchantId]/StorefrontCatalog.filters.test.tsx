import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StorefrontCatalog } from "./StorefrontCatalog";
import type { MerchantProduct } from "../../../lib/storefront";

const navigationMocks = vi.hoisted(() => ({
  searchParams: new URLSearchParams(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigationMocks.push }),
  usePathname: () => "/store/merchant",
  useSearchParams: () => navigationMocks.searchParams,
}));

vi.mock("../../../hooks/useCart", () => ({
  useCart: () => ({
    addItem: vi.fn(),
    openDrawer: vi.fn(),
    summary: { totalQuantity: 0 },
  }),
}));
vi.mock("../../../components/storefront/StockDepletionPanel", () => ({
  StockDepletionPanel: () => null,
}));
vi.mock("../../../components/storefront/ProductQuestions", () => ({
  ProductQuestions: () => null,
}));
vi.mock("../../../lib/stockDepletion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/stockDepletion")>()),
  fetchStockDepletion: vi.fn().mockResolvedValue(null),
}));

function makeProduct(
  id: string,
  name: string,
  priceStroops: string,
  remainingStock: number
): MerchantProduct {
  return {
    id,
    name,
    description: `Description for ${name}`,
    priceStroops,
    active: true,
    stock: {
      productId: id,
      remainingStock,
      reservedStock: 0,
      allowBackorder: false,
      restockWaitlistCount: 0,
    },
  };
}

const products: MerchantProduct[] = [
  makeProduct("p1", "Cheap In Stock", "1000000", 10),
  makeProduct("p2", "Mid Out Of Stock", "5000000", 0),
  makeProduct("p3", "Expensive In Stock", "20000000", 2),
];

function renderCatalog() {
  return render(
    <StorefrontCatalog
      products={products}
      merchantId="merchant"
      merchantName="Merchant"
      payoutAddress="GABC"
    />
  );
}

function sidebarControls() {
  return within(
    screen.getByRole("complementary", { name: /filter products/i })
  );
}

describe("StorefrontCatalog filters", () => {
  beforeEach(() => {
    navigationMocks.searchParams = new URLSearchParams();
    navigationMocks.push.mockReset();
    navigationMocks.push.mockImplementation((url: string) => {
      const qs = url.includes("?") ? url.split("?")[1] : "";
      navigationMocks.searchParams = new URLSearchParams(qs);
    });
    vi.stubGlobal("scrollTo", vi.fn());
  });

  afterEach(() => vi.unstubAllGlobals());

  it("shows the in-stock toggle and visual price range slider in the sidebar", () => {
    renderCatalog();

    const controls = sidebarControls();
    expect(controls.getByLabelText(/in stock only/i)).toBeInTheDocument();
    expect(controls.getByLabelText("Min price slider")).toHaveValue("1000000");
    expect(controls.getByLabelText("Max price slider")).toHaveValue("20000000");
  });

  it("hydrates in-stock and price filters from URL params", () => {
    navigationMocks.searchParams = new URLSearchParams(
      "inStock=1&minPrice=1000000&maxPrice=10000000"
    );
    renderCatalog();

    const controls = sidebarControls();
    expect(controls.getByLabelText(/in stock only/i)).toBeChecked();
    expect(controls.getByLabelText(/minimum price/i)).toHaveValue(1000000);
    expect(controls.getByLabelText(/maximum price/i)).toHaveValue(10000000);
    expect(screen.getByText("Cheap In Stock")).toBeInTheDocument();
    expect(screen.queryByText("Mid Out Of Stock")).toBeNull();
    expect(screen.queryByText("Expensive In Stock")).toBeNull();
  });

  it("hides out-of-stock items and syncs inStock=1 when toggled", () => {
    renderCatalog();
    expect(screen.getByText("Mid Out Of Stock")).toBeInTheDocument();

    fireEvent.click(sidebarControls().getByLabelText(/in stock only/i));

    expect(screen.queryByText("Mid Out Of Stock")).toBeNull();
    expect(screen.getByText("Cheap In Stock")).toBeInTheDocument();
    expect(navigationMocks.push).toHaveBeenCalledWith(
      expect.stringContaining("inStock=1"),
      { scroll: false }
    );
  });

  it("filters by price range inputs and syncs minPrice/maxPrice to the URL", () => {
    renderCatalog();

    const controls = sidebarControls();
    fireEvent.change(controls.getByLabelText(/minimum price/i), {
      target: { value: "4000000" },
    });
    fireEvent.change(controls.getByLabelText(/maximum price/i), {
      target: { value: "10000000" },
    });

    expect(screen.queryByText("Cheap In Stock")).toBeNull();
    expect(screen.getByText("Mid Out Of Stock")).toBeInTheDocument();
    expect(screen.queryByText("Expensive In Stock")).toBeNull();

    const url: string = navigationMocks.push.mock.calls.at(-1)![0] as string;
    expect(url).toContain("minPrice=4000000");
    expect(url).toContain("maxPrice=10000000");
  });

  it("filters by the visual price range slider and syncs to the URL", () => {
    renderCatalog();

    fireEvent.change(sidebarControls().getByLabelText("Min price slider"), {
      target: { value: "10000000" },
    });

    expect(screen.queryByText("Cheap In Stock")).toBeNull();
    expect(screen.queryByText("Mid Out Of Stock")).toBeNull();
    expect(screen.getByText("Expensive In Stock")).toBeInTheDocument();
    expect(navigationMocks.push).toHaveBeenCalledWith(
      expect.stringContaining("minPrice=10000000"),
      { scroll: false }
    );
  });

  it("clears active filters and their URL params", () => {
    renderCatalog();
    fireEvent.click(sidebarControls().getByLabelText(/in stock only/i));
    expect(screen.queryByText("Mid Out Of Stock")).toBeNull();

    fireEvent.click(sidebarControls().getByRole("button", { name: /clear filters/i }));

    expect(screen.getByText("Mid Out Of Stock")).toBeInTheDocument();
    expect(navigationMocks.push).toHaveBeenCalledWith("/store/merchant", {
      scroll: false,
    });
  });

  it("shares filter state with the mobile filter drawer", () => {
    renderCatalog();

    fireEvent.click(screen.getByRole("button", { name: /^filters/i }));
    const dialog = screen.getByRole("dialog", { name: /filter products/i });
    expect(dialog).toBeInTheDocument();

    fireEvent.click(within(dialog).getByLabelText(/in stock only/i));
    expect(screen.queryByText("Mid Out Of Stock")).toBeNull();
    expect(navigationMocks.push).toHaveBeenCalledWith(
      expect.stringContaining("inStock=1"),
      { scroll: false }
    );

    fireEvent.click(within(dialog).getByRole("button", { name: /close filter drawer/i }));
  });
});
