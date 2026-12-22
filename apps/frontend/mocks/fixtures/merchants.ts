/**
 * Deterministic merchant directory and storefront fixtures for MSW handlers.
 */

import type { ApiResponse } from "@delegolabs/types";
import type { DirectoryMerchant } from "../../lib/merchantDirectory";
import type { StorefrontData } from "../../lib/storefront";
import { createSeededRandom, seededId, seededStellarAddress } from "./faker-lite";

export { okResponse, errorResponse } from "./escrows";

const TIERS: DirectoryMerchant["verificationTier"][] = [
  "verified",
  "gold",
  "pro",
  undefined,
];

const CATEGORIES = [
  "Electronics",
  "Food",
  "Clothing",
  "Books",
  "Home",
  "Sports",
];

export function buildDirectoryMerchant(
  seed: number,
  overrides: Partial<DirectoryMerchant> = {}
): DirectoryMerchant {
  const rand = createSeededRandom(seed);
  const tier = TIERS[Math.floor(rand() * TIERS.length)];
  const hasScore = rand() > 0.2;
  const hasOrders = hasScore && rand() > 0.1;
  return {
    id: seededId("merchant", rand),
    name: `Demo Merchant ${seed}`,
    description: `A sample merchant for testing (seed ${seed}).`,
    category: CATEGORIES[Math.floor(rand() * CATEGORIES.length)],
    ...(tier ? { verificationTier: tier } : {}),
    ...(hasScore
      ? { reputationScore: Math.round(rand() * 100) }
      : {}),
    ...(hasOrders
      ? { totalOrdersCompleted: Math.floor(rand() * 500) + 1 }
      : {}),
    ...overrides,
  };
}

export function buildDirectoryMerchantList(
  count = 6
): DirectoryMerchant[] {
  return Array.from({ length: count }, (_, i) =>
    buildDirectoryMerchant(i + 1)
  );
}

export function buildStorefront(
  merchantId: string,
  seed = 1,
  overrides: Partial<StorefrontData> = {}
): StorefrontData {
  const rand = createSeededRandom(seed);
  const stellarAddress = seededStellarAddress(rand);
  return {
    merchantId,
    storeName: `Demo Store ${seed}`,
    description: `Storefront description for merchant ${merchantId}.`,
    stellarAddress,
    reputationScore: Math.round(rand() * 100),
    policy: {
      returnWindowDays: 30,
      restockingFeePercent: 0,
      freeShippingThresholdStroops: "1000000000",
      escrowProtectionNotice:
        "Purchases are protected by Delego smart contract escrow.",
    },
    deliveryEstimate: {
      handlingDays: 1,
      transitDaysMin: 3,
      transitDaysMax: 7,
    },
    products: [
      {
        id: seededId("product", rand),
        name: "Sample Product A",
        description: "A demo product for testing the storefront catalog.",
        priceStroops: "50000000",
        active: true,
        stock: {
          productId: "product-a",
          remainingStock: 42,
          reservedStock: 2,
          allowBackorder: false,
          restockWaitlistCount: 0,
        },
      },
      {
        id: seededId("product", rand),
        name: "Sample Product B",
        description: "Another demo product with low stock.",
        priceStroops: "75000000",
        active: true,
        stock: {
          productId: "product-b",
          remainingStock: 3,
          reservedStock: 0,
          allowBackorder: false,
          restockWaitlistCount: 5,
        },
      },
    ],
    announcement: null,
    ...overrides,
  };
}
