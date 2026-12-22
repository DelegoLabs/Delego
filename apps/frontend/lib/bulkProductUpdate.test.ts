import { describe, expect, it, vi } from "vitest";
import {
  applyBulkProductPatches,
  buildBulkPatchPlan,
  parsePriceToStroops,
  parseStockQuantity,
  stroopsToInput,
} from "./bulkProductUpdate";
import type { MerchantProduct } from "./merchantCatalog";

function product(overrides: Partial<MerchantProduct> = {}): MerchantProduct {
  return {
    id: "p1",
    sku: "SKU-1",
    title: "Widget",
    priceStroops: "12500000",
    assetCode: "USDC",
    stockQuantity: 10,
    isListed: true,
    updatedAt: "2025-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("parsePriceToStroops", () => {
  it("converts decimal prices without floating point drift", () => {
    expect(parsePriceToStroops("1")).toEqual({ ok: true, value: "10000000" });
    expect(parsePriceToStroops("12.5")).toEqual({
      ok: true,
      value: "125000000",
    });
    expect(parsePriceToStroops("0.0000001")).toEqual({ ok: true, value: "1" });
  });

  it("rejects malformed and over-precise prices", () => {
    expect(parsePriceToStroops("").ok).toBe(false);
    expect(parsePriceToStroops("-1").ok).toBe(false);
    expect(parsePriceToStroops("1.12345678").ok).toBe(false);
    expect(parsePriceToStroops("abc").ok).toBe(false);
  });
});

describe("stroopsToInput", () => {
  it("round-trips decimal prices", () => {
    expect(stroopsToInput("125000000")).toBe("12.5");
    expect(stroopsToInput("10000000")).toBe("1");
    expect(stroopsToInput("1")).toBe("0.0000001");
  });
});

describe("parseStockQuantity", () => {
  it("accepts non-negative whole numbers", () => {
    expect(parseStockQuantity("0")).toEqual({ ok: true, value: 0 });
    expect(parseStockQuantity("42")).toEqual({ ok: true, value: 42 });
  });

  it("rejects negatives, decimals, and oversized values", () => {
    expect(parseStockQuantity("-1").ok).toBe(false);
    expect(parseStockQuantity("1.5").ok).toBe(false);
    expect(parseStockQuantity("1000001").ok).toBe(false);
  });
});

describe("buildBulkPatchPlan", () => {
  it("only includes changed fields for selected products", () => {
    const products = [product(), product({ id: "p2", sku: "SKU-2" })];
    const plan = buildBulkPatchPlan(products, [
      { productId: "p1", priceInput: "15", stockInput: "10" },
    ]);

    expect(plan.errors).toEqual([]);
    expect(plan.patches).toEqual([
      { productId: "p1", patch: { priceStroops: "150000000" } },
    ]);
    expect(plan.unchangedIds).toEqual([]);
  });

  it("marks fully unchanged products", () => {
    const plan = buildBulkPatchPlan(
      [product()],
      [{ productId: "p1", priceInput: "1.25", stockInput: "10" }]
    );
    expect(plan.patches).toEqual([]);
    expect(plan.unchangedIds).toEqual(["p1"]);
  });

  it("reports validation errors per product", () => {
    const plan = buildBulkPatchPlan(
      [product()],
      [{ productId: "p1", priceInput: "bad", stockInput: "-2" }]
    );
    expect(plan.patches).toEqual([]);
    expect(plan.errors).toHaveLength(2);
    expect(plan.errors.every((error) => error.productId === "p1")).toBe(true);
  });

  it("ignores edits for products that are not selected", () => {
    const plan = buildBulkPatchPlan(
      [product()],
      [{ productId: "p2", priceInput: "5" }]
    );
    expect(plan.patches).toEqual([]);
    expect(plan.errors).toEqual([]);
  });
});

describe("applyBulkProductPatches", () => {
  it("updates each patch and collects failures", async () => {
    const updater = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("network"));

    const result = await applyBulkProductPatches(
      [
        { productId: "p1", patch: { stockQuantity: 5 } },
        { productId: "p2", patch: { stockQuantity: 7 } },
      ],
      updater
    );

    expect(updater).toHaveBeenCalledTimes(2);
    expect(result.updatedIds).toEqual(["p1"]);
    expect(result.errors).toEqual([{ productId: "p2", message: "network" }]);
  });
});
