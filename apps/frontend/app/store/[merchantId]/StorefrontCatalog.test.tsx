import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { vi } from "vitest";
import { StorefrontCatalog } from "./StorefrontCatalog";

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

describe("StorefrontCatalog dark-mode theming (#1321)", () => {
  beforeEach(() => {
    IntersectionObserverMock.instances = [];
    vi.stubGlobal("IntersectionObserver", IntersectionObserverMock);
    vi.stubGlobal("scrollTo", vi.fn());
    sessionStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  function renderCatalog() {
    render(
      <StorefrontCatalog
        products={products.slice(0, 2)}
        merchantId="merchant"
        merchantName="Merchant"
        payoutAddress="GABC"
      />
    );
  }

  it("uses theme classes rather than hardcoded colours for catalog controls", () => {
    renderCatalog();

    const cart = screen.getByTestId("cart-open-btn");
    expect(cart).toHaveClass("storefront-cart-button");
    expect(cart.getAttribute("style") ?? "").not.toMatch(/#[0-9a-f]{3,6}/i);

    const addToCart = screen.getByTestId("add-to-cart-product-1");
    expect(addToCart).toHaveClass("storefront-add-to-cart");
    expect(addToCart.getAttribute("style") ?? "").not.toMatch(
      /#[0-9a-f]{3,6}/i
    );

    const description = screen.getAllByText("Description")[0];
    expect(description).toHaveClass("storefront-product-description");
    expect(description.getAttribute("style") ?? "").not.toMatch(
      /#[0-9a-f]{3,6}/i
    );

    const details = screen.getAllByRole("button", { name: "View details" })[0];
    expect(details).toHaveClass("storefront-details-toggle");
    expect(details.getAttribute("style") ?? "").not.toMatch(/#[0-9a-f]{3,6}/i);
  });

  it("keeps a focus-visible ring on catalog controls", () => {
    renderCatalog();

    expect(screen.getByTestId("cart-open-btn")).toHaveClass(
      "focus-visible-ring"
    );
    expect(screen.getByTestId("add-to-cart-product-1")).toHaveClass(
      "focus-visible-ring"
    );
  });
});

describe("StorefrontCatalog infinite scrolling", () => {
  beforeEach(() => {
    IntersectionObserverMock.instances = [];
    vi.stubGlobal("IntersectionObserver", IntersectionObserverMock);
    vi.stubGlobal("scrollTo", vi.fn());
    sessionStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("renders an initial page, appends the next products, and ends the catalog", async () => {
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

    // Synchronous act flushes the state update that shows the skeleton while
    // leaving the component's yield timer pending, so the assertion below is
    // not racing that timer.
    act(() => IntersectionObserverMock.instances[0].trigger());
    expect(screen.getByLabelText("Loading more products")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText("Product 13")).toBeInTheDocument()
    );
    expect(screen.getByText("Product 1")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("end of this catalog");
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

    expect(screen.getByTestId("delivery-estimate-badge").textContent).toContain(
      "Arrives by Oct 20"
    );
  });
});
