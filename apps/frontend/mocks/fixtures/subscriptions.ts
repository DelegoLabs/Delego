/**
 * Deterministic subscription fixtures for MSW handlers.
 */

import type { ApiResponse } from "@delegolabs/types";
import type { SubscriptionPlan } from "../../lib/subscriptions";
import { createSeededRandom, seededId } from "./faker-lite";

export { okResponse, errorResponse } from "./escrows";

const MERCHANT_NAMES = [
  "Morning Roasters",
  "FreshBox Groceries",
  "TechGadgets Weekly",
  "Bookworm Club",
];

const ITEM_TITLES = [
  "Premium Blend Coffee Beans",
  "Seasonal Veg Box",
  "Gadget of the Month",
  "Curated Book Box",
];

const STATUSES: SubscriptionPlan["status"][] = [
  "active",
  "active",
  "paused",
  "active",
];

export function buildSubscription(
  seed: number,
  overrides: Partial<SubscriptionPlan> = {}
): SubscriptionPlan {
  const rand = createSeededRandom(seed);
  const idx = Math.floor(rand() * MERCHANT_NAMES.length);
  const nextDate = new Date("2026-02-01T00:00:00.000Z");
  nextDate.setDate(nextDate.getDate() + Math.floor(rand() * 30));
  return {
    subscriptionId: seededId("sub", rand),
    merchantName: MERCHANT_NAMES[idx],
    itemTitle: ITEM_TITLES[idx],
    intervalDays: [7, 14, 30][Math.floor(rand() * 3)],
    amountStroops: String(
      (BigInt(Math.floor(rand() * 100) + 5) * 10_000_000n).toString()
    ),
    nextExecutionDate: nextDate.toISOString(),
    status: STATUSES[Math.floor(rand() * STATUSES.length)],
    ...overrides,
  };
}

export function buildSubscriptionList(count = 3): SubscriptionPlan[] {
  return Array.from({ length: count }, (_, i) => buildSubscription(i + 1));
}
