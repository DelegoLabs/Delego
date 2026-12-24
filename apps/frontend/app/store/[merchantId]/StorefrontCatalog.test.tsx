import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { vi } from "vitest";
import { getWishlistItems, removeWishlistItem } from "../../../lib/wishlist";
import { StorefrontCatalog } from "./StorefrontCatalog";

const cartMocks = vi.hoisted(() => ({
  addItem: vi.fn(),
  openDrawer: vi.fn(),
}));

const navigationMocks = vi.hoisted(() => ({
  searchParams: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/store/merchant",
  useSearchParams: () => navigationMocks.searchParams,
}));

vi.mock("../../../hooks/useCart", () => ({
  useCart: () => ({
    addItem: cartMocks.addItem,
    openDrawer: cartMocks.openDrawer,
    summary: { totalQuantity: 0 },
  }),
}));
vi.mock("../../../components/storefront/StockDepletionPanel", () => ({
  StockDepletionPanel: () => null,
}));
vi.mock("../../../components/storefront/ProductQuestions", () => ({
  ProductQuestions: () => null,
}));

class IntersectionObserverMock {
  static instances: IntersectionObserverMock[] = [];
  readonly observe = vi.fn();
  readonly disconnect = vi.fn();
  constructor(private readonly callback: IntersectionObserverCallback) {
    IntersectionObserverMock.instances.push(this);
  }
  trigger() {
    this.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }
}

const products = Array.from({ length: 13 }, (_, index) => ({
  id: `product-${index + 1}`,
  name: `Product ${index + 1}`,
  description: "Description",
  priceStroops: "10000000",
  active: true,
}));

async function waitForWishlistState(
  merchantId: string,
  productId: string,
  shouldBeSaved: boolean
) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const items = await getWishlistItems();
    if (
      items.some(
        (item) => item.merchantId === merchantId && item.productId === productId
      ) === shouldBeSaved
    ) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("Wishlist did not reach the expected persisted state.");
}

describe("StorefrontCatalog infinite scrolling", () => {
  beforeEach(() => {
    IntersectionObserverMock.instances = [];
    vi.stubGlobal("IntersectionObserver", IntersectionObserverMock);
    vi.stubGlobal("scrollTo", vi.fn());
    sessionStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("renders an initial page, appends the next products, and ends the catalog", async () => {
    vi.useFakeTimers();
    try {
      render(
        <StorefrontCatalog
          products={products}
          merchantId="merchant"
          merchantName="Merchant"
          payoutAddress="GABC"
        />
      );
      expect(screen.getByText("Product 12")).toBeInTheDocument();
      expect(screen.queryByText("Product 13")).not.toBeInTheDocument();

      act(() => IntersectionObserverMock.instances[0].trigger());
      expect(screen.getByLabelText("Loading more products")).toBeInTheDocument();
      await act(async () => {
        vi.advanceTimersByTime(0);
      });
      expect(screen.getByText("Product 13")).toBeInTheDocument();
      expect(screen.getByText("Product 1")).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("end of this catalog");
    } finally {
      vi.useRealTimers();
    }
  });

  it("resets the visible page when the search changes", () => {
    render(
      <StorefrontCatalog
        products={products}
        merchantId="merchant"
        merchantName="Merchant"
        payoutAddress="GABC"
      />
    );
    const input = screen.getByLabelText("Search products");
    fireEvent.change(input, { target: { value: "Product 13" } });
    expect(screen.getByText("Product 13")).toBeInTheDocument();
    expect(screen.queryByText("Product 12")).not.toBeInTheDocument();
  });

  it("restores a saved catalog position after enough cards are rendered", async () => {
    sessionStorage.setItem(
      "delego:storefront-catalog:merchant",
      JSON.stringify({ displayedCount: 13, scrollY: 480 })
    );
    render(
      <StorefrontCatalog
        products={products}
        merchantId="merchant"
        merchantName="Merchant"
        payoutAddress="GABC"
      />
    );
    await act(async () => {});
    expect(screen.getByText("Product 13")).toBeInTheDocument();
  });

  it("opens the product image viewer from a gallery thumbnail", () => {
    render(
      <StorefrontCatalog
        products={[
          {
            ...products[0],
            images: ["https://images.example.com/product.jpg"],
          },
        ]}
        merchantId="merchant"
        merchantName="Merchant"
        payoutAddress="GABC"
      />
    );
    fireEvent.click(
      screen.getByRole("button", { name: "View Product 1 image 1" })
    );
    expect(
      screen.getByRole("dialog", { name: "Product image viewer" })
    ).toBeInTheDocument();
    expect(screen.getByAltText("Product image 1")).toHaveAttribute(
      "src",
      "https://images.example.com/product.jpg"
    );
  });

  it("persists a saved product and moves it from the wishlist drawer to the cart", async () => {
    const merchantId = "wishlist-test-merchant";
    await removeWishlistItem(merchantId, "product-1");
    cartMocks.addItem.mockClear();
    cartMocks.openDrawer.mockClear();

    const catalogProps = {
      products: [products[0]],
      merchantId,
      merchantName: "Wishlist Merchant",
      payoutAddress: "GABC",
    };
    const { unmount } = render(<StorefrontCatalog {...catalogProps} />);

    const saveButton = await screen.findByRole("button", {
      name: "Save Product 1 for later",
    });
    await waitFor(() => expect(saveButton).toBeEnabled());
    await act(async () => {
      fireEvent.click(saveButton);
      await waitForWishlistState(merchantId, "product-1", true);
    });
    expect(saveButton).toHaveAttribute("aria-pressed", "true");
    expect(await getWishlistItems()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          merchantId,
          productId: "product-1",
          title: "Product 1",
        }),
      ])
    );

    unmount();
    render(<StorefrontCatalog {...catalogProps} />);
    const savedHeart = await screen.findByRole("button", {
      name: "Remove Product 1 from saved items",
    });
    expect(savedHeart).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByTestId("wishlist-open-btn"));
    const dialog = screen.getByRole("dialog", { name: "Saved for later" });
    expect(dialog).toBeInTheDocument();
    const closeButton = within(dialog).getByRole("button", {
      name: "Close saved items",
    });
    const removeButton = within(dialog).getByRole("button", {
      name: "Remove Product 1 from saved items",
    });
    expect(document.activeElement).toBe(closeButton);
    fireEvent.keyDown(closeButton, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(removeButton);
    fireEvent.keyDown(removeButton, { key: "Tab" });
    expect(document.activeElement).toBe(closeButton);
    await act(async () => {
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Move Product 1 to cart" })
      );
      await waitForWishlistState(merchantId, "product-1", false);
    });
    expect(
      screen.queryByRole("dialog", { name: "Saved for later" })
    ).not.toBeInTheDocument();
    expect(cartMocks.addItem).toHaveBeenCalledWith(
      expect.objectContaining({
        merchantId,
        productId: "product-1",
        title: "Product 1",
        quantity: 1,
      })
    );
    expect(cartMocks.openDrawer).toHaveBeenCalledOnce();
    expect(
      (await getWishlistItems()).some(
        (item) =>
          item.merchantId === merchantId && item.productId === "product-1"
      )
    ).toBe(false);
  });
});

describe("StorefrontCatalog merchant policy", () => {
  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", IntersectionObserverMock);
    vi.stubGlobal("scrollTo", vi.fn());
    sessionStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("renders merchant-provided shipping, return, and escrow policies", () => {
    render(
      <StorefrontCatalog
        products={products}
        merchantId="merchant"
        merchantName="Merchant"
        payoutAddress="GABC"
        merchantPolicy={{
          returnWindowDays: 14,
          restockingFeePercent: 10,
          freeShippingThresholdStroops: "50000000",
          escrowProtectionNotice: "Custom escrow notice for this store.",
        }}
      />
    );

    expect(screen.getByTestId("policy-accordion")).toBeInTheDocument();
    expect(
      screen.getByText("Custom escrow notice for this store.")
    ).toBeInTheDocument();
    expect(screen.getByText("14-day window")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Returns & Refund Policy/ })
    );
    expect(
      screen.getByText("14 calendar days from product delivery.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("10% restocking fee applied on returned items.")
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Fulfillment & Shipping Terms/ })
    );
    expect(screen.getByTestId("accordion-panel-fulfillment")).toHaveTextContent(
      /Free Shipping: Available on orders meeting or exceeding 5\.00 XLM\./
    );
  });

  it("falls back to the default policy when none is provided", () => {
    render(
      <StorefrontCatalog
        products={products}
        merchantId="merchant"
        merchantName="Merchant"
        payoutAddress="GABC"
      />
    );

    expect(screen.getByText("30-day window")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Purchases are protected by Delego smart contract escrow/
      )
    ).toBeInTheDocument();
  });
});

describe("StorefrontCatalog delivery estimates", () => {
  const deliveryEstimate = {
    handlingDays: 1,
    transitDaysMin: 3,
    transitDaysMax: 5,
    expressTransitDaysMin: 1,
    expressTransitDaysMax: 2,
    expressAvailable: true,
  };

  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", IntersectionObserverMock);
    vi.stubGlobal("scrollTo", vi.fn());
    sessionStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows the delivery window on the product card and express details on expansion", () => {
    render(
      <StorefrontCatalog
        products={[products[0]]}
        merchantId="merchant"
        merchantName="Merchant"
        payoutAddress="GABC"
        deliveryEstimate={deliveryEstimate}
        referenceDate="2026-10-19"
      />
    );

    const badges = screen.getAllByTestId("delivery-estimate-badge");
    expect(badges).toHaveLength(1);
    expect(badges[0].textContent).toContain("Arrives between Oct 23 - Oct 27");

    fireEvent.click(screen.getByRole("button", { name: "View details" }));

    const expandedBadges = screen.getAllByTestId("delivery-estimate-badge");
    expect(expandedBadges).toHaveLength(2);
    expect(expandedBadges[1].textContent).toContain("Express delivery");
    expect(expandedBadges[1].textContent).toContain(
      "Arrives between Oct 21 - Oct 22"
    );
  });

  it("prefers product-specific delivery settings", () => {
    render(
      <StorefrontCatalog
        products={[
          {
            ...products[0],
            deliveryEstimate: {
              handlingDays: 0,
              transitDaysMin: 1,
              transitDaysMax: 1,
            },
          },
        ]}
        merchantId="merchant"
        merchantName="Merchant"
        payoutAddress="GABC"
        deliveryEstimate={deliveryEstimate}
        referenceDate="2026-10-19"
      />
    );

    expect(
      screen.getByTestId("delivery-estimate-badge").textContent
    ).toContain("Arrives by Oct 20");
  });
});
