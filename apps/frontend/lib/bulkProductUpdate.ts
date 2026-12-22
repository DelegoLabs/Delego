/**
 * Merchant catalog bulk editing helpers (#1345).
 *
 * Turns per-product form input into minimal PATCH payloads: a field is only
 * included when the merchant changed it, and only selected products are ever
 * touched.
 */

import {
  updateMerchantProduct,
  type MerchantProduct,
  type MerchantProductPatch,
} from "./merchantCatalog";

const STROOPS_PER_UNIT = 10_000_000n;
const PRICE_RE = /^\d+(?:\.\d{1,7})?$/;
const STOCK_RE = /^\d+$/;
const MAX_STOCK = 1_000_000;

export interface BulkProductEdit {
  productId: string;
  /** Price in display units (e.g. "12.5"). Leave undefined to keep the price. */
  priceInput?: string;
  /** Stock quantity as typed by the merchant. Leave undefined to keep stock. */
  stockInput?: string;
}

export interface BulkProductError {
  productId: string;
  message: string;
}

export interface BulkProductPatch {
  productId: string;
  patch: MerchantProductPatch;
}

export interface BulkPatchPlan {
  patches: BulkProductPatch[];
  errors: BulkProductError[];
  /** Selected products whose inputs matched their stored values. */
  unchangedIds: string[];
}

export type ParseResult<T> =
  { ok: true; value: T } | { ok: false; error: string };

/** Converts a decimal display price to stroops without floating point drift. */
export function parsePriceToStroops(raw: string): ParseResult<string> {
  const trimmed = raw.trim();
  if (!PRICE_RE.test(trimmed)) {
    return {
      ok: false,
      error: "Enter a valid price with up to 7 decimal places.",
    };
  }

  const [whole, fraction = ""] = trimmed.split(".");
  const padded = fraction.padEnd(7, "0");
  return {
    ok: true,
    value: (
      BigInt(whole) * STROOPS_PER_UNIT +
      BigInt(padded || "0")
    ).toString(),
  };
}

/** Converts stroops to a compact decimal string for form inputs. */
export function stroopsToInput(stroops: string): string {
  const amount = BigInt(stroops);
  const whole = amount / STROOPS_PER_UNIT;
  const fraction = (amount % STROOPS_PER_UNIT)
    .toString()
    .padStart(7, "0")
    .replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

/** Parses a non-negative whole stock quantity. */
export function parseStockQuantity(raw: string): ParseResult<number> {
  const trimmed = raw.trim();
  if (!STOCK_RE.test(trimmed)) {
    return {
      ok: false,
      error: "Stock must be a whole number of zero or more.",
    };
  }
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value > MAX_STOCK) {
    return { ok: false, error: `Stock must be between 0 and ${MAX_STOCK}.` };
  }
  return { ok: true, value };
}

/**
 * Builds the minimal patch list for the selected products. Invalid input
 * produces an error for that product and no patch, so a single bad row never
 * blocks or corrupts the rest.
 */
export function buildBulkPatchPlan(
  products: MerchantProduct[],
  edits: BulkProductEdit[]
): BulkPatchPlan {
  const byId = new Map(products.map((product) => [product.id, product]));
  const patches: BulkProductPatch[] = [];
  const errors: BulkProductError[] = [];
  const unchangedIds: string[] = [];

  for (const edit of edits) {
    const product = byId.get(edit.productId);
    if (!product) continue;

    const patch: MerchantProductPatch = {};
    let invalid = false;

    if (edit.priceInput !== undefined) {
      const parsed = parsePriceToStroops(edit.priceInput);
      if (!parsed.ok) {
        errors.push({ productId: product.id, message: parsed.error });
        invalid = true;
      } else if (parsed.value !== product.priceStroops) {
        patch.priceStroops = parsed.value;
      }
    }

    if (edit.stockInput !== undefined) {
      const parsed = parseStockQuantity(edit.stockInput);
      if (!parsed.ok) {
        errors.push({ productId: product.id, message: parsed.error });
        invalid = true;
      } else if (parsed.value !== product.stockQuantity) {
        patch.stockQuantity = parsed.value;
      }
    }

    if (invalid) continue;
    if (Object.keys(patch).length === 0) {
      unchangedIds.push(product.id);
      continue;
    }
    patches.push({ productId: product.id, patch });
  }

  return { patches, errors, unchangedIds };
}

export interface BulkUpdateResult {
  updatedIds: string[];
  errors: BulkProductError[];
}

/** Applies each patch sequentially, recording per-product failures. */
export async function applyBulkProductPatches(
  patches: BulkProductPatch[],
  updater: (
    productId: string,
    patch: MerchantProductPatch
  ) => Promise<void> = updateMerchantProduct
): Promise<BulkUpdateResult> {
  const updatedIds: string[] = [];
  const errors: BulkProductError[] = [];

  for (const { productId, patch } of patches) {
    try {
      await updater(productId, patch);
      updatedIds.push(productId);
    } catch (err) {
      errors.push({
        productId,
        message:
          err instanceof Error ? err.message : "Failed to update product.",
      });
    }
  }

  return { updatedIds, errors };
}
