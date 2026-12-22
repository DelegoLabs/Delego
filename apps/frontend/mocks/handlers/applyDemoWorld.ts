import type { Delegation, Escrow, Order } from "@delegolabs/types";
import { generateDemoWorld } from "../generateDemoWorld.mjs";
import { seedDelegations } from "./delegations";
import { seedOrders } from "./orders";
import { seedEscrows } from "./escrows";
import { seedDisputes } from "./disputes";
import { seedMerchants } from "./merchants";
import { seedSubscriptions } from "./subscriptions";
import type { DirectoryMerchant } from "../../lib/merchantDirectory";
import type { SubscriptionPlan } from "../../lib/subscriptions";

/**
 * Load the deterministic demo world into the in-memory MSW stores (#631).
 * Used by `pnpm seed:demo --mock` (via NEXT_PUBLIC_SEED_DEMO) and by tests
 * to prove the snapshot is consumable by the existing handler suite.
 */
export function applyDemoWorld(world = generateDemoWorld()) {
  seedDelegations(world.delegations as Delegation[]);
  seedOrders(world.orders as unknown as Order[]);
  seedEscrows(world.escrows as unknown as Escrow[]);
  seedDisputes(world.disputes as any[]);
  if (Array.isArray((world as any).merchants)) {
    seedMerchants((world as any).merchants as DirectoryMerchant[]);
  }
  if (Array.isArray((world as any).subscriptions)) {
    seedSubscriptions((world as any).subscriptions as SubscriptionPlan[]);
  }
  return world;
}
