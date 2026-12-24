import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { vi } from "vitest";
import { StorefrontCatalog } from "./StorefrontCatalog";
import { CartProvider, useCart } from "../../../hooks/useCart";
import { cartItemKey } from "../../../lib/cart";
import type { MerchantProduct } from "../../../lib/storefront";

const navigationMocks = vi.hoisted(() => ({
  searchParams: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/store/merchant",
  useSearchParams: () => navigationMocks.searchParams,
}));
vi.mock("../../../components/storefront/StockDepletionPanel", () => ({
  StockDepletionPanel: () => null,
}));
vi.mock("../../../components/storefront/ProductQuestions", () => ({
  ProductQuestions: ({ productId }: { productId: string }) => (
    <p>Questions for {productId}</p>
  ),
}));
vi.mock("../../../lib/stockDepletion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/stockDepletion")>()),
  fetchStockDepletion: vi.fn().mockResolvedValue(null),
}));

const product: MerchantProduct = {
  id: "shirt",
  name: "Cotton shirt",
  description: "Full cotton shirt description.",
  priceStroops: "10000000",
  active: true,
  images: [
    "https://images.unsplash.com/one",
    "https://images.unsplash.com/two",
  ],
  variants: [
    {
      sku: "RED-S",
      attributes: { Color: "Red", Size: "S" },
      priceStroops: "20000000",
      stockCount: 2,
    },
    {
      sku: "BLUE-L",
      attributes: { Color: "Blue", Size: "L" },
      priceStroops: "30000000",
      stockCount: 3,
    },
    {
      sku: "RED-L",
      attributes: { Color: "Red", Size: "L" },
      priceStroops: "30000000",
      stockCount: 0,
    },
  ],
};

function CartProbe() {
  const { summary, removeItem, setQuantity } = useCart();
  return (
    <>
      <output data-testid="cart">{JSON.stringify(summary.items)}</output>
      {summary.items.map((item) => (
        <div key={cartItemKey(item)}>
          <button onClick={() => removeItem(cartItemKey(item))}>
            Remove {item.variantSku}
          </button>
          <button onClick={() => setQuantity(cartItemKey(item), 99)}>
            Increase {item.variantSku}
          </button>
        </div>
      ))}
    </>
  );
}

function setup(products = [product]) {
  return render(
    <CartProvider>
      <StorefrontCatalog
        products={products}
        merchantId="merchant"
        merchantName="Merchant"
        payoutAddress="GDEST"
        referenceDate="2026-12-21T12:00:00Z"
      />
      <CartProbe />
    </CartProvider>
  );
}
async function open() {
  const trigger = screen.getByRole("button", {
    name: "Quick view Cotton shirt",
  });
  trigger.focus();
  fireEvent.click(trigger);
  await waitFor(() =>
    expect(screen.getByLabelText("Close quick view")).toHaveFocus()
  );
  return within(screen.getByRole("dialog", { name: "Cotton shirt" }));
}
function items() {
  return JSON.parse(screen.getByTestId("cart").textContent!);
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

it("opens complete details, gallery, delivery and questions; traps and restores focus", async () => {
  setup();
  const dialog = await open();
  expect(dialog.getByText(product.description)).toBeInTheDocument();
  expect(dialog.getByText("Questions for shirt")).toBeInTheDocument();
  expect(
    dialog.getByRole("region", { name: "Delivery estimate" })
  ).toBeInTheDocument();
  fireEvent.click(dialog.getByRole("button", { name: "Show image 2" }));
  expect(dialog.getByAltText("Cotton shirt image 2")).toBeInTheDocument();
  const close = dialog.getByRole("button", { name: "Close quick view" });
  close.focus();
  fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
  expect(dialog.getByLabelText("Variant")).toHaveFocus();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Quick view Cotton shirt" })
  ).toHaveFocus();
  expect(document.body.style.overflow).toBe("");
});

it("requires selection and preserves distinct SKU prices, quantities and removal", async () => {
  setup();
  let dialog = await open();
  expect(dialog.getByRole("button", { name: "Add to cart" })).toBeDisabled();
  expect(
    dialog.getByRole("option", { name: /Red.*L.*Out of stock/ })
  ).toBeDisabled();
  fireEvent.change(dialog.getByLabelText("Variant"), {
    target: { value: "RED-S" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Add to cart" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(items()[0]).toMatchObject({
    productId: "shirt",
    variantSku: "RED-S",
    priceStroops: "20000000",
    maxStock: 2,
  });
  dialog = await open();
  expect(dialog.getByLabelText("Variant")).toHaveValue("");
  fireEvent.change(dialog.getByLabelText("Variant"), {
    target: { value: "BLUE-L" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Add to cart" }));
  expect(items()).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Increase RED-S" }));
  expect(items().map((i: { quantity: number }) => i.quantity)).toEqual([2, 1]);
  fireEvent.click(screen.getByRole("button", { name: "Remove RED-S" }));
  expect(items()).toHaveLength(1);
  expect(items()[0].variantSku).toBe("BLUE-L");
});

it("routes card options through the picker without adding a default item", () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Choose options" }));
  expect(
    screen.getByRole("dialog", { name: "Cotton shirt" })
  ).toBeInTheDocument();
  expect(items()).toHaveLength(0);
});

it("blocks depleted products", async () => {
  setup([
    {
      ...product,
      stock: {
        productId: "shirt",
        remainingStock: 0,
        reservedStock: 0,
        allowBackorder: false,
        restockWaitlistCount: 0,
      },
    },
  ]);
  const dialog = await open();
  fireEvent.change(dialog.getByLabelText("Variant"), {
    target: { value: "RED-S" },
  });
  expect(dialog.getByRole("button", { name: "Add to cart" })).toBeDisabled();
  expect(items()).toHaveLength(0);
});

it("closes on the backdrop, and shows a fallback for a failed gallery image", async () => {
  setup();
  const dialog = await open();
  fireEvent.error(dialog.getByAltText("Cotton shirt image 1"));
  expect(
    dialog.getByText("This image could not be loaded.")
  ).toBeInTheDocument();
  fireEvent.click(dialog.getByRole("button", { name: "Show image 2" }));
  expect(dialog.getByAltText("Cotton shirt image 2")).toBeInTheDocument();
  fireEvent.mouseDown(screen.getByRole("dialog").parentElement!);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("adds a product without variants and handles empty galleries", async () => {
  setup([{ ...product, images: [], variants: [] }]);
  const dialog = await open();
  expect(
    dialog.getByText("No product images are available.")
  ).toBeInTheDocument();
  expect(dialog.queryByLabelText("Variant")).not.toBeInTheDocument();
  await act(async () =>
    fireEvent.click(dialog.getByRole("button", { name: "Add to cart" }))
  );
  expect(items()[0]).toMatchObject({
    productId: "shirt",
    priceStroops: "10000000",
  });
  expect(items()[0].variantSku).toBeUndefined();
});
