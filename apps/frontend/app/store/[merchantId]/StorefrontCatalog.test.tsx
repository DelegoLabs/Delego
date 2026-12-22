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

    await act(async () => IntersectionObserverMock.instances[0].trigger());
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

  it("renders the merchant's policy summary from the merchantPolicy prop", () => {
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
