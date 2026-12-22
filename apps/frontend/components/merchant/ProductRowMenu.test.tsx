import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ProductRowMenu } from "./ProductRowMenu";
import type { MerchantProduct } from "../../lib/merchantCatalog";

const product: MerchantProduct = {
  id: "product-1",
  sku: "SKU-1",
  title: "Wireless Headphones",
  priceStroops: "50000000",
  assetCode: "USDC",
  stockQuantity: 8,
  isListed: true,
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function renderMenu() {
  const onDuplicate = vi.fn();
  render(<ProductRowMenu product={product} onDuplicate={onDuplicate} />);
  return { onDuplicate };
}

describe("ProductRowMenu", () => {
  it("uses theme tokens for the trigger and menu backgrounds", async () => {
    const user = userEvent.setup();
    renderMenu();

    const trigger = screen.getByRole("button", {
      name: /actions for wireless headphones/i,
    });
    expect(trigger.style.background).toBe("var(--color-bg-surface)");

    await user.click(trigger);
    expect(screen.getByRole("menu").style.background).toBe(
      "var(--color-bg-surface)"
    );
  });

  it("closes when the pointer goes down outside the menu", async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(
      screen.getByRole("button", { name: /actions for wireless headphones/i })
    );
    expect(screen.getByRole("menu")).toBeInTheDocument();

    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("stays open when the pointer goes down inside the menu", async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(
      screen.getByRole("button", { name: /actions for wireless headphones/i })
    );

    fireEvent.pointerDown(screen.getByRole("menu"));

    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("closes on Escape", async () => {
    const user = userEvent.setup();
    renderMenu();

    const trigger = screen.getByRole("button", {
      name: /actions for wireless headphones/i,
    });
    await user.click(trigger);

    fireEvent.keyDown(trigger, { key: "Escape" });

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("moves focus between menu items with ArrowDown and ArrowUp", async () => {
    const user = userEvent.setup();
    renderMenu();

    const trigger = screen.getByRole("button", {
      name: /actions for wireless headphones/i,
    });
    await user.click(trigger);
    const item = screen.getByRole("menuitem", { name: "Duplicate" });

    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(item).toHaveFocus();

    fireEvent.keyDown(item, { key: "ArrowUp" });
    expect(item).toHaveFocus();

    fireEvent.keyDown(item, { key: "ArrowDown" });
    expect(item).toHaveFocus();
  });

  it("runs the duplicate action and closes the menu", async () => {
    const user = userEvent.setup();
    const { onDuplicate } = renderMenu();

    await user.click(
      screen.getByRole("button", { name: /actions for wireless headphones/i })
    );
    await user.click(screen.getByRole("menuitem", { name: "Duplicate" }));

    expect(onDuplicate).toHaveBeenCalledWith(product);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
