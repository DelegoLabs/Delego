import type { Delegation } from "@delegolabs/types";

export type SpendUsageTone = "calm" | "amber" | "critical";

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
