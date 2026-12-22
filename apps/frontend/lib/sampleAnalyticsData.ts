import type { Delegation, Order } from "@delegolabs/types";

const DAY_MS = 24 * 60 * 60 * 1000;
const now = Date.now();

export const SAMPLE_ANALYTICS_DELEGATIONS: Delegation[] = [
  {
    id: "sample-grocery-agent",
    userId: "sample-user",
    agentId: "grocery-agent",
    label: "Weekly groceries",
    status: "active",
    permissionLevel: "AUTO_APPROVE",
    policy: {
      maxPerTransaction: 25_000_000n,
      maxTotal: 100_000_000n,
      allowedMerchants: ["sample-grocer"],
      allowedCategories: ["Groceries"],
    },
    createdAt: new Date(now - 30 * DAY_MS),
    updatedAt: new Date(now - DAY_MS),
  },
  {
    id: "sample-travel-agent",
    userId: "sample-user",
    agentId: "travel-agent",
    label: "Travel bookings",
    status: "paused",
    permissionLevel: "SIGNER",
    policy: {
      maxPerTransaction: 75_000_000n,
      maxTotal: 250_000_000n,
      allowedMerchants: ["sample-travel"],
      allowedCategories: ["Travel"],
    },
    createdAt: new Date(now - 45 * DAY_MS),
    updatedAt: new Date(now - 7 * DAY_MS),
  },
];

export const SAMPLE_ANALYTICS_ORDERS: Order[] = [
  {
    id: "sample-order-groceries",
    delegationId: "sample-grocery-agent",
    merchantId: "sample-grocer",
    merchantName: "Sample Market",
    status: "settled",
    totalStroops: 18_500_000n,
    category: "Groceries",
    lineItems: [{ productId: "sample-produce-box", quantity: 1 }],
    createdAt: new Date(now - DAY_MS),
    updatedAt: new Date(now - DAY_MS),
  },
  {
    id: "sample-order-coffee",
    delegationId: "sample-grocery-agent",
    merchantId: "sample-grocer",
    merchantName: "Sample Market",
    status: "settled",
    totalStroops: 6_000_000n,
    category: "Groceries",
    lineItems: [{ productId: "sample-coffee", quantity: 2 }],
    createdAt: new Date(now - 3 * DAY_MS),
    updatedAt: new Date(now - 3 * DAY_MS),
  },
  {
    id: "sample-order-travel",
    delegationId: "sample-travel-agent",
    merchantId: "sample-travel",
    merchantName: "Sample Travel",
    status: "settled",
    totalStroops: 42_000_000n,
    category: "Travel",
    lineItems: [{ productId: "sample-train-ticket", quantity: 1 }],
    createdAt: new Date(now - 6 * DAY_MS),
    updatedAt: new Date(now - 6 * DAY_MS),
  },
];
