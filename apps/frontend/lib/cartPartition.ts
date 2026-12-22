/**
 * Multi-merchant cart partitioning utilities (#918).
 *
 * When a buyer's cart contains items from more than one merchant, funds
 * cannot be sent into a single monolithic escrow. This module groups the
 * cart into per-merchant partitions and computes independent subtotals so
 * the checkout flow can initiate a separate escrow for each merchant.
 */

import type { CartItem } from "./cart";
import type { AppliedPromoCode, PromoCodeDiscount } from "./promoCode";
import {
  computeEscrowFeeBreakdown,
  type TreasuryFeeConfig,
} from "./escrowFees";

export type EscrowStatus =
  | "pending"
  | "authorizing"
  | "confirmed"
  | "failed";

export interface MerchantCartPartition {
  merchantId: string;
  merchantName: string;
  /** Stellar address that will receive the escrowed funds on release */
  payoutAddress: string;
  items: CartItem[];
  /** Merchant subtotal after its validated coupon, in integer Stroops. */
  subtotalStroops: string;
  /** Validated merchant coupon carried to the escrow-signing integration. */
  promoCodeDiscount?: PromoCodeDiscount;
  escrowStatus: EscrowStatus;
}

/**
 * Groups cart items by merchantId into independent partitions.
 * Partition order is stable (first-seen merchantId comes first).
 */
export function partitionCartByMerchant(
  items: CartItem[],
  promoCode?: AppliedPromoCode
): MerchantCartPartition[] {
  const order: string[] = [];
  const map = new Map<string, CartItem[]>();

  for (const item of items) {
    if (!map.has(item.merchantId)) {
      order.push(item.merchantId);
      map.set(item.merchantId, []);
    }
    map.get(item.merchantId)!.push(item);
  }

  return order.map((merchantId) => {
    const partitionItems = map.get(merchantId)!;
    const first = partitionItems[0];
    let subtotal = 0n;
    for (const item of partitionItems) {
      try {
        subtotal += BigInt(item.priceStroops) * BigInt(item.quantity);
      } catch {
        // Malformed priceStroops — skip
      }
    }
    const discount =
      promoCode?.merchantId === merchantId ? promoCode.discount : undefined;
    if (discount) {
      const deduction = BigInt(discount.appliedDiscountStroops);
      if (deduction < 0n || deduction > subtotal) {
        throw new Error("The coupon no longer matches this merchant's order.");
      }
      subtotal -= deduction;
    }
    return {
      merchantId,
      merchantName: first.merchantName,
      payoutAddress: first.payoutAddress,
      items: partitionItems,
      subtotalStroops: subtotal.toString(),
      ...(discount ? { promoCodeDiscount: discount } : {}),
      escrowStatus: "pending",
    };
  });
}

/** Returns the index of the next partition still needing authorization. */
export function nextPendingIndex(
  partitions: MerchantCartPartition[]
): number {
  return partitions.findIndex((p) => p.escrowStatus === "pending");
}

/** True when every partition has been confirmed. */
export function allConfirmed(partitions: MerchantCartPartition[]): boolean {
  return (
    partitions.length > 0 &&
    partitions.every((p) => p.escrowStatus === "confirmed")
  );
}

/** Per-merchant escrow fee line shown during checkout. */
export interface MerchantFeeBreakdown {
  merchantId: string;
  merchantName: string;
  subtotalStroops: string;
  /** Escrow fee in stroops, or null when the fee config is unavailable. */
  feeStroops: string | null;
  /** Merchant net proceeds in stroops, or null when the fee is unknown. */
  netStroops: string | null;
  /** Static fee rate in basis points, when configured. */
  bps?: number;
  /** True when the fee is an on-chain estimate. */
  hasEstimate: boolean;
}

export interface BatchFeeBreakdown {
  merchants: MerchantFeeBreakdown[];
  /** Sum of all merchant subtotals, in stroops. */
  totalSubtotalStroops: string;
  /** Sum of all merchant fees, or null when any fee is unknown. */
  totalFeeStroops: string | null;
  /** True when any merchant fee is unknown or estimated. */
  hasUnknownFee: boolean;
  hasEstimate: boolean;
}

/**
 * Computes the escrow fee breakdown for every merchant partition using the
 * shared escrow fee helper. Missing fee config yields null fees rather than
 * zeros, so the UI can show "—" instead of false precision.
 */
export function computeMerchantFees(
  partitions: MerchantCartPartition[],
  treasuries: TreasuryFeeConfig[] | null | undefined
): BatchFeeBreakdown {
  let totalSubtotal = 0n;
  let totalFee: bigint | null = 0n;
  let hasUnknownFee = false;
  let hasEstimate = false;
  const merchants: MerchantFeeBreakdown[] = [];

  for (const partition of partitions) {
    let subtotal = 0n;
    try {
      subtotal = BigInt(partition.subtotalStroops);
    } catch {
      subtotal = 0n;
    }
    totalSubtotal += subtotal;

    const breakdown = computeEscrowFeeBreakdown(subtotal, treasuries);
    if (breakdown.totalFeeStroops === null) {
      totalFee = null;
      hasUnknownFee = true;
    } else if (totalFee !== null) {
      totalFee += breakdown.totalFeeStroops;
    }
    if (breakdown.hasEstimate) hasEstimate = true;

    const singleLine = breakdown.lines.length === 1 ? breakdown.lines[0] : undefined;
    merchants.push({
      merchantId: partition.merchantId,
      merchantName: partition.merchantName,
      subtotalStroops: subtotal.toString(),
      feeStroops:
        breakdown.totalFeeStroops === null ? null : breakdown.totalFeeStroops.toString(),
      netStroops:
        breakdown.netStroops === null ? null : breakdown.netStroops.toString(),
      ...(singleLine?.bps !== undefined ? { bps: singleLine.bps } : {}),
      hasEstimate: breakdown.hasEstimate,
    });
  }

  return {
    merchants,
    totalSubtotalStroops: totalSubtotal.toString(),
    totalFeeStroops: totalFee === null ? null : totalFee.toString(),
    hasUnknownFee,
    hasEstimate,
  };
}
