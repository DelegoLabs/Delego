/**
 * Merchant orders CSV export (#1346).
 *
 * Exports the orders currently visible in the merchant queue — including the
 * active status filter — with the columns fulfilment teams reconcile against.
 */

import { downloadCsv, toCsv } from "./csv";
import { SHIPPING_CARRIERS } from "./shipments";
import type { MerchantEscrowOrder } from "./merchantEscrowOrders";

export const MERCHANT_ORDERS_CSV_HEADERS = [
  "Order ID",
  "Status",
  "Total",
  "Buyer Address",
  "Carrier",
  "Tracking Number",
] as const;

const STROOPS_PER_UNIT = 10_000_000n;

/** Formats a stroop amount as a deterministic decimal (no locale grouping). */
export function formatOrderTotal(order: MerchantEscrowOrder): string {
  const stroops = BigInt(order.amountStroops);
  const whole = stroops / STROOPS_PER_UNIT;
  const fraction = (stroops % STROOPS_PER_UNIT)
    .toString()
    .padStart(7, "0")
    .replace(/0+$/, "");
  const amount = fraction ? `${whole}.${fraction}` : whole.toString();
  return `${amount} ${order.currency}`.trim();
}

/** Maps a stored carrier code to its human-readable label. */
export function carrierLabel(carrier?: string): string {
  if (!carrier) return "";
  const match = SHIPPING_CARRIERS.find((option) => option.value === carrier);
  return match?.label ?? carrier;
}

/** Builds one CSV row for an order. Escaping is handled by `toCsv`. */
export function orderToCsvRow(order: MerchantEscrowOrder): string[] {
  return [
    order.orderId,
    order.status,
    formatOrderTotal(order),
    order.buyerAddress,
    carrierLabel(order.carrier),
    order.trackingNumber ?? "",
  ];
}

/** Builds the full CSV document for the supplied orders. */
export function buildMerchantOrdersCsv(orders: MerchantEscrowOrder[]): string {
  return toCsv([...MERCHANT_ORDERS_CSV_HEADERS], orders.map(orderToCsvRow));
}

/** Stable filename for the export, one file per day. */
export function merchantOrdersCsvFilename(now: Date = new Date()): string {
  return `delego-orders-${now.toISOString().slice(0, 10)}.csv`;
}

/**
 * Downloads the supplied orders as CSV. Returns false when there is nothing
 * to export, so callers can show an empty-state message instead of a file
 * containing only headers.
 */
export function exportMerchantOrdersCsv(
  orders: MerchantEscrowOrder[],
  now: Date = new Date()
): boolean {
  if (orders.length === 0) return false;
  downloadCsv(merchantOrdersCsvFilename(now), buildMerchantOrdersCsv(orders));
  return true;
}
