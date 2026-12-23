import { afterEach, describe, expect, it } from "vitest";
import {
  getWishlistItems,
  removeWishlistItem,
  saveWishlistItem,
  WISHLIST_DB_NAME,
  type WishlistItem,
} from "./wishlist";

const item = (
  merchantId: string,
  productId: string,
  overrides: Partial<WishlistItem> = {}
): WishlistItem => ({
  merchantId,
  merchantName: `Merchant ${merchantId}`,
  payoutAddress: "GDEST",
  productId,
  title: `Product ${productId}`,
  priceStroops: "10000000",
  savedAt: 1,
  ...overrides,
});

afterEach(async () => {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(WISHLIST_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error("Wishlist database is blocked."));
  });
});

describe("IndexedDB wishlist", () => {
  it("persists saved product details across reads", async () => {
    const saved = item("merchant-1", "product-1", {
      assetCode: "USDC",
      imageUrl: "https://images.example.com/product.jpg",
    });

    await saveWishlistItem(saved);

    expect(await getWishlistItems()).toEqual([saved]);
  });

  it("keeps product ids scoped to their merchant and removes only the requested item", async () => {
    const firstMerchantItem = item("merchant-1", "product-1");
    const secondMerchantItem = item("merchant-2", "product-1");
    await saveWishlistItem(firstMerchantItem);
    await saveWishlistItem(secondMerchantItem);

    await removeWishlistItem("merchant-1", "product-1");

    expect(await getWishlistItems()).toEqual([secondMerchantItem]);
  });
});
