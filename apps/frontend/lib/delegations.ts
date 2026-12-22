import type { Delegation, Order } from "@delegolabs/types";

export type SpendUsageTone = "calm" | "amber" | "critical";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Orders in these states count toward a delegation's spent budget. */
const SPEND_ORDER_STATUSES: ReadonlySet<Order["status"]> = new Set<Order["status"]>([
  "approved",
  "escrowed",
  "fulfilled",
  "settled",
  "completed",
]);

/** Read a loosely-typed stroop amount without throwing during render. */
function toStroops(value: unknown): bigint {
  if (typeof value === "bigint") return value < 0n ? 0n : value;
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0
      ? BigInt(Math.trunc(value))
      : 0n;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return /^\d+$/.test(trimmed) ? BigInt(trimmed) : 0n;
  }
  return 0n;
}

export interface DelegationSpendSummary {
  /** Total spent across orders that count toward the delegation budget. */
  spent: bigint;
  /** Remaining total allowance (never negative). */
  remainingTotal: bigint;
  /** Daily allowance cap, if one was provided. */
  dailyCap: bigint;
  /** Spend in the trailing 24-hour window. */
  dailySpent: bigint;
  /** Remaining daily allowance (never negative). */
  remainingDaily: bigint;
  /** Number of spend transactions under this delegation. */
  transactionCount: number;
  /** Average spend per day since the delegation was created, if known. */
  burnRatePerDay: number | null;
  /** Projected date when total allowance runs out, if estimable. */
  projectedExhaustionDate: Date | null;
}

/**
 * Compute remaining daily/total allowance, transaction count, and spend velocity
 * for a delegation from its orders. Pure so it can be unit tested and reused.
 */
export function computeDelegationSpendSummary(
  delegation: Delegation,
  orders: Order[],
  options: {
    now?: Date;
    dailyLimitStroops?: bigint | number | string | null;
  } = {}
): DelegationSpendSummary {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const cap = toStroops(delegation.policy?.maxTotal);
  const dailyCap = toStroops(options.dailyLimitStroops);

  let spent = 0n;
  let dailySpent = 0n;
  let transactionCount = 0;

  for (const order of orders) {
    if (order.delegationId !== delegation.id) continue;
    if (!SPEND_ORDER_STATUSES.has(order.status)) continue;

    const createdAt = new Date(order.createdAt).getTime();
    if (!Number.isNaN(createdAt) && createdAt > nowMs) continue;

    const amount = toStroops(order.totalStroops ?? order.amount);
    if (amount <= 0n) continue;

    spent += amount;
    transactionCount += 1;
    if (
      !Number.isNaN(createdAt) &&
      nowMs - createdAt <= DAY_MS
    ) {
      dailySpent += amount;
    }
  }

  const remainingTotal = cap > spent ? cap - spent : 0n;
  const remainingDaily = dailyCap > dailySpent ? dailyCap - dailySpent : 0n;

  let burnRatePerDay: number | null = null;
  let projectedExhaustionDate: Date | null = null;

  if (spent > 0n) {
    const createdMs = new Date(delegation.createdAt).getTime();
    const elapsedMs = Number.isNaN(createdMs) ? 0 : nowMs - createdMs;
    if (elapsedMs > 0) {
      const elapsedDays = elapsedMs / DAY_MS;
      const burn = Number(spent) / elapsedDays;
      if (Number.isFinite(burn) && burn > 0) {
        burnRatePerDay = burn;
        if (remainingTotal === 0n) {
          projectedExhaustionDate = new Date(nowMs);
        } else {
          const daysLeft = Number(remainingTotal) / burn;
          if (Number.isFinite(daysLeft)) {
            projectedExhaustionDate = new Date(nowMs + daysLeft * DAY_MS);
          }
        }
      }
    }
  }

  // A fully consumed cap is exhausted now even when no velocity is known yet.
  if (cap > 0n && spent >= cap && !projectedExhaustionDate) {
    projectedExhaustionDate = new Date(nowMs);
  }

  return {
    spent,
    remainingTotal,
    dailyCap,
    dailySpent,
    remainingDaily,
    transactionCount,
    burnRatePerDay,
    projectedExhaustionDate,
  };
}

export interface SpendHeadroom {
  pct: number;
  spent: bigint;
  cap: bigint;
  headroom: bigint;
  tone: SpendUsageTone;
  isNearLimit: boolean;
}

/** Compute spend usage percentage, remaining headroom, and status tone. */
export function calculateSpendHeadroom(
  spent: bigint | number,
  cap: bigint | number
): SpendHeadroom {
  const spentBig =
    typeof spent === "number" ? BigInt(Math.max(0, Math.floor(spent))) : spent;
  const capBig =
    typeof cap === "number" ? BigInt(Math.max(1, Math.floor(cap))) : cap;

  const validCap = capBig <= 0n ? 1n : capBig;
  const validSpent = spentBig < 0n ? 0n : spentBig;

  const headroom = validCap > validSpent ? validCap - validSpent : 0n;
  const pct = Math.min(
    100,
    Math.max(0, Number((validSpent * 100n) / validCap))
  );

  let tone: SpendUsageTone = "calm";
  if (pct >= 90) {
    tone = "critical";
  } else if (pct >= 70) {
    tone = "amber";
  }

  return {
    pct,
    spent: validSpent,
    cap: validCap,
    headroom,
    tone,
    isNearLimit: pct >= 90,
  };
}

export interface PostPurchaseImpact {
  /** Remaining delegation budget after the purchase, clamped at 0. */
  remainingAfter: bigint;
  /** Percentage of the delegation limit consumed by the purchase (0-100). */
  consumedPct: number;
  /** True when the purchase would consume more than 80% of the limit. */
  isWarning: boolean;
  /** Headroom snapshot for the delegation before the purchase. */
  headroom: SpendHeadroom;
}

/**
 * Compute the budget impact of a proposed purchase against a delegation limit.
 * Amounts are expected in stroops (bigint or number).
 */
export function calculatePostPurchaseImpact(
  cap: bigint | number,
  spent: bigint | number,
  purchaseAmount: bigint | number
): PostPurchaseImpact {
  const headroom = calculateSpendHeadroom(spent, cap);

  const purchaseBig =
    typeof purchaseAmount === "number"
      ? BigInt(Math.max(0, Math.floor(purchaseAmount)))
      : purchaseAmount < 0n
        ? 0n
        : purchaseAmount;

  const remainingAfter =
    headroom.headroom > purchaseBig ? headroom.headroom - purchaseBig : 0n;

  const consumedPct = Math.min(
    100,
    Math.max(0, Number((purchaseBig * 100n) / headroom.cap))
  );

  return {
    remainingAfter,
    consumedPct,
    isWarning: consumedPct > 80,
    headroom,
  };
}

/** Percentage of the delegation limit at which budget use is a warning. */
export const DELEGATION_BUDGET_WARNING_THRESHOLD = 80;

export interface RemainingDelegationBudget {
  remainingStroops: string;
  usagePercent: number;
  isWarning: boolean;
}

/**
 * Computes the remaining delegation budget after a purchase. Returns null when
 * the limit is missing, zero, or not a valid stroop amount.
 */
export function computeRemainingDelegationBudget(
  limitStroops: string | number | bigint | undefined,
  purchaseStroops: string | number | bigint
): RemainingDelegationBudget | null {
  if (limitStroops === undefined || limitStroops === null) return null;
  let limit: bigint;
  let purchase: bigint;
  try {
    limit = BigInt(limitStroops);
    purchase = BigInt(purchaseStroops);
  } catch {
    return null;
  }
  if (limit <= 0n) return null;
  const purchaseSafe = purchase < 0n ? 0n : purchase;
  const remaining = limit > purchaseSafe ? limit - purchaseSafe : 0n;
  const usagePercent = Number((purchaseSafe * 100n) / limit);
  return {
    remainingStroops: remaining.toString(),
    usagePercent,
    isWarning: usagePercent > DELEGATION_BUDGET_WARNING_THRESHOLD,
  };
}

/** Format human-readable period rollover countdown string. */
export function formatPeriodRollover(
  expiresAt: Date | string | null | undefined,
  now: Date = new Date()
): string {
  if (!expiresAt) {
    return "Period resets monthly";
  }

  const rolloverDate =
    typeof expiresAt === "string" ? new Date(expiresAt) : expiresAt;
  if (isNaN(rolloverDate.getTime())) {
    return "Period resets monthly";
  }

  const diffMs = rolloverDate.getTime() - now.getTime();
  if (diffMs <= 0) {
    return "Period ended";
  }

  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  if (diffMinutes < 60) {
    return `Resets in ${diffMinutes}m`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `Resets in ${diffHours}h`;
  }

  const diffDays = Math.floor(diffHours / 24);
  return `Resets in ${diffDays}d`;
}

/** Check if delegation expiry date is past. */
export function isDelegationExpired(
  delegation: Delegation,
  now: Date = new Date()
): boolean {
  if (delegation.status === "expired") return true;
  if (!delegation.policy?.expiresAt) return false;

  const exp = new Date(delegation.policy.expiresAt);
  return !isNaN(exp.getTime()) && exp.getTime() <= now.getTime();
}
