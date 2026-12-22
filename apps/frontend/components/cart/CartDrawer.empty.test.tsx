import { useEffect } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CartProvider, useCart } from "../../hooks/useCart";
import { SAVED_FOR_LATER_STORAGE_KEY, type CartItem } from "../../lib/cart";
import { CartDrawer } from "./CartDrawer";

const savedTea: CartItem = {
  productId: "tea",
  merchantId: "tea-shop",
  merchantName: "Tea Shop",
  payoutAddress: "GTEA",
  title: "Tea",
  priceStroops: "100000000",
  quantity: 1,
  maxStock: 5,
};

function OpenCart() {
  const { openDrawer } = useCart();
  useEffect(() => {
    openDrawer();
  }, [openDrawer]);
  return <CartDrawer />;
}

function renderDrawer() {
  return render(
    <CartProvider>
      <OpenCart />
    </CartProvider>
  );
}

describe("CartDrawer empty state", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(cleanup);

  it("shows the empty-cart message and a Browse Verified Merchants link", () => {
    renderDrawer();

    expect(screen.getByTestId("cart-empty-state")).toBeInTheDocument();
    expect(screen.getByText("Your cart is empty.")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Browse Verified Merchants" })
    ).toHaveAttribute("href", "/store");
  });

  it("lists persisted saved-for-later items and restores one to the cart", async () => {
    localStorage.setItem(
      SAVED_FOR_LATER_STORAGE_KEY,
      JSON.stringify([savedTea])
    );
    const user = userEvent.setup();
    renderDrawer();

    expect(screen.getByTestId("saved-item-tea")).toHaveTextContent("Tea");
    await user.click(
      screen.getByRole("button", { name: "Restore Tea to cart" })
    );

    expect(screen.getByTestId("cart-item-tea")).toBeInTheDocument();
    expect(screen.queryByTestId("saved-item-tea")).not.toBeInTheDocument();
    expect(
      JSON.parse(localStorage.getItem(SAVED_FOR_LATER_STORAGE_KEY) ?? "[]")
    ).toEqual([]);
  });

  it("saves a cart item for later and removes it from the cart", async () => {
    localStorage.setItem("delego_cart_items", JSON.stringify([savedTea]));
    const user = userEvent.setup();
    renderDrawer();

    await act(async () => {});
    await user.click(
      await screen.findByRole("button", { name: "Save Tea for later" })
    );

    expect(screen.getByTestId("saved-item-tea")).toBeInTheDocument();
    expect(
      JSON.parse(localStorage.getItem(SAVED_FOR_LATER_STORAGE_KEY) ?? "[]")
    ).toHaveLength(1);
  });
});
