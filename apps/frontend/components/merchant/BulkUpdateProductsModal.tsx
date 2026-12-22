"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@delegolabs/ui";
import type { MerchantProduct } from "../../lib/merchantCatalog";
import {
  applyBulkProductPatches,
  buildBulkPatchPlan,
  stroopsToInput,
  type BulkProductError,
} from "../../lib/bulkProductUpdate";

export interface BulkUpdateProductsModalProps {
  open: boolean;
  products: MerchantProduct[];
  onClose: () => void;
  /** Called after at least one product update succeeds so the catalog can refresh. */
  onUpdated: () => void;
}

interface Edits {
  [productId: string]: { price: string; stock: string };
}

function initialEdits(products: MerchantProduct[]): Edits {
  const edits: Edits = {};
  for (const product of products) {
    edits[product.id] = {
      price: stroopsToInput(product.priceStroops),
      stock: String(product.stockQuantity),
    };
  }
  return edits;
}

/**
 * Bulk price/stock editor for the merchant catalog (#1345). Only the selected
 * products are listed and only fields the merchant actually changes are sent.
 */
export function BulkUpdateProductsModal({
  open,
  products,
  onClose,
  onUpdated,
}: BulkUpdateProductsModalProps) {
  const [edits, setEdits] = useState<Edits>({});
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [errors, setErrors] = useState<BulkProductError[]>([]);
  const [summary, setSummary] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const wasOpen = useRef(false);
  const firstInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && !wasOpen.current) {
      setEdits(initialEdits(products));
      setStatus("idle");
      setErrors([]);
      setSummary(null);
      setShowErrors(false);
      wasOpen.current = true;
      const timer = setTimeout(() => firstInputRef.current?.focus(), 0);
      return () => clearTimeout(timer);
    }
    if (!open) wasOpen.current = false;
  }, [open, products]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && status !== "loading") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, status]);

  const editsList = useMemo(
    () =>
      products.map((product) => ({
        productId: product.id,
        priceInput:
          edits[product.id]?.price ?? stroopsToInput(product.priceStroops),
        stockInput: edits[product.id]?.stock ?? String(product.stockQuantity),
      })),
    [products, edits]
  );

  if (!open) return null;

  const updateEdit = (
    productId: string,
    field: "price" | "stock",
    value: string
  ) => {
    setEdits((prev) => ({
      ...prev,
      [productId]: {
        price: prev[productId]?.price ?? "",
        stock: prev[productId]?.stock ?? "",
        [field]: value,
      },
    }));
  };

  const handleSubmit = async () => {
    const plan = buildBulkPatchPlan(products, editsList);
    setErrors(plan.errors);
    setShowErrors(true);
    if (plan.errors.length > 0) return;

    if (plan.patches.length === 0) {
      setStatus("success");
      setSummary("No changes to apply.");
      return;
    }

    setStatus("loading");
    const result = await applyBulkProductPatches(plan.patches);
    if (result.errors.length > 0) {
      setErrors(result.errors);
      setStatus("error");
      setSummary(
        `Updated ${result.updatedIds.length} of ${plan.patches.length} products.`
      );
      if (result.updatedIds.length > 0) onUpdated();
      return;
    }

    setStatus("success");
    setSummary(
      `Updated ${result.updatedIds.length} product${
        result.updatedIds.length === 1 ? "" : "s"
      }.`
    );
    onUpdated();
  };

  const errorFor = (productId: string) =>
    showErrors
      ? errors.find((error) => error.productId === productId)
      : undefined;

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && status !== "loading")
          onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
        zIndex: 60,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-update-title"
        style={{
          background: "#fff",
          color: "#111827",
          borderRadius: "0.75rem",
          padding: "1.25rem",
          width: "100%",
          maxWidth: 640,
          maxHeight: "90vh",
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "0.875rem",
        }}
      >
        <div>
          <h2
            id="bulk-update-title"
            style={{ margin: 0, fontSize: "1.125rem" }}
          >
            Bulk update stock / price
          </h2>
          <p
            style={{
              margin: "0.25rem 0 0",
              fontSize: "0.8125rem",
              color: "#6b7280",
            }}
          >
            Editing {products.length} selected product
            {products.length === 1 ? "" : "s"}. Unchanged fields are left as-is.
          </p>
        </div>

        {status === "success" || status === "error" ? (
          <div
            role="status"
            aria-live="polite"
            style={{
              padding: "0.75rem",
              borderRadius: "0.5rem",
              border: `1px solid ${status === "success" ? "#86efac" : "#fca5a5"}`,
              background: status === "success" ? "#f0fdf4" : "#fef2f2",
              color: status === "success" ? "#166534" : "#991b1b",
              fontSize: "0.8125rem",
            }}
          >
            {summary}
            {status === "error" && errors.length > 0 ? (
              <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.1rem" }}>
                {errors.map((error) => {
                  const product = products.find(
                    (item) => item.id === error.productId
                  );
                  return (
                    <li key={error.productId}>
                      {product?.title ?? error.productId}: {error.message}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        ) : null}

        <div
          style={{ display: "flex", flexDirection: "column", gap: "0.625rem" }}
        >
          {products.map((product, index) => {
            const edit = edits[product.id];
            const productError = errorFor(product.id);
            return (
              <div
                key={product.id}
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) 120px 110px",
                  gap: "0.5rem",
                  alignItems: "end",
                  padding: "0.625rem",
                  border: "1px solid #e5e7eb",
                  borderRadius: "0.5rem",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    minWidth: 0,
                  }}
                >
                  <span style={{ fontSize: "0.8125rem", fontWeight: 600 }}>
                    {product.title}
                  </span>
                  <span style={{ fontSize: "0.6875rem", color: "#6b7280" }}>
                    SKU {product.sku}
                  </span>
                  {productError && (
                    <span
                      role="alert"
                      style={{ fontSize: "0.6875rem", color: "#dc2626" }}
                    >
                      {productError.message}
                    </span>
                  )}
                </div>
                <label
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.25rem",
                    fontSize: "0.6875rem",
                  }}
                >
                  Price ({product.assetCode})
                  <input
                    ref={index === 0 ? firstInputRef : undefined}
                    type="text"
                    inputMode="decimal"
                    aria-label={`Price for ${product.title}`}
                    value={edit?.price ?? ""}
                    disabled={status === "loading"}
                    onChange={(event) =>
                      updateEdit(product.id, "price", event.target.value)
                    }
                    style={{
                      padding: "0.375rem",
                      borderRadius: "0.375rem",
                      border: "1px solid #d1d5db",
                      fontSize: "0.8125rem",
                    }}
                  />
                </label>
                <label
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.25rem",
                    fontSize: "0.6875rem",
                  }}
                >
                  Stock
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label={`Stock quantity for ${product.title}`}
                    value={edit?.stock ?? ""}
                    disabled={status === "loading"}
                    onChange={(event) =>
                      updateEdit(product.id, "stock", event.target.value)
                    }
                    style={{
                      padding: "0.375rem",
                      borderRadius: "0.375rem",
                      border: "1px solid #d1d5db",
                      fontSize: "0.8125rem",
                    }}
                  />
                </label>
              </div>
            );
          })}
        </div>

        <div
          style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}
        >
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={status === "loading"}
          >
            {status === "success" ? "Done" : "Cancel"}
          </Button>
          <Button
            onClick={() => void handleSubmit()}
            disabled={status === "loading" || status === "success"}
            loading={status === "loading"}
          >
            {status === "loading" ? "Updating…" : "Apply changes"}
          </Button>
        </div>
      </div>
    </div>
  );
}
